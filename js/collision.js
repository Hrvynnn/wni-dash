/* collision.js — fungsi geometri murni (Bab 9). Tanpa efek samping agar mudah diuji (Bab 10).
   Konvensi: kontak tepi dihitung sebagai tumbukan (inklusif). Rect = {x, y, width, height}. */
'use strict';

function aabbCollision(a, b) {
  return a.x <= b.x + b.width &&
         a.x + a.width >= b.x &&
         a.y <= b.y + b.height &&
         a.y + a.height >= b.y;
}

function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.width && py >= r.y && py <= r.y + r.height;
}

function circleCollision(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y;
  const rs = a.radius + b.radius;
  return dx * dx + dy * dy <= rs * rs;      // bandingkan kuadrat: tanpa sqrt
}

function pointInCircle(px, py, c) {
  const dx = px - c.x, dy = py - c.y;
  return dx * dx + dy * dy <= c.radius * c.radius;
}

/* Lingkaran vs AABB: cari titik terdekat pada kotak lalu bandingkan jarak. */
function circleRectCollision(c, r) {
  const qx = Math.max(r.x, Math.min(c.x, r.x + r.width));
  const qy = Math.max(r.y, Math.min(c.y, r.y + r.height));
  const dx = c.x - qx, dy = c.y - qy;
  return dx * dx + dy * dy <= c.radius * c.radius;
}

/* Ray casting (even-odd). */
function pointInPolygon(px, py, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > py) !== (b.y > py)) {
      const crossX = a.x + (b.x - a.x) * (py - a.y) / (b.y - a.y);
      if (px < crossX) inside = !inside;
    }
  }
  return inside;
}

function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1, vy = y2 - y1;
  const wx = px - x1, wy = py - y1;
  const len2 = vx * vx + vy * vy;
  let t = len2 === 0 ? 0 : (wx * vx + wy * vy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function classifyPointInPolygon(px, py, polygon, epsilon = 1e-6) {
  if (polygon.length < 3) return 'outside';
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    if (pointToSegmentDistance(px, py, a.x, a.y, b.x, b.y) <= epsilon) return 'boundary';
  }
  return pointInPolygon(px, py, polygon) ? 'inside' : 'outside';
}

/* Culling (Bab 6): objek digambar hanya bila bounds-nya beririsan dengan viewport. */
function isVisible(bounds, viewport) {
  return aabbCollision(bounds, viewport);
}

/* Memperkecil kotak secara simetris — hitbox yang "adil" sedikit lebih kecil dari gambar. */
function shrinkRect(r, mx, my = mx) {
  return { x: r.x + mx, y: r.y + my, width: Math.max(0, r.width - 2 * mx), height: Math.max(0, r.height - 2 * my) };
}
