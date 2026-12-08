/* player.js — karakter pemain dengan Finite State Machine & fisika vektor (Bab 4, 7, 11). */
'use strict';

const PLAYER_SIZE = Object.freeze({
  standW: 40, standH: 64,
  crouchW: 46, crouchH: 34
});

class Player {
  constructor(def) {
    this.def = def;
    this.x = CONFIG.PLAYER_X;      // posisi tengah telapak kaki
    this.y = CONFIG.GROUND_Y;
    this.vy = 0;
    this.onGround = true;
    this.crouching = false;
    this.state = 'RUN';            // RUN | JUMP | FALL | CROUCH | HURT
    this.lives = def.maxLives;
    this.maxLives = def.maxLives;
    this.invuln = 0;               // kebal setelah tertabrak (berkedip)
    this.shield = 0;               // perisai MBG (aura biru)
    this.hurtTimer = 0;
    this.animPhase = 0;
    this.squash = 1;               // >1 = stretch (tinggi), <1 = squash (pipih)
    this.jumpBuffer = 0;
    this.coyote = 0;
    this.time = 0;
  }

  get speedMult() { return this.def.speedMult; }
  get jumpVel() { return this.def.jumpVel; }
  get isProtected() { return this.invuln > 0 || this.shield > 0; }

  /* controls = { jumpPressed, crouchHeld }. Mengembalikan event untuk efek suara. */
  update(dt, controls, worldSpeed) {
    const ev = { jumped: false, landed: false, crouched: false };
    this.time += dt;

    // jump buffer & coyote time: input terasa responsif walau sedikit terlalu cepat/lambat
    this.jumpBuffer = controls.jumpPressed ? 0.12 : Math.max(0, this.jumpBuffer - dt);
    this.coyote = this.onGround ? 0.08 : Math.max(0, this.coyote - dt);

    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.vy = -this.jumpVel;
      this.onGround = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.crouching = false;
      this.squash = 1.25;
      ev.jumped = true;
    }

    const wasCrouching = this.crouching;
    this.crouching = this.onGround && controls.crouchHeld;
    if (this.crouching && !wasCrouching) { ev.crouched = true; this.squash = 0.85; }

    if (!this.onGround) {
      let g = CONFIG.GRAVITY;
      if (controls.crouchHeld) g *= 2.4;           // fast-fall saat menekan bawah di udara
      this.vy += g * dt;                            // semi-implicit Euler
      this.y += this.vy * dt;
      if (this.y >= CONFIG.GROUND_Y) {
        this.y = CONFIG.GROUND_Y;
        this.vy = 0;
        this.onGround = true;
        this.squash = 0.78;
        ev.landed = true;
      }
    }

    this.squash += (1 - this.squash) * Math.min(1, dt * 12);
    this.animPhase += dt * (worldSpeed / 24);
    this.invuln = Math.max(0, this.invuln - dt);
    this.shield = Math.max(0, this.shield - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);

    if (this.hurtTimer > 0) this.state = 'HURT';
    else if (!this.onGround) this.state = this.vy < 0 ? 'JUMP' : 'FALL';
    else if (this.crouching) this.state = 'CROUCH';
    else this.state = 'RUN';
    return ev;
  }

  /* AABB dinamis: menyusut saat menunduk (US3). */
  getHitbox() {
    if (this.crouching) {
      return { x: this.x - PLAYER_SIZE.crouchW / 2, y: this.y - PLAYER_SIZE.crouchH,
               width: PLAYER_SIZE.crouchW, height: PLAYER_SIZE.crouchH };
    }
    return { x: this.x - PLAYER_SIZE.standW / 2, y: this.y - PLAYER_SIZE.standH,
             width: PLAYER_SIZE.standW, height: PLAYER_SIZE.standH };
  }

  /* Hitbox tumbukan sedikit lebih kecil dari gambar agar terasa adil. */
  getCollisionBox() { return shrinkRect(this.getHitbox(), 5, 4); }

  hit() {
    if (this.isProtected) return false;
    this.lives = Math.max(0, this.lives - 1);
    this.invuln = CONFIG.INVULN_HIT;
    this.hurtTimer = 0.35;
    return true;
  }

  heal(n = 1) { this.lives = Math.min(this.maxLives, this.lives + n); }

  render(ctx) {
    ctx.save();
    if (this.invuln > 0 && Math.floor(this.time * 14) % 2 === 0) ctx.globalAlpha = 0.35;
    const sy = this.squash, sx = 1 / Math.sqrt(sy);
    drawCharacter(ctx, this.def, this.x, this.y, {
      state: this.state, phase: this.animPhase, t: this.time,
      scaleX: sx, scaleY: sy,
      shadowOffset: (CONFIG.GROUND_Y - this.y) / sy
    });
    ctx.restore();
    if (this.shield > 0) drawShieldAura(ctx, this.x, this.y - (this.crouching ? 18 : 34), this.crouching ? 36 : 46, this.time);
  }
}
