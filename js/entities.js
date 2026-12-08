/* entities.js — rintangan kontekstual 6 wilayah (Revisi 4), koin Rp (+100), power-up MBG, partikel, & spawner. */
'use strict';

const OBSTACLE_TYPES = {
  // === Set Rintangan Revisi 4: Perkotaan (Kota Jakarta & Pertokoan Pinggiran) ===
  rambu_proyek:   { kind: 'low',  width: 68,  height: 62,  draw: drawRambuProyek,   shrink: [10, 8] },
  gundukan_pasir: { kind: 'low',  width: 98,  height: 42,  draw: drawGundukanPasir, shrink: [14, 8] },
  suv_biru:       { kind: 'low',  width: 138, height: 54,  draw: drawSuvBiru,       shrink: [12, 7] },
  truk_kuning:    { kind: 'low',  width: 148, height: 66,  draw: drawTrukKuning,    shrink: [14, 10] },
  trafo_listrik:  { kind: 'high', width: 72,  height: 108, draw: drawTrafoListrik,  shrink: [10, 2] },
  billboard:      { kind: 'high', width: 136, height: 96,  draw: drawBillboard,     shrink: [12, 2] },

  // === Set Rintangan Revisi 4: Hutan / Padang Rumput / Kebun Sawit ===
  batang_tumbang: { kind: 'low',  width: 112, height: 38,  draw: drawBatangTumbang, shrink: [10, 6] },
  tunggul_pohon:  { kind: 'low',  width: 76,  height: 42,  draw: drawTunggulPohon,  shrink: [10, 6] },
  pohon_ular:     { kind: 'high', width: 104, height: 124, draw: drawPohonUlar,     shrink: [14, 2] },
  pohon_kukang:   { kind: 'high', width: 104, height: 124, draw: drawPohonKukang,   shrink: [14, 2] },

  // === Kompatibilitas mundur unit test awal (US3 & US5) ===
  polisi:         { kind: 'low',  width: 64,  height: 24,  draw: drawPolisiTidur,   shrink: [10, 6] },
  galian:         { kind: 'low',  width: 52,  height: 44,  draw: drawGalian,        shrink: [6, 6] },
  angkot:         { kind: 'low',  width: 96,  height: 50,  draw: drawAngkot,        shrink: [6, 6] },
  kabel:          { kind: 'high', width: 46,  height: 106, draw: drawKabel,         shrink: [8, 0] },
  spanduk:        { kind: 'high', width: 110, height: 60,  draw: drawSpanduk,       shrink: [4, 0] }
};

const REGION_OBSTACLE_POOLS = Object.freeze({
  jakarta: Object.freeze({
    lowEarly: Object.freeze(['rambu_proyek', 'gundukan_pasir']),
    low:      Object.freeze(['rambu_proyek', 'gundukan_pasir', 'suv_biru', 'truk_kuning']),
    high:     Object.freeze(['trafo_listrik', 'billboard'])
  }),
  pinggiran: Object.freeze({
    lowEarly: Object.freeze(['rambu_proyek', 'gundukan_pasir']),
    low:      Object.freeze(['rambu_proyek', 'gundukan_pasir', 'suv_biru', 'truk_kuning']),
    high:     Object.freeze(['trafo_listrik', 'billboard'])
  }),
  padang_rumput: Object.freeze({
    lowEarly: Object.freeze(['batang_tumbang', 'tunggul_pohon']),
    low:      Object.freeze(['batang_tumbang', 'tunggul_pohon']),
    high:     Object.freeze(['pohon_ular', 'pohon_kukang'])
  }),
  hutan_rindang: Object.freeze({
    lowEarly: Object.freeze(['batang_tumbang', 'tunggul_pohon']),
    low:      Object.freeze(['batang_tumbang', 'tunggul_pohon']),
    high:     Object.freeze(['pohon_ular', 'pohon_kukang'])
  }),
  hutan_sungai: Object.freeze({
    lowEarly: Object.freeze(['batang_tumbang', 'tunggul_pohon']),
    low:      Object.freeze(['batang_tumbang', 'tunggul_pohon']),
    high:     Object.freeze(['pohon_ular', 'pohon_kukang'])
  }),
  kebun_sawit: Object.freeze({
    lowEarly: Object.freeze(['batang_tumbang', 'tunggul_pohon']),
    low:      Object.freeze(['batang_tumbang', 'tunggul_pohon', 'gundukan_pasir', 'truk_kuning']),
    high:     Object.freeze(['pohon_ular', 'pohon_kukang'])
  })
});

