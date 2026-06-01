// college-dashboard.js
if (!sessionStorage.getItem('collegeLoggedIn')) window.location.href = 'college-login.html';

const collegeId = sessionStorage.getItem('collegeId');
const collegeName = sessionStorage.getItem('collegeName');
const collegeCode = sessionStorage.getItem('collegeCode');

document.getElementById('navCollegeName').innerHTML = `<span>${collegeName}</span>`;
document.getElementById('pageTitle').textContent = collegeName + ' Dashboard';
document.getElementById('evtCollege').value = collegeName;

function logout() { sessionStorage.clear(); window.location.href = 'college-login.html'; }

// ── EmailJS Config ─────────────────────────────────────────────────────────────
// Template 1 (EMAILJS_TEMPLATE_ID)     → used when an event is marked DONE
//   Required variables: {{to_name}}, {{to_email}}, {{event_name}}, {{college_name}}, {{feedback_link}}, {{message}}
//   Suggested subject : "{{event_name}} is complete — Share your feedback!"
//
// Template 2 (EMAILJS_NEW_EVENT_TEMPLATE_ID) → used when a NEW event is published
//   Required variables: {{to_name}}, {{to_email}}, {{event_name}}, {{college_name}}, {{event_date}}, {{event_branch}}, {{dashboard_link}}, {{message}}
//   Suggested subject : "🎉 New Event: {{event_name}} by {{college_name}}"
//   Body example      : Hi {{to_name}}, {{message}}

//const EMAILJS_SERVICE_ID           = 'service_k1yu2ij';
//const EMAILJS_TEMPLATE_ID          = 'template_6gf89v4';  // event-done / feedback template
//const EMAILJS_NEW_EVENT_TEMPLATE_ID = 'template_q69wyxt'; // new-event notification template
//const EMAILJS_PUBLIC_KEY           = 'eAu_2-S9o2AKq--ok';

const EMAILJS_SERVICE_ID = 'service_jn6oad3';
const EMAILJS_TEMPLATE_ID = 'template_bsmefih';  // event-done / feedback template
const EMAILJS_NEW_EVENT_TEMPLATE_ID = 'template_30fm80b'; // new-event notification template
const EMAILJS_PUBLIC_KEY = 'brM0Wi7PqHzXeIkqp';

// Initialize EmailJS
if (typeof emailjs !== 'undefined') {
  emailjs.init(EMAILJS_PUBLIC_KEY);
  console.log('✅ EmailJS initialized');
} else {
  console.warn('⚠️ EmailJS SDK not loaded — check your internet connection');
}

// ── Toast helper ───────────────────────────────────────────────────────────────
function showToast(msg, type = 'info') {
  const toast = document.getElementById('emailToast');
  const icons = { info: 'ℹ️', success: '✅', error: '❌', loading: '⏳' };
  document.getElementById('emailToastMsg').innerHTML = `${icons[type] || 'ℹ️'} ${msg}`;
  toast.style.display = 'block';
  toast.style.borderColor = type === 'success' ? 'rgba(5,150,105,0.3)' : type === 'error' ? 'rgba(220,38,38,0.3)' : 'var(--border)';
  if (type !== 'loading') setTimeout(() => { toast.style.display = 'none'; }, 4000);
}

// ── Image ──────────────────────────────────────────────────────────────────────
let selectedImageFile = null;
let certImageFile = null;  // certificate image for finished events

function handleImageSelect(input) {
  const file = input.files[0];
  if (!file) return;
  if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
    showAlert('addAlert', 'error', 'Only JPG, PNG, WEBP or GIF allowed.'); input.value = ''; return;
  }
  if (file.size > 5 * 1024 * 1024) { showAlert('addAlert', 'error', 'Image must be under 5 MB.'); input.value = ''; return; }
  selectedImageFile = file;
  const reader = new FileReader();
  reader.onload = ev => {
    document.getElementById('imagePreview').src = ev.target.result;
    document.getElementById('imageFileName').textContent = '📁 ' + file.name + ' (' + (file.size / 1024).toFixed(0) + ' KB)';
  };
  reader.readAsDataURL(file);
  document.getElementById('uploadArea').style.display = 'none';
  document.getElementById('imagePreviewWrap').style.display = 'block';
}

function removeImage() {
  selectedImageFile = null;
  document.getElementById('evtImageFile').value = '';
  document.getElementById('imagePreview').src = '';
  document.getElementById('imageFileName').textContent = '';
  document.getElementById('uploadArea').style.display = '';
  document.getElementById('imagePreviewWrap').style.display = 'none';
}

