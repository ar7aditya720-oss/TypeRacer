(() => {
  'use strict';
  const KEY = 'typeracer-offline-v1';
  const $ = id => document.getElementById(id);
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } })();
  if (saved.username) STATE.username = saved.username;
  if (saved.stats) Object.assign(STATE.stats, saved.stats);
  if (Array.isArray(saved.history)) STATE.history = saved.history;
  if (saved.equippedCar && CAR_METADATA[saved.equippedCar]) STATE.equippedCar = saved.equippedCar;
  if (saved.customPaint) STATE.customPaint = saved.customPaint;
  $('connection-status')?.replaceChildren(document.createTextNode('● OFFLINE MODE'));
  const persist = () => {
    try { localStorage.setItem(KEY, JSON.stringify({ username: STATE.username, stats: STATE.stats, history: STATE.history.slice(0, 30), equippedCar: STATE.equippedCar, customPaint: STATE.customPaint })); }
    catch (error) { console.warn('Could not save local game data:', error); }
  };
  const originalToast = window.showToast;
  window.showToast = (message, type) => originalToast(message, type);
  window.quickPlayRace = (mode = 'practice') => {
    STATE.race.mode = 'practice';
    STATE.activeLobby = { code: 'LOCAL-' + Date.now().toString().slice(-6), name: 'Offline Practice', diff: STATE.activeLobby?.diff || 'Medium', privacy: 'Local', slots: [] };
    navigate('race');
    setupRaceSession();
  };
  window.restartRaceSession = () => window.quickPlayRace('practice');
  window.confirmCreateRoom = () => {
    const name = $('new-room-name')?.value.trim() || 'Offline Practice';
    STATE.activeLobby = { code: 'LOCAL-' + Date.now().toString().slice(-6), name, diff: $('new-room-diff')?.value || 'Medium', privacy: 'Local', slots: [] };
    closeCreateRoomModal(); quickPlayRace('practice');
  };
  window.enterSpecificRoom = () => showToast('Online rooms are unavailable in offline mode. Start Practice to race AI drivers.', 'info');
  window.joinRoomByCode = () => showToast('Room codes require an online multiplayer server. Practice mode works offline.', 'info');
  window.toggleLobbyReady = () => showToast('Ready status is not needed for offline practice.', 'info');
  window.startLobbyRace = () => quickPlayRace('practice');
  window.removeLobbyPlayer = () => {};
  window.inviteFriendToLobby = () => showToast('Invites are unavailable offline. You can race five local AI lanes.', 'info');
  window.copyRoomCode = () => showToast('Room codes are only used in online multiplayer.', 'info');
  window.renderFriends = () => {
    const grid = $('friends-grid');
    if (grid) grid.innerHTML = '<div class="glass-card rounded-2xl p-6 text-sm text-slate-300"><p class="font-bold text-white mb-2">Friends are unavailable in offline mode.</p><p>Solo practice and local race history work without a server. Online friends and invites need multiplayer hosting.</p></div>';
  };
  window.renderLeaderboard = (sortBy = 'wpm') => {
    const rows = STATE.history.map(h => ({ name: STATE.username, car: h.car, wpm: h.wpm, wins: h.pos === '1st' ? 1 : 0, acc: parseFloat(h.acc) || 0, races: 1 }));
    rows.sort((a,b) => (b[sortBy] || 0) - (a[sortBy] || 0));
    $('leaderboard-tbody').innerHTML = rows.length ? rows.slice(0,20).map((r,i) => `<tr><td class="py-4 px-5">#${i+1}</td><td class="py-4 px-5">${r.name}</td><td class="py-4 px-5">${r.car}</td><td class="py-4 px-5">${r.wpm} WPM</td><td class="py-4 px-5">${r.wins}</td><td class="py-4 px-5">${r.acc}%</td><td class="py-4 px-5">${r.races}</td></tr>`).join('') : '<tr><td class="py-6 px-5" colspan="7">Finish a practice race to create your local leaderboard.</td></tr>';
  };
  const oldSaveProfile = window.saveProfileSettings;
  window.saveProfileSettings = () => { oldSaveProfile(); persist(); };
  const oldEquip = window.equipCurrentGarageCar;
  window.equipCurrentGarageCar = () => { oldEquip(); persist(); };
  window.completePlayerRace = () => {
    if (STATE.race.finished) return;
    STATE.race.finished = true; STATE.race.active = false;
    const input = $('race-typing-input'); input.disabled = true;
    const me = STATE.race.racers.find(r => r.isPlayer);
    if (!me) return;
    me.progress = 100; me.finishedTime = ((performance.now() - STATE.race.startTime) / 1000).toFixed(2);
    const now = performance.now();
    STATE.race.racers.filter(r => !r.isPlayer).forEach(r => {
      if (r.progress < 100) r.finishedTime = (parseFloat(me.finishedTime) + ((100-r.progress)/100)*12).toFixed(2);
      r.progress = 100;
    });
    const standings = [...STATE.race.racers].sort((a,b) => parseFloat(a.finishedTime || 99999) - parseFloat(b.finishedTime || 99999));
    const rank = standings.findIndex(r => r.isPlayer) + 1;
    const elapsed = Math.max((now - STATE.race.startTime) / 1000, 1);
    me.wpm = Math.round((STATE.race.typed.length / 5) / (elapsed / 60));
    STATE.stats.racesPlayed++;
    if (rank === 1) STATE.stats.victories++;
    STATE.stats.avgWpm = Math.round(((STATE.stats.avgWpm * (STATE.stats.racesPlayed - 1)) + me.wpm) / STATE.stats.racesPlayed);
    const isNewPB = me.wpm > STATE.stats.bestWpm;
    STATE.stats.bestWpm = Math.max(STATE.stats.bestWpm, me.wpm);
    STATE.history.unshift({ pos: ['1st','2nd','3rd','4th','5th'][rank-1] || rank+'th', wpm: me.wpm, acc: me.accuracy+'%', car: CAR_METADATA[STATE.equippedCar].name, mode: 'Offline Practice', date: new Date().toLocaleString() });
    STATE.history = STATE.history.slice(0,30); persist(); refreshDashboardUI(); renderLeaderboard();
    showRaceResultsModal(standings, isNewPB);
  };
  document.addEventListener('DOMContentLoaded', () => {
    const input = $('race-typing-input');
    if (!input) return;
    input.addEventListener('input', () => {
      if (!STATE.race.active || STATE.race.finished) return;
      const typed = input.value;
      STATE.race.totalKeystrokes = Math.max(STATE.race.totalKeystrokes, typed.length);
      if (!STATE.race.text.startsWith(typed)) {
        input.value = STATE.race.typed;
        showToast('Incorrect character — try again.', 'error');
        return;
      }
      STATE.race.typed = typed;
      const me = STATE.race.racers.find(r => r.isPlayer);
      if (me) {
        const elapsed = Math.max((performance.now() - STATE.race.startTime) / 60000, 0.01);
        me.wpm = Math.round((typed.length / 5) / elapsed);
        me.progress = typed.length / STATE.race.text.length * 100;
        me.accuracy = 100;
      }
      renderTypingText(); updateRaceTelemetryUI();
      if (typed.length === STATE.race.text.length) window.completePlayerRace();
    });
  });
  window.addEventListener('load', () => {
    $('sidebar-username').textContent = $('dash-username').textContent = $('settings-username-input').value = STATE.username;
    $('sidebar-equipped-car').textContent = $('dash-equipped-car').textContent = CAR_METADATA[STATE.equippedCar].name;
    refreshDashboardUI(); renderLeaderboard(); renderFriends(); renderLobby();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(err => console.warn('Offline cache registration failed:', err));
  });
  persist();
})();