function getObstaclePoolForRegion(regionId) {
  return REGION_OBSTACLE_POOLS[regionId] || REGION_OBSTACLE_POOLS.jakarta;
}

const HIGH_CLEARANCE = 44;

class Obstacle {
  constructor(type, x) {
    const spec = OBSTACLE_TYPES[type] || OBSTACLE_TYPES.rambu_proyek;
    this.type = OBSTACLE_TYPES[type] ? type : 'rambu_proyek';
    this.kind = spec.kind;
    this.width = spec.width;
    this.height = spec.height;
    this.x = x;
    this.y = spec.kind === 'low'
      ? CONFIG.GROUND_Y - spec.height
      : CONFIG.GROUND_Y - HIGH_CLEARANCE - spec.height;
    this.dead = false;
    this.passed = false;
  }
  get bounds() {
    // Margin vertikal & horisontal mencakup kanopi pohon tinggi & tiang penyangga sampai tanah
    return { x: this.x - 110, y: this.y - 125, width: this.width + 220, height: this.height + 185 };
  }
  getHitbox() {
    const [mx, my] = OBSTACLE_TYPES[this.type].shrink;
    return shrinkRect({ x: this.x, y: this.y, width: this.width, height: this.height }, mx, my);
  }
  render(ctx, t) { OBSTACLE_TYPES[this.type].draw(ctx, this, t); }
}

class Coin {
  constructor(x, y) { this.x = x; this.y = y; this.radius = 11.5; this.phase = x * 0.05; this.dead = false; }
  get bounds() { return { x: this.x - 15, y: this.y - 15, width: 30, height: 30 }; }
  render(ctx, t) { drawRev4GameplayCoin(ctx, this.x, this.y, this.radius, this.phase + t * 5); }
}

class PowerUp {
  constructor(x, y, type = 'mbg') { this.x = x; this.y = y; this.radius = 22; this.type = type; this.dead = false; }
  get bounds() { return { x: this.x - 38, y: this.y - 44, width: 76, height: 88 }; }
  render(ctx, t) {
    const bob = Math.sin(t * 4 + this.x * 0.02) * 5;
    drawRev4MbgTray(ctx, this.x, this.y + bob, 0.94, true);
  }
}

/* Partikel & teks melayang — diperbarui di update(), digambar murni di render(). */
class ParticleSystem {
  constructor() { this.items = []; this.texts = []; }
  clear() { this.items.length = 0; this.texts.length = 0; }
  burst(x, y, n, color, rng = Math.random, opt = {}) {
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, sp = (opt.speed ?? 180) * (0.4 + rng() * 0.8);
      this.items.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opt.lift ?? 60),
        life: (opt.life ?? 0.6) * (0.6 + rng() * 0.6), max: opt.life ?? 0.6,
        size: (opt.size ?? 4) * (0.6 + rng() * 0.8), color, gravity: opt.gravity ?? 500, vxWorld: opt.vxWorld ?? 0
      });
    }
  }
  float(x, y, text, color = '#FECF4A', opt = {}) {
    this.texts.push({
      x, y, text, color,
      life: opt.life ?? 0.85,
      maxLife: opt.life ?? 0.85,
      size: opt.size ?? 17,
      stroke: opt.stroke ?? '#0f172a',
      strokeWidth: opt.strokeWidth ?? 4,
      vy: opt.vy ?? -52,
      vx: opt.vx ?? 0
    });
  }
  update(dt, worldSpeed = 0) {
    for (const p of this.items) {
      p.vy += p.gravity * dt;
      p.x += (p.vx - worldSpeed * p.vxWorld) * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    for (const t of this.texts) {
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.life -= dt;
    }
    this.items = this.items.filter(p => p.life > 0);
    this.texts = this.texts.filter(t => t.life > 0);
  }
  render(ctx) {
    ctx.save();
    for (const p of this.items) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.restore();
    for (const t of this.texts) {
      drawText(ctx, t.text, t.x, t.y, {
        align: 'center',
        size: t.size,
        weight: 800,
        color: t.color,
        stroke: t.stroke,
        strokeWidth: t.strokeWidth,
        font: REV1_THEME.FONT,
        alpha: Math.min(1, t.life * 2.2)
      });
    }
  }
}

