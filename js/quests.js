/* quests.js — QuestManager berbasis jarak tempuh (US6, US7) + 4 mini-game interaktif di Canvas.
   Setiap quest: update(dt, input) mengubah state; render(ctx) hanya menggambar. */
'use strict';

function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class QuestBase {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.time = 0;
    this.timeLimit = 10;
    this.finished = false;
    this.success = false;
    this.reason = '';
    this.mistakes = 0;
    this.sounds = [];               // antrean efek suara, dimainkan oleh host
    this.particles = new ParticleSystem();
  }
  get remaining() { return Math.max(0, this.timeLimit - this.time); }

  update(dt, input) {
    if (this.finished) return;
    this.time += dt;
    this.step(dt, input);
    this.particles.update(dt);
    if (!this.finished && this.time >= this.timeLimit) this.finish(false, 'Waktu habis!');
  }
  step() {}
  finish(success, reason = '') {
    if (this.finished) return;
    this.finished = true;
    this.success = success;
    this.reason = reason;
  }
  forceComplete(success = true) { this.finish(success, success ? 'Diselesaikan (debug)' : 'Digagalkan (debug)'); }
  emit(name) { this.sounds.push(name); }

  /* HUD bersama: judul, progres, dan bar waktu. */
  renderHud(ctx, progressText) {
    drawPanel(ctx, 16, 12, CONFIG.W - 32, 58, { fill: 'rgba(15,23,42,0.82)' });
    drawText(ctx, this.title, 34, 32, { size: 20, weight: 900, color: this.color });
    drawText(ctx, this.instruction, 34, 54, { size: 13, weight: 600, color: '#cbd5e1', maxWidth: 620 });
    drawText(ctx, progressText, CONFIG.W - 34, 32, { align: 'right', size: 18, weight: 900, color: '#fde68a' });
    const k = this.remaining / this.timeLimit;
    roundRectPath(ctx, CONFIG.W - 254, 48, 220, 10, 5); ctx.fillStyle = '#1e293b'; ctx.fill();
    roundRectPath(ctx, CONFIG.W - 254, 48, 220 * k, 10, 5);
    ctx.fillStyle = k > 0.35 ? '#22c55e' : (Math.floor(this.time * 6) % 2 ? '#ef4444' : '#f97316'); ctx.fill();
    drawText(ctx, this.remaining.toFixed(1) + ' s', CONFIG.W - 262, 53, { align: 'right', size: 12, weight: 800, color: '#e2e8f0' });
  }
  renderDebug() {}
}

/* ---------- 1. Karhutla: klik titik api (hit-test lingkaran) + nozel berotasi ke kursor ---------- */
class KarhutlaQuest extends QuestBase {
  constructor(rng) {
    super(rng);
    this.id = 'karhutla';
    this.title = 'DARURAT KARHUTLA!';
    this.color = '#fb923c';
    this.instruction = 'Klik/tap setiap titik api untuk menyemprot air (2x per api). Padamkan semua sebelum waktu habis!';
    this.timeLimit = 10;
    this.nozzle = { x: CONFIG.W / 2, y: CONFIG.H + 6 };
    this.aim = -Math.PI / 2;
    this.sprays = [];
    const slots = shuffle([[140, 300], [300, 250], [470, 330], [640, 260], [800, 320], [220, 420], [560, 430], [740, 420]], rng);
    this.fires = slots.slice(0, 6).map(([x, y], i) => ({
      x: x + (rng() - 0.5) * 30, y: y + (rng() - 0.5) * 20, radius: 36, strength: 1, seed: i * 1.7
    }));
  }
  get remainingFires() { return this.fires.filter(f => f.strength > 0).length; }
  fireHitCircle(f) { return { x: f.x, y: f.y - 24, radius: f.radius }; }

