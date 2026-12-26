const C = require('../config/constants');
const { fail } = require('./RoomManager');
const GHOSTS = [['Ghost_70', 'sport', '#64748b', 70], ['Ghost_95', 'rally', '#0284c7', 95], ['Ghost_115', 'formula', '#eab308', 115]];

class RaceEngine {
  constructor(io, rooms, store) { Object.assign(this, { io, rooms, store }); }
  emit(room, event, data) { this.io.to(room.roomCode).emit(event, data); }
  update(room) { this.emit(room, 'room:updated', { roomState: this.rooms.publicState(room) }); }

  start(room, solo) {
    if (room.status !== 'LOBBY') throw fail('BAD_STATE', 'The race is already running.');
    if (solo) {
      if (room.players.length > 1) throw fail('NOT_SOLO', 'Practice Solo needs you to be alone in the room.');
      const speeds = { Easy: [25, 32, 38], Medium: [50, 60, 70], Hard: [85, 100, 115] }[room.difficulty] || [50, 60, 70];
      GHOSTS.forEach(([username, carModel, paintColor], i) =>
        this.rooms.add(room, 'ghost-' + i, { username, carModel, paintColor }, { ghost: true, ready: true, pace: speeds[i] }));
    } else if (room.players.length < C.MIN_PLAYERS) throw fail('NEED_PLAYERS', 'At least 2 players are needed.');
    if (room.players.some(p => !p.ready)) throw fail('NOT_READY', 'Everyone must be ready first.');
    room.status = 'STARTING';
    this.update(room);
    const count = n => {
      if (n === 0) {
        room.status = 'RACING';
        room.raceStartTime = Date.now();
        room.players.forEach(p => Object.assign(p, this.rooms.blank(), { lastPacket: Date.now() }));
      }
      this.emit(room, 'race:countdown', { count: n, raceText: room.raceText, wordCount: room.wordCount, trackLength: room.trackLength });
      if (n > 0) room.timers.push(setTimeout(count, 1000, n - 1));
      else this.tick(room);
    };
    count(3);
  }

  progress(room, socketId, { typedText, totalKeystrokes }) {
    const p = room.players.find(x => x.socketId === socketId);
    if (!p || p.finished || room.status !== 'RACING' || typeof typedText !== 'string') return;
    let i = 0;
    while (i < typedText.length && typedText[i] === room.raceText[i]) i++;
    // Anti-cheat: a token bucket caps bursts, and an average cap limits sustained speed.
    const now = Date.now(), perSec = C.MAX_WPM * 5 / 60;
    p.budget = Math.min(C.BURST_CHARS, p.budget + (now - p.lastPacket) / 1000 * perSec);
    p.lastPacket = now;
    const cap = Math.max(C.BURST_CHARS, Math.floor((now - room.raceStartTime) / 1000 * perSec));
    const next = Math.max(p.correctChars, Math.min(i, cap, p.correctChars + Math.floor(p.budget)));
    p.budget -= next - p.correctChars;
    this.advance(room, p, next, Number(totalKeystrokes) || 0);
  }

  advance(room, p, chars, keystrokes) {
    const minutes = Math.max((Date.now() - room.raceStartTime) / 60000, 0.005);
    p.correctChars = chars;
    p.progressPercent = chars / room.raceText.length * 100;
    p.wpm = Math.round(chars / 5 / minutes);
    p.accuracy = keystrokes > 0 ? Math.min(100, Math.round(chars / keystrokes * 100)) : 100;
    if (chars < room.raceText.length) return;
    p.finished = true;
    p.finishTimeSec = ((Date.now() - room.raceStartTime) / 1000).toFixed(2);
    p.finishRank = room.finishCount = (room.finishCount || 0) + 1; // stays correct if a finisher leaves
    this.emit(room, 'race:player_finished', { socketId: p.socketId, username: p.username, rank: p.finishRank, wpm: p.wpm, accuracy: p.accuracy, finishTimeSec: p.finishTimeSec });
    if (!room.graceAt) room.graceAt = Date.now() + C.GRACE_MS;
  }

  tick(room) {
    if (room.status !== 'RACING') return;
    for (const g of room.players.filter(x => x.ghost && !x.finished)) {
      const chars = Math.min(room.raceText.length, Math.floor((Date.now() - room.raceStartTime) / 1000 * g.pace * 5 / 60));
      this.advance(room, g, chars, chars);
    }
    this.emit(room, 'race:state_tick', { racers: this.rooms.publicState(room).players, serverTime: Date.now() });
    const humans = room.players.filter(p => !p.ghost);
    if (humans.every(p => p.finished) || (room.graceAt && Date.now() > room.graceAt)) return this.finish(room);
    clearTimeout(room.loop);
    room.loop = setTimeout(() => this.tick(room), C.TICK_MS);
  }

  finish(room) {
    room.status = 'FINISHED';
    const standings = [...room.players].sort((a, b) => (a.finishRank || 99) - (b.finishRank || 99) || b.correctChars - a.correctChars)
      .map((p, i) => ({ socketId: p.socketId, username: p.username, carModel: p.carModel, rank: i + 1, wpm: p.wpm, accuracy: p.accuracy, finished: p.finished, finishTimeSec: p.finishTimeSec, ghost: !!p.ghost,
        words: p.finished ? room.wordCount : room.raceText.slice(0, p.correctChars).split(' ').length - 1,
        timeSec: Number(p.finishTimeSec || ((Date.now() - room.raceStartTime) / 1000).toFixed(2)) }));
    const solo = standings.some(s => s.ghost);
    standings.filter(s => !s.ghost).forEach(s => this.store.record(s, solo, room.wordCount));
    this.emit(room, 'race:results', { standings, wordCount: room.wordCount });
    this.update(room);
  }

  reset(room) {
    if (room.status !== 'FINISHED') throw fail('BAD_STATE', 'The race has not finished yet.');
    room.players = room.players.filter(p => !p.ghost);
    room.players.forEach(p => Object.assign(p, this.rooms.blank(), { ready: p.socketId === room.hostId }));
    Object.assign(room, { status: 'LOBBY', graceAt: null, finishCount: 0, raceStartTime: null, timers: [] });
    this.rooms.settings(room, {});
    this.update(room);
  }
}
module.exports = RaceEngine;
