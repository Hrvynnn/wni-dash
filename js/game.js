/* game.js — Orkestrator utama, game loop delta-time ter-clamp, dan Debug Overlay (Bab 7, 10). */
'use strict';

class Game {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.hiDpiEnabled = !!(canvas && options.attachInput !== false);
    this.renderScale = 1;
    if (this.hiDpiEnabled) {
      this.syncCanvasResolution();
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('resize', () => this.syncCanvasResolution());
      }
    }
    const storageBackend = options.storageBackend || pickStorageBackend();
    this.storage = new StorageManager(storageBackend);
    this.audio = new SoundManager(this.storage.data.muted, this.storage.data.volume);
    this.input = new InputHandler(options.attachInput === false ? null : canvas);
    this.input.onFirstGesture = () => {
      this.audio.unlock();
      this.syncMusic();
      this.syncLobbyMedia();
    };

    this.shop = new ShopSystem(this.storage);
    this.gacha = new GachaSystem(this.storage);

    this.scenes = {
      lobby: new LobbyScene(this),
      about: new AboutScene(this),
      menu: new MenuScene(this),
      characters: new CharSelectScene(this),
      shop: new ShopScene(this),
      gacha: new GachaScene(this),
      running: new RunningScene(this),
      quest: new QuestHostScene(this),
      gameover: new GameOverScene(this)
    };

    this.sceneName = 'lobby';
    this.debug = false;
    this.fpsSamples = [];
    this.fps = 60;
    this.lastDt = 0;
    this.scenes.lobby.enter();
  }

  syncMusic() {
    this.audio.musicOn = this.sceneName === 'running' || this.sceneName === 'quest';
  }

  syncLobbyMedia() {
    const usesLobbyBg = this.sceneName === 'lobby' || this.sceneName === 'about' || this.sceneName === 'menu';
    LobbyBackgroundMedia.syncPlayback(usesLobbyBg, 0);
  }

  toggleMute() {
    const next = !this.storage.data.muted;
    if (!next && this.storage.data.volume <= 0) {
      this.storage.setVolume(0.5);
      this.audio.setVolume(0.5);
    }
    this.storage.setMuted(next);
    this.audio.setMuted(next);
    if (!next) this.audio.play('click');
  }

  setVolume(v) {
    const vol = clamp(v, 0, 1);
    this.storage.setVolume(vol);
    this.audio.setVolume(vol);
    if (vol <= 0 && !this.storage.data.muted) {
      this.storage.setMuted(true);
      this.audio.setMuted(true);
    } else if (vol > 0 && this.storage.data.muted) {
      this.storage.setMuted(false);
      this.audio.setMuted(false);
    }
  }

  toggleDebug() {
    this.debug = !this.debug;
    this.audio.play('click');
  }

  changeScene(name) {
    if (!this.scenes[name]) return;
    this.sceneName = name;
    this.syncLobbyMedia();
    if (typeof this.scenes[name].enter === 'function') {
      this.scenes[name].enter();
    }
    this.syncMusic();
  }

  syncCanvasResolution() {
    if (!this.canvas || !this.hiDpiEnabled) return;
    let cssScale = 1;
    if (typeof this.canvas.getBoundingClientRect === 'function') {
      const rect = this.canvas.getBoundingClientRect();
      if (rect && rect.width > 0) cssScale = rect.width / CONFIG.W;
    }
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const nextScale = clamp(Math.max(2, Math.ceil(cssScale * dpr * 2) / 2), 2, 3);
    const targetW = Math.round(CONFIG.W * nextScale);
    const targetH = Math.round(CONFIG.H * nextScale);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.renderScale = nextScale;
  }

  startNewRun() {
    this.scenes.running.reset();
    this.changeScene('running');
  }

  update(dt, rawDt = dt) {
    if (this.hiDpiEnabled) this.syncCanvasResolution();
    this.lastDt = dt;
    if (rawDt > 0) {
      this.fpsSamples.push(1 / rawDt);
      if (this.fpsSamples.length > 30) this.fpsSamples.shift();
      const sum = this.fpsSamples.reduce((a, b) => a + b, 0);
      this.fps = sum / this.fpsSamples.length;
    }

    // Pintasan global
    if (this.input.wasPressed('F1')) {
      this.debug = !this.debug;
      this.audio.play('click');
    }
    if (this.input.wasPressed('KeyM')) {
      this.toggleMute();
    }
    if (this.debug && this.input.wasPressed('KeyT')) {
      this.storage.addTickets(10);
      this.storage.addRp(100000);
      this.audio.play('coin');
    }

    const active = this.scenes[this.sceneName];
    if (active) active.update(dt);

    this.audio.updateMusic(dt);
    this.input.endFrame();
  }

  render(ctx = this.ctx) {
    if (!ctx) return;
    // Reset matriks transformasi ke skala piksel fisik (HiDPI/supersampling) pada ruang logis 960x540 (Kode 7.2)
    const s = (ctx === this.ctx && this.renderScale) ? this.renderScale : 1;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, CONFIG.W, CONFIG.H);

    const active = this.scenes[this.sceneName];
    if (active) active.render(ctx);

    if (this.debug) this.renderDebugOverlay(ctx);
  }

  renderDebugOverlay(ctx) {
    const active = this.scenes[this.sceneName];
    if (active && typeof active.renderDebug === 'function') {
      active.renderDebug(ctx);
    }

    const run = this.scenes.running;
    const p = run.player;
    const hb = p.getCollisionBox();

    ctx.save();
    const ox = 16, oy = 126;
    drawPanel(ctx, ox, oy, 452, 114, {
      fill: 'rgba(2,6,23,0.84)', stroke: '#22c55e', lineWidth: 1.5, radius: 10, shadow: false
    });
    const lines = [
      `DEBUG OVERLAY (F1) · FPS: ${this.fps.toFixed(1)} · dt: ${(this.lastDt * 1000).toFixed(2)} ms`,
      `Scene: ${this.sceneName.toUpperCase()} · Wilayah: ${run.bg.currentRegion.name} (${run.bg.timeLabel})`,
      `Player FSM: ${p.state} · y=${p.y.toFixed(1)} vy=${p.vy.toFixed(0)} · Hitbox: ${hb.width}×${hb.height}`,
      `Render/Culled: ${run.drawnCount}/${run.culledCount} · Next Quest: ${run.questManager.nextAt} m`,
      `Pintasan: [1-4] Quest · [B] Wilayah · [N] Siang/Malam · [T] +Kupon/Rp`
    ];
    lines.forEach((txt, idx) => {
      drawText(ctx, txt, ox + 12, oy + 16 + idx * 20, {
        size: 11, weight: idx === 0 ? 800 : 600,
        color: idx === 0 ? '#4ade80' : (idx === 4 ? '#fde047' : '#e2e8f0'),
        font: 'monospace',
        maxWidth: 428
      });
    });
    ctx.restore();
  }
}

/* Bootstrap permainan utama kecuali sedang dalam mode pengujian otomatis (?test=1). */
const mainCanvas = document.getElementById('gameCanvas');
const appGame = new Game(mainCanvas);
window.WNIDash = { CONFIG, CHARACTER_CATALOG, GACHA_BANNERS, GACHA_PRIZE_LIST, GACHA_POOL, Game, appGame };

let loopLastTime = null;

document.addEventListener('visibilitychange', () => {
  loopLastTime = null;
});

function mainLoop(timestamp) {
  if (!TEST_MODE) {
    if (!document.hidden) {
      if (loopLastTime === null) loopLastTime = timestamp;
      const rawDt = (timestamp - loopLastTime) / 1000;
      loopLastTime = timestamp;
      const dt = Math.min(Math.max(0, rawDt), CONFIG.MAX_DT);
      appGame.update(dt, rawDt);
      appGame.render();
    } else {
      loopLastTime = null;
    }
    requestAnimationFrame(mainLoop);
  }
}

if (!TEST_MODE) {
  requestAnimationFrame(mainLoop);
}
