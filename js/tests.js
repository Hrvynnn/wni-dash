/* tests.js — Suite Pengujian Unit & Integrasi Otomatis (Bab 10, aktif dengan URL ?test=1). */
'use strict';

function assertEqual(actual, expected, msg = '') {
  if (actual !== expected) {
    throw new Error(`${msg} — diharapkan ${JSON.stringify(expected)}, aktual ${JSON.stringify(actual)}`);
  }
}

function assertNear(actual, expected, eps = 1e-2, msg = '') {
  if (Math.abs(actual - expected) > eps) {
    throw new Error(`${msg} — diharapkan ~${expected} (±${eps}), aktual ${actual}`);
  }
}

function assertTrue(cond, msg = '') {
  if (!cond) throw new Error(msg || 'Kondisi bernilai false');
}

function createTestRunner() {
  const results = [];
  function test(name, body) {
    try {
      body();
      results.push({ name, status: 'LULUS', detail: 'OK' });
    } catch (err) {
      results.push({ name, status: 'GAGAL', detail: err.message });
    }
  }
  function report() {
    console.table(results);
    const failed = results.filter(r => r.status === 'GAGAL').length;
    return { passed: results.length - failed, failed, total: results.length, results };
  }
  return { test, report };
}

/* Perekam pemanggilan konteks Canvas 2D (pola Kode 10.8). */
function recordCanvasCalls(ctx, fn) {
  const tracked = ['fillRect', 'fillText', 'translate', 'rotate', 'scale', 'clip', 'save', 'restore'];
  const originals = new Map();
  const calls = [];
  try {
    for (const name of tracked) {
      originals.set(name, ctx[name]);
      ctx[name] = function (...args) {
        calls.push({ name, args });
        return originals.get(name).apply(this, args);
      };
    }
    fn();
  } finally {
    for (const [name, orig] of originals) ctx[name] = orig;
  }
  return calls;
}

function createIsolatedGame() {
  const offCanvas = document.createElement('canvas');
  offCanvas.width = CONFIG.W;
  offCanvas.height = CONFIG.H;
  return new Game(offCanvas, { storageBackend: new MemoryStorage(), attachInput: false });
}

function simulateFrames(game, count, dt) {
  for (let i = 0; i < count; i++) game.update(dt, dt);
}

/* ==================== UNIT TESTS GEOMETRI (Bab 9 & 10) ==================== */
function registerGeometryTests(test) {
  const box = { x: 10, y: 20, width: 40, height: 30 };

  test('U01 AABB beririsan di tengah', () => {
    assertEqual(aabbCollision(box, { x: 30, y: 35, width: 25, height: 25 }), true, 'overlap');
  });

  test('U02 AABB kontak tepat pada sisi (kasus batas inklusif)', () => {
    assertEqual(aabbCollision(box, { x: 50, y: 20, width: 10, height: 10 }), true, 'kontak tepi');
  });

  test('U03 AABB terpisah celah 1 piksel', () => {
    assertEqual(aabbCollision(box, { x: 51, y: 20, width: 10, height: 10 }), false, 'terpisah');
  });

  test('U04 Lingkaran overlap & kontak inklusif', () => {
    const c = { x: 0, y: 0, radius: 10 };
    assertEqual(circleCollision(c, { x: 15, y: 0, radius: 8 }), true, 'overlap');
    assertEqual(circleCollision(c, { x: 18, y: 0, radius: 8 }), true, 'kontak tepat');
    assertEqual(circleCollision(c, { x: 19, y: 0, radius: 8 }), false, 'terpisah');
  });

  test('U05 Lingkaran radius nol tepat di keliling (kasus batas)', () => {
    assertEqual(circleCollision({ x: 0, y: 0, radius: 12 }, { x: 12, y: 0, radius: 0 }), true, 'radius nol di batas');
  });

  test('U06 Uji titik di dalam dan di luar poligon', () => {
    const poly = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 0, y: 20 }];
    assertEqual(pointInPolygon(10, 10, poly), true, 'di dalam');
    assertEqual(pointInPolygon(25, 10, poly), false, 'di luar');
  });

  test('U07 Klasifikasi titik tepat pada segmen batas poligon', () => {
    const poly = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 10, y: 20 }];
    assertEqual(classifyPointInPolygon(10, 0, poly), 'boundary', 'tepat di sisi atas');
    assertEqual(classifyPointInPolygon(10, 6, poly), 'inside', 'di dalam segitiga');
    assertEqual(classifyPointInPolygon(30, 6, poly), 'outside', 'di luar segitiga');
  });

  test('U08 Jarak titik ke segmen garis (tengah vs di luar ujung)', () => {
    assertNear(pointToSegmentDistance(5, 4, 0, 0, 10, 0), 4, 1e-6, 'tegak lurus tengah');
    assertNear(pointToSegmentDistance(13, 4, 0, 0, 10, 0), 5, 1e-6, 'jarak ke titik ujung (10,0)');
  });

  test('U09 Tumbukan lingkaran terhadap sudut kotak AABB', () => {
    const r = { x: 100, y: 100, width: 50, height: 50 };
    assertEqual(circleRectCollision({ x: 94, y: 94, radius: 10 }, r), true, 'jarak sudut sqrt(72) <= 10');
    assertEqual(circleRectCollision({ x: 90, y: 90, radius: 10 }, r), false, 'jarak sudut sqrt(200) > 10');
  });
}

