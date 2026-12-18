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
/* ---------- Dekor Karhutla (gradien langit, lapisan gunung/pohon, bara additive blending) ---------- */
function drawKarhutlaBackdrop(ctx, W, H, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#12060a'); g.addColorStop(0.45, '#5b1d0f'); g.addColorStop(0.78, '#c2410c'); g.addColorStop(1, '#431407');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // bulan merah tertutup asap
  const mg = ctx.createRadialGradient(790, 150, 6, 790, 150, 110);
  mg.addColorStop(0, 'rgba(254,202,202,0.95)'); mg.addColorStop(0.25, 'rgba(239,68,68,0.55)'); mg.addColorStop(1, 'rgba(239,68,68,0)');
  ctx.fillStyle = mg; ctx.fillRect(660, 20, 260, 260);
  ctx.fillStyle = 'rgba(254,226,226,0.85)'; ctx.beginPath(); ctx.arc(790, 150, 30, 0, Math.PI * 2); ctx.fill();
  // pegunungan berlapis
  const ridge = (base, amp, f1, f2, color, ph) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 16) ctx.lineTo(x, base - amp * (0.6 * Math.sin(x * f1 + ph) + 0.4 * Math.sin(x * f2 + ph * 2)));
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  };
  ridge(400, 70, 0.006, 0.017, '#3b1410', 1);
  ridge(440, 55, 0.009, 0.023, '#2a0e0b', 4);
  // dua baris pohon (belakang lebih kecil dan terang)
  for (let row = 0; row < 2; row++) {
    const base = row ? 486 : 452, sc = row ? 1 : 0.7;
    ctx.fillStyle = row ? '#150907' : '#241009';
    for (let i = 0; i < 18; i++) {
      const x = i * 58 + (row ? 20 : 0) + (i * 13 % 9), h = (110 + (i * 37 % 60)) * sc;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath(); ctx.moveTo(x - 32 * sc + k * 6, base - k * h * 0.28); ctx.lineTo(x, base - h - k * 10 * sc); ctx.lineTo(x + 32 * sc - k * 6, base - k * h * 0.28); ctx.closePath(); ctx.fill();
      }
      ctx.fillRect(x - 4 * sc, base - 8, 8 * sc, 24);
    }
  }
  // tanah hangus dengan retakan membara
  ctx.fillStyle = '#1a0d08'; ctx.fillRect(0, 486, W, H - 486);
  ctx.save(); ctx.strokeStyle = `rgba(251,146,60,${0.35 + Math.sin(t * 3) * 0.12})`; ctx.lineWidth = 2; ctx.shadowColor = '#f97316'; ctx.shadowBlur = 8;
  for (let i = 0; i < 9; i++) {
    const x = 40 + i * 108;
    ctx.beginPath(); ctx.moveTo(x, 492); ctx.lineTo(x + 18, 508); ctx.lineTo(x - 6, 524); ctx.lineTo(x + 22, 538); ctx.stroke();
  }
  ctx.restore();
  // asap tebal naik
  ctx.save();
  for (let i = 0; i < 8; i++) {
    const ph = (t * 0.15 + i / 8) % 1, sx = (i * 137) % W, sy = 300 - ph * 280, r = 60 + ph * 60;
    const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, r);
    sg.addColorStop(0, `rgba(168,162,158,${0.26 * (1 - ph)})`); sg.addColorStop(1, 'rgba(168,162,158,0)');
    ctx.fillStyle = sg; ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  ctx.restore();
}

