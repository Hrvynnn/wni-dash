/* graphics.js — utilitas gambar vektor Canvas 2D (Bab 2–5).
   Setiap fungsi membungkus perubahan state konteks dengan save()/restore(). */
'use strict';

const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';

/* ---------- Primitif & UI ---------- */

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function drawPanel(ctx, x, y, w, h, opt = {}) {
  ctx.save();
  ctx.globalAlpha *= opt.alpha ?? 1;
  if (opt.shadow !== false) { ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6; }
  roundRectPath(ctx, x, y, w, h, opt.radius ?? 16);
  ctx.fillStyle = opt.fill ?? 'rgba(15,23,42,0.88)';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  if (opt.stroke !== null) {
    ctx.lineWidth = opt.lineWidth ?? 2;
    ctx.strokeStyle = opt.stroke ?? 'rgba(255,255,255,0.14)';
    ctx.stroke();
  }
  ctx.restore();
}

function drawText(ctx, text, x, y, opt = {}) {
  ctx.save();
  ctx.font = `${opt.weight ?? 700} ${opt.size ?? 18}px ${opt.font ?? FONT}`;
  ctx.textAlign = opt.align ?? 'left';
  ctx.textBaseline = opt.baseline ?? 'middle';
  ctx.globalAlpha *= opt.alpha ?? 1;
  if (opt.stroke) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = opt.strokeWidth ?? 4;
    ctx.strokeStyle = opt.stroke;
    ctx.strokeText(text, x, y);
  }
  if (opt.shadow) { ctx.shadowColor = opt.shadow; ctx.shadowBlur = opt.shadowBlur ?? 8; }
  ctx.fillStyle = opt.color ?? '#f8fafc';
  if (opt.maxWidth) ctx.fillText(text, x, y, opt.maxWidth);
  else ctx.fillText(text, x, y);
  ctx.restore();
}

/* Teks multi-baris sederhana dengan pemenggalan kata. */
function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, opt = {}) {
  ctx.save();
  ctx.font = `${opt.weight ?? 500} ${opt.size ?? 15}px ${opt.font ?? FONT}`;
  const words = text.split(' ');
  let line = '', yy = y;
  const lines = [];
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  ctx.restore();
  for (const l of lines) { drawText(ctx, l, x, yy, opt); yy += lineHeight; }
  return lines.length;
}

/* Tata letak teks multi-baris kaya gaya (italic & tautan inline) secara murni tanpa efek samping. */
function layoutRichWrappedText(ctx, runs, x, y, maxWidth, lineHeight, opt = {}) {
  const baseSize = opt.size ?? 15;
  const baseWeight = opt.weight ?? 500;
  const baseColor = opt.color ?? '#f8fafc';
  const baseFont = opt.font ?? FONT;
  const fontFor = p => `${p.italic ? 'italic ' : ''}${p.weight ?? baseWeight} ${baseSize}px ${baseFont}`;

  ctx.save();
  // Pecah run menjadi unit kata (potongan non-spasi yang berdekatan tetap menyatu, mis. "*parallax*,")
  const tokens = [];
  let curWord = null;
  const flushWord = () => {
    if (curWord && curWord.pieces.length > 0) tokens.push(curWord);
    curWord = null;
  };
  for (const run of runs) {
    const parts = String(run.text ?? '').split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        flushWord();
        if (tokens.length > 0 && !tokens[tokens.length - 1].isSpace) {
          ctx.font = fontFor(run);
          tokens.push({ isSpace: true, text: ' ', width: ctx.measureText(' ').width });
        }
      } else {
        ctx.font = fontFor(run);
        const w = ctx.measureText(part).width;
        if (!curWord) curWord = { isSpace: false, pieces: [], width: 0 };
        curWord.pieces.push({
          text: part,
          width: w,
          italic: !!run.italic,
          weight: run.weight ?? baseWeight,
          color: run.color ?? baseColor,
          underline: !!run.underline,
          url: run.url || null
        });
        curWord.width += w;
      }
    }
  }
  flushWord();
  ctx.restore();

  const lines = [];
  let curLine = [];
  let curW = 0;
  let pendingSpace = null;

  for (const tok of tokens) {
    if (tok.isSpace) {
      pendingSpace = tok;
      continue;
    }
    const spaceW = curLine.length > 0 && pendingSpace ? pendingSpace.width : 0;
    if (curLine.length > 0 && curW + spaceW + tok.width > maxWidth) {
      lines.push(curLine);
      curLine = [];
      curW = 0;
    } else if (curLine.length > 0 && pendingSpace) {
      curLine.push({ text: ' ', width: pendingSpace.width, isSpace: true });
      curW += pendingSpace.width;
    }
    pendingSpace = null;
    for (const p of tok.pieces) {
      curLine.push(p);
      curW += p.width;
    }
  }
  if (curLine.length > 0) lines.push(curLine);

  const positionedLines = [];
  const linkRects = [];
  for (let i = 0; i < lines.length; i++) {
    const yy = y + i * lineHeight;
    let xx = x;
    const row = [];
    for (const p of lines[i]) {
      if (!p.isSpace) {
        const placed = Object.assign({}, p, { x: xx, y: yy });
        row.push(placed);
        if (p.url) {
          linkRects.push({
            x: xx,
            y: yy - lineHeight * 0.5,
            width: p.width,
            height: lineHeight,
            url: p.url
          });
        }
      }
      xx += p.width;
    }
    positionedLines.push({ y: yy, pieces: row });
  }

  return {
    lines: positionedLines,
    lineCount: positionedLines.length,
    endY: y + positionedLines.length * lineHeight,
    linkRects
  };
}

function drawRichWrappedText(ctx, runs, x, y, maxWidth, lineHeight, opt = {}) {
  const layout = layoutRichWrappedText(ctx, runs, x, y, maxWidth, lineHeight, opt);
  const baseSize = opt.size ?? 15;
  const baseWeight = opt.weight ?? 500;
  const baseFont = opt.font ?? FONT;
  const hoveredUrl = opt.hoveredUrl || null;
  const hoverColor = opt.linkHoverColor || '#c81e1e';

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = opt.baseline ?? 'middle';
  ctx.globalAlpha *= opt.alpha ?? 1;
  for (const line of layout.lines) {
    for (const p of line.pieces) {
      const isHovered = !!(p.url && hoveredUrl && p.url === hoveredUrl);
      const color = isHovered ? hoverColor : p.color;
      ctx.font = `${p.italic ? 'italic ' : ''}${p.weight ?? baseWeight} ${baseSize}px ${baseFont}`;
      ctx.fillStyle = color;
      ctx.fillText(p.text, p.x, p.y);
      if (p.underline || p.url) {
        ctx.fillRect(p.x, p.y + baseSize * 0.52, p.width, isHovered ? 1.5 : 1);
      }
    }
  }
  ctx.restore();
  return layout;
}

/* Tombol Canvas. btn = {x, y, width, height, label, color, hover, enabled, sub} */
function makeButton(x, y, width, height, label, color = '#dc2626', extra = {}) {
  return Object.assign({ x, y, width, height, label, color, hover: false, enabled: true, sub: '' }, extra);
}

function drawButton(ctx, btn, t = 0) {
  const { x, y, width: w, height: h } = btn;
  const enabled = btn.enabled !== false;
  const s = btn.hover && enabled ? 1.045 : 1;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(s, s);                                // efek hover: skala di titik pusat tombol
  ctx.translate(-w / 2, -h / 2);
  const base = enabled ? btn.color : '#475569';
  // bayangan "tombol pixel" 3D
  roundRectPath(ctx, 0, 6, w, h, 14);
  ctx.fillStyle = shadeColor(base, -0.42);
  ctx.fill();
  roundRectPath(ctx, 0, 0, w, h, 14);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, shadeColor(base, btn.hover && enabled ? 0.28 : 0.14));
  g.addColorStop(1, base);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = btn.hover && enabled ? '#fde68a' : 'rgba(255,255,255,0.22)';
  ctx.stroke();
  // kilau
  ctx.globalAlpha = 0.18;
  roundRectPath(ctx, 6, 4, w - 12, h * 0.38, 10);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.globalAlpha = enabled ? 1 : 0.6;
  const hasSub = !!btn.sub;
  drawText(ctx, btn.label, w / 2, hasSub ? h / 2 - 8 : h / 2 + 1,
    { align: 'center', size: btn.size ?? 19, weight: 800, maxWidth: w - 16 });
  if (hasSub) drawText(ctx, btn.sub, w / 2, h / 2 + 13, { align: 'center', size: 12, weight: 600, color: '#fde68a', maxWidth: w - 12 });
  ctx.restore();
}

function shadeColor(hex, amt) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = c => Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt));
  r = f(r); g = f(g); b = f(b);
  return `rgb(${r},${g},${b})`;
}

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function parseColorChannels(c) {
  if (typeof c === 'string' && c.startsWith('#')) {
    return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 1];
  }
  const m = typeof c === 'string' && /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(c);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
  return [0, 0, 0, 1];
}
function lerpColor(c1, c2, t) {
  const a = parseColorChannels(c1), b = parseColorChannels(c2);
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  const al = lerp(a[3], b[3], t);
  return al < 0.999 ? `rgba(${r},${g},${bl},${al.toFixed(3)})` : `rgb(${r},${g},${bl})`;
}

function starPath(ctx, cx, cy, spikes, outerR, innerR, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rot + (i * Math.PI) / spikes;
    const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/* Koin Rp berputar: rotasi 3D disimulasikan dengan scale sumbu-x = |cos(fase)|. */
function drawCoin(ctx, x, y, r, phase = 0) {
  ctx.save();
  ctx.translate(x, y);
  const sx = Math.max(0.15, Math.abs(Math.cos(phase)));
  ctx.scale(sx, 1);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
  g.addColorStop(0, '#fff7cc'); g.addColorStop(0.45, '#fbbf24'); g.addColorStop(1, '#b45309');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#92400e'; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(146,64,14,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  if (sx > 0.45) drawText(ctx, 'Rp', 0, 1, { align: 'center', size: Math.round(r * 0.8), weight: 900, color: '#78350f' });
  ctx.restore();
}

function drawHeart(ctx, x, y, size, filled = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-10, -2, -10, -11, -4.5, -11);
  ctx.bezierCurveTo(-1.5, -11, 0, -8, 0, -6);
  ctx.bezierCurveTo(0, -8, 1.5, -11, 4.5, -11);
  ctx.bezierCurveTo(10, -11, 10, -2, 0, 6);
  ctx.closePath();
  ctx.fillStyle = filled ? '#ef4444' : 'rgba(148,163,184,0.25)';
  ctx.fill();
  ctx.lineWidth = 1.6; ctx.strokeStyle = filled ? '#7f1d1d' : 'rgba(148,163,184,0.6)'; ctx.stroke();
  if (filled) { ctx.beginPath(); ctx.arc(-4, -6.5, 1.8, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill(); }
  ctx.restore();
}

/* Kupon Quest (item gacha). */
function drawTicket(ctx, x, y, s = 1, rot = 0) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(-18, -11); ctx.lineTo(18, -11); ctx.lineTo(18, -4);
  ctx.arc(18, 0, 4, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(18, 11); ctx.lineTo(-18, 11); ctx.lineTo(-18, 4);
  ctx.arc(-18, 0, 4, Math.PI / 2, -Math.PI / 2, true);
  ctx.closePath();
  const g = ctx.createLinearGradient(-18, -11, 18, 11);
  g.addColorStop(0, '#f472b6'); g.addColorStop(1, '#a855f7');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#581c87'; ctx.stroke();
  ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.moveTo(8, -9); ctx.lineTo(8, 9); ctx.strokeStyle = '#fdf4ff'; ctx.stroke(); ctx.setLineDash([]);
  starPath(ctx, -4, 0, 5, 6.5, 2.8);
  ctx.fillStyle = '#fde047'; ctx.fill();
  ctx.restore();
}

function drawShieldAura(ctx, x, y, r, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t * 1.5);
  ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 8);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r);
  g.addColorStop(0, 'rgba(56,189,248,0)'); g.addColorStop(1, 'rgba(56,189,248,0.75)');
  ctx.fillStyle = g; ctx.fill();
  ctx.setLineDash([10, 8]); ctx.lineWidth = 2; ctx.strokeStyle = '#bae6fd'; ctx.stroke();
  ctx.restore();
}