/* ==================== INTEGRATION TESTS GAMEPLAY & ARSITEKTUR ==================== */
function registerGameplayTests(test) {
  test('I01 US1: Pemilihan karakter menerapkan perbedaan stat kecepatan & nyawa', () => {
    const g = createIsolatedGame();
    g.storage.unlock('ojol');
    g.storage.unlock('wowok');

    g.storage.select('budi');
    g.startNewRun();
    const speedBudi = g.scenes.running.worldSpeed;
    const livesBudi = g.scenes.running.player.maxLives;

    g.storage.select('ojol');
    g.startNewRun();
    const speedOjol = g.scenes.running.worldSpeed;

    g.storage.select('wowok');
    g.startNewRun();
    const livesWowok = g.scenes.running.player.maxLives;

    assertTrue(speedOjol > speedBudi, 'Mbak Ojol berlari lebih cepat daripada Mbak Eni');
    assertEqual(livesBudi, 3, 'Mbak Eni memiliki 3 nyawa');
    assertEqual(livesWowok, 4, 'Pakdhe Yono memiliki 4 nyawa');
  });

  test('I02 US2: Spasi memicu lompatan parabola dan mendarat kembali di tanah', () => {
    const g = createIsolatedGame();
    g.startNewRun();
    const run = g.scenes.running;
    run.spawner.enabled = false;

    g.input.keyDown('Space');
    g.update(0.016);
    g.input.keyUp('Space');

    assertEqual(run.player.state, 'JUMP', 'state berpindah ke JUMP');
    assertTrue(run.player.y < CONFIG.GROUND_Y, 'karakter terangkat dari tanah');

    simulateFrames(g, 60, 0.02); // 1.2 detik cukup untuk mendarat penuh
    assertEqual(run.player.onGround, true, 'mendarat kembali di tanah');
    assertEqual(run.player.y, CONFIG.GROUND_Y, 'posisi y tepat di GROUND_Y');
  });

  test('I03 US3: Menunduk mengecilkan hitbox dan lolos rintangan atas (kabel)', () => {
    const g = createIsolatedGame();
    g.startNewRun();
    const run = g.scenes.running;
    run.spawner.enabled = false;

    const standBox = run.player.getHitbox();
    assertEqual(standBox.height, 64, 'tinggi berdiri 64 px');

    // Pasang kabel tepat di posisi pemain, lalu tahan ArrowDown
    run.obstacles.push(new Obstacle('kabel', CONFIG.PLAYER_X - 10));
    g.input.keyDown('ArrowDown');
    g.update(0.016);

    const crouchBox = run.player.getHitbox();
    assertEqual(run.player.state, 'CROUCH', 'state menjadi CROUCH');
    assertEqual(crouchBox.height, 34, 'tinggi hitbox menyusut menjadi 34 px');
    assertEqual(run.player.lives, 3, 'lolos tanpa kehilangan nyawa');
    g.input.keyUp('ArrowDown');
  });

  test('I04 Bab 7: Konsistensi jarak tempuh 1 detik pada 30, 60, dan 144 FPS', () => {
    const distances = [];
    for (const fps of [30, 60, 144]) {
      const g = createIsolatedGame();
      g.startNewRun();
      g.scenes.running.spawner.enabled = false;
      simulateFrames(g, fps, 1 / fps);
      distances.push(g.scenes.running.distance);
    }
    assertNear(distances[0], distances[1], 0.05, '30 FPS vs 60 FPS konsisten');
    assertNear(distances[1], distances[2], 0.05, '60 FPS vs 144 FPS konsisten');
  });

  test('I05 US4: Menyentuh koin menambah Rp tepat sekali dan menghapus koin', () => {
    const g = createIsolatedGame();
    g.startNewRun();
    const run = g.scenes.running;
    run.spawner.enabled = false;
    run.coins.push(new Coin(CONFIG.PLAYER_X, CONFIG.GROUND_Y - 24));

    g.update(0.016);
    assertEqual(g.storage.rp, CONFIG.COIN_VALUE, 'saldo bertambah Rp 100 sesuai COIN_VALUE');
    assertEqual(run.coins.length, 0, 'koin yang diambil langsung dibersihkan');

    g.update(0.016);
    assertEqual(g.storage.rp, CONFIG.COIN_VALUE, 'tidak dihitung ulang di frame berikutnya');
  });

  test('I06 US5 & US11: Tumbukan rintangan mengurangi nyawa -> Game Over -> Ulang', () => {
    const g = createIsolatedGame();
    g.startNewRun();
    const run = g.scenes.running;
    run.spawner.enabled = false;
    run.player.lives = 1;
    run.distance = 80;
    run.obstacles.push(new Obstacle('polisi', CONFIG.PLAYER_X - 10));

    g.update(0.016);
    assertEqual(run.player.lives, 0, 'nyawa habis menjadi 0');
    assertEqual(g.sceneName, 'gameover', 'berpindah ke scene gameover');
    assertEqual(g.storage.data.highScore, 80, 'high score tercatat 80 m');

    // Pastikan ketiga tombol Game Over berada di dalam batas panel kartu & save/restore seimbang
    const go = g.scenes.gameover;
    const card = go.cardRect;
    for (const btn of [go.retryBtn, go.gachaBtn, go.menuBtn]) {
      assertTrue(
        btn.x >= card.x && btn.x + btn.width <= card.x + card.width &&
        btn.y >= card.y && btn.y + btn.height <= card.y + card.height,
        `tombol ${btn.label} berada rapi di dalam kartu Game Over`
      );
    }
    assertTrue(go.retryBtn.x + go.retryBtn.width < go.gachaBtn.x, 'retryBtn tidak menumpuk gachaBtn');
    assertTrue(go.gachaBtn.x + go.gachaBtn.width < go.menuBtn.x, 'gachaBtn tidak menumpuk menuBtn');
    const goCalls = recordCanvasCalls(g.ctx, () => g.render(g.ctx));
    assertEqual(
      goCalls.filter(c => c.name === 'save').length,
      goCalls.filter(c => c.name === 'restore').length,
      'save/restore seimbang pada GameOverScene'
    );

    // US11: tekan Spasi pada Game Over langsung memulai permainan baru
    g.input.keyDown('Space');
    g.update(0.016);
    g.input.keyUp('Space');
    assertEqual(g.sceneName, 'running', 'langsung kembali berlari');
    assertEqual(g.scenes.running.distance, 0, 'jarak direset ke 0');
    assertEqual(g.scenes.running.player.lives, 3, 'nyawa pulih ke 3');

    // Uji menu Pause: tombol berada di dalam kartu jeda & save/restore seimbang saat render
    g.scenes.running.paused = true;
    const pc = g.scenes.running.pauseCardRect;
    for (const btn of [g.scenes.running.resumeBtn, g.scenes.running.quitBtn]) {
      assertTrue(
        btn.x >= pc.x && btn.x + btn.width <= pc.x + pc.width &&
        btn.y >= pc.y && btn.y + btn.height <= pc.y + pc.height,
        `tombol ${btn.label} berada rapi di dalam kartu Pause`
      );
    }
    assertTrue(
      g.scenes.running.resumeBtn.y + g.scenes.running.resumeBtn.height < g.scenes.running.quitBtn.y,
      'resumeBtn tidak menumpuk quitBtn'
    );
    const pauseCalls = recordCanvasCalls(g.ctx, () => g.render(g.ctx));
    assertEqual(
      pauseCalls.filter(c => c.name === 'save').length,
      pauseCalls.filter(c => c.name === 'restore').length,
      'save/restore seimbang saat menu Pause ditampilkan'
    );
  });

  test('I07 US6 & US7: Mencapai 150 m memicu Quest, sukses memberi Kupon Gacha & kembali lari', () => {
    const g = createIsolatedGame();
    g.startNewRun();
    const run = g.scenes.running;
    run.spawner.enabled = false;
    run.distance = 149.9;

    g.update(0.04); // melewati ambang 150 m
    assertEqual(g.sceneName, 'quest', 'scene beralih ke quest pada 150 m');

    // Lewati fase INTRO -> selesaikan quest -> lewati OUTRO
    simulateFrames(g, 20, 0.05); // masuk ACTIVE
    assertEqual(g.scenes.quest.phase, 'ACTIVE', 'quest aktif');
    g.scenes.quest.quest.forceComplete(true);
    g.update(0.02);

    assertEqual(g.storage.tickets, 1, '+1 Kupon Gacha masuk inventori');
    assertEqual(g.storage.rp, CONFIG.QUEST_BONUS_RP, 'bonus Rp quest diterima');

    simulateFrames(g, 30, 0.05); // keluar dari OUTRO kembali ke running
    assertEqual(g.sceneName, 'running', 'kembali ke scene running');
    assertTrue(run.player.invuln > 0, 'pemain mendapat masa kebal aman pasca-quest');
  });

  test('I08 Interaksi Canvas pada Quest Karhutla (klik api) & Kopdes (klik-drag)', () => {
    const inp = new InputHandler(null);

    // 1. Uji Karhutla: klik 2 kali pada tiap titik api memadamkan seluruh api
    const karhutla = new KarhutlaQuest(() => 0.5);
    for (const fire of karhutla.fires) {
      const c = karhutla.fireHitCircle(fire);
      for (let tap = 0; tap < 2; tap++) {
        inp.pointerDown(c.x, c.y);
        karhutla.update(0.016, inp);
        inp.endFrame();
        inp.pointerUp(c.x, c.y);
        inp.endFrame();
      }
    }
    assertEqual(karhutla.finished && karhutla.success, true, 'Karhutla tuntas via hit-test klik');

    // 2. Uji Kopdes: seret setiap barang menuju rak kategorinya
    const kopdes = new KopdesQuest(() => 0.3);
    for (const item of kopdes.items.slice()) {
      const targetBin = kopdes.bins.find(b => b.cat === item.cat);
      inp.pointerDown(item.x, item.y);
      kopdes.update(0.016, inp);
      inp.endFrame();

      const dropX = targetBin.x + targetBin.width / 2;
      const dropY = targetBin.y + targetBin.height / 2;
      inp.pointerMove(dropX, dropY);
      kopdes.update(0.016, inp);
      inp.endFrame();

      inp.pointerUp(dropX, dropY);
      kopdes.update(0.016, inp);
      inp.endFrame();
    }
    assertEqual(kopdes.finished && kopdes.success, true, 'Kopdes tuntas via klik-drag AABB');
  });

  test('I09 US8 & US9: Pembelian Toko Rp & Gacha berbobot beserta kompensasi duplikat', () => {
    const g = createIsolatedGame();
    g.storage.addRp(200000);
    const buyRes = g.shop.buy('ojol');
    assertEqual(buyRes.ok, true, 'pembelian Mbak Ojol sukses');
    assertEqual(g.storage.owns('ojol'), true, 'karakter terbuka permanen');
    assertEqual(g.storage.rp, 50000, 'saldo Rp berkurang Rp 150.000');

    // Gacha deterministik: paksa jatuh ke Legendary (ujung bobot 0.99 pada banner Srikandi 10 kupon)
    const detGacha = new GachaSystem(g.storage, () => 0.99);
    g.storage.addTickets(20);
    const pull1 = detGacha.pull('garuda');
    assertEqual(pull1.id, 'garuda', 'mendapat Srikandi');
    assertEqual(pull1.isNew, true, 'terbuka baru pada tarikan pertama');
    assertEqual(g.storage.tickets, 10, 'saldo kupon berkurang 10 pada banner Srikandi');

    const rpBeforeDup = g.storage.rp;
    const pull2 = detGacha.pull('garuda');
    assertEqual(pull2.isNew, false, 'tarikan kedua terdeteksi duplikat');
    assertEqual(g.storage.rp, rpBeforeDup + CONFIG.GACHA_DUPLICATE_REFUND, 'duplikat memberi kompensasi Rp');
    assertEqual(g.storage.tickets, 0, 'saldo kupon habis setelah 2x pull Srikandi');
  });

  test('I10 US10: Persistensi StorageManager tahan muat ulang & tahan JSON rusak', () => {
    const backend = new MemoryStorage();
    const s1 = new StorageManager(backend);
    s1.addRp(175000);
    s1.addTickets(3);
    s1.unlock('damkar');
    s1.select('damkar');
    s1.recordRun(340, 0);

    // Simulasi refresh halaman dengan instance baru pada backend yang sama
    const s2 = new StorageManager(backend);
    assertEqual(s2.rp, 175000, 'Rp bertahan setelah refresh');
    assertEqual(s2.tickets, 3, 'Kupon bertahan setelah refresh');
    assertEqual(s2.selected, 'damkar', 'karakter terpilih bertahan');
    assertEqual(s2.data.highScore, 340, 'high score bertahan');

    // Simulasi data korup
    backend.setItem(CONFIG.SAVE_KEY, '{json_rusak');
    const s3 = new StorageManager(backend);
    assertEqual(s3.selected, 'budi', 'fallback aman saat JSON rusak');
  });

  test('I11 Bab 7 & 10: Fungsi render(ctx) murni (tidak memutasi state permainan)', () => {
    const g = createIsolatedGame();
    g.startNewRun();
    simulateFrames(g, 10, 0.03);
    const snapshotRun = () => JSON.stringify({
      scene: g.sceneName,
      dist: g.scenes.running.distance,
      rp: g.storage.rp,
      lives: g.scenes.running.player.lives,
      obs: g.scenes.running.obstacles.map(o => ({ x: o.x, y: o.y, dead: o.dead })),
      coins: g.scenes.running.coins.map(c => ({ x: c.x, y: c.y, dead: c.dead }))
    });

    const before = snapshotRun();
    const calls = recordCanvasCalls(g.ctx, () => g.render(g.ctx));
    const after = snapshotRun();

    assertEqual(after, before, 'state identik sebelum dan sesudah render()');
    assertTrue(calls.some(c => c.name === 'fillText'), 'HUD tergambar pada kanvas');
    assertEqual(
      calls.filter(c => c.name === 'save').length,
      calls.filter(c => c.name === 'restore').length,
      'pasangan ctx.save() dan ctx.restore() seimbang'
    );
  });

  test('I12 Revisi 1: Navigasi Lobby -> About -> Menu & kemurnian render()', () => {
    const g = createIsolatedGame();
    assertEqual(g.sceneName, 'lobby', 'scene awal adalah lobby');

    const clickBtn = btn => {
      const cx = btn.x + btn.width / 2;
      const cy = btn.y + btn.height / 2;
      g.input.pointerDown(cx, cy);
      g.update(0.016);
      g.input.pointerUp(cx, cy);
      g.input.endFrame();
    };

    // Uji keseimbangan save/restore pada lobby, about, dan menu
    for (const sc of ['lobby', 'about', 'menu']) {
      g.changeScene(sc);
      const calls = recordCanvasCalls(g.ctx, () => g.render(g.ctx));
      assertEqual(
        calls.filter(c => c.name === 'save').length,
        calls.filter(c => c.name === 'restore').length,
        `save/restore seimbang pada scene ${sc}`
      );
    }

    // Uji alur tombol klik sesuai Referensi Revisi 1
    g.changeScene('lobby');
    clickBtn(g.scenes.lobby.aboutBtn);
    assertEqual(g.sceneName, 'about', 'klik About membuka halaman About');

    clickBtn(g.scenes.about.backBtn);
    assertEqual(g.sceneName, 'lobby', 'klik panah kembali ke Lobby');

    clickBtn(g.scenes.lobby.playBtn);
    assertEqual(g.sceneName, 'menu', 'klik Play membuka halaman Menu');

    clickBtn(g.scenes.menu.storeBtn);
    assertEqual(g.sceneName, 'shop', 'klik Store membuka ShopScene');

    g.changeScene('menu');
    clickBtn(g.scenes.menu.charBtn);
    assertEqual(g.sceneName, 'characters', 'klik Character membuka CharSelectScene');

    g.changeScene('menu');
    clickBtn(g.scenes.menu.gachaBtn);
    assertEqual(g.sceneName, 'gacha', 'klik banner Gacha membuka GachaScene');

    g.changeScene('menu');
    clickBtn(g.scenes.menu.runBtn);
    assertEqual(g.sceneName, 'running', 'klik Run memulai permainan lari');
  });

  test('I13 Revisi 2: UI & interaksi Character dan Store beserta kemurnian render()', () => {
    const g = createIsolatedGame();
    const clickRect = rect => {
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      g.input.pointerDown(cx, cy);
      g.update(0.016);
      g.input.pointerUp(cx, cy);
      g.input.endFrame();
    };

    // Verifikasi katalog nama baru Revisi 2
    assertEqual(getCharacter('budi').name, 'Mbak Eni', 'nama karakter awal Mbak Eni');
    assertEqual(getCharacter('wowok').name, 'Pakdhe Yono', 'Pak Wowok berubah menjadi Pakdhe Yono');
    assertEqual(getCharacter('garuda').name, 'Srikandi', 'nama Legendary adalah Srikandi');

    // Uji Character Scene: status Used -> Store (pindah fokus ke karakter terkait) -> Gacha -> Use
    g.changeScene('characters');
    assertEqual(g.scenes.characters.actionBtn.label, 'Used', 'Mbak Eni aktif berlabel Used');
    assertEqual(g.scenes.characters.actionBtn.enabled, false, 'tombol Used nonaktif');

    // Klik kartu Pakdhe Yono (indeks 3) yang belum dimiliki -> tombol Store aktif -> klik pindah ke Store
    clickRect(g.scenes.characters.cards[3]);
    assertEqual(g.scenes.characters.actionBtn.label, 'Store', 'karakter toko belum dimiliki berlabel Store');
    clickRect(g.scenes.characters.actionBtn);
    assertEqual(g.sceneName, 'shop', 'klik Store berpindah ke ShopScene');
    assertEqual(g.scenes.shop.cards[g.scenes.shop.focusIndex].char.id, 'wowok', 'ShopScene langsung fokus ke Pakdhe Yono');
    assertEqual(g.scenes.shop.buyBtn.label, 'Buy', 'label tombol beli adalah Buy');
    assertEqual(g.scenes.shop.buyBtn.enabled, false, 'Buy nonaktif saat saldo Rp 0');

    // Tambah saldo Rp cukup -> tombol Buy aktif -> beli Pakdhe Yono -> berubah menjadi Owned & otomatis terpilih
    g.storage.addRp(400000);
    g.update(0.016);
    assertEqual(g.scenes.shop.buyBtn.enabled, true, 'Buy aktif saat saldo cukup');
    clickRect(g.scenes.shop.buyBtn);
    assertEqual(g.storage.owns('wowok'), true, 'Pakdhe Yono berhasil dibeli');
    assertEqual(g.storage.selected, 'wowok', 'Pakdhe Yono langsung terpilih');
    assertEqual(g.scenes.shop.buyBtn.label, 'Owned', 'tombol berubah menjadi Owned setelah dibeli');
    assertEqual(g.scenes.shop.buyBtn.enabled, false, 'tombol Owned nonaktif');

    // Kembali ke Character Scene: pilih Mbak Eni (dimiliki tapi sedang tidak dipakai) -> tombol Use -> klik jadi Used
    g.changeScene('characters');
    clickRect(g.scenes.characters.cards[0]);
    assertEqual(g.scenes.characters.actionBtn.label, 'Use', 'karakter dimiliki tak aktif berlabel Use');
    clickRect(g.scenes.characters.actionBtn);
    assertEqual(g.storage.selected, 'budi', 'klik Use mengaktifkan Mbak Eni');
    assertEqual(g.scenes.characters.actionBtn.label, 'Used', 'tombol kembali menjadi Used');

    // Klik Srikandi (indeks 4, belum dimiliki) -> tombol Gacha
    clickRect(g.scenes.characters.cards[4]);
    assertEqual(g.scenes.characters.actionBtn.label, 'Gacha', 'Srikandi belum dimiliki berlabel Gacha');

    // Uji keseimbangan ctx.save() / ctx.restore() pada characters dan shop
    for (const sc of ['characters', 'shop']) {
      g.changeScene(sc);
      const calls = recordCanvasCalls(g.ctx, () => g.render(g.ctx));
      assertEqual(
        calls.filter(c => c.name === 'save').length,
        calls.filter(c => c.name === 'restore').length,
        `save/restore seimbang pada scene ${sc}`
      );
    }
  });

  test('I14 Revisi 3: 3 Banner Gacha, Hadiah Rp/Kupon/Karakter, Animasi Summon & Kemurnian render()', () => {
    const g = createIsolatedGame();
    const clickRect = rect => {
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      g.input.pointerDown(cx, cy);
      g.update(0.016);
      g.input.pointerUp(cx, cy);
      g.input.endFrame();
    };

    // 1. Validasi konfigurasi 3 banner & total bobot = 100 per banner
    assertEqual(GACHA_BANNERS.length, 3, 'terdapat 3 pilihan banner gacha');
    assertEqual(GACHA_PRIZE_LIST.length, 8, 'terdapat 8 baris hadiah sekunder di kolom tengah');
    for (const b of GACHA_BANNERS) {
      const pool = getGachaPoolForBanner(b.id);
      const sum = pool.reduce((acc, e) => acc + e.weight, 0);
      assertNear(sum, 100, 1e-6, `total bobot banner ${b.id} adalah 100%`);
    }
    assertEqual(getGachaBanner('garuda').charWeight, 3, 'peluang Srikandi Legendary 3%');
    assertEqual(getGachaBanner('damkar').charWeight, 7, 'peluang Mas Damkar Epic 7%');
    assertEqual(getGachaBanner('wowok').charWeight, 7, 'peluang Pakdhe Yono Epic 7%');

    // 2. Uji hadiah tipe Rp, Kupon (jackpot 100 kupon), dan Karakter Epic (5 kupon)
    g.storage.addTickets(5);
    const ticketJackpotGacha = new GachaSystem(g.storage, () => 0.927); // tepat di slot 100 kupon pada banner Epic (92.5..93.0)
    const ticketRes = ticketJackpotGacha.pull('damkar');
    assertEqual(ticketRes.ok, true, 'pull 5 kupon pada banner Mas Damkar berhasil');
    assertEqual(ticketRes.type, 'ticket', 'mendapat hadiah tipe kupon');
    assertEqual(ticketRes.tickets, 100, 'mendapat jackpot 100 kupon');
    assertEqual(g.storage.tickets, 100, 'saldo kupon menjadi 100 (5 dipakai + 100 hadiah)');

    // 3. Uji UI GachaScene: pindah banner, validasi tombol kupon kurang, animasi SUMMON -> SKIP -> REVEAL -> IDLE
    g.storage.reset();
    g.storage.addTickets(6); // cukup untuk Mas Damkar (5), kurang untuk Srikandi (10)
    g.changeScene('gacha');
    const gs = g.scenes.gacha;
    assertEqual(gs.activeBanner.id, 'garuda', 'banner awal fokus ke Srikandi');
    assertEqual(gs.pullBtn.enabled, false, 'tombol pull 10 kupon nonaktif saat kupon hanya 6');

    // Klik kartu banner ke-2 (Mas Damkar — 5 kupon) -> tombol pull aktif
    clickRect(gs.bannerCards[1]);
    assertEqual(gs.activeBanner.id, 'damkar', 'fokus berpindah ke Mas Damkar');
    assertEqual(gs.pullBtn.enabled, true, 'tombol pull 5 kupon aktif saat kupon 6');

    // Klik Pull -> masuk state SUMMON & kupon berkurang 5 (RNG dibuat deterministik pada slot Rp agar bebas variansi hadiah kupon)
    g.gacha.rng = () => 0.15;
    clickRect(gs.pullBtn);
    assertEqual(gs.state, 'SUMMON', 'masuk sekuens animasi SUMMON');
    assertEqual(g.storage.tickets, 1, 'sisa 1 kupon (6 - 5)');

    // Uji kemurnian render() & keseimbangan save/restore di Babak 1 (Roda) dan Babak 2 (Meteor & Bintang)
    simulateFrames(g, 10, 0.05); // ~0.5 detik (Babak 1)
    let calls1 = recordCanvasCalls(g.ctx, () => g.render(g.ctx));
    assertEqual(calls1.filter(c => c.name === 'save').length, calls1.filter(c => c.name === 'restore').length, 'save/restore seimbang di SUMMON babak 1');

    simulateFrames(g, 24, 0.05); // ~1.7 detik total (Babak 2)
    let calls2 = recordCanvasCalls(g.ctx, () => g.render(g.ctx));
    assertEqual(calls2.filter(c => c.name === 'save').length, calls2.filter(c => c.name === 'restore').length, 'save/restore seimbang di SUMMON babak 2');

    // Klik tombol SKIP -> langsung masuk REVEAL
    clickRect(gs.skipBtn);
    assertEqual(gs.state, 'REVEAL', 'klik SKIP melompat ke layar REVEAL');
    const snapBeforeRevealRender = JSON.stringify({ state: gs.state, rp: g.storage.rp, tickets: g.storage.tickets });
    let callsRev = recordCanvasCalls(g.ctx, () => g.render(g.ctx));
    const snapAfterRevealRender = JSON.stringify({ state: gs.state, rp: g.storage.rp, tickets: g.storage.tickets });
    assertEqual(snapAfterRevealRender, snapBeforeRevealRender, 'render() pada REVEAL murni tanpa mutasi state');
    assertEqual(callsRev.filter(c => c.name === 'save').length, callsRev.filter(c => c.name === 'restore').length, 'save/restore seimbang di REVEAL');

    // Klik di mana saja pada REVEAL -> kembali ke IDLE; lalu uji save/restore IDLE & kembali ke Menu
    clickRect({ x: 480, y: 270, width: 20, height: 20 });
    assertEqual(gs.state, 'IDLE', 'klik pada REVEAL mengembalikan scene ke IDLE');
    let callsIdle = recordCanvasCalls(g.ctx, () => g.render(g.ctx));
    assertEqual(callsIdle.filter(c => c.name === 'save').length, callsIdle.filter(c => c.name === 'restore').length, 'save/restore seimbang di IDLE Gacha');

    clickRect(gs.backBtn);
    assertEqual(g.sceneName, 'menu', 'tombol kembali pada Gacha kembali ke MenuScene');

    // 4. Validasi HiDPI/supersampling buffer pada kanvas utama & isolasi unit test
    assertTrue(typeof SpriteBank.drawCropped === 'function', 'SpriteBank.drawCropped tersedia untuk mipmap downscaling');
    assertEqual(g.renderScale, 1, 'instance Game terisolasi menjaga renderScale = 1');
    assertTrue(appGame.renderScale >= 2 && appGame.canvas.width >= CONFIG.W * 2, 'kanvas DOM utama aktif pada resolusi fisik HiDPI (>= 1920x1080)');
  });

  test('I15 Revisi 4: HUD, 6 Wilayah Tiap 1000m + Siang/Malam, 10 Rintangan Wilayah, & Vektor 5 Karakter', () => {
    const g = createIsolatedGame();

    // 1. Konfigurasi Revisi 4: Koin +100 & langkah wilayah 1000m
    assertEqual(CONFIG.COIN_VALUE, 100, 'nilai koin menjadi Rp 100');
    assertEqual(CONFIG.REGION_STEP_METERS, 1000, 'pergantian wilayah setiap 1000m');

    // 2. Rotasi 6 wilayah setiap 1000m + siklus siang-malam
    g.startNewRun();
    const run = g.scenes.running;
    run.spawner.enabled = false;

    const expectedRegions = ['jakarta', 'pinggiran', 'padang_rumput', 'hutan_rindang', 'hutan_sungai', 'kebun_sawit'];
    expectedRegions.forEach((regId, idx) => {
      run.bg.update(0.05, 320, idx * 1000 + 50);
      assertEqual(run.bg.currentRegionId, regId, `wilayah pada ${idx * 1000 + 50}m adalah ${regId}`);
    });
    run.bg.update(0.05, 320, 6050);
    assertEqual(run.bg.currentRegionId, 'jakarta', 'putaran wilayah kembali ke jakarta setelah 6000m');

    // Uji faktor siang vs malam pada siklus DAY_CYCLE_METERS (1350m)
    run.bg.update(0.05, 320, 200);   // pagi/siang (~0.15)
    assertEqual(run.bg.nightFactor, 0, 'siang hari memiliki nightFactor = 0');
    run.bg.update(0.05, 320, 1050);  // malam (~0.78)
    assertEqual(run.bg.nightFactor, 1, 'malam hari memiliki nightFactor = 1');

    // 3. Validasi ke-10 rintangan Revisi 4 (posisi low/high, lolos saat CROUCH pada rintangan atas, & pemetaan spawner)
    const rev4Obstacles = [
      'rambu_proyek', 'gundukan_pasir', 'suv_biru', 'truk_kuning', 'trafo_listrik', 'billboard',
      'batang_tumbang', 'tunggul_pohon', 'pohon_ular', 'pohon_kukang'
    ];
    for (const type of rev4Obstacles) {
      const obs = new Obstacle(type, CONFIG.PLAYER_X - 8);
      const hb = obs.getHitbox();
      assertTrue(hb.width > 20 && hb.height > 20, `hitbox ${type} valid`);
      if (obs.kind === 'high') {
        // Pastikan saat pemain menunduk (CROUCH), tidak menabrak rintangan atas baru (trafo, billboard, pohon ular/kukang)
        run.obstacles = [obs];
        run.distance = 200;
        g.input.keyDown('ArrowDown');
        const livesBefore = run.player.lives;
        g.update(0.016);
        assertEqual(run.player.lives, livesBefore, `pemain lolos di bawah rintangan atas ${type} saat menunduk`);
        g.input.keyUp('ArrowDown');
      }
    }

    // Uji Spawner menghasilkan rintangan sesuai wilayah (Kota vs Hutan vs Sawit)
    const detSpawner = new Spawner(() => 0.85); // memicu variasi low termasuk kendaraan / truk
    run.obstacles = [];
    run.distance = 250;
    run.bg.reset();
    run.bg.update(0.016, 320, 250); // jakarta
    const obsCity = detSpawner.spawnPattern(run);
    assertTrue(['rambu_proyek', 'gundukan_pasir', 'suv_biru', 'truk_kuning', 'trafo_listrik', 'billboard'].includes(obsCity.type),
      'spawner wilayah Jakarta memakai rintangan perkotaan');

    run.bg.update(0.016, 320, 3250); // hutan_rindang
    const obsForest = detSpawner.spawnPattern(run);
    assertTrue(['batang_tumbang', 'tunggul_pohon', 'pohon_ular', 'pohon_kukang'].includes(obsForest.type),
      'spawner wilayah Hutan memakai rintangan alam');

    // 4. Uji kemurnian render() & keseimbangan ctx.save() === ctx.restore() pada seluruh 5 karakter, 6 wilayah (siang & malam), & 10 rintangan
    for (const ch of CHARACTER_CATALOG) {
      g.storage.unlock(ch.id);
      g.storage.select(ch.id);
      g.startNewRun();
      const rScene = g.scenes.running;
      rScene.player.shield = 3.6; // aktifkan indikator nampan MBG di kanan atas HUD
      rScene.obstacles = rev4Obstacles.map((tp, k) => new Obstacle(tp, 120 + k * 75));
      rScene.coins = [new Coin(240, CONFIG.GROUND_Y - 18)];
      rScene.powerups = [new PowerUp(360, CONFIG.GROUND_Y - 110)];

      for (const poseState of ['RUN', 'JUMP', 'CROUCH', 'HURT']) {
        rScene.player.state = poseState;
        rScene.player.crouching = poseState === 'CROUCH';
        const calls = recordCanvasCalls(g.ctx, () => g.render(g.ctx));
        assertEqual(
          calls.filter(c => c.name === 'save').length,
          calls.filter(c => c.name === 'restore').length,
          `save/restore seimbang untuk karakter ${ch.id} pada state ${poseState}`
        );
      }
    }

    // Uji keseimbangan save/restore di keenam wilayah background baik siang maupun malam + saat crossfade transisi
    const rScene = g.scenes.running;
    for (let idx = 0; idx < 6; idx++) {
      // Siang
      rScene.bg.reset();
      rScene.bg.update(0.05, 320, idx * 1000 + 120);
      rScene.bg.dayOffsetMeters = 0;
      let callsDay = recordCanvasCalls(g.ctx, () => rScene.bg.render(g.ctx));
      assertEqual(callsDay.filter(c => c.name === 'save').length, callsDay.filter(c => c.name === 'restore').length,
        `save/restore seimbang wilayah #${idx} siang`);

      // Malam + transisi aktif
      rScene.bg.dayOffsetMeters = 900;
      rScene.bg.prevRegionIdx = (idx + 5) % 6;
      rScene.bg.transitionAlpha = 0.5;
      let callsNight = recordCanvasCalls(g.ctx, () => rScene.bg.render(g.ctx));
      assertEqual(callsNight.filter(c => c.name === 'save').length, callsNight.filter(c => c.name === 'restore').length,
        `save/restore seimbang wilayah #${idx} malam + crossfade`);
    }
  });

  test('I16 Settings Lobby/Menu: Audio, Debug toggle, Control, About & kemurnian render()', () => {
    const g = createIsolatedGame();
    const clickRect = rect => {
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      g.input.pointerDown(cx, cy);
      g.update(0.016);
      g.input.pointerUp(cx, cy);
      g.input.endFrame();
    };

    g.changeScene('menu');
    const menu = g.scenes.menu;
    assertEqual(menu.settingsOpen, false, 'modal Settings awalnya tertutup');

    // Klik tombol gear di kanan atas membuka Settings
    clickRect(menu.gearBtn);
    assertEqual(menu.settingsOpen, true, 'klik tombol gear membuka modal Settings');

    // Keseimbangan ctx.save/restore saat modal Settings terbuka
    const callsOpen = recordCanvasCalls(g.ctx, () => g.render(g.ctx));
    assertEqual(
      callsOpen.filter(c => c.name === 'save').length,
      callsOpen.filter(c => c.name === 'restore').length,
      'save/restore seimbang saat modal Settings terbuka'
    );

    // Toggle Audio mematikan & menyalakan mute
    assertEqual(g.storage.data.muted, false, 'audio awalnya aktif');
    clickRect(menu.settingsUI.audioToggleBtn);
    assertEqual(g.storage.data.muted, true, 'toggle Audio membisukan suara');
    assertEqual(g.audio.muted, true, 'SoundManager sinkron menjadi muted');

    // Klik slider volume di tengah otomatis mengaktifkan audio ke ~50%
    const sl = menu.settingsUI.audioSliderRect;
    g.input.pointerDown(sl.x + sl.width * 0.5, sl.y + sl.height / 2);
    g.update(0.016);
    g.input.pointerUp(sl.x + sl.width * 0.5, sl.y + sl.height / 2);
    g.update(0.016);
    g.input.endFrame();
    assertEqual(g.storage.data.muted, false, 'geser/klik slider volume mengaktifkan audio kembali');
    assertNear(g.storage.data.volume, 0.5, 0.06, 'volume tersimpan sesuai posisi slider');

    // Toggle Debug menyalakan dan mematikan visual debug
    assertEqual(g.debug, false, 'visual debug awalnya mati');
    clickRect(menu.settingsUI.debugToggleBtn);
    assertEqual(g.debug, true, 'toggle Debug menyalakan visual debug');
    clickRect(menu.settingsUI.debugToggleBtn);
    assertEqual(g.debug, false, 'toggle Debug kedua mematikan visual debug');

    // Klik tombol About dari Settings berpindah ke AboutScene dan Back kembali ke Menu
    clickRect(menu.settingsUI.aboutBtn);
    assertEqual(g.sceneName, 'about', 'klik About di Settings membuka AboutScene');
    assertEqual(menu.settingsOpen, false, 'modal Settings menutup saat masuk About');
    clickRect(g.scenes.about.backBtn);
    assertEqual(g.sceneName, 'menu', 'tombol kembali di About kembali ke Menu');

    // Buka lagi lalu tutup lewat tombol Close
    clickRect(menu.gearBtn);
    assertEqual(menu.settingsOpen, true, 'Settings terbuka kembali');
    clickRect(menu.settingsUI.dismissBtn);
    assertEqual(menu.settingsOpen, false, 'tombol Close menutup Settings');
  });
}

