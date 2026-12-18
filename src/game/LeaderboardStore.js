const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, '../../data.json');
let db = { players: Object.create(null), history: [] };
try { const saved = JSON.parse(fs.readFileSync(FILE)); Object.assign(db.players, saved.players); db.history = saved.history; }
catch (e) { if (e.code !== 'ENOENT') { console.error('data.json is unreadable, fix or delete it:', e.message); process.exit(1); } }
const save = () => { fs.writeFileSync(FILE + '.tmp', JSON.stringify(db)); fs.renameSync(FILE + '.tmp', FILE); };
const SORT = { wpm: 'bestWpm', wins: 'wins', acc: 'bestAccuracy', races: 'races' };

module.exports = {
  record(s, solo, wordCount) {
    const p = db.players[s.username] ||= { username: s.username, races: 0, wins: 0, bestWpm: 0, avgWpm: 0, bestAccuracy: 0, car: s.carModel };
    p.avgWpm = Math.round((p.avgWpm * p.races + s.wpm) / (p.races + 1));
    p.races++;
    p.car = s.carModel;
    if (!solo && s.rank === 1 && s.finished) p.wins++;
    if (s.finished) { p.bestWpm = Math.max(p.bestWpm, s.wpm); p.bestAccuracy = Math.max(p.bestAccuracy, s.accuracy); }
    db.history.unshift({ username: s.username, rank: s.rank, wpm: s.wpm, accuracy: s.accuracy, car: s.carModel, solo, wordCount, at: Date.now() });
    db.history.length = Math.min(db.history.length, 500);
    save();
  },
  top: by => Object.values(db.players).sort((a, b) => b[SORT[by] || 'bestWpm'] - a[SORT[by] || 'bestWpm']).slice(0, 20),
  profile: name => ({ stats: db.players[name] || null, history: db.history.filter(h => h.username === name).slice(0, 8) })
};
