/* scenes.js — SceneManager dan 7 Scene utama WNI Dash (Bab 7, 8, 9).
   Aturan mutlak: update(dt) memutakhirkan seluruh state; render(ctx) 100% murni (read-only). */
'use strict';

const VIEWPORT_RECT = Object.freeze({ x: 0, y: 0, width: CONFIG.W, height: CONFIG.H });

/* Bilah informasi dompet bersama untuk scene menu, karakter, toko, dan gacha. */
function renderTopBar(ctx, title, subtitle, storage, backBtn, muteBtn, t = 0) {
  drawPanel(ctx, 18, 14, CONFIG.W - 36, 62, { fill: 'rgba(15,23,42,0.9)' });
  if (backBtn) drawButton(ctx, backBtn, t);
  const titleX = backBtn ? backBtn.x + backBtn.width + 18 : 36;
  const maxHeaderW = 508 - titleX;
  drawText(ctx, title, titleX, 36, { size: 22, weight: 900, color: '#f8fafc', maxWidth: maxHeaderW });
  if (subtitle) drawText(ctx, subtitle, titleX, 58, { size: 12, weight: 600, color: '#94a3b8', maxWidth: maxHeaderW });

  // Dompet Rp
  drawPanel(ctx, 520, 23, 178, 44, { fill: 'rgba(30,41,59,0.95)', radius: 12, shadow: false });
  drawCoin(ctx, 544, 45, 12, t * 3);
  drawText(ctx, formatRp(storage.rp), 564, 46, { size: 15, weight: 800, color: '#fde047', maxWidth: 124 });

  // Kupon Gacha Quest
  drawPanel(ctx, 706, 23, 126, 44, { fill: 'rgba(30,41,59,0.95)', radius: 12, shadow: false });
  drawTicket(ctx, 734, 45, 0.85, Math.sin(t * 2.5) * 0.08);
  drawText(ctx, `${storage.tickets} Kupon`, 760, 46, { size: 15, weight: 800, color: '#f5d0fe', maxWidth: 64 });

  if (muteBtn) drawButton(ctx, muteBtn, t);
}

function updateButtons(buttons, input, audio) {
  const p = input.pointer;
  let clicked = null;
  for (const b of buttons) {
    const wasHover = b.hover;
    b.hover = b.enabled !== false && p.inside && pointInRect(p.x, p.y, b);
    if (b.hover && !wasHover && audio) audio.play('hover');
    if (b.hover && p.justDown) clicked = b;
  }
  return clicked;
}

/* ==================== 0A. LOBBY SCENE (Revisi 1 — Halaman 1) ==================== */
class LobbyScene {
  constructor(game) {
    this.game = game;
    this.time = 0;
    this.playBtn = makeButton(691, 318, 215, 79, 'Play', REV1_THEME.PRIMARY, {
      id: 'play', size: 58, weight: 800, padX: 14, align: 'left'
    });
    this.aboutBtn = makeButton(691, 418, 215, 79, 'About', REV1_THEME.PRIMARY, {
      id: 'about', size: 56, weight: 800, padX: 12, align: 'left'
    });
    this.buttons = [this.playBtn, this.aboutBtn];
  }

  enter() {
    LobbyBackgroundMedia.syncPlayback(true, 0);
  }

  update(dt) {
    this.time += dt;
    LobbyBackgroundMedia.syncPlayback(true, this.time);

    const { input, audio } = this.game;
    const hit = updateButtons(this.buttons, input, audio);
    if (hit) {
      audio.play('click');
      if (hit.id === 'play') this.game.changeScene('menu');
      else if (hit.id === 'about') {
        this.game.scenes.about.returnScene = 'lobby';
        this.game.changeScene('about');
      }
      return;
    }
    if (input.anyPressed('Space', 'Enter')) {
      audio.play('click');
      this.game.changeScene('menu');
    }
  }

  render(ctx) {
    LobbyBackgroundMedia.render(ctx);
    drawWniLogo(ctx, 24, 42, 334, 196);
    for (const b of this.buttons) drawFlatMenuButton(ctx, b);
  }
}

/* ==================== 0B. ABOUT SCENE (Revisi 1 — Halaman 2) ==================== */
class AboutScene {
  constructor(game) {
    this.game = game;
    this.time = 0;
    this.backBtn = makeButton(54, 34, 81, 54, '', REV1_THEME.LIGHT, { id: 'back' });
    this.returnScene = 'lobby';
    this.repoUrl = 'https://github.com/Hrvynnn/wni-dash';
    this.repoHover = false;
    this.aboutRuns = Object.freeze([
      Object.freeze({ text: 'Tugas Mata Kuliah Grafika Game (IT9103). WNI Dash adalah game ' }),
      Object.freeze({ text: 'auto-runner', italic: true }),
      Object.freeze({ text: ' 2D berbasis browser bertema keseharian jalanan Indonesia yang mengajak pemain melewati rintangan khas lokal, mengumpulkan koin Rupiah, serta menuntaskan empat ' }),
      Object.freeze({ text: 'mini-game quest', italic: true }),
      Object.freeze({ text: ' interaktif untuk membuka koleksi karakter Gacha Nusantara melalui toko maupun sistem gacha. Dibangun secara modular menggunakan HTML5 Canvas 2D dan Vanilla JavaScript murni tanpa pustaka eksternal, seluruh grafika berlapis ' }),
      Object.freeze({ text: 'parallax', italic: true }),
      Object.freeze({ text: ', animasi lima karakter unik, hingga musik latar pentatoniknya dirender secara prosedural. Kode sumber tersedia di ' }),
      Object.freeze({ text: this.repoUrl, color: REV1_THEME.PRIMARY, weight: 700, underline: true, url: this.repoUrl }),
      Object.freeze({ text: '.' })
    ]);
    this.aboutTextOpt = Object.freeze({
      size: 12.2,
      weight: 600,
      color: '#334155',
      font: REV1_THEME.FONT,
      linkHoverColor: '#c81e1e'
    });
  }

  enter() {
    this.repoHover = false;
    LobbyBackgroundMedia.syncPlayback(true, 0);
  }

  getAboutLayout(ctx) {
    return layoutRichWrappedText(ctx, this.aboutRuns, 74, 212, 554, 19.5, this.aboutTextOpt);
  }

  update(dt) {
    this.time += dt;
    LobbyBackgroundMedia.syncPlayback(true, this.time);

    const { input, audio, ctx, canvas } = this.game;
    const hit = updateButtons([this.backBtn], input, audio);

    const p = input.pointer;
    const wasRepoHover = this.repoHover;
    let overRepo = false;
    if (ctx && p.inside) {
      const layout = this.getAboutLayout(ctx);
      overRepo = layout.linkRects.some(r => pointInRect(p.x, p.y, r));
    }
    this.repoHover = overRepo;
    if (this.repoHover && !wasRepoHover && audio) audio.play('hover');
    if (canvas && canvas.style) {
      canvas.style.cursor = (this.backBtn.hover || this.repoHover) ? 'pointer' : '';
    }

    if (this.repoHover && p.justDown) {
      audio.play('click');
      if (typeof window !== 'undefined' && window.open) {
        window.open(this.repoUrl, '_blank', 'noopener,noreferrer');
      }
      return;
    }

    if (hit === this.backBtn || input.wasPressed('Escape')) {
      if (canvas && canvas.style) canvas.style.cursor = '';
      audio.play('click');
      this.game.changeScene(this.returnScene || 'lobby');
    }
  }

