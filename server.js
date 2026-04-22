const express = require('express');
const path = require('path');
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── In-memory state ───────────────────────────────────────────
let state = {
  lists: [],
  activeListId: null,
  currentWord: null,
  spinning: false,
};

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

  // Send current state immediately on connect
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

// ─── Host spins — sets spinning flag, then result ─────────────
app.post('/api/spin', (req, res) => {
  const { word } = req.body;
  state.spinning = false;
  state.currentWord = word;
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

app.post('/api/spinning', (req, res) => {
  state.spinning = req.body.spinning;
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

// ─── Lists CRUD ───────────────────────────────────────────────
app.post('/api/lists', (req, res) => {
  const { name, words } = req.body;
  const list = { id: 'list_' + Date.now(), name, words: words || [] };
  state.lists.push(list);
  broadcast({ type: 'state', state });
  res.json(list);
});

app.put('/api/lists/:id', (req, res) => {
  const list = state.lists.find(l => l.id === req.params.id);
  if (!list) return res.status(404).json({ error: 'Not found' });
  if (req.body.name !== undefined) list.name = req.body.name;
  if (req.body.words !== undefined) list.words = req.body.words;
  broadcast({ type: 'state', state });
  res.json(list);
});

app.delete('/api/lists/:id', (req, res) => {
  state.lists = state.lists.filter(l => l.id !== req.params.id);
  if (state.activeListId === req.params.id) {
    state.activeListId = null;
    state.currentWord = null;
  }
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

app.post('/api/lists/:id/activate', (req, res) => {
  state.activeListId = req.params.id;
  state.currentWord = null;
  broadcast({ type: 'state', state });
  res.json({ ok: true });
});

// ─── Start ────────────────────────────────────────────────────
const PORT = process.env.PORT || 3080;
app.listen(PORT, () => console.log(`🐝 Spelling Bee server running on http://localhost:${PORT}`));
