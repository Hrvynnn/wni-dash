/* input.js — keyboard, mouse, touch via Pointer Events (Bab 8).
   Event hanya mencatat status; game membacanya di update() lalu memanggil endFrame(). */
'use strict';

const GAME_KEYS = new Set([
  'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape',
  'KeyP', 'KeyM', 'KeyW', 'KeyS', 'KeyT', 'F1', 'Digit1', 'Digit2', 'Digit3', 'Digit4'
]);

class InputHandler {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();        // tombol yang sedang ditekan
    this.pressed = new Set();     // tombol yang baru ditekan pada frame ini
    this.pointer = {
      x: -1, y: -1, down: false, justDown: false, justUp: false,
      id: null, type: 'mouse', startX: 0, startY: 0, inside: false
    };
    this.onFirstGesture = null;   // dipakai untuk membuka AudioContext
    if (canvas) this.attach();
  }

  attach() {
    const c = this.canvas;
    document.addEventListener('keydown', e => {
      if (document.hidden || e.isComposing || !GAME_KEYS.has(e.code)) return;
      e.preventDefault();
      this.gesture();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    document.addEventListener('keyup', e => { this.keys.delete(e.code); });

    c.addEventListener('pointerdown', e => {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      c.focus();
      this.gesture();
      const p = this.canvasPoint(e.clientX, e.clientY);
      this.pointerDown(p.x, p.y, e.pointerType, e.pointerId);
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* abaikan */ }
    });
    c.addEventListener('pointermove', e => {
      const p = this.canvasPoint(e.clientX, e.clientY);
      if (this.pointer.id === null || e.pointerId === this.pointer.id) {
        this.pointerMove(p.x, p.y, e.pointerType);
      }
    });
    const end = (e, cancelled) => {
      if (e.pointerId !== this.pointer.id) return;
      const p = this.canvasPoint(e.clientX, e.clientY);
      this.pointerUp(cancelled ? this.pointer.x : p.x, cancelled ? this.pointer.y : p.y);
    };
    c.addEventListener('pointerup', e => end(e, false));
    c.addEventListener('pointercancel', e => end(e, true));
    c.addEventListener('lostpointercapture', e => end(e, true));
    c.addEventListener('pointerleave', e => { if (!this.pointer.down) this.pointer.inside = false; });
    c.addEventListener('contextmenu', e => e.preventDefault());

    window.addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => this.clear());
  }

  gesture() { if (this.onFirstGesture) this.onFirstGesture(); }

  /* Konversi piksel CSS -> koordinat logis kanvas 960x540 (Kode 8.4). */
  canvasPoint(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) * CONFIG.W / rect.width,
      y: (clientY - rect.top) * CONFIG.H / rect.height
    };
  }

  /* Primitif yang juga dipakai oleh pengujian otomatis (simulasi input). */
  pointerDown(x, y, type = 'mouse', id = 1) {
    const p = this.pointer;
    p.x = x; p.y = y; p.startX = x; p.startY = y;
    p.down = true; p.justDown = true; p.id = id; p.type = type; p.inside = true;
  }
  pointerMove(x, y, type) {
    const p = this.pointer;
    p.x = x; p.y = y; p.inside = true;
    if (type) p.type = type;
  }
  pointerUp(x, y) {
    const p = this.pointer;
    if (!p.down) return;
    p.x = x; p.y = y; p.down = false; p.justUp = true; p.id = null;
  }
  keyDown(code) { this.pressed.add(code); this.keys.add(code); }
  keyUp(code) { this.keys.delete(code); }

  isDown(code) { return this.keys.has(code); }
  wasPressed(code) { return this.pressed.has(code); }
  anyPressed(...codes) { return codes.some(c => this.pressed.has(c)); }

  get dragDistance() {
    return Math.hypot(this.pointer.x - this.pointer.startX, this.pointer.y - this.pointer.startY);
  }

  endFrame() {
    this.pressed.clear();
    this.pointer.justDown = false;
    this.pointer.justUp = false;
  }

  /* Bersihkan status saat blur/pindah tab agar karakter tidak "tersangkut" (Kode 8.3). */
  clear() {
    this.keys.clear();
    this.pressed.clear();
    const p = this.pointer;
    const id = p.id;
    p.down = false; p.justDown = false; p.justUp = false; p.id = null;
    if (this.canvas && id !== null) {
      try { if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id); } catch (e) { /* abaikan */ }
    }
  }
}
