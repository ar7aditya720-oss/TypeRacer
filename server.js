require('dotenv').config();
const express = require('express'), http = require('http'), cors = require('cors'), path = require('path');
const { Server } = require('socket.io');
const RoomManager = require('./src/game/RoomManager');
const RaceEngine = require('./src/game/RaceEngine');
const store = require('./src/game/LeaderboardStore');

const app = express(), server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e5 });
const rooms = new RoomManager();
const engine = new RaceEngine(io, rooms, store);
app.use(cors());
app.use('/api', require('./src/routes/api')(rooms, store));
app.use('/client-integration', express.static(path.join(__dirname, 'client-integration')));
app.use(express.static(path.join(__dirname, 'public')));
require('./src/socket/socketHandler')(io, rooms, engine);
const port = process.env.PORT || 3000;
server.listen(port, () => {
  console.log(`TYPE RACER: http://localhost:${port}`);
  Object.values(require('os').networkInterfaces()).flat()
    .filter(n => n.family === 'IPv4' && !n.internal)
    .forEach(n => console.log(`On your phone (same Wi-Fi): http://${n.address}:${port}`));
});
