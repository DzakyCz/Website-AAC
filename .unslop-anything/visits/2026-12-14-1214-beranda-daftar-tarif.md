Dr. Unslopovich's diagnosis
Verdict: Kalender menjanjikan 31 hari kosong berdasarkan empat pemesanan karangan yang kedaluwarsa bulan lalu, dan formulir pemesanan menerima fokus papan ketik tanpa menunjukkan ke mana fokus itu pergi.
Stack: Next.js 16.4.6 (App Router, Turbopack), React 19, GSAP, lucide-react. Web, light-only (`color-scheme: light`). Bahasa Indonesia.
Reviewed: Beranda (hero, fasilitas, kalender ketersediaan) dan Daftar tarif (filter, kartu tarif, formulir pemesanan). Tugas utama: (1) memeriksa apakah sebuah tanggal masih kosong, (2) mengajukan pemesanan. Dari aplikasi yang berjalan di localhost:3000, bukan dari kode saja. Profil: "Web app with source".
Score: 13/24 Admitted  Task path 3 · Truth 1 · Native fit 3 · States 3 · Access 1 · Specificity 2
Performance: Not profiled. Petunjuk statis di bawah Noticeable (gambar hero tanpa dimensi, seluruh situs satu komponen klien, transisi `width` pada navbar).

Critical

- app/data.js:32 (`INITIAL_BOOKINGS`) — Kalender ketersediaan dibangun dari empat pemesanan karangan yang semuanya bertanggal November 2026. Hari ini (14 Desember 2026) semuanya sudah lewat, jadi kalender Desember melaporkan "31 hari tersedia · 0 hari dengan agenda" seolah itu jadwal gedung yang sebenarnya. Tidak ada satu pun penanda di layar bahwa ini data contoh; nama-namanya terdengar asli ("Wisuda Sarjana & Pascasarjana USK Periode IV", "Biro Akademik Universitas Syiah Kuala"). Pengunjung bisa mengurungkan niat karena tanggal terlihat penuh, atau datang dengan asumsi gedung kosong. -> Sampai ada sumber data asli, beri label "Data contoh" yang terlihat di kartu kalender, atau kosongkan `INITIAL_BOOKINGS` dan tampilkan keadaan "jadwal belum tersedia, hubungi pengelola".

- app/globals.css:1917-1923 — Di formulir pemesanan, kotak isian memakai `outline: none` dengan pengganti berupa perubahan warna tepi 0,8px. Terukur di browser: tepi fokus vs latar kolom 2,33:1 (WCAG 2.2 butuh 3:1), tepi fokus vs tepi diam 1,84:1, tebal 0,8px (butuh 2px). Pengguna papan ketik tidak bisa memastikan kolom mana yang aktif pada tugas utama situs. -> Kembalikan indikator fokus dengan tebal >=2px dan kontras >=3:1, misalnya `box-shadow: 0 0 0 2px #1b3f66` yang tidak menggeser tata letak. Keputusan ada di pemilik (lihat Ask first).

- app/site-app.jsx:787-788 — Dialog `aria-modal="true"` tanpa perangkap fokus. Saat formulir terbuka, Tab masih menjangkau 30 kontrol di belakangnya (navigasi, chip filter, 16 tombol "Pilih paket"), sementara `body { overflow: hidden }` mengunci gulir dan backdrop `rgba(13, 38, 39, 0.65)` + `blur(7px)` menutupinya. Fokus berpindah ke tempat yang tidak bisa dilihat maupun digulir. -> Jadikan dialog `<dialog>` dengan `showModal()`, atau tambahkan `inert` pada isi halaman selama dialog terbuka.

Noticeable

- app/globals.css (menyeluruh) — 74 simpul teks di bawah ukuran baku. Terukur: label status kalender 8,32px, pil ketersediaan 9,44px, eyebrow 10,24px, teks footer dan keterangan statistik 10,88px, label tombol 11,84px. Root tetap 16px, jadi ini pilihan rem kecil (0,48-0,74rem), bukan setelan pengguna. -> Naikkan lantai teks antarmuka ke >=12px dan teks isi ke >=14px.