/* Bendera merah putih berkibar — kurva sinus. */
function drawFlag(ctx, x, y, w, h, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#e2e8f0'; ctx.fillRect(-2, 0, 3, h * 2.4);
  const wave = (px) => Math.sin(px / w * Math.PI * 2 + t * 6) * 3 * (px / w);
  for (let half = 0; half < 2; half++) {
    ctx.beginPath();
    const y0 = half * h / 2, y1 = y0 + h / 2;
    ctx.moveTo(1, y0);
    for (let px = 0; px <= w; px += 4) ctx.lineTo(1 + px, y0 + wave(px));
    for (let px = w; px >= 0; px -= 4) ctx.lineTo(1 + px, y1 + wave(px));
    ctx.closePath();
    ctx.fillStyle = half === 0 ? '#dc2626' : '#f8fafc';
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- Renderer karakter Revisi 4 (Bab 4–5): sesuai Character_Banner ---------- */

const CharacterRenderer = {
  /* Origin = titik tengah telapak kaki. pose = {state, phase, t, scaleX, scaleY} */
  draw(ctx, def, x, y, pose = {}) {
    const state = pose.state || 'RUN';
    const phase = pose.phase || 0;
    const t = pose.t || 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pose.scaleX ?? 1, pose.scaleY ?? 1);
    if (pose.scale) ctx.scale(pose.scale, pose.scale);

    // Bayangan tanah elips lembut
    if (pose.shadow !== false) {
      ctx.save();
      ctx.scale(1, 0.24);
      ctx.beginPath();
      ctx.arc(0, (pose.shadowOffset ?? 0) * 4, 21, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.fill();
      ctx.restore();
    }

    if (state === 'HURT') ctx.rotate(-0.24);

    if (state === 'CROUCH') {
      this.drawCrouch(ctx, def, phase, t);
    } else {
      let legA, legB, armA, armB;
      if (state === 'JUMP') {
        legA = -0.82; legB = 0.52; armA = -2.15; armB = -1.55;
      } else if (state === 'FALL') {
        legA = -0.28; legB = 0.36; armA = -1.75; armB = -2.05;
      } else if (state === 'IDLE') {
        const b = Math.sin(t * 3) * 0.07;
        legA = 0.05; legB = -0.05; armA = 0.14 + b; armB = -0.1 - b;
        if (def.id === 'wowok') armA = -2.25 + Math.sin(t * 5) * 0.22; // lambaian ramah sesuai banner
      } else {
        const s = Math.sin(phase);
        legA = s * 0.72; legB = -s * 0.72; armA = -s * 0.78; armB = s * 0.78;
      }
      const bob = state === 'RUN' ? -Math.abs(Math.cos(phase)) * 3.2 : 0;
      const lean = state === 'RUN' ? 0.07 : 0;
      ctx.translate(0, bob);
      ctx.rotate(lean);

      // Lapisan belakang karakter (rambut panjang, kuncir, selendang, tabung panah)
      this.drawBackAccessories(ctx, def, phase, t, state);

      // Kaki belakang & lengan belakang
      this.drawLeg(ctx, def, -2, -28, legB, true);
      this.drawArm(ctx, def, -2, -49, armB, true);

      // Torso & bawahan (rok / kain batik / sabuk)
      this.drawTorsoAndLower(ctx, def, phase, t, false);

      // Kaki depan (untuk karakter bercelana digambar di depan pinggul; untuk kain panjang Srikandi tertutupi kain)
      if (def.id !== 'garuda') {
        this.drawLeg(ctx, def, 2, -28, legA, false);
        if (def.id === 'budi') this.drawPleatedSkirt(ctx, phase);
      } else {
        this.drawSrikandiFeet(ctx, legA, legB);
      }

      // Kepala & wajah sesuai Character Banner
      this.drawHead(ctx, def, 2, -60, phase, t);

      // Selendang depan Srikandi & lengan depan
      if (def.id === 'garuda') this.drawFrontSash(ctx, phase, t);
      this.drawArm(ctx, def, 3, -49, armA, false);
    }
    ctx.restore();
  },

  drawBackAccessories(ctx, def, phase, t, state) {
    const wave = Math.sin(phase * 1.1 + t * 4);
    if (def.id === 'budi') {
      // Rambut belakang & kuncir samping merah-coral Mbak Eni
      ctx.save();
      ctx.translate(-4, -60);
      ctx.rotate(-0.22 + wave * 0.14);
      ctx.fillStyle = '#c4413b';
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.bezierCurveTo(-14, 2, -24, 14 + wave * 3, -28, 26 + wave * 4);
      ctx.bezierCurveTo(-18, 24, -10, 16, 2, 10);
      ctx.closePath();
      ctx.fill();

      // Ekor kuncir samping panjang bercabang
      ctx.fillStyle = '#df564e';
      ctx.beginPath();
      ctx.moveTo(-2, -4);
      ctx.bezierCurveTo(-18, -8, -32, 4 + wave * 4, -38, 18 + wave * 5);
      ctx.bezierCurveTo(-28, 17, -20, 8, -2, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (def.id === 'ojol') {
      // Kuncir kuda coklat Mbak Ojol keluar dari belakang helm hijau
      ctx.save();
      ctx.translate(-7, -56);
      ctx.rotate(-0.18 + wave * 0.18);
      ctx.fillStyle = '#4a332a';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-14, 2, -22, 14 + wave * 3, -24, 26 + wave * 4);
      ctx.bezierCurveTo(-14, 22, -8, 12, 2, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (def.id === 'garuda') {
      // Selendang belakang, tabung anak panah (quiver), & rambut hitam panjang Srikandi
      this.drawSelendang(ctx, t, state);

      // Tabung anak panah (quiver) di punggung
      ctx.save();
      ctx.translate(-7, -48);
      ctx.rotate(-0.48);
      roundRectPath(ctx, -4.5, -14, 9, 24, 3);
      ctx.fillStyle = '#7c3a21';
      ctx.fill();
      ctx.strokeStyle = '#e5b84b';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // Bulu anak panah menyembul di atas
      for (const ax of [-2.5, 0, 2.5]) {
        ctx.strokeStyle = '#d6d3d1';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ax, -14);
        ctx.lineTo(ax, -22);
        ctx.stroke();
        ctx.fillStyle = '#e7e5e4';
        ctx.beginPath();
        ctx.moveTo(ax, -22);
        ctx.lineTo(ax - 2, -18);
        ctx.lineTo(ax + 2, -18);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Rambut hitam panjang tergerai + ponytail tinggi
      ctx.save();
      ctx.translate(-3, -62);
      ctx.fillStyle = '#181a22';
      ctx.beginPath();
      ctx.moveTo(4, -6);
      ctx.bezierCurveTo(-16, -2, -24, 18 + wave * 3, -20, 36 + wave * 3);
      ctx.bezierCurveTo(-10, 32, -4, 20, 6, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  },

  drawLeg(ctx, def, jx, jy, angle, isBack) {
    const c = def.colors;
    ctx.save();
    ctx.translate(jx, jy);
    ctx.rotate(angle);
    const len = 26, w = 8.6;

    if (def.id === 'budi') {
      // Mbak Eni: paha/lutut kulit terang + kaos kaki hitam selutut + pantofel hitam
      const skinCol = isBack ? shadeColor(c.skin, -0.12) : c.skin;
      const sockCol = isBack ? '#14171c' : '#1e2229';
      roundRectPath(ctx, -w / 2, 0, w, 14, w / 2);
      ctx.fillStyle = skinCol;
      ctx.fill();
      roundRectPath(ctx, -w / 2, 11, w, 15, 3);
      ctx.fillStyle = sockCol;
      ctx.fill();
      // Sepatu loafer hitam menghadap kanan
      roundRectPath(ctx, -w / 2 - 0.5, len - 4, w + 4.5, 5.5, 2.5);
      ctx.fillStyle = '#111318';
      ctx.fill();
    } else {
      const pantCol = isBack ? shadeColor(c.pants, -0.22) : c.pants;
      roundRectPath(ctx, -w / 2, 0, w, len, w / 2);
      ctx.fillStyle = pantCol;
      ctx.fill();

      // Detail celana per karakter
      if (def.id === 'damkar') {
        // Strip reflektif oranye-abu di bawah celana Mas Damkar
        ctx.fillStyle = '#e97834';
        ctx.fillRect(-w / 2, 16, w, 3.5);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-w / 2, 17.1, w, 1.3);
      } else if (def.id === 'ojol' && !isBack) {
        // Kantong kargo samping Mbak Ojol
        ctx.fillStyle = '#20252b';
        ctx.fillRect(-2.5, 7, 5, 6);
      }

      // Sepatu boots / pantofel
      const bootH = (def.id === 'damkar' || def.id === 'ojol') ? 7.5 : 5.5;
      roundRectPath(ctx, -w / 2 - 0.5, len - bootH + 1.5, w + 4.5, bootH, 2.5);
      ctx.fillStyle = c.shoes || '#181b20';
      ctx.fill();
      if (def.id === 'wowok' && !isBack) {
        // Kilap pantofel Pakdhe Yono
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(0.5, len - 3, 4, 1.4);
      }
    }
    ctx.restore();
  },

  drawSrikandiFeet(ctx, legA, legB) {
    // Ujung selop hitam Srikandi mengintip anggun di bawah kain batik saat melangkah
    for (const [ang, dark] of [[legB, true], [legA, false]]) {
      ctx.save();
      ctx.translate(0, -24);
      ctx.rotate(ang * 0.55);
      roundRectPath(ctx, -3, 20, 10, 4.8, 2.2);
      ctx.fillStyle = dark ? '#18151a' : '#292524';
      ctx.fill();
      ctx.restore();
    }
  },

  drawPleatedSkirt(ctx, phase) {
    const sway = Math.sin(phase) * 1.8;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-11, -29);
    ctx.lineTo(11, -29);
    ctx.lineTo(14 + sway, -17);
    ctx.lineTo(-14 + sway * 0.6, -17);
    ctx.closePath();
    ctx.fillStyle = '#272b30';
    ctx.fill();
    ctx.strokeStyle = '#3f4650';
    ctx.lineWidth = 1;
    for (const px of [-6, -1, 4, 9]) {
      ctx.beginPath();
      ctx.moveTo(px, -28);
      ctx.lineTo(px + sway * 0.7, -17.5);
      ctx.stroke();
    }
    ctx.restore();
  },

  drawFrontSash(ctx, phase, t) {
    // Juntaian selendang emas depan Srikandi
    const sw = Math.sin(phase + t * 2) * 2.5;
    ctx.save();
    ctx.fillStyle = '#c89246';
    ctx.beginPath();
    ctx.moveTo(1, -27);
    ctx.quadraticCurveTo(9 + sw, -16, 12 + sw * 1.4, -5);
    ctx.lineTo(7 + sw * 1.2, -4);
    ctx.quadraticCurveTo(4 + sw * 0.6, -15, -2, -27);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  },

  drawArm(ctx, def, jx, jy, angle, isBack) {
    const c = def.colors;
    ctx.save();
    ctx.translate(jx, jy);
    ctx.rotate(angle);
    const len = 20, w = 6.8;

    if (def.id === 'garuda') {
      // Lengan terbuka Srikandi + kelat bahu emas
      const skinCol = isBack ? shadeColor(c.skin, -0.12) : c.skin;
      roundRectPath(ctx, -w / 2, 0, w, len, w / 2);
      ctx.fillStyle = skinCol;
      ctx.fill();
      ctx.fillStyle = '#e5b84b';
      ctx.fillRect(-w / 2 - 0.5, 3, w + 1, 3.2);
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(-w / 2 - 0.5, 3, w + 1, 3.2);
    } else {
      const sleeveCol = isBack ? shadeColor(c.shirt, -0.22) : c.shirt;
      roundRectPath(ctx, -w / 2, 0, w, len - 2, w / 2);
      ctx.fillStyle = sleeveCol;
      ctx.fill();

      // Detail lengan per karakter
      if (def.id === 'budi') {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-w / 2, len - 5.5, w, 2.5); // manset putih blazer
      } else if (def.id === 'ojol') {
        ctx.fillStyle = '#1f2428';
        ctx.fillRect(-w / 2, 7, w, 4);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-w / 2, 11, w, 1.5);
        if (!isBack) {
          // Bendera Merah-Putih di bahu jaket ojol
          ctx.fillStyle = '#dc2626'; ctx.fillRect(-2.5, 2.5, 5, 1.8);
          ctx.fillStyle = '#f8fafc'; ctx.fillRect(-2.5, 4.3, 5, 1.8);
        }
      } else if (def.id === 'damkar') {
        ctx.fillStyle = '#e97834';
        ctx.fillRect(-w / 2, len - 7, w, 3.2);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-w / 2, len - 6, w, 1.2);
        if (!isBack) {
          // Bendera Merah-Putih di bahu seragam Damkar
          ctx.fillStyle = '#dc2626'; ctx.fillRect(-2.5, 2.2, 5, 1.8);
          ctx.fillStyle = '#f8fafc'; ctx.fillRect(-2.5, 4.0, 5, 1.8);
        }
      } else if (def.id === 'wowok') {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.strokeRect(-w / 2 + 0.5, len - 5.5, w - 1, 2.5);
      }

      // Telapak tangan
      ctx.beginPath();
      ctx.arc(0, len - 1, w / 2, 0, Math.PI * 2);
      ctx.fillStyle = isBack ? shadeColor(c.skin, -0.1) : c.skin;
      ctx.fill();
    }
    ctx.restore();
  },

  drawTorsoAndLower(ctx, def, phase, t, isCrouch) {
    const c = def.colors;
    ctx.save();

    if (def.id === 'garuda') {
      // Kemben hitam emas + Kain panjang Batik Parang Srikandi
      if (!isCrouch) {
        const sway = Math.sin(phase) * 2.2;
        ctx.beginPath();
        ctx.moveTo(-10, -28);
        ctx.lineTo(10, -28);
        ctx.lineTo(11 + sway, -3);
        ctx.lineTo(-10 - sway * 0.5, -3);
        ctx.closePath();
        ctx.fillStyle = '#5c3a21';
        ctx.fill();
        ctx.strokeStyle = '#3b2313';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.save();
        ctx.clip();
        // Garis diagonal putih-krem khas Batik Parang
        ctx.strokeStyle = '#f5ece0';
        ctx.lineWidth = 2.4;
        for (let y0 = -32; y0 < 6; y0 += 7) {
          ctx.beginPath();
          ctx.moveTo(-14, y0);
          ctx.lineTo(16, y0 + 11);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Bahu atas kulit + kalung emas
      roundRectPath(ctx, -10.5, -51, 21, 9, 4);
      ctx.fillStyle = c.skin;
      ctx.fill();
      ctx.strokeStyle = '#e5b84b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(1, -49, 5.5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();

      // Kemben hitam berukir emas
      roundRectPath(ctx, -10.5, -45, 21, 19, 4);
      ctx.fillStyle = '#232529';
      ctx.fill();
      ctx.strokeStyle = '#e5b84b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-9.5, -44, 19, 17);
      ctx.beginPath();
      ctx.moveTo(1, -44);
      ctx.lineTo(1, -27);
      ctx.stroke();
      // Sabuk pinggang emas
      ctx.fillStyle = '#c89246';
      ctx.fillRect(-10.5, -30, 21, 3.5);
      ctx.restore();
      return;
    }

    // Torso dasar karakter lainnya
    roundRectPath(ctx, -11.5, -52, 23, 27, 6);
    ctx.fillStyle = c.shirt;
    ctx.fill();

    ctx.save();
    ctx.clip();
    switch (def.id) {
      case 'budi': {
        // Kemeja putih tengah + kerah V + blazer abu-abu terbuka + kancing emas
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(-5, -52);
        ctx.lineTo(7, -52);
        ctx.lineTo(5, -25);
        ctx.lineTo(-3, -25);
        ctx.closePath();
        ctx.fill();
        // Kelepak kerah blazer
        ctx.strokeStyle = '#5b6168';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-5, -51); ctx.lineTo(-2, -37);
        ctx.moveTo(7, -51); ctx.lineTo(4, -37);
        ctx.stroke();
        // Kancing emas kecil
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(-4.2, -34, 1.1, 0, Math.PI * 2);
        ctx.arc(-4.2, -29.5, 1.1, 0, Math.PI * 2);
        ctx.fill();
        // Ban pinggang rok hitam
        ctx.fillStyle = '#1f2328';
        ctx.fillRect(-12, -28, 24, 3.5);
        break;
      }
      case 'ojol': {
        // Panel samping gelap, garis ritsleting tengah, strip reflektif perak, & sabuk tas pinggang
        ctx.fillStyle = '#1f262a';
        ctx.fillRect(-12, -44, 4.5, 19);
        ctx.fillRect(8, -44, 4.5, 19);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-12, -49, 24, 2.4);
        ctx.fillStyle = '#1f262a';
        ctx.fillRect(0.5, -52, 2.2, 27);
        // Sabuk utilitas hitam
        ctx.fillStyle = '#181b20';
        ctx.fillRect(-12, -30, 24, 4);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(-1, -30, 4, 4);
        break;
      }
      case 'damkar': {
        // Seragam navy Mas Damkar + 2 strip reflektif oranye-putih + emblem emas DAMKAR + sabuk
        for (const sy of [-41, -29]) {
          ctx.fillStyle = '#e97834';
          ctx.fillRect(-12, sy, 24, 4.2);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(-12, sy + 1.3, 24, 1.5);
        }
        // Patch nama emas DAMKAR di dada
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(1.5, -46.5, 7.5, 3.2);
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 1;
        ctx.strokeRect(1.5, -46.5, 7.5, 3.2);
        // Sabuk pemadam abu-hitam
        ctx.fillStyle = '#1f242d';
        ctx.fillRect(-12, -33.5, 24, 3.8);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-1.5, -33.5, 5, 3.8);
        break;
      }
      case 'wowok': {
        // Kemeja putih rapi Pakdhe Yono + bayangan lipatan halus + kerah & lajur kancing tengah
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-12, -52, 4, 27);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(2, -49);
        ctx.lineTo(2, -25);
        ctx.stroke();
        // Kerah kemeja putih
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-4, -52); ctx.lineTo(1.5, -46.5); ctx.lineTo(6.5, -52);
        ctx.closePath();
        ctx.stroke();
        break;
      }
      default: break;
    }
    ctx.restore();

    ctx.lineWidth = 1.3;
    ctx.strokeStyle = 'rgba(15,23,42,0.38)';
    roundRectPath(ctx, -11.5, -52, 23, 27, 6);
    ctx.stroke();

    // Detail menonjol di luar clip torso (tas pinggang Mbak Ojol & carabiner Mas Damkar)
    if (def.id === 'ojol') {
      roundRectPath(ctx, -9, -31, 7.5, 8.5, 2);
      ctx.fillStyle = '#262b31';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (def.id === 'damkar') {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(-6.5, -28.5, 2.2, 3.4, 0.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(6.5, -28.5, 2.2, 3.4, -0.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  },

  drawHead(ctx, def, hx, hy, phase, t) {
    const c = def.colors;
    ctx.save();
    ctx.translate(hx, hy);

    // Leher
    ctx.fillStyle = shadeColor(c.skin, -0.06);
    ctx.fillRect(-3, 6, 6, 5.5);

    // Bentuk kepala membulat bergaya anime
    ctx.beginPath();
    ctx.arc(0, 0, 10.6, 0, Math.PI * 2);
    ctx.fillStyle = c.skin;
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(0,0,0,0.26)';
    ctx.stroke();

    // Wajah per karakter (menghadap kanan-depan)
    if (def.id === 'wowok') {
      // Rambut pelipis hitam pendek Pakdhe Yono
      ctx.fillStyle = '#27272a';
      ctx.beginPath();
      ctx.arc(0, -1, 10.7, Math.PI * 0.88, Math.PI * 1.42);
      ctx.lineTo(-4, 2);
      ctx.lineTo(-8, 4);
      ctx.closePath();
      ctx.fill();

      // Alis tebal ramah, mata hangat, & senyum putih khas Pakdhe Yono
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2.5, -4.2);
      ctx.quadraticCurveTo(5.2, -5.2, 7.6, -4.0);
      ctx.stroke();

      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(5.2, -1.3, 1.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(5.7, -1.8, 0.55, 0, Math.PI * 2);
      ctx.fill();

      // Senyum lebar ramah bergigi putih
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4.8, 2.8, 3.3, 0.05 * Math.PI, 0.88 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Peci hitam rapi
      ctx.fillStyle = '#181a1f';
      ctx.beginPath();
      ctx.moveTo(-10.5, -5.5);
      ctx.lineTo(10.5, -5.5);
      ctx.lineTo(9.2, -14.8);
      ctx.quadraticCurveTo(0, -16.2, -9.2, -14.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(-8.2, -13.8, 16.4, 1.6);
    } else {
      // Rona pipi anime lembut
      ctx.fillStyle = 'rgba(244, 114, 182, 0.36)';
      ctx.beginPath();
      ctx.ellipse(4.6, 2.2, 2.4, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Mata anime ekspresif dengan kilau putih
      ctx.fillStyle = def.id === 'damkar' || def.id === 'ojol' ? '#451a03' : '#18181b';
      ctx.beginPath();
      ctx.ellipse(5.2, -1.0, 1.85, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(5.8, -1.8, 0.75, 0, Math.PI * 2);
      ctx.fill();

      // Alis tipis ekspresif
      ctx.strokeStyle = c.hair || '#27272a';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(3.2, -4.5);
      ctx.quadraticCurveTo(5.5, -5.4, 7.6, -4.2);
      ctx.stroke();

      // Mulut ceria
      if (def.id === 'budi' || def.id === 'ojol') {
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.arc(5.0, 3.2, 2.5, 0, Math.PI * 0.92);
        ctx.closePath();
        ctx.fill();
      } else if (def.id === 'damkar') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(5.0, 3.0, 2.8, 0.05 * Math.PI, 0.88 * Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#9f1239';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(5.0, 2.8, 2.3, 0.12 * Math.PI, 0.82 * Math.PI);
        ctx.stroke();
      }

      // Rambut depan & penutup kepala sesuai masing-masing karakter
      if (def.id === 'budi') {
        // Rambut merah-coral Mbak Eni + poni & jambul ahoge
        ctx.fillStyle = '#df564e';
        ctx.beginPath();
        ctx.arc(-0.5, -1.8, 11.4, Math.PI * 0.78, Math.PI * 2.02);
        ctx.lineTo(9.5, -3);
        ctx.lineTo(6.2, -1.5);
        ctx.lineTo(4.2, -5.5);
        ctx.lineTo(1.2, -1.8);
        ctx.lineTo(-2.5, -5.2);
        ctx.lineTo(-5.5, 5.5);
        ctx.lineTo(-9.5, 4.5);
        ctx.closePath();
        ctx.fill();
        // Jambul ahoge atas
        ctx.beginPath();
        ctx.moveTo(-1, -12.5);
        ctx.quadraticCurveTo(3, -18, 8, -15);
        ctx.quadraticCurveTo(3, -13.5, 1.5, -11.8);
        ctx.closePath();
        ctx.fill();
      } else if (def.id === 'ojol') {
        // Poni coklat mengintip + Helm Ojol hijau-hitam + Kaca Visor bening di atas
        ctx.fillStyle = '#4a332a';
        ctx.beginPath();
        ctx.moveTo(1, -6.5);
        ctx.lineTo(8.5, -5.5);
        ctx.lineTo(5.5, -2.5);
        ctx.lineTo(2.5, -4.8);
        ctx.closePath();
        ctx.fill();

        // Batok helm hijau
        ctx.fillStyle = '#289647';
        ctx.beginPath();
        ctx.arc(-0.8, -1.5, 12.4, Math.PI * 0.68, Math.PI * 1.96);
        ctx.lineTo(9.5, -5.5);
        ctx.lineTo(-2.5, -5.5);
        ctx.lineTo(-3.5, 6.2);
        ctx.lineTo(-8.8, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#14532d';
        ctx.stroke();

        // Strip hitam helm & bantalan pipi hitam + tali dagu
        ctx.fillStyle = '#1f2428';
        ctx.beginPath();
        ctx.arc(-3.5, 1.8, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1f2428';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-2, 6);
        ctx.lineTo(2.5, 9.5);
        ctx.stroke();

        // Visor bening melengkung di dahi helm (sesuai Mbak_Ojol.png)
        ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-2, -4.5);
        ctx.quadraticCurveTo(6, -13.5, 13.5, -5.5);
        ctx.quadraticCurveTo(11.5, -1.8, 8.5, -2.8);
        ctx.quadraticCurveTo(4, -6.2, -2, -4.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (def.id === 'damkar') {
        // Poni rambut coklat spiky + Helm Pemadam Merah bertuliskan DAMKAR
        ctx.fillStyle = '#4e382e';
        ctx.beginPath();
        ctx.moveTo(-7, -4);
        ctx.lineTo(9.2, -4.5);
        ctx.lineTo(6.8, -1.8);
        ctx.lineTo(4.5, -4.2);
        ctx.lineTo(1.8, -1.8);
        ctx.lineTo(-1, -4.2);
        ctx.lineTo(-5.5, 3.5);
        ctx.closePath();
        ctx.fill();

        // Pelindung tengkuk belakang helm
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.moveTo(-11, -4);
        ctx.lineTo(-6, -4);
        ctx.lineTo(-8, 4.5);
        ctx.lineTo(-13, 3.5);
        ctx.closePath();
        ctx.fill();

        // Kubah helm pemadam merah menyala
        ctx.fillStyle = '#d6332c';
        ctx.beginPath();
        ctx.arc(-0.3, -4.2, 11.8, Math.PI * 0.96, Math.PI * 2.02);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#991b1b';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Jambul/sirip pelindung atas & tepi brim helm merah
        ctx.fillStyle = '#b91c1c';
        roundRectPath(ctx, -6, -17.5, 11, 3.8, 1.8);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        roundRectPath(ctx, -13.5, -5.8, 27.5, 3.2, 1.5);
        ctx.fill();

        // Tulisan putih "DAMKAR" pada helm merah
        drawText(ctx, 'DAMKAR', 0.5, -9.2, {
          align: 'center', size: 4.3, weight: 900, color: '#ffffff', font: REV1_THEME.FONT
        });
      } else if (def.id === 'garuda') {
        // Rambut hitam berponi belah anggun + Mahkota Jamang Emas Jawa Srikandi
        ctx.fillStyle = '#1e2028';
        ctx.beginPath();
        ctx.arc(-0.5, -1.5, 11.3, Math.PI * 0.75, Math.PI * 2.02);
        ctx.lineTo(9.2, -2.5);
        ctx.lineTo(5.8, -5.2);
        ctx.lineTo(1.5, -2.2);
        ctx.lineTo(-2.5, -5.5);
        ctx.lineTo(-5.2, 7.5);
        ctx.lineTo(-9.5, 6.5);
        ctx.closePath();
        ctx.fill();

        // Sanggul / ikat kuncir atas dengan cincin emas
        ctx.beginPath();
        ctx.arc(-4.5, -14.5, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = '#1e2028';
        ctx.fill();
        ctx.strokeStyle = '#e5b84b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(-3.5, -12.5, 4.2, Math.PI * 1.1, Math.PI * 1.95);
        ctx.stroke();

        // Mahkota / Jamang Emas berukir khas Srikandi
        ctx.fillStyle = '#e5b84b';
        ctx.beginPath();
        ctx.moveTo(-10.5, -5.2);
        ctx.lineTo(-9.5, -11.5);
        ctx.lineTo(-5.2, -8.8);
        ctx.lineTo(-2.2, -13.5);
        ctx.lineTo(1.8, -9.2);
        ctx.lineTo(5.2, -15.5);
        ctx.lineTo(7.8, -9.5);
        ctx.lineTo(10.8, -11.5);
        ctx.lineTo(10.2, -5.2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Permata putih-emas di puncak depan jamang
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.arc(5.0, -9.2, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  },

  drawCrouch(ctx, def, phase, t) {
    const s = Math.sin(phase * 1.4) * 0.22;
    if (def.id === 'garuda') {
      ctx.save();
      ctx.translate(-4, 18);
      this.drawSelendang(ctx, t, 'CROUCH');
      ctx.restore();
    }
    // Kaki tertekuk rendah agar seluruh karakter masuk di dalam tinggi menunduk (~34-38 px)
    if (def.id !== 'garuda') {
      this.drawLeg(ctx, def, -4, -15, -1.18 + s, true);
      this.drawLeg(ctx, def, 4, -15, -0.96 - s, false);
    } else {
      ctx.save();
      roundRectPath(ctx, -14, -16, 26, 14, 5);
      ctx.fillStyle = '#5c3a21';
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(2, -15);
    ctx.rotate(0.95);
    ctx.translate(0, 26);
    this.drawBackAccessories(ctx, def, phase, t, 'CROUCH');
    this.drawTorsoAndLower(ctx, def, phase, t, true);
    this.drawHead(ctx, def, 1, -59, phase, t);
    this.drawArm(ctx, def, 3, -48, -0.65, false);
    ctx.restore();
  },

  /* Selendang emas-coklat Srikandi melambai dengan dua pita kurva Bezier. */
  drawSelendang(ctx, t, state) {
    const w = Math.sin(t * 8.5) * 5.5;
    ctx.save();
    for (const [dy, col0, col1] of [[0, '#e5b84b', '#b47834'], [6, '#c89246', '#7c4a1d']]) {
      ctx.beginPath();
      ctx.moveTo(-4, -34 + dy * 0.4);
      ctx.bezierCurveTo(-20, -34 + w + dy, -32, -22 - w + dy, -46, -24 + w * 1.3 + dy);
      ctx.bezierCurveTo(-36, -16 - w + dy, -22, -22 + w + dy, -4, -27 + dy * 0.4);
      ctx.closePath();
      const g = ctx.createLinearGradient(-46, -26, -4, -28);
      g.addColorStop(0, col0);
      g.addColorStop(1, col1);
      ctx.fillStyle = g;
      ctx.fill();
    }
    ctx.restore();
  }
};

/* Kait sprite opsional (Bab 4) dengan rantai mipmap progresif (step-down 50%)
   agar downscaling ekstrem (mis. aset 2200px ke kartu mini 106px) bebas gerigi/aliasing. */
const SpriteBank = {
  images: new Map(),
  mips: new Map(),

  buildMipChain(key, img) {
    if (this.mips.has(key) || typeof document === 'undefined' || !img.naturalWidth || !img.naturalHeight) return;
    const levels = [{ source: img, scale: 1 }];
    let prev = img;
    let prevW = img.naturalWidth;
    let prevH = img.naturalHeight;
    let curScale = 1;
    for (let step = 0; step < 3; step++) {
      const nextW = Math.max(1, Math.round(prevW * 0.5));
      const nextH = Math.max(1, Math.round(prevH * 0.5));
      if (nextW < 64 || nextH < 64) break;
      const off = document.createElement('canvas');
      off.width = nextW;
      off.height = nextH;
      const octx = off.getContext('2d');
      if (!octx) break;
      octx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in octx) octx.imageSmoothingQuality = 'high';
      octx.drawImage(prev, 0, 0, prevW, prevH, 0, 0, nextW, nextH);
      curScale *= 0.5;
      levels.push({ source: off, scale: curScale });
      prev = off;
      prevW = nextW;
      prevH = nextH;
    }
    this.mips.set(key, levels);
  },

  register(key, src) {
    if (this.images.has(key)) return;
    const img = new Image();
    img.addEventListener('load', () => this.buildMipChain(key, img));
    img.src = src;
    this.images.set(key, img);
    if (img.complete && img.naturalWidth > 0) this.buildMipChain(key, img);
  },

  get(key) {
    const img = this.images.get(key);
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  },

  /* 100% murni (read-only): memilih level mipmap terdekat >= ukuran piksel fisik tujuan. */
  drawCropped(ctx, key, sx, sy, sw, sh, dx, dy, dw, dh) {
    const img = this.get(key);
    if (!img) return false;
    let chosen = { source: img, scale: 1 };
    const chain = this.mips.get(key);
    if (chain && chain.length > 1) {
      let matrixScale = 1;
      if (typeof ctx.getTransform === 'function') {
        const m = ctx.getTransform();
        matrixScale = Math.max(1, Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));
      }
      const targetPhysW = dw * matrixScale;
      const targetPhysH = dh * matrixScale;
      for (const lvl of chain) {
        if (sw * lvl.scale >= targetPhysW * 1.05 && sh * lvl.scale >= targetPhysH * 1.05) {
          chosen = lvl;
        } else {
          break;
        }
      }
    }
    const s = chosen.scale;
    const prevQuality = ctx.imageSmoothingQuality;
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(chosen.source, sx * s, sy * s, sw * s, sh * s, dx, dy, dw, dh);
    if (prevQuality) ctx.imageSmoothingQuality = prevQuality;
    return true;
  }
};

function drawCharacter(ctx, def, x, y, pose) {
  const sprite = SpriteBank.get('char_' + def.id);
  if (sprite) {
    ctx.drawImage(sprite, x - 32, y - 72, 64, 72);
    return;
  }
  CharacterRenderer.draw(ctx, def, x, y, pose);
}

/* ---------- Rintangan khas jalanan Indonesia ---------- */

function drawPolisiTidur(ctx, o) {
  ctx.save();
  ctx.translate(o.x, o.y + o.height);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(o.width / 2, -o.height * 2, o.width, 0);
  ctx.closePath();
  ctx.fillStyle = '#facc15'; ctx.fill();
  ctx.save(); ctx.clip();                         // belang hitam dipotong oleh bentuk gundukan
  ctx.fillStyle = '#111827';
  for (let i = -20; i < o.width + 20; i += 18) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 9, 0); ctx.lineTo(i + 19, -o.height); ctx.lineTo(i + 10, -o.height); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.lineWidth = 2; ctx.strokeStyle = '#713f12'; ctx.stroke();
  ctx.restore();
}

function drawGalian(ctx, o, t) {
  ctx.save();
  ctx.translate(o.x, o.y);
  // lubang galian di aspal
  ctx.save(); ctx.translate(o.width / 2, o.height + 4); ctx.scale(1, 0.25);
  ctx.beginPath(); ctx.arc(0, 0, o.width * 0.7, 0, Math.PI * 2); ctx.fillStyle = '#1c1917'; ctx.fill(); ctx.restore();
  // pembatas jalan oranye-putih
  ctx.fillStyle = '#334155'; ctx.fillRect(4, 10, 4, o.height - 10); ctx.fillRect(o.width - 8, 10, 4, o.height - 10);
  roundRectPath(ctx, 0, 6, o.width, 16, 3);
  ctx.fillStyle = '#f97316'; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#ffffff';
  for (let i = -10; i < o.width; i += 14) { ctx.beginPath(); ctx.moveTo(i, 22); ctx.lineTo(i + 6, 22); ctx.lineTo(i + 14, 6); ctx.lineTo(i + 8, 6); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  // lampu kedip
  const on = Math.sin(t * 10) > 0;
  ctx.beginPath(); ctx.arc(o.width / 2, 3, 4, 0, Math.PI * 2);
  ctx.fillStyle = on ? '#fde047' : '#78350f'; ctx.fill();
  drawText(ctx, 'GALIAN', o.width / 2, o.height - 7, { align: 'center', size: 10, weight: 900, color: '#fef3c7' });
  ctx.restore();
}

function drawAngkot(ctx, o, t) {
  ctx.save();
  ctx.translate(o.x, o.y);
  const w = o.width, h = o.height;
  // badan
  ctx.beginPath();
  ctx.moveTo(4, h - 8); ctx.lineTo(4, 12); ctx.quadraticCurveTo(4, 2, 16, 2);
  ctx.lineTo(w - 26, 2); ctx.quadraticCurveTo(w - 12, 2, w - 6, 18);
  ctx.lineTo(w - 2, 24); ctx.lineTo(w - 2, h - 8); ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#38bdf8'); g.addColorStop(1, '#0369a1');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#0c4a6e'; ctx.stroke();
  // jendela
  ctx.fillStyle = '#e0f2fe';
  roundRectPath(ctx, 12, 8, 22, 14, 3); ctx.fill();
  roundRectPath(ctx, 38, 8, 22, 14, 3); ctx.fill();
  ctx.beginPath(); ctx.moveTo(64, 8); ctx.lineTo(w - 26, 8); ctx.lineTo(w - 12, 22); ctx.lineTo(64, 22); ctx.closePath(); ctx.fill();
  // strip & trayek
  ctx.fillStyle = '#facc15'; ctx.fillRect(4, 27, w - 6, 4);
  drawText(ctx, '05 KAMPUNG RAMBUTAN', w / 2 - 6, 37, { align: 'center', size: 7, weight: 800, color: '#f8fafc', maxWidth: w - 20 });
  ctx.fillStyle = '#fef08a'; ctx.fillRect(w - 6, 28, 4, 5);       // lampu
  // roda berputar (rotate di pusat roda)
  for (const wx of [20, w - 22]) {
    ctx.save();
    ctx.translate(wx, h - 6);
    ctx.rotate(-t * 14);
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fillStyle = '#111827'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fillStyle = '#9ca3af'; ctx.fill();
    ctx.strokeStyle = '#374151'; ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) { ctx.rotate(Math.PI / 3 * 2); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 8); ctx.stroke(); }
    ctx.restore();
  }
  ctx.restore();
}

/* Kabel listrik menjuntai — harus menunduk. */
function drawKabel(ctx, o, t) {
  ctx.save();
  const cx = o.x + o.width / 2;
  // kabel utama melengkung dari atas layar
  ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(o.x - 80, o.y - 40);
  ctx.quadraticCurveTo(cx, o.y + 30, o.x + o.width + 80, o.y - 40);
  ctx.stroke();
  // ujung kabel putus menjuntai, berayun (rotate di titik gantung)
  ctx.save();
  ctx.translate(cx, o.y - 4);
  ctx.rotate(Math.sin(t * 3 + o.x * 0.01) * 0.12);
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-10, o.height * 0.35, 12, o.height * 0.6, 0, o.height - 14);
  ctx.stroke();
  // percikan listrik (poligon zig-zag acak-deterministik)
  ctx.translate(0, o.height - 12);
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + t * 5;
    const r = i % 2 === 0 ? 12 + Math.sin(t * 30 + i) * 3 : 4;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // papan BAHAYA
  roundRectPath(ctx, o.x - 4, o.y + 18, o.width + 8, 18, 3);
  ctx.fillStyle = '#dc2626'; ctx.fill();
  drawText(ctx, 'AWAS LISTRIK', cx, o.y + 27, { align: 'center', size: 10, weight: 900 });
  ctx.restore();
}

/* Spanduk/jemuran batik rendah — harus menunduk. */
function drawSpanduk(ctx, o, t) {
  ctx.save();
  ctx.strokeStyle = '#78350f'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(o.x - 14, o.y - 120); ctx.lineTo(o.x - 14, CONFIG.GROUND_Y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(o.x + o.width + 14, o.y - 120); ctx.lineTo(o.x + o.width + 14, CONFIG.GROUND_Y); ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = '#e7e5e4';
  ctx.beginPath(); ctx.moveTo(o.x - 14, o.y + 2); ctx.lineTo(o.x + o.width + 14, o.y + 2); ctx.stroke();
  // kain bergoyang (skew dengan transform)
  ctx.save();
  ctx.translate(o.x, o.y + 2);
  ctx.transform(1, 0, Math.sin(t * 2.5) * 0.08, 1, 0, 0);
  roundRectPath(ctx, 0, 0, o.width, o.height - 2, 4);
  ctx.fillStyle = '#b45309'; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2;
  for (let i = -o.height; i < o.width; i += 12) {
    ctx.beginPath(); ctx.moveTo(i, o.height); ctx.quadraticCurveTo(i + 10, o.height / 2, i + o.height, 0); ctx.stroke();
  }
  ctx.restore();
  drawText(ctx, 'DIRGAHAYU RI', o.width / 2, o.height / 2, { align: 'center', size: 11, weight: 900, color: '#fff', stroke: '#7c2d12', strokeWidth: 3 });
  ctx.restore();
  ctx.restore();
}

/* Nampan Makan Bergizi Gratis (power-up & quest MBG). */
function drawMbgTray(ctx, x, y, s = 1, fresh = true, t = 0) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  roundRectPath(ctx, -28, -18, 56, 36, 7);
  ctx.fillStyle = '#cbd5e1'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#64748b'; ctx.stroke();
  const cells = [
    { x: -24, y: -14, w: 24, h: 28, c: fresh ? '#ffffff' : '#d9e3c4' },   // nasi
    { x: 2, y: -14, w: 22, h: 12, c: fresh ? '#16a34a' : '#556b2f' },     // sayur
    { x: 2, y: 0, w: 10, h: 14, c: fresh ? '#b45309' : '#5b4a2f' },       // lauk
    { x: 14, y: 0, w: 10, h: 14, c: fresh ? '#f97316' : '#7c7a3a' }       // buah
  ];
  for (const k of cells) { roundRectPath(ctx, k.x, k.y, k.w, k.h, 3); ctx.fillStyle = k.c; ctx.fill(); }
  if (fresh) {
    // uap hangat
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const ox = -16 + i * 14, ph = t * 4 + i;
      ctx.beginPath(); ctx.moveTo(ox, -20);
      ctx.bezierCurveTo(ox + 5 * Math.sin(ph), -28, ox - 5 * Math.sin(ph), -34, ox, -42);
      ctx.stroke();
    }
  } else {
    // bau & lalat
    ctx.strokeStyle = 'rgba(132,204,22,0.85)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const ox = -16 + i * 14;
      ctx.beginPath(); ctx.moveTo(ox, -20);
      for (let k = 1; k <= 4; k++) ctx.lineTo(ox + (k % 2 ? 4 : -4), -20 - k * 5);
      ctx.stroke();
    }
    ctx.fillStyle = '#111827';
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + i * 2.1;
      ctx.beginPath(); ctx.arc(Math.cos(a) * 18, -26 + Math.sin(a * 1.3) * 8, 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

/* Barang Koperasi Desa. */
function drawGrocery(ctx, kind, x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.lineWidth = 2;
  switch (kind) {
    case 'beras':
      ctx.beginPath(); ctx.moveTo(-18, 22); ctx.lineTo(-16, -14); ctx.quadraticCurveTo(0, -24, 16, -14); ctx.lineTo(18, 22); ctx.closePath();
      ctx.fillStyle = '#f5f5f4'; ctx.fill(); ctx.strokeStyle = '#a8a29e'; ctx.stroke();
      ctx.fillStyle = '#16a34a'; ctx.fillRect(-12, -2, 24, 12);
      drawText(ctx, 'BERAS', 0, 4, { align: 'center', size: 8, weight: 900 });
      break;
    case 'minyak':
      roundRectPath(ctx, -10, -10, 20, 32, 5); ctx.fillStyle = 'rgba(250,204,21,0.9)'; ctx.fill(); ctx.strokeStyle = '#a16207'; ctx.stroke();
      ctx.fillStyle = '#dc2626'; ctx.fillRect(-5, -20, 10, 10);
      ctx.fillStyle = '#fff'; ctx.fillRect(-10, 2, 20, 9);
      drawText(ctx, 'MINYAK', 0, 7, { align: 'center', size: 6, weight: 900, color: '#a16207' });
      break;
    case 'telur':
      roundRectPath(ctx, -22, 4, 44, 16, 3); ctx.fillStyle = '#a8a29e'; ctx.fill();
      ctx.fillStyle = '#fde7c8';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(-14 + i * 14, 0, 6, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#d6b48a'; ctx.stroke(); }
      break;
    case 'gula':
      roundRectPath(ctx, -15, -16, 30, 36, 4); ctx.fillStyle = '#e0f2fe'; ctx.fill(); ctx.strokeStyle = '#0284c7'; ctx.stroke();
      ctx.fillStyle = '#0284c7'; ctx.fillRect(-15, -4, 30, 12);
      drawText(ctx, 'GULA', 0, 2, { align: 'center', size: 8, weight: 900 });
      break;
    case 'lpg':
      roundRectPath(ctx, -14, -12, 28, 34, 12); ctx.fillStyle = '#84cc16'; ctx.fill(); ctx.strokeStyle = '#3f6212'; ctx.stroke();
      ctx.fillStyle = '#3f6212'; ctx.fillRect(-5, -20, 10, 8);
      drawText(ctx, '3 kg', 0, 6, { align: 'center', size: 9, weight: 900, color: '#1a2e05' });
      break;
    case 'sabun':
      roundRectPath(ctx, -18, -8, 36, 22, 8); ctx.fillStyle = '#f9a8d4'; ctx.fill(); ctx.strokeStyle = '#be185d'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (const [bx, by, r] of [[-10, -14, 4], [-2, -19, 3], [6, -15, 5]]) { ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); }
      break;
    case 'deterjen':
      ctx.fillStyle = '#2563eb'; ctx.fillRect(-16, -18, 32, 38); ctx.strokeStyle = '#1e3a8a'; ctx.strokeRect(-16, -18, 32, 38);
      ctx.beginPath(); ctx.arc(0, 2, 10, 0, Math.PI * 2); ctx.fillStyle = '#facc15'; ctx.fill();
      drawText(ctx, 'CUCI', 0, 2, { align: 'center', size: 7, weight: 900, color: '#1e3a8a' });
      break;
    case 'korek':
      roundRectPath(ctx, -16, -10, 32, 22, 3); ctx.fillStyle = '#ef4444'; ctx.fill(); ctx.strokeStyle = '#7f1d1d'; ctx.stroke();
      drawText(ctx, 'KOREK', 0, 1, { align: 'center', size: 7, weight: 900 });
      break;
    default: break;
  }
  ctx.restore();
}

/* Kobaran api — tiga lapis kurva dengan flicker sinus. */
function drawFire(ctx, x, y, size, t, seed = 0) {
  ctx.save();
  ctx.translate(x, y);
  const layers = [['#b91c1c', 1], ['#f97316', 0.72], ['#fde047', 0.42]];
  for (const [color, k] of layers) {
    const h = size * k * (1 + 0.12 * Math.sin(t * 12 + seed));
    const w = size * 0.55 * k;
    const sway = Math.sin(t * 7 + seed) * w * 0.35;
    ctx.beginPath();
    ctx.moveTo(-w, 0);
    ctx.bezierCurveTo(-w, -h * 0.5, sway - w * 0.2, -h * 0.7, sway, -h);
    ctx.bezierCurveTo(sway + w * 0.2, -h * 0.7, w, -h * 0.5, w, 0);
    ctx.quadraticCurveTo(0, h * 0.18, -w, 0);
    ctx.fillStyle = color; ctx.fill();
  }
  ctx.restore();
}

/* Hidangan khas daerah (quest kuliner). */
function drawDish(ctx, kind, x, y, s = 1, t = 0) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  const plate = (bowl = false) => {
    ctx.save(); ctx.scale(1, 0.42);
    ctx.beginPath(); ctx.arc(0, 0, 70, 0, Math.PI * 2); ctx.fillStyle = '#f1f5f9'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#94a3b8'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.strokeStyle = '#cbd5e1'; ctx.stroke();
    ctx.restore();
    if (bowl) {
      ctx.beginPath(); ctx.ellipse(0, -8, 48, 16, 0, 0, Math.PI); ctx.lineTo(-48, -8);
      ctx.fillStyle = '#e2e8f0'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-48, -8); ctx.quadraticCurveTo(0, 50, 48, -8); ctx.fillStyle = '#cbd5e1'; ctx.fill();
    }
  };
  switch (kind) {
    case 'rendang':
      plate();
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05, r = 22;
        ctx.save(); ctx.translate(Math.cos(a) * r, Math.sin(a) * r * 0.4 - 6); ctx.rotate(a);
        roundRectPath(ctx, -12, -8, 24, 16, 6); ctx.fillStyle = '#4a2511'; ctx.fill();
        ctx.fillStyle = '#7c3a12'; ctx.fillRect(-8, -5, 10, 3); ctx.restore();
      }
      ctx.fillStyle = '#9a3412'; ctx.beginPath(); ctx.arc(0, -6, 6, 0, Math.PI * 2); ctx.fill();
      break;
    case 'pempek':
      plate();
      for (const [px, py] of [[-26, -4], [0, -10], [24, -2]]) {
        ctx.beginPath(); ctx.ellipse(px, py, 16, 10, 0.2, 0, Math.PI * 2); ctx.fillStyle = '#d6a456'; ctx.fill();
        ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2; ctx.stroke();
      }
      ctx.beginPath(); ctx.ellipse(40, 14, 16, 7, 0, 0, Math.PI * 2); ctx.fillStyle = '#3f1d0b'; ctx.fill(); // cuko
      break;
    case 'gudeg':
      plate();
      ctx.beginPath(); ctx.ellipse(-12, -4, 30, 13, 0, 0, Math.PI * 2); ctx.fillStyle = '#7c2d12'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(-20, -6, 10, 5, 0, 0, Math.PI * 2); ctx.fillStyle = '#9a3412'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(24, -4, 13, 10, 0, 0, Math.PI * 2); ctx.fillStyle = '#92400e'; ctx.fill();   // telur pindang
      ctx.beginPath(); ctx.ellipse(24, -4, 6, 5, 0, 0, Math.PI * 2); ctx.fillStyle = '#facc15'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(-2, 14, 26, 6, 0, 0, Math.PI * 2); ctx.fillStyle = '#f5f5f4'; ctx.fill();    // areh
      break;
    case 'satelilit':
      plate();
      for (let i = -1; i <= 1; i++) {
        ctx.save(); ctx.translate(i * 22, 0); ctx.rotate(-0.5);
        ctx.fillStyle = '#65a30d'; ctx.fillRect(-2, -40, 4, 70);                 // batang serai
        roundRectPath(ctx, -8, -26, 16, 34, 7); ctx.fillStyle = '#c2410c'; ctx.fill();
        ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 1.5;
        for (let k = -20; k < 8; k += 6) { ctx.beginPath(); ctx.moveTo(-8, k); ctx.lineTo(8, k + 3); ctx.stroke(); }
        ctx.restore();
      }
      break;
    case 'keraktelor':
      plate();
      ctx.beginPath(); ctx.ellipse(0, -4, 46, 18, 0, 0, Math.PI * 2); ctx.fillStyle = '#ca8a04'; ctx.fill();
      ctx.strokeStyle = '#854d0e'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      for (let i = 0; i < 26; i++) { const a = i * 2.4, r = (i % 7) * 5.5; ctx.fillRect(Math.cos(a) * r, Math.sin(a) * r * 0.38 - 4, 3, 2); }
      ctx.fillStyle = '#7c2d12';
      for (let i = 0; i < 10; i++) { const a = i * 1.9, r = 8 + (i % 4) * 8; ctx.beginPath(); ctx.arc(Math.cos(a) * r, Math.sin(a) * r * 0.38 - 4, 2, 0, Math.PI * 2); ctx.fill(); }
      break;
    case 'papeda':
      plate();
      ctx.beginPath(); ctx.ellipse(-22, -8, 26, 13, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(241,245,249,0.95)'; ctx.fill();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(28, -4, 26, 12, 0, 0, Math.PI * 2); ctx.fillStyle = '#eab308'; ctx.fill();   // kuah kuning
      ctx.beginPath(); ctx.ellipse(28, -6, 14, 6, 0, 0, Math.PI * 2); ctx.fillStyle = '#e2e8f0'; ctx.fill();    // ikan
      ctx.fillStyle = '#16a34a'; ctx.fillRect(18, -10, 4, 3); ctx.fillRect(34, -2, 4, 3);
      break;
    case 'coto':
      plate(true);
      ctx.beginPath(); ctx.ellipse(0, -8, 44, 13, 0, 0, Math.PI * 2); ctx.fillStyle = '#78350f'; ctx.fill();
      ctx.fillStyle = '#a16207';
      for (let i = 0; i < 7; i++) { const a = i * 0.9; ctx.fillRect(Math.cos(a) * 26 - 4, Math.sin(a) * 7 - 10, 9, 5); }
      ctx.fillStyle = '#16a34a';
      for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3; ctx.beginPath(); ctx.arc(Math.cos(a) * 30, Math.sin(a) * 8 - 8, 2, 0, Math.PI * 2); ctx.fill(); }
      break;
    default: break;
  }
  // uap
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const ox = -18 + i * 18, ph = t * 3 + i * 1.7;
    ctx.beginPath(); ctx.moveTo(ox, -26);
    ctx.bezierCurveTo(ox + 6 * Math.sin(ph), -38, ox - 6 * Math.sin(ph), -46, ox, -58);
    ctx.stroke();
  }
  ctx.restore();
}

/* Gerobak/kios Kopdes kecil (latar & ikon menu). */
function drawKioskIcon(ctx, x, y, s, t) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#92400e'; ctx.fillRect(-30, -10, 60, 34);
  ctx.fillStyle = '#fef3c7'; ctx.fillRect(-24, -4, 48, 18);
  for (let i = 0; i < 6; i++) {
    ctx.beginPath(); ctx.moveTo(-36 + i * 12, -10); ctx.lineTo(-30 + i * 12, -26); ctx.lineTo(-24 + i * 12, -10); ctx.closePath();
    ctx.fillStyle = i % 2 ? '#f8fafc' : '#16a34a'; ctx.fill();
  }
  drawText(ctx, 'KOPDES', 0, 5, { align: 'center', size: 9, weight: 900, color: '#14532d' });
  ctx.restore();
}

/* ---------- Komponen UI & Media Latar Revisi 1 (Lobby, About, Menu) ---------- */

const LobbyBackgroundMedia = {
  initialized: false,
  video: null,
  videoFailed: false,
  lastPlayAttempt: 0,

  init() {
    if (this.initialized) return;
    this.initialized = true;

    if (typeof Image !== 'undefined') {
      SpriteBank.register('lobby_bg_jpg', 'assets/background_lobby.jpg');
      SpriteBank.register('logo_wni', 'assets/logo.png');
      SpriteBank.register('banner_damkar', 'assets/character_banner/mas_damkar_banner.png');
      for (const ch of CHARACTER_CATALOG) {
        if (ch.bannerKey && ch.bannerSrc) SpriteBank.register(ch.bannerKey, ch.bannerSrc);
      }
    }

    if (typeof document !== 'undefined' && document.fonts && typeof document.fonts.load === 'function') {
      try {
        document.fonts.load('800 48px "Montserrat"').catch(() => {});
        document.fonts.load('700 24px "Montserrat"').catch(() => {});
        document.fonts.load('600 16px "Montserrat"').catch(() => {});
      } catch (e) { /* abaikan bila Font Loading API tidak tersedia */ }
    }

    if (!TEST_MODE && typeof document !== 'undefined' && document.body) {
      try {
        const v = document.createElement('video');
        v.muted = true;
        v.defaultMuted = true;
        v.loop = true;
        v.playsInline = true;
        v.preload = 'auto';
        v.tabIndex = -1;
        v.setAttribute('muted', '');
        v.setAttribute('playsinline', '');
        v.setAttribute('loop', '');
        v.setAttribute('aria-hidden', 'true');
        /* Elemen 1x1 transparan di belakang kanvas agar dekoder video 60fps tidak di-throttle browser. */
        v.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;z-index:-1;';
        v.addEventListener('error', () => { this.videoFailed = true; });
        v.src = 'assets/background_lobby.mp4';
        document.body.appendChild(v);
        this.video = v;
      } catch (e) {
        this.videoFailed = true;
      }
    }
  },

  syncPlayback(shouldPlay, nowSec = 0) {
    this.init();
    const v = this.video;
    if (!v || this.videoFailed) return;
    v.muted = true;
    if (shouldPlay) {
      if (v.paused && (nowSec === 0 || nowSec - this.lastPlayAttempt >= 0.5)) {
        this.lastPlayAttempt = nowSec;
        try {
          const p = v.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (e) { /* abaikan blokir sementara */ }
      }
    } else if (!v.paused) {
      try { v.pause(); } catch (e) { /* abaikan */ }
    }
  },

  drawCover(ctx, source, sw, sh) {
    const scale = Math.max(CONFIG.W / sw, CONFIG.H / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = (CONFIG.W - dw) / 2;
    const dy = (CONFIG.H - dh) / 2;
    ctx.drawImage(source, dx, dy, dw, dh);
  },

  /* 100% murni (read-only): MP4 looping -> fallback JPG -> fallback gradien langit senja. */
  render(ctx) {
    ctx.save();
    const v = this.video;
    const bgImg = SpriteBank.get('lobby_bg_jpg');
    if (v && !this.videoFailed && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
      this.drawCover(ctx, v, v.videoWidth, v.videoHeight);
    } else if (bgImg) {
      this.drawCover(ctx, bgImg, bgImg.naturalWidth, bgImg.naturalHeight);
    } else {
      const g = ctx.createLinearGradient(0, 0, CONFIG.W, CONFIG.H);
      g.addColorStop(0, '#334155');
      g.addColorStop(0.55, '#7c2d12');
      g.addColorStop(1, '#0f172a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);
    }
    ctx.restore();
  }
};

/* Menggambar logo.png yang dipotong tepat pada area non-transparan (207, 82, 3417, 2008). */
function drawWniLogo(ctx, x, y, w, h) {
  ctx.save();
  const logo = SpriteBank.get('logo_wni');
  if (logo) {
    ctx.drawImage(logo, 207, 82, 3417, 2008, x, y, w, h);
  } else {
    drawText(ctx, 'WNI', x + w * 0.45, y + h * 0.34, {
      align: 'center', size: Math.round(h * 0.44), weight: 900,
      color: REV1_THEME.PRIMARY, stroke: REV1_THEME.LIGHT, strokeWidth: 6, font: REV1_THEME.FONT
    });
    const bx = x + w * 0.3, by = y + h * 0.62, bw = w * 0.68, bh = h * 0.36;
    ctx.fillStyle = REV1_THEME.PRIMARY;
    ctx.fillRect(bx, by, bw, bh);
    drawText(ctx, 'Dash', bx + bw / 2, by + bh / 2 + 1, {
      align: 'center', size: Math.round(bh * 0.72), weight: 800,
      color: REV1_THEME.LIGHT, font: REV1_THEME.FONT
    });
  }
  ctx.restore();
}

/* Tombol kotak persegi tegas Revisi 1 (#ED5757 + teks #FBFAFA berfont Montserrat). */
function drawFlatMenuButton(ctx, btn) {
  const { x, y, width: w, height: h } = btn;
  const hover = !!btn.hover && btn.enabled !== false;
  const scale = hover ? 1.03 : 1;

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(scale, scale);
  ctx.translate(-w / 2, -h / 2);

  if (hover) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
  }
  ctx.fillStyle = btn.color || REV1_THEME.PRIMARY;
  ctx.fillRect(0, 0, w, h);
  ctx.shadowColor = 'transparent';

  if (hover) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = REV1_THEME.LIGHT;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
  }

  const align = btn.align || 'left';
  const padX = btn.padX ?? 14;
  const tx = align === 'center' ? w / 2 : padX;
  if (btn.sub) {
    drawText(ctx, btn.label, tx, h / 2 - 9 + (btn.textOffsetY ?? 0), {
      align,
      size: btn.size ?? 20,
      weight: btn.weight ?? 800,
      color: btn.textColor || REV1_THEME.LIGHT,
      font: REV1_THEME.FONT,
      maxWidth: w - padX * 1.6
    });
    drawText(ctx, btn.sub, tx, h / 2 + 13 + (btn.textOffsetY ?? 0), {
      align,
      size: btn.subSize ?? 11.5,
      weight: btn.subWeight ?? 700,
      color: btn.subColor || 'rgba(251, 250, 250, 0.86)',
      font: REV1_THEME.FONT,
      maxWidth: w - padX * 1.4
    });
  } else {
    drawText(ctx, btn.label, tx, h / 2 + (btn.textOffsetY ?? 1), {
      align,
      size: btn.size ?? 40,
      weight: btn.weight ?? 800,
      color: btn.textColor || REV1_THEME.LIGHT,
      font: REV1_THEME.FONT,
      maxWidth: w - padX * 1.6
    });
  }
  ctx.restore();
}

/* Tombol kembali putih (#FBFAFA) dengan panah kiri merah (#ED5757) di halaman About. */
function drawBackArrowButton(ctx, btn) {
  const { x, y, width: w, height: h } = btn;
  const hover = !!btn.hover;
  const scale = hover ? 1.045 : 1;

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(scale, scale);
  ctx.translate(-w / 2, -h / 2);

  if (hover) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;
  }
  ctx.fillStyle = REV1_THEME.LIGHT;
  ctx.fillRect(0, 0, w, h);
  ctx.shadowColor = 'transparent';

  if (hover) {
    ctx.strokeStyle = REV1_THEME.PRIMARY;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
  }

  const cy = h / 2;
  const leftX = w * 0.23;
  const rightX = w * 0.77;
  const arm = h * 0.27;
  ctx.strokeStyle = REV1_THEME.PRIMARY;
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(rightX, cy);
  ctx.lineTo(leftX, cy);
  ctx.moveTo(leftX + arm, cy - arm);
  ctx.lineTo(leftX, cy);
  ctx.lineTo(leftX + arm, cy + arm);
  ctx.stroke();
  ctx.restore();
}

/* Kotak ikon Gear (⚙) interaktif di pojok kanan atas halaman Menu/Lobby. */
function drawGearBox(ctx, rect, active = false) {
  const { x, y, width: w, height: h } = rect;
  const hover = !!rect.hover;
  const scale = (hover || active) ? 1.045 : 1;

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(scale, scale);

  if (hover || active) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.30)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;
  }
  ctx.fillStyle = REV1_THEME.PRIMARY;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.shadowColor = 'transparent';

  if (hover) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(-w / 2, -h / 2, w, h);
  }
  if (hover || active) {
    ctx.strokeStyle = REV1_THEME.LIGHT;
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);
  }

  ctx.rotate(active ? Math.PI / 8 : (hover ? Math.PI / 16 : 0));
  ctx.fillStyle = REV1_THEME.LIGHT;
  const teeth = 8;
  for (let i = 0; i < teeth; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / teeth);
    roundRectPath(ctx, -3.4, -18, 6.8, 7, 1.8);
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = REV1_THEME.PRIMARY;
  ctx.beginPath();
  ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* Saklar toggle ON/OFF datar untuk panel Settings. */
function drawSettingsToggle(ctx, btn, isOn) {
  const { x, y, width: w, height: h } = btn;
  const hover = !!btn.hover;
  const r = h / 2;

  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = isOn ? REV1_THEME.JUMP_BAR : REV1_THEME.DISABLED_BTN;
  ctx.fill();
  if (hover) {
    ctx.strokeStyle = REV1_THEME.DARK_TEXT;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  const knobR = r - 4;
  const knobX = isOn ? x + w - r : x + r;
  ctx.beginPath();
  ctx.arc(knobX, y + r, knobR, 0, Math.PI * 2);
  ctx.fillStyle = REV1_THEME.LIGHT;
  ctx.fill();

  drawText(ctx, isOn ? 'ON' : 'OFF', isOn ? x + (w - h) * 0.5 + 4 : x + h + (w - h) * 0.5 - 4, y + r + 0.5, {
    align: 'center',
    size: 12,
    weight: 800,
    color: REV1_THEME.LIGHT,
    font: REV1_THEME.FONT
  });
  ctx.restore();
}

/* Panel modal Settings di halaman Menu/Lobby (Audio, Debug, Control, About). */
function drawSettingsModal(ctx, ui, state) {
  const { panel, closeBtn, audioToggleBtn, audioSliderRect, debugToggleBtn, aboutBtn, dismissBtn } = ui;
  const { muted, volume, debug, sliderHover, draggingVolume } = state;
  const effVol = muted ? 0 : clamp(volume ?? 1, 0, 1);

  ctx.save();
  // Latar belakang gelap semi-transparan
  ctx.fillStyle = 'rgba(22, 24, 33, 0.58)';
  ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);

  // Bayangan & badan panel utama
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = REV1_THEME.LIGHT;
  ctx.fillRect(panel.x, panel.y, panel.width, panel.height);
  ctx.restore();

  // Header merah "Settings" + tombol tutup (×)
  const headerH = 54;
  ctx.fillStyle = REV1_THEME.PRIMARY;
  ctx.fillRect(panel.x, panel.y, panel.width, headerH);
  drawText(ctx, 'Settings', panel.x + 24, panel.y + headerH / 2 + 1, {
    size: 26, weight: 800, color: REV1_THEME.LIGHT, font: REV1_THEME.FONT
  });

  // Tombol close × di kanan atas header
  ctx.save();
  if (closeBtn.hover) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(closeBtn.x, closeBtn.y, closeBtn.width, closeBtn.height);
  }
  const cx = closeBtn.x + closeBtn.width / 2;
  const cy = closeBtn.y + closeBtn.height / 2;
  const arm = 8;
  ctx.strokeStyle = REV1_THEME.LIGHT;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - arm, cy - arm);
  ctx.lineTo(cx + arm, cy + arm);
  ctx.moveTo(cx + arm, cy - arm);
  ctx.lineTo(cx - arm, cy + arm);
  ctx.stroke();
  ctx.restore();

  const innerX = panel.x + 24;
  const innerW = panel.width - 48;

  // 1. Baris pengaturan Audio (Slider Volume + Toggle ON/OFF)
  const audioY = panel.y + 68;
  const rowH = 54;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(innerX, audioY, innerW, rowH);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.strokeRect(innerX + 0.5, audioY + 0.5, innerW - 1, rowH - 1);

  drawText(ctx, 'Audio', innerX + 16, audioY + 19, {
    size: 17, weight: 800, color: REV1_THEME.DARK_TEXT, font: REV1_THEME.FONT
  });
  const audioStatus = muted ? 'Nonaktif (Muted)' : `Aktif · ${Math.round(effVol * 100)}%`;
  drawText(ctx, audioStatus, innerX + 16, audioY + 38, {
    size: 11, weight: 600, color: muted ? '#94A3B8' : '#475569', font: REV1_THEME.FONT, maxWidth: 168
  });

  // Slider volume
  const sl = audioSliderRect;
  const trackH = 8;
  const trackY = sl.y + (sl.height - trackH) / 2;
  roundRectPath(ctx, sl.x, trackY, sl.width, trackH, trackH / 2);
  ctx.fillStyle = '#CBD5E1';
  ctx.fill();
  const fillW = sl.width * effVol;
  if (fillW > 0) {
    roundRectPath(ctx, sl.x, trackY, Math.max(trackH, fillW), trackH, trackH / 2);
    ctx.fillStyle = muted ? REV1_THEME.DISABLED_BTN : REV1_THEME.PRIMARY;
    ctx.fill();
  }
  const knobX = sl.x + sl.width * effVol;
  const knobY = sl.y + sl.height / 2;
  ctx.beginPath();
  ctx.arc(knobX, knobY, (sliderHover || draggingVolume) ? 9.5 : 8, 0, Math.PI * 2);
  ctx.fillStyle = REV1_THEME.LIGHT;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = muted ? '#94A3B8' : REV1_THEME.PRIMARY;
  ctx.stroke();

  drawSettingsToggle(ctx, audioToggleBtn, !muted);

  // 2. Baris pengaturan Debug (Toggle visual debug overlay)
  const debugY = audioY + rowH + 10;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(innerX, debugY, innerW, rowH);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.strokeRect(innerX + 0.5, debugY + 0.5, innerW - 1, rowH - 1);

  drawText(ctx, 'Debug', innerX + 16, debugY + 19, {
    size: 17, weight: 800, color: REV1_THEME.DARK_TEXT, font: REV1_THEME.FONT
  });
  drawText(ctx, 'Tampilkan visual debug: hitbox, FPS & info (F1)', innerX + 16, debugY + 38, {
    size: 11, weight: 600, color: '#475569', font: REV1_THEME.FONT, maxWidth: 368
  });
  drawSettingsToggle(ctx, debugToggleBtn, !!debug);

  // 3. Kartu keterangan Control
  const ctrlY = debugY + rowH + 10;
  const ctrlH = 132;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(innerX, ctrlY, innerW, ctrlH);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.strokeRect(innerX + 0.5, ctrlY + 0.5, innerW - 1, ctrlH - 1);

  drawText(ctx, 'Control', innerX + 16, ctrlY + 19, {
    size: 17, weight: 800, color: REV1_THEME.DARK_TEXT, font: REV1_THEME.FONT
  });
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX + 16, ctrlY + 33.5);
  ctx.lineTo(innerX + innerW - 16, ctrlY + 33.5);
  ctx.stroke();

  const leftControls = [
    ['Spasi / ↑ / W', 'Lompat'],
    ['↓ / S', 'Menunduk / Turun'],
    ['P / Esc', 'Jeda / Kembali']
  ];
  const rightControls = [
    ['M', 'Mute / Unmute'],
    ['F1', 'Visual Debug'],
    ['Klik / Tap', 'Lompat & Quest']
  ];

  const drawControlCol = (items, colX, badgeW, descMaxW) => {
    items.forEach(([keyLabel, desc], idx) => {
      const ry = ctrlY + 51 + idx * 29;
      roundRectPath(ctx, colX, ry - 10.5, badgeW, 21, 5);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      drawText(ctx, keyLabel, colX + badgeW / 2, ry + 0.5, {
        align: 'center', size: 10.5, weight: 800, color: '#1E293B', font: REV1_THEME.FONT, maxWidth: badgeW - 8
      });
      drawText(ctx, desc, colX + badgeW + 9, ry + 0.5, {
        size: 12, weight: 600, color: '#334155', font: REV1_THEME.FONT, maxWidth: descMaxW
      });
    });
  };
  drawControlCol(leftControls, innerX + 16, 98, 126);
  drawControlCol(rightControls, innerX + 258, 86, 146);

  // 4. Tombol About & Close
  drawFlatMenuButton(ctx, aboutBtn);
  drawFlatMenuButton(ctx, dismissBtn);
  ctx.restore();
}

