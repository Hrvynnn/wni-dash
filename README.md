# WNI Dash — Game Runner 2D

**Mata Kuliah:** Grafika Game (IT9103)  
**Anggota Kelompok:** Hervian · Putra · Willy · Yosiabes · Felix  
**Platform:** Browser (HTML5 Canvas 2D + Vanilla JavaScript tanpa pustaka/CDN eksternal)

---

## 1. Ringkasan Konsep Permainan

**WNI Dash** menggabungkan dua konsep:
1. **Wowok Dash:** Mekanisme *auto-runner* 2D cepat dengan koleksi karakter ikonik yang memiliki atribut mekanik berbeda (*kecepatan lari*, *kekuatan lompatan*, dan *jumlah nyawa*).
2. **WNI Simulator:** Tema keseharian jalanan Indonesia dan kemunculan **Mini-Game Quest** pada setiap milestone jarak tempuh (mulai 150 m) yang menghadiahkan **Kupon Gacha** untuk membuka karakter langka.

Seluruh elemen grafika—mulai dari 4 lapis *parallax scrolling* Nusantara, karakter beranimasi sendi, rintangan jalanan, HUD, toko, mesin kapsul gacha, hingga keempat mini-game quest—digambar **100% secara prosedural menggunakan primitif dan transformasi HTML5 Canvas 2D**.

---

## 2. Cara Menjalankan & Menguji

Proyek disusun secara modular tanpa *bundler* sehingga dapat dibuka dengan dua cara:
1. **Langsung klik dua kali** berkas `index.html` di browser modern (Chrome, Firefox, Edge), atau
2. Melalui server lokal:
   ```bash
   python3 -m http.server 8123
   ```
   lalu buka `http://localhost:8123` di browser.

### Mode Pengujian & Debugging (Bab 10)
- **Automated Test Suite (`?test=1`):** Buka `index.html?test=1` (atau `http://localhost:8123/?test=1`) untuk menjalankan **20 pengujian otomatis** (*Unit Test* geometri & *Integration Test* gameplay/rendering) dan melihat laporannya langsung di layar Canvas serta `console.table` (`F12`).
- **Visual Debug Overlay (`F1`):** Tekan `F1` kapan saja di dalam permainan untuk menampilkan FPS real-time, `delta time`, state FSM pemain, garis putus-putus hitbox AABB/lingkaran, jumlah objek *rendered vs culled*, serta pintasan demo (`1`–`4` saat berlari untuk langsung menguji keempat Quest, dan `T` untuk menambah kupon/Rp uji coba).

---

## 3. Kontrol Permainan

| Input | Fungsi |
| :--- | :--- |
| `Spasi` / `↑` / `W` / Tombol kanan bawah | Melompat melewati rintangan bawah (*Polisi Tidur*, *Galian*, *Angkot*) |
| `↓` / `S` (tahan) / Tombol kiri bawah | Menunduk melewati rintangan atas (*Kabel Listrik*, *Spanduk*) atau *fast-fall* di udara |
| Klik / *Klik-Tahan-Geser* (*Drag*) | Menyelesaikan mini-game Quest & navigasi tombol Canvas |
| `P` / `Esc` | Jeda permainan / kembali ke Menu Utama |
| `M` | Bisu / nyalakan efek suara & musik latar (*Mute/Unmute*) |
| `F1` | Menyalakan / mematikan *Visual Debug Overlay* |

---

## 4. Spesifikasi Kebutuhan (Bab 13.2)