- app/globals.css (`.calendar-status-label`) — 27 label "Tersedia" hijau `#528469` di atas putih = 4,32:1 pada 8,32px; ambang teks kecil 4,5:1. Angka putih di lingkaran tanggal terpilih juga 4,32:1. Pada lebar 768 probe menemukan 8 label itu terpotong. -> Gelapkan hijaunya atau besarkan tekstnya; keduanya sekaligus menyelesaikan kontras dan pemotongan.

- app/site-app.jsx:684, 697 — Filter kategori dan nomor halaman daftar tarif hanya hidup di state React, tidak di URL. Hasil filter tidak bisa dibagikan dan tombol Back tidak membatalkan filter. -> Simpan keduanya di query string.

- app/site-app.jsx:566 — Foto gedung 177 KB dipasang dengan `<img>` biasa tanpa `width`/`height`, tanpa `next/image`. Dugaan layout shift dan tidak ada versi responsif. Belum diprofil. -> `next/image` dengan `priority` dan `sizes`.

- app/site-app.jsx:1 — `"use client"` di puncak: seluruh situs (hero, kalender, 16 kartu tarif, footer, GSAP) adalah satu komponen klien. Dugaan beban JS awal lebih besar dari yang dibutuhkan halaman yang isinya hampir seluruhnya statis. Belum diprofil. -> Pisahkan bagian statis jadi komponen server.

- app/site-app.jsx:858 — Modal "TERKONFIRMASI · Ringkasan reservasi" tidak pernah bisa dibuka: `setModalBooking` tidak pernah dipanggil dengan nilai di aplikasi publik. Satu layar markup dan CSS yang tidak terjangkau, termasuk tombol "Cetak / Simpan PDF". -> Hubungkan ke alur pemesanan atau hapus.

- app/site-app.jsx:807 — `<label className="field-label">Kategori pemohon *</label>` tidak terikat kontrol apa pun, dan grup radio di bawahnya tidak punya nama grup. -> `<fieldset>` dengan `<legend>`.

- app/site-app.jsx:825-828 — Tidak ada `autocomplete` pada nama, instansi, dan nomor WhatsApp. -> `autocomplete="name"`, `"organization"`, `"tel"`.

- app/site-app.jsx (header) — Tidak ada skip link ke konten utama. Pengguna papan ketik melewati seluruh navigasi tiap halaman.

- app/globals.css:305-325 — Lapisan navy di atas foto gedung begitu pekat sehingga gedungnya nyaris tak terbaca di 375px. Satu-satunya gambar yang hanya bisa milik produk ini disembunyikan oleh chrome-nya sendiri. -> Kurangi kepekatan overlay, atau pindahkan gradien ke sisi teks saja.

Minor

- app/globals.css:348, 944, 1669, 1832 — Eyebrow huruf kapital berjarak di atas hampir setiap bagian [`tracked-caps-label`].
- app/site-app.jsx:574 — Satu frasa judul hero diwarnai aksen emas [`accent-word`]. Warna mereknya memang emas USK, jadi lihat Ask first.
- app/site-app.jsx:580 — Meta hero dirangkai titik tengah: "Event Hall ± 2.500 kursi · 6 zona · Darussalam, Banda Aceh" [`template-punctuation`].
- app/motion.js:144 — Setiap bagian memudar naik saat digulir [`entrance-everywhere`].
- app/globals.css:438, 539, 646, 873, 979, 1518 (8 tempat) — Kartu membesar saat disinggahi [`hover-scale`]. Lihat Ask first.
- app/globals.css:1367 — `.filter-chip { transition: all 160ms }` [`transition-all`].
- app/globals.css:456, 463 — Bayangan beraura emas di bawah tombol utama [`glow-shadow`]. Lihat Ask first.
- app/globals.css:317, 589 — Dua animasi hias berulang tanpa henti: pendar hero 18 detik dan gradien popup 18 detik [`decorative-pulse`]. Keduanya berhenti di bawah reduced motion.
- Satu lagi: deretan tiga angka statistik di bawah hero, pola "stat row" yang sama di hampir setiap situs.

