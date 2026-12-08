/* config.js — konstanta dunia, fisika, katalog karakter, dan tabel peluang gacha. */
'use strict';

const TEST_MODE = new URLSearchParams(location.search).get('test') === '1';

const CONFIG = Object.freeze({
  W: 960,
  H: 540,
  GROUND_Y: 450,          // garis pijak (koordinat dunia)
  MAX_DT: 0.05,           // clamp delta time (detik) — Bab 7
  GRAVITY: 1900,          // px/s^2
  BASE_SPEED: 320,        // kecepatan dunia awal (px/s)
  MAX_SPEED: 640,
  SPEED_GAIN: 5,          // pertambahan kecepatan (px/s per detik)
  PX_PER_METER: 32,       // konversi piksel tempuh -> meter
  PLAYER_X: 170,
  INVULN_HIT: 1.3,        // detik kebal setelah tertabrak
  INVULN_QUEST: 2.0,      // detik kebal setelah kembali dari quest
  QUEST_FIRST: 150,       // quest pertama pada 150 m
  QUEST_STEP: 150,        // jarak dasar antar-quest
  QUEST_STEP_GROWTH: 25,  // tiap quest berikutnya sedikit lebih jauh
  REGION_STEP_METERS: 1000, // pergantian wilayah background tiap 1000 m (Revisi 4)
  DAY_CYCLE_METERS: 1350,   // satu siklus penuh pagi-siang-senja-malam
  COIN_VALUE: 100,        // Rp per koin (+100 sesuai Referensi Revisi 4)
  QUEST_BONUS_RP: 25000,
  DISTANCE_BONUS_RP: 50,  // Rp per meter saat game over
  GACHA_DUPLICATE_REFUND: 40000,
  SAVE_KEY: 'wni_dash_save_v1'
});

/* US1 — stat karakter benar-benar dipakai oleh Player.
   Revisi 2 & Revisi 4: nama, aset banner, & palet vektor disesuaikan penuh dengan Character_Banner. */
const CHARACTER_CATALOG = [
  { id: 'budi', name: 'Mbak Eni', title: 'Warga teladan', price: 0, rarity: 'Common', stars: 1,
    bannerKey: 'banner_budi', bannerSrc: 'assets/Character_Banner/Mbak_Eni.png',
    bannerCrop: { sx: 620, sy: 40, sw: 1000, sh: 1040 },
    speedMult: 1.00, jumpVel: 660, maxLives: 3,
    colors: { skin: '#fad8c9', hair: '#df564e', shirt: '#7c8288', inner: '#f8fafc', accent: '#eab308', pants: '#272b30', shoes: '#181b20', hat: '#df564e' } },
  { id: 'ojol', name: 'Mbak Ojol', title: 'Ngebut tapi aman', price: 150000, rarity: 'Rare', stars: 2,
    bannerKey: 'banner_ojol', bannerSrc: 'assets/Character_Banner/Mbak_Ojol.png',
    bannerCrop: { sx: 572, sy: 60, sw: 1045, sh: 1085 },
    speedMult: 1.18, jumpVel: 640, maxLives: 3,
    colors: { skin: '#f5cfb8', hair: '#4a332a', shirt: '#289647', inner: '#232a2e', accent: '#cbd5e1', pants: '#2e343b', shoes: '#1b1f24', hat: '#289647' } },
  { id: 'damkar', name: 'Mas Damkar', title: 'Lompatan tertinggi', price: 225000, rarity: 'Epic', stars: 3,
    bannerKey: 'banner_damkar', bannerSrc: 'assets/Character_Banner/Mas_Damkar_banner.png',
    bannerCrop: { sx: 600, sy: 75, sw: 1035, sh: 1075 },
    speedMult: 1.05, jumpVel: 720, maxLives: 3,
    colors: { skin: '#ecc1a1', hair: '#4e382e', shirt: '#273649', inner: '#1e293b', accent: '#e97834', pants: '#253346', shoes: '#1b1f24', hat: '#d6332c' } },
  { id: 'wowok', name: 'Pakdhe Yono', title: 'Tahan banting', price: 350000, rarity: 'Epic', stars: 3,
    bannerKey: 'banner_wowok', bannerSrc: 'assets/Character_Banner/Pakdhe_Yono.png',
    bannerCrop: { sx: 547, sy: 90, sw: 1105, sh: 1150 },
    speedMult: 0.96, jumpVel: 670, maxLives: 4,
    colors: { skin: '#e5b392', hair: '#27272a', shirt: '#f8fafc', inner: '#e2e8f0', accent: '#cbd5e1', pants: '#262930', shoes: '#111318', hat: '#181a1f' } },
  { id: 'garuda', name: 'Srikandi', title: 'Legenda gacha', price: null, rarity: 'Legendary', stars: 5,
    bannerKey: 'banner_garuda', bannerSrc: 'assets/Character_Banner/Srikandi.png',
    bannerCrop: { sx: 625, sy: 48, sw: 1080, sh: 1125 },
    speedMult: 1.14, jumpVel: 700, maxLives: 4,
    colors: { skin: '#f7d5c4', hair: '#1e2028', shirt: '#232529', inner: '#5c3a21', accent: '#e5b84b', pants: '#5c3a21', shoes: '#221f24', hat: '#e5b84b' } }
];

function getCharacter(id) {
  return CHARACTER_CATALOG.find(c => c.id === id) || CHARACTER_CATALOG[0];
}

