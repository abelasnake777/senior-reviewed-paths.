// Senior-Reviewed Paths — simple concierge MVP server.
// No dependencies: run with `node server.js` and open http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || 'admin';
const DB_FILE = path.join(process.env.DATA_DIR || __dirname, 'data.json');
const PUBLIC = path.join(__dirname, 'public');
const DAY = 24 * 60 * 60 * 1000;
const REREVIEW_DAYS = 90;
const SURVEY_DAYS = 14;

const ROLES = ['Backend developer', 'Frontend developer', 'Data professional'];
const LEVELS = ['0 to 2 years', '2 to 4 years', '4+ years'];

// ---------- storage ----------
function load() {
  if (!fs.existsSync(DB_FILE)) {
    const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
    save(seed);
    return seed;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
function save(db) { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }
const id = () => crypto.randomBytes(6).toString('hex');
const now = () => new Date().toISOString();

// ---------- helpers ----------
function send(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
  });
}
function freshness(p) {
  if (!p.lastReviewedAt) return { due: null, outdated: false };
  const due = new Date(new Date(p.lastReviewedAt).getTime() + REREVIEW_DAYS * DAY);
  return { due: due.toISOString(), outdated: Date.now() > due.getTime() };
}
// What a learner may see: only approved paths (guardrail: nothing unreviewed is shown).
function publicPath(p) {
  if (!p || p.status !== 'approved') return null;
  return {
    id: p.id, role: p.role, experience: p.experience, skills: p.skills,
    reviewer: p.reviewer, approvedAt: p.approvedAt, lastReviewedAt: p.lastReviewedAt,
    unsureNote: p.unsureNote || '', sample: !!p.sample, ...freshness(p),
  };
}
const findPath = (db, role, experience) => db.paths.find((p) => p.role === role && p.experience === experience);

