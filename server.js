const express = require('express');
const path = require('path');
const fs = require('fs');
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Persistencia ──────────────────────────────────────────────
const DATA_FILE = path.join(__dirname, 'data.json');

function loadState() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed.lists) {
        parsed.lists = parsed.lists.map(l => ({
          ...l,
          usedWords:   l.usedWords   || [],
          type:        l.type        || 'normal',
          grade:       l.grade       || '',
          listLetter:  l.listLetter  || null,
          listNumber:  l.listNumber  || null,
        }));
      }
      if (parsed.masterRoundModal === undefined) parsed.masterRoundModal = false;
      return parsed;
    }
  } catch (e) {
    console.error('⚠️  Error leyendo data.json:', e.message);
  }
  return {
    lists: [],
    activeListId: null,
    currentWord: null,
    spinning: false,
    masterRoundActive: false,
    masterRoundModal: false,    // true mientras el host tiene el modal MR abierto
    masterRoundListId: null,
    masterRoundWords: [],
    masterRoundNumber: null,
    masterRoundGrade: null,
  };
}

function saveState() {
  try { fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2)); }
  catch (e) { console.error('⚠️  Error guardando data.json:', e.message); }
}

let state = loadState();

// ─── SSE ───────────────────────────────────────────────────────
let clients = [];
function broadcast(data) {
  const payload = `data: ${JSON.stringify(data)}\n\n`;
  clients.forEach(res => { try { res.write(payload); } catch (e) {} });
}

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();
  res.write(`data: ${JSON.stringify({ type: 'state', state })}\n\n`);
  clients.push(res);
  const ka = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) { clearInterval(ka); } }, 20000);
  req.on('close', () => { clearInterval(ka); clients = clients.filter(c => c !== res); });
});

// ─── State ─────────────────────────────────────────────────────
app.get('/api/state', (req, res) => res.json(state));

// ─── Spin ──────────────────────────────────────────────────────
app.post('/api/spin', (req, res) => {
  const { word, isMasterRound } = req.body;
  state.spinning = false;
  state.currentWord = word;

  if (!isMasterRound && state.activeListId && word) {
    const list = state.lists.find(l => l.id === state.activeListId);
    if (list) {
      if (!list.usedWords) list.usedWords = [];
      if (!list.usedWords.includes(word)) list.usedWords.push(word);
    }
  }

  if (isMasterRound && state.masterRoundListId && word) {
    const list = state.lists.find(l => l.id === state.masterRoundListId);
    if (list) {
      if (!list.usedWords) list.usedWords = [];
      if (!list.usedWords.includes(word)) list.usedWords.push(word);
    }
  }

  saveState();
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

app.post('/api/spinning', (req, res) => {
  state.spinning = req.body.spinning;
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

app.post('/api/lists/:id/reset', (req, res) => {
  const list = state.lists.find(l => l.id === req.params.id);
  if (!list) return res.status(404).json({ error: 'Not found' });
  list.usedWords = [];
  state.currentWord = null;
  saveState();
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

// ─── Master Round ──────────────────────────────────────────────

// Abre el modal MR en el host → Guest muestra pantalla de espera MR
app.post('/api/master-round/modal-open', (req, res) => {
  state.masterRoundModal = true;
  state.currentWord = null;
  saveState();
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

// Cierra el modal sin confirmar → Guest vuelve al estado inicial
app.post('/api/master-round/modal-close', (req, res) => {
  state.masterRoundModal = false;
  saveState();
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

// Confirma la MR con número y grado seleccionados
app.post('/api/master-round/activate', (req, res) => {
  const { number, grade } = req.body;

  const mrList = state.lists.find(l =>
    l.type === 'masterRound' &&
    l.grade === grade &&
    l.listNumber === number
  );

  state.masterRoundActive  = true;
  state.masterRoundModal   = false;
  state.masterRoundNumber  = number;
  state.masterRoundGrade   = grade;
  state.masterRoundListId  = mrList ? mrList.id : null;
  state.masterRoundWords   = mrList ? mrList.words : [];

  saveState();
  broadcast({ type: 'state', state });
  res.json({ ok: true, mrList: mrList || null });
});

app.post('/api/master-round/deactivate', (req, res) => {
  state.masterRoundActive  = false;
  state.masterRoundModal   = false;
  state.masterRoundListId  = null;
  state.masterRoundWords   = [];
  state.masterRoundNumber  = null;
  state.masterRoundGrade   = null;
  state.currentWord        = null;
  saveState();
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

// ─── Lists CRUD ────────────────────────────────────────────────
app.get('/api/lists', (req, res) => {
  let result = state.lists;
  if (req.query.type)  result = result.filter(l => l.type  === req.query.type);
  if (req.query.grade) result = result.filter(l => l.grade === req.query.grade);
  res.json(result);
});

app.post('/api/lists', (req, res) => {
  const { name, words, type, grade, listLetter, listNumber } = req.body;
  const list = {
    id: 'list_' + Date.now(),
    name: name || '',
    words: words || [],
    usedWords: [],
    type: type || 'normal',
    grade: grade || '',
    listLetter: listLetter || null,
    listNumber: listNumber != null ? parseInt(listNumber) : null,
  };
  state.lists.push(list);
  saveState();
  broadcast({ type: 'state', state });
  res.json(list);
});

app.put('/api/lists/:id', (req, res) => {
  const list = state.lists.find(l => l.id === req.params.id);
  if (!list) return res.status(404).json({ error: 'Not found' });
  const { name, words, grade, listLetter, listNumber } = req.body;
  if (name       !== undefined) list.name       = name;
  if (words      !== undefined) list.words      = words;
  if (grade      !== undefined) list.grade      = grade;
  if (listLetter !== undefined) list.listLetter = listLetter;
  if (listNumber !== undefined) list.listNumber = parseInt(listNumber);
  saveState();
  broadcast({ type: 'state', state });
  res.json(list);
});

app.delete('/api/lists/:id', (req, res) => {
  state.lists = state.lists.filter(l => l.id !== req.params.id);
  if (state.activeListId     === req.params.id) { state.activeListId = null; state.currentWord = null; }
  if (state.masterRoundListId === req.params.id) { state.masterRoundListId = null; state.masterRoundWords = []; }
  saveState();
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

app.post('/api/lists/:id/activate', (req, res) => {
  state.activeListId       = req.params.id;
  state.currentWord        = null;
  state.masterRoundActive  = false;
  state.masterRoundModal   = false;
  state.masterRoundListId  = null;
  state.masterRoundWords   = [];
  state.masterRoundNumber  = null;
  state.masterRoundGrade   = null;
  saveState();
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

// ─── Bulk import ───────────────────────────────────────────────
app.post('/api/lists/bulk', (req, res) => {
  const { lists } = req.body;
  if (!Array.isArray(lists)) return res.status(400).json({ error: 'lists must be an array' });
  const created = [];
  for (const l of lists) {
    const list = {
      id: 'list_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name: l.name || '',
      words: Array.isArray(l.words) ? l.words : [],
      usedWords: [],
      type: l.type || 'normal',
      grade: l.grade || '',
      listLetter: l.listLetter || null,
      listNumber: l.listNumber != null ? parseInt(l.listNumber) : null,
    };
    state.lists.push(list);
    created.push(list);
  }
  saveState();
  broadcast({ type: 'state', state });
  res.json({ ok: true, created });
});

// ─── Start ─────────────────────────────────────────────────────
const PORT = process.env.PORT || 3080;
app.listen(PORT, () => console.log(`🐝 Spelling Bee server running on http://localhost:${PORT}`));