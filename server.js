const express = require('express');
const path = require('path');
const fs = require('fs');
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Persistencia en data.json ────────────────────────────────
const DATA_FILE = path.join(__dirname, 'data.json');

function loadState() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      // Asegurar que cada lista tenga usedWords
      if (parsed.lists) {
        parsed.lists = parsed.lists.map(l => ({
          ...l,
          usedWords: l.usedWords || []
        }));
      }
      return parsed;
    }
  } catch (e) {
    console.error('⚠️  Error leyendo data.json, usando estado vacío:', e.message);
  }
  return { lists: [], activeListId: null, currentWord: null, spinning: false };
}

function saveState() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2));
  } catch (e) {
    console.error('⚠️  Error guardando data.json:', e.message);
  }
}

// ─── In-memory state (cargado desde disco al arrancar) ─────────
let state = loadState();

// ─── SSE clients ───────────────────────────────────────────────
let clients = [];

function broadcast(data) {
  const payload = `data: ${JSON.stringify(data)}\n\n`;
  clients.forEach(res => res.write(payload));
}

// ─── SSE endpoint (guests subscribe here) ─────────────────────
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  res.write(`data: ${JSON.stringify({ type: 'state', state })}\n\n`);

  clients.push(res);
  console.log(`Client connected. Total: ${clients.length}`);

  req.on('close', () => {
    clients = clients.filter(c => c !== res);
    console.log(`Client disconnected. Total: ${clients.length}`);
  });
});

// ─── Get current state ────────────────────────────────────────
app.get('/api/state', (req, res) => {
  res.json(state);
});

// ─── Host pushes full state update ───────────────────────────
app.post('/api/state', (req, res) => {
  state = { ...state, ...req.body };
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

// ─── Host spins — marca la palabra como usada ─────────────────
app.post('/api/spin', (req, res) => {
  const { word } = req.body;
  state.spinning = false;
  state.currentWord = word;

  // Agregar palabra al pool de usadas de la lista activa
  if (state.activeListId && word) {
    const list = state.lists.find(l => l.id === state.activeListId);
    if (list) {
      if (!list.usedWords) list.usedWords = [];
      if (!list.usedWords.includes(word)) {
        list.usedWords.push(word);
      }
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

// ─── Reiniciar pool de palabras de una lista ──────────────────
app.post('/api/lists/:id/reset', (req, res) => {
  const list = state.lists.find(l => l.id === req.params.id);
  if (!list) return res.status(404).json({ error: 'Not found' });
  list.usedWords = [];
  state.currentWord = null;
  saveState();
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

// ─── Lists CRUD ───────────────────────────────────────────────
app.post('/api/lists', (req, res) => {
  const { name, words } = req.body;
  const list = { id: 'list_' + Date.now(), name, words: words || [], usedWords: [] };
  state.lists.push(list);
  saveState();
  broadcast({ type: 'state', state });
  res.json(list);
});

app.put('/api/lists/:id', (req, res) => {
  const list = state.lists.find(l => l.id === req.params.id);
  if (!list) return res.status(404).json({ error: 'Not found' });
  if (req.body.name !== undefined) list.name = req.body.name;
  if (req.body.words !== undefined) list.words = req.body.words;
  saveState();
  broadcast({ type: 'state', state });
  res.json(list);
});

app.delete('/api/lists/:id', (req, res) => {
  state.lists = state.lists.filter(l => l.id !== req.params.id);
  if (state.activeListId === req.params.id) {
    state.activeListId = null;
    state.currentWord = null;
  }
  saveState();
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

app.post('/api/lists/:id/activate', (req, res) => {
  state.activeListId = req.params.id;
  state.currentWord = null;
  saveState();
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

// ─── Start ────────────────────────────────────────────────────
const PORT = process.env.PORT || 3080;
app.listen(PORT, () => console.log(`🐝 Spelling Bee server running on http://localhost:${PORT}`));