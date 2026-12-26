// Drop-in Socket.IO layer: replaces the prototype's mock rooms, AI race and leaderboard.
(() => {
  const backendOrigin = String(window.TYPE_RACER_SERVER_URL || '').trim().replace(/\/+$/, '');
  const isLocalHost = ['localhost', '127.0.0.1'].includes(location.hostname);
  const backendUrl = backendOrigin || (isLocalHost ? location.origin : '');
  const backendAvailable = Boolean(backendUrl);
  const socket = backendAvailable ? io(backendUrl, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    timeout: 15000
  }) : { connected: false, on() {}, emit() {}, disconnect() {} };
  const $ = id => document.getElementById(id);
  let room = null, me = null, sendLoop = null;
  const host = () => room && room.hostId === me;
  const self = () => room?.players.find(p => p.socketId === me);
  const send = (event, data = {}) => socket.emit(event, { roomCode: room?.roomCode, ...data });
  const car = () => ({ carModel: STATE.equippedCar, paintColor: STATE.customPaint });
  const ordinal = n => n + (['st', 'nd', 'rd'][n - 1] || 'th');
  const getJSON = async url => {
    if (!backendAvailable) throw new Error('The multiplayer server URL is not configured yet.');
    const response = await fetch(`${backendUrl}${url}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Server request failed (${response.status}).`);
    return response.json();
  };
  const btn = 'px-3 py-2 rounded-xl bg-slate-800 text-slate-200 border border-slate-700 text-xs font-bold';

  STATE.username = sessionStorage.getItem('tr-name') || 'Racer_' + Math.floor(100 + Math.random() * 900);
  Object.assign(STATE, { rooms: [], history: [], stats: { racesPlayed: 0, victories: 0, avgWpm: 0, bestWpm: 0 } });

  // Extra controls: word count, host settings, solo practice, invite, leave.
  const words = id => `<select id="${id}" class="${btn}"><option value="250">250 words</option><option value="500">500 words</option><option value="1000">1000 words</option></select>`;
  $('new-room-lang').parentElement.innerHTML = '<label class="block text-xs text-slate-400 mb-1.5">Race length</label>' + words('new-room-words');
  $('lobby-slots-grid').insertAdjacentHTML('beforebegin', `<div class="flex flex-wrap gap-2">
    <span id="host-controls" class="flex flex-wrap gap-2">${words('set-words')}
      <select id="set-diff" class="${btn}"><option>Easy</option><option>Medium</option><option>Hard</option></select>
      <select id="set-public" class="${btn}"><option value="1">Public</option><option value="">Private</option></select>
      <button id="solo-btn" class="${btn}">Practice solo</button><button id="close-btn" class="${btn}">Close room</button></span>
    <button id="invite-btn" class="${btn}">Copy invite link</button><button id="leave-btn" class="${btn}">Leave room</button></div>`);
  ['set-words', 'set-diff', 'set-public'].forEach(id => $(id).onchange = () =>
    send('host:update_settings', { wordCount: +$('set-words').value, difficulty: $('set-diff').value, isPublic: !!$('set-public').value }));
  $('solo-btn').onclick = () => send('host:start_race', { solo: true });
  $('close-btn').onclick = () => send('host:close_room');
  $('invite-btn').onclick = () => inviteFriendToLobby();
  $('race-typing-input').addEventListener('paste', e => e.preventDefault());
  $('race-typing-input').addEventListener('drop', e => e.preventDefault());

  // Phones: straighten smart quotes, and fit the race above the on-screen keyboard.
  const typing = $('race-typing-input');
  typing.addEventListener('input', () => {
    typing.value = typing.value.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
  }, true);
  const fit = () => {
    document.documentElement.style.setProperty('--vvh', (window.visualViewport?.height || innerHeight) + 'px');
    resizeRaceRenderer();

  };
  typing.addEventListener('focus', () => { document.body.classList.add('tr-typing'); setTimeout(fit, 300); });
  typing.addEventListener('blur', () => { document.body.classList.remove('tr-typing'); setTimeout(fit, 100); });
  window.visualViewport?.addEventListener('resize', fit);

  function reset(view) {
    room = null; clearInterval(sendLoop); STATE.race.active = false;
    STATE.race.racers.forEach(r => raceScene.remove(r.mesh));
    Object.assign(STATE.race, { racers: [], text: '', typed: '', finished: false });
    const input = $('race-typing-input');
    input.value = ''; input.disabled = true; input.blur();
    $('race-countdown-overlay').classList.add('hidden');
    $('race-text-display').textContent = 'Create or join a room to start a new race.';
    $('lane-telemetry-bars').innerHTML = '';
    $('race-room-badge').textContent = 'NO ROOM';
    closeResultsModal();
    showTimer(0, 0);
    renderLobby(); refreshLists(); if (view) navigate(view);
  }

  // Leave at any time: the others keep racing.
  function exitRoom() {
    if (room) send('room:leave');
    reset('rooms');
  }
  $('leave-btn').onclick = exitRoom;
  $('lane-telemetry-bars').insertAdjacentHTML('beforebegin',
    '<div class="flex items-center justify-between gap-2"><div id="race-timer" class="px-3 py-2 rounded-xl bg-navy-900 border border-slate-800 text-cyan-300 font-mono text-xs font-bold"></div><button id="exit-race-btn" class="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">Exit race</button></div>');
  $('exit-race-btn').onclick = () => {
    if (!STATE.race.active || STATE.race.finished || confirm('Give up and leave this race?')) exitRoom();
  };
  $('results-standings-list').insertAdjacentHTML('afterend',
    '<button id="results-exit-btn" class="block mx-auto px-5 py-3 rounded-xl bg-rose-600 text-white text-xs font-bold">Exit room</button>');
  $('results-exit-btn').onclick = exitRoom;

  // Live timer: how many words you have written, and in how long.
  const clock = sec => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  const showTimer = (sec, count) => $('race-timer').textContent = `Time ${clock(sec)} | ${count} / ${room?.wordCount || 0} words`;
  showTimer(0, 0);
  setInterval(() => {
    if (!STATE.race.active || STATE.race.finished) return;
    const { typed, text, startTime } = STATE.race;
    const count = typed.length === text.length ? room.wordCount : typed.split(' ').length - 1;
    showTimer((performance.now() - startTime) / 1000, count);
  }, 200);

  window.confirmCreateRoom = () => {
    socket.emit('room:create', { username: STATE.username, ...car(), roomName: $('new-room-name').value, wordCount: +$('new-room-words').value,
      difficulty: $('new-room-diff').value, isPublic: $('new-room-privacy').value === 'Public' });
    closeCreateRoomModal(); navigate('rooms');
  };
  window.enterSpecificRoom = code => { socket.emit('room:join', { roomCode: code, username: STATE.username, ...car() }); navigate('rooms'); };
  window.joinRoomByCode = () => { $('join-error-msg').classList.add('hidden'); enterSpecificRoom($('join-code-input').value.trim().toUpperCase()); };
  window.startBotRace = () => {
    const difficulty = $('bot-level').value;
    socket.emit('room:create', { username: STATE.username, ...car(), roomName: 'Bot Race', difficulty, isPublic: false });
    socket.emit('host:start_race', { solo: true });
  };
  window.quickPlayRace = mode => {
    if (mode === 'practice') {
      socket.emit('room:create', { username: STATE.username, ...car(), roomName: 'Practice', isPublic: false });
      return socket.emit('host:start_race', { solo: true });
    }
    if (room) return navigate('rooms'); // already in a room
    const open = STATE.rooms.find(r => r.status === 'Waiting' && r.players < 5);
    if (open) enterSpecificRoom(open.code); else { navigate('rooms'); openCreateRoomModal(); }
  };
  // Changing car in the garage also updates it in the lobby.
  const equip = window.equipCurrentGarageCar;
  window.equipCurrentGarageCar = () => { equip(); if (room?.status === 'LOBBY') send('player:select_car', car()); };
  window.toggleLobbyReady = () => send('player:toggle_ready');
  window.startLobbyRace = () => send('host:start_race');
  window.removeLobbyPlayer = i => send('host:kick_player', { targetSocketId: room.players.find(p => p.lane === i).socketId });
  window.copyRoomCode = () => room && navigator.clipboard?.writeText(room.roomCode).then(() => showToast('Room code copied', 'success'));
  window.inviteFriendToLobby = () => {
    if (!room) return showToast('Create or join a room first', 'info');
    const link = `${location.origin}/?room=${room.roomCode}`;
    navigator.clipboard?.writeText(link);
    showToast('Invite link: ' + link, 'success');
  };
  window.restartRaceSession = () => {
    if (!room) return navigate('rooms');
    if (host()) send('room:play_again'); else showToast('Waiting for the host to start the next race', 'info');
    navigate('rooms');
  };

  window.renderLobby = () => {
    $('active-lobby-panel').classList.toggle('hidden', !room);
    if (!room) return;
    $('lobby-room-name').textContent = room.roomName;
    $('lobby-room-code').textContent = room.roomCode;
    $('lobby-settings-badge').textContent = `${room.difficulty}, ${room.wordCount} words, ${room.isPublic ? 'public' : 'private'}`;
    $('set-words').value = room.wordCount; $('set-diff').value = room.difficulty; $('set-public').value = room.isPublic ? '1' : '';
    $('host-controls').classList.toggle('hidden', !host());
    $('lobby-start-btn').classList.toggle('hidden', !host());
    $('lobby-ready-btn').textContent = self()?.ready ? 'Unready' : 'Ready up';
    $('lobby-slots-grid').innerHTML = [0, 1, 2, 3, 4].map(i => {
      const p = room.players.find(x => x.lane === i);
      return `<div class="p-4 rounded-2xl bg-navy-950/80 border ${p?.ready ? 'border-emerald-500/40' : 'border-slate-800'} min-h-[120px] text-xs">
        <p class="text-slate-400">Lane ${i + 1}${p && p.socketId === room.hostId ? ', host' : ''}</p>
        ${p ? `<p class="font-bold text-sm text-white truncate mt-1">${p.username}${p.socketId === me ? ' (you)' : ''}</p>
          <p class="text-cyan-300">${CAR_METADATA[p.carModel].name}</p><p class="mt-2 ${p.ready ? 'text-emerald-400' : 'text-amber-400'}">${p.ready ? 'Ready' : 'Not ready'}</p>
          ${host() && p.socketId !== me ? `<button onclick="removeLobbyPlayer(${i})" class="text-rose-400 mt-1">Remove</button>` : ''}`
        : '<p class="text-slate-500 mt-2">Empty slot</p>'}</div>`;
    }).join('');
  };

  function buildGrid() {
    STATE.race.racers.forEach(r => raceScene.remove(r.mesh));
    if (TRACK_LENGTH !== room.trackLength * 3) {
      TRACK_LENGTH = room.trackLength * 3; // longer visual track, so cars move faster
      raceRenderer.dispose(); raceRenderer.domElement.remove(); initRace3D(); resizeRaceRenderer();
    }
    STATE.race.racers = room.players.map(p => {
      const mesh = createVehicleMesh(p.carModel, p.paintColor);
      mesh.position.set(LANE_X[p.lane], 0, 0); raceScene.add(mesh);
      return { id: p.socketId, name: p.username, lane: p.lane, isPlayer: p.socketId === me, progress: 0, currentZ: 0, wpm: 0, accuracy: 100, mesh };
    });
  }

  // Keep the entire passage in the DOM. Scroll only the passage, not the page.
  let renderedText = null, passageParts = [], lastTyped = -1;
  window.renderTypingText = () => {
    const display = $('race-text-display');
    const { text, typed } = STATE.race;
    const n = typed.length;
    if (renderedText !== text || !display.querySelector('[data-passage]')) {
      renderedText = text; lastTyped = -1;
      const passage = document.createElement('span');
      passage.dataset.passage = 'true';
      passageParts = [];
      // Group by word so line wrapping never splits every character.
      for (const token of text.match(/\s+|\S+/g) || []) {
        const word = document.createElement('span');
        for (const ch of token) {
          const letter = document.createElement('span');
          letter.textContent = ch;
          word.appendChild(letter); passageParts.push(letter);
        }
        passage.appendChild(word);
      }
      display.replaceChildren(passage);
      display.scrollTop = 0;
    }
    const start = Math.max(0, Math.min(lastTyped < 0 ? 0 : lastTyped, n));
    const end = Math.min(passageParts.length - 1, Math.max(lastTyped, n));
    for (let i = start; i <= end; i++) {
      const el = passageParts[i];
      el.className = i < n ? 'text-emerald-400' : i === n ? 'typing-current text-white font-bold' : 'text-slate-400';
    }
    // Initialize the untyped text color once per passage.
    if (lastTyped < 0) display.querySelector('[data-passage]')?.classList.add('text-slate-400');
    lastTyped = n;
    const current = passageParts[n];
    if (current) {
      const a = current.getBoundingClientRect(), b = display.getBoundingClientRect();
      if (a.bottom > b.bottom - 10) display.scrollTop += a.bottom - b.bottom + 18;
      else if (a.top < b.top + 8) display.scrollTop -= b.top - a.top + 12;
    }
  };

  window.updateRaceTelemetryUI = () => {
    const mine = STATE.race.racers.find(r => r.isPlayer);
    if (!mine) return;
    const place = mine.rank || 1 + STATE.race.racers.filter(r => r.progress > mine.progress).length;
    $('live-position').textContent = `${ordinal(place)} / ${STATE.race.racers.length}`;
    $('live-wpm').textContent = mine.wpm;
    $('live-accuracy').textContent = mine.accuracy + '%';
    $('live-progress').textContent = Math.floor(mine.progress) + '%';
  };
  const bars = () => $('lane-telemetry-bars').innerHTML = [...STATE.race.racers].sort((a, b) => a.lane - b.lane).map(r => `
    <div class="px-3 py-2 rounded-xl bg-navy-900 border ${r.isPlayer ? 'border-cyan-400' : 'border-slate-800'} text-xs">
      <div class="flex justify-between"><span class="truncate">${r.name}</span><span>${r.wpm} WPM</span></div>
      <div class="h-1.5 mt-1 rounded bg-slate-800"><div class="h-full rounded bg-cyan-400" style="width:${r.progress}%"></div></div></div>`).join('');

  const emitProgress = () => send('race:progress_update', { typedText: STATE.race.typed, totalKeystrokes: STATE.race.totalKeystrokes });
  window.completePlayerRace = () => { $('race-typing-input').disabled = true; emitProgress(); };

  socket.on('connect', () => {
    window.__trBackendWarningShown = false;
    showToast('Connected to the race server', 'success');
    refreshLists();
  });
  socket.on('connect_error', () => {
    if (!window.__trBackendWarningShown) {
      window.__trBackendWarningShown = true;
      showToast('Could not reach the multiplayer server. Check the server deployment and connection.', 'error');
    }
  });
  socket.on('room:joined', d => { me = d.you; room = d.roomState; renderLobby(); });
  socket.on('room:updated', d => {
    const was = room?.status; room = d.roomState;
    // Remove the car of anyone who left.
    STATE.race.racers = STATE.race.racers.filter(r => {
      const here = room.players.some(p => p.socketId === r.id);
      if (!here) { raceScene.remove(r.mesh); showToast(`${r.name} left the race`, 'info'); }
      return here;
    });
    if (room.status === 'RACING') bars(); renderLobby(); refreshLists();
    if (was === 'FINISHED' && room.status === 'LOBBY') { closeResultsModal(); navigate('rooms'); }
  });
  socket.on('room:error', e => {
    showToast(e.message, 'error');
    $('join-error-msg').textContent = e.message; $('join-error-msg').classList.remove('hidden');
  });
  socket.on('room:kicked', d => { showToast(d.reason, 'info'); reset('rooms'); });
  socket.on('disconnect', () => { showToast('Lost connection to the server', 'error'); reset(); });

  socket.on('race:countdown', d => {
    const overlay = $('race-countdown-overlay'), input = $('race-typing-input');
    if (d.count === 3) {
      closeResultsModal(); navigate('race'); resizeRaceRenderer(); buildGrid();
      Object.assign(STATE.race, { active: false, finished: false, startTime: 0, text: d.raceText, typed: '', totalKeystrokes: 0 });
      input.value = ''; input.disabled = true; input.blur(); overlay.classList.remove('hidden');
      $('race-room-badge').textContent = 'ROOM: ' + room.roomCode;
      $('race-mode-label').textContent = `${room.roomName} (${room.difficulty}, ${d.wordCount} words)`;
      renderTypingText(); updateRaceTelemetryUI(); bars(); showTimer(0, 0);
    }
    $('race-countdown-number').textContent = d.count || 'GO!';
    playTone(d.count ? 440 : 880, 'triangle', 0.15, 0.1);
    if (d.count) return;
    STATE.race.active = true; STATE.race.startTime = performance.now();
    input.disabled = false; input.placeholder = 'Tap here and type'; input.focus();
    setTimeout(() => overlay.classList.add('hidden'), 450);
    clearInterval(sendLoop); sendLoop = setInterval(emitProgress, 100);
  });
  let lastBars = 0;
  socket.on('race:state_tick', d => {
    d.racers.forEach(p => {
      const r = STATE.race.racers.find(x => x.id === p.socketId);
      if (r) Object.assign(r, { progress: p.progressPercent, wpm: p.wpm, accuracy: p.accuracy, rank: p.finishRank });
    });
    updateRaceTelemetryUI();
    if (Date.now() - lastBars > 200) { lastBars = Date.now(); bars(); }
  });
  socket.on('race:player_finished', d => {
    showToast(`${d.username} finished ${ordinal(d.rank)} in ${d.finishTimeSec}s`, 'success');
    if (d.socketId === me) { STATE.race.finished = true; showTimer(+d.finishTimeSec, room.wordCount); clearInterval(sendLoop); [523, 659, 784].forEach((f, i) => setTimeout(() => playTone(f, 'triangle', 0.2, 0.12), i * 120)); }
  });
  socket.on('race:results', d => {
    clearInterval(sendLoop); STATE.race.active = false; $('race-typing-input').disabled = true; $('race-typing-input').blur();
    $('results-winner-headline').textContent = d.standings[0].finished ? `${d.standings[0].username} wins` : 'Race over';
    $('results-pb-badge').textContent = `${d.wordCount}-word race`;
    $('results-standings-list').innerHTML = d.standings.map(s => `<div class="flex justify-between p-3 rounded-2xl border ${s.socketId === me ? 'border-cyan-400' : 'border-slate-800'} text-sm">
      <span class="font-bold text-white">#${s.rank} ${s.username}</span><span class="text-slate-300">${s.words} words in ${clock(s.timeSec)}, ${s.wpm} WPM, ${s.accuracy}%${s.finished ? '' : ', did not finish'}</span></div>`).join('');
    $('race-results-modal').classList.remove('hidden');
    refreshLists();
  });

  async function refreshLists() {
    let list, profile;
    try {
      [list, profile] = await Promise.all([
        getJSON('/api/rooms/public'),
        getJSON('/api/profile/' + encodeURIComponent(STATE.username))
      ]);
    } catch (error) {
      STATE.rooms = [];
      STATE.history = [];
      STATE.stats = { racesPlayed: 0, victories: 0, avgWpm: 0, bestWpm: 0 };
      renderRoomsPage();
      $('nav-room-count').textContent = '0';
      if (!window.__trBackendWarningShown) {
        window.__trBackendWarningShown = true;
        showToast(error.message + ' Multiplayer and saved stats will work after the backend is deployed.', 'info');
      }
      return;
    }
    STATE.rooms = list.map(r => ({ code: r.roomCode, name: r.roomName, host: r.host, players: r.players, max: 5, diff: r.difficulty,
      status: r.status === 'LOBBY' ? 'Waiting' : 'Racing', joined: r.roomCode === room?.roomCode }));
    const s = profile.stats;
    STATE.stats = { racesPlayed: s?.races || 0, victories: s?.wins || 0, avgWpm: s?.avgWpm || 0, bestWpm: s?.bestWpm || 0 };
    STATE.history = (profile.history || []).map(h => ({ pos: ordinal(h.rank), wpm: h.wpm, acc: h.accuracy + '%', car: CAR_METADATA[h.car]?.name || 'Racer',
      mode: h.solo ? 'Practice' : 'Multiplayer', date: new Date(h.at).toLocaleDateString() }));
    refreshDashboardUI(); renderRoomsPage(); $('nav-room-count').textContent = STATE.rooms.length;
  }
  const saveProfile = window.saveProfileSettings;
  window.saveProfileSettings = () => {
    $('settings-username-input').value = $('settings-username-input').value.replace(/[^\w \-]/g, '').trim();
    saveProfile(); sessionStorage.setItem('tr-name', STATE.username); refreshLists();
  };

  window.addEventListener('load', () => {
    if (!backendAvailable && !window.__trBackendWarningShown) {
      window.__trBackendWarningShown = true;
      showToast('Multiplayer server URL is not configured. See the deployment section in README.', 'info');
    }
    $('sidebar-username').textContent = $('dash-username').textContent = $('settings-username-input').value = STATE.username;
    refreshLists(); setInterval(refreshLists, 5000);
    const invite = new URLSearchParams(location.search).get('room');
    if (invite) enterSpecificRoom(invite);
  });
})();