Ask first

- app/globals.css:1917-1923 — Mengembalikan cincin fokus di formulir pemesanan membatalkan permintaan eksplisit Anda sebelumnya ("jangan ada border saat kotak di klik"). Dampaknya: cincin 2px akan muncul lagi saat kolom diklik maupun di-Tab. Kompromi yang mungkin: cincin hanya pada `:focus-visible` dari papan ketik, bukan pada klik tetikus - tapi `:focus-visible` memang menyala saat kotak teks diklik, jadi ini perlu `:focus-visible:not(:hover)` atau penanganan di JS, dan keduanya menambah kerumitan.
- app/globals.css (8 aturan `hover-scale`) — Kartu yang membesar saat disinggahi adalah permintaan Anda beberapa jam lalu untuk kartu "Cara Pesan". Detektor menandainya sebagai tell. Saya tidak mengubahnya.
- app/site-app.jsx:574, app/globals.css:456 — Aksen emas dan bayangan emas adalah warna merek USK, bukan palet bawaan generator. Saya catat sebagai tell yang diterima kecuali Anda memutuskan lain.

Waived

- `clickable-div` x5 (app/site-app.jsx:747, 748, 787, 788, 858) — semuanya backdrop `role="presentation"` dan panel dialog dengan `stopPropagation`. Klik backdrop hanya jalan pintas tambahan: Escape berfungsi (site-app.jsx:179, 199, 212) dan setiap dialog punya tombol tutup bernama.
- `focus-removed` x2 (app/globals.css:742, 1782) — dua-duanya positif palsu. Pada 742 cincinnya dipindahkan ke kartunya (`.step-card:has(a:focus-visible)` di 735-737); pada 1782 yang dimatikan adalah cincin wadah dialog yang menerima fokus secara program.
- `status-dot` x2 (app/globals.css:1033, 1155) — titik ini menandai status nyata dan selalu berdampingan dengan katanya ("Ada agenda", "Tersedia"), bukan hiasan di samping label.
- Dua tombol bernama "Beranda" — satu di navigasi, satu di footer, di landmark berbeda.

Worth keeping

- Pengiriman formulir jujur: tidak ada database, dan tidak ada yang berpura-pura ada. Formulir menyusun pesan WhatsApp lalu toast berkata "Pesan WhatsApp sudah disiapkan. Tekan Kirim di WhatsApp" - bukan "Pemesanan berhasil".
- `prefers-reduced-motion: reduce` dihormati di seluruh sistem gerak, dengan cabang tersendiri di motion.js, bukan sekadar `transition: none`.
- Escape menutup ketiga dialog; toast memakai `role="status"`; semua 49 kontrol punya nama; semua gambar punya alt.
- Tidak ada gulir mendatar di 375, 768, 1280, maupun 1920; konten dibatasi 1180px dan dipusatkan; reflow 200% bersih tanpa tumpang tindih.
- Label formulir implisit (`<label>` membungkus `<input>`), `<input type="date">` asli dengan `min`, bentrok jadwal ditampilkan inline di dekat kolomnya, bukan lewat toast.
- Suara Indonesia yang konsisten, tarif dan zona nyata, lambang dan foto gedung asli, Plus Jakarta Sans alih-alih Inter.

Not checked

- Performa tidak diprofil. Tidak ada angka LCP, INP, atau CLS; tiga butir di Noticeable adalah dugaan dari kode.
- Mode gelap: situs mendeklarasikan `color-scheme: light` dan tidak punya tema gelap, jadi tidak ada yang bisa dibandingkan.
- Pembaca layar sungguhan (NVDA/VoiceOver) tidak dijalankan; temuan aksesibilitas berasal dari DOM, pengukuran kontras, dan uji Tab.
- Lighthouse / panel aksesibilitas browser tidak dijalankan.
- `app/admin-panel.jsx` diparkir dan tidak diimpor; tidak ditinjau.
- Ukuran teks terbesar sistem operasi tidak diuji (hanya zoom 200%).