  step(dt, input) {
    const p = input.pointer;
    if (p.inside) this.aim = Math.atan2(p.y - this.nozzle.y, p.x - this.nozzle.x);
    if (p.justDown) {
      this.aim = Math.atan2(p.y - this.nozzle.y, p.x - this.nozzle.x);
      this.sprays.push({ x: p.x, y: p.y, life: 0.22 });
      this.emit('spray');
      const target = this.fires.find(f => f.strength > 0 && pointInCircle(p.x, p.y, this.fireHitCircle(f)));
      if (target) {
        target.strength = Math.max(0, target.strength - 0.56);
        target.coolTimer = 0.8;
        this.particles.burst(target.x, target.y - 20, 10, '#7dd3fc', this.rng, { speed: 140, life: 0.5 });
        if (target.strength <= 0) {
          this.emit('good');
          this.particles.burst(target.x, target.y - 10, 18, '#e2e8f0', this.rng, { speed: 90, life: 1, gravity: -120 });
        }
      }
    }
    for (const f of this.fires) {
      f.coolTimer = Math.max(0, (f.coolTimer || 0) - dt);
      if (f.strength > 0 && f.strength < 1 && f.coolTimer <= 0) {
        f.strength = Math.min(1, f.strength + 0.07 * dt); // api menjalar lagi bila dibiarkan
      }
    }
    for (const s of this.sprays) s.life -= dt;
    this.sprays = this.sprays.filter(s => s.life > 0);
    if (this.remainingFires === 0) this.finish(true, 'Hutan terselamatkan!');
  }

  render(ctx) {
    const { W, H } = CONFIG;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#431407'); g.addColorStop(0.5, '#7c2d12'); g.addColorStop(1, '#1c1917');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // siluet pohon (segitiga bertumpuk)
    for (let i = 0; i < 16; i++) {
      const x = i * 64 + (i % 2) * 20, h = 120 + (i * 37 % 70);
      ctx.fillStyle = i % 2 ? '#1c1917' : '#292524';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath(); ctx.moveTo(x - 34 + k * 6, 470 - k * h * 0.28); ctx.lineTo(x, 470 - h - k * 10); ctx.lineTo(x + 34 - k * 6, 470 - k * h * 0.28); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#44403c'; ctx.fillRect(x - 4, 460, 8, 20);
    }
    ctx.fillStyle = '#292524'; ctx.fillRect(0, 470, W, H - 470);
    // asap
    ctx.save(); ctx.globalAlpha = 0.18;
    for (let i = 0; i < 8; i++) {
      const ph = (this.time * 0.15 + i / 8) % 1;
      ctx.beginPath(); ctx.arc((i * 137) % W, 300 - ph * 280, 60 + ph * 60, 0, Math.PI * 2); ctx.fillStyle = '#a8a29e'; ctx.fill();
    }
    ctx.restore();
    // titik api / bekas api
    for (const f of this.fires) {
      if (f.strength > 0) {
        drawFire(ctx, f.x, f.y, 34 + 40 * f.strength, this.time, f.seed);
        const glow = ctx.createRadialGradient(f.x, f.y - 20, 4, f.x, f.y - 20, 80);
        glow.addColorStop(0, 'rgba(251,146,60,0.35)'); glow.addColorStop(1, 'rgba(251,146,60,0)');
        ctx.fillStyle = glow; ctx.fillRect(f.x - 80, f.y - 100, 160, 160);
      } else {
        ctx.save(); ctx.translate(f.x, f.y); ctx.scale(1, 0.3);
        ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fillStyle = '#0c0a09'; ctx.fill(); ctx.restore();
      }
    }
    // semprotan air: garis tebal dari ujung nozel ke titik klik
    const tipX = this.nozzle.x + Math.cos(this.aim) * 70, tipY = this.nozzle.y + Math.sin(this.aim) * 70;
    for (const s of this.sprays) {
      ctx.save();
      ctx.globalAlpha = s.life / 0.22;
      ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo((tipX + s.x) / 2, Math.min(tipY, s.y) - 60, s.x, s.y); ctx.stroke();
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
    }
    this.particles.render(ctx);
    // nozel selang: rotate di pangkal sesuai arah pointer
    ctx.save();
    ctx.translate(this.nozzle.x, this.nozzle.y);
    ctx.rotate(this.aim + Math.PI / 2);
    roundRectPath(ctx, -12, -72, 24, 72, 6); ctx.fillStyle = '#b91c1c'; ctx.fill();
    ctx.fillStyle = '#facc15'; ctx.fillRect(-14, -78, 28, 12);
    ctx.fillStyle = '#9ca3af'; ctx.fillRect(-8, -88, 16, 12);
    ctx.restore();
    ctx.beginPath(); ctx.arc(this.nozzle.x, this.nozzle.y, 30, Math.PI, Math.PI * 2); ctx.fillStyle = '#7f1d1d'; ctx.fill();
    this.renderHud(ctx, `Api tersisa: ${this.remainingFires}`);
  }