/* Bintang 5 sudut membulat untuk indikator rarity pada banner Gacha. */
function drawSoftStar(ctx, cx, cy, outerR, innerR, color) {
  ctx.save();
  starPath(ctx, cx, cy, 5, outerR, innerR);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.4;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/* Kartu banner Gacha di halaman Menu (Halaman 3 Referensi: Mas Damkar Epic). */
function drawGachaBannerButton(ctx, btn, t = 0) {
  const { x, y, width: w, height: h } = btn;
  const hover = !!btn.hover;
  const scale = hover ? 1.022 : 1;
  const ribbonW = 213;
  const ribbonH = 35;
  const ribbonX = w - ribbonW;
  const ribbonY = h - ribbonH;

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(scale, scale);
  ctx.translate(-w / 2, -h / 2);

  if (hover) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
  }
  ctx.fillStyle = REV1_THEME.PRIMARY;
  ctx.fillRect(0, 0, w, h);
  ctx.shadowColor = 'transparent';

  if (hover) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, 0, w, h);
  }

  // Teks kiri: Gacha, Epic, dan 5 bintang (3 ungu Epic + 2 putih sesuai referensi)
  drawText(ctx, 'Gacha', 15, 38, {
    size: 44, weight: 800, color: REV1_THEME.LIGHT, font: REV1_THEME.FONT
  });
  drawText(ctx, 'Epic', 16, 93, {
    size: 17, weight: 800, color: REV1_THEME.LIGHT, font: REV1_THEME.FONT
  });
  for (let i = 0; i < 5; i++) {
    const starCol = i < 3 ? REV1_THEME.RARITY.Epic : REV1_THEME.LIGHT;
    drawSoftStar(ctx, 25 + i * 24, 118, 7.6, 3.8, starCol);
  }

  // Pita ungu nama karakter di kanan bawah
  ctx.fillStyle = REV1_THEME.RARITY.Epic;
  ctx.fillRect(ribbonX, ribbonY, ribbonW, ribbonH);
  drawText(ctx, 'Mas damkar', ribbonX + ribbonW / 2, ribbonY + ribbonH / 2 + 1, {
    align: 'center', size: 19, weight: 800, color: REV1_THEME.LIGHT, font: REV1_THEME.FONT, maxWidth: ribbonW - 14
  });

  // Outline hover digambar sebelum potret agar tidak memotong/menutupi foto Mas Damkar
  if (hover) {
    ctx.strokeStyle = REV1_THEME.LIGHT;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
  }

  // Potret Mas Damkar menonjol sedikit di atas batas atas kartu & terpotong rapi di atas pita ungu
  ctx.save();
  ctx.beginPath();
  ctx.rect(ribbonX - 10, -34, ribbonW + 20, ribbonY + 34);
  ctx.clip();
  const bannerImg = SpriteBank.get('banner_damkar');
  if (bannerImg) {
    SpriteBank.drawCropped(ctx, 'banner_damkar', 590, 75, 1030, 960, ribbonX + 26, -24, 152, 142);
  } else {
    const damkarDef = getCharacter('damkar');
    CharacterRenderer.draw(ctx, damkarDef, ribbonX + ribbonW / 2, ribbonY + 26, {
      state: 'IDLE', t, scale: 1.55, shadow: false
    });
  }
  ctx.restore();
  ctx.restore();
}

