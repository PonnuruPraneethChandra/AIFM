const user = requireSession('employee');
document.getElementById('greeting').textContent = user ? `Hi, ${user.name.split(' ')[0]}` : '';

// ---- Mood selector ----
let selectedMood = null;
const moodOpts = document.querySelectorAll('.mood-opt');
moodOpts.forEach((opt) => {
  opt.addEventListener('click', () => {
    moodOpts.forEach((o) => o.classList.remove('selected'));
    opt.classList.add('selected');
    selectedMood = Number(opt.dataset.value);
  });
});

const errorBox = document.getElementById('error');
function showError(msg) { errorBox.textContent = msg; errorBox.classList.add('show'); }
function hideError() { errorBox.classList.remove('show'); }

const RISK_LABEL = { low: 'Low risk', moderate: 'Moderate risk', high: 'High risk' };

let chart;
function riskLevelFromScore(score) {
  if (score >= 0.66) return 'high';
  if (score >= 0.34) return 'moderate';
  return 'low';
}

function renderChart(checkins) {
  const ctx = document.getElementById('trend-chart');
  const emptyMsg = document.getElementById('trend-empty');
  if (!checkins.length) {
    ctx.style.display = 'none';
    emptyMsg.style.display = 'block';
    return;
  }
  ctx.style.display = 'block';
  emptyMsg.style.display = 'none';

  const ordered = [...checkins].reverse(); // oldest -> newest
  const labels = ordered.map((c) => new Date(c.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
  const scores = ordered.map((c) => Math.round(c.risk_score * 100));

  if (chart) chart.destroy();
  chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Risk score',
        data: scores,
        borderColor: '#2a6267',
        backgroundColor: 'rgba(94,140,119,0.15)',
        tension: 0.35,
        fill: true,
        pointRadius: 3,
        pointBackgroundColor: '#123b3e',
      }],
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        y: { min: 0, max: 100, ticks: { stepSize: 25 }, grid: { color: '#ece7db' } },
        x: { grid: { display: false } },
      },
    },
  });
}

function renderHistory(checkins) {
  const list = document.getElementById('history-list');
  if (!checkins.length) {
    list.innerHTML = '<p class="empty-state">No check-ins yet.</p>';
    return;
  }
  list.innerHTML = checkins
    .slice(0, 8)
    .map((c) => {
      const date = new Date(c.created_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      return `
        <div class="list-item">
          <div>
            <strong>${date}</strong>
            <div class="meta">Mood ${c.mood_score}/5 · PHQ-2 ${c.phq_interest + c.phq_mood}/6</div>
          </div>
          <span class="badge badge-${c.risk_level}"><span class="badge-dot"></span>${RISK_LABEL[c.risk_level]}</span>
        </div>`;
    })
    .join('');
}

async function loadHistory() {
  try {
    const { checkins } = await API.myCheckins();
    renderChart(checkins);
    renderHistory(checkins);
  } catch (err) {
    showError(err.message);
  }
}

function renderResult(data) {
  const box = document.getElementById('result');
  if (data.microIntervention) {
    box.innerHTML = `
      <div class="callout callout-sage">
        <h3>🌿 ${data.microIntervention.title}</h3>
        <p>${data.microIntervention.body}</p>
      </div>`;
  } else if (data.escalation) {
    box.innerHTML = `
      <div class="callout callout-clay">
        <h3>💛 We've flagged this for a care coordinator</h3>
        <p>${data.escalation.message}</p>
      </div>`;
  } else {
    box.innerHTML = '';
  }
}

document.getElementById('checkin-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  hideError();

  if (!selectedMood) {
    showError('Please select a mood before submitting.');
    return;
  }

  const btn = document.getElementById('submit-btn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Submitting...';

  try {
    const payload = {
      moodScore: selectedMood,
      phqInterest: Number(document.getElementById('phq-interest').value),
      phqMood: Number(document.getElementById('phq-mood').value),
      freeText: document.getElementById('free-text').value.trim(),
    };
    const data = await API.submitCheckin(payload);
    renderResult(data);

    // reset form
    document.getElementById('checkin-form').reset();
    moodOpts.forEach((o) => o.classList.remove('selected'));
    selectedMood = null;

    await loadHistory();
  } catch (err) {
    showError(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Submit check-in';
  }
});

loadHistory();