  render(ctx) {
    LobbyBackgroundMedia.render(ctx);
    drawBackArrowButton(ctx, this.backBtn);

    // Header merah "About This Game" & panel isi putih (#FBFAFA)
    ctx.save();
    ctx.fillStyle = REV1_THEME.PRIMARY;
    ctx.fillRect(54, 102, 407, 56);
    ctx.fillStyle = REV1_THEME.LIGHT;
    ctx.fillRect(54, 158, 594, 358);
    ctx.restore();

    drawText(ctx, 'About This Game', 66, 130, {
      size: 35, weight: 800, color: REV1_THEME.LIGHT, font: REV1_THEME.FONT, maxWidth: 384
    });

    drawText(ctx, 'This Game Built For:', 74, 186, {
      size: 18, weight: 800, color: REV1_THEME.DARK_TEXT, font: REV1_THEME.FONT
    });
    const layout = drawRichWrappedText(
      ctx,
      this.aboutRuns,
      74, 212, 554, 19.5,
      Object.assign({}, this.aboutTextOpt, { hoveredUrl: this.repoHover ? this.repoUrl : null })
    );

    const devY = Math.min(416, Math.max(392, layout.endY + 18));
    drawText(ctx, 'Developed By:', 74, devY, {
      size: 18, weight: 800, color: REV1_THEME.DARK_TEXT, font: REV1_THEME.FONT
    });
    drawText(ctx, '• Hervian     • Putra     • Willy', 74, devY + 28, {
      size: 15, weight: 700, color: '#1e293b', font: REV1_THEME.FONT
    });
    drawText(ctx, '• Yosiabes   • Felix', 74, devY + 52, {
      size: 15, weight: 700, color: '#1e293b', font: REV1_THEME.FONT
    });
    drawText(ctx, 'HTML5 Canvas 2D · Vanilla JavaScript', 74, devY + 84, {
      size: 12, weight: 700, color: REV1_THEME.PRIMARY, font: REV1_THEME.FONT
    });

    drawWniLogo(ctx, 682, 362, 233, 137);
  }
}

/* ==================== 1. MENU SCENE (Revisi 1 — Halaman 3) ==================== */
class MenuScene {
  constructor(game) {
    this.game = game;
    this.time = 0;
    this.settingsOpen = false;
    this.draggingVolume = false;
    this.sliderHover = false;

    this.gearBtn = makeButton(867, 24, 72, 56, '', REV1_THEME.PRIMARY, { id: 'settings' });
    this.gearRect = this.gearBtn;
    this.runBtn = makeButton(72, 65, 191, 89, 'Run', REV1_THEME.PRIMARY, {
      id: 'run', size: 66, weight: 800, padX: 13, align: 'left'
    });
    this.storeBtn = makeButton(72, 172, 163, 67, 'Store', REV1_THEME.PRIMARY, {
      id: 'shop', size: 46, weight: 800, padX: 10, align: 'left'
    });
    this.charBtn = makeButton(72, 257, 284, 67, 'Character', REV1_THEME.PRIMARY, {
      id: 'characters', size: 46, weight: 800, padX: 11, align: 'left'
    });
    this.gachaBtn = makeButton(73, 346, 416, 140, 'Gacha', REV1_THEME.PRIMARY, { id: 'gacha' });
    this.buttons = [this.gearBtn, this.runBtn, this.storeBtn, this.charBtn, this.gachaBtn];

    // Komponen modal Settings (Audio, Debug, Control, About)
    const panel = Object.freeze({ x: 200, y: 64, width: 560, height: 412 });
    const innerX = panel.x + 24;
    const innerW = panel.width - 48;
    const audioY = panel.y + 68;
    const debugY = audioY + 64;
    const btnY = panel.y + 342;
    const halfBtnW = (innerW - 20) / 2;

    this.settingsUI = {
      panel,
      closeBtn: makeButton(panel.x + panel.width - 45, panel.y + 9, 36, 36, '', REV1_THEME.PRIMARY, { id: 'settings-close' }),
      audioSliderRect: Object.freeze({ x: innerX + 196, y: audioY + 17, width: 184, height: 20 }),
      audioToggleBtn: makeButton(innerX + innerW - 102, audioY + 12, 88, 30, '', REV1_THEME.JUMP_BAR, { id: 'settings-audio' }),
      debugToggleBtn: makeButton(innerX + innerW - 102, debugY + 12, 88, 30, '', REV1_THEME.JUMP_BAR, { id: 'settings-debug' }),
      aboutBtn: makeButton(innerX, btnY, halfBtnW, 48, 'About', REV1_THEME.PRIMARY, {
        id: 'settings-about', size: 22, weight: 800, align: 'center', padX: 10
      }),
      dismissBtn: makeButton(innerX + halfBtnW + 20, btnY, halfBtnW, 48, 'Close', '#64748B', {
        id: 'settings-dismiss', size: 22, weight: 800, align: 'center', padX: 10
      })
    };
    this.settingsButtons = [
      this.gearBtn,
      this.settingsUI.closeBtn,
      this.settingsUI.audioToggleBtn,
      this.settingsUI.debugToggleBtn,
      this.settingsUI.aboutBtn,
      this.settingsUI.dismissBtn
    ];
  }

  enter() {
    this.settingsOpen = false;
    this.draggingVolume = false;
    this.sliderHover = false;
    LobbyBackgroundMedia.syncPlayback(true, 0);
  }

  closeSettings() {
    this.settingsOpen = false;
    this.draggingVolume = false;
    this.sliderHover = false;
  }

  updateVolumeFromPointer(px) {
    const sl = this.settingsUI.audioSliderRect;
    const ratio = clamp((px - sl.x) / sl.width, 0, 1);
    this.game.setVolume(Math.round(ratio * 20) / 20);
  }

  update(dt) {
    this.time += dt;
    LobbyBackgroundMedia.syncPlayback(true, this.time);

    const { input, audio } = this.game;

    if (this.settingsOpen) {
      // Nonaktifkan hover tombol menu di belakang modal
      for (const b of [this.runBtn, this.storeBtn, this.charBtn, this.gachaBtn]) b.hover = false;

      const p = input.pointer;
      const sl = this.settingsUI.audioSliderRect;
      const sliderHitBox = { x: sl.x - 10, y: sl.y - 8, width: sl.width + 20, height: sl.height + 16 };
      this.sliderHover = p.inside && pointInRect(p.x, p.y, sliderHitBox);

      if (this.sliderHover && p.justDown) {
        this.draggingVolume = true;
        this.updateVolumeFromPointer(p.x);
        return;
      }
      if (this.draggingVolume) {
        if (p.down) {
          this.updateVolumeFromPointer(p.x);
          return;
        }
        this.draggingVolume = false;
        audio.play('click');
        return;
      }

      const hit = updateButtons(this.settingsButtons, input, audio);
      if (hit) {
        if (hit === this.gearBtn || hit === this.settingsUI.closeBtn || hit === this.settingsUI.dismissBtn) {
          audio.play('click');
          this.closeSettings();
        } else if (hit === this.settingsUI.audioToggleBtn) {
          this.game.toggleMute();
        } else if (hit === this.settingsUI.debugToggleBtn) {
          this.game.toggleDebug();
        } else if (hit === this.settingsUI.aboutBtn) {
          audio.play('click');
          this.closeSettings();
          this.game.scenes.about.returnScene = 'menu';
          this.game.changeScene('about');
        }
        return;
      }

      // Klik di luar panel modal menutup Settings
      if (p.justDown && !pointInRect(p.x, p.y, this.settingsUI.panel)) {
        audio.play('click');
        this.closeSettings();
        return;
      }

      if (input.wasPressed('Escape')) {
        audio.play('click');
        this.closeSettings();
      }
      return;
    }

    const hit = updateButtons(this.buttons, input, audio);
    if (hit) {
      audio.play('click');
      if (hit === this.gearBtn) {
        this.settingsOpen = true;
      } else if (hit.id === 'run') {
        this.game.startNewRun();
      } else {
        this.game.changeScene(hit.id);
      }
      return;
    }
    if (input.anyPressed('Space', 'Enter')) {
      audio.play('click');
      this.game.startNewRun();
      return;
    }
    if (input.wasPressed('Escape')) {
      audio.play('click');
      this.game.changeScene('lobby');
    }
  }

