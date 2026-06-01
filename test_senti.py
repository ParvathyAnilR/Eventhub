from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer
vader = SentimentIntensityAnalyzer()
text = "good"
scores = vader.polarity_scores(text)
print(f"Text: '{text}'")
print(f"Scores: {scores}")
