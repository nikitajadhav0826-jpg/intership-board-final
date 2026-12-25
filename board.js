/* Front end wired to the API. Served by Express from the same origin, so no CORS setup is needed.
   All text from the API is shown with textContent (never innerHTML), so a name or title cannot inject HTML. */
'use strict';

const API = '/api/internships';
const PAGE_SIZE = 10;
const FIELDS = ['name', 'email', 'portfolio_url', 'message'];

const els = {
  filters: document.getElementById('filters'),
  q: document.getElementById('q'),
  domain: document.getElementById('domain'),
  status: document.getElementById('status'),
  state: document.getElementById('state'),
  list: document.getElementById('list'),
  more: document.getElementById('more'),
  dialog: document.getElementById('apply'),
  form: document.getElementById('apply-form'),
  formStatus: document.getElementById('form-status'),
  send: document.getElementById('send'),
};

let page = 1;
let requestId = 0; // ignore answers that arrive after a newer request (fast typing)
let lastOpener = null;
let debounceTimer;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function currentQuery(n) {
  const params = new URLSearchParams({ page: String(n), pageSize: String(PAGE_SIZE) });
  const q = els.q.value.trim();
  if (q) params.set('q', q);
  if (els.domain.value) params.set('domain', els.domain.value);
  const mode = els.filters.elements.mode.value;
  if (mode) params.set('mode', mode);
  return params;
}