  render(ctx) {
    LobbyBackgroundMedia.render(ctx);
    drawGearBox(ctx, this.gearBtn, this.settingsOpen);
    drawFlatMenuButton(ctx, this.runBtn);
    drawFlatMenuButton(ctx, this.storeBtn);
    drawFlatMenuButton(ctx, this.charBtn);
    drawGachaBannerButton(ctx, this.gachaBtn, this.time);
    drawWniLogo(ctx, 682, 362, 233, 137);

    if (this.settingsOpen) {
      drawSettingsModal(ctx, this.settingsUI, {
        muted: this.game.storage.data.muted,
        volume: this.game.storage.data.volume,
        debug: this.game.debug,
        sliderHover: this.sliderHover,
        draggingVolume: this.draggingVolume
      });
    }
  }
}

/* ==================== 2. CHARACTER SELECT SCENE (US1 — Revisi 2 Halaman 2) ==================== */
class CharSelectScene {
  constructor(game) {
    this.game = game;
    this.time = 0;
    this.focusIndex = 0;
    this.backBtn = makeButton(47, 39, 69, 47, '', REV1_THEME.LIGHT, { id: 'back' });
    this.actionBtn = makeButton(318, 459, 224, 62, 'Used', REV1_THEME.DISABLED_BTN, {
      id: 'action', size: 38, weight: 800, align: 'center', padX: 10
    });
    this.playBtn = makeButton(790, 456, 138, 67, 'Run', REV1_THEME.PRIMARY, {
      id: 'run', size: 46, weight: 800, align: 'center', padX: 10
    });
    this.cards = CHARACTER_CATALOG.map((c, i) => ({
      x: 72 + i * 172, y: 132, width: 150, height: 304, char: c, hover: false
    }));
  }

  enter() {
    LobbyBackgroundMedia.init();
    const idx = CHARACTER_CATALOG.findIndex(c => c.id === this.game.storage.selected);
    this.focusIndex = idx >= 0 ? idx : 0;
    this.syncActionButton();
  }

  syncActionButton() {
    const { storage } = this.game;
    const c = CHARACTER_CATALOG[this.focusIndex];
    const owned = storage.owns(c.id);
    const active = storage.selected === c.id;
    if (active) {
      this.actionBtn.label = 'Used';
      this.actionBtn.color = REV1_THEME.DISABLED_BTN;
      this.actionBtn.enabled = false;
    } else if (owned) {
      this.actionBtn.label = 'Use';
      this.actionBtn.color = REV1_THEME.PRIMARY;
      this.actionBtn.enabled = true;
    } else if (typeof c.price === 'number') {
      this.actionBtn.label = 'Store';
      this.actionBtn.color = REV1_THEME.PRIMARY;
      this.actionBtn.enabled = true;
    } else {
      this.actionBtn.label = 'Gacha';
      this.actionBtn.color = REV1_THEME.PRIMARY;
      this.actionBtn.enabled = true;
    }
  }

  triggerAction() {
    const { storage, audio } = this.game;
    const c = CHARACTER_CATALOG[this.focusIndex];
    if (storage.owns(c.id)) {
      if (storage.selected !== c.id) {
        storage.select(c.id);
        audio.play('good');
      }
    } else if (typeof c.price === 'number') {
      audio.play('click');
      if (this.game.scenes.shop && typeof this.game.scenes.shop.focusByCharId === 'function') {
        this.game.scenes.shop.focusByCharId(c.id);
      }
      this.game.changeScene('shop');
      return;
    } else {
      audio.play('click');
      if (this.game.scenes.gacha && typeof this.game.scenes.gacha.focusByCharId === 'function') {
        this.game.scenes.gacha.focusByCharId(c.id);
      }
      this.game.changeScene('gacha');
      return;
    }
    this.syncActionButton();
  }

  update(dt) {
    this.time += dt;
    const { input, audio } = this.game;
    const p = input.pointer;

    for (let i = 0; i < this.cards.length; i++) {
      const card = this.cards[i];
      card.hover = p.inside && pointInRect(p.x, p.y, card);
      if (card.hover && p.justDown) {
        this.focusIndex = i;
        audio.play('click');
      }
    }

    if (input.wasPressed('ArrowLeft')) {
      this.focusIndex = (this.focusIndex + this.cards.length - 1) % this.cards.length;
      audio.play('hover');
    } else if (input.wasPressed('ArrowRight')) {
      this.focusIndex = (this.focusIndex + 1) % this.cards.length;
      audio.play('hover');
    }
    this.syncActionButton();

    const hit = updateButtons([this.backBtn, this.actionBtn, this.playBtn], input, audio);
    if (hit === this.backBtn || input.wasPressed('Escape')) {
      audio.play('click');
      this.game.changeScene('menu');
      return;
    }
    if (hit === this.actionBtn || (input.wasPressed('Enter') && this.actionBtn.enabled)) {
      this.triggerAction();
    } else if (hit === this.playBtn || input.wasPressed('Space')) {
      audio.play('click');
      this.game.startNewRun();
    }
  }

  render(ctx) {
    const { storage } = this.game;
    renderRev2Header(ctx, 'Character', storage, this.backBtn);

    for (let i = 0; i < this.cards.length; i++) {
      const card = this.cards[i];
      const c = card.char;
      const owned = storage.owns(c.id);
      drawRev2CharacterCard(ctx, card, c, {
        selected: this.focusIndex === i,
        owned,
        dimPortrait: !owned,
        showPrice: false,
        t: this.time
      });
    }

    const focused = CHARACTER_CATALOG[this.focusIndex];
    drawText(ctx, focused.name, 71, 490, {
      size: 32, weight: 800, color: REV1_THEME.LIGHT, font: REV1_THEME.FONT, maxWidth: 236
    });
    drawFlatMenuButton(ctx, this.actionBtn);
    drawFlatMenuButton(ctx, this.playBtn);
  }
}

/* ==================== 3. SHOP SCENE (US8 — Revisi 2 Halaman 3) ==================== */
class ShopScene {
  constructor(game) {
    this.game = game;
    this.time = 0;
    this.focusIndex = 0;
    this.pendingFocusId = null;
    this.backBtn = makeButton(47, 39, 69, 47, '', REV1_THEME.LIGHT, { id: 'back' });
    this.buyBtn = makeButton(793, 462, 134, 57, 'Buy', REV1_THEME.DISABLED_BTN, {
      id: 'buy', size: 40, weight: 800, align: 'center', padX: 8
    });
    this.cards = [];
    this.rebuildCards();
  }

  rebuildCards() {
    const items = this.game.shop.listItems();
    this.cards = items.map((c, i) => ({
      char: c,
      x: 75 + i * 159, y: 125, width: 138, height: 315,
      hover: false
    }));
  }

  focusByCharId(charId) {
    this.pendingFocusId = charId;
  }

  enter() {
    LobbyBackgroundMedia.init();
    if (this.pendingFocusId) {
      const idx = this.cards.findIndex(card => card.char.id === this.pendingFocusId);
      if (idx >= 0) this.focusIndex = idx;
      this.pendingFocusId = null;
    } else if (this.focusIndex < 0 || this.focusIndex >= this.cards.length) {
      this.focusIndex = 0;
    }
    this.syncBuyButton();
  }

