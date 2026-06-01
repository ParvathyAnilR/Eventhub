// superadmin-dashboard.js
if (!sessionStorage.getItem('adminLoggedIn')) window.location.href = 'superadmin-login.html';

function logout() {
  sessionStorage.removeItem('adminLoggedIn');
  window.location.href = 'superadmin-login.html';
}

function showAlert(id, type, msg) {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.className = `alert alert-${type} show`;
  setTimeout(() => el.classList.remove('show'), 5000);
}

// ── Register College ───────────────────────────────────────────────────────────
function registerCollege() {
  const name     = document.getElementById('collegeName').value.trim();
  const code     = document.getElementById('collegeCode').value.trim().toUpperCase();
  const username = document.getElementById('collegeUsername').value.trim();
  const password = document.getElementById('collegePassword').value;

  if (!name || !code || !username || !password) {
    showAlert('formAlert', 'error', 'All fields are required.');
    return;
  }
  if (password.length < 6) {
    showAlert('formAlert', 'error', 'Password must be at least 6 characters.');
    return;
  }

  const btn = document.getElementById('registerBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Registering…'; }

  // Check if username already taken
  db.ref('colleges').orderByChild('username').equalTo(username).once('value')
    .then(snap => {
      if (snap.exists()) {
        showAlert('formAlert', 'error', 'Username already taken. Choose a different one.');
        if (btn) { btn.disabled = false; btn.textContent = 'Register College'; }
        return;
      }

      return db.ref('colleges').push({
        name, code, username, password,
        createdAt: Date.now()
      });
    })
    .then(ref => {
      if (!ref) return; // was blocked above
      showAlert('formAlert', 'success', `College "${name}" registered successfully!`);
      ['collegeName', 'collegeCode', 'collegeUsername', 'collegePassword']
        .forEach(id => document.getElementById(id).value = '');
      if (btn) { btn.disabled = false; btn.textContent = 'Register College'; }
    })
    .catch(err => {
      showAlert('formAlert', 'error', 'Error: ' + err.message);
      if (btn) { btn.disabled = false; btn.textContent = 'Register College'; }
    });
}

// ── Load & List Colleges ───────────────────────────────────────────────────────
function loadColleges() {
  db.ref('colleges').on('value', snap => {
    const list    = document.getElementById('collegeList');
    const countEl = document.getElementById('totalColleges');

    if (!snap.exists() || snap.numChildren() === 0) {
      countEl.textContent = '0';
      list.innerHTML = `
        <div class="empty-state">
          <div class="icon">🏫</div>
          <h3>No colleges yet</h3>
          <p>Register your first college using the form.</p>
        </div>`;
      return;
    }

    const colleges = [];
    snap.forEach(child => {
      const val = child.val();
      // Guard against any malformed entries
      if (val && typeof val === 'object' && val.name && val.username) {
        colleges.push({ id: child.key, ...val });
      }
    });

    countEl.textContent = colleges.length;

    if (colleges.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <div class="icon">🏫</div>
          <h3>No colleges yet</h3>
          <p>Register your first college using the form.</p>
        </div>`;
      return;
    }

    list.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>College</th>
              <th>Code</th>
              <th>Username</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${colleges.map(c => `
              <tr>
                <td>
                  <div style="font-weight:700;font-size:13px;">${c.name}</div>
                  <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">
                    Added ${c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN') : 'N/A'}
                  </div>
                </td>
                <td><span class="badge badge-category">${c.code}</span></td>
                <td><span style="font-family:var(--font-mono);font-size:12px;color:var(--accent);">${c.username}</span></td>
                <td>
                  <button
                    class="btn btn-sm btn-danger"
                    onclick="deleteCollege('${c.id}', '${c.name.replace(/'/g, "\\'")}')">
                    Remove
                  </button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }, err => {
    console.error('Firebase error loading colleges:', err);
    document.getElementById('collegeList').innerHTML = `
      <div class="empty-state">
        <div class="icon">⚠️</div>
        <h3>Failed to load</h3>
        <p>Check your Firebase database rules.</p>
      </div>`;
  });
}

// ── Global Stats ───────────────────────────────────────────────────────────────
function loadGlobalStats() {
  db.ref('students').once('value').then(snap => {
    document.getElementById('totalStudents').textContent = snap.exists() ? snap.numChildren() : 0;
  }).catch(() => { document.getElementById('totalStudents').textContent = '—'; });

  db.ref('events').once('value').then(snap => {
    document.getElementById('totalEventsAdmin').textContent = snap.exists() ? snap.numChildren() : 0;
  }).catch(() => { document.getElementById('totalEventsAdmin').textContent = '—'; });

  db.ref('feedback').once('value').then(snap => {
    document.getElementById('totalFeedbacks').textContent = snap.exists() ? snap.numChildren() : 0;
  }).catch(() => { document.getElementById('totalFeedbacks').textContent = '—'; });
}

// ── Delete College (Cascade) ───────────────────────────────────────────────────
async function deleteCollege(id, name) {
  if (!confirm(`Permanently remove college "${name}"?\n⚠️ This will also delete ALL events, registrations, and feedback associated with this college.`)) return;

  try {
    const updates = {};
    updates[`colleges/${id}`] = null;

    // 1. Find all events for this college
    const eventSnap = await db.ref('events').orderByChild('collegeId').equalTo(id).once('value');
    
    if (eventSnap.exists()) {
      const events = eventSnap.val();
      for (const eventId in events) {
        // Mark event for deletion
        updates[`events/${eventId}`] = null;
        
        // 2. Find and mark registrations for this event
        const regSnap = await db.ref('registrations').orderByChild('eventId').equalTo(eventId).once('value');
        if (regSnap.exists()) {
          Object.keys(regSnap.val()).forEach(regId => {
            updates[`registrations/${regId}`] = null;
          });
        }

        // 3. Find and mark feedback for this event
        const feedSnap = await db.ref('feedback').orderByChild('eventId').equalTo(eventId).once('value');
        if (feedSnap.exists()) {
          Object.keys(feedSnap.val()).forEach(feedId => {
            updates[`feedback/${feedId}`] = null;
          });
        }
      }
    }

    // 4. Perform atomic update (multi-path delete)
    await db.ref().update(updates);
    
    showAlert('formAlert', 'success', `College "${name}" and all associated data removed successfully.`);
    
    // 5. Refresh global stats if they were visible
    if (typeof loadGlobalStats === 'function') loadGlobalStats();

  } catch (err) {
    console.error('Cascade delete error:', err);
    alert('Error removing college: ' + err.message);
  }
}

// ── Init ───────────────────────────────────────────────────────────────────────
loadColleges();
loadGlobalStats();