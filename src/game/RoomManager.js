const crypto = require('crypto');
const C = require('../config/constants');
const generate = require('../data/paragraphs');

const clean = (s, fallback) => String(s || '').replace(/[^\w \-]/g, '').trim().slice(0, 24) || fallback;
const fail = (code, message) => Object.assign(new Error(message), { code });

class RoomManager {
  constructor() { this.rooms = new Map(); }
  settings(room, p) {
    if (C.TRACKS[p.wordCount]) room.wordCount = Number(p.wordCount);
    if (C.DIFFICULTIES.includes(p.difficulty)) room.difficulty = p.difficulty;
    if (typeof p.isPublic === 'boolean') room.isPublic = p.isPublic;
    room.trackLength = C.TRACKS[room.wordCount];
    room.raceText = generate(room.wordCount, room.difficulty);
  }
  create(socketId, p) {
    let roomCode;
    do roomCode = 'TR-' + crypto.randomInt(10000, 100000); while (this.rooms.has(roomCode));
    const room = { roomCode, roomName: clean(p.roomName, 'Neon Grand Prix'), hostId: socketId, status: 'LOBBY',
      wordCount: 250, difficulty: 'Medium', isPublic: true, players: [], timers: [] };
    this.settings(room, p);
    this.rooms.set(roomCode, room);
    this.add(room, socketId, p);
    return room;
  }
  add(room, socketId, p, extra = {}) {
    if (room.players.length >= C.MAX_PLAYERS) throw fail('ROOM_FULL', 'Room is full (5/5).');
    let username = clean(p.username, 'Racer');
    const base = username;
    for (let i = 2; room.players.some(x => x.username === username); i++) username = `${base}_${i}`;
    const lane = [0, 1, 2, 3, 4].find(l => !room.players.some(x => x.lane === l));
    const player = { socketId, username, lane, ready: socketId === room.hostId, ...this.car(p), ...this.blank(), ...extra };
    room.players.push(player);
    return player;
  }
  car(p) {
    return { carModel: C.CARS.includes(p.carModel) ? p.carModel : 'formula',
      paintColor: /^#[0-9a-f]{6}$/i.test(p.paintColor) ? p.paintColor : '#facc15' };
  }
  blank() {
    return { correctChars: 0, progressPercent: 0, wpm: 0, accuracy: 100, finished: false, finishRank: null, finishTimeSec: null, lastPacket: 0, budget: C.BURST_CHARS };
  }
  get(code) {
    const room = this.rooms.get(String(code || '').toUpperCase());
    if (!room) throw fail('NOT_FOUND', 'That room does not exist or was closed.');
    return room;
  }
  join(socketId, p) {
    const room = this.get(p.roomCode);
    if (room.status !== 'LOBBY') throw fail('IN_PROGRESS', 'That race has already started.');
    this.add(room, socketId, p);
    return room;
  }
  remove(room, socketId) {
    room.players = room.players.filter(p => p.socketId !== socketId);
    const humans = room.players.filter(p => !p.ghost);
    if (!humans.length) return this.destroy(room);
    if (room.hostId === socketId) { room.hostId = humans[0].socketId; humans[0].ready = true; }
  }
  destroy(room) {
    room.status = 'CLOSED';
    room.timers.forEach(clearTimeout);
    clearTimeout(room.loop);
    this.rooms.delete(room.roomCode);
  }
  publicState(room) {
    const { timers, loop, raceText, players, ...rest } = room;
    return { ...rest, players: players.map(({ lastPacket, budget, ...p }) => p) };
  }
  publicRooms() {
    return [...this.rooms.values()].filter(r => r.isPublic).map(r => ({
      roomCode: r.roomCode, roomName: r.roomName, difficulty: r.difficulty, wordCount: r.wordCount, status: r.status,
      players: r.players.length, host: r.players.find(p => p.socketId === r.hostId)?.username }));
  }
}
module.exports = Object.assign(RoomManager, { fail });