  renderDebug(ctx) {
    ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5;
    for (const f of this.fires) if (f.strength > 0) {
      const c = this.fireHitCircle(f); ctx.beginPath(); ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
}

/* ---------- 2. Kopdes: klik-drag barang ke rak yang benar (AABB drop zone) ---------- */
const KOPDES_ITEMS = {
  sembako: [['beras', 'Beras'], ['minyak', 'Minyak Goreng'], ['telur', 'Telur'], ['gula', 'Gula Pasir']],
  rumah:   [['lpg', 'LPG 3 kg'], ['sabun', 'Sabun'], ['deterjen', 'Deterjen'], ['korek', 'Korek Api']]
};

class KopdesQuest extends QuestBase {
  constructor(rng) {
    super(rng);
    this.id = 'kopdes';
    this.title = 'BANTU TATA KOPERASI DESA';
    this.color = '#4ade80';
    this.instruction = 'Seret (klik-tahan-geser) tiap barang ke rak yang sesuai. Maksimal 2 kesalahan.';
    this.timeLimit = 15;
    this.bins = [
      { x: 70, y: 300, width: 360, height: 200, cat: 'sembako', label: 'RAK SEMBAKO', color: '#16a34a', count: 0 },
      { x: 530, y: 300, width: 360, height: 200, cat: 'rumah', label: 'RUMAH TANGGA & ENERGI', color: '#2563eb', count: 0 }
    ];
    const pickS = shuffle(KOPDES_ITEMS.sembako, rng).slice(0, rng() < 0.5 ? 3 : 2);
    const pickR = shuffle(KOPDES_ITEMS.rumah, rng).slice(0, 5 - pickS.length);
    const all = shuffle([...pickS.map(i => [...i, 'sembako']), ...pickR.map(i => [...i, 'rumah'])], rng);
    this.items = all.map(([kind, name, cat], i) => {
      const x = 170 + i * 155, y = 185;
      return { kind, name, cat, x, y, homeX: x, homeY: y, width: 84, height: 84, placed: false, shake: 0 };
    });
    this.drag = null;
    this.hoverBin = null;
  }
  itemRect(it) { return { x: it.x - it.width / 2, y: it.y - it.height / 2, width: it.width, height: it.height }; }
  get placedCount() { return this.items.filter(i => i.placed).length; }

  overlapArea(a, b) {
    const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? w * h : 0;
  }
  binUnder(it) {
    const r = this.itemRect(it);
    let best = null, bestA = 0;
    for (const b of this.bins) {
      if (!aabbCollision(r, b)) continue;
      const a = this.overlapArea(r, b);
      if (a > bestA) { bestA = a; best = b; }
    }
    return best;
  }

  step(dt, input) {
    const p = input.pointer;
    if (p.justDown && !this.drag) {
      for (let i = this.items.length - 1; i >= 0; i--) {
        const it = this.items[i];
        if (!it.placed && pointInRect(p.x, p.y, this.itemRect(it))) {
          this.drag = { item: it, offX: p.x - it.x, offY: p.y - it.y };
          this.items.splice(i, 1); this.items.push(it);       // bawa ke depan (digambar terakhir)
          this.emit('click');
          break;
        }
      }
    }
    if (this.drag) {
      const it = this.drag.item;
      it.x = p.x - this.drag.offX; it.y = p.y - this.drag.offY;
      this.hoverBin = this.binUnder(it);
      if (p.justUp || !p.down) {
        const bin = this.hoverBin;
        if (bin && bin.cat === it.cat) {
          it.placed = true;
          const slot = bin.count++;
          it.homeX = bin.x + 60 + (slot % 3) * 120; it.homeY = bin.y + 80 + Math.floor(slot / 3) * 70;
          this.emit('good');
          this.particles.burst(it.homeX, it.homeY, 14, '#86efac', this.rng, { speed: 160 });
        } else if (bin) {
          this.mistakes++;
          it.shake = 0.45;
          this.emit('bad');
        }
        this.drag = null; this.hoverBin = null;
      }
    }
    for (const it of this.items) {
      if (this.drag && this.drag.item === it) continue;
      const k = Math.min(1, dt * 12);
      it.x += (it.homeX - it.x) * k; it.y += (it.homeY - it.y) * k;
      it.shake = Math.max(0, it.shake - dt);
    }
    if (this.mistakes >= 3) this.finish(false, 'Terlalu banyak salah rak!');
    else if (this.placedCount === this.items.length) this.finish(true, 'Kopdes rapi, warga senang!');
  }

  render(ctx) {
    const { W, H } = CONFIG;
    ctx.fillStyle = '#7c4a1e'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#8b5a2b';
    for (let y = 0; y < H; y += 28) ctx.fillRect(0, y, W, 2);           // papan kayu
    drawPanel(ctx, 250, 84, 460, 40, { fill: '#b91c1c', stroke: '#fde68a', radius: 10 });
    drawText(ctx, 'KOPERASI DESA MERAH PUTIH', W / 2, 105, { align: 'center', size: 20, weight: 900 });
    // meja barang
    ctx.fillStyle = '#5b3412'; ctx.fillRect(60, 232, W - 120, 18);
    ctx.fillStyle = '#3f230b'; ctx.fillRect(80, 250, 14, 40); ctx.fillRect(W - 94, 250, 14, 40);
    for (const b of this.bins) {
      const hl = this.hoverBin === b;
      drawPanel(ctx, b.x, b.y, b.width, b.height, { fill: hl ? shadeColor(b.color, 0.25) : shadeColor(b.color, -0.35), stroke: hl ? '#fde047' : 'rgba(255,255,255,0.3)', lineWidth: hl ? 4 : 2 });
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(b.x + 10, b.y + 112, b.width - 20, 6); ctx.fillRect(b.x + 10, b.y + 182, b.width - 20, 6); // papan rak
      drawText(ctx, b.label, b.x + b.width / 2, b.y + 22, { align: 'center', size: 16, weight: 900 });
    }
    for (const it of this.items) {
      const dragging = this.drag && this.drag.item === it;
      ctx.save();
      const sx = it.shake > 0 ? Math.sin(it.shake * 60) * 6 : 0;
      ctx.translate(it.x + sx, it.y);
      if (dragging) { ctx.scale(1.12, 1.12); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 8; }
      if (!it.placed) { roundRectPath(ctx, -40, -40, 80, 80, 12); ctx.fillStyle = 'rgba(255,251,235,0.9)'; ctx.fill(); }
      ctx.shadowColor = 'transparent';
      drawGrocery(ctx, it.kind, 0, -4, it.placed ? 1 : 1.25);
      if (!it.placed) drawText(ctx, it.name, 0, 31, { align: 'center', size: 11, weight: 800, color: '#451a03', maxWidth: 76 });
      ctx.restore();
    }
    this.particles.render(ctx);
    this.renderHud(ctx, `Tertata ${this.placedCount}/${this.items.length} · Salah ${this.mistakes}/3`);
  }

  renderDebug(ctx) {
    ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#38bdf8'; for (const b of this.bins) ctx.strokeRect(b.x, b.y, b.width, b.height);
    ctx.strokeStyle = '#22c55e'; for (const it of this.items) if (!it.placed) { const r = this.itemRect(it); ctx.strokeRect(r.x, r.y, r.width, r.height); }
    ctx.restore();
  }
}

/* ---------- 3. MBG: sortir makanan layak/tidak di ban berjalan (clip + drag) ---------- */
class MbgSortQuest extends QuestBase {
  constructor(rng) {
    super(rng);
    this.id = 'mbg';
    this.title = 'SORTIR MAKAN BERGIZI GRATIS';
    this.color = '#facc15';
    this.instruction = 'Seret nampan dari ban berjalan ke zona yang benar (atau tekan ← layak / → tidak layak). Maks 1 salah.';
    this.timeLimit = 16;
    this.belt = { x: 0, y: 150, width: CONFIG.W, height: 120 };
    this.beltSpeed = 135;
    this.beltOffset = 0;
    this.zones = [
      { x: 110, y: 330, width: 320, height: 170, fresh: true, label: 'LAYAK SAJI', color: '#16a34a' },
      { x: 530, y: 330, width: 320, height: 170, fresh: false, label: 'TIDAK LAYAK', color: '#dc2626' }
    ];
    this.queue = shuffle([true, true, true, false, false, false], rng);
    this.total = this.queue.length;
    this.trays = [];
    this.spawnTimer = 0;
    this.sorted = 0;
    this.processed = 0;
    this.drag = null;
    this.hoverZone = null;
  }
  trayRect(t) { return { x: t.x - 34, y: t.y - 26, width: 68, height: 52 }; }

  resolve(tray, zone) {
    this.trays = this.trays.filter(t => t !== tray);
    this.processed++;
    if (zone.fresh === tray.fresh) {
      this.sorted++;
      this.emit('good');
      this.particles.burst(zone.x + zone.width / 2, zone.y + 90, 14, zone.fresh ? '#86efac' : '#fca5a5', this.rng, { speed: 150 });
    } else {
      this.mistakes++;
      this.emit('bad');
    }
  }

  step(dt, input) {
    const p = input.pointer;
    this.beltOffset = (this.beltOffset + this.beltSpeed * dt) % 40;
    this.spawnTimer -= dt;
    if (this.queue.length && this.spawnTimer <= 0) {
      this.trays.push({ x: -50, y: this.belt.y + 62, fresh: this.queue.shift(), onBelt: true });
      this.spawnTimer = 1.1;
    }
    for (const t of this.trays) if (t.onBelt) t.x += this.beltSpeed * dt;

    // alternatif keyboard: sortir nampan terdepan
    const front = this.trays.filter(t => t.onBelt).sort((a, b) => b.x - a.x)[0];
    if (front && front.x > 20) {
      if (input.wasPressed('ArrowLeft')) this.resolve(front, this.zones[0]);
      else if (input.wasPressed('ArrowRight')) this.resolve(front, this.zones[1]);
    }

    if (p.justDown && !this.drag) {
      const hit = this.trays.find(t => t.onBelt && pointInRect(p.x, p.y, this.trayRect(t)));
      if (hit) { this.drag = { tray: hit, offX: p.x - hit.x, offY: p.y - hit.y }; hit.onBelt = false; this.emit('click'); }
    }
    if (this.drag) {
      const t = this.drag.tray;
      t.x = p.x - this.drag.offX; t.y = p.y - this.drag.offY;
      const r = this.trayRect(t);
      this.hoverZone = this.zones.find(z => aabbCollision(r, z)) || null;
      if (p.justUp || !p.down) {
        if (this.hoverZone) this.resolve(t, this.hoverZone);
        else { t.onBelt = true; t.y = this.belt.y + 62; }      // kembali ke ban berjalan
        this.drag = null; this.hoverZone = null;
      }
    }
    // nampan yang lolos di ujung ban = salah
    for (const t of this.trays.slice()) {
      if (t.onBelt && t.x > CONFIG.W + 40) {
        this.trays = this.trays.filter(q => q !== t);
        this.processed++; this.mistakes++; this.emit('bad');
      }
    }
    if (this.mistakes >= 2) this.finish(false, 'Makanan tidak layak lolos ke siswa!');
    else if (this.processed >= this.total) this.finish(true, 'Semua siswa makan sehat!');
  }

  render(ctx) {
    const { W, H } = CONFIG;
    // dinding dapur sekolah (ubin)
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    // ban berjalan + nampan, dipotong (clip) oleh area ban
    const b = this.belt;
    ctx.fillStyle = '#475569'; ctx.fillRect(b.x, b.y - 10, b.width, b.height + 20);
    ctx.save();
    ctx.beginPath(); ctx.rect(b.x, b.y, b.width, b.height); ctx.clip();
    ctx.fillStyle = '#1f2937'; ctx.fillRect(b.x, b.y, b.width, b.height);
    ctx.fillStyle = '#374151';
    for (let x = -40 + this.beltOffset; x < W; x += 40) ctx.fillRect(x, b.y, 18, b.height);
    for (const t of this.trays) if (t.onBelt) drawMbgTray(ctx, t.x, t.y, 1.15, t.fresh, this.time);
    ctx.restore();
    // roller berputar
    for (let x = 30; x < W; x += 90) {
      ctx.save(); ctx.translate(x, b.y + b.height + 14); ctx.rotate(this.time * 4);
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fillStyle = '#94a3b8'; ctx.fill();
      ctx.fillStyle = '#475569'; ctx.fillRect(-10, -2, 20, 4);
      ctx.restore();
    }
    for (const z of this.zones) {
      const hl = this.hoverZone === z;
      drawPanel(ctx, z.x, z.y, z.width, z.height, { fill: hl ? shadeColor(z.color, 0.3) : shadeColor(z.color, -0.2), stroke: hl ? '#fde047' : 'rgba(255,255,255,0.4)', lineWidth: hl ? 4 : 2 });
      ctx.save();
      ctx.translate(z.x + z.width / 2, z.y + 95);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath();
      if (z.fresh) { ctx.moveTo(-28, 0); ctx.lineTo(-8, 22); ctx.lineTo(30, -22); }   // centang
      else { ctx.moveTo(-24, -24); ctx.lineTo(24, 24); ctx.moveTo(24, -24); ctx.lineTo(-24, 24); }  // silang
      ctx.stroke();
      ctx.restore();
      drawText(ctx, z.label, z.x + z.width / 2, z.y + 28, { align: 'center', size: 20, weight: 900 });
      drawText(ctx, z.fresh ? '← panah kiri' : 'panah kanan →', z.x + z.width / 2, z.y + z.height - 18, { align: 'center', size: 12, weight: 700, color: '#f1f5f9' });
    }
    if (this.drag) {
      const t = this.drag.tray;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 14;
      drawMbgTray(ctx, t.x, t.y, 1.3, t.fresh, this.time);
      ctx.restore();
    }
    this.particles.render(ctx);
    this.renderHud(ctx, `Benar ${this.sorted}/${this.total} · Salah ${this.mistakes}/2`);
  }

  renderDebug(ctx) {
    ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#38bdf8'; for (const z of this.zones) ctx.strokeRect(z.x, z.y, z.width, z.height);
    ctx.strokeStyle = '#f472b6'; ctx.strokeRect(this.belt.x, this.belt.y, this.belt.width, this.belt.height);
    ctx.strokeStyle = '#22c55e'; for (const t of this.trays) { const r = this.trayRect(t); ctx.strokeRect(r.x, r.y, r.width, r.height); }
    ctx.restore();
  }
}

/* ---------- 4. Kuliner: tebak asal makanan daerah (hit-test kartu / tombol 1–4) ---------- */
const DISHES = [
  { id: 'rendang', name: 'Rendang', region: 'Sumatera Barat', hint: 'Daging dimasak santan & rempah berjam-jam.' },
  { id: 'pempek', name: 'Pempek', region: 'Sumatera Selatan', hint: 'Olahan ikan & sagu, disiram kuah cuko.' },
  { id: 'gudeg', name: 'Gudeg', region: 'DI Yogyakarta', hint: 'Nangka muda manis bersama telur & areh.' },
  { id: 'satelilit', name: 'Sate Lilit', region: 'Bali', hint: 'Daging cincang dililit pada batang serai.' },
  { id: 'keraktelor', name: 'Kerak Telor', region: 'DKI Jakarta', hint: 'Telur & ketan dimasak di atas arang, ikon Betawi.' },
  { id: 'papeda', name: 'Papeda', region: 'Papua', hint: 'Bubur sagu kenyal dengan kuah ikan kuning.' },
  { id: 'coto', name: 'Coto', region: 'Sulawesi Selatan', hint: 'Sup jeroan berempah khas Makassar.' }
];

class KulinerQuest extends QuestBase {
  constructor(rng) {
    super(rng);
    this.id = 'kuliner';
    this.title = 'TEBAK KULINER NUSANTARA';
    this.color = '#f472b6';
    this.instruction = 'Hidangan ini khas daerah mana? Klik kartu jawaban atau tekan 1–4. Butuh 2 jawaban benar.';
    this.timeLimit = 15;
    this.rounds = shuffle(DISHES, rng).slice(0, 3);
    this.round = 0;
    this.correct = 0;
    this.feedback = 0;           // jeda umpan balik setelah menjawab
    this.chosen = -1;
    this.cards = [];
    this.setupRound();
  }
  get dish() { return this.rounds[this.round]; }

  setupRound() {
    const d = this.dish;
    const others = shuffle(DISHES.filter(x => x.region !== d.region), this.rng).slice(0, 3).map(x => x.region);
    const options = shuffle([d.region, ...others], this.rng);
    this.cards = options.map((region, i) => ({ x: 36 + i * 228, y: 430, width: 204, height: 76, region, hover: false }));
    this.chosen = -1;
  }

  answer(i) {
    if (this.feedback > 0 || i < 0 || i >= this.cards.length) return;
    this.chosen = i;
    if (this.cards[i].region === this.dish.region) { this.correct++; this.emit('good'); }
    else { this.mistakes++; this.emit('bad'); }
    this.feedback = 0.8;
  }

  step(dt, input) {
    const p = input.pointer;
    for (const c of this.cards) c.hover = pointInRect(p.x, p.y, c);
    if (this.feedback > 0) {
      this.feedback -= dt;
      if (this.feedback <= 0) {
        if (this.correct >= 2) return this.finish(true, 'Lidah Nusantara sejati!');
        if (this.mistakes >= 2) return this.finish(false, 'Belum kenal kuliner daerah...');
        this.round++;
        if (this.round >= this.rounds.length) return this.finish(this.correct >= 2, 'Ronde habis.');
        this.setupRound();
      }
      return;
    }
    if (p.justDown) this.answer(this.cards.findIndex(c => pointInRect(p.x, p.y, c)));
    ['Digit1', 'Digit2', 'Digit3', 'Digit4'].forEach((k, i) => { if (input.wasPressed(k)) this.answer(i); });
  }

  render(ctx) {
    const { W } = CONFIG;
    const g = ctx.createLinearGradient(0, 0, 0, CONFIG.H);
    g.addColorStop(0, '#831843'); g.addColorStop(1, '#3b0764');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, CONFIG.H);
    // meja kayu
    ctx.fillStyle = '#92400e'; ctx.fillRect(0, 300, W, 110);
    ctx.fillStyle = '#78350f'; for (let x = 0; x < W; x += 80) ctx.fillRect(x, 300, 3, 110);
    const d = this.dish;
    drawDish(ctx, d.id, W / 2, 300, 1.55, this.time);
    drawPanel(ctx, W / 2 - 230, 90, 460, 72, { fill: 'rgba(15,23,42,0.75)' });
    drawText(ctx, `Ronde ${this.round + 1}/3 — "${d.name}"`, W / 2, 112, { align: 'center', size: 22, weight: 900, color: '#fbcfe8' });
    drawText(ctx, d.hint, W / 2, 142, { align: 'center', size: 14, weight: 600, color: '#e2e8f0', maxWidth: 440 });
    this.cards.forEach((c, i) => {
      let color = '#7c3aed';
      if (this.feedback > 0) {
        if (c.region === d.region) color = '#16a34a';
        else if (i === this.chosen) color = '#dc2626';
        else color = '#475569';
      }
      drawButton(ctx, { ...c, label: c.region, sub: `tombol ${i + 1}`, color, hover: c.hover && this.feedback <= 0, size: 17 }, this.time);
    });
    this.particles.render(ctx);
    this.renderHud(ctx, `Benar ${this.correct}/2 · Salah ${this.mistakes}/2`);
  }

  renderDebug(ctx) {
    ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5;
    for (const c of this.cards) ctx.strokeRect(c.x, c.y, c.width, c.height);
    ctx.restore();
  }
}

/* ---------- Manajer quest berbasis jarak ---------- */
const QUEST_TYPES = { karhutla: KarhutlaQuest, kopdes: KopdesQuest, mbg: MbgSortQuest, kuliner: KulinerQuest };
const QUEST_ORDER = ['karhutla', 'kopdes', 'mbg', 'kuliner'];

class QuestManager {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.reset();
  }
  reset() {
    this.nextAt = CONFIG.QUEST_FIRST;
    this.count = 0;
    this.last = null;
  }
  shouldTrigger(distanceMeters) { return distanceMeters >= this.nextAt; }
  advance() {
    this.count++;
    this.nextAt += CONFIG.QUEST_STEP + CONFIG.QUEST_STEP_GROWTH * this.count;
  }
  /* Pilih jenis quest acak yang tidak sama dengan quest sebelumnya. */
  create(type = null) {
    if (!type) {
      const options = QUEST_ORDER.filter(t => t !== this.last);
      type = options[Math.floor(this.rng() * options.length)];
    }
    this.last = type;
    return new QUEST_TYPES[type](this.rng);
  }
}
