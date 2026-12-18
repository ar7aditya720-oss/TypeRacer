const { fail } = require('../game/RoomManager');
module.exports = (io, rooms, engine) => io.on('connection', socket => {
  let code = null;
  const member = () => {
    const room = rooms.get(code);
    return { room, me: room.players.find(p => p.socketId === socket.id) };
  };
  const host = () => {
    const m = member();
    if (m.room.hostId !== socket.id) throw fail('NOT_HOST', 'Only the host can do that.');
    return m.room;
  };
  const lobbyOnly = room => { if (room.status !== 'LOBBY') throw fail('BAD_STATE', 'You can only change that in the lobby.'); return room; };
  const on = (event, fn) => socket.on(event, p => {
    try { fn(p || {}); } catch (e) { socket.emit('room:error', { code: e.code || 'SERVER_ERROR', message: e.message }); }
  });
  const leave = () => {
    const room = rooms.rooms.get(code);
    code = null;
    if (!room) return;
    socket.leave(room.roomCode);
    rooms.remove(room, socket.id);
    if (room.status !== 'CLOSED') { engine.update(room); engine.tick(room); }
  };
  const enter = room => {
    code = room.roomCode;
    socket.join(code);
    socket.emit('room:joined', { roomState: rooms.publicState(room), you: socket.id });
    engine.update(room);
  };
  on('room:create', p => { leave(); enter(rooms.create(socket.id, p)); });
  on('room:join', p => {
    if (String(p.roomCode).toUpperCase() === code) return;
    const room = rooms.join(socket.id, p); // validate before leaving the old room
    leave(); enter(room);
  });
  on('room:leave', leave);
  on('disconnect', leave);
  on('player:toggle_ready', () => { const { room, me } = member(); lobbyOnly(room); me.ready = !me.ready; engine.update(room); });
  on('player:select_car', p => { const { room, me } = member(); lobbyOnly(room); Object.assign(me, rooms.car(p)); engine.update(room); });
  on('host:update_settings', p => { const room = lobbyOnly(host()); rooms.settings(room, p); engine.update(room); });
  on('host:kick_player', ({ targetSocketId }) => {
    const room = lobbyOnly(host());
    const target = io.sockets.sockets.get(targetSocketId);
    if (targetSocketId === socket.id || !room.players.some(p => p.socketId === targetSocketId) || !target) return;
    target.emit('room:kicked', { reason: 'The host removed you from the room.' });
    target.leave(room.roomCode);
    rooms.remove(room, targetSocketId);
    engine.update(room);
  });
  on('host:close_room', () => {
    const room = host();
    io.to(room.roomCode).emit('room:kicked', { reason: 'The host closed the room.' });
    io.socketsLeave(room.roomCode);
    rooms.destroy(room);
  });
  on('host:start_race', p => engine.start(host(), p.solo === true));
  on('race:progress_update', p => { const { room } = member(); engine.progress(room, socket.id, p); });
  on('room:play_again', () => engine.reset(host()));
});
