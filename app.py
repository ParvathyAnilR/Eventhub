# app.py  —  College Event Hub  —  Flask Backend
# Install: pip install flask vaderSentiment
# Run:     python app.py
# Open:    http://localhost:5000

import os, time, json
from flask import Flask, request, jsonify, send_from_directory

app = Flask(__name__, static_folder='static', static_url_path='/static')

IMAGES_DIR   = os.path.join(os.path.dirname(__file__), 'static', 'images')
ALLOWED_EXTS = {'jpg', 'jpeg', 'png', 'webp', 'gif'}
os.makedirs(IMAGES_DIR, exist_ok=True)

# ── VADER Sentiment ───────────────────────────────────────────────────────────
try:
    from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer
    vader = SentimentIntensityAnalyzer()
    VADER_AVAILABLE = True
    print('✅ VADER sentiment analysis loaded.')
except ImportError:
    VADER_AVAILABLE = False
    print('⚠️  vaderSentiment not installed. Run: pip install vaderSentiment')
    print('   The /analyze-sentiment endpoint will return 503 until installed.')

# ── Serve HTML pages from project root ───────────────────────────────────────
@app.route('/')
def index():
    return send_from_directory('.', 'index.html')

@app.route('/<path:filename>')
def serve_file(filename):
    if filename.startswith('static/') or filename in ('upload-image', 'analyze-sentiment'):
        return jsonify({'error': 'not found'}), 404
    return send_from_directory('.', filename)

# ── Image Upload ──────────────────────────────────────────────────────────────
@app.route('/upload-image', methods=['POST'])
def upload_image():
    if 'image' not in request.files:
        return jsonify({'success': False, 'error': 'No file sent'}), 400

    file = request.files['image']
    if not file or file.filename == '':
        return jsonify({'success': False, 'error': 'Empty filename'}), 400

    ext = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
    if ext not in ALLOWED_EXTS:
        return jsonify({'success': False, 'error': 'File type not allowed'}), 400

    safe_name = f"{int(time.time()*1000)}_{file.filename.replace(' ','_')}"
    file.save(os.path.join(IMAGES_DIR, safe_name))
    print(f'✅ Saved image: static/images/{safe_name}')
    return jsonify({'success': True, 'path': f'static/images/{safe_name}'})

# ── VADER Sentiment Analysis ──────────────────────────────────────────────────
@app.route('/analyze-sentiment', methods=['POST'])
def analyze_sentiment():
    """
    Accepts: { "texts": ["text1", "text2", ...] }
    Returns: [ { "label": "positive"|"neutral"|"negative", "compound": float,
                 "pos": float, "neu": float, "neg": float }, ... ]
    """
    if not VADER_AVAILABLE:
        return jsonify({'error': 'vaderSentiment not installed. Run: pip install vaderSentiment'}), 503

    data = request.get_json(silent=True)
    if not data or 'texts' not in data:
        return jsonify({'error': 'Missing "texts" array in request body'}), 400

    texts = data['texts']
    if not isinstance(texts, list):
        return jsonify({'error': '"texts" must be an array'}), 400

    results = []
    for text in texts:
        text = str(text).strip() if text else ''

        if not text:
            # Empty comment — return neutral
            results.append({'label': 'neutral', 'compound': 0.0, 'pos': 0.0, 'neu': 1.0, 'neg': 0.0})
            continue

        scores = vader.polarity_scores(text)
        compound = scores['compound']

        # VADER thresholds: >= 0.05 positive, <= -0.05 negative, else neutral
        if compound >= 0.05:
            label = 'positive'
        elif compound <= -0.05:
            label = 'negative'
        else:
            label = 'neutral'

        results.append({
            'label':    label,
            'compound': round(compound, 4),
            'pos':      round(scores['pos'], 4),
            'neu':      round(scores['neu'], 4),
            'neg':      round(scores['neg'], 4)
        })

    print(f'✅ Analyzed {len(results)} text(s) with VADER.')
    return jsonify(results)

# ── Run ───────────────────────────────────────────────────────────────────────
if __name__ == '__main__':
    print('\n🚀  College Event Hub  →  http://localhost:5000')
    print('📊  Sentiment API     →  POST /analyze-sentiment\n')
    app.run(debug=True, port=5000)