async function uploadImageToFlask() {
  if (!selectedImageFile) return null;
  const fd = new FormData();
  fd.append('image', selectedImageFile);
  const res = await fetch('/upload-image', { method: 'POST', body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.error || 'Upload failed');
  return data.path;
}

// ── Categories ─────────────────────────────────────────────────────────────────
const CATEGORIES = [
  'Hackathon', 'Workshop', 'Seminar', 'Tech Talk', 'Coding Contest',
  'AI/ML', 'Cybersecurity', 'Web Dev', 'Robotics', 'Design',
  'Business', 'Cultural', 'Sports', 'Networking', 'Fest', 'Other'
];

function renderCategories() {
  document.getElementById('categoryGrid').innerHTML = CATEGORIES.map(cat => `
    <label class="checkbox-item">
      <input type="checkbox" value="${cat}" onchange="this.parentElement.classList.toggle('checked',this.checked)" />${cat}
    </label>`).join('');
}

function getSelectedCategories() {
  return Array.from(document.querySelectorAll('#categoryGrid input:checked')).map(cb => cb.value);
}

// ── Tabs ───────────────────────────────────────────────────────────────────────
function switchTab(tab, btn) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('tab-events').style.display = tab === 'events' ? '' : 'none';
  document.getElementById('tab-add').style.display = tab === 'add' ? '' : 'none';
  document.getElementById('tab-feedback').style.display = tab === 'feedback' ? '' : 'none';
  if (tab === 'feedback') loadFeedbackAndSentiment();
}

function showAlert(id, type, msg) {
  const el = document.getElementById(id);
  el.textContent = msg; el.className = `alert alert-${type} show`;
  setTimeout(() => el.classList.remove('show'), 5000);
}

// ── Add Event ──────────────────────────────────────────────────────────────────
async function addEvent() {
  const name = document.getElementById('evtName').value.trim();
  const branch = document.getElementById('evtBranch').value.trim();
  const date = document.getElementById('evtDate').value;
  const price = document.getElementById('evtPrice').value;
  const desc = document.getElementById('evtDesc').value.trim();
  const payLink = document.getElementById('evtPayLink').value.trim();
  const cats = getSelectedCategories();

  if (!name || !branch || !date) { showAlert('addAlert', 'error', 'Name, Branch and Date are required.'); return; }
  if (cats.length === 0) { showAlert('addAlert', 'error', 'Select at least one category.'); return; }

  const btn = document.querySelector('#tab-add .btn-primary');
  btn.disabled = true; btn.textContent = selectedImageFile ? 'Uploading image…' : 'Publishing…';

  try {
    let imagePath = null;
    if (selectedImageFile) { imagePath = await uploadImageToFlask(); btn.textContent = 'Saving…'; }

    await db.ref('events').push({
      name, branch, date,
      price: parseFloat(price) || 0,
      description: desc,
      paymentLink: payLink || '#',
      categories: cats,
      imagePath,
      collegeName, collegeCode, collegeId,
      status: 'active',
      isFinished: false,
      createdAt: Date.now()
    });
    showAlert('addAlert', 'success', `Event "${name}" published!`);
    resetForm();
    // ✉️ Notify all students about the new event
    sendNewEventEmailToAllStudents(name, branch, date);
  } catch (err) {
    showAlert('addAlert', 'error', 'Error: ' + err.message);
  } finally {
    btn.disabled = false; btn.textContent = 'Publish Event';
  }
}

function resetForm() {
  ['evtName', 'evtBranch', 'evtDate', 'evtPrice', 'evtDesc', 'evtPayLink'].forEach(id => document.getElementById(id).value = '');
  document.querySelectorAll('#categoryGrid input').forEach(cb => { cb.checked = false; cb.parentElement.classList.remove('checked'); });
  removeImage();
}

