// student-dashboard.js
if (!sessionStorage.getItem('studentLoggedIn')) window.location.href = 'student-login.html';

const studentId        = sessionStorage.getItem('studentId');
const studentName      = sessionStorage.getItem('studentName');
const studentEmail     = sessionStorage.getItem('studentEmail');
const studentPhone     = sessionStorage.getItem('studentPhone');
const studentRoll      = sessionStorage.getItem('studentRoll');
const studentCollege   = sessionStorage.getItem('studentCollege');
const studentInterests = JSON.parse(sessionStorage.getItem('studentInterests') || '[]');

document.getElementById('navStudentName').textContent = studentName;
document.getElementById('pageSubtitle').textContent =
  studentInterests.length > 0
    ? `Matched to your interests: ${studentInterests.join(', ')}`
    : 'Explore events from colleges across the network.';

function logout() { sessionStorage.clear(); window.location.href = 'student-login.html'; }

// ── State ─────────────────────────────────────────────────────────────────────
let allEvents              = [];
let myRegEventIds          = new Set();
let myBookmarks            = new Set();
let activeFilter           = 'all';
let activeCategoryFilter   = null;
let regCountsMap           = {};   // eventId -> registration count
let pendingRegEventId      = null;
let pendingFeedbackEventId = null;
let pendingFeedbackRegId   = null;

// All available categories (matches college-dashboard.js)
const ALL_CATEGORIES = [
  'Hackathon','Workshop','Seminar','Tech Talk','Coding Contest',
  'AI/ML','Cybersecurity','Web Dev','Robotics','Design',
  'Business','Cultural','Sports','Networking','Fest','Other'
];

