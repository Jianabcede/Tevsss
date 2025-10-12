const form = document.getElementById('planner-form');
const statusEl = document.getElementById('status');
const results = document.getElementById('results');
const allocationsTable = document.getElementById('allocations');
const planTitle = document.getElementById('plan-title');
const timelineEl = document.getElementById('timeline');
const notesEl = document.getElementById('notes');

function serializeForm(formEl) {
  const data = new FormData(formEl);
  const priorities = data.getAll('priorities');
  return {
    coupleNames: data.get('coupleNames') || undefined,
    date: data.get('date') || undefined,
    budget: Number(data.get('budget')) || undefined,
    guests: Number(data.get('guests')) || undefined,
    style: data.get('style') || undefined,
    location: data.get('location') || undefined,
    priorities,
  };
}

function renderPlan(plan) {
  results.hidden = false;
  planTitle.textContent = `${plan.title} — ${plan.date} • ${plan.guests} guests • $${plan.budget.toLocaleString()}`;

  allocationsTable.innerHTML = '';
  const header = document.createElement('tr');
  header.innerHTML = '<th>Item</th><th style="text-align:right">Amount</th>';
  allocationsTable.appendChild(header);

  for (const a of plan.allocations || []) {
    const tr = document.createElement('tr');
    const tdItem = document.createElement('td');
    const tdAmt = document.createElement('td');
    tdItem.textContent = a.item;
    tdAmt.textContent = `$${Number(a.amount || 0).toLocaleString()}`;
    tdAmt.style.textAlign = 'right';
    tr.appendChild(tdItem);
    tr.appendChild(tdAmt);
    allocationsTable.appendChild(tr);
  }

  timelineEl.innerHTML = '';
  for (const block of plan.timeline || []) {
    const wrapper = document.createElement('div');
    const when = document.createElement('div');
    const ul = document.createElement('ul');
    when.className = 'muted';
    when.textContent = block.when;
    for (const t of block.tasks || []) {
      const li = document.createElement('li');
      li.textContent = t;
      ul.appendChild(li);
    }
    wrapper.appendChild(when);
    wrapper.appendChild(ul);
    timelineEl.appendChild(wrapper);
  }

  notesEl.innerHTML = '';
  for (const n of plan.notes || []) {
    const li = document.createElement('li');
    li.textContent = n;
    notesEl.appendChild(li);
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  statusEl.hidden = false;
  statusEl.textContent = 'Generating plan...';
  try {
    const payload = serializeForm(form);
    const res = await fetch('/api/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    renderPlan(json.plan);
    statusEl.textContent = json.provider === 'openai' ? 'AI plan generated.' : 'Heuristic plan generated.';
  } catch (err) {
    console.error(err);
    statusEl.textContent = 'Something went wrong. Please try again.';
  }
});

