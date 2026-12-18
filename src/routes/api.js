const router = require('express').Router();
module.exports = (rooms, store) => router
  .get('/health', (req, res) => res.json({ ok: true, rooms: rooms.rooms.size }))
  .get('/rooms/public', (req, res) => res.json(rooms.publicRooms()))
  .get('/leaderboard', (req, res) => res.json(store.top(req.query.sort)))
  .get('/profile/:username', (req, res) => res.json(store.profile(req.params.username)));