// ── Main Tabs ─────────────────────────────────────────────────────────────────
function switchMainTab(tab, btn) {
  document.querySelectorAll('.tab-bar .tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('tab-discover').style.display   = tab === 'discover'   ? '' : 'none';
  document.getElementById('tab-myregs').style.display     = tab === 'myregs'     ? '' : 'none';
  document.getElementById('tab-bookmarks').style.display  = tab === 'bookmarks'  ? '' : 'none';
  if (tab === 'myregs')    loadMyRegistrations();
  if (tab === 'bookmarks') renderBookmarks();
}

// ── Load ALL events ───────────────────────────────────────────────────────────
function loadEvents() {
  db.ref('events').on('value', snap => {
    allEvents = [];
    if (snap.exists()) {
      const eventsData = snap.val();
      allEvents = Object.entries(eventsData).map(([key, value]) => ({ id: key, ...value }));
    }
    allEvents.sort((a, b) => {
      const aR = isRecommended(a) ? 1 : 0;
      const bR = isRecommended(b) ? 1 : 0;
      if (aR !== bR) return bR - aR;
      return new Date(a.date) - new Date(b.date);
    });
    updateStats();
    loadRegistrationCounts();
  });
}

// ── Load Registration Counts (for trending) ───────────────────────────────────
function loadRegistrationCounts() {
  db.ref('registrations').once('value').then(snap => {
    regCountsMap = {};
    if (snap.exists()) {
      Object.values(snap.val()).forEach(reg => {
        if (reg.eventId) regCountsMap[reg.eventId] = (regCountsMap[reg.eventId] || 0) + 1;
      });
    }
    renderTrending();
    renderCategoryFilters();
    applyFilters();
  });
}

// ── Trending Events ────────────────────────────────────────────────────────────
function renderTrending() {
  const activeEvents = allEvents.filter(e => e.status === 'active');
  if (activeEvents.length === 0) { document.getElementById('trendingSection').style.display = 'none'; return; }

  const sorted = [...activeEvents].sort((a, b) => (regCountsMap[b.id] || 0) - (regCountsMap[a.id] || 0));
  const top = sorted.slice(0, 6).filter(e => (regCountsMap[e.id] || 0) > 0);

  if (top.length === 0) { document.getElementById('trendingSection').style.display = 'none'; return; }

  document.getElementById('trendingSection').style.display = '';
  const medals = ['🥇','🥈','🥉','4️⃣','5️⃣','6️⃣'];
  document.getElementById('trendingScroll').innerHTML = top.map((e, i) => `
    <div class="trending-mini-card" onclick="openEventDetail('${e.id}')">
      <div class="t-rank">${medals[i]} #${i + 1} Trending</div>
      <div class="t-name">${e.name}</div>
      <div class="t-college">🏫 ${e.collegeName || ''}</div>
      <div class="t-count">👥 ${regCountsMap[e.id] || 0} registered</div>
    </div>`).join('');
}

// ── Category Tag Filters ───────────────────────────────────────────────────────
function renderCategoryFilters() {
  // Only show categories that have at least one active event
  const usedCats = new Set();
  allEvents.forEach(e => (e.categories || []).forEach(c => usedCats.add(c)));
  if (usedCats.size === 0) { document.getElementById('categoryFilters').innerHTML = ''; return; }

  const sorted = ALL_CATEGORIES.filter(c => usedCats.has(c));
  document.getElementById('categoryFilters').innerHTML =
    sorted.map(cat => `
      <button class="filter-pill ${activeCategoryFilter === cat ? 'active' : ''}"
        onclick="setCategoryFilter('${cat}', this)">
        ${categoryEmoji(cat)} ${cat}
      </button>`).join('') +
    (activeCategoryFilter ? `<button class="filter-pill" style="color:var(--danger);border-color:var(--danger);" onclick="clearCategoryFilter()">✕ Clear Tag</button>` : '');
}

function setCategoryFilter(cat, btn) {
  activeCategoryFilter = cat;
  renderCategoryFilters();
  applyFilters();
}

function clearCategoryFilter() {
  activeCategoryFilter = null;
  renderCategoryFilters();
  applyFilters();
}

function categoryEmoji(cat) {
  const map = {
    'Hackathon':'💻','Workshop':'🔧','Seminar':'🎤','Tech Talk':'💬',
    'Coding Contest':'🏆','AI/ML':'🤖','Cybersecurity':'🔒','Web Dev':'🌐',
    'Robotics':'🦾','Design':'🎨','Business':'💼','Cultural':'🎭',
    'Sports':'⚽','Networking':'🤝','Fest':'🎉','Other':'📌'
  };
  return map[cat] || '📌';
}

// ── Load My Reg IDs ───────────────────────────────────────────────────────────
function loadMyRegIds() {
  db.ref('registrations').on('value', snap => {
    myRegEventIds = new Set();
    if (snap.exists()) {
      Object.entries(snap.val()).forEach(([key, value]) => {
        if (value.studentId === studentId) myRegEventIds.add(value.eventId);
      });
    }
    document.getElementById('statMyRegs').textContent = myRegEventIds.size;
    if (allEvents.length > 0) applyFilters();
  });
}

function isRecommended(event) {
  if (!studentInterests.length) return false;
  return (event.categories || []).some(c => studentInterests.includes(c));
}

function updateStats() {
  document.getElementById('statTotal').textContent     = allEvents.length;
  document.getElementById('statActive').textContent    = allEvents.filter(e => e.status === 'active').length || 0;
  document.getElementById('statRec').textContent       = allEvents.filter(e => isRecommended(e) && e.status === 'active').length || 0;
  document.getElementById('statBookmarks').textContent = myBookmarks.size || 0;
}

// ── Filters ───────────────────────────────────────────────────────────────────
function setFilter(filter, btn) {
  activeFilter = filter;
  document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  // Re-render category pills (they have their own active state)
  renderCategoryFilters();
  applyFilters();
}

function applyFilters() {
  const query = document.getElementById('searchInput').value.toLowerCase().trim();
  let filtered = allEvents.filter(e => {
    if (activeFilter === 'recommended') return isRecommended(e) && e.status === 'active';
    if (activeFilter === 'active')      return e.status === 'active';
    return true;
  });
  if (activeCategoryFilter) {
    filtered = filtered.filter(e => (e.categories || []).includes(activeCategoryFilter));
  }
  if (query) {
    filtered = filtered.filter(e =>
      e.name.toLowerCase().includes(query) ||
      (e.collegeName || '').toLowerCase().includes(query) ||
      (e.branch || '').toLowerCase().includes(query) ||
      (e.categories || []).some(c => c.toLowerCase().includes(query))
    );
  }
  renderEvents(filtered);
}

// ── Render Events Grid ─────────────────────────────────────────────────────────
function renderEvents(events) {
  const container = document.getElementById('eventsContainer');
  if (events.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="icon">🔭</div><h3>No events found</h3><p>Try a different filter or search term.</p></div>`;
    return;
  }
  const rec    = events.filter(e =>  isRecommended(e));
  const others = events.filter(e => !isRecommended(e));
  let html = '';

  if (rec.length > 0) {
    html += `<div class="section-label">⚡ Recommended for You <div class="line"></div></div>
             <div class="events-grid mb-24">${rec.map(e => eventCard(e, true, false)).join('')}</div>`;
  }
  if (others.length > 0) {
    if (rec.length > 0) html += `<div class="section-label">All Events <div class="line"></div></div>`;
    html += `<div class="events-grid">${others.map(e => eventCard(e, false, false)).join('')}</div>`;
  }
  container.innerHTML = html;
}

function eventCard(e, rec, isTrending) {
  const closed   = e.status !== 'active';
  const finished = e.status === 'finished';
  const alreadyRegistered = myRegEventIds.has(e.id);
  const isBookmarked = myBookmarks.has(e.id);
  const regCount = regCountsMap[e.id] || 0;

  const statusBadge = closed
    ? (finished ? `<span class="badge badge-finished">✓ Finished</span>` : `<span class="badge badge-closed">Closed</span>`)
    : `<span class="badge badge-active">● Open</span>`;

  let registerBtn;
  if (alreadyRegistered) {
    registerBtn = `<button class="btn event-register-btn" style="background:var(--accent-green-light);color:var(--accent-green);border:1px solid rgba(5,150,105,0.2);cursor:default;" disabled>✓ Registered</button>`;
  } else if (closed) {
    registerBtn = `<button class="btn event-register-btn" style="background:var(--bg-muted);color:var(--text-muted);cursor:not-allowed;" disabled>${finished ? 'Event Finished' : 'Registration Closed'}</button>`;
  } else {
    registerBtn = `<button class="btn btn-primary event-register-btn" onclick="openRegModal('${e.id}')">Register Now →</button>`;
  }

  const bannerHtml = e.imagePath
    ? `<div class="event-card-banner"><img src="${e.imagePath}" alt="${e.name}" onerror="this.parentElement.style.display='none'"/></div>`
    : '';

  const cardClass = isTrending ? 'trending-card' : rec ? 'recommended' : '';
  const topLabel  = isTrending
    ? `<div class="trending-label">🔥 Trending</div>`
    : rec ? `<div class="rec-label">⚡ Matches your interests</div>` : '';

  const bookmarkBtn = `<button
    class="bookmark-btn ${isBookmarked ? 'bookmarked' : ''}"
    onclick="toggleBookmark('${e.id}', event)"
    title="${isBookmarked ? 'Remove bookmark' : 'Bookmark this event'}"
  >${isBookmarked ? '★' : '☆'}</button>`;

  return `
    <div class="event-card ${cardClass}" style="position:relative;">
      ${bookmarkBtn}
      ${bannerHtml}
      <div class="event-card-body">
        ${topLabel}
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:8px;">
          <h3>${e.name}</h3>${statusBadge}
        </div>
        <div class="college-name">🏫 ${e.collegeName || 'Unknown'} · ${e.collegeCode || ''}</div>
        <div class="event-meta">
          <div class="event-meta-item">📅 ${formatDate(e.date)}</div>
          <div class="event-meta-item">🎓 ${e.branch}</div>
          ${regCount > 0 ? `<div class="event-meta-item">👥 ${regCount} registered</div>` : ''}
        </div>
        <div class="price">
          ${e.price === 0 ? '<span class="badge badge-active">FREE</span>' : `₹${e.price}`}
          ${e.price > 0 ? '<span>/ person</span>' : ''}
        </div>
        <div class="tags-row">${(e.categories || []).map(c => `<span class="badge badge-category" style="cursor:pointer;" onclick="setCategoryFilter('${c}',null)">${categoryEmoji(c)} ${c}</span>`).join('')}</div>
        ${registerBtn}
        <button class="btn btn-secondary event-register-btn" style="margin-top:8px;" onclick="openEventDetail('${e.id}')">View Details</button>
      </div>
    </div>`;
}

// ── Bookmarks ──────────────────────────────────────────────────────────────────
function loadBookmarks() {
  db.ref('students/' + studentId + '/bookmarks').on('value', snap => {
    myBookmarks = new Set();
    if (snap.exists()) {
      Object.keys(snap.val()).forEach(eventId => myBookmarks.add(eventId));
    }
    document.getElementById('statBookmarks').textContent = myBookmarks.size || 0;
    // Re-render current view to update bookmark icons
    if (allEvents.length > 0) applyFilters();
  });
}

function toggleBookmark(eventId, evt) {
  if (evt) evt.stopPropagation();
  const ref = db.ref('students/' + studentId + '/bookmarks/' + eventId);
  if (myBookmarks.has(eventId)) {
    ref.remove();
  } else {
    ref.set(true);
  }
}

function renderBookmarks() {
  const container = document.getElementById('bookmarksContainer');
  const bookmarkedEvents = allEvents.filter(e => myBookmarks.has(e.id));
  if (bookmarkedEvents.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="icon">🔖</div><h3>No bookmarks yet</h3><p>Click the ☆ on any event card to save it here.</p></div>`;
    return;
  }
  container.innerHTML = `<div class="events-grid">${bookmarkedEvents.map(e => eventCard(e, isRecommended(e), false)).join('')}</div>`;
}

// ── Event Detail Modal ─────────────────────────────────────────────────────────
function openEventDetail(eventId) {
  const e = allEvents.find(ev => ev.id === eventId);
  if (!e) return;
  const regCount = regCountsMap[e.id] || 0;
  document.getElementById('modalTitle').textContent = e.name;
  const imgSrc = e.imagePath || null;
  document.getElementById('modalBody').innerHTML = `
    ${imgSrc ? `<div style="margin:-30px -30px 20px -30px;overflow:hidden;border-radius:var(--radius-xl) var(--radius-xl) 0 0;">
      <img src="${imgSrc}" style="width:100%;max-height:220px;object-fit:cover;display:block;" onerror="this.parentElement.style.display='none'"/>
    </div>` : ''}
    <div class="college-name" style="margin-bottom:14px;">🏫 ${e.collegeName} · ${e.collegeCode}</div>
    ${e.description ? `<p style="font-size:14px;color:var(--text-secondary);margin-bottom:18px;line-height:1.7;">${e.description}</p>` : ''}
    <div style="display:grid;grid-template-columns:1fr 1fr ${regCount > 0 ? '1fr' : ''};gap:12px;margin-bottom:18px;">
      <div class="stat-card" style="padding:14px;"><div class="stat-num" style="font-size:20px;">${e.price === 0 ? 'FREE' : '₹' + e.price}</div><div class="stat-label">Registration Fee</div></div>
      <div class="stat-card" style="padding:14px;"><div class="stat-num" style="font-size:16px;">${formatDate(e.date)}</div><div class="stat-label">Event Date</div></div>
      ${regCount > 0 ? `<div class="stat-card" style="padding:14px;"><div class="stat-num" style="font-size:20px;">${regCount}</div><div class="stat-label">Registered</div></div>` : ''}
    </div>
    <div style="margin-bottom:16px;"><div style="font-size:12px;color:var(--text-secondary);font-weight:600;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:8px;">Branch</div><div style="font-size:14px;">${e.branch}</div></div>
    <div style="margin-bottom:20px;"><div style="font-size:12px;color:var(--text-secondary);font-weight:600;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:8px;">Categories</div>
      <div class="tags-wrap">${(e.categories || []).map(c => `<span class="badge badge-category">${categoryEmoji(c)} ${c}</span>`).join('')}</div>
    </div>
    ${e.status === 'active' && !myRegEventIds.has(e.id)
      ? `<button class="btn btn-primary btn-full" onclick="closeModal();openRegModal('${e.id}')">Register Now →</button>`
      : (myRegEventIds.has(e.id) ? `<div style="text-align:center;padding:12px;color:var(--accent-green);font-weight:700;background:var(--accent-green-light);border-radius:var(--radius);">✓ You are registered for this event</div>` : '')
    }`;
  document.getElementById('modalOverlay').classList.add('open');
}

function closeModal(e) {
  if (!e || e.target === document.getElementById('modalOverlay'))
    document.getElementById('modalOverlay').classList.remove('open');
}

// ── Registration Modal ─────────────────────────────────────────────────────────
function openRegModal(eventId) {
  const ev = allEvents.find(e => e.id === eventId);
  if (!ev) return;
  if (myRegEventIds.has(eventId)) { alert('You are already registered for this event!'); return; }

  pendingRegEventId = eventId;
  document.getElementById('regModalTitle').textContent = `Register — ${ev.name}`;
  document.getElementById('regFormName').value    = studentName    || '';
  document.getElementById('regFormEmail').value   = studentEmail   || '';
  document.getElementById('regFormPhone').value   = studentPhone   || '';
  document.getElementById('regFormRoll').value    = studentRoll    || '';
  document.getElementById('regFormCollege').value = studentCollege || '';

  const payDiv = document.getElementById('regFormPayLink');
  if (ev.price > 0 && ev.paymentLink && ev.paymentLink !== '#') {
    payDiv.style.display = '';
    payDiv.innerHTML = `<div style="background:var(--accent-orange-light);border:1px solid rgba(234,88,12,0.2);border-radius:var(--radius);padding:12px 14px;">
      <div style="font-size:12px;color:var(--accent-orange);font-weight:600;margin-bottom:6px;">⚠️ Registration Fee: ₹${ev.price}</div>
      <a href="${ev.paymentLink}" target="_blank" class="btn btn-sm" style="background:var(--accent);color:#fff;text-decoration:none;display:inline-flex;width:auto;">Pay Now →</a>
      <div style="font-size:11px;color:var(--text-muted);margin-top:6px;">Complete payment before confirming registration.</div>
    </div>`;
  } else {
    payDiv.style.display = 'none';
  }

  document.getElementById('regAlert').classList.remove('show');
  document.getElementById('regModal').classList.add('open');
}

function closeRegModal(e) {
  if (!e || e.target === document.getElementById('regModal')) {
    document.getElementById('regModal').classList.remove('open');
    pendingRegEventId = null;
  }
}

function showRegAlert(type, msg) {
  const el = document.getElementById('regAlert');
  el.textContent = msg; el.className = `alert alert-${type} show`;
}

function submitRegistration() {
  const name    = document.getElementById('regFormName').value.trim();
  const email   = document.getElementById('regFormEmail').value.trim();
  const phone   = document.getElementById('regFormPhone').value.trim();
  const roll    = document.getElementById('regFormRoll').value.trim();
  const college = document.getElementById('regFormCollege').value.trim();

  if (!name || !email) { showRegAlert('error', 'Name and Email are required.'); return; }
  if (!pendingRegEventId) { showRegAlert('error', 'No event selected.'); return; }

  const ev = allEvents.find(e => e.id === pendingRegEventId);

  const btn = document.querySelector('#regModalBody .btn-primary');
  btn.disabled = true; btn.textContent = 'Registering…';

  db.ref('registrations').push({
    eventId:     pendingRegEventId,
    eventName:   ev ? ev.name : '',
    studentId, studentName: name,
    email, phone, rollNumber: roll, college,
    registeredAt: Date.now()
  })
  .then(() => {
    document.getElementById('regModal').classList.remove('open');
    pendingRegEventId = null;
  })
  .catch(err => showRegAlert('error', 'Error: ' + err.message))
  .finally(() => { btn.disabled = false; btn.textContent = 'Confirm Registration'; });
}

// ── My Registrations Tab ───────────────────────────────────────────────────────
function loadMyRegistrations() {
  const container = document.getElementById('myRegsContainer');
  container.innerHTML = `<div class="loading"><div class="spinner"></div> Loading...</div>`;

  db.ref('registrations').once('value').then(snap => {
    const regs = [];
    if (snap.exists()) {
      Object.entries(snap.val()).forEach(([key, value]) => {
        if (value.studentId === studentId) regs.push({ id: key, ...value });
      });
    }
    if (regs.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="icon">📋</div><h3>No registrations yet</h3><p>Register for events from the Discover tab.</p></div>`;
      return;
    }
    regs.sort((a, b) => b.registeredAt - a.registeredAt);

    db.ref('feedback').once('value').then(fbSnap => {
      const myFeedbacks = {};
      if (fbSnap.exists()) {
        Object.entries(fbSnap.val()).forEach(([key, value]) => {
          if (value.studentId === studentId) myFeedbacks[value.eventId] = value;
        });
      }
      container.innerHTML = `
        <div class="events-grid">
          ${regs.map(reg => {
            const ev         = allEvents.find(e => e.id === reg.eventId) || {};
            const isFinished = ev.status === 'finished';
            const fb         = myFeedbacks[reg.eventId];
            let feedbackSection = '';
            if (isFinished) {
              if (fb) {
                const stars = '★'.repeat(fb.rating) + '☆'.repeat(5 - fb.rating);
                feedbackSection = `<div class="feedback-given">
                  <div class="stars">${stars}</div>
                  <div class="comment">${fb.comment || 'No comment added.'}</div>
                </div>`;
              } else {
                feedbackSection = `<div class="feedback-prompt">
                  🎉 This event is done! Leave your feedback.<br/>
                  <button class="btn btn-sm" style="margin-top:8px;background:var(--accent-orange-light);color:var(--accent-orange);border:1px solid rgba(234,88,12,0.2);"
                    onclick="openFeedbackModal('${reg.eventId}','${reg.id}','${(ev.name || '').replace(/'/g, "\\'")}')">
                    Leave Feedback
                  </button>
                </div>`;
              }
            }
            const imgSrc  = ev.imagePath || null;
            const certSrc = reg.certificatePath || null;
            const certSection = certSrc ? `
              <div style="margin-top:12px;border-top:1px solid var(--border);padding-top:12px;">
                <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-secondary);margin-bottom:8px;">🏅 Your Certificate</div>
                <img src="${certSrc}" alt="Certificate"
                  style="width:100%;border-radius:var(--radius);border:1px solid var(--border);cursor:pointer;transition:opacity 0.15s;"
                  onclick="window.open('${certSrc}','_blank')"
                  onmouseover="this.style.opacity='0.85'" onmouseout="this.style.opacity='1'"
                  onerror="this.parentElement.style.display='none'" />
                <a href="${certSrc}" target="_blank" download class="btn btn-sm"
                  style="display:inline-flex;margin-top:8px;background:var(--accent-green-light);color:var(--accent-green);border:1px solid rgba(5,150,105,0.2);text-decoration:none;width:auto;">
                  ⬇ Download Certificate
                </a>
              </div>` : '';
            return `<div class="reg-card">
              ${imgSrc ? `<div class="reg-card-banner"><img src="${imgSrc}" alt="" onerror="this.parentElement.style.display='none'"/></div>` : ''}
              <div class="reg-card-body">
                <h4>${ev.name || reg.eventName || 'Event'}</h4>
                <div style="font-size:12px;color:var(--accent);margin-bottom:6px;font-weight:600;">🏫 ${ev.collegeName || ''}</div>
                <div style="font-size:12px;color:var(--text-secondary);">📅 ${formatDate(ev.date || '')}</div>
                <div style="margin-top:8px;">${getStatusBadge(ev.status || 'unknown')}</div>
                <div style="font-size:11px;color:var(--text-muted);margin-top:6px;">Registered: ${formatDate(new Date(reg.registeredAt).toISOString().split('T')[0])}</div>
                ${feedbackSection}
                ${certSection}
              </div>
            </div>`;
          }).join('')}
        </div>`;
    });
  }).catch(err => {
    container.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h3>Error loading registrations</h3></div>`;
  });
}

// ── Feedback Modal ─────────────────────────────────────────────────────────────
function openFeedbackModal(eventId, regId, eventName) {
  pendingFeedbackEventId = eventId;
  pendingFeedbackRegId   = regId;
  document.getElementById('feedbackModalTitle').textContent = `Feedback — ${eventName}`;
  document.querySelectorAll('#starRating input').forEach(r => r.checked = false);
  document.getElementById('feedbackComment').value = '';
  document.getElementById('feedbackAlert').classList.remove('show');
  document.getElementById('feedbackModal').classList.add('open');
}

function closeFeedbackModal(e) {
  if (!e || e.target === document.getElementById('feedbackModal')) {
    document.getElementById('feedbackModal').classList.remove('open');
    pendingFeedbackEventId = null; pendingFeedbackRegId = null;
  }
}

function submitFeedback() {
  const ratingInput = document.querySelector('#starRating input:checked');
  const comment     = document.getElementById('feedbackComment').value.trim();
  if (!ratingInput) {
    const el = document.getElementById('feedbackAlert');
    el.textContent = 'Please select a star rating.'; el.className = 'alert alert-error show'; return;
  }
  const rating    = parseInt(ratingInput.value);
  const sentiment = rating >= 4 ? 'positive' : rating === 3 ? 'neutral' : 'negative';
  const btn = document.querySelector('#feedbackModal .btn-primary');
  btn.disabled = true; btn.textContent = 'Submitting…';

  db.ref('feedback').push({
    eventId:     pendingFeedbackEventId,
    regId:       pendingFeedbackRegId,
    studentId, studentName, rating, comment, sentiment,
    submittedAt: Date.now()
  })
  .then(() => {
    document.getElementById('feedbackModal').classList.remove('open');
    pendingFeedbackEventId = null; pendingFeedbackRegId = null;
    loadMyRegistrations();
  })
  .catch(err => {
    const el = document.getElementById('feedbackAlert');
    el.textContent = 'Error: ' + err.message; el.className = 'alert alert-error show';
  })
  .finally(() => { btn.disabled = false; btn.textContent = 'Submit Feedback'; });
}

// ── Helpers ────────────────────────────────────────────────────────────────────
function getStatusBadge(status) {
  if (status === 'active')   return `<span class="badge badge-active">● Open</span>`;
  if (status === 'closed')   return `<span class="badge badge-closed">Closed</span>`;
  if (status === 'finished') return `<span class="badge badge-finished">✓ Finished</span>`;
  return `<span class="badge">${status}</span>`;
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ── Init ───────────────────────────────────────────────────────────────────────
loadMyRegIds();
loadBookmarks();
loadEvents();