  syncBuyButton() {
    const card = this.cards[this.focusIndex];
    if (!card) return;
    const st = this.game.shop.canBuy(card.char.id);
    if (st === 'owned') {
      this.buyBtn.label = 'Owned';
      this.buyBtn.color = REV1_THEME.DISABLED_BTN;
      this.buyBtn.size = 30;
      this.buyBtn.enabled = false;
    } else if (st === 'ok') {
      this.buyBtn.label = 'Buy';
      this.buyBtn.color = REV1_THEME.PRIMARY;
      this.buyBtn.size = 40;
      this.buyBtn.enabled = true;
    } else {
      this.buyBtn.label = 'Buy';
      this.buyBtn.color = REV1_THEME.DISABLED_BTN;
      this.buyBtn.size = 40;
      this.buyBtn.enabled = false;
    }
  }

  attemptBuy() {
    const card = this.cards[this.focusIndex];
    if (!card) return;
    const { shop, storage, audio } = this.game;
    const res = shop.buy(card.char.id);
    if (res.ok) {
      storage.select(card.char.id);
      audio.play('buy');
    } else {
      audio.play('deny');
    }
    this.syncBuyButton();
  }

  update(dt) {
    this.time += dt;
    const { input, audio } = this.game;
    const p = input.pointer;

    for (let i = 0; i < this.cards.length; i++) {
      const card = this.cards[i];
      card.hover = p.inside && pointInRect(p.x, p.y, card);
      if (card.hover && p.justDown) {
        this.focusIndex = i;
        audio.play('click');
      }
    }

    if (this.cards.length > 0) {
      if (input.wasPressed('ArrowLeft')) {
        this.focusIndex = (this.focusIndex + this.cards.length - 1) % this.cards.length;
        audio.play('hover');
      } else if (input.wasPressed('ArrowRight')) {
        this.focusIndex = (this.focusIndex + 1) % this.cards.length;
        audio.play('hover');
      }
    }
    this.syncBuyButton();

    const hit = updateButtons([this.backBtn, this.buyBtn], input, audio);
    if (hit === this.backBtn || input.wasPressed('Escape')) {
      audio.play('click');
      this.game.changeScene('menu');
      return;
    }
    if (hit === this.buyBtn || (input.wasPressed('Enter') && this.buyBtn.enabled)) {
      this.attemptBuy();
    }
  }

  render(ctx) {
    const { storage } = this.game;
    renderRev2Header(ctx, 'Store', storage, this.backBtn);

    for (let i = 0; i < this.cards.length; i++) {
      const card = this.cards[i];
      const c = card.char;
      const owned = storage.owns(c.id);
      drawRev2CharacterCard(ctx, card, c, {
        selected: this.focusIndex === i,
        owned,
        dimPortrait: false,
        showPrice: true,
        t: this.time
      });
    }

    const focusedCard = this.cards[this.focusIndex];
    if (focusedCard) {
      const focused = focusedCard.char;
      drawText(ctx, focused.name, 76, 494, {
        size: 34, weight: 800, color: REV1_THEME.LIGHT, font: REV1_THEME.FONT, maxWidth: 320
      });
      drawText(ctx, formatRpComma(focused.price), 776, 494, {
        align: 'right', size: 30, weight: 800, color: REV1_THEME.COIN_GOLD, font: REV1_THEME.FONT, maxWidth: 240
      });
    }
    drawFlatMenuButton(ctx, this.buyBtn);
  }
}

/* ==================== 4. GACHA SCENE (US9 — Revisi 3) ==================== */
class GachaScene {
  constructor(game) {
    this.game = game;
    this.time = 0;
    this.focusIndex = 0;
    this.pendingFocusId = null;
    this.state = 'IDLE';                 // IDLE | SUMMON | REVEAL
    this.summonElapsed = 0;
    this.summonDuration = 2.65;
    this.wheelSoundTick = 0;
    this.meteorPlayed = false;
    this.starsPinged = 0;
    this.revealTime = 0;
    this.lastResult = null;
    this.particles = new ParticleSystem();

    this.backBtn = makeButton(47, 39, 69, 47, '', REV1_THEME.LIGHT, { id: 'back' });
    this.pullBtn = makeButton(788, 460, 131, 52, '10', REV1_THEME.PRIMARY, { id: 'pull' });
    this.skipBtn = makeButton(846, 22, 92, 34, 'SKIP', '#0f172a', { id: 'skip' });

    this.prizeStripRect = Object.freeze({ x: 329, y: 136, width: 87, height: 303 });
    this.showcaseRect = Object.freeze({ x: 421, y: 136, width: 499, height: 303 });

    const cardYs = [139, 263, 386];
    this.bannerCards = GACHA_BANNERS.map((banner, idx) => ({
      banner,
      char: getCharacter(banner.charId),
      x: 38,
      y: cardYs[idx] ?? (139 + idx * 124),
      width: 214,
      height: 110,
      hover: false
    }));
  }

  focusByCharId(charId) {
    this.pendingFocusId = charId;
  }

  get activeBanner() {
    return GACHA_BANNERS[this.focusIndex] || GACHA_BANNERS[0];
  }

  enter() {
    LobbyBackgroundMedia.init();
    if (this.pendingFocusId) {
      const idx = GACHA_BANNERS.findIndex(b => b.charId === this.pendingFocusId || b.id === this.pendingFocusId);
      if (idx >= 0) this.focusIndex = idx;
      this.pendingFocusId = null;
    } else if (this.focusIndex < 0 || this.focusIndex >= GACHA_BANNERS.length) {
      this.focusIndex = 0;
    }
    this.state = 'IDLE';
    this.summonElapsed = 0;
    this.revealTime = 0;
    this.lastResult = null;
    this.particles.clear();
    this.syncPullButton();
  }

  syncPullButton() {
    const banner = this.activeBanner;
    const enough = this.game.storage.tickets >= banner.cost;
    this.pullBtn.label = String(banner.cost);
    this.pullBtn.color = enough ? REV1_THEME.PRIMARY : REV1_THEME.DISABLED_BTN;
    this.pullBtn.enabled = enough;
  }

  startPull() {
    const banner = this.activeBanner;
    const res = this.game.gacha.pull(banner.id);
    if (!res.ok) {
      this.game.audio.play('deny');
      this.syncPullButton();
      return false;
    }
    this.lastResult = res;
    this.state = 'SUMMON';
    this.summonElapsed = 0;
    this.wheelSoundTick = 0;
    this.meteorPlayed = false;
    this.starsPinged = 0;
    this.revealTime = 0;
    this.particles.clear();
    this.syncPullButton();
    return true;
  }

  revealNow() {
    this.state = 'REVEAL';
    this.revealTime = 0;
    const tier = this.lastResult ? this.lastResult.tier : 'Common';
    if (tier === 'Legendary' || tier === 'Epic') {
      this.game.audio.play('jackpot');
    } else {
      this.game.audio.play('reveal');
    }
    const burstCol = tier === 'Legendary' ? '#FECF4A'
      : tier === 'Epic' ? '#D896F8'
      : tier === 'Rare' ? '#5DAD5C'
      : '#CBD5E1';
    this.particles.clear();
    this.particles.burst(480, 246, 42, burstCol, Math.random, { speed: 250, life: 1.15 });
    this.syncPullButton();
  }

  dismissReveal() {
    this.state = 'IDLE';
    this.revealTime = 0;
    this.particles.clear();
    this.syncPullButton();
  }