/* Palet warna & tipografi khusus Revisi 1, Revisi 2, & Revisi 3 (Lobby, About, Menu, Character, Store, Gacha). */
const REV1_THEME = Object.freeze({
  PRIMARY: '#ED5757',
  LIGHT: '#FBFAFA',
  DARK_BG: '#161821',
  DARK_TEXT: '#111827',
  DISABLED_BTN: '#BABABA',
  MUTED_TRACK: '#B6B6B6',
  SPEED_BAR: '#72A5DA',
  JUMP_BAR: '#5DAD5C',
  COIN_GOLD: '#FECF4A',
  FONT: '"Montserrat", system-ui, "Segoe UI", Roboto, sans-serif',
  RARITY: Object.freeze({
    Common: '#747474',
    Rare: '#5DAD5C',
    Epic: '#BE72DF',
    Legendary: '#C2A03A'
  }),
  STAR_COLOR: Object.freeze({
    Common: '#747474',
    Rare: '#5DAD5C',
    Epic: '#D896F8',
    Legendary: '#E4B438'
  })
});

const RARITY_COLORS = { Common: '#94a3b8', Rare: '#22c55e', Epic: '#a855f7', Legendary: '#f59e0b' };

/* US9 (Revisi 3) — Daftar 8 hadiah sekunder kolom tengah & 3 Banner Gacha spesifik karakter.
   Total bobot setiap banner = 100 sehingga bobot setara persentase peluang. */
const GACHA_PRIZE_LIST = Object.freeze([
  Object.freeze({ label: '10k',  tier: 'Common', reward: Object.freeze({ type: 'rp', amount: 10000 }),     color: REV1_THEME.RARITY.Common }),
  Object.freeze({ label: '20k',  tier: 'Common', reward: Object.freeze({ type: 'rp', amount: 20000 }),     color: REV1_THEME.RARITY.Common }),
  Object.freeze({ label: '30k',  tier: 'Common', reward: Object.freeze({ type: 'rp', amount: 30000 }),     color: REV1_THEME.RARITY.Common }),
  Object.freeze({ label: '50k',  tier: 'Rare',   reward: Object.freeze({ type: 'rp', amount: 50000 }),     color: REV1_THEME.RARITY.Rare }),
  Object.freeze({ label: '100k', tier: 'Rare',   reward: Object.freeze({ type: 'rp', amount: 100000 }),    color: REV1_THEME.RARITY.Rare }),
  Object.freeze({ label: '5',    tier: 'Epic',   reward: Object.freeze({ type: 'ticket', amount: 5 }),     color: REV1_THEME.RARITY.Epic }),
  Object.freeze({ label: '10',   tier: 'Epic',   reward: Object.freeze({ type: 'ticket', amount: 10 }),    color: REV1_THEME.RARITY.Epic }),
  Object.freeze({ label: '100',  tier: 'Epic',   reward: Object.freeze({ type: 'ticket', amount: 100 }),   color: REV1_THEME.RARITY.Epic })
]);

const GACHA_BANNERS = Object.freeze([
  Object.freeze({
    id: 'garuda',
    charId: 'garuda',
    cost: 10,
    rarity: 'Legendary',
    charWeight: 3,
    prizeWeights: Object.freeze([30, 24, 18, 12, 6, 4.5, 2, 0.5]),
    showcaseCrop: Object.freeze({ sx: 700, sy: 48, sw: 945, sh: 1320 }),
    revealCrop: Object.freeze({ sx: 680, sy: 48, sw: 980, sh: 1680 })
  }),
  Object.freeze({
    id: 'damkar',
    charId: 'damkar',
    cost: 5,
    rarity: 'Epic',
    charWeight: 7,
    prizeWeights: Object.freeze([28, 23, 17, 12, 6, 4.5, 2, 0.5]),
    showcaseCrop: Object.freeze({ sx: 635, sy: 75, sw: 965, sh: 1320 }),
    revealCrop: Object.freeze({ sx: 630, sy: 75, sw: 980, sh: 1680 })
  }),
  Object.freeze({
    id: 'wowok',
    charId: 'wowok',
    cost: 5,
    rarity: 'Epic',
    charWeight: 7,
    prizeWeights: Object.freeze([28, 23, 17, 12, 6, 4.5, 2, 0.5]),
    showcaseCrop: Object.freeze({ sx: 650, sy: 88, sw: 900, sh: 1320 }),
    revealCrop: Object.freeze({ sx: 640, sy: 88, sw: 920, sh: 1680 })
  })
]);

function getGachaBanner(bannerId) {
  return GACHA_BANNERS.find(b => b.id === bannerId || b.charId === bannerId) || GACHA_BANNERS[0];
}

function getGachaPoolForBanner(bannerId) {
  const banner = getGachaBanner(bannerId);
  const pool = GACHA_PRIZE_LIST.map((item, idx) => ({
    tier: item.tier,
    weight: banner.prizeWeights[idx],
    reward: item.reward,
    color: item.color
  }));
  const charColor = REV1_THEME.RARITY[banner.rarity] || REV1_THEME.RARITY.Legendary;
  pool.push({
    tier: banner.rarity,
    weight: banner.charWeight,
    reward: { type: 'char', id: banner.charId },
    color: charColor
  });
  return pool;
}

const GACHA_POOL = getGachaPoolForBanner('garuda');

function formatRp(n) {
  return 'Rp ' + Math.round(n).toLocaleString('id-ID');
}

function formatCommaNumber(n) {
  return Math.round(n).toLocaleString('en-US');
}

function formatRpComma(n) {
  return 'Rp ' + formatCommaNumber(n);
}