function renderTestReportOnCanvas(ctx, summary) {
  if (!ctx) return;
  const s = (typeof appGame !== 'undefined' && ctx === appGame.ctx && appGame.renderScale) ? appGame.renderScale : 1;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);

  const allPass = summary.failed === 0;
  drawPanel(ctx, 24, 16, CONFIG.W - 48, 62, {
    fill: allPass ? 'rgba(6,78,59,0.9)' : 'rgba(127,29,29,0.9)',
    stroke: allPass ? '#34d399' : '#f87171', lineWidth: 2
  });
  drawText(ctx, `MODE PENGUJIAN OTOMATIS WNI DASH — ${summary.passed}/${summary.total} LULUS, ${summary.failed} GAGAL`,
    44, 38, { size: 19, weight: 900, color: '#ffffff' });
  drawText(ctx, 'Lihat DevTools Console (F12) untuk tabel lengkap. Hapus ?test=1 dari URL untuk kembali bermain.',
    44, 60, { size: 12, weight: 600, color: '#cbd5e1' });

  const rows = Math.ceil(summary.results.length / 2);
  const stepY = rows > 12 ? 33 : (rows > 11 ? 36 : 39);
  const boxH = rows > 12 ? 28 : (rows > 11 ? 31 : 34);

  summary.results.forEach((r, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 24 + col * 462;
    const y = 88 + row * stepY;
    const ok = r.status === 'LULUS';
    drawPanel(ctx, x, y, 450, boxH, {
      fill: 'rgba(15,23,42,0.92)', stroke: ok ? 'rgba(34,197,94,0.45)' : '#ef4444', lineWidth: 1.5, radius: 8, shadow: false
    });
    drawText(ctx, ok ? '[LULUS]' : '[GAGAL]', x + 12, y + boxH / 2, { size: 11, weight: 900, color: ok ? '#4ade80' : '#f87171', font: 'monospace' });
    drawText(ctx, r.name, x + 76, y + boxH / 2, { size: 12, weight: 600, color: '#f1f5f9', maxWidth: 362 });
  });
}

function runAllTests() {
  const runner = createTestRunner();
  registerGeometryTests(runner.test);
  registerGameplayTests(runner.test);
  const summary = runner.report();
  console.log(`[WNI Dash Tests] ${summary.passed} lulus, ${summary.failed} gagal dari ${summary.total} pengujian.`);
  renderTestReportOnCanvas(appGame.ctx, summary);
  window.__WNI_TEST_SUMMARY__ = summary;
  return summary;
}

if (TEST_MODE) {
  runAllTests();
}