  update(dt) {
    this.time += dt;
    const { input, audio } = this.game;
    const p = input.pointer;

    if (this.state === 'SUMMON') {
      this.summonElapsed += dt;

      // Efek suara sekuens roda -> meteor -> bintang rarity menyala
      if (this.summonElapsed < 1.35) {
        this.wheelSoundTick -= dt;
        if (this.wheelSoundTick <= 0) {
          const prog = clamp(this.summonElapsed / 1.35, 0, 1);
          this.wheelSoundTick = Math.max(0.085, 0.23 - prog * 0.13);
          audio.play('wheel');
        }
      } else {
        if (!this.meteorPlayed) {
          this.meteorPlayed = true;
          audio.play('meteor');
        }
        const subT = this.summonElapsed - 1.35;
        const tier = this.lastResult ? this.lastResult.tier : 'Common';
        const starTotal = tier === 'Legendary' ? 5 : tier === 'Epic' ? 4 : tier === 'Rare' ? 3 : 2;
        while (this.starsPinged < starTotal && subT >= 0.36 + this.starsPinged * 0.095) {
          this.starsPinged += 1;
          audio.play('starPing');
        }
      }

      const skipHit = updateButtons([this.skipBtn], input, audio);
      if (skipHit === this.skipBtn || input.anyPressed('Space', 'Enter', 'Escape')) {
        audio.play('click');
        this.revealNow();
        return;
      }

      if (this.summonElapsed >= this.summonDuration) {
        this.revealNow();
      }
      return;
    }

    if (this.state === 'REVEAL') {
      this.revealTime += dt;
      this.particles.update(dt);
      if (p.justDown || input.anyPressed('Space', 'Enter', 'Escape')) {
        audio.play('click');
        this.dismissReveal();
      }
      return;
    }

    // State === 'IDLE': interaksi pemilihan 3 kartu banner di kolom kiri
    for (let i = 0; i < this.bannerCards.length; i++) {
      const card = this.bannerCards[i];
      const wasHover = card.hover;
      card.hover = p.inside && pointInRect(p.x, p.y, card);
      if (card.hover && !wasHover) audio.play('hover');
      if (card.hover && p.justDown && this.focusIndex !== i) {
        this.focusIndex = i;
        audio.play('click');
      }
    }

    if (input.anyPressed('ArrowUp', 'ArrowLeft')) {
      this.focusIndex = (this.focusIndex + this.bannerCards.length - 1) % this.bannerCards.length;
      audio.play('hover');
    } else if (input.anyPressed('ArrowDown', 'ArrowRight')) {
      this.focusIndex = (this.focusIndex + 1) % this.bannerCards.length;
      audio.play('hover');
    }

    this.syncPullButton();

    const hit = updateButtons([this.backBtn, this.pullBtn], input, audio);
    if (hit === this.backBtn || input.wasPressed('Escape')) {
      audio.play('click');
      this.game.changeScene('menu');
      return;
    }

    if (hit === this.pullBtn || input.anyPressed('Space', 'Enter')) {
      if (this.pullBtn.enabled) {
        audio.play('click');
        this.startPull();
      } else {
        audio.play('deny');
      }
    } else if (p.justDown && pointInRect(p.x, p.y, this.pullBtn) && !this.pullBtn.enabled) {
      audio.play('deny');
    }
  }

  render(ctx) {
    const { storage } = this.game;

    if (this.state === 'SUMMON') {
      drawRev3SummonSequence(ctx, this.summonElapsed, this.summonDuration, this.lastResult);
      drawRev3SkipButton(ctx, this.skipBtn);
      return;
    }

    if (this.state === 'REVEAL' && this.lastResult) {
      drawRev3EpiphanyReveal(ctx, this.lastResult, this.revealTime, storage);
      this.particles.render(ctx);
      return;
    }

    // Tampilan utama Gacha Revisi 3 (sesuai Referensi_Revisi3.pdf)
    renderRev2Header(ctx, 'Gacha', storage, this.backBtn, 387);

    for (let i = 0; i < this.bannerCards.length; i++) {
      const card = this.bannerCards[i];
      drawRev3MiniBannerCard(ctx, card, card.banner, card.char, {
        selected: this.focusIndex === i,
        t: this.time
      });
    }

    drawRev3PrizeStrip(ctx, this.prizeStripRect);

    const activeCard = this.bannerCards[this.focusIndex] || this.bannerCards[0];
    drawRev3MainShowcase(ctx, this.showcaseRect, activeCard.banner, activeCard.char, this.time);

    drawRev3PullButton(ctx, this.pullBtn, activeCard.banner.cost);
  }
}

/* ==================== 5. RUNNING SCENE (US2–US6, Revisi 4) ==================== */
class RunningScene {
  constructor(game) {
    this.game = game;
    this.bg = new ParallaxBackground();
    this.particles = new ParticleSystem();
    this.spawner = new Spawner();
    this.questManager = new QuestManager();
    // Zona sentuh tak terlihat (tanpa kotak visual agar layar bersih sesuai PDF Revisi 4)
    this.touchJumpRect = { x: CONFIG.W / 2, y: CONFIG.H - 160, width: CONFIG.W / 2, height: 160 };
    this.touchCrouchRect = { x: 64, y: CONFIG.H - 140, width: CONFIG.W / 2 - 64, height: 140 };
    // Tombol Pause kecil transparan di sudut kiri bawah & kartu menu jeda bertema REV1_THEME
    this.pauseBtn = makeButton(16, CONFIG.H - 50, 34, 34, 'II', '#0f172a', { size: 13 });
    this.pauseCardRect = Object.freeze({ x: CONFIG.W / 2 - 210, y: 127, width: 420, height: 286 });
    this.resumeBtn = makeButton(CONFIG.W / 2 - 178, 247, 356, 60, 'LANJUTKAN', REV1_THEME.PRIMARY, {
      sub: 'Tekan P / Spasi', size: 20, subSize: 11.5, align: 'center', padX: 14
    });
    this.quitBtn = makeButton(CONFIG.W / 2 - 178, 323, 356, 56, 'KE MENU UTAMA', REV1_THEME.DARK_BG, {
      size: 18, align: 'center', padX: 14
    });
    this.reset();
  }

  reset() {
    const def = getCharacter(this.game.storage.selected);
    this.player = new Player(def);
    this.bg.reset();
    this.particles.clear();
    this.spawner.reset();
    this.questManager.reset();
    this.obstacles = [];
    this.coins = [];
    this.powerups = [];
    this.time = 0;
    this.baseSpeed = CONFIG.BASE_SPEED;
    this.worldSpeed = CONFIG.BASE_SPEED * def.speedMult;
    this.distance = 0;
    this.sessionCoinsRp = 0;
    this.sessionQuestRp = 0;
    this.sessionTickets = 0;
    this.sessionQuestsWon = 0;
    this.paused = false;
    this.shakeTimer = 0;
    this.bannerText = '';
    this.bannerTimer = 0;
    this.lastRegionId = this.bg.currentRegionId;
    this.drawnCount = 0;
    this.culledCount = 0;
    this.touchJumpActive = false;
    this.touchCrouchActive = false;
  }

  /* Dipanggil setelah keluar dari QuestScene agar pemain kembali berlari dengan aman. */
  resumeFromQuest(success) {
    this.player.onGround = true;
    this.player.y = CONFIG.GROUND_Y;
    this.player.vy = 0;
    this.player.crouching = false;
    this.player.invuln = CONFIG.INVULN_QUEST;
    // Bersihkan rintangan yang terlalu dekat di depan pemain
    this.obstacles = this.obstacles.filter(o => o.x > CONFIG.PLAYER_X + 320);
    this.spawner.timer = Math.max(this.spawner.timer, 1.1);
    if (success) {
      this.sessionTickets += 1;
      this.sessionQuestsWon += 1;
      this.sessionQuestRp += CONFIG.QUEST_BONUS_RP;
      this.bannerText = `Quest Sukses! +1 Kupon Gacha & +${formatRp(CONFIG.QUEST_BONUS_RP)}!`;
    } else {
      this.bannerText = 'Quest Gagal! Tetap fokus berlari menuju misi berikutnya!';
    }
    this.bannerTimer = 2.8;
  }