/* ---------- Komponen UI Revisi 2 (Halaman Character & Store) ---------- */

/* Ikon hati datar (tanpa garis tepi gelap) untuk kartu karakter Revisi 2. */
function drawFlatHeart(ctx, x, y, size, filled = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.beginPath();
  ctx.moveTo(0, 7.2);
  ctx.bezierCurveTo(-10.5, -1.2, -10.5, -10.5, -4.8, -10.5);
  ctx.bezierCurveTo(-1.8, -10.5, 0, -7.6, 0, -5.6);
  ctx.bezierCurveTo(0, -7.6, 1.8, -10.5, 4.8, -10.5);
  ctx.bezierCurveTo(10.5, -10.5, 10.5, -1.2, 0, 7.2);
  ctx.closePath();
  ctx.fillStyle = filled ? REV1_THEME.PRIMARY : REV1_THEME.MUTED_TRACK;
  ctx.fill();
  ctx.restore();
}

/* Ikon koin emas datar berlabel "Rp" pada kotak saldo kanan atas Revisi 2. */
function drawFlatRpCoin(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = REV1_THEME.COIN_GOLD;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#DF9E1D';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#EAB32E';
  ctx.stroke();

  drawText(ctx, 'Rp', 0, 0.5, {
    align: 'center', size: Math.round(r * 0.72), weight: 800,
    color: '#A16207', font: REV1_THEME.FONT
  });
  ctx.restore();
}

