/* background.js — Sistem Parallax Multi-Wilayah (6 Latar Prosedural Revisi 4) + Siklus Siang/Malam & Animasi.
   100% digambar dengan primitif vektor Canvas 2D tanpa memuat gambar referensi agar sangat ringan (60 FPS).
   update() memajukan state; render() 100% murni (read-only) & menjaga keseimbangan save()/restore(). */
'use strict';

/* Hash deterministik [0, 1) agar dekorasi tiap tile konsisten tanpa alokasi memori besar. */
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

const BG_REGIONS = Object.freeze([
  Object.freeze({ id: 'jakarta',       name: 'Kota Metropolitan' }),
  Object.freeze({ id: 'pinggiran',     name: 'Pertokoan Pinggiran' }),
  Object.freeze({ id: 'padang_rumput', name: 'Padang Rumput Tebing' }),
  Object.freeze({ id: 'hutan_rindang', name: 'Hutan Rindang' }),
  Object.freeze({ id: 'hutan_sungai',  name: 'Hutan Tropis' }),
  Object.freeze({ id: 'kebun_sawit',   name: 'Perkebunan Sawit' })
]);

const SKY_KEYS = [
  // [fase 0..1, warna atas, warna bawah]
  [0.00, '#5B9BD5', '#DCEEFB'],   // pagi cerah
  [0.36, '#3B82F6', '#E0F2FE'],   // siang biru bersih
  [0.50, '#EA580C', '#FDE68A'],   // sore / senja hangat
  [0.60, '#312E81', '#C2410C'],   // senja ke malam
  [0.70, '#0F172A', '#1E293B'],   // malam berbintang
  [0.88, '#0B1026', '#282554'],   // larut malam
  [0.96, '#EC4899', '#FDE68A'],   // fajar menyingsing
  [1.00, '#5B9BD5', '#DCEEFB']
];

class ParallaxBackground {
  constructor() {
    this.layers = [
      { factor: 0.06, offset: 0 }, // awan / kanopi jauh
      { factor: 0.18, offset: 0 }, // gedung jauh / bukit / siluet hutan
      { factor: 0.44, offset: 0 }, // objek tengah (KRL, Indomaret, pohon besar, sawit)
      { factor: 1.00, offset: 0 }  // jalan raya / tanah / jembatan sungai
    ];
    this.distance = 0;
    this.time = 0;
    this.regionOffsetMeters = 0;
    this.dayOffsetMeters = 0;
    this.activeRegionIdx = 0;
    this.prevRegionIdx = 0;
    this.transitionAlpha = 1;
  }

  reset() {
    for (const l of this.layers) l.offset = 0;
    this.distance = 0;
    this.time = 0;
    this.regionOffsetMeters = 0;
    this.dayOffsetMeters = 0;
    this.activeRegionIdx = 0;
    this.prevRegionIdx = 0;
    this.transitionAlpha = 1;
  }

  computeRegionIndex(dist = this.distance) {
    const step = CONFIG.REGION_STEP_METERS || 1000;
    const total = Math.max(0, dist + this.regionOffsetMeters);
    return Math.floor(total / step) % BG_REGIONS.length;
  }

  get currentRegion() {
    return BG_REGIONS[this.computeRegionIndex()] || BG_REGIONS[0];
  }

  get currentRegionId() {
    return this.currentRegion.id;
  }

  cycleRegionDebug() {
    const step = CONFIG.REGION_STEP_METERS || 1000;
    this.prevRegionIdx = this.activeRegionIdx;
    this.regionOffsetMeters += step;
    this.activeRegionIdx = this.computeRegionIndex();
    this.transitionAlpha = 0;
    return this.currentRegion;
  }

  cycleDayNightDebug() {
    const cycle = CONFIG.DAY_CYCLE_METERS || 1350;
    this.dayOffsetMeters = (this.dayOffsetMeters + cycle * 0.25) % cycle;
    return this.dayPhase;
  }

  update(dt, worldSpeed, distanceMeters) {
    this.time += dt;
    for (const l of this.layers) l.offset += worldSpeed * l.factor * dt;
    this.distance = distanceMeters;

    const nextIdx = this.computeRegionIndex(distanceMeters);
    if (nextIdx !== this.activeRegionIdx) {
      this.prevRegionIdx = this.activeRegionIdx;
      this.activeRegionIdx = nextIdx;
      this.transitionAlpha = 0;
    }
    if (this.transitionAlpha < 1) {
      this.transitionAlpha = Math.min(1, this.transitionAlpha + dt * 0.9);
    }
  }

  get dayPhase() {
    const cycle = CONFIG.DAY_CYCLE_METERS || 1350;
    const d = Math.max(0, this.distance + this.dayOffsetMeters);
    return (d % cycle) / cycle;
  }

  get nightFactor() {
    const p = this.dayPhase;
    if (p < 0.52 || p > 0.97) return 0;
    if (p < 0.68) return (p - 0.52) / 0.16;
    if (p < 0.89) return 1;
    return 1 - (p - 0.89) / 0.08;
  }

  get timeLabel() {
    const p = this.dayPhase;
    if (p < 0.18 || p >= 0.95) return 'Pagi';
    if (p < 0.46) return 'Siang';
    if (p < 0.66) return 'Senja';
    return 'Malam';
  }

  skyColors() {
    const p = this.dayPhase;
    for (let i = 0; i < SKY_KEYS.length - 1; i++) {
      const a = SKY_KEYS[i], b = SKY_KEYS[i + 1];
      if (p >= a[0] && p <= b[0]) {
        const k = (p - a[0]) / (b[0] - a[0]);
        return [lerpColor(a[1], b[1], k), lerpColor(a[2], b[2], k)];
      }
    }
    return [SKY_KEYS[0][1], SKY_KEYS[0][2]];
  }

  render(ctx) {
    const curIdx = this.computeRegionIndex();
    if (this.transitionAlpha < 0.999 && this.prevRegionIdx !== curIdx) {
      this.renderRegionScene(ctx, BG_REGIONS[this.prevRegionIdx].id, 1);
      ctx.save();
      ctx.globalAlpha = this.transitionAlpha;
      this.renderRegionScene(ctx, BG_REGIONS[curIdx].id, this.transitionAlpha);
      ctx.restore();
    } else {
      this.renderRegionScene(ctx, BG_REGIONS[curIdx].id, 1);
    }
  }

  /* Gambar tile berulang hanya untuk indeks yang terlihat di viewport (culling). */
  renderTiles(ctx, offset, tileW, drawFn, marginL = 260, marginR = 140) {
    const first = Math.floor(offset / tileW) - 1;
    const count = Math.ceil((CONFIG.W + marginL + marginR) / tileW) + 2;
    for (let i = first; i < first + count; i++) {
      const x = i * tileW - offset;
      if (x > CONFIG.W + marginR || x + tileW < -marginL) continue;
      drawFn(x, i);
    }
  }