/* Spawner: memilih rintangan sesuai wilayah background aktif & menjaga pola selalu dapat dilewati. */
class Spawner {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.enabled = true;
    this.timer = 1.35;
    this.lastKind = null;
  }
  reset() { this.timer = 1.35; this.lastKind = null; }

  update(dt, scene) {
    if (!this.enabled) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    const spawned = this.spawnPattern(scene);
    const difficulty = Math.min(1, scene.distance / 1800);
    const wideBonus = (spawned && spawned.width >= 130) ? 0.22 : 0;
    this.timer = Math.max(0.88, 1.08 + this.rng() * 0.85 - difficulty * 0.32) + wideBonus;
  }

  spawnPattern(scene) {
    const r = this.rng;
    const x0 = CONFIG.W + 48;
    const regionId = (scene.bg && scene.bg.currentRegionId) ? scene.bg.currentRegionId : 'jakarta';
    const poolSpec = getObstaclePoolForRegion(regionId);

    const highChance = scene.distance < 55 ? 0 : 0.36;
    let kind = r() < highChance ? 'high' : 'low';
    if (kind === 'high' && this.lastKind === 'high' && r() < 0.55) kind = 'low';
    this.lastKind = kind;

    let obstacle;
    if (kind === 'low') {
      const lowList = scene.distance < 110 ? poolSpec.lowEarly : poolSpec.low;
      const type = lowList[Math.floor(r() * lowList.length)];
      obstacle = new Obstacle(type, x0);
      scene.obstacles.push(obstacle);

      // Busur koin Rp melengkung mengikuti lintasan lompatan di atas rintangan (seperti di atas SUV Biru PDF)
      if (r() < 0.65) {
        const cx = obstacle.x + obstacle.width / 2;
        const halfSpan = Math.max(115, obstacle.width * 0.78);
        const peakY = Math.max(92, obstacle.height + 44);
        for (let k = -3; k <= 3; k++) {
          const frac = k / 3;
          const dx = frac * halfSpan;
          const above = 24 + (1 - frac * frac) * (peakY - 24);
          scene.coins.push(new Coin(cx + dx, CONFIG.GROUND_Y - above));
        }
      }
    } else {
      const highList = poolSpec.high;
      const type = highList[Math.floor(r() * highList.length)];
      obstacle = new Obstacle(type, x0);
      scene.obstacles.push(obstacle);

      // 5 koin Rp berjejer rapi di kolong rintangan atas (hadiah bagi pemain yang menunduk)
      const cx = obstacle.x + obstacle.width / 2;
      for (let k = -2; k <= 2; k++) {
        scene.coins.push(new Coin(cx + k * 28, CONFIG.GROUND_Y - 17));
      }
    }

    // Deretan 5 koin Rp datar di sela rintangan
    if (r() < 0.48) {
      const startX = x0 + obstacle.width + 185;
      const y = CONFIG.GROUND_Y - (r() < 0.65 ? 17 : 92);
      for (let k = 0; k < 5; k++) scene.coins.push(new Coin(startX + k * 28, y));
    }

    // Power-up Nampan Makan Bergizi Gratis (MBG)
    const needHeal = scene.player && scene.player.lives < scene.player.maxLives;
    if (r() < (needHeal ? 0.14 : 0.06)) {
      scene.powerups.push(new PowerUp(x0 + obstacle.width + 150, CONFIG.GROUND_Y - 116));
    }

    return obstacle;
  }
}