/* Ikon tiket kupon ungu miring berbintang emas pada kotak kupon kanan atas Revisi 2. */
function drawFlatTicketIcon(ctx, x, y, s = 1, rot = -0.24) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(-19, -11);
  ctx.lineTo(19, -11);
  ctx.lineTo(19, -4);
  ctx.arc(19, 0, 4, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(19, 11);
  ctx.lineTo(-19, 11);
  ctx.lineTo(-19, 4);
  ctx.arc(-19, 0, 4, Math.PI / 2, -Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = REV1_THEME.RARITY.Epic;
  ctx.fill();

  ctx.setLineDash([2.2, 2.2]);
  ctx.beginPath();
  ctx.moveTo(8, -9);
  ctx.lineTo(8, 9);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.stroke();
  ctx.setLineDash([]);

  drawSoftStar(ctx, -4, 0, 5.5, 2.7, REV1_THEME.COIN_GOLD);
  ctx.restore();
}

/* Header merah + tombol panah kembali + kotak saldo Rp & Kupon putih (Halaman Character, Store, & Gacha). */
function renderRev2Header(ctx, title, storage, backBtn, headerWidth = 458) {
  ctx.save();
  ctx.fillStyle = REV1_THEME.DARK_BG;
  ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);

  // Blok merah judul di kiri atas
  ctx.fillStyle = REV1_THEME.PRIMARY;
  ctx.fillRect(35, 26, headerWidth, 74);

  // Kotak putih saldo Rp & Kupon di kanan atas
  ctx.fillStyle = REV1_THEME.LIGHT;
  ctx.fillRect(617, 32, 168, 43);
  ctx.fillRect(794, 32, 132, 43);
  ctx.restore();

  if (backBtn) drawBackArrowButton(ctx, backBtn);

  drawText(ctx, title, 142, 64, {
    size: 44, weight: 800, color: REV1_THEME.LIGHT, font: REV1_THEME.FONT, maxWidth: headerWidth - 118
  });

  drawFlatRpCoin(ctx, 643, 53.5, 16);
  drawText(ctx, formatCommaNumber(storage.rp), 669, 54.5, {
    size: 21, weight: 800, color: REV1_THEME.COIN_GOLD, font: REV1_THEME.FONT, maxWidth: 108
  });

  drawFlatTicketIcon(ctx, 825, 53.5, 0.9, -0.24);
  drawText(ctx, String(storage.tickets), 856, 54.5, {
    size: 21, weight: 800, color: REV1_THEME.RARITY.Epic, font: REV1_THEME.FONT, maxWidth: 62
  });
}

/* Kartu vertikal karakter untuk halaman Character & Store (Revisi 2). */
function drawRev2CharacterCard(ctx, card, c, opts = {}) {
  const { x, y, width: w, height: h } = card;
  const selected = !!opts.selected;
  const hover = !!card.hover;
  const showPrice = !!opts.showPrice;
  const owned = opts.owned !== false;
  const dimPortrait = !!opts.dimPortrait;

  ctx.save();
  if (selected) {
    ctx.fillStyle = REV1_THEME.PRIMARY;
    ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  } else if (hover) {
    ctx.fillStyle = 'rgba(237, 87, 87, 0.65)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  }

  ctx.fillStyle = REV1_THEME.LIGHT;
  ctx.fillRect(x, y, w, h);

  // 1. Area potret karakter setengah badan di bagian atas kartu
  const portraitH = showPrice ? 142 : 155;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, portraitH);
  ctx.clip();

  const bannerImg = c.bannerKey ? SpriteBank.get(c.bannerKey) : null;
  if (dimPortrait) ctx.globalAlpha = 0.48;

  if (bannerImg && c.bannerCrop) {
    const { sx, sy, sw, sh } = c.bannerCrop;
    const scale = Math.max(w / sw, portraitH / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = x + (w - dw) / 2;
    const dy = y + (portraitH - dh) * 0.25;
    SpriteBank.drawCropped(ctx, c.bannerKey, sx, sy, sw, sh, dx, dy, dw, dh);
  } else {
    CharacterRenderer.draw(ctx, c, x + w / 2, y + portraitH - 6, {
      state: 'IDLE', t: opts.t || 0, scale: 1.35, shadow: false
    });
  }

  if (dimPortrait) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(22, 24, 33, 0.22)';
    ctx.fillRect(x, y, w, portraitH);
  }
  ctx.restore();

  // 2. Pita warna rarity penuh lebar kartu + nama karakter
  const ribbonY = y + portraitH;
  const ribbonH = showPrice ? 26 : 27;
  const rarityCol = REV1_THEME.RARITY[c.rarity] || REV1_THEME.RARITY.Common;
  ctx.fillStyle = rarityCol;
  ctx.fillRect(x, ribbonY, w, ribbonH);
  drawText(ctx, c.name, x + 9, ribbonY + ribbonH / 2 + 0.5, {
    size: showPrice ? 15.5 : 16.5, weight: 800, color: REV1_THEME.LIGHT,
    font: REV1_THEME.FONT, maxWidth: w - 16
  });

  // 3. Deretan 5 bintang rarity
  const starY = ribbonY + ribbonH + (showPrice ? 14 : 16);
  const starFill = REV1_THEME.STAR_COLOR[c.rarity] || rarityCol;
  const starCount = c.stars ?? 1;
  const starR = showPrice ? 6.2 : 6.8;
  const starStep = showPrice ? 20.5 : 22;
  for (let s = 0; s < 5; s++) {
    drawSoftStar(ctx, x + 16 + s * starStep, starY, starR, starR * 0.5, s < starCount ? starFill : REV1_THEME.MUTED_TRACK);
  }

  // 4. Stat bar Speed & Jump
  const padX = 11;
  const barW = w - padX * 2;
  const barH = showPrice ? 6.5 : 7;

  const speedLabelY = starY + (showPrice ? 19 : 21);
  drawText(ctx, `Speed ${Math.round(c.speedMult * 100)}%`, x + padX, speedLabelY, {
    size: 9.5, weight: 700, color: REV1_THEME.SPEED_BAR, font: REV1_THEME.FONT
  });
  const speedBarY = speedLabelY + 7;
  roundRectPath(ctx, x + padX, speedBarY, barW, barH, barH / 2);
  ctx.fillStyle = REV1_THEME.MUTED_TRACK;
  ctx.fill();
  const speedRatio = clamp((c.speedMult - 0.8) / 0.45, 0.12, 1);
  roundRectPath(ctx, x + padX, speedBarY, barW * speedRatio, barH, barH / 2);
  ctx.fillStyle = REV1_THEME.SPEED_BAR;
  ctx.fill();

  const jumpLabelY = speedBarY + (showPrice ? 16 : 18);
  drawText(ctx, `Jump ${c.jumpVel}`, x + padX, jumpLabelY, {
    size: 9.5, weight: 700, color: REV1_THEME.JUMP_BAR, font: REV1_THEME.FONT
  });
  const jumpBarY = jumpLabelY + 7;
  roundRectPath(ctx, x + padX, jumpBarY, barW, barH, barH / 2);
  ctx.fillStyle = REV1_THEME.MUTED_TRACK;
  ctx.fill();
  const jumpRatio = clamp((c.jumpVel - 580) / 160, 0.12, 1);
  roundRectPath(ctx, x + padX, jumpBarY, barW * jumpRatio, barH, barH / 2);
  ctx.fillStyle = REV1_THEME.JUMP_BAR;
  ctx.fill();

  // 5. Deretan 4 hati nyawa awal (4 penuh untuk Pakdhe Yono & Srikandi, 3+1 untuk lainnya)
  const heartY = jumpBarY + (showPrice ? 23 : 26);
  const heartSize = showPrice ? 15.5 : 16.5;
  const heartStep = showPrice ? 23.5 : 25.5;
  for (let hIdx = 0; hIdx < 4; hIdx++) {
    drawFlatHeart(ctx, x + 20 + hIdx * heartStep, heartY, heartSize, hIdx < c.maxLives);
  }

  // 6. Baris harga / status Owned di bagian bawah kartu khusus Store
  if (showPrice) {
    const priceY = y + h - 20;
    if (owned) {
      drawText(ctx, 'Owned', x + w / 2, priceY, {
        align: 'center', size: 17, weight: 800, color: REV1_THEME.RARITY.Common,
        font: REV1_THEME.FONT, maxWidth: w - 16
      });
    } else {
      drawText(ctx, formatRpComma(c.price), x + w / 2, priceY, {
        align: 'center', size: 17, weight: 800, color: REV1_THEME.COIN_GOLD,
        font: REV1_THEME.FONT, maxWidth: w - 14
      });
    }
  }

  ctx.restore();
}


/* ---------- Komponen UI & Animasi Sinematik Revisi 3 (Halaman Gacha) ---------- */

/* Bintang kilau 4 sudut (✦) khas animasi summon video referensi Revisi 3. */
function drawFourPointStar(ctx, cx, cy, outerR, innerR, color, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/* Kartu banner mini horizontal di kolom kiri Gacha (Revisi 3 PDF: Srikandi 10, Mas Damkar 5, Pakdhe Yono 5). */
function drawRev3MiniBannerCard(ctx, card, banner, c, opts = {}) {
  const { x, y, width: w, height: h } = card;
  const selected = !!opts.selected;
  const hover = !!card.hover;
  const rarityCol = REV1_THEME.RARITY[c.rarity] || REV1_THEME.RARITY.Epic;
  const starFill = REV1_THEME.STAR_COLOR[c.rarity] || rarityCol;

  ctx.save();
  if (selected) {
    ctx.fillStyle = REV1_THEME.PRIMARY;
    ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  } else if (hover) {
    ctx.fillStyle = 'rgba(237, 87, 87, 0.72)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  }

  // Latar putih kartu
  ctx.fillStyle = REV1_THEME.LIGHT;
  ctx.fillRect(x, y, w, h);

  // Pita bawah rarity digambar lebih dulu agar potret karakter di kiri menumpuk di depannya (sesuai PDF)
  const ribbonH = 22;
  const ribbonY = y + h - ribbonH;
  ctx.fillStyle = rarityCol;
  ctx.fillRect(x, ribbonY, w, ribbonH);

  // Nama karakter rata kanan pada pita bawah
  drawText(ctx, c.name, x + w - 8, ribbonY + ribbonH / 2 + 0.5, {
    align: 'right', size: 12, weight: 800, color: REV1_THEME.LIGHT,
    font: REV1_THEME.FONT, maxWidth: 112
  });

  // Potret karakter di sisi kiri kartu (terpotong rapi mengikuti batas kartu & memakai mipmap tajam)
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, 132, h);
  ctx.clip();
  const bannerImg = c.bannerKey ? SpriteBank.get(c.bannerKey) : null;
  const crop = banner.showcaseCrop || c.bannerCrop;
  if (bannerImg && crop) {
    const { sx, sy, sw, sh } = crop;
    const dh = h - 4;
    const dw = sw * (dh / sh);
    const dx = x + 66 - dw / 2;
    const dy = y + 4;
    SpriteBank.drawCropped(ctx, c.bannerKey, sx, sy, sw, sh, dx, dy, dw, dh);
  } else {
    CharacterRenderer.draw(ctx, c, x + 64, y + h - 4, {
      state: 'IDLE', t: opts.t || 0, scale: 1.15, shadow: false
    });
  }
  ctx.restore();

  // Badge harga kupon di pojok kiri atas kartu
  drawFlatTicketIcon(ctx, x + 15, y + 13, 0.44, -0.26);
  drawText(ctx, String(banner.cost), x + 26, y + 13.5, {
    size: 12, weight: 800, color: REV1_THEME.RARITY.Epic, font: REV1_THEME.FONT
  });

  // Mini stat bar Speed & Jump di kanan atas kartu
  const statX = x + 141;
  const barW = 64;
  const barH = 4;

  drawText(ctx, `Speed ${Math.round(c.speedMult * 100)}%`, statX, y + 10, {
    size: 6.8, weight: 700, color: REV1_THEME.SPEED_BAR, font: REV1_THEME.FONT
  });
  roundRectPath(ctx, statX, y + 15, barW, barH, barH / 2);
  ctx.fillStyle = REV1_THEME.MUTED_TRACK;
  ctx.fill();
  const speedRatio = clamp((c.speedMult - 0.8) / 0.45, 0.12, 1);
  roundRectPath(ctx, statX, y + 15, barW * speedRatio, barH, barH / 2);
  ctx.fillStyle = REV1_THEME.SPEED_BAR;
  ctx.fill();

  drawText(ctx, `Jump ${c.jumpVel}`, statX, y + 24, {
    size: 6.8, weight: 700, color: REV1_THEME.JUMP_BAR, font: REV1_THEME.FONT
  });
  roundRectPath(ctx, statX, y + 29, barW, barH, barH / 2);
  ctx.fillStyle = REV1_THEME.MUTED_TRACK;
  ctx.fill();
  const jumpRatio = clamp((c.jumpVel - 580) / 160, 0.12, 1);
  roundRectPath(ctx, statX, y + 29, barW * jumpRatio, barH, barH / 2);
  ctx.fillStyle = REV1_THEME.JUMP_BAR;
  ctx.fill();

  // 4 ikon hati kecil di bawah stat bar
  for (let hIdx = 0; hIdx < 4; hIdx++) {
    drawFlatHeart(ctx, x + 170 + hIdx * 10, y + 40, 7.4, hIdx < c.maxLives);
  }

  // 5 bintang kecil tepat di atas pita bawah
  const starCount = c.stars ?? 1;
  for (let s = 0; s < 5; s++) {
    drawSoftStar(ctx, x + 145 + s * 14, ribbonY - 11, 4.5, 2.25, s < starCount ? starFill : REV1_THEME.MUTED_TRACK);
  }

  ctx.restore();
}

/* Kolom putih vertikal daftar 8 hadiah sekunder di tengah halaman Gacha (Revisi 3 PDF). */
function drawRev3PrizeStrip(ctx, rect) {
  const { x, y, width: w, height: h } = rect;
  ctx.save();
  ctx.fillStyle = REV1_THEME.LIGHT;
  ctx.fillRect(x, y, w, h);

  const count = GACHA_PRIZE_LIST.length;
  const padTop = 31;
  const padBot = 28;
  const stepY = count > 1 ? (h - padTop - padBot) / (count - 1) : 0;

  for (let i = 0; i < count; i++) {
    const item = GACHA_PRIZE_LIST[i];
    const rowY = y + padTop + i * stepY;
    if (item.reward.type === 'rp') {
      drawText(ctx, item.label, x + w / 2, rowY, {
        align: 'center', size: 20, weight: 800, color: item.color,
        font: REV1_THEME.FONT, maxWidth: w - 10
      });
    } else {
      const isThreeDigits = item.label.length >= 3;
      const iconX = isThreeDigits ? x + 23 : x + 29;
      const textX = isThreeDigits ? x + 41 : x + 47;
      drawFlatTicketIcon(ctx, iconX, rowY, 0.56, -0.24);
      drawText(ctx, item.label, textX, rowY + 0.5, {
        align: 'left', size: 19, weight: 800, color: item.color,
        font: REV1_THEME.FONT, maxWidth: w - (textX - x) - 4
      });
    }
  }
  ctx.restore();
}

/* Panel utama kanan showcase karakter aktif Gacha (Revisi 3 PDF). */
function drawRev3MainShowcase(ctx, rect, banner, c, t = 0) {
  const { x, y, width: w, height: h } = rect;
  const rarityCol = REV1_THEME.RARITY[c.rarity] || REV1_THEME.RARITY.Legendary;
  const starFill = REV1_THEME.STAR_COLOR[c.rarity] || rarityCol;
  const headlineCol = c.rarity === 'Legendary' ? REV1_THEME.STAR_COLOR.Legendary : rarityCol;

  ctx.save();
  ctx.fillStyle = REV1_THEME.LIGHT;
  ctx.fillRect(x, y, w, h);

  // Pita bawah rarity
  const ribbonH = 53;
  const ribbonY = y + h - ribbonH;
  ctx.fillStyle = rarityCol;
  ctx.fillRect(x, ribbonY, w, ribbonH);

  // Nama karakter di kiri bawah pita
  drawText(ctx, c.name, x + 13, ribbonY + ribbonH / 2 + 1, {
    size: 30, weight: 800, color: REV1_THEME.LIGHT, font: REV1_THEME.FONT, maxWidth: 258
  });

  // Informasi detail kiri atas: Rarity, Speed, Jump, Hati, Bintang
  const padX = x + 15;
  const barW = 170;
  const barH = 9.5;

  drawText(ctx, c.rarity, padX, y + 34, {
    size: 32, weight: 800, color: headlineCol, font: REV1_THEME.FONT, maxWidth: 245
  });

  drawText(ctx, `Speed ${Math.round(c.speedMult * 100)}%`, padX, y + 66, {
    size: 12.5, weight: 700, color: REV1_THEME.SPEED_BAR, font: REV1_THEME.FONT
  });
  roundRectPath(ctx, padX, y + 75, barW, barH, barH / 2);
  ctx.fillStyle = REV1_THEME.MUTED_TRACK;
  ctx.fill();
  const speedRatio = clamp((c.speedMult - 0.8) / 0.45, 0.12, 1);
  roundRectPath(ctx, padX, y + 75, barW * speedRatio, barH, barH / 2);
  ctx.fillStyle = REV1_THEME.SPEED_BAR;
  ctx.fill();

  drawText(ctx, `Jump ${c.jumpVel}`, padX, y + 98, {
    size: 12.5, weight: 700, color: REV1_THEME.JUMP_BAR, font: REV1_THEME.FONT
  });
  roundRectPath(ctx, padX, y + 107, barW, barH, barH / 2);
  ctx.fillStyle = REV1_THEME.MUTED_TRACK;
  ctx.fill();
  const jumpRatio = clamp((c.jumpVel - 580) / 160, 0.12, 1);
  roundRectPath(ctx, padX, y + 107, barW * jumpRatio, barH, barH / 2);
  ctx.fillStyle = REV1_THEME.JUMP_BAR;
  ctx.fill();

  for (let hIdx = 0; hIdx < 4; hIdx++) {
    drawFlatHeart(ctx, padX + 12 + hIdx * 36, y + 141, 24, hIdx < c.maxLives);
  }

  const starCount = c.stars ?? 1;
  for (let s = 0; s < 5; s++) {
    drawSoftStar(ctx, padX + 12 + s * 32.5, ribbonY - 22, 11, 5.5, s < starCount ? starFill : REV1_THEME.MUTED_TRACK);
  }

  // Potret karakter besar di sisi kanan panel, menumpuk di atas pita bawah (sesuai PDF)
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 230, y, w - 230, h);
  ctx.clip();
  const bannerImg = c.bannerKey ? SpriteBank.get(c.bannerKey) : null;
  const crop = banner.showcaseCrop || c.bannerCrop;
  if (bannerImg && crop) {
    const { sx, sy, sw, sh } = crop;
    const dh = h - 9;
    const dw = sw * (dh / sh);
    const dx = x + 382 - dw / 2;
    const dy = y + 9;
    SpriteBank.drawCropped(ctx, c.bannerKey, sx, sy, sw, sh, dx, dy, dw, dh);
  } else {
    CharacterRenderer.draw(ctx, c, x + 382, y + h - 10, {
      state: 'IDLE', t, scale: 2.55, shadow: false
    });
  }
  ctx.restore();

  ctx.restore();
}