// ── Load Events ────────────────────────────────────────────────────────────────
function loadEvents() {
  db.ref('events').on('value', snap => {
    const container = document.getElementById('eventsList');
    const events = [];
    if (snap.exists()) snap.forEach(child => { const v = child.val(); if (v.collegeId === collegeId) events.push({ id: child.key, ...v }); });

    document.getElementById('totalEvents').textContent = events.length;
    document.getElementById('activeEvents').textContent = events.filter(e => e.status === 'active').length;
    document.getElementById('closedEvents').textContent = events.filter(e => e.status !== 'active').length;

    if (events.length === 0) {
      document.getElementById('totalRegs').textContent = '0';
      container.innerHTML = `<div class="empty-state"><div class="icon">📅</div><h3>No events yet</h3><p>Go to "Add Event" tab to publish your first event.</p></div>`;
      return;
    }

    const eventIds = events.map(e => e.id);
    db.ref('registrations').once('value', regSnap => {
      const regCounts = {}; let grandTotal = 0;
      if (regSnap.exists()) {
        regSnap.forEach(child => {
          const r = child.val();
          if (eventIds.includes(r.eventId)) { regCounts[r.eventId] = (regCounts[r.eventId] || 0) + 1; grandTotal++; }
        });
      }
      document.getElementById('totalRegs').textContent = grandTotal;
      renderEventsTable(events, regCounts, container);
    });
  });
}

function renderEventsTable(events, regCounts, container) {
  events.sort((a, b) => b.createdAt - a.createdAt);
  container.innerHTML = `
    <div class="table-wrap"><table>
      <thead><tr><th>Event</th><th>Date</th><th>Branch</th><th>Fee</th><th>Categories</th><th>Regs</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>
        ${events.map(e => {
    const src = e.imagePath || null;
    const regsCount = regCounts[e.id] || 0;
    return `<tr>
            <td>
              <div class="event-name-cell">
                ${src
        ? `<img class="event-thumb" src="${src}" alt="" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';"/><div class="img-placeholder" style="display:none;">📅</div>`
        : `<div class="img-placeholder">📅</div>`}
                <div>
                  <div style="font-weight:700;font-size:13px;">${e.name}</div>
                  <div style="font-size:11px;color:var(--text-muted);">${e.description ? e.description.substring(0, 50) + '…' : ''}</div>
                </div>
              </div>
            </td>
            <td style="font-size:12px;">${formatDate(e.date)}</td>
            <td style="font-size:12px;">${e.branch}</td>
            <td style="font-family:var(--font-display);font-size:13px;color:var(--accent-green);">${e.price === 0 ? 'Free' : '₹' + e.price}</td>
            <td><div style="display:flex;flex-wrap:wrap;gap:4px;">${(e.categories || []).map(c => `<span class="badge badge-category">${c}</span>`).join('')}</div></td>
            <td>
              <button class="btn btn-sm" style="border:1px solid var(--border);color:var(--accent);" onclick="viewRegistrations('${e.id}','${e.name.replace(/'/g, "\\'")}')">
                👥 ${regsCount}
              </button>
            </td>
            <td>${getStatusBadge(e.status)}</td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${e.status === 'active' ? `<button class="btn btn-sm btn-danger" onclick="closeEvent('${e.id}')">Close</button>` : ''}
                ${e.status !== 'finished' ? `<button class="btn btn-sm btn-success" onclick="markFinished('${e.id}','${e.name.replace(/'/g, "\\'")}')">Mark Done</button>` : ''}
                ${e.status === 'finished' ? `<button class="btn btn-sm" style="border:1px solid var(--accent);color:var(--accent);" onclick="openCertModal('${e.id}','${e.name.replace(/'/g, "\\'")}')">🏅 Send Certificate</button>` : ''}
                <button class="btn btn-sm" style="border:1px solid var(--border);color:var(--text-secondary);" onclick="deleteEvent('${e.id}','${e.name.replace(/'/g, "\\'")}')">Delete</button>
              </div>
            </td>
          </tr>`;
  }).join('')}
      </tbody>
    </table></div>`;
}

// ── Mark Finished + Email Notification ────────────────────────────────────
function markFinished(id, eventName) {
  if (!confirm(`Mark "${eventName}" as finished?\nThis will send email notifications to ALL students.`)) return;

  db.ref('events/' + id).update({ status: 'finished', isFinished: true, finishedAt: Date.now() })
    .then(() => {
      sendEventDoneEmailToAllStudents(id, eventName);
    })
    .catch(err => alert('Error: ' + err.message));
}

// ── Fetch all student emails from Firebase ─────────────────────────────────
async function getAllStudents() {
  const snap = await db.ref('students').once('value');
  const students = [];
  if (snap.exists()) {
    snap.forEach(child => {
      const v = child.val();
      if (v.email) students.push({ name: v.name || 'Student', email: v.email });
    });
  }
  return students;
}