  triggerQuest(forcedType = null) {
    const quest = this.questManager.create(forcedType);
    this.questManager.advance();
    this.game.audio.play('siren');
    this.game.scenes.quest.startWith(quest);
    this.game.changeScene('quest');
  }

  finishRun() {
    const distMeters = Math.floor(this.distance);
    const distBonus = distMeters * CONFIG.DISTANCE_BONUS_RP;
    const isNewRecord = this.game.storage.recordRun(distMeters, distBonus);
    this.game.audio.play('gameover');
    this.game.scenes.gameover.setSummary({
      distance: distMeters,
      coinsRp: this.sessionCoinsRp,
      questRp: this.sessionQuestRp,
      distBonusRp: distBonus,
      tickets: this.sessionTickets,
      questsWon: this.sessionQuestsWon,
      isNewRecord
    });
    this.game.changeScene('gameover');
  }

  update(dt) {
    const { input, audio, storage } = this.game;
    const p = input.pointer;

    if (input.anyPressed('KeyP', 'Escape')) {
      this.paused = !this.paused;
      audio.play('click');
      return;
    }

    if (this.paused) {
      const hit = updateButtons([this.resumeBtn, this.quitBtn], input, audio);
      if (hit === this.resumeBtn || input.wasPressed('Space')) {
        this.paused = false;
        audio.play('click');
      } else if (hit === this.quitBtn) {
        this.paused = false;
        audio.play('click');
        this.game.changeScene('menu');
      }
      return;
    }

    // Tombol jeda kecil di pojok kanan atas
    const pauseHit = updateButtons([this.pauseBtn], input, null);
    if (pauseHit === this.pauseBtn) {
      this.paused = true;
      audio.play('click');
      return;
    }

    // Kontrol layar sentuh / klik tombol virtual di kanvas
    this.touchJumpActive = p.down && pointInRect(p.x, p.y, this.touchJumpRect);
    this.touchCrouchActive = p.down && pointInRect(p.x, p.y, this.touchCrouchRect);
    const pointerJumpJust = p.justDown && pointInRect(p.x, p.y, this.touchJumpRect);

    const jumpPressed = input.anyPressed('Space', 'ArrowUp', 'KeyW') || pointerJumpJust;
    const crouchHeld = input.isDown('ArrowDown') || input.isDown('KeyS') || this.touchCrouchActive;

    this.time += dt;
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    this.baseSpeed = Math.min(CONFIG.MAX_SPEED, this.baseSpeed + CONFIG.SPEED_GAIN * dt);
    this.worldSpeed = this.baseSpeed * this.player.speedMult;
    this.distance += (this.worldSpeed * dt) / CONFIG.PX_PER_METER;

    this.bg.update(dt, this.worldSpeed, this.distance);
    if (this.bg.currentRegionId !== this.lastRegionId) {
      this.lastRegionId = this.bg.currentRegionId;
      this.bannerText = `Wilayah Baru: ${this.bg.currentRegion.name}`;
      this.bannerTimer = 2.4;
    }

    const ev = this.player.update(dt, { jumpPressed, crouchHeld }, this.worldSpeed);
    if (ev.jumped) {
      audio.play('jump');
      this.particles.burst(this.player.x, CONFIG.GROUND_Y, 8, '#cbd5e1', Math.random, { speed: 110, life: 0.35, lift: 30 });
    }
    if (ev.crouched) audio.play('crouch');
    if (ev.landed) {
      this.particles.burst(this.player.x, CONFIG.GROUND_Y, 6, '#94a3b8', Math.random, { speed: 90, life: 0.25, lift: 10 });
    }

    this.spawner.update(dt, this);

    // Gerakkan entitas sesuai worldSpeed * dt
    const dx = this.worldSpeed * dt;
    for (const o of this.obstacles) o.x -= dx;
    for (const c of this.coins) c.x -= dx;
    for (const pw of this.powerups) pw.x -= dx;

    // Deteksi tumbukan (Bab 9)
    const playerColBox = this.player.getCollisionBox();
    const playerHitBox = this.player.getHitbox();

    for (const o of this.obstacles) {
      if (o.dead) continue;
      if (aabbCollision(playerColBox, o.getHitbox())) {
        if (this.player.shield > 0) {
          o.dead = true;
          audio.play('good');
          this.particles.burst(o.x + o.width / 2, o.y + o.height / 2, 16, '#38bdf8', Math.random);
          this.particles.float(this.player.x, this.player.y - 70, 'DITANGKIS!', '#7dd3fc');
        } else if (this.player.hit()) {
          audio.play('hit');
          this.shakeTimer = 0.28;
          this.particles.burst(this.player.x + 12, this.player.y - 30, 18, '#ef4444', Math.random);
          this.particles.float(this.player.x, this.player.y - 72, '-1 NYAWA!', '#fca5a5');
          if (this.player.lives <= 0) {
            this.finishRun();
            return;
          }
        }
      }
    }

    for (const c of this.coins) {
      if (!c.dead && circleRectCollision(c, playerHitBox)) {
        c.dead = true;
        this.sessionCoinsRp += CONFIG.COIN_VALUE;
        storage.addRp(CONFIG.COIN_VALUE);
        audio.play('coin');
        this.particles.burst(c.x, c.y, 7, '#FECF4A', Math.random, { speed: 120, life: 0.35 });
        this.particles.float(c.x, c.y - 14, `+${CONFIG.COIN_VALUE}`, '#FECF4A', {
          size: 22, stroke: '#854D0E', strokeWidth: 5, vy: -44, vx: 14, life: 0.9
        });
      }
    }

    for (const pw of this.powerups) {
      if (!pw.dead && circleRectCollision(pw, playerHitBox)) {
        pw.dead = true;
        this.player.heal(1);
        this.player.shield = 4.5;
        audio.play('power');
        this.particles.burst(pw.x, pw.y, 18, '#4ade80', Math.random, { speed: 180, life: 0.6 });
        this.particles.float(pw.x, pw.y - 18, '+NYAWA & KEBAL!', '#86efac');
      }
    }

    // Pembersihan entitas yang mati atau lewat batas kiri (Kode Soal 7)
    this.obstacles = this.obstacles.filter(o => !o.dead && o.x + o.width > -160);
    this.coins = this.coins.filter(c => !c.dead && c.x + c.radius > -40);
    this.powerups = this.powerups.filter(pw => !pw.dead && pw.x + pw.radius > -60);

    // Klasifikasi visibilitas culling di update() agar render() tetap murni
    let drawn = 0, culled = 0;
    for (const list of [this.obstacles, this.coins, this.powerups]) {
      for (const ent of list) {
        ent.visible = isVisible(ent.bounds, VIEWPORT_RECT);
        if (ent.visible) drawn++; else culled++;
      }
    }
    this.drawnCount = drawn;
    this.culledCount = culled;

    this.particles.update(dt, this.worldSpeed);

    // Pintasan pengembang saat Debug Mode aktif ([1-4] Quest, [B] Ganti Wilayah, [N] Siang/Malam)
    if (this.game.debug) {
      QUEST_ORDER.forEach((qType, idx) => {
        if (input.wasPressed(`Digit${idx + 1}`)) this.triggerQuest(qType);
      });
      if (input.wasPressed('KeyB')) {
        const reg = this.bg.cycleRegionDebug();
        this.lastRegionId = reg.id;
        this.bannerText = `Debug Wilayah: ${reg.name}`;
        this.bannerTimer = 2.0;
        audio.play('click');
      }
      if (input.wasPressed('KeyN')) {
        this.bg.cycleDayNightDebug();
        this.bannerText = `Debug Waktu: ${this.bg.timeLabel}`;
        this.bannerTimer = 2.0;
        audio.play('click');
      }
    }

    // Pemicu Quest otomatis berdasarkan milestone jarak (US6)
    if (this.game.sceneName === 'running' && this.questManager.shouldTrigger(this.distance)) {
      this.triggerQuest();
    }
  }