// ---------- API ----------
async function api(req, res, url) {
  const db = load();
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
  const m = req.method;

  // Options for the form
  if (m === 'GET' && parts[1] === 'options') return send(res, 200, { roles: ROLES, levels: LEVELS });

  // Learner signs up: role + experience + email
  if (m === 'POST' && parts[1] === 'users' && !parts[2]) {
    const b = await readBody(req);
    if (!ROLES.includes(b.role) || !LEVELS.includes(b.experience) || !/^\S+@\S+\.\S+$/.test(b.email || ''))
      return send(res, 400, { error: 'Please choose a role, experience and a valid email.' });
    const user = { id: id(), email: b.email.trim(), role: b.role, experience: b.experience,
      createdAt: now(), firstViewedAt: null, startedAt: null, done: [], survey: null };
    db.users.push(user); save(db);
    return send(res, 201, { id: user.id });
  }

  // Learner views their path
  if (m === 'GET' && parts[1] === 'users' && parts[2] && !parts[3]) {
    const user = db.users.find((u) => u.id === parts[2]);
    if (!user) return send(res, 404, { error: 'Not found' });
    const p = publicPath(findPath(db, user.role, user.experience));
    if (p && !user.firstViewedAt) { user.firstViewedAt = now(); save(db); }
    return send(res, 200, { user: { id: user.id, role: user.role, experience: user.experience,
      startedAt: user.startedAt, done: user.done, surveyDone: !!user.survey }, path: p });
  }

  // Learner: "I started step 1" and progress ticks
  if (m === 'POST' && parts[1] === 'users' && parts[3] === 'progress') {
    const user = db.users.find((u) => u.id === parts[2]);
    if (!user) return send(res, 404, { error: 'Not found' });
    const b = await readBody(req);
    if (b.started && !user.startedAt) user.startedAt = now();
    if (Array.isArray(b.done)) user.done = b.done.filter(Number.isInteger);
    save(db);
    return send(res, 200, { startedAt: user.startedAt, done: user.done });
  }

  // 14-day survey (max 3 questions)
  if (m === 'POST' && parts[1] === 'users' && parts[3] === 'survey') {
    const user = db.users.find((u) => u.id === parts[2]);
    if (!user) return send(res, 404, { error: 'Not found' });
    const b = await readBody(req);
    const ok = ['yes', 'partly', 'no'].includes(b.followed)
      && ['senior', 'role', 'easy'].includes(b.mattered)
      && [1, 2, 3, 4, 5].includes(b.confidence);
    if (!ok) return send(res, 400, { error: 'Please answer all three questions.' });
    user.survey = { followed: b.followed, mattered: b.mattered, confidence: b.confidence, at: now() };
    save(db);
    return send(res, 200, { ok: true });
  }

  // Reviewer: open a review link (no account)
  if (parts[1] === 'review' && parts[2]) {
    const p = db.paths.find((x) => x.reviewToken === parts[2]);
    if (!p) return send(res, 404, { error: 'This review link is not valid.' });
    if (m === 'GET') return send(res, 200, { role: p.role, experience: p.experience, skills: p.skills,
      status: p.status, reviewer: p.reviewer });
    if (m === 'POST') {
      const b = await readBody(req);
      const r = b.reviewer || {};
      if (!r.name || !r.title || !r.company) return send(res, 400, { error: 'Please add your name, title and company.' });
      if (!['approve', 'edit', 'reject'].includes(b.decision)) return send(res, 400, { error: 'Unknown decision.' });
      if (b.decision === 'approve' && !b.agree) return send(res, 400, { error: 'Please agree to be named as the reviewer.' });
      // Apply keep / change / remove marks
      const marks = Array.isArray(b.marks) ? b.marks : [];
      const newSkills = [];
      p.skills.forEach((s, i) => {
        const mk = marks[i] || { action: 'keep' };
        if (mk.action === 'remove') return;
        if (mk.action === 'change') newSkills.push({ name: (mk.name || s.name).trim(), tag: mk.tag || s.tag });
        else newSkills.push(s);
      });
      p.reviewer = { name: r.name.trim(), title: r.title.trim(), company: r.company.trim() };
      p.unsureNote = (b.unsureNote || '').trim();
      p.reviewNote = (b.note || '').trim();
      p.reviewMinutes = typeof b.minutes === 'number' ? Math.round(b.minutes * 10) / 10 : null;
      p.history.push({ decision: b.decision, at: now(), by: p.reviewer.name, minutes: p.reviewMinutes });
      if (b.decision === 'approve') {
        if (!newSkills.length) return send(res, 400, { error: 'A path needs at least one skill.' });
        p.skills = newSkills; p.status = 'approved'; p.approvedAt = now(); p.lastReviewedAt = now(); p.sample = false;
      } else if (b.decision === 'edit') {
        p.skills = newSkills; p.status = 'changes requested';
      } else {
        p.status = 'rejected';
      }
      save(db);
      return send(res, 200, { status: p.status });
    }
  }

  // ---------- owner (admin) ----------
  if (parts[1] === 'admin') {
    if (req.headers['x-admin-key'] !== ADMIN_KEY) return send(res, 401, { error: 'Wrong admin key' });

    if (m === 'GET' && parts[2] === 'overview') {
      const paths = db.paths.map((p) => ({ ...p, ...freshness(p) }));
      const users = db.users.map((u) => ({ ...u,
        surveyDue: !!u.firstViewedAt && !u.survey && Date.now() - new Date(u.firstViewedAt).getTime() >= SURVEY_DAYS * DAY }));
      const answered = users.filter((u) => u.survey);
      const engaged = users.filter((u) => u.startedAt || (u.survey && u.survey.followed !== 'no'));
      const becauseSenior = answered.filter((u) => u.survey.followed !== 'no' && u.survey.mattered === 'senior');
      const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
      const stats = {
        users: users.length, answered: answered.length,
        followedBecauseSenior: pct(becauseSenior.length, answered.length),
        engaged: pct(engaged.length, users.length),
        avgConfidence: answered.length ? +(answered.reduce((s, u) => s + u.survey.confidence, 0) / answered.length).toFixed(1) : null,
        pathsApproved: db.paths.filter((p) => p.status === 'approved').length,
        avgReviewMinutes: (() => { const t = db.paths.flatMap((p) => p.history).filter((h) => h.minutes != null);
          return t.length ? +(t.reduce((s, h) => s + h.minutes, 0) / t.length).toFixed(1) : null; })(),
      };
      return send(res, 200, { paths, users, stats, roles: ROLES, levels: LEVELS, surveyDays: SURVEY_DAYS });
    }

    // Create or update a draft path (AI-drafted or hand-written; never shown until a senior approves)
    if (m === 'POST' && parts[2] === 'paths' && !parts[3]) {
      const b = await readBody(req);
      if (!ROLES.includes(b.role) || !LEVELS.includes(b.experience)) return send(res, 400, { error: 'Bad role or experience' });
      const skills = (b.skills || []).filter((s) => s && s.name).map((s) => ({ name: s.name.trim(), tag: s.tag || 'In demand' }));
      if (!skills.length) return send(res, 400, { error: 'Add at least one skill' });
      let p = findPath(db, b.role, b.experience);
      if (!p) { p = { id: id(), role: b.role, experience: b.experience, history: [] }; db.paths.push(p); }
      // Any content change sends it back to draft and needs a fresh senior review.
      Object.assign(p, { skills, status: 'draft', sample: false, reviewToken: p.reviewToken || id() + id() });
      save(db);
      return send(res, 200, p);
    }
  }
  return send(res, 404, { error: 'Not found' });
}

// ---------- static files ----------
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const ROUTES = { '/': 'index.html', '/path': 'path.html', '/review': 'review.html', '/survey': 'survey.html', '/admin': 'admin.html' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/api/')) return api(req, res, url).catch((e) => { console.error(e); send(res, 500, { error: 'Server error' }); });
  const file = path.join(PUBLIC, ROUTES[url.pathname] || path.normalize(url.pathname).replace(/^([/\\])+/, ''));
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`Senior-Reviewed Paths running at http://localhost:${PORT}  (admin key: ${ADMIN_KEY})`));