### Kebutuhan Fungsional (User Stories US1–US11)
1. **US1 (Pilih Karakter):** Pemain dapat memilih di antara 5 karakter (*Budi WNI*, *Mbak Ojol Kilat*, *Mas Damkar*, *Pak Wowok*, *Srikandi Nusantara*) dengan perbedaan stat kecepatan, lompatan, dan nyawa yang nyata.
2. **US2 (Melompat):** Pemain dapat melompat dengan fisika gravitasi vektor untuk menghindari rintangan bawah.
3. **US3 (Menunduk):** Saat menunduk, tinggi hitbox AABB pemain menyusut dari `64 px` menjadi `34 px` sehingga lolos di bawah rintangan gantung.
4. **US4 (Ekonomi Koin Rp):** Menyentuh koin berputar menambah saldo `Rp 1.000` secara real-time.
5. **US5 (HUD Real-time):** HUD Canvas menampilkan nyawa, jarak tempuh, bar progres menuju Quest berikutnya, saldo `Rp`, dan jumlah `Kupon Gacha`.
6. **US6 (Pemicu Quest Jarak):** Mencapai milestone jarak (`150 m`, `325 m`, dst.) memicu salah satu dari 4 mini-game Quest interaktif (*Karhutla*, *Kopdes*, *Sortir MBG*, *Tebak Kuliner*).
7. **US7 (Hadiah Item Quest):** Menyelesaikan Quest memberikan `+1 Kupon Gacha` ke inventori dan bonus `Rp 25.000`, diikuti perisai aman 2 detik saat kembali berlari.
8. **US8 (Toko Rp):** Pemain dapat membeli karakter permanen menggunakan saldo `Rp`.
9. **US9 (Gacha Berbobot):** Pemain dapat menukar `1 Kupon Gacha` berdasarkan tabel peluang berbobot (*Common 45%*, *Rare 30%*, *Epic 18%*, *Legendary 7%*) dengan kompensasi `Rp 40.000` bila memperoleh duplikat.
10. **US10 (Persistensi Data):** Seluruh progres (`Rp`, koleksi karakter, kupon, *High Score*, status *mute*) tersimpan otomatis di `localStorage` (`wni_dash_save_v1`).
11. **US11 (Game Over & Ulang Cepat):** Saat nyawa mencapai `0`, layar *Game Over* menampilkan rekap sesi dan tombol **Main Lagi (`Spasi`)** yang langsung memulai sesi baru.

### Kebutuhan Non-Fungsional Terukur
1. Permainan menargetkan kelancaran animasi **60 FPS** pada resolusi kanvas logis `960 × 540` piksel dengan pembatas `MAX_DT = 0.05` detik agar simulasi tetap stabil.
2. Kecepatan gerak dan jarak tempuh harus konsisten lintas *refresh rate* layar (`30 FPS`, `60 FPS`, dan `144 FPS`) dengan selisih kurang dari `0.05` meter per detik.
3. Fungsi `render(ctx)` bersifat 100% murni (*read-only*) tanpa memutasi state permainan dan menjaga keseimbangan pasangan `ctx.save()` / `ctx.restore()`.
4. Permainan berjalan mandiri tanpa koneksi internet, pustaka eksternal, maupun berkas aset luar.

---

## 5. Arsitektur Modul (`js/`)

| Berkas | Tanggung Jawab Utama |Acuan Materi IT9103 |
| :--- | :--- | :--- |
| `config.js` | Konstanta fisika, katalog karakter, tabel peluang Gacha | Bab 4, 13 |
| `collision.js` | Fungsi murni `AABB`, `Circle`, `Point-in-Polygon`, `Point-to-Segment`, `isVisible` | Bab 6, 9 |
| `storage.js` | Dompet `Rp`, inventori kupon, koleksi karakter, `localStorage` JSON + fallback | Bab 12 |
| `audio.js` | Sintesis efek suara & musik latar pentatonik berbasis Web Audio API | Bab 12 |
| `input.js` | Keyboard, Pointer Events (`canvasPoint`, klik-drag, reset saat `blur`/`hidden`) | Bab 8 |
| `graphics.js` | Komponen UI Canvas, transformasi sendi karakter, ilustrasi rintangan & hidangan | Bab 2, 3, 4, 5 |
| `background.js` | 4 lapis *Parallax Scrolling* Nusantara + siklus langit pagi/senja/malam + *culling* | Bab 2, 3, 6 |
| `player.js` | Class `Player` dengan FSM (`RUN`, `JUMP`, `FALL`, `CROUCH`, `HURT`) & fisika vektor | Bab 4, 11 |
| `entities.js` | `Obstacle`, `Coin`, `PowerUp`, `ParticleSystem`, dan `Spawner` adil berbasis timer | Bab 4, 7 |
| `shop-gacha.js` | `ShopSystem` dan `GachaSystem` (*weighted random* + proteksi duplikat) | Bab 4, 12 |
| `quests.js` | `QuestManager` + 4 subclass Quest interaktif (`Karhutla`, `Kopdes`, `MBG`, `Kuliner`) | Bab 5, 6, 8, 9 |
| `scenes.js` | 7 Scene permainan dengan pemisahan ketat `update(dt)` dan `render(ctx)` | Bab 7, 8 |
| `game.js` | `Game` loop (`requestAnimationFrame` + clamp `dt`) dan *Visual Debug Overlay* (`F1`) | Bab 7, 10 |
| `tests.js` | *Test Runner* otomatis (`?test=1`) mencakup 9 *Unit Tests* & 11 *Integration Tests* | Bab 10 |
