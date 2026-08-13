const user = requireSession('coordinator');
document.getElementById('greeting').textContent = user ? `Hi, ${user.name.split(' ')[0]}` : '';

const errorBox = document.getElementById('error');
function showError(msg) { errorBox.textContent = msg; errorBox.classList.add('show'); }
function hideError() { errorBox.classList.remove('show'); }

let currentStatus = 'open';

const tabs = document.querySelectorAll('.auth-tab');
tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    tabs.forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    currentStatus = tab.dataset.status;
    loadAlerts();
  });
});

async function loadStats() {
  try {
    const stats = await API.alertStats();
    document.getElementById('stats').innerHTML = `
      <div class="stat"><div class="num">${stats.open}</div><div class="label">Open alerts</div></div>
      <div class="stat"><div class="num">${stats.resolved}</div><div class="label">Resolved this run</div></div>
      <div class="stat"><div class="num">${stats.totalCheckins}</div><div class="label">Total check-ins logged</div></div>
    `;
  } catch (err) {
    showError(err.message);
  }
}

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function renderAlerts(alerts) {
  const list = document.getElementById('alerts-list');
  if (!alerts.length) {
    list.innerHTML = `<div class="empty-state">No ${currentStatus} alerts right now.</div>`;
    return;
  }

  list.innerHTML = alerts
    .map((a) => {
      const crisisTag = a.crisis_flag ? '<span class="badge badge-high"><span class="badge-dot"></span>Crisis language</span>' : '';
      const notes = a.coordinator_notes
        ? `<div class="note"><strong>Notes:</strong> ${escapeHtml(a.coordinator_notes)}</div>`
        : '';
      const freeText = a.free_text
        ? `<div class="note">"${escapeHtml(a.free_text)}"</div>`
        : '';

      const actions = a.status === 'resolved'
        ? ''
        : `
          <div style="display:flex; gap:8px; margin-top:10px;">
            ${a.status === 'open' ? `<button class="btn btn-secondary btn-sm" data-action="reviewed" data-id="${a.id}">Mark reviewed</button>` : ''}
            <button class="btn btn-primary btn-sm" data-action="resolved" data-id="${a.id}">Mark resolved</button>
            <button class="btn btn-ghost btn-sm" data-action="note" data-id="${a.id}">Add note</button>
          </div>`;

      return `
        <div class="list-item" style="display:block;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start;">
            <div>
              <strong>${escapeHtml(a.user_name)}</strong> <span class="meta">(${escapeHtml(a.user_email)})</span>
              <div class="meta">Check-in: ${formatDate(a.checkin_created_at)} · Mood ${a.mood_score}/5 · PHQ-2 ${a.phq_interest + a.phq_mood}/6 · Risk ${Math.round(a.risk_score * 100)}/100</div>
            </div>
            <div style="display:flex; gap:6px;">
              <span class="badge badge-${a.risk_level}"><span class="badge-dot"></span>${a.risk_level}</span>
              ${crisisTag}
            </div>
          </div>
          ${freeText}
          ${notes}
          ${actions}
        </div>`;
    })
    .join('');

  list.querySelectorAll('button[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => handleAction(btn.dataset.id, btn.dataset.action));
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function handleAction(id, action) {
  hideError();
  try {
    if (action === 'note') {
      const notes = prompt('Add a coordinator note for this case:');
      if (notes === null || !notes.trim()) return;
      await API.updateAlert(id, { notes: notes.trim() });
    } else {
      await API.updateAlert(id, { status: action });
    }
    await loadAlerts();
    await loadStats();
  } catch (err) {
    showError(err.message);
  }
}

async function loadAlerts() {
  hideError();
  try {
    const { alerts } = await API.alerts(currentStatus);
    renderAlerts(alerts);
  } catch (err) {
    showError(err.message);
  }
}

loadStats();
loadAlerts();
