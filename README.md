# 🐝 Cleveland Spelling Bee — Wheel of Words

## Arquitectura

```
[Host PC]  ──POST /api/spin──►  [Servidor Node.js]  ──SSE──►  [Guest PC 1]
[Host PC]  ◄──SSE──────────────  [Servidor Node.js]           [Guest PC 2]
                                                               [Guest PC N]
```

- **Servidor**: Express + Server-Sent Events (SSE)
- **Host**: Controla la ruleta, envía resultados al servidor vía API REST
- **Guests**: Se subscriben al servidor via SSE y reciben actualizaciones en tiempo real
- **Sin localStorage** — todo pasa por el servidor, funciona entre distintos dispositivos y redes

## Instalación

```bash
npm install
node server.js
```

El servidor corre en **http://localhost:3000**

## Despliegue en internet (para el evento)

### Opción A — Railway (recomendado, gratis)
1. Sube el proyecto a GitHub
2. Ve a https://railway.app → New Project → Deploy from GitHub
3. Railway detecta el `package.json` y despliega automáticamente
4. Obtienes una URL pública tipo `https://spellingbee.up.railway.app`
5. Comparte esa URL con todas las computadoras del evento

### Opción B — Render
1. Sube a GitHub
2. Ve a https://render.com → New Web Service → conecta el repo
3. Build command: `npm install`
4. Start command: `node server.js`
5. Obtienes URL pública gratuita

### Opción C — VPS propio (DigitalOcean, etc.)
```bash
git clone <tu-repo>
cd spellingbee
npm install
# Instala PM2 para mantener el proceso activo
npm install -g pm2
pm2 start server.js --name spellingbee
pm2 startup && pm2 save
```

### Opción D — Red local (sin internet)
Si todas las computadoras están en la misma red WiFi del evento:
```bash
node server.js
```
Las otras computadoras acceden via `http://<IP-del-servidor>:3000`
(Encuentra la IP con `ipconfig` en Windows o `ifconfig` en Mac/Linux)

## Uso en el evento

1. **Host**: Abre `/host.html` — crea listas, activa la lista del turno, gira la ruleta
2. **Guests**: Abren `/guest.html` — ven la palabra automáticamente al instante
3. Puedes tener **N guests** conectados simultáneamente sin límite

## Scripts npm

```bash
npm start   # Inicia el servidor
```