  renderWorld(ctx) {
    ctx.save();
    if (this.shakeTimer > 0) {
      const mag = this.shakeTimer * 22;
      ctx.translate(Math.sin(this.time * 75) * mag, Math.cos(this.time * 60) * mag * 0.6);
    }
    this.bg.render(ctx);
    for (const o of this.obstacles) if (o.visible !== false) o.render(ctx, this.time);
    for (const c of this.coins) if (c.visible !== false) c.render(ctx, this.time);
    for (const pw of this.powerups) if (pw.visible !== false) pw.render(ctx, this.time);
    this.player.render(ctx);
    this.particles.render(ctx);
    ctx.restore();
  }

  renderHud(ctx) {
    drawRev4GameplayHud(ctx, this);

    if (this.paused) {
      const { x: px, y: py, width: pw, height: ph } = this.pauseCardRect;
      ctx.save();
      ctx.fillStyle = 'rgba(22, 24, 33, 0.76)';
      ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);

      // Kartu utama putih datar (#FBFAFA) dengan bayangan lembut khas tema WNI Dash
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
      ctx.shadowBlur = 26;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = REV1_THEME.LIGHT;
      ctx.fillRect(px, py, pw, ph);
      ctx.restore();

      // Blok header merah (#ED5757)
      ctx.fillStyle = REV1_THEME.PRIMARY;
      ctx.fillRect(px, py, pw, 64);
      drawText(ctx, 'PERMAINAN DIJEDA', CONFIG.W / 2, py + 33, {
        align: 'center', size: 26, weight: 800, color: REV1_THEME.LIGHT, font: REV1_THEME.FONT
      });

      // Pita info progres sesi lari di bawah header
      const stripY = py + 64;
      const stripH = 34;
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(px, stripY, pw, stripH);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(px, stripY + stripH - 1, pw, 1);
      drawText(ctx, `Jarak: ${Math.floor(this.distance)} m  ·  ${this.bg.currentRegion.name}`, CONFIG.W / 2, stripY + stripH / 2 + 0.5, {
        align: 'center', size: 12.5, weight: 700, color: '#475569', font: REV1_THEME.FONT, maxWidth: pw - 36
      });

      drawFlatMenuButton(ctx, this.resumeBtn);
      drawFlatMenuButton(ctx, this.quitBtn);
      ctx.restore();
    }
  }

  render(ctx) {
    this.renderWorld(ctx);
    this.renderHud(ctx);
  }

  renderDebug(ctx) {
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2;
    // Garis pijak tanah
    ctx.strokeStyle = 'rgba(148,163,184,0.5)';
    ctx.beginPath(); ctx.moveTo(0, CONFIG.GROUND_Y); ctx.lineTo(CONFIG.W, CONFIG.GROUND_Y); ctx.stroke();

    // Hitbox pemain: kuning saat menunduk, hijau saat berdiri
    const ph = this.player.getCollisionBox();
    ctx.strokeStyle = this.player.crouching ? '#facc15' : '#22c55e';
    ctx.strokeRect(ph.x, ph.y, ph.width, ph.height);

    // Hitbox rintangan (merah)
    ctx.strokeStyle = '#ef4444';
    for (const o of this.obstacles) {
      const oh = o.getHitbox();
      ctx.strokeRect(oh.x, oh.y, oh.width, oh.height);
    }

    // Hitbox lingkaran koin & power-up (biru)
    ctx.strokeStyle = '#38bdf8';
    for (const c of this.coins) {
      ctx.beginPath(); ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2); ctx.stroke();
    }
    for (const pw of this.powerups) {
      ctx.beginPath(); ctx.arc(pw.x, pw.y, pw.radius, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
}

/* ==================== 6. QUEST HOST SCENE (US6, US7) ==================== */
class QuestHostScene {
  constructor(game) {
    this.game = game;
    this.quest = null;
    this.phase = 'INTRO';      // INTRO | ACTIVE | OUTRO
    this.phaseTimer = 0;
    this.rewardApplied = false;
  }

  startWith(quest) {
    this.quest = quest;
    this.phase = 'INTRO';
    this.phaseTimer = 0.85;
    this.rewardApplied = false;
  }

  applyQuestOutcome() {
    if (this.rewardApplied || !this.quest) return;
    this.rewardApplied = true;
    const { storage, audio } = this.game;
    if (this.quest.success) {
      storage.addTickets(1);
      storage.addRp(CONFIG.QUEST_BONUS_RP);
      storage.addQuestCleared();
      audio.play('win');
    } else {
      audio.play('lose');
    }
  }

  update(dt) {
    if (!this.quest) {
      this.game.changeScene('running');
      return;
    }
    const { input, audio } = this.game;

    if (this.phase === 'INTRO') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0 || input.wasPressed('Space')) {
        this.phase = 'ACTIVE';
      }
      return;
    }

    if (this.phase === 'ACTIVE') {
      this.quest.update(dt, input);
      while (this.quest.sounds.length > 0) audio.play(this.quest.sounds.shift());
      if (this.quest.finished) {
        this.applyQuestOutcome();
        this.phase = 'OUTRO';
        this.phaseTimer = 1.25;
      }
      return;
    }

    if (this.phase === 'OUTRO') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0 || input.anyPressed('Space', 'Enter') || input.pointer.justDown) {
        const won = this.quest.success;
        this.game.scenes.running.resumeFromQuest(won);
        this.game.changeScene('running');
      }
    }
  }

  render(ctx) {
    if (!this.quest) return;
    if (this.phase === 'INTRO') {
      this.game.scenes.running.renderWorld(ctx);
      ctx.fillStyle = 'rgba(2,6,23,0.72)';
      ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);
      drawPanel(ctx, CONFIG.W / 2 - 280, 175, 560, 190, { fill: 'rgba(15,23,42,0.96)', stroke: this.quest.color, lineWidth: 3 });
      drawText(ctx, '★ QUEST DARURAT MUNCUL! ★', CONFIG.W / 2, 220, { align: 'center', size: 18, weight: 900, color: '#fde047' });
      drawText(ctx, this.quest.title, CONFIG.W / 2, 262, { align: 'center', size: 28, weight: 900, color: this.quest.color });
      drawWrappedText(ctx, this.quest.instruction, CONFIG.W / 2, 304, 500, 20, { align: 'center', size: 14, weight: 600, color: '#e2e8f0' });
      return;
    }

    this.quest.render(ctx);

    if (this.phase === 'OUTRO') {
      ctx.fillStyle = 'rgba(2,6,23,0.68)';
      ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);
      const ok = this.quest.success;
      drawPanel(ctx, CONFIG.W / 2 - 260, 170, 520, 200, {
        fill: 'rgba(15,23,42,0.96)', stroke: ok ? '#22c55e' : '#ef4444', lineWidth: 3
      });
      drawText(ctx, ok ? 'MISI BERHASIL!' : 'MISI GAGAL!', CONFIG.W / 2, 214,
        { align: 'center', size: 30, weight: 900, color: ok ? '#4ade80' : '#f87171' });
      drawText(ctx, this.quest.reason, CONFIG.W / 2, 250, { align: 'center', size: 15, weight: 600, color: '#e2e8f0' });
      if (ok) {
        drawTicket(ctx, CONFIG.W / 2 - 120, 298, 1.0, -0.1);
        drawText(ctx, `+1 Kupon Gacha & +${formatRp(CONFIG.QUEST_BONUS_RP)}`, CONFIG.W / 2 + 16, 298,
          { align: 'center', size: 18, weight: 900, color: '#fde047' });
      } else {
        drawText(ctx, 'Lanjutkan lari menuju Quest berikutnya!', CONFIG.W / 2, 298,
          { align: 'center', size: 15, weight: 700, color: '#cbd5e1' });
      }
      drawText(ctx, 'Kembali berlari otomatis...', CONFIG.W / 2, 342, { align: 'center', size: 12, weight: 600, color: '#94a3b8' });
    }
  }

  renderDebug(ctx) {
    if (this.quest && this.phase === 'ACTIVE') this.quest.renderDebug(ctx);
  }
}