/* Tombol Pull Gacha merah di kanan bawah dengan ikon tiket ungu & nominal kupon (Revisi 3 PDF). */
function drawRev3PullButton(ctx, btn, cost) {
  const { x, y, width: w, height: h } = btn;
  const enabled = btn.enabled !== false;
  const hover = !!btn.hover && enabled;
  const scale = hover ? 1.035 : 1;

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(scale, scale);
  ctx.translate(-w / 2, -h / 2);

  if (hover) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
  }
  ctx.fillStyle = enabled ? REV1_THEME.PRIMARY : REV1_THEME.DISABLED_BTN;
  ctx.fillRect(0, 0, w, h);
  ctx.shadowColor = 'transparent';

  if (hover) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = REV1_THEME.LIGHT;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
  }

  // Ikon tiket ungu dengan garis tepi putih tipis agar kontras tajam di atas warna merah
  ctx.save();
  ctx.translate(36, h / 2 + 1);
  ctx.rotate(-0.22);
  ctx.scale(0.96, 0.96);
  ctx.beginPath();
  ctx.moveTo(-19, -11);
  ctx.lineTo(19, -11);
  ctx.lineTo(19, -4);
  ctx.arc(19, 0, 4, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(19, 11);
  ctx.lineTo(-19, 11);
  ctx.lineTo(-19, 4);
  ctx.arc(-19, 0, 4, Math.PI / 2, -Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = REV1_THEME.RARITY.Epic;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = REV1_THEME.LIGHT;
  ctx.stroke();

  ctx.setLineDash([2.2, 2.2]);
  ctx.beginPath();
  ctx.moveTo(8, -9);
  ctx.lineTo(8, 9);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.stroke();
  ctx.setLineDash([]);

  drawSoftStar(ctx, -4, 0, 5.5, 2.7, REV1_THEME.COIN_GOLD);
  ctx.restore();

  drawText(ctx, String(cost), 94, h / 2 + 1, {
    align: 'center', size: 27, weight: 800, color: REV1_THEME.LIGHT,
    font: REV1_THEME.FONT, maxWidth: 58
  });

  ctx.restore();
}

/* Tombol SKIP ▶| minimalis di pojok kanan atas saat sekuens animasi summon berlangsung. */
function drawRev3SkipButton(ctx, btn) {
  const { x, y, width: w, height: h } = btn;
  const hover = !!btn.hover;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 6);
  ctx.fillStyle = hover ? 'rgba(251, 250, 250, 0.18)' : 'rgba(15, 23, 42, 0.52)';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = hover ? 'rgba(251, 250, 250, 0.7)' : 'rgba(251, 250, 250, 0.28)';
  ctx.stroke();

  drawText(ctx, 'SKIP', x + 14, y + h / 2 + 0.5, {
    size: 13, weight: 700, color: hover ? '#FFFFFF' : 'rgba(251, 250, 250, 0.85)', font: REV1_THEME.FONT
  });

  // Simbol ▶|
  const ix = x + w - 24;
  const iy = y + h / 2;
  ctx.fillStyle = hover ? '#FFFFFF' : 'rgba(251, 250, 250, 0.85)';
  ctx.beginPath();
  ctx.moveTo(ix, iy - 5);
  ctx.lineTo(ix + 7, iy);
  ctx.lineTo(ix, iy + 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(ix + 9, iy - 5, 2, 10);
  ctx.restore();
}

/* Sekuens sinematik Summon 2 babak sebelum layar Reveal (terinspirasi Referensi_Revisi3.mp4).
   elapsed dalam rentang [0, duration], 100% murni (read-only). */
function drawRev3SummonSequence(ctx, elapsed, duration, result) {
  const tier = result ? result.tier : 'Common';
  const tierGlow = tier === 'Legendary' ? '#FECF4A'
    : tier === 'Epic' ? '#D896F8'
    : tier === 'Rare' ? '#5DAD5C'
    : '#CBD5E1';
  const stageSplit = 1.35;

  if (elapsed < stageSplit) {
    // ===== BABAK 1: Roda Pemanggil (Summon Wheel) & Rune Kristal di Atas Danau Kabut =====
    const p = clamp(elapsed / stageSplit, 0, 1);
    const zoom = 1 + p * p * 0.34;
    const wheelAngle = elapsed * 1.4 + p * p * 7.5;

    ctx.save();
    // Langit berkabut & permukaan air gelap
    const bg = ctx.createLinearGradient(0, 0, 0, CONFIG.H);
    bg.addColorStop(0, '#1f2933');
    bg.addColorStop(0.55, '#3b372c');
    bg.addColorStop(0.66, '#1a2228');
    bg.addColorStop(1, '#090c10');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);

    ctx.save();
    ctx.translate(CONFIG.W / 2, 248);
    ctx.scale(zoom, zoom);
    ctx.translate(-CONFIG.W / 2, -248);

    // Cahaya kabut emas samar di cakrawala
    const haze = ctx.createRadialGradient(480, 248, 12, 480, 248, 280);
    haze.addColorStop(0, 'rgba(254, 207, 74, 0.28)');
    haze.addColorStop(0.55, 'rgba(194, 160, 58, 0.09)');
    haze.addColorStop(1, 'rgba(9, 12, 16, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);

    // Garis pantulan riak air di bagian bawah
    ctx.strokeStyle = 'rgba(251, 250, 250, 0.07)';
    ctx.lineWidth = 1.2;
    for (let r = 0; r < 7; r++) {
      const ry = 352 + r * 24;
      const rw = 340 - r * 26 + Math.sin(elapsed * 3 + r) * 14;
      ctx.beginPath();
      ctx.moveTo(480 - rw, ry);
      ctx.lineTo(480 + rw, ry);
      ctx.stroke();
    }

    // Roda Pemanggil (Summon Wheel) berputar di tengah panggung
    ctx.save();
    ctx.translate(480, 236);
    ctx.scale(0.86, 1); // sedikit perspektif tiga perempat seperti roda di video referensi
    ctx.rotate(wheelAngle);

    // Lingkar luar & dalam kayu-perunggu bercahaya
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#926129';
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = tierGlow;
    ctx.globalAlpha = 0.45 + 0.45 * p;
    ctx.beginPath();
    ctx.arc(0, 0, 103, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#d49b4b';
    ctx.beginPath();
    ctx.arc(0, 0, 88, 0, Math.PI * 2);
    ctx.stroke();

    // 10 jari-jari roda
    for (let s = 0; s < 10; s++) {
      ctx.save();
      ctx.rotate((s * Math.PI * 2) / 10);
      ctx.strokeStyle = '#b47834';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(0, 88);
      ctx.stroke();
      drawFourPointStar(ctx, 0, 96, 5, 1.8, '#fef08a');
      ctx.restore();
    }

    // Poros tengah bercahaya
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#784818';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#fde68a';
    ctx.stroke();
    drawFourPointStar(ctx, 0, 0, 9 + p * 6, 3, tierGlow);
    ctx.restore();

    // 6 Rune geometris (belah ketupat & segitiga) mengapung melingkar beserta bayangan air
    const runePos = [
      { x: 146, y: 318, kind: 'tri', s: 18 },
      { x: 252, y: 344, kind: 'dia', s: 22 },
      { x: 368, y: 360, kind: 'dia', s: 25 },
      { x: 592, y: 360, kind: 'dia', s: 25 },
      { x: 708, y: 344, kind: 'dia', s: 22 },
      { x: 814, y: 318, kind: 'tri', s: 18 }
    ];
    runePos.forEach((rn, idx) => {
      const bob = Math.sin(elapsed * 4.2 + idx * 0.9) * 5;
      const lit = p * 6 >= idx;
      const col = lit ? tierGlow : 'rgba(251, 250, 250, 0.65)';
      ctx.save();
      // Rune utama di udara
      ctx.strokeStyle = col;
      ctx.lineWidth = lit ? 2.6 : 1.8;
      ctx.shadowColor = lit ? tierGlow : 'transparent';
      ctx.shadowBlur = lit ? 14 : 0;
      ctx.beginPath();
      if (rn.kind === 'tri') {
        ctx.moveTo(rn.x, rn.y - rn.s + bob);
        ctx.lineTo(rn.x + rn.s * 0.92, rn.y + rn.s * 0.72 + bob);
        ctx.lineTo(rn.x - rn.s * 0.92, rn.y + rn.s * 0.72 + bob);
      } else {
        ctx.moveTo(rn.x, rn.y - rn.s + bob);
        ctx.lineTo(rn.x + rn.s, rn.y + bob);
        ctx.lineTo(rn.x, rn.y + rn.s + bob);
        ctx.lineTo(rn.x - rn.s, rn.y + bob);
      }
      ctx.closePath();
      ctx.stroke();

      // Pantulan samar di permukaan air
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.ellipse(rn.x, rn.y + 44, rn.s * 0.95, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.restore();
    });

    // Kabut tipis melintas di depan roda
    const mist = ctx.createLinearGradient(0, 290, 0, 410);
    mist.addColorStop(0, 'rgba(226, 232, 240, 0)');
    mist.addColorStop(0.5, 'rgba(226, 232, 240, 0.14)');
    mist.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 290, CONFIG.W, 120);

    ctx.restore();

    // Transisi meredup ke gelap gulita menuju Babak 2
    if (p > 0.8) {
      ctx.fillStyle = `rgba(7, 8, 13, ${clamp((p - 0.8) / 0.2, 0, 1)})`;
      ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);
    }
    ctx.restore();
  } else {
    // ===== BABAK 2: Ruang Kosmik Gelap, Lesatan Meteor, Deretan Bintang Rarity & Emblem =====
    const subT = elapsed - stageSplit;
    const subDur = Math.max(0.2, duration - stageSplit);
    const p2 = clamp(subT / subDur, 0, 1);

    ctx.save();
    ctx.fillStyle = '#07080d';
    ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);

    // Sorot cahaya lembut dari atas layar (seperti 00:08 pada video referensi)
    const topGlow = ctx.createRadialGradient(480, -30, 10, 480, 0, 320);
    topGlow.addColorStop(0, 'rgba(226, 232, 240, 0.22)');
    topGlow.addColorStop(1, 'rgba(7, 8, 13, 0)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, CONFIG.W, 320);

    // Butiran tetesan cahaya melayang naik secara deterministik
    for (let i = 0; i < 18; i++) {
      const dx = ((i * 137 + 65) % 880) + 40;
      const baseY = ((i * 89 + 40) % 480) + 30;
      const dy = ((baseY - subT * (28 + (i % 4) * 12)) % 520 + 520) % 520;
      const r = 2.2 + (i % 3) * 1.6;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(dx - r * 0.3, dy - r * 0.3, r * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fill();
    }

    // Lesatan meteor diagonal & inti cahaya berdenyut (subT 0.0 -> 0.55)
    const meteorProg = clamp(subT / 0.48, 0, 1);
    ctx.save();
    const startX = 760, startY = 555;
    const targetX = 480, targetY = 264;
    const headX = lerp(startX, targetX, meteorProg);
    const headY = lerp(startY, targetY, meteorProg);
    const tailX = lerp(startX, targetX, Math.max(0, meteorProg - 0.38));
    const tailY = lerp(startY, targetY, Math.max(0, meteorProg - 0.38));
    if (subT < 0.72) {
      const fadeM = subT > 0.48 ? 1 - (subT - 0.48) / 0.24 : 1;
      const mg = ctx.createLinearGradient(tailX, tailY, headX, headY);
      mg.addColorStop(0, 'rgba(254, 207, 74, 0)');
      mg.addColorStop(1, tierGlow);
      ctx.globalAlpha = clamp(fadeM, 0, 1);
      ctx.strokeStyle = mg;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(headX, headY);
      ctx.stroke();
    }
    ctx.restore();

    // Inti orb cincin cahaya di pusat layar
    if (subT < 0.92) {
      const orbPulse = 1 + Math.sin(subT * 18) * 0.14;
      const orbR = 14 * orbPulse;
      const og = ctx.createRadialGradient(480, 264, 2, 480, 264, orbR * 3.2);
      og.addColorStop(0, '#ffffff');
      og.addColorStop(0.3, tierGlow);
      og.addColorStop(1, 'rgba(7, 8, 13, 0)');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(480, 264, orbR * 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = tierGlow;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(480, 264, orbR * 1.65 + subT * 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Deretan bintang 4-sudut (✦) menyala satu per satu sesuai tier (subT 0.36 -> 1.02)
    const starTotal = tier === 'Legendary' ? 5 : tier === 'Epic' ? 4 : tier === 'Rare' ? 3 : 2;
    if (subT >= 0.34 && subT < 1.12) {
      const spacing = 36;
      const startSX = 480 - ((starTotal - 1) * spacing) / 2;
      const fadeRow = subT > 0.94 ? clamp(1 - (subT - 0.94) / 0.18, 0, 1) : 1;
      for (let s = 0; s < starTotal; s++) {
        const appearAt = 0.36 + s * 0.095;
        if (subT >= appearAt) {
          const sp = clamp((subT - appearAt) / 0.14, 0, 1);
          const sc = sp < 0.6 ? lerp(0.2, 1.35, sp / 0.6) : lerp(1.35, 1.0, (sp - 0.6) / 0.4);
          const sx = startSX + s * spacing;
          ctx.save();
          ctx.globalAlpha = fadeRow;
          ctx.shadowColor = tierGlow;
          ctx.shadowBlur = 16;
          drawFourPointStar(ctx, sx, 264, 14 * sc, 4.2 * sc, '#FFFBEB');
          drawFourPointStar(ctx, sx, 264, 10 * sc, 3 * sc, tierGlow);
          ctx.restore();
        }
      }
    }

    // Emblem Bintang Berputar & Busur Cahaya (subT >= 0.90 seperti 00:10 pada video referensi)
    if (subT >= 0.90) {
      const ep = clamp((subT - 0.90) / Math.max(0.2, subDur - 0.90), 0, 1);
      ctx.save();
      ctx.translate(480, 264);
      ctx.rotate(-0.35 + ep * 0.85);
      const esc = lerp(0.55, 1.25, ep);
      ctx.scale(esc, esc);

      // Cincin garis rune luar
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 76, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Bingkai belah ketupat ganda
      ctx.strokeStyle = tierGlow;
      ctx.lineWidth = 3;
      ctx.strokeRect(-42, -42, 84, 84);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.strokeRect(-36, -36, 72, 72);

      drawFourPointStar(ctx, 0, 0, 34, 9, tierGlow);
      drawFourPointStar(ctx, 0, 0, 20, 5, '#FFFFFF');
      ctx.restore();
    }

    // Kilatan cahaya putih-warna rarity di ujung babak menuju REVEAL
    if (p2 > 0.82) {
      const flashAlpha = clamp((p2 - 0.82) / 0.18, 0, 1);
      ctx.fillStyle = `rgba(255, 250, 240, ${flashAlpha * 0.92})`;
      ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);
    }
    ctx.restore();
  }
}

/* Layar penuh hasil pull gaya "EPIPHANY" (terinspirasi 00:12–00:13 Referensi_Revisi3.mp4). */
function drawRev3EpiphanyReveal(ctx, result, revealTime, storage) {
  if (!result) return;
  const tier = result.tier || 'Common';
  const accent = tier === 'Legendary' ? '#E4B438'
    : tier === 'Epic' ? '#BE72DF'
    : tier === 'Rare' ? '#5DAD5C'
    : '#94A3B8';
  const brightAccent = tier === 'Legendary' ? '#FECF4A'
    : tier === 'Epic' ? '#D896F8'
    : tier === 'Rare' ? '#6EE7B7'
    : '#E2E8F0';

  const enterP = clamp(revealTime / 0.42, 0, 1);
  const easeOut = 1 - Math.pow(1 - enterP, 3);

  ctx.save();
  // 1. Latar panggung gelap dramatis
  const bg = ctx.createRadialGradient(480, 240, 30, 480, 270, 560);
  bg.addColorStop(0, '#221c18');
  bg.addColorStop(0.55, '#12131a');
  bg.addColorStop(1, '#08090d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);

  // Sorot lampu kerucut lembut dari atas tengah
  ctx.save();
  const cone = ctx.createLinearGradient(480, 0, 480, 460);
  cone.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
  cone.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(370, 0);
  ctx.lineTo(590, 0);
  ctx.lineTo(720, 480);
  ctx.lineTo(240, 480);
  ctx.closePath();
  ctx.fill();

  // Lingkaran halo warna rarity & orbit titik-titik miring di belakang hadiah
  const halo = ctx.createRadialGradient(480, 248, 16, 480, 248, 168);
  halo.addColorStop(0, accent);
  halo.addColorStop(0.58, 'rgba(194, 160, 58, 0.14)');
  halo.addColorStop(1, 'rgba(8, 9, 13, 0)');
  ctx.globalAlpha = 0.52;
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(480, 248, 168, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.45;
  ctx.translate(480, 248);
  ctx.rotate(-0.42 + revealTime * 0.06);
  ctx.strokeStyle = brightAccent;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([3, 7]);
  ctx.beginPath();
  ctx.ellipse(0, 0, 178, 88, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 2. Serpihan segitiga geometris melayang di kiri & kanan seperti layar EPIPHANY
  const shards = [
    { x: 118, y: 196, s: 9, a: 0.4 },
    { x: 184, y: 318, s: 12, a: 1.1 },
    { x: 256, y: 150, s: 7, a: 2.2 },
    { x: 704, y: 158, s: 8, a: 0.9 },
    { x: 786, y: 312, s: 12, a: 2.5 },
    { x: 848, y: 208, s: 9, a: 1.7 }
  ];
  shards.forEach((sh, idx) => {
    ctx.save();
    const dy = Math.sin(revealTime * 2.2 + idx) * 6;
    ctx.translate(sh.x, sh.y + dy);
    ctx.rotate(sh.a + revealTime * 0.25);
    ctx.fillStyle = brightAccent;
    ctx.globalAlpha = 0.36;
    ctx.beginPath();
    ctx.moveTo(0, -sh.s);
    ctx.lineTo(sh.s * 0.86, sh.s * 0.7);
    ctx.lineTo(-sh.s * 0.86, sh.s * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  // 3. Teks latar raksasa berjarak lebar (gaya "E P I P H A N Y" pada video referensi)
  const backdropWord = tier.toUpperCase().split('').join('   ');
  drawText(ctx, backdropWord, 480, 246, {
    align: 'center', size: 54, weight: 600, color: accent,
    alpha: 0.42 * easeOut, font: REV1_THEME.FONT, maxWidth: 880
  });

  // Garis tipis horisontal estetis di kiri-kanan luar kata latar
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.35 * easeOut;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(28, 246);
  ctx.lineTo(86, 246);
  ctx.moveTo(874, 246);
  ctx.lineTo(932, 246);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 4. Objek hadiah utama di pusat panggung
  ctx.save();
  const prizeScale = lerp(0.86, 1.0, easeOut);
  ctx.translate(480, 250);
  ctx.scale(prizeScale, prizeScale);
  ctx.translate(-480, -250);

  let headline = '';
  let subline = '';
  let subColor = '#CBD5E1';
  let starCount = tier === 'Legendary' ? 5 : tier === 'Epic' ? 3 : tier === 'Rare' ? 2 : 1;

  if (result.type === 'char') {
    const ch = getCharacter(result.id);
    const banner = getGachaBanner(result.id);
    const bannerImg = ch.bannerKey ? SpriteBank.get(ch.bannerKey) : null;
    const crop = banner.revealCrop || banner.showcaseCrop || ch.bannerCrop;
    starCount = ch.stars ?? starCount;

    ctx.save();
    ctx.beginPath();
    ctx.rect(280, 52, 400, 344);
    ctx.clip();
    if (bannerImg && crop) {
      const { sx, sy, sw, sh } = crop;
      const dh = 338;
      const dw = sw * (dh / sh);
      SpriteBank.drawCropped(ctx, ch.bannerKey, sx, sy, sw, sh, 480 - dw / 2, 58, dw, dh);
    } else {
      CharacterRenderer.draw(ctx, ch, 480, 355, {
        state: 'IDLE', t: revealTime, scale: 2.8, shadow: false
      });
    }
    ctx.restore();

    headline = ch.name;
    if (result.isNew) {
      subline = `★ KARAKTER BARU TERBUKA — "${ch.title}" ★`;
      subColor = '#FECF4A';
    } else {
      subline = `Karakter sudah dimiliki · Kompensasi +${formatRpComma(result.refund)}`;
      subColor = '#FECF4A';
    }
  } else if (result.type === 'ticket') {
    starCount = 4;
    drawFourPointStar(ctx, 480, 226, 86, 20, 'rgba(190, 114, 223, 0.22)', revealTime * 0.5);
    drawFlatTicketIcon(ctx, 480, 226, 2.85, -0.2 + Math.sin(revealTime * 3) * 0.05);
    headline = `+${result.tickets} Kupon`;
    subline = 'Kupon Gacha berhasil ditambahkan ke inventori!';
    subColor = '#E9D5FF';
  } else {
    starCount = tier === 'Rare' ? 3 : 2;
    drawFourPointStar(ctx, 480, 226, 82, 18, 'rgba(254, 207, 74, 0.2)', revealTime * 0.45);
    drawFlatRpCoin(ctx, 480, 226, 56);
    headline = `+${formatRpComma(result.amount)}`;
    subline = 'Dana tunai langsung masuk ke saldo Rp!';
    subColor = '#FDE68A';
  }
  ctx.restore();

  // 5. Vignette bawah layar penuh + Nama Hadiah, Deretan Bintang 4-Sudut (✦), dan Subjudul Status
  const bottomVignette = ctx.createLinearGradient(0, 315, 0, 445);
  bottomVignette.addColorStop(0, 'rgba(8, 9, 13, 0)');
  bottomVignette.addColorStop(0.65, 'rgba(8, 9, 13, 0.82)');
  bottomVignette.addColorStop(1, 'rgba(8, 9, 13, 0.96)');
  ctx.fillStyle = bottomVignette;
  ctx.fillRect(0, 315, CONFIG.W, CONFIG.H - 315);

  drawText(ctx, headline, 480, 386, {
    align: 'center', size: 34, weight: 800, color: '#FFFFFF',
    shadow: 'rgba(0,0,0,0.85)', shadowBlur: 12, font: REV1_THEME.FONT, maxWidth: 520
  });

  const starSpacing = 30;
  const starStartX = 480 - ((starCount - 1) * starSpacing) / 2;
  for (let s = 0; s < starCount; s++) {
    const sp = clamp((revealTime - 0.1 - s * 0.07) / 0.16, 0, 1);
    if (sp > 0) {
      const sc = sp < 0.65 ? lerp(0.2, 1.3, sp / 0.65) : lerp(1.3, 1.0, (sp - 0.65) / 0.35);
      const sx = starStartX + s * starSpacing;
      drawFourPointStar(ctx, sx, 426, 12.5 * sc, 3.8 * sc, brightAccent);
      drawFourPointStar(ctx, sx, 426, 7 * sc, 2.2 * sc, '#FFFFFF');
    }
  }

  drawText(ctx, subline, 480, 464, {
    align: 'center', size: 15, weight: 700, color: subColor, font: REV1_THEME.FONT, maxWidth: 680
  });

  drawText(ctx, 'Klik di mana saja atau tekan Spasi untuk melanjutkan', 480, 506, {
    align: 'center', size: 12.5, weight: 600,
    color: 'rgba(251, 250, 250, 0.58)',
    alpha: 0.55 + 0.45 * Math.abs(Math.sin(revealTime * 2.6)),
    font: REV1_THEME.FONT
  });

  // Ringkasan kecil saldo terkini di kanan atas layar reveal
  if (storage) {
    drawFlatRpCoin(ctx, 706, 36, 12);
    drawText(ctx, formatCommaNumber(storage.rp), 724, 36.5, {
      size: 15, weight: 800, color: REV1_THEME.COIN_GOLD, font: REV1_THEME.FONT, maxWidth: 102
    });
    drawFlatTicketIcon(ctx, 852, 36, 0.68, -0.24);
    drawText(ctx, String(storage.tickets), 876, 36.5, {
      size: 15, weight: 800, color: '#D896F8', font: REV1_THEME.FONT, maxWidth: 60
    });
  }

  // Kilatan putih lembut yang memudar di awal kemunculan REVEAL
  if (revealTime < 0.28) {
    ctx.fillStyle = `rgba(255, 252, 245, ${clamp(1 - revealTime / 0.28, 0, 1) * 0.78})`;
    ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);
  }

  ctx.restore();
}


/* ---------- Komponen UI, Item, & Rintangan Wilayah Revisi 4 (Gameplay RunningScene) ---------- */

/* Koin Rp datar cerah di lintasan lari sesuai Referensi_revisi4.pdf. */
function drawRev4GameplayCoin(ctx, x, y, r = 11.5, phase = 0) {
  ctx.save();
  const bob = Math.sin(phase * 0.7) * 1.4;
  ctx.translate(x, y + bob);

  // Lingkaran koin emas utama
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#FECF4A';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#D99B16';
  ctx.stroke();

  // Cincin dalam halus
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = '#EAB32E';
  ctx.stroke();

  drawText(ctx, 'Rp', 0, 0.6, {
    align: 'center', size: Math.round(r * 0.74), weight: 800,
    color: '#9A5B06', font: REV1_THEME.FONT
  });
  ctx.restore();
}

/* Nampan Makan Bergizi Gratis (MBG) 4 sekat tampak atas (sayur, susu+lauk, nasi, pisang) sesuai Referensi_revisi4.pdf. */
function drawRev4MbgTray(ctx, x, y, s = 1, withGlow = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  if (withGlow) {
    const g = ctx.createRadialGradient(0, 0, 8, 0, 0, 32);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    g.addColorStop(0.55, 'rgba(255, 255, 255, 0.36)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();
  }

  // Badan nampan coklat keemasan
  roundRectPath(ctx, -22, -17, 44, 34, 4.5);
  ctx.fillStyle = '#9C784C';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#5C4326';
  ctx.stroke();

  // 4 cekungan sekat nampan
  const slots = [
    [-19, -14, 17.5, 12], // kiri atas: sayur
    [1.5, -14, 17.5, 12], // kanan atas: susu + lauk
    [-19, 1, 17.5, 13],   // kiri bawah: nasi putih
    [1.5, 1, 17.5, 13]    // kanan bawah: pisang kuning
  ];
  ctx.fillStyle = '#755634';
  for (const [sx, sy, sw, sh] of slots) {
    roundRectPath(ctx, sx, sy, sw, sh, 2.5);
    ctx.fill();
  }

  // Sekat 1 (kiri atas): sayur hijau & wortel kecil
  ctx.fillStyle = '#22A647';
  for (const [vx, vy, vr] of [[-14, -9, 3.5], [-9.5, -10, 3.8], [-6, -7.5, 3.2], [-12, -6, 3.2]]) {
    ctx.beginPath();
    ctx.arc(vx, vy, vr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.arc(-13.5, -7.5, 1.3, 0, Math.PI * 2);
  ctx.arc(-7.5, -9.2, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Sekat 2 (kanan atas): kotak susu biru muda + lauk ayam/tempe coklat
  roundRectPath(ctx, 2.8, -12.8, 8.2, 9.8, 1.5);
  ctx.fillStyle = '#BAE6FD';
  ctx.fill();
  ctx.fillStyle = '#0284C7';
  ctx.fillRect(2.8, -9.2, 8.2, 2.8);
  roundRectPath(ctx, 12.2, -12.2, 5.6, 9.2, 2);
  ctx.fillStyle = '#B46927';
  ctx.fill();

  // Sekat 3 (kiri bawah): nasi putih pulen bulat
  ctx.beginPath();
  ctx.ellipse(-10.2, 7.5, 6.8, 5.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Sekat 4 (kanan bawah): pisang kuning melengkung
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4.8, 9.2);
  ctx.quadraticCurveTo(10.5, 12.5, 16.2, 5.2);
  ctx.stroke();
  ctx.fillStyle = '#78350F';
  ctx.beginPath();
  ctx.arc(16.5, 4.8, 1, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/* HUD Gameplay Revisi 4 sesuai Halaman 1–3 Referensi_revisi4.pdf. */
function drawRev4GameplayHud(ctx, scene) {
  const { storage } = scene.game;

  ctx.save();

  // 1. Kiri atas: Kotak putih Rp & Kupon
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = REV1_THEME.LIGHT;
  ctx.fillRect(16, 18, 130, 32);
  ctx.fillRect(16, 56, 104, 30);
  ctx.restore();

  drawFlatRpCoin(ctx, 34, 34, 11.5);
  drawText(ctx, formatCommaNumber(storage.rp), 52, 35, {
    size: 15.5, weight: 800, color: REV1_THEME.COIN_GOLD, font: REV1_THEME.FONT, maxWidth: 88
  });

  drawFlatTicketIcon(ctx, 39, 71, 0.72, -0.22);
  drawText(ctx, String(storage.tickets), 66, 72, {
    size: 15.5, weight: 800, color: REV1_THEME.RARITY.Epic, font: REV1_THEME.FONT, maxWidth: 46
  });

  // 2. Tengah atas: "Quest" + Pill Progress Bar + Target Meter + Kapsul 4 Hati
  const prevTarget = scene.questManager.count === 0
    ? 0
    : scene.questManager.nextAt - (CONFIG.QUEST_STEP + CONFIG.QUEST_STEP_GROWTH * scene.questManager.count);
  const span = Math.max(1, scene.questManager.nextAt - prevTarget);
  const prog = clamp((scene.distance - prevTarget) / span, 0, 1);

  drawText(ctx, 'Quest', 234, 34, {
    size: 23, weight: 800, color: REV1_THEME.PRIMARY,
    stroke: '#FFFFFF', strokeWidth: 5.5, font: REV1_THEME.FONT
  });

  // Pill putih progress bar Quest
  const barX = 322, barY = 24, barW = 210, barH = 20;
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  roundRectPath(ctx, barX, barY, barW, barH, barH / 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  if (prog > 0.005) {
    ctx.save();
    roundRectPath(ctx, barX + 2, barY + 2, barW - 4, barH - 4, (barH - 4) / 2);
    ctx.clip();
    roundRectPath(ctx, barX + 2, barY + 2, Math.max(12, (barW - 4) * prog), barH - 4, (barH - 4) / 2);
    ctx.fillStyle = REV1_THEME.PRIMARY;
    ctx.fill();
    ctx.restore();
  }

  // Target meter Quest berikutnya (mis. 150m, 325m, 986m)
  drawText(ctx, `${scene.questManager.nextAt}m`, 542, 34, {
    size: 20, weight: 800, color: REV1_THEME.PRIMARY,
    stroke: '#FFFFFF', strokeWidth: 5, font: REV1_THEME.FONT, maxWidth: 68
  });

  // Kapsul putih berisi 4 ikon hati (merah untuk nyawa tersisa, abu untuk kosong)
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  roundRectPath(ctx, 616, 20, 120, 28, 14);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  for (let i = 0; i < 4; i++) {
    drawFlatHeart(ctx, 634 + i * 28, 34.5, 16.5, i < scene.player.lives);
  }

  // 3. Kanan atas: Jarak tempuh saat ini + Timer & Nampan MBG saat aktif
  drawText(ctx, `${Math.floor(scene.distance)}m`, 940, 32, {
    align: 'right', size: 28, weight: 800, color: REV1_THEME.PRIMARY,
    stroke: '#FFFFFF', strokeWidth: 6, font: REV1_THEME.FONT, maxWidth: 168
  });

  if (scene.player.shield > 0) {
    drawText(ctx, `${scene.player.shield.toFixed(1)}s`, 892, 72, {
      align: 'right', size: 20, weight: 800, color: REV1_THEME.PRIMARY,
      stroke: '#FFFFFF', strokeWidth: 5, font: REV1_THEME.FONT
    });
    drawRev4MbgTray(ctx, 920, 71, 0.86, true);
  }

  // 4. Tombol Pause kecil transparan di sudut kiri bawah (sesuai pilihan desain pengguna)
  const pb = scene.pauseBtn;
  if (pb) {
    ctx.save();
    ctx.globalAlpha = pb.hover ? 0.88 : 0.42;
    roundRectPath(ctx, pb.x, pb.y, pb.width, pb.height, 8);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(pb.x + 11, pb.y + 9, 4, 16);
    ctx.fillRect(pb.x + 19, pb.y + 9, 4, 16);
    ctx.restore();
  }

  // 5. Banner notifikasi ringkas di bawah bar tengah bila aktif (mis. pasca-quest / ganti wilayah)
  if (scene.bannerTimer > 0 && scene.bannerText) {
    const a = Math.min(1, scene.bannerTimer * 2);
    ctx.save();
    ctx.globalAlpha = a;
    roundRectPath(ctx, CONFIG.W / 2 - 210, 56, 420, 26, 13);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.74)';
    ctx.fill();
    drawText(ctx, scene.bannerText, CONFIG.W / 2, 69.5, {
      align: 'center', size: 12, weight: 700, color: '#FDE68A',
      font: REV1_THEME.FONT, maxWidth: 396
    });
    ctx.restore();
  }

  ctx.restore();
}


/* ---------- 10 Rintangan Vektor Kontekstual Wilayah (Referensi_revisi4.pdf Hal. 1–3) ---------- */

/* 1. Rambu Proyek Jalan (Perkotaan - Bawah) */
function drawRambuProyek(ctx, o, t = 0) {
  const { x, y, width: w, height: h } = o;
  ctx.save();
  ctx.translate(x, y);

  // Kaki penyangga oranye kiri & kanan beserta alas T
  ctx.fillStyle = '#E06738';
  ctx.fillRect(11, 8, 5, h - 11);
  ctx.fillRect(w - 16, 8, 5, h - 11);
  roundRectPath(ctx, 5, h - 4, 17, 4, 1.5); ctx.fill();
  roundRectPath(ctx, w - 22, h - 4, 17, 4, 1.5); ctx.fill();

  // Dua lampu peringatan bulat di puncak tiang
  const blink = Math.sin(t * 8) > 0;
  for (const lx of [13.5, w - 13.5]) {
    ctx.beginPath();
    ctx.arc(lx, 5.5, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = blink ? '#EF4444' : '#B91C1C';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lx - 1.2, 4.4, 1.3, 0, Math.PI * 2);
    ctx.fillStyle = '#FCA5A5';
    ctx.fill();
  }

  // Dua palang belang kuning-hitam
  for (const py of [17, 36]) {
    ctx.save();
    roundRectPath(ctx, 2, py, w - 4, 13, 2);
    ctx.fillStyle = '#FACC15';
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = '#18181B';
    for (let sx = -14; sx < w + 14; sx += 13) {
      ctx.beginPath();
      ctx.moveTo(sx, py + 13);
      ctx.lineTo(sx + 6.5, py + 13);
      ctx.lineTo(sx + 13, py);
      ctx.lineTo(sx + 6.5, py);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Papan belah ketupat kuning di tengah bergambar pekerja menggali
  const cx = w / 2, cy = 30;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);
  roundRectPath(ctx, -14.5, -14.5, 29, 29, 3);
  ctx.fillStyle = '#FACC15';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#18181B';
  ctx.stroke();
  ctx.restore();

  // Siluet pekerja & gundukan tanah kecil di dalam rambu
  ctx.fillStyle = '#18181B';
  ctx.beginPath();
  ctx.arc(cx - 2, cy - 7.5, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#18181B';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 2, cy - 5); ctx.lineTo(cx - 4, cy + 1); // punggung
  ctx.lineTo(cx - 6.5, cy + 7.5);                         // kaki kiri
  ctx.moveTo(cx - 4, cy + 1); ctx.lineTo(cx - 0.5, cy + 7.5); // kaki kanan
  ctx.moveTo(cx - 3, cy - 3); ctx.lineTo(cx + 4.5, cy + 3.5); // gagang sekop
  ctx.stroke();
  // Gundukan tanah kecil di kanan rambu
  ctx.beginPath();
  ctx.moveTo(cx + 2, cy + 8);
  ctx.lineTo(cx + 6.5, cy + 3);
  ctx.lineTo(cx + 10.5, cy + 8);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/* 2. Gundukan Pasir & Kerikil Proyek (Perkotaan & Sawit - Bawah) */
function drawGundukanPasir(ctx, o) {
  const { x, y, width: w, height: h } = o;
  ctx.save();
  ctx.translate(x, y);

  // Gundukan pasir coklat muda di kanan belakang
  ctx.beginPath();
  ctx.moveTo(w * 0.34, h);
  ctx.quadraticCurveTo(w * 0.63, 2, w * 0.68, 2);
  ctx.quadraticCurveTo(w * 0.74, 2, w - 2, h);
  ctx.closePath();
  ctx.fillStyle = '#C69C72';
  ctx.fill();
  // Sisi bayangan gundukan kanan
  ctx.beginPath();
  ctx.moveTo(w * 0.68, 2);
  ctx.quadraticCurveTo(w * 0.74, 2, w - 2, h);
  ctx.lineTo(w * 0.66, h);
  ctx.closePath();
  ctx.fillStyle = '#A67B51';
  ctx.fill();

  // Gundukan kerikil abu-abu di kiri depan
  ctx.beginPath();
  ctx.moveTo(2, h);
  ctx.quadraticCurveTo(w * 0.34, 4, w * 0.39, 4);
  ctx.quadraticCurveTo(w * 0.45, 4, w * 0.76, h);
  ctx.closePath();
  ctx.fillStyle = '#858890';
  ctx.fill();
  // Sisi bayangan gundukan depan
  ctx.beginPath();
  ctx.moveTo(w * 0.39, 4);
  ctx.quadraticCurveTo(w * 0.45, 4, w * 0.76, h);
  ctx.lineTo(w * 0.38, h);
  ctx.closePath();
  ctx.fillStyle = '#5D6068';
  ctx.fill();

  // Batu-batu kerikil tersebar seperti referensi PDF
  const pebbles = [
    [w * 0.24, h - 10, 3.2, '#474A52'],
    [w * 0.36, h - 18, 2.8, '#B48355'],
    [w * 0.46, h - 9, 3.6, '#3F424A'],
    [w * 0.54, h - 15, 2.5, '#C69C72'],
    [w * 0.16, h - 4, 2.6, '#52555E'],
    [w * 0.62, h - 5, 3.0, '#474A52'],
    [w * 0.78, h - 9, 2.6, '#7C5836']
  ];
  for (const [px, py, pr, pc] of pebbles) {
    ctx.fillStyle = pc;
    ctx.beginPath();
    ctx.ellipse(px, py, pr * 1.25, pr * 0.85, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/* 3. Mobil SUV Biru Tua (Perkotaan - Bawah) */
function drawSuvBiru(ctx, o, t = 0) {
  const { x, y, width: w, height: h } = o;
  ctx.save();
  ctx.translate(x, y);

  // Bayangan kolong mobil
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(w / 2, h - 2, w * 0.46, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Roof rail perak tipis
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.36, 4);
  ctx.lineTo(w * 0.84, 4);
  ctx.stroke();

  // Bodi utama SUV menghadap kiri
  ctx.beginPath();
  ctx.moveTo(4, h - 13);
  ctx.lineTo(4, h - 25);
  ctx.quadraticCurveTo(6, h - 31, 16, h - 32);
  ctx.lineTo(42, h - 34);
  ctx.lineTo(62, 6);
  ctx.lineTo(w - 18, 6);
  ctx.lineTo(w - 6, h - 31);
  ctx.lineTo(w - 3, h - 14);
  ctx.closePath();
  const bodyGrad = ctx.createLinearGradient(0, 6, 0, h - 12);
  bodyGrad.addColorStop(0, '#2C5484');
  bodyGrad.addColorStop(0.55, '#1E3F66');
  bodyGrad.addColorStop(1, '#142B47');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#0F233A';
  ctx.stroke();

  // Jendela kabin gelap + pantulan cahaya diagonal
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.moveTo(46, h - 33);
  ctx.lineTo(64, 10);
  ctx.lineTo(90, 10);
  ctx.lineTo(90, h - 33);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(94, 10);
  ctx.lineTo(w - 21, 10);
  ctx.lineTo(w - 11, h - 33);
  ctx.lineTo(94, h - 33);
  ctx.closePath();
  ctx.fill();

  // Garis sabuk bodi & gagang pintu
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(14, h - 27);
  ctx.lineTo(w - 8, h - 28);
  ctx.stroke();
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(78, h - 29, 7, 2);
  ctx.fillRect(108, h - 29, 7, 2);

  // Skirt bawah & fender hitam doff
  ctx.fillStyle = '#181C24';
  ctx.fillRect(6, h - 16, w - 10, 4.5);

  // Lampu depan LED putih (kiri) & lampu rem merah (kanan)
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(5, h - 27); ctx.lineTo(15, h - 28); ctx.lineTo(13, h - 24); ctx.lineTo(5, h - 24);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.moveTo(w - 5, h - 30); ctx.lineTo(w - 12, h - 29); ctx.lineTo(w - 11, h - 24); ctx.lineTo(w - 4, h - 24);
  ctx.closePath();
  ctx.fill();

  // Dua roda velg bintang 5 berputar
  for (const wx of [30, w - 30]) {
    ctx.save();
    ctx.translate(wx, h - 11.5);
    // Lengkungan spakbor hitam
    ctx.beginPath();
    ctx.arc(0, 0, 13.5, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#11151C';
    ctx.fill();

    ctx.rotate(-t * 9);
    ctx.beginPath();
    ctx.arc(0, 0, 11.2, 0, Math.PI * 2);
    ctx.fillStyle = '#1F242D';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
    ctx.fillStyle = '#CBD5E1';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.8;
    for (let s = 0; s < 5; s++) {
      const a = (s * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 6.8, Math.sin(a) * 6.8);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

/* 4. Truk Dump Kuning 3 Poros (Perkotaan & Kebun Sawit - Bawah) */
function drawTrukKuning(ctx, o, t = 0) {
  const { x, y, width: w, height: h } = o;
  ctx.save();
  ctx.translate(x, y);

  // Bayangan bawah truk
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(w / 2, h - 2, w * 0.47, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sasis besi gelap
  ctx.fillStyle = '#272A30';
  ctx.fillRect(10, h - 21, w - 14, 7);

  // Bak Dump Kuning bergaris rusuk vertikal (sisi kanan)
  const bedX = 48, bedY = 10, bedW = w - 50, bedH = h - 30;
  // Kanopi pelindung atas kabin dari bak
  ctx.fillStyle = '#F5B01B';
  ctx.beginPath();
  ctx.moveTo(26, 5);
  ctx.lineTo(54, 5);
  ctx.lineTo(54, 12);
  ctx.lineTo(29, 10);
  ctx.closePath();
  ctx.fill();

  roundRectPath(ctx, bedX, bedY, bedW, bedH, 2);
  ctx.fillStyle = '#F5B01B';
  ctx.fill();
  ctx.strokeStyle = '#B47409';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Balok atas & rusuk-rusuk bak truk
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(bedX, bedY, bedW, 5);
  for (let rx = bedX + 8; rx < bedX + bedW - 6; rx += 12) {
    ctx.fillStyle = '#D98A0B';
    ctx.fillRect(rx, bedY + 6, 4, bedH - 10);
  }

  // Kabin pengemudi kuning menghadap kiri
  ctx.beginPath();
  ctx.moveTo(4, h - 16);
  ctx.lineTo(5, h - 34);
  ctx.lineTo(13, 10);
  ctx.lineTo(44, 10);
  ctx.lineTo(44, h - 16);
  ctx.closePath();
  ctx.fillStyle = '#F5B01B';
  ctx.fill();
  ctx.strokeStyle = '#B47409';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Kaca kabin gelap + spion samping
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.moveTo(10, h - 34);
  ctx.lineTo(16, 15);
  ctx.lineTo(36, 15);
  ctx.lineTo(36, h - 34);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#18181B';
  ctx.fillRect(10, 17, 3, 10); // spion
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(4, h - 23, 4, 4.5); // lampu depan

  // 3 Roda Truk (1 depan di bawah kabin, 2 belakang tandem di bawah bak)
  for (const wx of [25, w - 48, w - 21]) {
    ctx.save();
    ctx.translate(wx, h - 12);
    ctx.rotate(-t * 8);
    ctx.beginPath();
    ctx.arc(0, 0, 11.8, 0, Math.PI * 2);
    ctx.fillStyle = '#262930';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = '#B47814';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = '#3F3F46';
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

/* 5. Gardu / Trafo Listrik Berpetir (Perkotaan - Atas, koin di kolong) */
function drawTrafoListrik(ctx, o, t = 0) {
  const { x, y, width: w, height: h } = o;
  const cx = x + w / 2;
  ctx.save();

  // Tiang beton belakang memanjang sampai tanah (elemen visual latar lajur)
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(cx - 5, y + 36, 10, CONFIG.GROUND_Y - (y + 36));
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(cx - 5, y + 36, 4, CONFIG.GROUND_Y - (y + 36));

  // Palang isolator atas
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(cx - 24, y + 40, 48, 4);
  ctx.fillRect(cx - 20, y + 52, 40, 4);

  // Isolator keramik coklat
  for (const ix of [cx - 16, cx, cx + 16]) {
    ctx.fillStyle = '#78350F';
    ctx.fillRect(ix - 3, y + 32, 6, 9);
    ctx.fillRect(ix - 3, y + 44, 6, 8);
  }

  // Kotak Trafo abu-abu berusuk pada area atas (batas bawah y + h = GROUND_Y - 44)
  const boxW = 52, boxH = 42;
  const boxX = cx - boxW / 2, boxY = y + h - boxH;
  roundRectPath(ctx, boxX, boxY, boxW, boxH, 3);
  ctx.fillStyle = '#D1D5DB';
  ctx.fill();
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Sirip pendingin vertikal trafo
  ctx.fillStyle = '#9CA3AF';
  for (let rx = boxX + 5; rx < boxX + boxW - 4; rx += 6) {
    ctx.fillRect(rx, boxY + 5, 2.5, boxH - 10);
  }

  // Stiker kuning tanda bahaya petir di tengah trafo
  roundRectPath(ctx, cx - 7, boxY + 11, 14, 19, 2);
  ctx.fillStyle = '#FACC15';
  ctx.fill();
  ctx.fillStyle = '#18181B';
  ctx.beginPath();
  ctx.moveTo(cx + 1, boxY + 13);
  ctx.lineTo(cx - 4, boxY + 21);
  ctx.lineTo(cx, boxY + 21);
  ctx.lineTo(cx - 1.5, boxY + 28);
  ctx.lineTo(cx + 4, boxY + 19.5);
  ctx.lineTo(cx + 0.5, boxY + 19.5);
  ctx.closePath();
  ctx.fill();

  // Kilatan-kilatan petir kuning besar menyambar di sekeliling atas trafo (beranimasi)
  const bolts = [
    { ox: -22, oy: 42, ang: -0.65, sc: 1.0 },
    { ox: -6,  oy: 34, ang: -0.15, sc: 1.15 },
    { ox: 12,  oy: 36, ang: 0.32,  sc: 1.05 },
    { ox: 24,  oy: 44, ang: 0.75,  sc: 0.92 },
    { ox: -28, oy: 56, ang: -1.05, sc: 0.78 }
  ];
  bolts.forEach((b, idx) => {
    const pulse = 0.82 + 0.24 * Math.sin(t * 22 + idx * 1.9);
    ctx.save();
    ctx.translate(cx + b.ox, y + b.oy);
    ctx.rotate(b.ang + Math.sin(t * 14 + idx) * 0.06);
    ctx.scale(b.sc * pulse, b.sc * pulse);
    ctx.fillStyle = idx % 2 === 0 ? '#FDE047' : '#FACC15';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-6, -15);
    ctx.lineTo(-1, -15);
    ctx.lineTo(-7, -34);
    ctx.lineTo(6, -17);
    ctx.lineTo(1, -17);
    ctx.lineTo(7, -3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  ctx.restore();
}

/* 6. Papan Reklame / Billboard Besar (Perkotaan - Atas, koin di kolong) */
function drawBillboard(ctx, o) {
  const { x, y, width: w, height: h } = o;
  ctx.save();

  const leftPoleX = x + 6;
  const rightPoleX = x + w - 14;
  const groundRelY = CONFIG.GROUND_Y;

  // Dua tiang besi penyangga di tepi luar (sampai ke tanah beserta tapak trapesium)
  for (const px of [leftPoleX, rightPoleX]) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(px, y + 6, 8, groundRelY - (y + 6));
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(px - 6, groundRelY);
    ctx.lineTo(px + 14, groundRelY);
    ctx.lineTo(px + 10, groundRelY - 10);
    ctx.lineTo(px - 2, groundRelY - 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(px - 9, groundRelY - 3, 26, 3);
  }

  // Palang sambungan horizontal ke papan reklame
  ctx.fillStyle = '#334155';
  ctx.fillRect(leftPoleX + 6, y + 18, w - 24, 5);
  ctx.fillRect(leftPoleX + 6, y + h - 18, w - 24, 5);

  // Bingkai & bidang putih papan reklame (batas bawah tepat di y + h = GROUND_Y - 44)
  const boardX = x + 20, boardY = y + 6, boardW = w - 40, boardH = h - 8;
  roundRectPath(ctx, boardX, boardY, boardW, boardH, 2);
  ctx.fillStyle = '#64748B';
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.rect(boardX + 4, boardY + 4, boardW - 8, boardH - 8);
  ctx.clip();
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(boardX + 4, boardY + 4, boardW - 8, boardH - 8);
  // Kilau diagonal putih sesuai referensi PDF
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(boardX + 4, boardY + 4);
  ctx.lineTo(boardX + boardW * 0.68, boardY + 4);
  ctx.lineTo(boardX + boardW * 0.34, boardY + boardH - 4);
  ctx.lineTo(boardX + 4, boardY + boardH - 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/* 7. Batang Pohon Tumbang Berdaun (Hutan / Alam / Sawit - Bawah) */
function drawBatangTumbang(ctx, o, t = 0) {
  const { x, y, width: w, height: h } = o;
  ctx.save();
  ctx.translate(x, y);

  // Bayangan bawah batang kayu
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath();
  ctx.ellipse(w / 2 + 2, h - 1, w * 0.46, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ranting kecil mencuat di atas batang
  ctx.strokeStyle = '#6D4023';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.46, h - 18);
  ctx.lineTo(w * 0.54, 6);
  ctx.moveTo(w * 0.24, h - 18);
  ctx.lineTo(w * 0.18, 7);
  ctx.stroke();

  // Badan utama batang kayu melintang
  ctx.beginPath();
  ctx.moveTo(10, h - 24);
  ctx.quadraticCurveTo(w * 0.5, h - 22, w - 6, h - 18);
  ctx.quadraticCurveTo(w, h - 10, w - 6, h - 2);
  ctx.lineTo(10, h - 2);
  ctx.closePath();
  const bark = ctx.createLinearGradient(0, h - 24, 0, h - 2);
  bark.addColorStop(0, '#7C4A28');
  bark.addColorStop(0.6, '#5C341B');
  bark.addColorStop(1, '#3E2211');
  ctx.fillStyle = bark;
  ctx.fill();

  // Gurat tekstur kulit kayu
  ctx.strokeStyle = '#3B1F0E';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(24, h - 15); ctx.lineTo(58, h - 14);
  ctx.moveTo(46, h - 8);  ctx.lineTo(88, h - 8);
  ctx.moveTo(70, h - 14); ctx.lineTo(w - 12, h - 13);
  ctx.stroke();

  // Penampang kayu terpotong di ujung kiri + lingkaran tahun
  ctx.beginPath();
  ctx.ellipse(10, h - 13, 6.5, 11, -0.08, 0, Math.PI * 2);
  ctx.fillStyle = '#E7BC91';
  ctx.fill();
  ctx.strokeStyle = '#5C341B';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = '#B98352';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(10, h - 13, 3.8, 6.5, -0.08, 0, Math.PI * 2);
  ctx.stroke();

  // Tunas-tunas daun hijau segar
  const sway = Math.sin(t * 3.5) * 0.06;
  const leaves = [
    [26, h - 23, -0.7 + sway, '#84CC16'],
    [34, h - 21, 0.4 + sway, '#65A30D'],
    [62, 8, -0.5 + sway, '#65A30D'],
    [68, 12, 0.5 + sway, '#84CC16'],
    [36, h - 3, 0.8, '#65A30D'],
    [88, h - 19, -0.4 + sway, '#84CC16'],
    [95, h - 16, 0.5 + sway, '#4D7C0F']
  ];
  for (const [lx, ly, rot, col] of leaves) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(0, -4, 3.4, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

/* 8. Tunggul Pohon Besar (Hutan / Alam / Sawit - Bawah) */
function drawTunggulPohon(ctx, o) {
  const { x, y, width: w, height: h } = o;
  const cx = w / 2;
  ctx.save();
  ctx.translate(x, y);

  // Bayangan dasar tunggul
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath();
  ctx.ellipse(cx, h - 1, w * 0.48, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Badan tunggul melebar ke akar bawah
  ctx.beginPath();
  ctx.moveTo(14, 11);
  ctx.quadraticCurveTo(12, h - 12, 3, h - 3);
  ctx.quadraticCurveTo(w * 0.24, h + 1, w * 0.34, h - 4);
  ctx.quadraticCurveTo(cx, h + 2, w * 0.66, h - 4);
  ctx.quadraticCurveTo(w * 0.78, h + 1, w - 3, h - 3);
  ctx.quadraticCurveTo(w - 12, h - 12, w - 14, 11);
  ctx.closePath();
  const sg = ctx.createLinearGradient(0, 10, w, h);
  sg.addColorStop(0, '#854D2E');
  sg.addColorStop(0.55, '#683B21');
  sg.addColorStop(1, '#472614');
  ctx.fillStyle = sg;
  ctx.fill();

  // Gurat akar vertikal
  ctx.strokeStyle = '#3E2010';
  ctx.lineWidth = 1.6;
  for (const rx of [w * 0.32, cx, w * 0.68]) {
    ctx.beginPath();
    ctx.moveTo(rx, 18);
    ctx.quadraticCurveTo(rx + (rx - cx) * 0.25, h - 12, rx + (rx - cx) * 0.4, h - 3);
    ctx.stroke();
  }

  // Permukaan potong kayu terang di atas dengan lingkaran tahun konsentris
  ctx.beginPath();
  ctx.ellipse(cx, 11, w / 2 - 13, 9.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ECC59A';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#683B21';
  ctx.stroke();

  ctx.strokeStyle = '#C68E59';
  ctx.lineWidth = 1.1;
  for (const k of [0.72, 0.45, 0.2]) {
    ctx.beginPath();
    ctx.ellipse(cx, 11, (w / 2 - 13) * k, 9.5 * k, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

/* Helper kanopi & batang pohon besar untuk rintangan atas Hutan (Pohon Ular & Pohon Kukang). */
function drawForestObstacleTreeBase(ctx, cx, groundY, branchY, mirrorBranch = false, t = 0) {
  const dir = mirrorBranch ? -1 : 1;
  const trunkX = cx - dir * 18;
  const sway = Math.sin(t * 1.8) * 2.2;

  ctx.save();
  // Batang utama pohon berakar melebar menjulang di belakang jalur lari sampai menyentuh tanah
  const tg = ctx.createLinearGradient(trunkX - 24, 0, trunkX + 24, 0);
  tg.addColorStop(0, '#5C3A20');
  tg.addColorStop(0.55, '#4A2E19');
  tg.addColorStop(1, '#362010');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.moveTo(trunkX - 30, groundY);
  ctx.quadraticCurveTo(trunkX - 13, groundY - 22, trunkX - 11, branchY - 58);
  ctx.lineTo(trunkX + 12, branchY - 58);
  ctx.quadraticCurveTo(trunkX + 14, groundY - 22, trunkX + 32, groundY);
  ctx.quadraticCurveTo(trunkX + 10, groundY - 3, trunkX, groundY);
  ctx.quadraticCurveTo(trunkX - 10, groundY - 3, trunkX - 30, groundY);
  ctx.closePath();
  ctx.fill();

  // Cabang-cabang atas menyangga kanopi daun (sesuai Hal. 3 PDF)
  ctx.strokeStyle = '#4A2E19';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(trunkX - 4, branchY - 34);
  ctx.quadraticCurveTo(trunkX - 24, branchY - 58, trunkX - 42, branchY - 76);
  ctx.moveTo(trunkX + 4, branchY - 38);
  ctx.quadraticCurveTo(trunkX + 24, branchY - 60, trunkX + 42, branchY - 78);
  ctx.stroke();

  // Dahan melintang rendah pada ketinggian kepala (branchY)
  ctx.strokeStyle = '#5C3A20';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(trunkX, branchY - 4);
  ctx.quadraticCurveTo(cx, branchY - 6, cx + dir * 40, branchY - 3);
  ctx.stroke();

  // Rimbun daun pohon berlapis lebar & organik di atas dahan
  const leafClusters = [
    [trunkX - 52 + sway, branchY - 74, 30, '#1B4319'],
    [trunkX + 52 + sway, branchY - 76, 30, '#1B4319'],
    [trunkX - 32 + sway, branchY - 98, 38, '#214E1E'],
    [trunkX + 30 + sway, branchY - 100, 38, '#214E1E'],
    [trunkX + sway,      branchY - 116, 42, '#285E24'],
    [trunkX - 44 + sway, branchY - 56, 27, '#2D6A27'],
    [trunkX + 42 + sway, branchY - 58, 28, '#2D6A27'],
    [trunkX - 14 + sway, branchY - 82, 36, '#387D31'],
    [trunkX + 18 + sway, branchY - 86, 34, '#387D31'],
    [trunkX + 2 + sway,  branchY - 104, 30, '#468E3B']
  ];
  for (const [lx, ly, lr, lc] of leafClusters) {
    ctx.fillStyle = lc;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* 9. Pohon Rindang dengan Ular Hijau Menggelantung (Hutan / Alam / Sawit - Atas) */
function drawPohonUlar(ctx, o, t = 0) {
  const { x, y, width: w, height: h } = o;
  const cx = x + w / 2;
  const branchY = y + h - 30;
  ctx.save();

  drawForestObstacleTreeBase(ctx, cx, CONFIG.GROUND_Y, branchY, false, t);

  // Ular piton hijau melilit dahan & menjuntai sampai batas bawah (y + h)
  const swing = Math.sin(t * 3.2) * 3.5;
  ctx.save();
  ctx.translate(cx + 6, branchY - 3);

  // Ekor menjuntai di kiri
  ctx.strokeStyle = '#4D8B28';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.quadraticCurveTo(-26 + swing * 0.5, 14, -22 + swing, 24);
  ctx.stroke();

  // Lengkung badan utama menggantung ke bawah (mencapai +28 px -> tepat di y + h)
  ctx.strokeStyle = '#5EA332';
  ctx.lineWidth = 9.5;
  ctx.beginPath();
  ctx.moveTo(-18, -2);
  ctx.bezierCurveTo(-12, 28, 6 + swing * 0.6, 30, 8, 2);
  ctx.stroke();

  // Corak totol hijau tua di badan ular
  ctx.strokeStyle = '#2E5A18';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([4, 6]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Leher & kepala ular terangkat mengawasi di sisi kanan dahan
  ctx.strokeStyle = '#6BB53B';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.quadraticCurveTo(18, 12, 22 + swing * 0.4, 4);
  ctx.stroke();

  // Kepala ular + mata kuning + lidah bercabang merah berkedip
  const hx = 23 + swing * 0.4, hy = 3;
  ctx.fillStyle = '#6BB53B';
  ctx.beginPath();
  ctx.ellipse(hx, hy, 6.5, 4.5, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(hx + 2, hy - 1.2, 1.3, 0, Math.PI * 2);
  ctx.fill();

  if (Math.sin(t * 9) > -0.2) {
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hx + 6, hy);
    ctx.lineTo(hx + 10, hy);
    ctx.lineTo(hx + 12, hy - 1.8);
    ctx.moveTo(hx + 10, hy);
    ctx.lineTo(hx + 12, hy + 1.8);
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}

/* 10. Pohon Rindang dengan Kukang / Lemur Menggelantung (Hutan / Alam / Sawit - Atas) */
function drawPohonKukang(ctx, o, t = 0) {
  const { x, y, width: w, height: h } = o;
  const cx = x + w / 2;
  const branchY = y + h - 32;
  ctx.save();

  drawForestObstacleTreeBase(ctx, cx, CONFIG.GROUND_Y, branchY, true, t);

  // Kukang / lemur bergelantungan terbalik pada dahan rendah
  const swing = Math.sin(t * 2.8) * 0.08;
  ctx.save();
  ctx.translate(cx - 6, branchY - 3);
  ctx.rotate(swing);

  // Ekor panjang belang hitam-putih menjuntai di sisi kanan
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (let seg = 0; seg < 6; seg++) {
    ctx.strokeStyle = seg % 2 === 0 ? '#27272A' : '#F4F4F5';
    const y0 = 10 + seg * 3.6;
    ctx.beginPath();
    ctx.moveTo(11 + Math.sin(seg * 0.5) * 1.5, y0);
    ctx.lineTo(11 + Math.sin((seg + 1) * 0.5) * 1.5, y0 + 3.8);
    ctx.stroke();
  }

  // Empat kaki/tangan mencengkeram dahan di atas
  ctx.strokeStyle = '#6B635B';
  ctx.lineWidth = 4.2;
  for (const px of [-11, -5, 5, 11]) {
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px * 0.85, 13);
    ctx.stroke();
  }

  // Badan melengkung abu-kecoklatan menggantung
  ctx.fillStyle = '#78716C';
  ctx.beginPath();
  ctx.ellipse(0, 16, 13, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E7E5E4';
  ctx.beginPath();
  ctx.ellipse(0, 18, 9, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Kepala kukang menghadap depan-kiri dengan telinga bulat & mata bulat besar khas referensi
  const kx = -13, ky = 17;
  ctx.fillStyle = '#57534E';
  ctx.beginPath();
  ctx.arc(kx - 5.5, ky - 5.5, 3.2, 0, Math.PI * 2);
  ctx.arc(kx + 5.5, ky - 5.5, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#E7E5E4';
  ctx.beginPath();
  ctx.arc(kx, ky, 7.2, 0, Math.PI * 2);
  ctx.fill();

  // Lingkar mata coklat gelap & bola mata besar berkedip sesekali
  const blink = Math.sin(t * 2.3) > 0.96;
  for (const ex of [kx - 2.8, kx + 2.8]) {
    ctx.fillStyle = '#44403C';
    ctx.beginPath();
    ctx.arc(ex, ky - 0.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (!blink) {
      ctx.fillStyle = '#18181B';
      ctx.beginPath();
      ctx.arc(ex, ky - 0.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex + 0.5, ky - 1.0, 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Hidung mungil
  ctx.fillStyle = '#292524';
  ctx.beginPath();
  ctx.arc(kx, ky + 2.5, 1.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}