// ── Email ALL students when an event is marked done ─────────────────────
function sendEventDoneEmailToAllStudents(eventId, eventName) {
  if (!EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_ID || !EMAILJS_PUBLIC_KEY) {
    showToast('EmailJS not configured. Set your keys in college-dashboard.js to enable notifications.', 'info');
    return;
  }
  showToast('Sending notifications to all students…', 'loading');
  getAllStudents().then(async students => {
    if (students.length === 0) { showToast('No student emails found.', 'info'); return; }
    let sent = 0, failed = 0;
    for (const s of students) {
      try {
        await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
          to_name: s.name,
          to_email: s.email,
          event_name: eventName,
          college_name: collegeName,
          feedback_link: window.location.origin + '/student-login.html',
          message: `✨ The event "${eventName}" by ${collegeName} is now finished! If you attended, please log in to your student dashboard to leave your feedback.`
        });
        sent++;
      } catch (err) {
        console.error('Email failed for', s.email, err);
        failed++;
      }
      await new Promise(r => setTimeout(r, 300));
    }
    showToast(`✅ Sent ${sent} notification${sent !== 1 ? 's' : ''}${failed > 0 ? ` (${failed} failed)` : ''}.`, 'success');
  }).catch(err => {
    console.error('Email notification error:', err);
    showToast('Error sending notifications: ' + err.message, 'error');
  });
}

// ── Email ALL students when a new event is published ────────────────────
function sendNewEventEmailToAllStudents(eventName, branch, date) {
  if (!EMAILJS_SERVICE_ID || !EMAILJS_NEW_EVENT_TEMPLATE_ID || !EMAILJS_PUBLIC_KEY) return;
  const dateStr = date ? new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : date;
  showToast('Notifying all students about the new event…', 'loading');
  getAllStudents().then(async students => {
    if (students.length === 0) { showToast('No student emails found.', 'info'); return; }
    let sent = 0, failed = 0;
    for (const s of students) {
      try {
        await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_NEW_EVENT_TEMPLATE_ID, {
          to_name: s.name,
          to_email: s.email,
          event_name: eventName,
          college_name: collegeName,
          event_branch: branch,
          event_date: dateStr,
          dashboard_link: window.location.origin + '/student-login.html',
          message: `🎉 New Event Alert! "${eventName}" organised by ${collegeName} is now open for registration.\n\nBranch: ${branch}\nEvent Date: ${dateStr}\n\nLog in to your student dashboard to register now!`
        });
        sent++;
      } catch (err) {
        console.error('Email failed for', s.email, err);
        failed++;
      }
      await new Promise(r => setTimeout(r, 300));
    }
    showToast(`✅ Notified ${sent} student${sent !== 1 ? 's' : ''}${failed > 0 ? ` (${failed} failed)` : ''} about new event.`, 'success');
  }).catch(err => {
    console.error('New event email error:', err);
    showToast('Error sending notifications: ' + err.message, 'error');
  });
}

async function sendFeedbackEmailsToRegisteredStudents(eventId, eventName) {
  if (!EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_ID || !EMAILJS_PUBLIC_KEY) {
    showToast('EmailJS not configured. Set your keys in college-dashboard.js to enable notifications.', 'info');
    return;
  }

  showToast('Sending feedback notifications to registered students…', 'loading');

  try {
    const regSnap = await db.ref('registrations').orderByChild('eventId').equalTo(eventId).once('value');
    if (!regSnap.exists()) { showToast('No registrations found for this event.', 'info'); return; }

    const regs = [];
    regSnap.forEach(child => {
      const r = child.val();
      if (r.email) regs.push({ name: r.studentName || 'Student', email: r.email });
    });

    if (regs.length === 0) { showToast('No student emails found.', 'info'); return; }

    let sent = 0, failed = 0;
    for (const reg of regs) {
      try {
        await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
          to_name: reg.name,
          to_email: reg.email,
          event_name: eventName,
          college_name: collegeName,
          feedback_link: window.location.origin + '/student-login.html',
          message: `Thank you for attending "${eventName}" by ${collegeName}! We'd love to hear your feedback. Please log in to your dashboard to leave a review.`
        });
        sent++;
      } catch (err) {
        console.error('Email failed for', reg.email, err);
        failed++;
      }
      // Small delay to avoid rate limiting
      await new Promise(r => setTimeout(r, 300));
    }

    showToast(`✅ Sent ${sent} notification${sent !== 1 ? 's' : ''}${failed > 0 ? ` (${failed} failed)` : ''}.`, 'success');
  } catch (err) {
    console.error('Email notification error:', err);
    showToast('Error sending notifications: ' + err.message, 'error');
  }
}