function formatDate(iso) {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function card(item) {
  const li = el('li', 'card');
  li.append(el('h3', 'card-title', item.title));
  li.append(el('p', 'card-meta', `${item.domain} \u00b7 ${item.mode} \u00b7 ${item.location}`));
  const chips = el('ul', 'chips');
  chips.setAttribute('aria-label', 'Skills');
  item.skills.forEach((skill) => chips.append(el('li', '', skill)));
  li.append(chips);
  if (item.summary) li.append(el('p', 'card-summary', item.summary));
  const openings = `${item.openings} ${item.openings === 1 ? 'opening' : 'openings'}`;
  li.append(el('p', 'card-facts', `${openings} \u00b7 ${item.duration_weeks} weeks \u00b7 Apply by ${formatDate(item.apply_by)}`));

  const button = el('button', 'apply-btn', item.applications_open ? 'Apply' : 'Applications closed');
  button.type = 'button';
  button.setAttribute('aria-label', `${item.applications_open ? 'Apply for' : 'Applications closed for'} ${item.title}`);
  if (item.applications_open) button.addEventListener('click', () => openApply(item, button));
  else button.disabled = true;
  li.append(button);
  return li;
}

function showState(kind, message, actionLabel, action) {
  els.state.replaceChildren();
  els.state.hidden = !kind;
  els.state.removeAttribute('role');
  if (!kind) return;
  if (kind === 'error') els.state.setAttribute('role', 'alert');
  els.state.append(el('p', '', message));
  if (actionLabel) {
    const b = el('button', 'state-btn', actionLabel);
    b.type = 'button';
    b.addEventListener('click', action);
    els.state.append(b);
  }
}

function clearFilters() {
  els.filters.reset();
  loadPage(1);
  els.q.focus();
}

async function loadPage(n) {
  const mine = ++requestId;
  const appending = n > 1;
  els.list.setAttribute('aria-busy', 'true');
  els.status.textContent = 'Loading internships...';
  els.more.disabled = true;
  if (!appending) { showState(null); els.list.replaceChildren(); els.more.hidden = true; }
  try {
    const { status, body } = await Net.fetchJson(`${API}?${currentQuery(n)}`);
    if (mine !== requestId) return; // a newer request replaced this one
    if (status !== 200) throw new Error(body?.error?.message || `HTTP ${status}`);
    const { data, pagination } = body;
    page = n;
    if (!appending) els.list.replaceChildren();
    data.forEach((item) => els.list.append(card(item)));
    const shown = els.list.children.length;
    els.status.textContent = pagination.total === 0 ? 'No internships found.' : `Showing ${shown} of ${pagination.total}`;
    els.more.hidden = page >= pagination.totalPages;
    if (pagination.total === 0) showState('empty', 'No internships match. Try a different word or filter.', 'Clear filters', clearFilters);
    else showState(null);
  } catch (error) {
    if (mine !== requestId) return;
    els.status.textContent = '';
    showState('error', 'We could not load internships. Check your connection and try again.', 'Retry', () => loadPage(n));
  } finally {
    if (mine === requestId) {
      els.list.setAttribute('aria-busy', 'false');
      els.more.disabled = false;
    }
  }
}

/* ---------- Application dialog ---------- */

function showFieldErrors(errors) {
  for (const field of FIELDS) {
    const p = document.getElementById(`${field}-error`);
    const input = document.getElementById(field);
    p.hidden = !errors[field];
    p.textContent = errors[field] || '';
    input.setAttribute('aria-invalid', errors[field] ? 'true' : 'false');
  }
}

function setFormStatus(message, kind) {
  els.formStatus.textContent = message;
  els.formStatus.className = kind ? `is-${kind}` : '';
}

function openApply(item, opener) {
  lastOpener = opener;
  els.form.reset();
  showFieldErrors({});
  setFormStatus('', null);
  els.form.elements.internship_id.value = item.id;
  document.getElementById('apply-title').textContent = `Apply: ${item.title}`;
  document.getElementById('apply-sub').textContent = item.organisation;
  els.dialog.showModal();
  document.getElementById('name').focus();
}

function focusFirstError(errors) {
  const first = FIELDS.find((f) => errors[f]);
  if (first) document.getElementById(first).focus();
}

els.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(els.form));
  setFormStatus('', null);
  const check = ApplyRules.validateApplication(data);
  showFieldErrors(check.errors);
  if (!check.ok) {
    focusFirstError(check.errors);
    return;
  }

  els.send.disabled = true; // no double submits
  els.send.setAttribute('aria-busy', 'true');
  setFormStatus('Sending...', null);
  try {
    // retries: 0, because a POST should not be repeated automatically.
    const { status, body } = await Net.fetchJson(`${API}/${encodeURIComponent(data.internship_id)}/applications`, {
      retries: 0,
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(check.clean),
      },
    });
    if (status === 201) {
      setFormStatus('Application sent. Good luck!', 'ok');
      els.form.reset();
      setTimeout(() => { if (els.dialog.open) els.dialog.close(); }, 1500);
    } else if (status === 400 && body?.error?.details) {
      const errors = {};
      body.error.details.forEach((d) => { errors[d.field] = d.message; });
      showFieldErrors(errors);
      focusFirstError(errors);
      setFormStatus('Please fix the highlighted fields.', 'error');
    } else {
      // 404, 409 (closed or duplicate) and 429 (rate limit) all carry a clear message from the server.
      setFormStatus(body?.error?.message || 'Something went wrong. Please try again.', 'error');
    }
  } catch (error) {
    setFormStatus('We could not reach the server. Please try again.', 'error');
  } finally {
    els.send.disabled = false;
    els.send.removeAttribute('aria-busy');
  }
});

document.getElementById('cancel').addEventListener('click', () => els.dialog.close());
els.dialog.addEventListener('click', (e) => { if (e.target === els.dialog) els.dialog.close(); });
els.dialog.addEventListener('close', () => { if (lastOpener) lastOpener.focus(); });

/* ---------- Filters and paging ---------- */
els.q.addEventListener('input', () => { clearTimeout(debounceTimer); debounceTimer = setTimeout(() => loadPage(1), 250); });
// The search box is handled by 'input'. Ignore its 'change' (fires on Tab) so cards are not re-drawn under the keyboard.
els.filters.addEventListener('change', (e) => { if (e.target !== els.q) loadPage(1); });
els.filters.addEventListener('submit', (e) => e.preventDefault());
els.more.addEventListener('click', () => loadPage(page + 1));

loadPage(1);
