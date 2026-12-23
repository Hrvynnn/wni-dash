/* storage.js — dompet Rp, kupon gacha, koleksi karakter, rekor; persistensi localStorage (US10). */
'use strict';

/* Backend pengganti localStorage untuk pengujian atau bila localStorage diblokir. */
class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

function pickStorageBackend() {
  try {
    const probe = '__wni_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch (e) {
    return new MemoryStorage();
  }
}

function defaultSaveData() {
  return {
    version: 1,
    rp: 0,
    tickets: 0,                 // Kupon Quest (item gacha) — US7
    owned: ['budi'],
    selected: 'budi',
    highScore: 0,
    questsCleared: 0,
    runs: 0,
    muted: false,
    volume: 1
  };
}

class StorageManager {
  constructor(backend, key = CONFIG.SAVE_KEY) {
    this.backend = backend;
    this.key = key;
    this.data = defaultSaveData();
    this.load();
  }

  load() {
    let raw = null;
    try { raw = this.backend.getItem(this.key); } catch (e) { raw = null; }
    const base = defaultSaveData();
    if (!raw) { this.data = base; return this.data; }
    try {
      const parsed = JSON.parse(raw);
      const num = (v, d) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);
      const validIds = CHARACTER_CATALOG.map(c => c.id);
      const owned = Array.isArray(parsed.owned) ? parsed.owned.filter(id => validIds.includes(id)) : [];
      if (!owned.includes('budi')) owned.unshift('budi');
      this.data = {
        version: 1,
        rp: num(parsed.rp, 0),
        tickets: num(parsed.tickets, 0),
        owned: [...new Set(owned)],
        selected: owned.includes(parsed.selected) ? parsed.selected : 'budi',
        highScore: num(parsed.highScore, 0),
        questsCleared: num(parsed.questsCleared, 0),
        runs: num(parsed.runs, 0),
        muted: parsed.muted === true,
        volume: (typeof parsed.volume === 'number' && Number.isFinite(parsed.volume))
          ? clamp(parsed.volume, 0, 1) : 1
      };
    } catch (e) {
      this.data = base;           // data rusak -> mulai ulang dengan aman
    }
    return this.data;
  }

  save() {
    try { this.backend.setItem(this.key, JSON.stringify(this.data)); return true; }
    catch (e) { return false; }
  }

  reset() { this.data = defaultSaveData(); this.save(); }

  get rp() { return this.data.rp; }
  get tickets() { return this.data.tickets; }
  get selected() { return this.data.selected; }

  addRp(amount) { this.data.rp += Math.max(0, Math.floor(amount)); this.save(); }
  spendRp(amount) {
    if (amount < 0 || this.data.rp < amount) return false;
    this.data.rp -= amount; this.save(); return true;
  }
  addTickets(n = 1) { this.data.tickets += Math.max(0, Math.floor(n)); this.save(); }
  spendTickets(count = 1) {
    const n = Math.floor(count);
    if (!Number.isFinite(n) || n <= 0 || this.data.tickets < n) return false;
    this.data.tickets -= n;
    this.save();
    return true;
  }
  useTicket() {
    return this.spendTickets(1);
  }
  owns(id) { return this.data.owned.includes(id); }
  unlock(id) {
    if (this.owns(id)) return false;
    this.data.owned.push(id); this.save(); return true;
  }
  select(id) {
    if (!this.owns(id)) return false;
    this.data.selected = id; this.save(); return true;
  }
  /* Dipanggil saat game over. Mengembalikan true bila rekor baru. */
  recordRun(distanceMeters, earnedRp) {
    this.data.runs += 1;
    this.data.rp += Math.max(0, Math.floor(earnedRp));
    const best = distanceMeters > this.data.highScore;
    if (best) this.data.highScore = Math.floor(distanceMeters);
    this.save();
    return best;
  }
  addQuestCleared() { this.data.questsCleared += 1; this.save(); }
  setMuted(m) { this.data.muted = !!m; this.save(); }
  setVolume(v) {
    if (!Number.isFinite(v)) return;
    this.data.volume = clamp(v, 0, 1);
    this.save();
  }
}
