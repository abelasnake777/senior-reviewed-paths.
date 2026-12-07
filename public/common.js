// Small shared helpers for all pages.
async function api(url, opts = {}) {
  const res = await fetch(url, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}
const $ = (s) => document.querySelector(s);
const qs = (k) => new URLSearchParams(location.search).get(k);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—');
const tagHtml = (t) => `<span class="tag ${esc(t).replace(/ /g, '-')}">${esc(t)}</span>`;
const initials = (n) => String(n || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
// Wire a group of buttons so one is selected; returns a getter.
function choiceGroup(el, onChange) {
  let value = null;
  el.querySelectorAll('button').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault();
    el.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
    b.classList.add('on'); value = b.dataset.v; onChange && onChange(value);
  }));
  return () => value;
}