/* ==================== 7. GAME OVER SCENE (US11) ==================== */
class GameOverScene {
  constructor(game) {
    this.game = game;
    this.time = 0;
    this.summary = { distance: 0, coinsRp: 0, questRp: 0, distBonusRp: 0, tickets: 0, questsWon: 0, isNewRecord: false };
    this.cardRect = Object.freeze({ x: 180, y: 34, width: 600, height: 472 });
    this.retryBtn = makeButton(208, 412, 216, 66, 'MAIN LAGI', REV1_THEME.PRIMARY, {
      sub: 'Tekan Spasi', size: 20, subSize: 12, align: 'center', padX: 12
    });
    this.gachaBtn = makeButton(438, 412, 172, 66, 'KE GACHA', REV1_THEME.RARITY.Epic, {
      sub: '0 Kupon', size: 18, subSize: 12, align: 'center', padX: 10
    });
    this.menuBtn = makeButton(624, 412, 128, 66, 'MENU', REV1_THEME.DARK_BG, {
      sub: 'Esc', size: 18, subSize: 12, align: 'center', padX: 10
    });
  }

  setSummary(s) { this.summary = s; }

  enter() {
    this.time = 0;
    const t = this.game.storage.tickets;
    this.gachaBtn.sub = `${t} Kupon`;
  }

  update(dt) {
    this.time += dt;
    const { input, audio, storage } = this.game;
    this.gachaBtn.sub = `${storage.tickets} Kupon`;
    const hit = updateButtons([this.retryBtn, this.gachaBtn, this.menuBtn], input, audio);

    if (hit === this.retryBtn || input.anyPressed('Space', 'Enter')) {
      audio.play('click');
      this.game.startNewRun();
    } else if (hit === this.gachaBtn) {
      audio.play('click');
      this.game.changeScene('gacha');
    } else if (hit === this.menuBtn || input.wasPressed('Escape')) {
      audio.play('click');
      this.game.changeScene('menu');
    }
  }

  render(ctx) {
    const { storage } = this.game;
    const s = this.summary;
    const { x: cx, y: cy, width: cw, height: ch } = this.cardRect;
    const innerLeft = cx + 28;
    const innerRight = cx + cw - 28;
    const innerW = cw - 56;

    // Latar dunia terakhir diredupkan sesuai palet gelap REV1_THEME
    this.game.scenes.running.renderWorld(ctx);
    ctx.save();
    ctx.fillStyle = 'rgba(22, 24, 33, 0.78)';
    ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);

    // Kartu utama putih datar (#FBFAFA) dengan bayangan lembut khas tema WNI Dash
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = REV1_THEME.LIGHT;
    ctx.fillRect(cx, cy, cw, ch);
    ctx.restore();

    // Blok header merah (#ED5757)
    ctx.fillStyle = REV1_THEME.PRIMARY;
    ctx.fillRect(cx, cy, cw, 70);
    drawText(ctx, 'GAME OVER', CONFIG.W / 2, cy + 36, {
      align: 'center', size: 38, weight: 800, color: REV1_THEME.LIGHT, font: REV1_THEME.FONT
    });

    // Pita status rekor jarak di bawah header
    const stripY = cy + 70;
    const stripH = 36;
    if (s.isNewRecord) {
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(cx, stripY, cw, stripH);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(cx, stripY + stripH - 1.5, cw, 1.5);
      drawText(ctx, '★ REKOR JARAK BARU! ★', CONFIG.W / 2, stripY + stripH / 2 + 0.5, {
        align: 'center', size: 13.5, weight: 800, color: '#B45309', font: REV1_THEME.FONT
      });
    } else {
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(cx, stripY, cw, stripH);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(cx, stripY + stripH - 1, cw, 1);
      drawText(ctx, `Rekor Terbaik: ${storage.data.highScore} m`, CONFIG.W / 2, stripY + stripH / 2 + 0.5, {
        align: 'center', size: 13.5, weight: 700, color: '#475569', font: REV1_THEME.FONT
      });
    }

    // Rincian hasil lari
    const rows = [
      ['Jarak Tempuh', `${s.distance} m`, REV1_THEME.PRIMARY],
      ['Koin Rp Dikumpulkan', `+${formatRp(s.coinsRp)}`, '#2E8B57'],
      ['Bonus Jarak Tempuh', `+${formatRp(s.distBonusRp)}`, '#2E8B57'],
      ['Hadiah Quest Selesai', `${s.questsWon} Misi (+${formatRp(s.questRp)})`, '#2B6CB0'],
      ['Kupon Gacha Diraih', `+${s.tickets} Kupon`, '#9333EA']
    ];

    rows.forEach(([label, val, col], idx) => {
      const y = 166 + idx * 38;
      if (idx < rows.length - 1) {
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(innerLeft, y + 19, innerW, 1);
      }
      drawText(ctx, label, innerLeft, y, {
        size: 14.5, weight: 700, color: '#334155', font: REV1_THEME.FONT
      });
      drawText(ctx, val, innerRight, y, {
        align: 'right', size: 15.5, weight: 800, color: col, font: REV1_THEME.FONT
      });
    });

    // Kotak highlight Total Saldo Rp bergaya dompet gelap REV1_THEME
    const walletY = 346;
    const walletH = 44;
    ctx.fillStyle = REV1_THEME.DARK_BG;
    ctx.fillRect(innerLeft, walletY, innerW, walletH);
    ctx.fillStyle = REV1_THEME.PRIMARY;
    ctx.fillRect(innerLeft, walletY, 5, walletH);
    drawFlatRpCoin(ctx, innerLeft + 24, walletY + walletH / 2, 11.5);
    drawText(ctx, 'Total Saldo Rp Sekarang', innerLeft + 44, walletY + walletH / 2 + 0.5, {
      size: 14.5, weight: 700, color: REV1_THEME.LIGHT, font: REV1_THEME.FONT
    });
    drawText(ctx, formatRp(storage.rp), innerRight - 16, walletY + walletH / 2 + 0.5, {
      align: 'right', size: 17, weight: 800, color: REV1_THEME.COIN_GOLD, font: REV1_THEME.FONT, maxWidth: 220
    });

    // Tombol aksi datar sesuai tema Revisi 1–4
    drawFlatMenuButton(ctx, this.retryBtn);
    drawFlatMenuButton(ctx, this.gachaBtn);
    drawFlatMenuButton(ctx, this.menuBtn);
    ctx.restore();
  }
}