  /* Langit dasar + matahari/bulan + bintang (dipakai wilayah terbuka/kota). */
  renderCommonSky(ctx, night, skyTintTop = null, skyTintBot = null) {
    const { W, H, GROUND_Y } = CONFIG;
    const t = this.time;
    const [baseTop, baseBot] = this.skyColors();
    const top = skyTintTop ? lerpColor(baseTop, skyTintTop, 0.38) : baseTop;
    const bot = skyTintBot ? lerpColor(baseBot, skyTintBot, 0.38) : baseBot;

    ctx.save();
    const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    g.addColorStop(0, top);
    g.addColorStop(1, bot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Bintang berkelip saat malam
    if (night > 0.06) {
      ctx.save();
      ctx.fillStyle = '#F8FAFC';
      for (let i = 0; i < 58; i++) {
        const sx = hash01(i * 1.3) * W;
        const sy = hash01(i * 2.7 + 41) * 230;
        const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.6 + i * 1.7));
        ctx.globalAlpha = night * tw;
        const sz = i % 7 === 0 ? 2.6 : 1.8;
        ctx.fillRect(sx, sy, sz, sz);
      }
      ctx.restore();
    }

    // Matahari atau bulan sabit sesuai fase
    const p = this.dayPhase;
    if (night < 0.65) {
      const k = clamp(p / 0.62, 0, 1);
      const sx = lerp(110, W - 130, k);
      const sy = 88 - Math.sin(k * Math.PI) * 38 + k * k * 130;
      ctx.save();
      ctx.globalAlpha = 1 - night * 1.3;
      const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, 76);
      sg.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
      sg.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sx - 76, sy - 76, 152, 152);
      ctx.beginPath();
      ctx.arc(sx, sy, 30, 0, Math.PI * 2);
      ctx.fillStyle = p > 0.44 ? '#FB923C' : '#FEF08A';
      ctx.fill();
      ctx.restore();
    }
    if (night > 0.22) {
      ctx.save();
      ctx.globalAlpha = night;
      ctx.beginPath();
      ctx.arc(W - 155, 84, 25, 0, Math.PI * 2);
      ctx.fillStyle = '#F1F5F9';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(W - 145, 77, 22, 0, Math.PI * 2);
      ctx.fillStyle = top;
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  renderRegionScene(ctx, regionId) {
    const night = this.nightFactor;
    switch (regionId) {
      case 'jakarta':       this.renderJakarta(ctx, night); break;
      case 'pinggiran':     this.renderPinggiran(ctx, night); break;
      case 'padang_rumput': this.renderPadangRumput(ctx, night); break;
      case 'hutan_rindang': this.renderHutanRindang(ctx, night); break;
      case 'hutan_sungai':  this.renderHutanSungai(ctx, night); break;
      case 'kebun_sawit':   this.renderKebunSawit(ctx, night); break;
      default:              this.renderJakarta(ctx, night); break;
    }
  }

  /* ============================================================================
     WILAYAH 1: KOTA METROPOLITAN JAKARTA (Ref 4.jpg & Hal. 1 PDF)
     Gedung Wisma 46, BCA, Menara Spiral, KRL/LRT Layang Beranimasi, JPO, Jalan Raya
     ============================================================================ */
  renderJakarta(ctx, night) {
    const { W, H, GROUND_Y } = CONFIG;
    const t = this.time;

    this.renderCommonSky(ctx, night, '#6EA5D8', '#EBF3F5');

    // Pita awan tipis horisontal khas langit perkotaan referensi 4.jpg
    this.renderTiles(ctx, this.layers[0].offset, 380, (x, i) => {
      ctx.save();
      ctx.globalAlpha = lerp(0.55, 0.16, night);
      ctx.fillStyle = night > 0.5 ? '#64748B' : '#F8FAFC';
      const y = 78 + hash01(i * 3.7) * 90;
      roundRectPath(ctx, x + 20, y, 210, 12, 6);
      ctx.fill();
      roundRectPath(ctx, x + 70, y - 10, 120, 12, 6);
      ctx.fill();
      ctx.restore();
    });

    // Lapis 1a: Siluet gedung pencakar langit jauh
    this.renderTiles(ctx, this.layers[1].offset * 0.65, 320, (x, i) => {
      ctx.save();
      const silCol = lerpColor('#9CB3C5', '#172136', night);
      ctx.fillStyle = silCol;
      for (let b = 0; b < 3; b++) {
        const bw = 58 + hash01(i * 5 + b) * 34;
        const bh = 130 + hash01(i * 9 + b * 2) * 120;
        const bx = x + b * 102;
        ctx.fillRect(bx, GROUND_Y - 56 - bh, bw, bh);
      }
      ctx.restore();
    });

    // Lapis 1b: Gedung ikonik Jakarta (Wisma 46, Menara BCA, Gedung Spiral, Blok Perkantoran)
    this.renderTiles(ctx, this.layers[1].offset, 780, (x) => {
      this.drawJakartaSkylineCluster(ctx, x, GROUND_Y - 48, night);
    }, 340, 220);

    // Pepohonan rimbun kota di belakang jalur layang
    ctx.save();
    ctx.fillStyle = lerpColor('#265834', '#0D2618', night);
    ctx.fillRect(0, GROUND_Y - 76, W, 76);
    this.renderTiles(ctx, this.layers[2].offset * 0.72, 120, (x, i) => {
      const r = 28 + hash01(i * 4.3) * 16;
      ctx.fillStyle = lerpColor(i % 2 === 0 ? '#2F6B3E' : '#1E4B2B', '#0B2115', night);
      ctx.beginPath();
      ctx.arc(x + 40, GROUND_Y - 72, r, 0, Math.PI * 2);
      ctx.arc(x + 82, GROUND_Y - 66, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // Lapis 2a: Jalur Rel Layang LRT/KRL + Kereta Komuter Putih-Merah Beranimasi
    const railY = GROUND_Y - 108;
    ctx.save();
    // Tiang beton penyangga rel layang
    this.renderTiles(ctx, this.layers[2].offset * 0.85, 190, (x) => {
      ctx.fillStyle = lerpColor('#94A3B8', '#334155', night);
      ctx.fillRect(x + 80, railY + 12, 14, GROUND_Y - railY - 12);
      ctx.fillStyle = lerpColor('#64748B', '#1E293B', night);
      ctx.fillRect(x + 72, railY + 10, 30, 7);
    });

    // Kereta KRL melintas mulus di atas rel layang
    const trainSpan = W + 920;
    const trainX = W + 240 - ((t * 175) % trainSpan);
    this.drawKrlTrain(ctx, trainX, railY - 25, night);

    // Balok beton jembatan layang
    ctx.fillStyle = lerpColor('#CBD5E1', '#475569', night);
    ctx.fillRect(0, railY, W, 11);
    ctx.fillStyle = lerpColor('#64748B', '#1E293B', night);
    ctx.fillRect(0, railY + 9, W, 4);
    ctx.restore();

    // Lapis 2b: JPO, Papan Rambu Hijau Protokol, & Pohon Palem Kota Bergoyang
    this.renderTiles(ctx, this.layers[2].offset, 520, (x, i) => {
      this.drawCityMidProps(ctx, x, GROUND_Y - 14, i, t, night);
    }, 280, 180);

    // Lapis 3: Trotoar, Jalan Raya Aspal, Marka Putus-putus, & Pagar Beton Bawah
    this.drawHighwayGround(ctx, this.layers[3].offset, night);
  }

  drawJakartaSkylineCluster(ctx, baseX, baseY, night) {
    ctx.save();
    const bBody = lerpColor('#DCE6EE', '#1E293B', night);
    const bSide = lerpColor('#8DA6BC', '#0F172A', night);
    const glass = night > 0.45 ? '#1E3A5F' : '#4E7CA6';
    const winLit = '#FDE68A';

    // 1. Gedung miring modern kiri
    const g1x = baseX + 28, g1w = 64, g1h = 165;
    ctx.fillStyle = bBody;
    ctx.fillRect(g1x, baseY - g1h, g1w, g1h);
    ctx.fillStyle = glass;
    for (let wy = baseY - g1h + 16; wy < baseY - 16; wy += 11) {
      ctx.fillRect(g1x + 8, wy, g1w - 16, 6);
    }

    // 2. Wisma 46 (puncak lengkung pena ikonik Jakarta)
    const w46x = baseX + 146, w46w = 74, w46h = 268;
    ctx.fillStyle = bBody;
    ctx.beginPath();
    ctx.moveTo(w46x, baseY);
    ctx.lineTo(w46x, baseY - w46h + 52);
    ctx.quadraticCurveTo(w46x + w46w / 2, baseY - w46h - 14, w46x + w46w, baseY - w46h + 52);
    ctx.lineTo(w46x + w46w, baseY);
    ctx.closePath();
    ctx.fill();
    // Kaca biru melengkung di tengah Wisma 46
    ctx.fillStyle = night > 0.45 ? '#1D4ED8' : '#2563EB';
    ctx.beginPath();
    ctx.ellipse(w46x + w46w / 2, baseY - w46h + 48, 22, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = glass;
    ctx.fillRect(w46x + 22, baseY - w46h + 62, 30, w46h - 72);
    // Antena puncak Wisma 46
    ctx.fillStyle = bSide;
    ctx.fillRect(w46x + w46w / 2 - 2, baseY - w46h - 30, 4, 34);

    // 3. Menara Tinggi Bertingkat (gaya Menara BCA)
    const bcax = baseX + 320, bcaw = 86, bcah = 292;
    ctx.fillStyle = bSide;
    ctx.fillRect(bcax, baseY - bcah + 26, 26, bcah - 26);
    ctx.fillStyle = bBody;
    ctx.fillRect(bcax + 22, baseY - bcah, bcaw - 22, bcah);
    // Garis jendela vertikal & lampu jendela malam
    for (let row = 0; row < 20; row++) {
      const wy = baseY - bcah + 24 + row * 12;
      for (let col = 0; col < 5; col++) {
        const lit = night > 0.4 && hash01(row * 7 + col * 13) > 0.42;
        ctx.fillStyle = lit ? winLit : glass;
        ctx.fillRect(bcax + 28 + col * 11, wy, 7, 6);
      }
    }
    // Antena puncak + lampu suar merah malam
    ctx.fillStyle = bSide;
    ctx.fillRect(bcax + bcaw - 14, baseY - bcah - 26, 3, 26);
    if (night > 0.3) {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(bcax + bcaw - 12.5, baseY - bcah - 27, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Menara Kaca Spiral / Geometris
    const spx = baseX + 458, spw = 62, sph = 195;
    ctx.fillStyle = night > 0.45 ? '#1E3A5F' : '#527FA6';
    ctx.fillRect(spx, baseY - sph, spw, sph);
    ctx.strokeStyle = bBody;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(spx, baseY - 20);
    ctx.lineTo(spx + spw, baseY - sph * 0.55);
    ctx.lineTo(spx + 8, baseY - sph);
    ctx.stroke();

    // 5. Gugus Gedung Perkantoran Kanan
    const rbx = baseX + 575, rbw = 98, rbh = 218;
    ctx.fillStyle = bBody;
    ctx.fillRect(rbx, baseY - rbh, rbw, rbh);
    ctx.fillStyle = bSide;
    ctx.fillRect(rbx + 48, baseY - rbh + 24, 50, rbh - 24);
    for (let row = 0; row < 14; row++) {
      const wy = baseY - rbh + 18 + row * 13;
      for (let col = 0; col < 6; col++) {
        const lit = night > 0.42 && hash01(row * 11 + col * 5 + 3) > 0.48;
        ctx.fillStyle = lit ? winLit : glass;
        ctx.fillRect(rbx + 8 + col * 14, wy, 9, 6);
      }
    }

    ctx.restore();
  }

  drawKrlTrain(ctx, x, y, night) {
    ctx.save();
    ctx.translate(x, y);
    const cars = 4, carW = 112, carH = 25, gap = 4;
    for (let c = 0; c < cars; c++) {
      const cx = c * (carW + gap);
      roundRectPath(ctx, cx, 0, carW, carH, 5);
      ctx.fillStyle = lerpColor('#F8FAFC', '#CBD5E1', night * 0.4);
      ctx.fill();
      // Strip merah-kuning khas KRL Jabodetabek
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(cx + 2, 13, carW - 4, 5);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(cx + 2, 18, carW - 4, 2);
      // Jendela gerbong (menyala hangat saat malam)
      ctx.fillStyle = night > 0.35 ? '#FEF08A' : '#334155';
      for (let wIdx = 0; wIdx < 5; wIdx++) {
        roundRectPath(ctx, cx + 10 + wIdx * 19, 4, 13, 7.5, 1.5);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawCityMidProps(ctx, x, gy, i, t, night) {
    ctx.save();
    // Pohon palem kota bergoyang
    for (const px of [x + 36, x + 462]) {
      const sway = Math.sin(t * 1.8 + i + px * 0.01) * 0.05;
      ctx.fillStyle = lerpColor('#6B4F3A', '#292018', night);
      ctx.fillRect(px - 3, gy - 78, 6, 78);
      ctx.save();
      ctx.translate(px, gy - 78);
      ctx.fillStyle = lerpColor('#2D6A3E', '#0F2E1A', night);
      for (let f = 0; f < 6; f++) {
        ctx.save();
        ctx.rotate(-Math.PI / 2 + (f - 2.5) * 0.55 + sway);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(16, -9, 34, 4);
        ctx.quadraticCurveTo(16, -1, 0, 0);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // Jembatan Penyeberangan Orang (JPO) & Papan Rambu Hijau Jalan Protokol
    const jx = x + 150;
    ctx.fillStyle = lerpColor('#64748B', '#1E293B', night);
    ctx.fillRect(jx, gy - 84, 8, 84);
    ctx.fillRect(jx + 152, gy - 84, 8, 84);
    ctx.fillStyle = lerpColor('#94A3B8', '#334155', night);
    ctx.fillRect(jx - 6, gy - 88, 172, 12);

    // Papan petunjuk arah hijau khas Jakarta
    const signX = jx + 62, signY = gy - 110;
    roundRectPath(ctx, signX, signY, 108, 34, 3);
    ctx.fillStyle = lerpColor('#15803D', '#064E3B', night * 0.5);
    ctx.fill();
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    drawText(ctx, i % 2 === 0 ? 'SENAYAN' : 'KUNINGAN', signX + 54, signY + 12, {
      align: 'center', size: 9, weight: 800, color: '#FFFFFF', font: REV1_THEME.FONT
    });
    drawText(ctx, i % 2 === 0 ? 'GROGOL  ↓' : 'SUDIRMAN ↓', signX + 54, signY + 24, {
      align: 'center', size: 8, weight: 700, color: '#DCFCE7', font: REV1_THEME.FONT
    });

    // Lampu jalan menyala di malam hari
    const lx = x + 370;
    ctx.fillStyle = '#475569';
    ctx.fillRect(lx, gy - 96, 3, 96);
    ctx.fillRect(lx, gy - 96, 16, 3);
    if (night > 0.3) {
      const lg = ctx.createRadialGradient(lx + 15, gy - 92, 2, lx + 15, gy - 40, 72);
      lg.addColorStop(0, `rgba(254, 240, 138, ${0.38 * night})`);
      lg.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = lg;
      ctx.fillRect(lx - 50, gy - 96, 130, 96);
    }

    ctx.restore();
  }

  drawHighwayGround(ctx, off, night) {
    const { W, H, GROUND_Y } = CONFIG;
    ctx.save();
    // Trotoar atas
    ctx.fillStyle = lerpColor('#CBD5E1', '#475569', night);
    ctx.fillRect(0, GROUND_Y - 14, W, 14);
    ctx.fillStyle = lerpColor('#94A3B8', '#334155', night);
    ctx.fillRect(0, GROUND_Y - 4, W, 4);

    // Jalan raya aspal mulus
    ctx.fillStyle = lerpColor('#475569', '#1E293B', night);
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);

    // Marka garis putih putus-putus
    ctx.fillStyle = lerpColor('#E2E8F0', '#94A3B8', night * 0.5);
    for (let x = -(off % 96); x < W; x += 96) {
      ctx.fillRect(x, GROUND_Y + 34, 48, 3.5);
    }

    // Pagar beton pembatas jalan di tepi paling bawah layar (sesuai Hal. 1 PDF)
    const barY = H - 22;
    ctx.fillStyle = lerpColor('#64748B', '#334155', night);
    ctx.fillRect(0, barY, W, 22);
    ctx.fillStyle = lerpColor('#94A3B8', '#475569', night);
    ctx.fillRect(0, barY, W, 4);
    ctx.fillStyle = 'rgba(15,23,42,0.45)';
    for (let x = -(off % 110); x < W; x += 110) {
      ctx.fillRect(x, barY, 3, 22);
      ctx.fillRect(x + 36, barY + 14, 38, 4);
    }
    ctx.restore();
  }

  /* ============================================================================
     WILAYAH 2: PERTOKOAN PINGGIRAN KOTA — INDOMARET & WARMINDO (Ref 6.jpg)
     Minimarket terang, tiang plang, Warmindo, Gerobak Angkringan beruap, Kabel Listrik
     ============================================================================ */
  renderPinggiran(ctx, night) {
    const { W, GROUND_Y } = CONFIG;
    const t = this.time;

    this.renderCommonSky(ctx, night, '#4B749F', '#CBD5E1');

    // Lapis 1: Siluet apartemen/gedung pinggiran kota dengan jendela menyala saat malam
    this.renderTiles(ctx, this.layers[1].offset * 0.7, 260, (x, i) => {
      ctx.save();
      const bh = 135 + hash01(i * 3.1) * 95;
      const bw = 78 + hash01(i * 7.3) * 32;
      const bx = x + 28, by = GROUND_Y - 20 - bh;
      ctx.fillStyle = lerpColor('#94A3B8', '#192136', night);
      ctx.fillRect(bx, by, bw, bh);
      for (let wy = by + 12; wy < GROUND_Y - 40; wy += 11) {
        for (let wx = bx + 8; wx < bx + bw - 12; wx += 14) {
          const on = night > 0.35 && hash01(i * 19 + wy + wx) > 0.55;
          ctx.fillStyle = on ? '#FEF08A' : (night > 0.35 ? '#0F172A' : '#64748B');
          ctx.fillRect(wx, wy, 8, 4.5);
        }
      }
      ctx.restore();
    });

    // Lapis 2: Blok Minimarket (gaya Indomaret), Plang Tinggi, Gerobak, Warmindo, & Tiang Kabel Listrik
    this.renderTiles(ctx, this.layers[2].offset, 640, (x, i) => {
      this.drawSuburbanBlock(ctx, x, GROUND_Y - 10, i, t, night);
    }, 320, 220);

    // Lapis 3: Jalan aspal pinggiran kota
    this.drawHighwayGround(ctx, this.layers[3].offset, night);

    // Pendar cahaya hangat lampu toko di permukaan jalan saat malam
    if (night > 0.25) {
      ctx.save();
      ctx.globalAlpha = night * 0.16;
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(0, GROUND_Y - 12, W, 18);
      ctx.restore();
    }
  }

  drawSuburbanBlock(ctx, x, gy, i, t, night) {
    ctx.save();

    // 1. Bangunan Minimarket (inspirasi Indomaret referensi 6.jpg)
    const mx = x + 36, mw = 272, mh = 128;
    const my = gy - mh;
    ctx.fillStyle = lerpColor('#E2E8F0', '#475569', night * 0.55);
    ctx.fillRect(mx, my, mw, mh);
    // Atap beton abu tua
    ctx.fillStyle = lerpColor('#64748B', '#283142', night);
    ctx.fillRect(mx - 4, my - 18, mw + 8, 18);

    // Pita triwarna ikonik Merah - Biru - Kuning
    ctx.fillStyle = '#DC2626'; ctx.fillRect(mx - 4, my, mw + 8, 9);
    ctx.fillStyle = '#1D4ED8'; ctx.fillRect(mx - 4, my + 9, mw + 8, 9);
    ctx.fillStyle = '#FACC15'; ctx.fillRect(mx - 4, my + 18, mw + 8, 9);

    // Oval logo putih di kanan pita
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(mx + mw - 46, my + 13.5, 32, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawText(ctx, 'Minimart', mx + mw - 46, my + 14, {
      align: 'center', size: 9.5, weight: 800, color: '#1D4ED8', font: REV1_THEME.FONT
    });

    // Kaca etalase toko menyala terang (terutama kontras hangat saat malam)
    const winX = mx + 24, winY = my + 36, winW = mw - 48, winH = mh - 36;
    ctx.fillStyle = night > 0.3 ? '#FEF9C3' : '#E0F2FE';
    ctx.fillRect(winX, winY, winW, winH);
    // Rak barang warna-warni di dalam kaca
    for (let sx = winX + 10; sx < winX + winW - 24; sx += 38) {
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(sx, winY + 18, 26, winH - 22);
      ctx.fillStyle = '#EF4444'; ctx.fillRect(sx + 2, winY + 22, 22, 5);
      ctx.fillStyle = '#22C55E'; ctx.fillRect(sx + 2, winY + 31, 22, 5);
      ctx.fillStyle = '#3B82F6'; ctx.fillRect(sx + 2, winY + 40, 22, 5);
    }
    // Kusen kaca perak & tempat sampah hijau-merah di depan
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(winX, winY, winW, winH);
    ctx.beginPath();
    ctx.moveTo(winX + winW / 2, winY);
    ctx.lineTo(winX + winW / 2, gy);
    ctx.stroke();
    ctx.fillStyle = '#15803D'; roundRectPath(ctx, mx + mw - 38, gy - 24, 12, 24, 2); ctx.fill();
    ctx.fillStyle = '#B91C1C'; roundRectPath(ctx, mx + mw - 23, gy - 24, 12, 24, 2); ctx.fill();

    // 2. Plang Tiang Tinggi Minimarket
    const signPoleX = mx + mw + 38;
    ctx.fillStyle = '#475569';
    ctx.fillRect(signPoleX, gy - 225, 7, 225);
    roundRectPath(ctx, signPoleX - 58, gy - 228, 60, 44, 3);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.fillStyle = '#DC2626'; ctx.fillRect(signPoleX - 56, gy - 222, 56, 8);
    ctx.fillStyle = '#1D4ED8'; ctx.fillRect(signPoleX - 56, gy - 214, 56, 16);
    ctx.fillStyle = '#FACC15'; ctx.fillRect(signPoleX - 56, gy - 198, 56, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(signPoleX - 28, gy - 206, 22, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Gerobak Kaki Lima Beroda dengan Lampu Pijar & Uap Hangat
    const gx = mx + 6, gyCart = gy - 44;
    ctx.fillStyle = '#5C3A21';
    ctx.fillRect(gx, gyCart, 46, 36);
    ctx.fillStyle = '#3E2514';
    ctx.fillRect(gx - 4, gyCart - 4, 54, 5);
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(gx + 5, gyCart + 6, 36, 16);
    // Roda gerobak
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(gx + 23, gy - 7, 7, 0, Math.PI * 2);
    ctx.stroke();
    // Uap mengepul dari gerobak
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    for (let u = 0; u < 2; u++) {
      const ux = gx + 16 + u * 12;
      const uy = gyCart - 6 - ((t * 14 + u * 8) % 16);
      ctx.beginPath();
      ctx.arc(ux + Math.sin(t * 4 + u) * 2, uy, 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. Kedai WARMINDO di sisi kanan blok
    const wx = x + 412, ww = 186, wh = 104, wy = gy - wh;
    ctx.fillStyle = lerpColor('#78472A', '#3B2112', night);
    ctx.fillRect(wx, wy, ww, wh);
    ctx.fillStyle = '#27272A';
    ctx.fillRect(wx - 6, wy - 10, ww + 12, 12);
    // Papan merah bertuliskan WARMINDO
    roundRectPath(ctx, wx + 18, wy - 28, ww - 36, 20, 4);
    ctx.fillStyle = '#991B1B';
    ctx.fill();
    ctx.strokeStyle = '#FCA5A5';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    drawText(ctx, 'WARMINDO', wx + ww / 2, wy - 17.5, {
      align: 'center', size: 11, weight: 800, color: '#FEF2F2', font: REV1_THEME.FONT
    });
    // Jendela hangat Warmindo
    ctx.fillStyle = night > 0.25 ? '#FDE68A' : '#BAE6FD';
    for (let k = 0; k < 3; k++) {
      roundRectPath(ctx, wx + 22 + k * 48, wy + 24, 34, 42, 4);
      ctx.fill();
    }

    // 5. Tiang Listrik & Kabel Melintang
    const poleX = x + 12;
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(poleX, gy - 210, 5, 210);
    ctx.fillRect(poleX - 12, gy - 196, 29, 3);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(poleX, gy - 195);
    ctx.quadraticCurveTo(poleX + 320, gy - 155, poleX + 640, gy - 195);
    ctx.stroke();

    // Pendar cahaya lampu jalan/gerobak saat malam
    if (night > 0.28) {
      const glow = ctx.createRadialGradient(gx + 22, gyCart + 10, 3, gx + 22, gyCart + 10, 62);
      glow.addColorStop(0, `rgba(253, 224, 71, ${0.42 * night})`);
      glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(gx + 22, gyCart + 10, 62, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /* ============================================================================
     WILAYAH 3: PADANG RUMPUT TEBING TERBUKA (Ref 2.jpeg)
     Langit luas berawan cumulus raksasa, burung terbang, pepohonan hijau, tebing batu
     ============================================================================ */
  renderPadangRumput(ctx, night) {
    const { W, H, GROUND_Y } = CONFIG;
    const t = this.time;

    this.renderCommonSky(ctx, night, '#3A89DF', '#A8DCFA');

    // Lapis 0: Gumpalan Awan Cumulus Besar Bergaya Anime (sesuai Ref 2.jpeg)
    this.renderTiles(ctx, this.layers[0].offset, 480, (x, i) => {
      ctx.save();
      const cloudMain = night > 0.5 ? '#475569' : '#FFFBEB';
      const cloudShade = night > 0.5 ? '#334155' : '#BAE6FD';
      ctx.globalAlpha = lerp(0.95, 0.42, night);
      const cy = 190 + (i % 2) * 28;
      // Bayangan bawah awan
      ctx.fillStyle = cloudShade;
      for (const [ox, oy, r] of [[80, 18, 48], [150, 8, 64], [235, 14, 56], [310, 26, 42]]) {
        ctx.beginPath(); ctx.arc(x + ox, cy + oy, r, 0, Math.PI * 2); ctx.fill();
      }
      // Puncak putih krem gumpalan awan
      ctx.fillStyle = cloudMain;
      for (const [ox, oy, r] of [[75, 6, 46], [142, -26, 68], [218, -14, 58], [295, 10, 44], [180, -62, 46]]) {
        ctx.beginPath(); ctx.arc(x + ox, cy + oy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }, 260, 220);

    // Burung terbang mengepakkan sayap di siang/sore hari
    if (night < 0.55) {
      ctx.save();
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.65)';
      ctx.lineWidth = 1.8;
      for (let b = 0; b < 5; b++) {
        const bx = ((W - (t * (28 + b * 4) + b * 170) % (W + 120)) + W + 120) % (W + 120) - 60;
        const by = 86 + b * 18 + Math.sin(t * 2 + b) * 6;
        const flap = Math.sin(t * 9 + b * 1.4) * 4.5;
        ctx.beginPath();
        ctx.moveTo(bx - 7, by - flap);
        ctx.quadraticCurveTo(bx - 2, by - 3, bx, by);
        ctx.quadraticCurveTo(bx + 2, by - 3, bx + 7, by - flap);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Lapis 1: Deretan siluet pohon cemara/perdu jauh di cakrawala
    this.renderTiles(ctx, this.layers[1].offset, 220, (x, i) => {
      ctx.save();
      ctx.fillStyle = lerpColor('#357266', '#112928', night);
      const h = 65 + hash01(i * 4.7) * 58;
      const cx = x + 90;
      ctx.beginPath();
      ctx.moveTo(cx - 38, GROUND_Y);
      ctx.quadraticCurveTo(cx - 18, GROUND_Y - h * 0.6, cx, GROUND_Y - h);
      ctx.quadraticCurveTo(cx + 18, GROUND_Y - h * 0.6, cx + 38, GROUND_Y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Lapis 2: Rumpun pohon hijau rimbun bergoyang di latar tengah
    this.renderTiles(ctx, this.layers[2].offset, 390, (x, i) => {
      if (hash01(i * 2.9) < 0.25) return;
      ctx.save();
      const sway = Math.sin(t * 2 + i) * 3;
      const tx = x + 120;
      ctx.fillStyle = lerpColor('#4A3228', '#1F1612', night);
      ctx.fillRect(tx - 8, GROUND_Y - 56, 16, 56);
      const cDark = lerpColor('#1B512D', '#092214', night);
      const cMid  = lerpColor('#2D7A3E', '#113820', night);
      const cLite = lerpColor('#4CA64C', '#1A4D2B', night);
      for (const [ox, oy, r, col] of [
        [-34, -46, 34, cDark], [34, -44, 32, cDark], [0, -76, 40, cDark],
        [-20 + sway, -58, 32, cMid], [22 + sway, -56, 30, cMid], [2 + sway, -84, 30, cLite]
      ]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(tx + ox, GROUND_Y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    // Lapis 3: Hamparan rumput hijau segar di atas Dinding Tebing Batu (sesuai Ref 2.jpeg)
    const off = this.layers[3].offset;
    ctx.save();
    // Dinding batu tebing abu-kecoklatan
    ctx.fillStyle = lerpColor('#8C857B', '#33302E', night);
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);

    // Patahan-patahan celah tebing vertikal
    ctx.fillStyle = lerpColor('#635D55', '#1C1917', night);
    for (let x = -(off % 54), k = Math.floor(off / 54); x < W; x += 54, k++) {
      const rw = 6 + (k % 3) * 4;
      ctx.fillRect(x + 14, GROUND_Y + 8, rw, H - GROUND_Y - 8);
      ctx.fillStyle = lerpColor('#A8A29E', '#44403C', night);
      ctx.fillRect(x + 4, GROUND_Y + 12, 8, H - GROUND_Y - 20);
      ctx.fillStyle = lerpColor('#635D55', '#1C1917', night);
    }

    // Lapisan rumput hijau terang & rumbai rumput menjuntai di bibir tebing
    ctx.fillStyle = lerpColor('#65B741', '#1E4620', night);
    ctx.fillRect(0, GROUND_Y - 6, W, 13);
    ctx.fillStyle = lerpColor('#2D6A32', '#0F2915', night);
    for (let x = -(off % 22); x < W; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y + 6);
      ctx.lineTo(x + 6, GROUND_Y + 18);
      ctx.lineTo(x + 13, GROUND_Y + 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /* ============================================================================
     WILAYAH 4: HUTAN RINDANG BERCAHAYA (Ref 1.jpeg)
     Kanopi lebat, sinar matahari miring / kunang-kunang malam, batang pohon raksasa
     ============================================================================ */
  renderHutanRindang(ctx, night) {
    const { W, H, GROUND_Y } = CONFIG;
    const t = this.time;

    ctx.save();
    // Latar kedalaman kanopi hutan hijau zamrud
    const bg = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    bg.addColorStop(0, lerpColor('#1E4538', '#071312', night));
    bg.addColorStop(0.6, lerpColor('#3A6B52', '#0D221E', night));
    bg.addColorStop(1, lerpColor('#5B8C5A', '#132E23', night));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Lapis 0: Siluet pepohonan jauh berkabut
    this.renderTiles(ctx, this.layers[0].offset * 1.4, 170, (x, i) => {
      const tw = 24 + hash01(i * 3.1) * 18;
      ctx.fillStyle = lerpColor('#2C5846', '#0A1A17', night);
      ctx.fillRect(x + 50, 30, tw, GROUND_Y - 30);
    });

    // Berkas sinar matahari miring menembus kanopi (siang/pagi)
    if (night < 0.65) {
      ctx.save();
      ctx.globalAlpha = (1 - night * 1.4) * (0.14 + 0.04 * Math.sin(t * 1.5));
      ctx.fillStyle = '#FEF9C3';
      for (const sx of [160, 430, 700]) {
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 85, 0);
        ctx.lineTo(sx + 210, GROUND_Y);
        ctx.lineTo(sx + 95, GROUND_Y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Lapis 1: Semak & pohon sedang hutan tengah
    this.renderTiles(ctx, this.layers[1].offset, 280, (x, i) => {
      ctx.fillStyle = lerpColor('#265336', '#0B1F16', night);
      ctx.beginPath();
      ctx.arc(x + 70, GROUND_Y - 32, 46, 0, Math.PI * 2);
      ctx.arc(x + 150, GROUND_Y - 26, 38, 0, Math.PI * 2);
      ctx.fill();
    });

    // Lapis 2: Pohon Hutan Besar Berlumut & Kanopi Daun Atas
    this.renderTiles(ctx, this.layers[2].offset, 340, (x, i) => {
      const tx = x + 90;
      const sway = Math.sin(t * 1.7 + i) * 3;
      // Batang kayu besar berakar
      ctx.fillStyle = lerpColor('#5B3E29', '#241811', night);
      ctx.beginPath();
      ctx.moveTo(tx - 34, GROUND_Y - 4);
      ctx.quadraticCurveTo(tx - 18, GROUND_Y - 60, tx - 18, 40);
      ctx.lineTo(tx + 18, 40);
      ctx.quadraticCurveTo(tx + 18, GROUND_Y - 60, tx + 38, GROUND_Y - 4);
      ctx.closePath();
      ctx.fill();
      // Sisi terang kulit pohon
      ctx.fillStyle = lerpColor('#845D3E', '#332218', night);
      ctx.fillRect(tx + 2, 50, 10, GROUND_Y - 65);

      // Rimbun kanopi daun di bagian atas layar
      const c1 = lerpColor('#1B4322', '#071A0E', night);
      const c2 = lerpColor('#356E32', '#0F2E18', night);
      const c3 = lerpColor('#65A33E', '#1B4324', night);
      for (const [ox, oy, r, col] of [
        [-60, 26, 62, c1], [60, 22, 64, c1], [0, 42, 58, c2],
        [-28 + sway, 58, 42, c2], [32 + sway, 54, 40, c3]
      ]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(tx + ox, oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 240, 200);

    // Partikel kunang-kunang bercahaya (malam) / serbuk daun melayang (siang)
    for (let p = 0; p < 20; p++) {
      const px = ((hash01(p * 7.1) * W - t * (18 + (p % 4) * 6)) % W + W) % W;
      const py = 90 + hash01(p * 11.3) * (GROUND_Y - 120) + Math.sin(t * 2.4 + p) * 12;
      const glow = 0.45 + 0.55 * Math.abs(Math.sin(t * 3.5 + p * 1.3));
      ctx.save();
      ctx.globalAlpha = glow;
      ctx.fillStyle = night > 0.35 ? '#BEF264' : '#FEF9C3';
      ctx.beginPath();
      ctx.arc(px, py, night > 0.35 ? 2.6 : 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Lapis 3: Lantai hutan berumput hijau terang & tanah gelap berbunga putih kecil
    const off = this.layers[3].offset;
    ctx.fillStyle = lerpColor('#74B749', '#1D4422', night);
    ctx.fillRect(0, GROUND_Y - 10, W, 24);
    ctx.fillStyle = lerpColor('#2D4B28', '#0D1C12', night);
    ctx.fillRect(0, GROUND_Y + 14, W, H - GROUND_Y - 14);
    for (let x = -(off % 44), k = Math.floor(off / 44); x < W; x += 44, k++) {
      ctx.fillStyle = k % 2 === 0 ? '#FEF9C3' : '#FFFFFF';
      ctx.fillRect(x + 12, GROUND_Y - 4 + (k % 3) * 3, 3, 3);
      ctx.fillStyle = lerpColor('#1E381E', '#08120C', night);
      ctx.fillRect(x, GROUND_Y + 18, 26, 6);
    }

    ctx.restore();
  }

  /* ============================================================================
     WILAYAH 5: HUTAN TROPIS & JEMBATAN SUNGAI (Ref 3.jpg)
     Pohon raksasa bersulur gantung, kabut tropis, aliran sungai & jembatan kayu
     ============================================================================ */
  renderHutanSungai(ctx, night) {
    const { W, H, GROUND_Y } = CONFIG;
    const t = this.time;

    ctx.save();
    // Langit lembab berkabut hutan hujan tropis
    const bg = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    bg.addColorStop(0, lerpColor('#CFE5D8', '#0D1B1E', night));
    bg.addColorStop(0.55, lerpColor('#8FB39E', '#132828', night));
    bg.addColorStop(1, lerpColor('#4D775D', '#0E201D', night));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Lapis 1: Pohon raksasa jauh (emergent trees) di balik kabut
    this.renderTiles(ctx, this.layers[1].offset * 0.75, 360, (x, i) => {
      const tx = x + 160;
      const col = lerpColor('#638A74', '#162C2B', night);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(tx - 26, GROUND_Y - 30);
      ctx.quadraticCurveTo(tx - 8, GROUND_Y - 90, tx - 7, 85);
      ctx.lineTo(tx + 7, 85);
      ctx.quadraticCurveTo(tx + 8, GROUND_Y - 90, tx + 26, GROUND_Y - 30);
      ctx.closePath();
      ctx.fill();
      for (const [ox, oy, rx, ry] of [[0, 75, 58, 22], [-34, 108, 38, 15], [36, 122, 36, 14]]) {
        ctx.beginPath();
        ctx.ellipse(tx + ox, oy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Lapis 2: Pohon Hutan Hujan Berakar Banir, Daun Pisang, & Sulur Liana Bergoyang
    this.renderTiles(ctx, this.layers[2].offset, 440, (x, i) => {
      const tx = x + 110;
      // Akar banir besar khas hutan hujan Indonesia
      ctx.fillStyle = lerpColor('#4E3624', '#1E150F', night);
      ctx.beginPath();
      ctx.moveTo(tx - 54, GROUND_Y - 6);
      ctx.quadraticCurveTo(tx - 24, GROUND_Y - 68, tx - 22, 0);
      ctx.lineTo(tx + 22, 0);
      ctx.quadraticCurveTo(tx + 24, GROUND_Y - 68, tx + 58, GROUND_Y - 6);
      ctx.closePath();
      ctx.fill();

      // Sulur gantung (liana) mengayun lembut
      ctx.strokeStyle = lerpColor('#2D572C', '#0E2414', night);
      ctx.lineWidth = 2.4;
      for (let v = 0; v < 3; v++) {
        const vx = tx + 42 + v * 28;
        const vLen = 95 + v * 26;
        const sway = Math.sin(t * 2 + i + v) * 8;
        ctx.beginPath();
        ctx.moveTo(vx, 0);
        ctx.quadraticCurveTo(vx + sway * 0.5, vLen * 0.5, vx + sway, vLen);
        ctx.stroke();
      }

      // Rumpun daun pisang tropis di bawah pohon
      ctx.fillStyle = lerpColor('#4D8C3A', '#18381E', night);
      for (const ang of [-0.7, -0.25, 0.3, 0.75]) {
        ctx.save();
        ctx.translate(tx + 95, GROUND_Y - 12);
        ctx.rotate(ang + Math.sin(t * 2.2 + ang) * 0.05);
        ctx.beginPath();
        ctx.ellipse(0, -28, 9, 30, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }, 260, 220);

    // Lapis 3: Jalur Tanah Berlumut + Aliran Sungai Berkilau & Jembatan Papan Kayu (Ref 3.jpg)
    this.drawJungleRiverGround(ctx, this.layers[3].offset, t, night);

    ctx.restore();
  }

  drawJungleRiverGround(ctx, off, t, night) {
    const { W, H, GROUND_Y } = CONFIG;
    ctx.save();
    // Dasar tanah & lumut hutan
    ctx.fillStyle = lerpColor('#6D5843', '#261F1A', night);
    ctx.fillRect(0, GROUND_Y - 8, W, H - GROUND_Y + 8);
    ctx.fillStyle = lerpColor('#3F6E33', '#132915', night);
    ctx.fillRect(0, GROUND_Y - 12, W, 10);
    ctx.fillRect(0, GROUND_Y + 26, W, H - GROUND_Y - 26);

    // Setiap tile 520px memiliki jembatan papan kayu di jalur pijakan
    this.renderTiles(ctx, off, 520, (x) => {
      const rx = x + 180, rw = 140;
      // Jembatan papan kayu melintang tepat di jalur pijakan pemain
      ctx.fillStyle = lerpColor('#4A2F1B', '#1C120B', night);
      ctx.fillRect(rx - 12, GROUND_Y + 6, rw + 24, 9);
      for (let p = 0; p < 9; p++) {
        const px = rx - 8 + p * 17;
        ctx.fillStyle = lerpColor(p % 2 === 0 ? '#7C5333' : '#694428', '#2B1D12', night);
        roundRectPath(ctx, px, GROUND_Y - 7, 14, 16, 2);
        ctx.fill();
      }
    }, 220, 180);

    ctx.restore();
  }

  /* ============================================================================
     WILAYAH 6: PERKEBUNAN KELAPA SAWIT (Ref 5.jpg)
     Perbukitan berkabut, barisan pohon sawit bertandan buah merah-oranye, jalan kebun
     ============================================================================ */
  renderKebunSawit(ctx, night) {
    const { W, H, GROUND_Y } = CONFIG;
    const t = this.time;

    ctx.save();
    // Langit tropis berkabut khas perkebunan Sumatera/Kalimantan
    const bg = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    bg.addColorStop(0, lerpColor('#D9ECE3', '#0B161B', night));
    bg.addColorStop(0.5, lerpColor('#9BBCA9', '#132829', night));
    bg.addColorStop(1, lerpColor('#5B846B', '#10231F', night));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Lapis 0: Perbukitan berlapis di balik kabut jauh
    this.renderTiles(ctx, this.layers[0].offset * 1.3, 460, (x, i) => {
      ctx.fillStyle = lerpColor('#84A996', '#142729', night);
      ctx.beginPath();
      ctx.moveTo(x - 40, GROUND_Y - 60);
      ctx.quadraticCurveTo(x + 210, 95 + hash01(i) * 45, x + 480, GROUND_Y - 60);
      ctx.closePath();
      ctx.fill();
    });

    // Lapis 1: Barisan pohon sawit jauh bersiluet lembut
    this.renderTiles(ctx, this.layers[1].offset, 185, (x, i) => {
      const px = x + 80;
      const ph = 115 + hash01(i * 5.1) * 55;
      this.drawOilPalmTree(ctx, px, GROUND_Y - 26, ph, 0.58, t + i, night, true);
    });

    // Semak pakis kebun sawit
    ctx.fillStyle = lerpColor('#2D5A36', '#0D2115', night);
    ctx.fillRect(0, GROUND_Y - 34, W, 34);

    // Lapis 2: Pohon-pohon Kelapa Sawit Utama dengan Tandan Buah Sawit Merah-Oranye
    this.renderTiles(ctx, this.layers[2].offset, 250, (x, i) => {
      const px = x + 95;
      const ph = 185 + hash01(i * 3.9) * 75;
      const sc = 0.92 + hash01(i * 8.2) * 0.24;
      this.drawOilPalmTree(ctx, px, GROUND_Y - 8, ph, sc, t + i * 0.7, night, false);
    }, 220, 180);

    // Lapis 3: Jalur tanah kebun sawit berbekas roda truk + jembatan sungai kecil
    this.drawJungleRiverGround(ctx, this.layers[3].offset, t, night);
    // Garis alur ban truk di jalur tanah sawit
    const off = this.layers[3].offset;
    ctx.strokeStyle = lerpColor('rgba(74, 47, 27, 0.45)', 'rgba(15, 10, 6, 0.55)', night);
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = -(off % 80); x < W; x += 80) {
      ctx.moveTo(x, GROUND_Y + 4); ctx.lineTo(x + 56, GROUND_Y + 4);
      ctx.moveTo(x + 10, GROUND_Y + 15); ctx.lineTo(x + 66, GROUND_Y + 15);
    }
    ctx.stroke();

    ctx.restore();
  }

  /* Menggambar satu pohon kelapa sawit lengkap dengan tekstur batang, pelepah bergoyang, & tandan buah merah-oranye. */
  drawOilPalmTree(ctx, x, gy, trunkH, scale, phaseT, night, silhouette) {
    ctx.save();
    ctx.translate(x, gy);

    if (silhouette) {
      const sil = lerpColor('#5B826E', '#132625', night);
      ctx.fillStyle = sil;
      ctx.fillRect(-5 * scale, -trunkH, 10 * scale, trunkH);
      ctx.translate(0, -trunkH);
      for (let f = 0; f < 7; f++) {
        ctx.save();
        ctx.rotate(-Math.PI / 2 + (f - 3) * 0.44);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(28 * scale, -14 * scale, 64 * scale, 10 * scale);
        ctx.quadraticCurveTo(28 * scale, -2 * scale, 0, 0);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    // Batang sawit kasar bertumpuk pelepah potong
    const tw = 15 * scale;
    ctx.fillStyle = lerpColor('#58412F', '#221912', night);
    ctx.beginPath();
    ctx.moveTo(-tw * 0.85, 0);
    ctx.lineTo(-tw * 0.55, -trunkH);
    ctx.lineTo(tw * 0.55, -trunkH);
    ctx.lineTo(tw * 0.85, 0);
    ctx.closePath();
    ctx.fill();

    // Tekstur sisik pelepah batang sawit
    ctx.fillStyle = lerpColor('#3E2C1E', '#140E0A', night);
    for (let sy = -14; sy > -trunkH + 12; sy -= 12 * scale) {
      ctx.beginPath();
      ctx.moveTo(-tw * 0.68, sy);
      ctx.lineTo(0, sy - 5 * scale);
      ctx.lineTo(tw * 0.68, sy);
      ctx.closePath();
      ctx.fill();
    }

    // Mahkota pelepah daun sawit & tandan buah segar merah-oranye
    ctx.translate(0, -trunkH);
    const frondDark = lerpColor('#1E4D2B', '#091F12', night);
    const frondLite = lerpColor('#3F7D3B', '#14361D', night);

    for (let f = 0; f < 9; f++) {
      const baseAng = -Math.PI / 2 + (f - 4) * 0.38;
      const wind = Math.sin(phaseT * 1.9 + f * 0.6) * 0.045;
      ctx.save();
      ctx.rotate(baseAng + wind);
      ctx.fillStyle = f % 2 === 0 ? frondDark : frondLite;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(36 * scale, -18 * scale, 78 * scale, 14 * scale);
      ctx.quadraticCurveTo(40 * scale, -4 * scale, 0, 3 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Dua Tandan Buah Segar (TBS) kelapa sawit merah-oranye di ketiak pelepah (sesuai Ref 5.jpg)
    const fruitCol = lerpColor('#C2410C', '#5C1F08', night);
    const fruitHi  = lerpColor('#EA580C', '#7C2D12', night);
    for (const fx of [-9 * scale, 9 * scale]) {
      ctx.fillStyle = fruitCol;
      ctx.beginPath();
      ctx.ellipse(fx, 8 * scale, 7.5 * scale, 10.5 * scale, fx < 0 ? 0.2 : -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = fruitHi;
      ctx.beginPath();
      ctx.arc(fx + (fx < 0 ? -1.5 : 1.5), 5 * scale, 4 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