// ── View Registrations Modal ───────────────────────────────────────────────────
function viewRegistrations(eventId, eventName) {
  document.getElementById('regsModalTitle').textContent = `Registrations — ${eventName}`;
  document.getElementById('regsModalBody').innerHTML = `<div class="loading"><div class="spinner"></div> Loading...</div>`;
  document.getElementById('regsModal').classList.add('open');

  db.ref('registrations').orderByChild('eventId').equalTo(eventId).once('value', snap => {
    if (!snap.exists()) {
      document.getElementById('regsModalBody').innerHTML = `<div class="empty-state"><div class="icon">👥</div><h3>No registrations yet</h3></div>`;
      return;
    }
    const regs = [];
    snap.forEach(child => regs.push({ id: child.key, ...child.val() }));

    db.ref('feedback').orderByChild('eventId').equalTo(eventId).once('value', fbSnap => {
      const feedbacks = {};
      if (fbSnap.exists()) fbSnap.forEach(child => { const v = child.val(); feedbacks[v.studentId] = v; });

      document.getElementById('regsModalBody').innerHTML = `
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;">${regs.length} student(s) registered</p>
        <div class="table-wrap"><table>
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Roll No.</th><th>College</th><th>Feedback</th></tr></thead>
          <tbody>
            ${regs.map(r => {
        const fb = feedbacks[r.studentId];
        const fbCell = fb
          ? `<div class="stars-display">${'★'.repeat(fb.rating)}${'☆'.repeat(5 - fb.rating)}</div>
                   <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">${fb.comment || ''}</div>`
          : `<span style="font-size:11px;color:var(--text-muted);">No feedback yet</span>`;
        return `<tr>
                <td style="font-weight:600;font-size:13px;">${r.studentName}</td>
                <td style="font-size:12px;">${r.email || '—'}</td>
                <td style="font-size:12px;">${r.phone || '—'}</td>
                <td style="font-size:12px;">${r.rollNumber || '—'}</td>
                <td style="font-size:12px;">${r.college || '—'}</td>
                <td>${fbCell}</td>
              </tr>`;
      }).join('')}
          </tbody>
        </table></div>`;
    });
  });
}

function closeRegsModal(e) {
  if (!e || e.target === document.getElementById('regsModal')) document.getElementById('regsModal').classList.remove('open');
}

// ── Feedback & Sentiment Analysis Tab ─────────────────────────────────────────
function loadFeedbackAndSentiment() {
  const container = document.getElementById('feedbackContainer');
  container.innerHTML = `<div class="loading"><div class="spinner"></div> Loading feedback…</div>`;

  // Load college's finished events first
  db.ref('events').once('value').then(evSnap => {
    const myEventIds = new Set();
    const myEvents = {};
    if (evSnap.exists()) {
      evSnap.forEach(child => {
        const v = child.val();
        if (v.collegeId === collegeId) {
          myEventIds.add(child.key);
          myEvents[child.key] = v;
        }
      });
    }

    // Load all feedback
    db.ref('feedback').once('value').then(fbSnap => {
      const feedbacks = [];
      if (fbSnap.exists()) {
        fbSnap.forEach(child => {
          const v = child.val();
          if (myEventIds.has(v.eventId)) feedbacks.push({ id: child.key, ...v });
        });
      }

      if (feedbacks.length === 0) {
        container.innerHTML = `<div class="empty-state"><div class="icon">💬</div><h3>No feedback yet</h3><p>Feedback appears here after you mark events as finished and students leave reviews.</p></div>`;
        return;
      }

      // Run VADER-style sentiment analysis via Flask
      analyzeSentiments(feedbacks, myEvents, container);
    });
  });
}

// ── Call Flask /analyze-sentiment ─────────────────────────────────────────────
async function analyzeSentiments(feedbacks, myEvents, container) {
  const comments = feedbacks.map(fb => fb.comment || '');

  let sentimentResults = null;
  try {
    const res = await fetch('/analyze-sentiment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts: comments })
    });
    if (res.ok) sentimentResults = await res.json();
  } catch (err) {
    console.warn('VADER analysis unavailable, falling back to star-rating sentiments:', err);
  }

  // Merge results back (fallback = use stored star-based sentiment)
  const enriched = feedbacks.map((fb, i) => ({
    ...fb,
    vaderSentiment: sentimentResults ? sentimentResults[i] : null
  }));

  renderFeedbackPanel(enriched, myEvents, container);
}

function renderFeedbackPanel(feedbacks, myEvents, container) {
  // Compute stats
  const getSentiment = fb => fb.vaderSentiment?.label || fb.sentiment || 'neutral';
  const posCount = feedbacks.filter(fb => getSentiment(fb) === 'positive').length;
  const neuCount = feedbacks.filter(fb => getSentiment(fb) === 'neutral').length;
  const negCount = feedbacks.filter(fb => getSentiment(fb) === 'negative').length;
  const total = feedbacks.length;
  const avgRating = (feedbacks.reduce((s, fb) => s + fb.rating, 0) / total).toFixed(1);

  const posP = Math.round((posCount / total) * 100);
  const neuP = Math.round((neuCount / total) * 100);
  const negP = 100 - posP - neuP;

  let overallLabel = 'Mostly Positive 😊';
  let overallClass = 'overall-positive';
  if (negCount > posCount) { overallLabel = 'Mostly Negative 😞'; overallClass = 'overall-negative'; }
  else if (neuCount >= posCount && neuCount >= negCount) { overallLabel = 'Mixed / Neutral 😐'; overallClass = 'overall-neutral'; }

  // Group by event
  const byEvent = {};
  feedbacks.forEach(fb => {
    if (!byEvent[fb.eventId]) byEvent[fb.eventId] = [];
    byEvent[fb.eventId].push(fb);
  });

  container.innerHTML = `
    <!-- Overall Summary -->
    <div class="card mb-24">
      <div class="card-title">Overall Sentiment Summary</div>
      <div class="sentiment-overview">
        <div class="sentiment-card pos">
          <div class="s-num">${posCount}</div>
          <div class="s-label">😊 Positive</div>
        </div>
        <div class="sentiment-card neu">
          <div class="s-num">${neuCount}</div>
          <div class="s-label">😐 Neutral</div>
        </div>
        <div class="sentiment-card neg">
          <div class="s-num">${negCount}</div>
          <div class="s-label">😞 Negative</div>
        </div>
      </div>
      <div style="margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-secondary);margin-bottom:6px;">
          <span>Sentiment Distribution</span>
          <span>${total} total responses · Avg rating ⭐ ${avgRating}</span>
        </div>
        <div class="sentiment-bar">
          <div class="sentiment-pos" style="width:${posP}%"></div>
          <div class="sentiment-neu" style="width:${neuP}%"></div>
          <div class="sentiment-neg" style="width:${negP}%"></div>
        </div>
        <div class="sentiment-legend">
          <span><span class="dot-pos"></span> Positive ${posP}%</span>
          <span><span class="dot-neu"></span> Neutral ${neuP}%</span>
          <span><span class="dot-neg"></span> Negative ${negP}%</span>
        </div>
      </div>
      <div style="margin-top:16px;">
        <span style="font-size:12px;color:var(--text-secondary);font-weight:600;text-transform:uppercase;letter-spacing:0.06em;">Overall Verdict</span><br/>
        <span class="overall-badge ${overallClass}" style="margin-top:8px;">${overallLabel}</span>
      </div>
    </div>

    <!-- Per-Event Breakdown -->
    ${Object.entries(byEvent).map(([eventId, fbs]) => {
    const ev = myEvents[eventId] || {};
    const evPos = fbs.filter(fb => getSentiment(fb) === 'positive').length;
    const evNeu = fbs.filter(fb => getSentiment(fb) === 'neutral').length;
    const evNeg = fbs.filter(fb => getSentiment(fb) === 'negative').length;
    const evTotal = fbs.length;
    const evAvg = (fbs.reduce((s, fb) => s + fb.rating, 0) / evTotal).toFixed(1);
    const evPosP = Math.round((evPos / evTotal) * 100);
    const evNeuP = Math.round((evNeu / evTotal) * 100);
    const evNegP = 100 - evPosP - evNeuP;

    // Per-event verdict
    let evVerdict = 'Mostly Positive 😊'; let evVC = 'overall-positive';
    if (evNeg > evPos) { evVerdict = 'Mostly Negative 😞'; evVC = 'overall-negative'; }
    else if (evNeu >= evPos && evNeu >= evNeg) { evVerdict = 'Mixed / Neutral 😐'; evVC = 'overall-neutral'; }

    return `
        <div class="card mb-24">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:8px;">
            <div>
              <div class="card-title" style="margin-bottom:4px;">${ev.name || 'Unknown Event'}</div>
              <div style="font-size:12px;color:var(--text-secondary);">${evTotal} feedback${evTotal !== 1 ? 's' : ''} · Avg ⭐ ${evAvg}</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <span class="badge badge-active">😊 ${evPos}</span>
              <span class="badge badge-finished">😐 ${evNeu}</span>
              <span class="badge badge-closed">😞 ${evNeg}</span>
            </div>
          </div>
          <div style="margin-bottom:14px;">
            <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-secondary);margin-bottom:6px;">
              <span>Sentiment Distribution</span>
              <span>${evPosP}% pos · ${evNeuP}% neu · ${evNegP}% neg</span>
            </div>
            <div class="sentiment-bar">
              <div class="sentiment-pos" style="width:${evPosP}%"></div>
              <div class="sentiment-neu" style="width:${evNeuP}%"></div>
              <div class="sentiment-neg" style="width:${evNegP}%"></div>
            </div>
            <div class="sentiment-legend">
              <span><span class="dot-pos"></span> Positive ${evPosP}%</span>
              <span><span class="dot-neu"></span> Neutral ${evNeuP}%</span>
              <span><span class="dot-neg"></span> Negative ${evNegP}%</span>
            </div>
          </div>
          <div style="margin-bottom:20px;">
            <span style="font-size:11px;color:var(--text-secondary);font-weight:600;text-transform:uppercase;letter-spacing:0.06em;">Event Verdict</span><br/>
            <span class="overall-badge ${evVC}" style="margin-top:8px;display:inline-flex;">${evVerdict}</span>
          </div>
          <div style="border-top:1px solid var(--border);padding-top:16px;">
          ${fbs.map(fb => {
      const sent = getSentiment(fb);
      const vScore = fb.vaderSentiment?.compound !== undefined ? `VADER: ${fb.vaderSentiment.compound.toFixed(3)}` : '';
      const sbadge = sent === 'positive'
        ? `<span class="badge-sentiment-pos">😊 Positive${vScore ? ' · ' + vScore : ''}</span>`
        : sent === 'negative'
          ? `<span class="badge-sentiment-neg">😞 Negative${vScore ? ' · ' + vScore : ''}</span>`
          : `<span class="badge-sentiment-neu">😐 Neutral${vScore ? ' · ' + vScore : ''}</span>`;
      const stars = '★'.repeat(fb.rating) + '☆'.repeat(5 - fb.rating);
      return `<div class="feedback-row">
              <div class="fb-meta">
                <span class="fb-student">${fb.studentName || 'Anonymous'}</span>
                <span class="stars-display" style="font-size:14px;">${stars}</span>
                ${sbadge}
                <span style="font-size:11px;color:var(--text-muted);margin-left:auto;">${new Date(fb.submittedAt).toLocaleDateString('en-IN')}</span>
              </div>
              ${fb.comment ? `<div class="fb-comment">"${fb.comment}"</div>` : '<div class="fb-comment" style="color:var(--text-muted);font-style:italic;">No comment added.</div>'}
            </div>`;
    }).join('')}
          </div>
        </div>`;
  }).join('')}`;
}

// ── Certificate Upload Modal ──────────────────────────────────────────────────
function openCertModal(eventId, eventName) {
  document.getElementById('certModalTitle').textContent = `Send Certificate — ${eventName}`;
  document.getElementById('certEventId').value = eventId;
  document.getElementById('certEventName').value = eventName;
  document.getElementById('certAlert').className = 'alert';
  certImageFile = null;
  document.getElementById('certImageFile').value = '';
  document.getElementById('certPreviewWrap').style.display = 'none';
  document.getElementById('certUploadArea').style.display = '';
  document.getElementById('certSelectAll').checked = true;
  document.getElementById('certModal').classList.add('open');

  // Load students for this event
  const list = document.getElementById('certStudentList');
  list.innerHTML = '<div style="text-align:center;padding:12px;color:var(--text-muted);font-size:12px;">Loading students...</div>';

  db.ref('registrations').orderByChild('eventId').equalTo(eventId).once('value', snap => {
    if (!snap.exists()) {
      list.innerHTML = '<div style="text-align:center;padding:12px;color:var(--text-muted);font-size:12px;">No students registered for this event.</div>';
      return;
    }
    let html = '';
    snap.forEach(child => {
      const reg = child.val();
      html += `
        <label style="display:flex;align-items:center;gap:10px;padding:6px;border-bottom:1px solid var(--border);cursor:pointer;font-size:13px;background:#fff;margin-bottom:2px;border-radius:4px;">
          <input type="checkbox" class="cert-student-checkbox" value="${child.key}" checked onchange="updateCertSelectAllState()" />
          <div style="flex:1;">
            <div style="font-weight:600;">${reg.studentName || 'Student'}</div>
            <div style="font-size:11px;color:var(--text-muted);">${reg.studentEmail || ''}</div>
          </div>
        </label>`;
    });
    list.innerHTML = html;
  });
}

function toggleSelectAllCertStudents(checked) {
  document.querySelectorAll('.cert-student-checkbox').forEach(cb => cb.checked = checked);
}

function updateCertSelectAllState() {
  const cbs = document.querySelectorAll('.cert-student-checkbox');
  const checkedCount = Array.from(cbs).filter(c => c.checked).length;
  document.getElementById('certSelectAll').checked = checkedCount === cbs.length;
}

function closeCertModal(e) {
  if (!e || e.target === document.getElementById('certModal'))
    document.getElementById('certModal').classList.remove('open');
}

function handleCertImageSelect(input) {
  const file = input.files[0];
  if (!file) return;
  if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
    document.getElementById('certAlert').textContent = 'Only JPG, PNG or WEBP allowed.';
    document.getElementById('certAlert').className = 'alert alert-error show';
    input.value = ''; return;
  }
  if (file.size > 5 * 1024 * 1024) {
    document.getElementById('certAlert').textContent = 'Image must be under 5 MB.';
    document.getElementById('certAlert').className = 'alert alert-error show';
    input.value = ''; return;
  }
  certImageFile = file;
  const reader = new FileReader();
  reader.onload = ev => {
    document.getElementById('certPreviewImg').src = ev.target.result;
    document.getElementById('certPreviewWrap').style.display = 'block';
    document.getElementById('certUploadArea').style.display = 'none';
  };
  reader.readAsDataURL(file);
}

function removeCertImage() {
  certImageFile = null;
  document.getElementById('certImageFile').value = '';
  document.getElementById('certPreviewWrap').style.display = 'none';
  document.getElementById('certUploadArea').style.display = '';
}

async function uploadCertificate() {
  if (!certImageFile) {
    document.getElementById('certAlert').textContent = 'Please select a certificate image first.';
    document.getElementById('certAlert').className = 'alert alert-error show';
    return;
  }
  const eventId = document.getElementById('certEventId').value;
  const eventName = document.getElementById('certEventName').value;
  const btn = document.querySelector('#certModalBody .btn-primary');
  btn.disabled = true; btn.textContent = 'Uploading…';

  try {
    // Upload image via Flask
    const fd = new FormData();
    fd.append('image', certImageFile);
    const res = await fetch('/upload-image', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Upload failed');
    const certPath = data.path;

    // Get selected student registration keys
    const selectedKeys = Array.from(document.querySelectorAll('.cert-student-checkbox:checked')).map(cb => cb.value);
    if (selectedKeys.length === 0) {
      document.getElementById('certAlert').textContent = 'Please select at least one student.';
      document.getElementById('certAlert').className = 'alert alert-error show';
      btn.disabled = false; btn.textContent = 'Upload & Send';
      return;
    }

    const updates = {};
    selectedKeys.forEach(key => { updates['registrations/' + key + '/certificatePath'] = certPath; });
    await db.ref().update(updates);

    document.getElementById('certAlert').textContent = `✅ Certificate sent to ${selectedKeys.length} selected student(s)!`;
    document.getElementById('certAlert').className = 'alert alert-success show';
    btn.textContent = 'Sent!';
    setTimeout(() => { document.getElementById('certModal').classList.remove('open'); }, 2000);
  } catch (err) {
    document.getElementById('certAlert').textContent = 'Error: ' + err.message;
    document.getElementById('certAlert').className = 'alert alert-error show';
    btn.disabled = false; btn.textContent = 'Upload & Send';
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────────
function getStatusBadge(status) {
  if (status === 'active') return `<span class="badge badge-active">● Active</span>`;
  if (status === 'closed') return `<span class="badge badge-closed">Closed</span>`;
  if (status === 'finished') return `<span class="badge badge-finished">✓ Finished</span>`;
  return `<span class="badge">${status}</span>`;
}
function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
function closeEvent(id) {
  if (!confirm('Close this event?')) return;
  db.ref('events/' + id).update({ status: 'closed' });
}
function deleteEvent(id, name) {
  if (!confirm(`Permanently delete "${name}"?`)) return;
  db.ref('events/' + id).remove();
}

// ── Init ───────────────────────────────────────────────────────────────────────
renderCategories();
loadEvents();