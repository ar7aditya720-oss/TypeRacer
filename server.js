require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const path = require('path');
const os = require('os');
const { Server } = require('socket.io');
const RoomManager = require('./src/game/RoomManager');
const RaceEngine = require('./src/game/RaceEngine');
const store = require('./src/game/LeaderboardStore');

const app = express();
const server = http.createServer(app);
const allowedOrigins = new Set(
  (process.env.CLIENT_ORIGIN || '')
    .split(',')
    .map(origin => origin.trim().replace(/\/$/, ''))
    .filter(Boolean)
);
const isAllowedOrigin = origin => {
  if (!origin || allowedOrigins.has(origin.replace(/\/$/, ''))) return true;
  if (process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}):\d+$/.test(origin)) return true;
  return allowedOrigins.has('*');
};

app.disable('x-powered-by');
app.use(cors({ origin(origin, callback) {
  callback(isAllowedOrigin(origin) ? null : new Error('Origin is not allowed by TypeRacer CORS.'), isAllowedOrigin(origin));
} }));
app.use(express.json({ limit: '32kb' }));

const io = new Server(server, {
  cors: { origin(origin, callback) {
    callback(isAllowedOrigin(origin) ? null : new Error('Origin is not allowed by TypeRacer CORS.'), isAllowedOrigin(origin));
  } },
  maxHttpBufferSize: 1e5,
  pingInterval: 25000,
  pingTimeout: 20000
});

const rooms = new RoomManager();
const engine = new RaceEngine(io, rooms, store);

app.get('/api/health', (req, res) => res.json({
  ok: true,
  service: 'typeracer',
  rooms: rooms.rooms.size,
  uptime: Math.round(process.uptime())
}));
app.use('/api', require('./src/routes/api')(rooms, store));
app.use('/client-integration', express.static(path.join(__dirname, 'client-integration')));
app.use(express.static(path.join(__dirname, 'public')));
require('./src/socket/socketHandler')(io, rooms, engine);

const port = Number(process.env.PORT) || 3000;
server.listen(port, '0.0.0.0', () => {
  console.log(`TYPE RACER server listening on port ${port}`);
  if (process.env.NODE_ENV !== 'production') {
    console.log(`Local: http://localhost:${port}`);
    Object.values(os.networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal)
      .forEach(n => console.log(`Phone (same Wi-Fi): http://${n.address}:${port}`));
  }
});

const shutdown = signal => {
  console.log(`${signal}: closing TypeRacer server`);
  io.close(() => server.close(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