function drawKarhutlaEmbers(ctx, W, t) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 36; i++) {
    const sp = 30 + (i * 17 % 40), ph = (t * sp / 540 + i * 0.137) % 1;
    const x = ((i * 83 + Math.sin(t * 1.5 + i) * 24) % W + W) % W, y = 520 - ph * 520;
    ctx.fillStyle = `rgba(253,${160 + (i * 11 % 80)},60,${0.8 * (1 - ph)})`; ctx.fillRect(x, y, 3, 3);
  }
  ctx.restore();
}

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
    this.ptr = { x: p.x, y: p.y, inside: p.inside };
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
          this.particles.float(target.x, target.y - 80, 'PADAM!', '#7dd3fc');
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
    const t = this.time;
    drawKarhutlaBackdrop(ctx, W, H, t);
    // titik api: cahaya additive + lidah api + cincin sisa kekuatan; bekas api berasap
    for (const f of this.fires) {
      if (f.strength > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const glow = ctx.createRadialGradient(f.x, f.y - 20, 4, f.x, f.y - 20, 120);
        glow.addColorStop(0, `rgba(251,146,60,${0.25 + 0.35 * f.strength})`); glow.addColorStop(1, 'rgba(251,146,60,0)');
        ctx.fillStyle = glow; ctx.fillRect(f.x - 120, f.y - 140, 240, 240);
        ctx.restore();
        drawFire(ctx, f.x, f.y, 34 + 40 * f.strength, t, f.seed);
        ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(125,211,252,0.75)';
        ctx.beginPath(); ctx.arc(f.x, f.y - 24, f.radius + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f.strength); ctx.stroke();
        ctx.restore();
      } else {
        ctx.save(); ctx.translate(f.x, f.y); ctx.scale(1, 0.3);
        ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fillStyle = '#0c0a09'; ctx.fill(); ctx.restore();
        for (let k = 0; k < 3; k++) {                                     // kepulan asap tipis dari bekas api
          const ph = (t * 0.5 + k / 3 + f.seed) % 1;
          ctx.fillStyle = `rgba(214,211,209,${0.22 * (1 - ph)})`;
          ctx.beginPath(); ctx.arc(f.x + Math.sin(ph * 6 + k) * 8, f.y - ph * 60, 8 + ph * 14, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    drawKarhutlaEmbers(ctx, W, t);
    // semprotan air melengkung + tetesan + riak di titik tembak
    const tipX = this.nozzle.x + Math.cos(this.aim) * 70, tipY = this.nozzle.y + Math.sin(this.aim) * 70;
    for (const s of this.sprays) {
      const k = s.life / 0.22, cx = (tipX + s.x) / 2, cy = Math.min(tipY, s.y) - 60;
      ctx.save(); ctx.globalAlpha = k; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(125,211,252,0.9)'; ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.quadraticCurveTo(cx, cy, s.x, s.y); ctx.stroke();
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#bae6fd';
      for (let u = 0.15; u < 1; u += 0.17) {
        const px = (1 - u) * (1 - u) * tipX + 2 * (1 - u) * u * cx + u * u * s.x;
        const py = (1 - u) * (1 - u) * tipY + 2 * (1 - u) * u * cy + u * u * s.y;
        ctx.beginPath(); ctx.arc(px + Math.sin(u * 40) * 9, py + Math.cos(u * 40) * 9, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(s.x, s.y, (1 - k) * 42 + 6, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    this.particles.render(ctx);
    // selang & nozel: pangkal hidran merah, badan berkilap, ujung kuningan
    ctx.save();
    ctx.translate(this.nozzle.x, this.nozzle.y);
    ctx.rotate(this.aim + Math.PI / 2);
    const bg = ctx.createLinearGradient(-12, 0, 12, 0);
    bg.addColorStop(0, '#7f1d1d'); bg.addColorStop(0.45, '#ef4444'); bg.addColorStop(1, '#7f1d1d');
    roundRectPath(ctx, -12, -72, 24, 72, 6); ctx.fillStyle = bg; ctx.fill();
    ctx.fillStyle = '#facc15'; ctx.fillRect(-14, -78, 28, 12);
    ctx.fillStyle = '#ca8a04'; ctx.fillRect(-14, -70, 28, 3);
    const tg = ctx.createLinearGradient(-8, 0, 8, 0);
    tg.addColorStop(0, '#6b7280'); tg.addColorStop(0.5, '#e5e7eb'); tg.addColorStop(1, '#6b7280');
    ctx.fillStyle = tg; ctx.fillRect(-8, -90, 16, 14);
    ctx.restore();
    const hg = ctx.createLinearGradient(this.nozzle.x - 30, 0, this.nozzle.x + 30, 0);
    hg.addColorStop(0, '#7f1d1d'); hg.addColorStop(0.4, '#dc2626'); hg.addColorStop(1, '#7f1d1d');
    ctx.beginPath(); ctx.arc(this.nozzle.x, this.nozzle.y, 34, Math.PI, Math.PI * 2); ctx.fillStyle = hg; ctx.fill();
    ctx.fillStyle = '#fbbf24'; ctx.fillRect(this.nozzle.x - 34, H - 22, 68, 5);
    // bidikan di kursor (merah bila tepat di atas api)
    const pt = this.ptr;
    if (pt && pt.inside && !this.finished) {
      const over = this.fires.some(f => f.strength > 0 && pointInCircle(pt.x, pt.y, this.fireHitCircle(f)));
      ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(t * (over ? 2 : 0.6));
      ctx.strokeStyle = over ? '#fca5a5' : 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, over ? 20 : 15, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(over ? 24 : 19, 0); ctx.lineTo(over ? 31 : 25, 0); ctx.stroke(); }
      ctx.restore();
    }
    // vinyet merah gelap
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.65);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(30,5,0,0.55)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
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

/* ---------- 2. Koperasi: klik-drag barang ke rak yang benar (AABB drop zone) ---------- */
const KOPDES_ITEMS = {
  sembako: [['beras', 'Beras'], ['minyak', 'Minyak Goreng'], ['telur', 'Telur'], ['gula', 'Gula Pasir']],
  rumah:   [['lpg', 'LPG 3 kg'], ['sabun', 'Sabun'], ['deterjen', 'Deterjen'], ['korek', 'Korek Api']]
};

/* ---------- Dekor Koperasi Desa (gradien, pola berulang, path, bayangan) ---------- */
function drawKopdesBackdrop(ctx, W, H, t) {
  // dinding papan kayu jati
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#5a3418'); g.addColorStop(0.55, '#7c4a1e'); g.addColorStop(1, '#4a2a12');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < 508; y += 30) {
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(0, y, W, 2);
    ctx.fillStyle = 'rgba(255,220,160,0.06)'; ctx.fillRect(0, y + 2, W, 3);
  }
  // pola kawung (batik) samar di dinding belakang
  ctx.save(); ctx.globalAlpha = 0.08; ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2;
  for (let row = 0, y = 100; y < 232; row++, y += 44) {
    for (let x = row % 2 ? 22 : 0; x < W + 44; x += 44) {
      ctx.beginPath(); ctx.ellipse(x, y, 16, 22, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y, 22, 16, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
  // bendera rumbai merah-putih (kurva tali melorot, segitiga bergoyang pelan)
  ctx.strokeStyle = '#2b1606'; ctx.lineWidth = 2; ctx.beginPath();
  const segW = W / 6, sag = 14;
  for (let sgi = 0; sgi < 6; sgi++) {
    const x0 = sgi * segW; ctx.moveTo(x0, 72); ctx.quadraticCurveTo(x0 + segW / 2, 72 + sag * 2, x0 + segW, 72);
  }
  ctx.stroke();
  for (let i = 0; i < 24; i++) {
    const u = (i + 0.5) / 24, sgi = Math.floor(u * 6), lu = u * 6 - sgi;
    const fx = u * W, fy = 72 + sag * 2 * lu * (1 - lu) * 2;
    const sw = Math.sin(t * 2.2 + i) * 2;
    ctx.fillStyle = i % 2 ? '#fff7ed' : '#dc2626';
    ctx.beginPath(); ctx.moveTo(fx - 12, fy); ctx.lineTo(fx + 12, fy); ctx.lineTo(fx + sw, fy + 26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.stroke();
  }
  // lampu gantung kiri-kanan, cahaya berkedip halus
  for (const lx of [150, W - 150]) {
    const f = 0.85 + Math.sin(t * 5 + lx) * 0.08;
    const gl = ctx.createRadialGradient(lx, 126, 4, lx, 126, 120);
    gl.addColorStop(0, `rgba(255,214,120,${0.55 * f})`); gl.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = gl; ctx.fillRect(lx - 120, 70, 240, 240);
    ctx.strokeStyle = '#2b1606'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx, 70); ctx.lineTo(lx, 100); ctx.stroke();
    ctx.fillStyle = '#7f1d1d'; ctx.beginPath(); ctx.moveTo(lx - 16, 108); ctx.lineTo(lx - 8, 98); ctx.lineTo(lx + 8, 98); ctx.lineTo(lx + 16, 108); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.ellipse(lx, 120, 14, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff7d6'; ctx.beginPath(); ctx.ellipse(lx - 4, 116, 5, 7, 0, 0, Math.PI * 2); ctx.fill();
  }
  // papan nama digantung tali
  ctx.strokeStyle = '#2b1606'; ctx.lineWidth = 3;
  for (const rx of [290, 670]) { ctx.beginPath(); ctx.moveTo(rx, 70); ctx.lineTo(rx, 86); ctx.stroke(); }
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
  const sg = ctx.createLinearGradient(0, 84, 0, 126);
  sg.addColorStop(0, '#d23a2c'); sg.addColorStop(1, '#8f1616');
  roundRectPath(ctx, 250, 84, 460, 42, 12); ctx.fillStyle = sg; ctx.fill();
  ctx.restore();
  roundRectPath(ctx, 250, 84, 460, 42, 12); ctx.lineWidth = 3; ctx.strokeStyle = '#fde68a'; ctx.stroke();
  roundRectPath(ctx, 257, 91, 446, 28, 8); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(253,230,138,0.5)'; ctx.stroke();
  drawText(ctx, 'KOPERASI', W / 2, 106, { align: 'center', size: 22, weight: 900, color: '#fff7d6', stroke: '#5f0f0f', strokeWidth: 4 });
  for (const sx of [300, 660]) {                                     // bintang kecil di sisi papan
    ctx.fillStyle = '#fde68a'; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4 : 9; ctx.lineTo(sx + Math.cos(a) * r, 105 + Math.sin(a) * r); }
    ctx.closePath(); ctx.fill();
  }
  // meja barang
  const sh = ctx.createLinearGradient(0, 250, 0, 272);
  sh.addColorStop(0, 'rgba(0,0,0,0.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh; ctx.fillRect(60, 250, W - 120, 22);
  ctx.fillStyle = '#3f230b'; ctx.fillRect(80, 250, 14, 44); ctx.fillRect(W - 94, 250, 14, 44);
  const tg = ctx.createLinearGradient(0, 232, 0, 250);
  tg.addColorStop(0, '#a8713a'); tg.addColorStop(1, '#5b3412');
  roundRectPath(ctx, 56, 232, W - 112, 18, 4); ctx.fillStyle = tg; ctx.fill();
  ctx.save(); roundRectPath(ctx, 56, 232, W - 112, 18, 4); ctx.clip();       // taplak kotak-kotak merah-putih
  for (let gx = 56, c = 0; gx < W - 56; gx += 9, c++) for (let r = 0; r < 2; r++) {
    ctx.fillStyle = (c + r) % 2 ? '#fff7ed' : '#e11d48'; ctx.fillRect(gx, 232 + r * 9, 9, 9);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(56, 245, W - 112, 5);
  ctx.restore();
  // lantai ubin + lis
  ctx.fillStyle = '#3a200c'; ctx.fillRect(0, 506, W, 6);
  for (let x = 0, k = 0; x < W; x += 40, k++) for (let y = 512, r = 0; y < H; y += 20, r++) {
    ctx.fillStyle = (k + r) % 2 ? '#d9c6a0' : '#b99f76'; ctx.fillRect(x, y, 40, 20);
  }
}

function drawKopdesShelf(ctx, b, hl, t) {
  const { x, y, width: w, height: h } = b;
  const flash = Math.max(0, b.flash || 0), pulse = Math.max(0, b.pulse || 0);
  ctx.save();
  ctx.shadowColor = hl ? 'rgba(253,224,71,0.9)' : 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = hl ? 26 + Math.sin(t * 10) * 6 : 16; ctx.shadowOffsetY = hl ? 0 : 8;
  roundRectPath(ctx, x - 7, y - 7, w + 14, h + 14, 16); ctx.fillStyle = '#4a280d'; ctx.fill();   // rangka kayu
  ctx.restore();
  roundRectPath(ctx, x - 7, y - 7, w + 14, h + 14, 16); ctx.lineWidth = 3; ctx.strokeStyle = hl ? '#fde047' : '#8a5a2b'; ctx.stroke();
  const pg = ctx.createLinearGradient(0, y, 0, y + h);
  pg.addColorStop(0, '#3b2410'); pg.addColorStop(1, '#241408');
  roundRectPath(ctx, x, y, w, h, 12); ctx.fillStyle = pg; ctx.fill();
  ctx.save(); roundRectPath(ctx, x, y, w, h, 12); ctx.clip();
  ctx.globalAlpha = 0.28; const tg2 = ctx.createLinearGradient(0, y, 0, y + h);
  tg2.addColorStop(0, shadeColor(b.color, 0.1)); tg2.addColorStop(1, shadeColor(b.color, -0.5));
  ctx.fillStyle = tg2; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1;
  for (let py = y + 44; py < y + h; py += 26) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x, py, w, 2); }   // alur papan belakang
  ctx.restore();
  if (hl) { roundRectPath(ctx, x, y, w, h, 12); ctx.fillStyle = 'rgba(253,224,71,0.16)'; ctx.fill(); }
  if (flash > 0) { roundRectPath(ctx, x, y, w, h, 12); ctx.fillStyle = `rgba(239,68,68,${Math.min(0.6, flash * 1.4)})`; ctx.fill(); }
  if (pulse > 0) { roundRectPath(ctx, x, y, w, h, 12); ctx.fillStyle = `rgba(187,247,208,${Math.min(0.4, pulse)})`; ctx.fill(); }
  // papan header + ikon
  const hg = ctx.createLinearGradient(0, y, 0, y + 40);
  hg.addColorStop(0, shadeColor(b.color, 0.15)); hg.addColorStop(1, shadeColor(b.color, -0.2));
  roundRectPath(ctx, x, y, w, 40, 12); ctx.fillStyle = hg; ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x, y + 38, w, 3);
  ctx.save(); ctx.translate(x + 28, y + 21);
  if (b.cat === 'sembako') {                                         // bulir padi
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, 12); ctx.quadraticCurveTo(2, 0, 8, -12); ctx.stroke();
    ctx.fillStyle = '#fde68a';
    for (let i = 0; i < 4; i++) { const px = 1 + i * 2, py = 6 - i * 5; ctx.beginPath(); ctx.ellipse(px - 4, py, 5, 2.4, -0.8, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(px + 4, py - 2, 5, 2.4, 0.8, 0, Math.PI * 2); ctx.fill(); }
  } else {                                                           // petir (energi)
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.moveTo(3, -13); ctx.lineTo(-8, 3); ctx.lineTo(-1, 3); ctx.lineTo(-4, 13); ctx.lineTo(9, -3); ctx.lineTo(2, -3); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  drawText(ctx, b.label, x + w / 2 + 14, y + 21, { align: 'center', size: 16, weight: 900, stroke: 'rgba(0,0,0,0.45)', strokeWidth: 3, maxWidth: w - 80 });
  // dua papan rak + slot hantu (petunjuk posisi barang)
  for (const by of [y + 102, y + 172]) {
    const pl = ctx.createLinearGradient(0, by, 0, by + 10);
    pl.addColorStop(0, '#c58a4a'); pl.addColorStop(1, '#7c4a1e');
    roundRectPath(ctx, x + 8, by, w - 16, 10, 3); ctx.fillStyle = pl; ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + 8, by + 10, w - 16, 5);
  }
  ctx.save(); ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  for (let s = b.count; s < 6; s++) {
    const cx = x + 60 + (s % 3) * 120, cy = y + 80 + Math.floor(s / 3) * 70 - 4;
    ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

class KopdesQuest extends QuestBase {
  constructor(rng) {
    super(rng);
    this.id = 'kopdes';
    this.title = 'BANTU TATA KOPERASI';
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
          this.emit('good'); bin.pulse = 0.4;
          this.particles.burst(it.homeX, it.homeY, 14, '#86efac', this.rng, { speed: 160 });
        } else if (bin) {
          this.mistakes++;
          it.shake = 0.45; bin.flash = 0.45;
          this.emit('bad');
        }
        this.drag = null; this.hoverBin = null;
      }
    }
    for (const b of this.bins) { b.flash = Math.max(0, (b.flash || 0) - dt); b.pulse = Math.max(0, (b.pulse || 0) - dt); }
    for (const it of this.items) {
      if (this.drag && this.drag.item === it) continue;
      const k = Math.min(1, dt * 12);
      it.x += (it.homeX - it.x) * k; it.y += (it.homeY - it.y) * k;
      it.shake = Math.max(0, it.shake - dt);
    }
    if (this.mistakes >= 3) this.finish(false, 'Terlalu banyak salah rak!');
    else if (this.placedCount === this.items.length) this.finish(true, 'Koperasi rapi, warga senang!');
  }

  render(ctx) {
    const { W, H } = CONFIG;
    const t = this.time;
    drawKopdesBackdrop(ctx, W, H, t);
    for (const b of this.bins) drawKopdesShelf(ctx, b, this.hoverBin === b, t);
    const bob = (i) => Math.sin(t * 3 + i * 1.3) * 2;               // barang di meja bergoyang pelan
    this.items.forEach((it, i) => {
      const dragging = this.drag && this.drag.item === it;
      const idle = !it.placed && !dragging && !this.finished;
      ctx.save();
      const sx = it.shake > 0 ? Math.sin(it.shake * 60) * 6 : 0;
      ctx.translate(it.x + sx, it.y + (idle ? bob(i) : 0));
      if (it.placed) {                                               // bayangan di papan rak
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0, 24, 24, 5, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        if (dragging) { ctx.scale(1.12, 1.12); ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 10; }
        else { ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4; }
        const cg = ctx.createLinearGradient(0, -40, 0, 40);
        cg.addColorStop(0, '#fffbeb'); cg.addColorStop(1, '#fde7b0');
        roundRectPath(ctx, -40, -40, 80, 80, 14); ctx.fillStyle = cg; ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 2.5; ctx.strokeStyle = dragging ? '#facc15' : '#c8a064'; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; roundRectPath(ctx, -34, -36, 68, 9, 5); ctx.fill();   // kilap kartu
      }
      ctx.shadowColor = 'transparent';
      drawGrocery(ctx, it.kind, 0, -4, it.placed ? 1 : 1.25);
      if (!it.placed) drawText(ctx, it.name, 0, 31, { align: 'center', size: 11, weight: 800, color: '#451a03', maxWidth: 74 });
      ctx.restore();
    });
    // vinyet: tepi layar digelapkan agar fokus ke tengah
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,8,0,0.45)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    this.particles.render(ctx);
    this.renderHud(ctx, `Tertata ${this.placedCount}/${this.items.length} · Boleh salah: ${Math.max(0, 2 - this.mistakes)}`);
  }

  renderDebug(ctx) {
    ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#38bdf8'; for (const b of this.bins) ctx.strokeRect(b.x, b.y, b.width, b.height);
    ctx.strokeStyle = '#22c55e'; for (const it of this.items) if (!it.placed) { const r = this.itemRect(it); ctx.strokeRect(r.x, r.y, r.width, r.height); }
    ctx.restore();
  }
}

/* ---------- 3. Makanan Bergizi: sortir makanan layak/tidak di ban berjalan (clip + drag) ---------- */
/* ---------- Dekor Dapur MBG (ubin, rak peralatan, sabuk konveyor baja, peti zona) ---------- */
function drawMbgBackdrop(ctx, W, H, t) {
  // dinding ubin berkilap
  const wg = ctx.createLinearGradient(0, 0, 0, 294);
  wg.addColorStop(0, '#f8fafc'); wg.addColorStop(1, '#dbe4ee');
  ctx.fillStyle = wg; ctx.fillRect(0, 0, W, 294);
  ctx.strokeStyle = '#c3cfdc'; ctx.lineWidth = 2;
  for (let x = 0; x < W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 294); ctx.stroke(); }
  for (let y = 0; y < 294; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.fillStyle = '#16a34a'; ctx.fillRect(0, 286, W, 8); ctx.fillStyle = '#15803d'; ctx.fillRect(0, 292, W, 2);
  // lantai ubin catur dengan bayangan di bawah sabuk
  for (let y = 294, r = 0; y < H; y += 48, r++) for (let x = 0, c = 0; x < W; x += 48, c++) {
    ctx.fillStyle = (r + c) % 2 ? '#d1d5db' : '#e5e7eb'; ctx.fillRect(x, y, 48, 48);
  }
  const fs = ctx.createLinearGradient(0, 294, 0, 345);
  fs.addColorStop(0, 'rgba(15,23,42,0.35)'); fs.addColorStop(1, 'rgba(15,23,42,0)');
  ctx.fillStyle = fs; ctx.fillRect(0, 294, W, 51);
  // rak peralatan di kiri dan kanan
  for (const bx of [60, W - 240]) {
    ctx.fillStyle = '#94a3b8'; ctx.fillRect(bx, 90, 180, 5);
    ctx.fillStyle = '#64748b'; ctx.fillRect(bx, 95, 180, 2);
    for (let k = 0; k < 4; k++) {
      const hx = bx + 24 + k * 44;
      ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hx, 95); ctx.lineTo(hx, 106); ctx.stroke();
      ctx.fillStyle = k % 2 ? '#cbd5e1' : '#f59e0b';
      if (k === 0) { ctx.beginPath(); ctx.ellipse(hx, 124, 9, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(hx - 2, 106, 4, 12); }       // sendok sayur
      else if (k === 1) { roundRectPath(ctx, hx - 8, 106, 16, 26, 3); ctx.fill(); }                                                      // spatula
      else if (k === 2) { ctx.beginPath(); ctx.arc(hx, 122, 14, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#64748b'; ctx.fillRect(hx - 3, 106, 6, 4); }  // wajan
      else { ctx.beginPath(); ctx.ellipse(hx, 120, 10, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#475569'; ctx.beginPath(); ctx.moveTo(hx - 5, 110); ctx.lineTo(hx + 5, 130); ctx.stroke(); }   // pengocok
    }
  }
  // papan nama dapur
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
  const bg = ctx.createLinearGradient(0, 80, 0, 128);
  bg.addColorStop(0, '#22c55e'); bg.addColorStop(1, '#15803d');
  roundRectPath(ctx, 300, 80, 360, 48, 12); ctx.fillStyle = bg; ctx.fill();
  ctx.restore();
  roundRectPath(ctx, 300, 80, 360, 48, 12); ctx.lineWidth = 3; ctx.strokeStyle = '#fef08a'; ctx.stroke();
  drawText(ctx, 'DAPUR SEHAT', W / 2, 104, { align: 'center', size: 20, weight: 900, stroke: '#14532d', strokeWidth: 4 });
}

function drawMbgBelt(ctx, W, b, offset, time) {
  // kaki penyangga
  for (let x = 90; x < W; x += 190) {
    ctx.fillStyle = '#475569'; ctx.fillRect(x, b.y + b.height + 10, 14, 34);
    ctx.fillStyle = '#334155'; ctx.fillRect(x - 6, b.y + b.height + 40, 26, 6);
  }
  // rangka baja + rel atas/bawah + paku keling
  const fr = ctx.createLinearGradient(0, b.y - 10, 0, b.y + b.height + 10);
  fr.addColorStop(0, '#94a3b8'); fr.addColorStop(0.08, '#64748b'); fr.addColorStop(0.92, '#475569'); fr.addColorStop(1, '#334155');
  ctx.fillStyle = fr; ctx.fillRect(b.x, b.y - 10, b.width, b.height + 20);
  ctx.fillStyle = '#cbd5e1';
  for (let x = 14; x < W; x += 40) { ctx.beginPath(); ctx.arc(x, b.y - 4, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(x, b.y + b.height + 4, 2.2, 0, Math.PI * 2); ctx.fill(); }
  ctx.save();
  ctx.beginPath(); ctx.rect(b.x, b.y, b.width, b.height); ctx.clip();
  ctx.fillStyle = '#1f2937'; ctx.fillRect(b.x, b.y, b.width, b.height);
  ctx.fillStyle = '#374151';
  for (let x = -40 + offset; x < W; x += 40) ctx.fillRect(x, b.y, 18, b.height);
  // panah arah gerak
  const co = (time * 135) % 120;
  ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let x = -120 + co; x < W + 40; x += 120) {
    ctx.beginPath(); ctx.moveTo(x, b.y + b.height / 2 - 22); ctx.lineTo(x + 18, b.y + b.height / 2); ctx.lineTo(x, b.y + b.height / 2 + 22); ctx.stroke();
  }
  const sh = ctx.createLinearGradient(0, b.y, 0, b.y + b.height);
  sh.addColorStop(0, 'rgba(0,0,0,0.35)'); sh.addColorStop(0.2, 'rgba(0,0,0,0)'); sh.addColorStop(0.85, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = sh; ctx.fillRect(b.x, b.y, b.width, b.height);
  ctx.restore();
}

function drawMbgZone(ctx, z, hl, t) {
  const { x, y, width: w, height: h } = z;
  const flash = Math.max(0, z.flash || 0);
  ctx.save();
  ctx.shadowColor = hl ? 'rgba(253,224,71,0.95)' : 'rgba(15,23,42,0.5)';
  ctx.shadowBlur = hl ? 26 + Math.sin(t * 10) * 6 : 14; ctx.shadowOffsetY = hl ? 0 : 7;
  roundRectPath(ctx, x, y, w, h, 16); ctx.fillStyle = shadeColor(z.color, -0.45); ctx.fill();
  ctx.restore();
  const ig = ctx.createLinearGradient(0, y, 0, y + h);
  ig.addColorStop(0, shadeColor(z.color, 0.05)); ig.addColorStop(1, shadeColor(z.color, -0.35));
  roundRectPath(ctx, x + 6, y + 6, w - 12, h - 12, 12); ctx.fillStyle = ig; ctx.fill();
  ctx.save(); roundRectPath(ctx, x + 6, y + 6, w - 12, h - 12, 12); ctx.clip();   // celah papan peti
  for (let py = y + 60; py < y + h; py += 24) { ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(x, py, w, 2); }
  ctx.restore();
  roundRectPath(ctx, x, y, w, h, 16); ctx.lineWidth = hl ? 4 : 3; ctx.strokeStyle = hl ? '#fde047' : shadeColor(z.color, 0.35); ctx.stroke();
  // tutup peti dengan label
  const lg = ctx.createLinearGradient(0, y, 0, y + 44);
  lg.addColorStop(0, shadeColor(z.color, 0.3)); lg.addColorStop(1, shadeColor(z.color, -0.1));
  roundRectPath(ctx, x, y, w, 44, 16); ctx.fillStyle = lg; ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x + 4, y + 42, w - 8, 3);
  drawText(ctx, z.label, x + w / 2, y + 23, { align: 'center', size: 20, weight: 900, stroke: 'rgba(0,0,0,0.35)', strokeWidth: 3 });
  // lencana ikon besar
  ctx.save(); ctx.translate(x + w / 2, y + 100);
  ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  if (z.fresh) { ctx.moveTo(-20, 2); ctx.lineTo(-6, 16); ctx.lineTo(22, -16); }
  else { ctx.moveTo(-16, -16); ctx.lineTo(16, 16); ctx.moveTo(16, -16); ctx.lineTo(-16, 16); }
  ctx.stroke();
  ctx.restore();
  // keycap petunjuk keyboard
  roundRectPath(ctx, x + w / 2 - 62, y + h - 34, 124, 24, 8); ctx.fillStyle = 'rgba(15,23,42,0.55)'; ctx.fill();
  drawText(ctx, z.fresh ? '←  panah kiri' : 'panah kanan  →', x + w / 2, y + h - 22, { align: 'center', size: 12, weight: 800, color: '#f1f5f9' });
  if (flash > 0) {
    roundRectPath(ctx, x, y, w, h, 16);
    ctx.fillStyle = z.flashOk ? `rgba(187,247,208,${Math.min(0.5, flash)})` : `rgba(239,68,68,${Math.min(0.6, flash * 1.4)})`; ctx.fill();
  }
}

function drawMbgPips(ctx, W, log, total, t) {
  const cy = 311, gap = 26, x0 = W / 2 - (total - 1) * gap / 2;
  for (let i = 0; i < total; i++) {
    const done = i < log.length, ok = done && log[i];
    ctx.beginPath(); ctx.arc(x0 + i * gap, cy, 8, 0, Math.PI * 2);
    ctx.fillStyle = !done ? 'rgba(15,23,42,0.25)' : (ok ? '#22c55e' : '#ef4444'); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = i === log.length ? '#fde047' : 'rgba(255,255,255,0.7)'; ctx.stroke();
  }
}

class MbgSortQuest extends QuestBase {
  constructor(rng) {
    super(rng);
    this.id = 'mbg';
    this.title = 'SORTIR MAKANAN BERGIZI';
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
    this.log = [];                  // riwayat hasil tiap nampan (benar/salah) untuk indikator
  }
  trayRect(t) { return { x: t.x - 34, y: t.y - 26, width: 68, height: 52 }; }

  resolve(tray, zone) {
    this.trays = this.trays.filter(t => t !== tray);
    this.processed++;
    const ok = zone.fresh === tray.fresh;
    this.log.push(ok);
    zone.flash = 0.45; zone.flashOk = ok;
    this.particles.float(zone.x + zone.width / 2, zone.y + 60, ok ? '+1 BENAR!' : 'SALAH!', ok ? '#86efac' : '#fca5a5');
    if (ok) {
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
    for (const z of this.zones) z.flash = Math.max(0, (z.flash || 0) - dt);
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
        this.processed++; this.mistakes++; this.log.push(false); this.emit('bad');
      }
    }
    if (this.mistakes >= 2) this.finish(false, 'Makanan tidak layak lolos ke siswa!');
    else if (this.processed >= this.total) this.finish(true, 'Semua siswa makan sehat!');
  }

  render(ctx) {
    const { W, H } = CONFIG;
    const t = this.time, b = this.belt;
    drawMbgBackdrop(ctx, W, H, t);
    drawMbgBelt(ctx, W, b, this.beltOffset, t);
    ctx.save();
    ctx.beginPath(); ctx.rect(b.x, b.y, b.width, b.height); ctx.clip();       // nampan dipotong oleh area ban
    for (const tr of this.trays) if (tr.onBelt) drawMbgTray(ctx, tr.x, tr.y, 1.15, tr.fresh, t);
    ctx.restore();
    drawMbgPips(ctx, W, this.log, this.total, t);
    for (const z of this.zones) drawMbgZone(ctx, z, this.hoverZone === z, t);
    if (this.drag) {
      const tr = this.drag.tray;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 10;
      drawMbgTray(ctx, tr.x, tr.y, 1.3, tr.fresh, t);
      ctx.restore();
    }
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.5, W / 2, H / 2, W * 0.66);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(15,23,42,0.28)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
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

/* ---------- Dekor Rumah Makan Nusantara (pola parang, lampion, lampu sorot, meja bertaplak batik) ---------- */
function drawKulinerBackdrop(ctx, W, H, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#5a0f33'); g.addColorStop(0.6, '#2d0a4e'); g.addColorStop(1, '#1a0630');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // pola parang (gelombang diagonal) samar
  ctx.save(); ctx.strokeStyle = 'rgba(251,207,232,0.07)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  for (let k = -4; k < 16; k++) {
    ctx.beginPath();
    for (let y = 0; y <= 300; y += 10) {
      const x = k * 70 + y * 0.8 + Math.sin(y * 0.05 + k) * 10;
      if (y === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  // kerucut cahaya sorot dari atas ke hidangan
  const cone = ctx.createLinearGradient(0, 70, 0, 330);
  cone.addColorStop(0, 'rgba(255,230,170,0.16)'); cone.addColorStop(1, 'rgba(255,230,170,0.02)');
  ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(W / 2 - 50, 70); ctx.lineTo(W / 2 + 50, 70); ctx.lineTo(W / 2 + 260, 330); ctx.lineTo(W / 2 - 260, 330); ctx.closePath(); ctx.fill();
  // lampion kiri-kanan (ayun pelan)
  for (const [lx, ph] of [[96, 0], [W - 96, 1.7], [190, 0.8], [W - 190, 2.4]]) {
    const sw = Math.sin(t * 1.6 + ph) * 4;
    ctx.strokeStyle = '#3b0a1e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx, 70); ctx.lineTo(lx + sw, 120); ctx.stroke();
    const gl = ctx.createRadialGradient(lx + sw, 150, 4, lx + sw, 150, 70);
    gl.addColorStop(0, 'rgba(251,191,36,0.4)'); gl.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = gl; ctx.fillRect(lx + sw - 70, 80, 140, 140);
    ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.ellipse(lx + sw, 150, 17, 24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.ellipse(lx + sw - 5, 144, 6, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fbbf24'; ctx.fillRect(lx + sw - 8, 124, 16, 4); ctx.fillRect(lx + sw - 8, 172, 16, 4);
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx + sw, 176); ctx.lineTo(lx + sw, 192); ctx.stroke();
  }
  // meja kayu dengan taplak batik
  const tg = ctx.createLinearGradient(0, 300, 0, 410);
  tg.addColorStop(0, '#b45309'); tg.addColorStop(0.15, '#92400e'); tg.addColorStop(1, '#5a2a0a');
  ctx.fillStyle = tg; ctx.fillRect(0, 300, W, 110);
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; for (let x = 0; x < W; x += 80) ctx.fillRect(x, 300, 3, 110);
  ctx.fillStyle = 'rgba(255,230,180,0.35)'; ctx.fillRect(0, 300, W, 3);
  ctx.fillStyle = '#6b2f0a'; roundRectPath(ctx, 150, 300, W - 300, 34, 4); ctx.fill();
  ctx.save(); roundRectPath(ctx, 150, 300, W - 300, 34, 4); ctx.clip();
  ctx.fillStyle = '#fcd34d';
  for (let x = 166; x < W - 150; x += 32) { ctx.beginPath(); ctx.moveTo(x, 317); ctx.lineTo(x + 8, 308); ctx.lineTo(x + 16, 317); ctx.lineTo(x + 8, 326); ctx.closePath(); ctx.globalAlpha = 0.75; ctx.fill(); }
  ctx.restore(); ctx.globalAlpha = 1;
  const ap = ctx.createLinearGradient(0, 410, 0, 430);
  ap.addColorStop(0, 'rgba(0,0,0,0.5)'); ap.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ap; ctx.fillRect(0, 410, W, 20);
  // sorot tepat di piring
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const sp = ctx.createRadialGradient(W / 2, 300, 10, W / 2, 300, 230);
  sp.addColorStop(0, 'rgba(255,214,150,0.28)'); sp.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = sp; ctx.fillRect(W / 2 - 230, 150, 460, 300);
  ctx.restore();
}

function drawKulinerBanner(ctx, W, round, name, hint) {
  // pita judul dengan ekor terlipat
  const x = W / 2 - 250, y = 82, w = 500, h = 50;
  ctx.fillStyle = '#7f1d1d';
  ctx.beginPath(); ctx.moveTo(x - 26, y + 8); ctx.lineTo(x + 20, y + 8); ctx.lineTo(x + 20, y + h + 8); ctx.lineTo(x - 26, y + h + 8); ctx.lineTo(x - 12, y + h / 2 + 8); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + w + 26, y + 8); ctx.lineTo(x + w - 20, y + 8); ctx.lineTo(x + w - 20, y + h + 8); ctx.lineTo(x + w + 26, y + h + 8); ctx.lineTo(x + w + 12, y + h / 2 + 8); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5;
  const bg = ctx.createLinearGradient(0, y, 0, y + h);
  bg.addColorStop(0, '#dc2626'); bg.addColorStop(1, '#991b1b');
  roundRectPath(ctx, x, y, w, h, 8); ctx.fillStyle = bg; ctx.fill();
  ctx.restore();
  roundRectPath(ctx, x, y, w, h, 8); ctx.lineWidth = 3; ctx.strokeStyle = '#fde68a'; ctx.stroke();
  drawText(ctx, `Ronde ${round}/3 — "${name}"`, W / 2, y + h / 2, { align: 'center', size: 23, weight: 900, color: '#fff7d6', stroke: '#4c0519', strokeWidth: 4, maxWidth: w - 30 });
  // gelembung petunjuk
  roundRectPath(ctx, W / 2 - 235, y + h + 14, 470, 28, 14); ctx.fillStyle = 'rgba(15,23,42,0.72)'; ctx.fill();
  drawText(ctx, hint, W / 2, y + h + 28, { align: 'center', size: 14, weight: 600, color: '#fde68a', maxWidth: 450 });
}

function drawKulinerDots(ctx, W, results, round, t) {
  const gap = 28, x0 = W / 2 - gap, cy = 190;
  for (let i = 0; i < 3; i++) {
    const done = i < results.length;
    ctx.beginPath(); ctx.arc(x0 + i * gap, cy, done || i === round ? 8 : 6, 0, Math.PI * 2);
    ctx.fillStyle = done ? (results[i] ? '#22c55e' : '#ef4444') : (i === round ? `rgba(253,224,71,${0.6 + Math.sin(t * 6) * 0.3})` : 'rgba(255,255,255,0.25)'); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke();
  }
}

function drawKulinerCard(ctx, c, i, state, t) {
  const pal = { idle: ['#a78bfa', '#6d28d9'], hover: ['#c4b5fd', '#7c3aed'], correct: ['#4ade80', '#15803d'], wrong: ['#f87171', '#b91c1c'], dim: ['#64748b', '#334155'] }[state];
  const sx = c.shake > 0 ? Math.sin(c.shake * 60) * 6 : 0, lift = state === 'hover' ? -5 : 0;
  ctx.save(); ctx.translate(sx, lift);
  ctx.shadowColor = state === 'hover' || state === 'correct' ? 'rgba(253,224,71,0.75)' : 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = state === 'hover' || state === 'correct' ? 22 : 12; ctx.shadowOffsetY = 6;
  const g = ctx.createLinearGradient(0, c.y, 0, c.y + c.height);
  g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]);
  roundRectPath(ctx, c.x, c.y, c.width, c.height, 14); ctx.fillStyle = g; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 3; ctx.strokeStyle = state === 'dim' ? '#94a3b8' : '#fde68a'; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; roundRectPath(ctx, c.x + 6, c.y + 5, c.width - 12, 14, 7); ctx.fill();
  // lencana nomor (tombol keyboard)
  const cy = c.y + c.height / 2;
  ctx.beginPath(); ctx.arc(c.x + 26, cy, 15, 0, Math.PI * 2); ctx.fillStyle = 'rgba(15,23,42,0.6)'; ctx.fill();
  drawText(ctx, String(i + 1), c.x + 26, cy + 1, { align: 'center', size: 17, weight: 900, color: '#fde68a' });
  // nama daerah (dua baris bila panjang)
  const words = c.region.split(' ');
  if (c.region.length > 11 && words.length > 1) {
    const mid = Math.ceil(words.length / 2);
    drawText(ctx, words.slice(0, mid).join(' '), c.x + 108, cy - 11, { align: 'center', size: 16, weight: 800, maxWidth: 120, stroke: 'rgba(0,0,0,0.3)', strokeWidth: 3 });
    drawText(ctx, words.slice(mid).join(' '), c.x + 108, cy + 11, { align: 'center', size: 16, weight: 800, maxWidth: 120, stroke: 'rgba(0,0,0,0.3)', strokeWidth: 3 });
  } else {
    drawText(ctx, c.region, c.x + 108, cy, { align: 'center', size: 19, weight: 800, maxWidth: 120, stroke: 'rgba(0,0,0,0.3)', strokeWidth: 3 });
  }
  // ikon hasil
  if (state === 'correct' || state === 'wrong') {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    const ix = c.x + c.width - 22;
    if (state === 'correct') { ctx.moveTo(ix - 8, cy); ctx.lineTo(ix - 2, cy + 7); ctx.lineTo(ix + 9, cy - 8); }
    else { ctx.moveTo(ix - 7, cy - 7); ctx.lineTo(ix + 7, cy + 7); ctx.moveTo(ix + 7, cy - 7); ctx.lineTo(ix - 7, cy + 7); }
    ctx.stroke();
  }
  ctx.restore();
}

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
    this.results = [];           // hasil tiap ronde untuk indikator titik
    this.cards = [];
    this.setupRound();
  }
  get dish() { return this.rounds[this.round]; }

  setupRound() {
    const d = this.dish;
    const others = shuffle(DISHES.filter(x => x.region !== d.region), this.rng).slice(0, 3).map(x => x.region);
    const options = shuffle([d.region, ...others], this.rng);
    this.cards = options.map((region, i) => ({ x: 36 + i * 228, y: 430, width: 204, height: 76, region, hover: false, shake: 0 }));
    this.chosen = -1;
  }

  answer(i) {
    if (this.feedback > 0 || i < 0 || i >= this.cards.length) return;
    this.chosen = i;
    if (this.cards[i].region === this.dish.region) {
      this.correct++; this.results.push(true); this.emit('good');
      this.particles.burst(CONFIG.W / 2, 250, 22, '#fde047', this.rng, { speed: 220, life: 0.9, gravity: 300 });
      this.particles.float(CONFIG.W / 2, 220, 'BENAR!', '#86efac', { size: 24 });
    } else {
      this.mistakes++; this.results.push(false); this.emit('bad');
      this.cards[i].shake = 0.45;
      this.particles.float(CONFIG.W / 2, 220, 'KURANG TEPAT', '#fca5a5', { size: 20 });
    }
    this.feedback = 0.8;
  }

  step(dt, input) {
    const p = input.pointer;
    for (const c of this.cards) { c.hover = pointInRect(p.x, p.y, c); c.shake = Math.max(0, (c.shake || 0) - dt); }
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
    const { W, H } = CONFIG;
    const t = this.time, d = this.dish;
    drawKulinerBackdrop(ctx, W, H, t);
    drawDish(ctx, d.id, W / 2, 300, 1.55, t);
    drawKulinerBanner(ctx, W, this.round + 1, d.name, d.hint);
    drawKulinerDots(ctx, W, this.results, this.round, t);
    this.cards.forEach((c, i) => {
      let state = c.hover ? 'hover' : 'idle';
      if (this.feedback > 0) {
        if (c.region === d.region) state = 'correct';
        else if (i === this.chosen) state = 'wrong';
        else state = 'dim';
      }
      drawKulinerCard(ctx, c, i, state, t);
    });
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.5, W / 2, H / 2, W * 0.66);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,0,20,0.4)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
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