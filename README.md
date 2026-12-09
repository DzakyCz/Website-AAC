# SIP-AAC Dayan Dawood USK

Aplikasi **Next.js App Router** untuk informasi, tarif, kalender ketersediaan, dan pemesanan Gedung AAC Universitas Syiah Kuala. Satu aplikasi, tanpa backend dan tanpa database — data contoh ada di [app/data.js](app/data.js).

## Cara kerjanya

Pemesanan masuk lewat WhatsApp atau telepon. **Pengelola yang mencatatnya** di panel, lalu tanggal itu langsung terlihat di kalender publik.

- **Formulir publik tidak menyimpan apa pun.** Ia hanya menyusun pesan WhatsApp berisi rincian yang sudah diisi. Jadi pengunjung tidak bisa mengunci tanggal hanya dengan mengisi formulir.
- **Panel pengelola** punya formulir pencatatan: tanggal, durasi, paket, nama kegiatan, pemohon, status, dan catatan internal. Panel ini **sedang dicabut** dari aplikasi sampai bagian publiknya selesai — lihat [Memasang kembali panel pengelola](#memasang-kembali-panel-pengelola).
- **Tarif dan zona** ketetapan resmi yang berubah paling banter setahun sekali, jadi tempatnya di [app/data.js](app/data.js) dan ikut terekam di riwayat git.

Aturan yang dijaga aplikasi, bukan diketik ulang:

- **Biaya dan lama acara** dihitung dari paket yang dipilih — salah ketik di layar tidak bisa menjadi tarif yang tercatat salah.
- **Zona** disalin dari paket, bukan diisi manual.
- **Bentrok jadwal** diperiksa sebelum pencatatan diterima: zona yang sama pada tanggal yang sama ditolak, dan agenda kampus menutup seluruh gedung.
- **Tanggal penuh** dihitung setelah empat zona terpakai.

> **Catatan:** pencatatan masih tersimpan di memori browser saja — menyegarkan halaman mengembalikannya ke data contoh. Database dan backend direncanakan pada tahap akhir.

## Menjalankan di Lokal

Butuh Node.js 20.9+.

```bash
npm install
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000).

Menjalankan uji aturan pemesanan:

```bash
npm test
```

## Memasang kembali panel pengelola

Panel pengelola **sedang dicabut**. Tidak ada route `/admin-pengelola`, tidak ada link di navbar, dan kodenya tidak ikut dibuild — `grep -rl "Blokir tanggal kampus" .next` setelah build hasilnya kosong.

Kodenya tetap utuh di repo, tinggal dipasang kembali saat bagian publiknya siap:

| Berkas | Keadaan sekarang |
| --- | --- |
| [app/admin-panel.jsx](app/admin-panel.jsx) | Utuh, tidak diimpor siapa pun |
| [parked/proxy.js](parked/proxy.js) | Utuh, di luar jangkauan build |
| [parked/admin-panel.css](parked/admin-panel.css) | Gayanya, dikeluarkan dari `app/globals.css` |
| [app/tabs.js](app/tabs.js) | Tab `admin` dihapus dari `TAB_SLUGS` |

Langkah memasangnya:

1. **[app/tabs.js](app/tabs.js)** — kembalikan `admin: "admin-pengelola"` ke `TAB_SLUGS`, lalu saring dengan flag build supaya web publik tidak membawanya:

   ```js
   export const ADMIN_ENABLED = process.env.NEXT_PUBLIC_ADMIN_ENABLED === "true";

   export function availableTabs() {
     return Object.keys(TAB_SLUGS).filter((tab) => tab !== "admin" || ADMIN_ENABLED);
   }
   ```

   Tulis `process.env.NEXT_PUBLIC_ADMIN_ENABLED` utuh seperti di atas — Next hanya mengganti nilainya saat build kalau melihat ekspresi lengkapnya, bukan hasil destructuring.

2. **[app/globals.css](app/globals.css)** — tempelkan isi [parked/admin-panel.css](parked/admin-panel.css) ke ujung berkas.

3. **[app/site-app.jsx](app/site-app.jsx)** — kembalikan label navbar dan pemakaian panelnya:

   ```jsx
   import AdminPanel from "#admin-panel";
   // NAV_LABELS: admin: "Admin Pengelola",

   {displayedTab === "admin" && (
     <AdminPanel
       bookings={bookings}
       setBookings={setBookings}
       onShowSummary={setModalBooking}
       onMessage={showMessage}
       onSelectDate={setSelectedDate}
       todayKey={todayKey}
     />
   )}
   ```

4. **Pisahkan dari bundel publik.** Ini bagian yang mudah terlewat: menyembunyikan panel dengan `displayedTab !== "admin"` saja membuat seluruh markup dan logikanya tetap ikut terkirim ke setiap pengunjung dan bisa dibaca dari berkas JavaScript-nya. Jadi modulnya ditukar saat resolusi modul, bukan diandalkan pada dead-code elimination bundler:

   - `app/admin-panel.disabled.jsx` — komponen yang hanya `return null`
   - `next.config.mjs`:

     ```js
     const adminEnabled = process.env.NEXT_PUBLIC_ADMIN_ENABLED === "true";

     export default {
       turbopack: {
         resolveAlias: {
           "#admin-panel": adminEnabled
             ? "./app/admin-panel.jsx"
             : "./app/admin-panel.disabled.jsx",
         },
       },
     };
     ```

   Alias ini di jalur Turbopack (default Next 16 untuk `dev` dan `build`). Kalau nanti ada yang menjalankan `next build --webpack`, alias ini tidak terbaca dan kode panel akan ikut terbawa lagi.

5. **Deploy dua project Vercel dari repo yang sama.** Project publik tanpa environment variable apa pun; project pengelola — mis. `admin-aac.vercel.app`, domainnya jangan disebarkan — dengan:

   | Variabel | Nilai |
   | --- | --- |
   | `NEXT_PUBLIC_ADMIN_ENABLED` | `true` |
   | `ADMIN_USER` | nama pengguna untuk password gate |
   | `ADMIN_PASSWORD` | password panjang dan acak |

   Pindahkan dulu [parked/proxy.js](parked/proxy.js) ke root repo (`./proxy.js`) — Next hanya mengenali konvensi itu di root. Ia lalu meminta username + password (HTTP Basic Auth) sebelum halaman panel disajikan. `NEXT_PUBLIC_ADMIN_ENABLED` dibaca saat `next build`, bukan saat server berjalan — setelah mengubahnya di Vercel, jalankan **Redeploy**.

6. **Periksa hasilnya**, jangan diasumsikan:

   ```bash
   NEXT_PUBLIC_ADMIN_ENABLED=false npx next build
   grep -rl "Blokir tanggal kampus" .next/static   # harus kosong
   ```

## Deploy

Satu project Vercel, tanpa environment variable apa pun. Panel pengelola tidak ada di build ini.

## Struktur Utama

| Berkas | Isi |
| --- | --- |
| [app/site-app.jsx](app/site-app.jsx) | Halaman publik: hero, kalender, tarif, formulir pemesanan. |
| [app/admin-panel.jsx](app/admin-panel.jsx) | Panel pengelola, **diparkir** — tidak diimpor dan tidak ikut dibuild. |
| [app/data.js](app/data.js) | Kategori, zona, tarif resmi, dan data pemesanan contoh. |
| [app/format.js](app/format.js) | Format rupiah dan tanggal, dipakai bersama. |
| [app/lib/rules.js](app/lib/rules.js) | Aturan pemesanan murni: bentrok, tanggal penuh, perhitungan tarif, validasi. |
| [app/lib/rules.test.mjs](app/lib/rules.test.mjs) | Uji aturan di atas. |
| [app/lib/booking-id.js](app/lib/booking-id.js) | Penomoran `BK-2026-001`. |
| [app/tabs.js](app/tabs.js) | Slug URL tiap halaman; menentukan tab mana yang ikut dibuild. |
| [app/[tab]/page.jsx](app/%5Btab%5D/page.jsx) | Satu route untuk semua tab. |
| [app/motion.js](app/motion.js) | Animasi GSAP, termasuk transisi antar halaman. |
| [parked/proxy.js](parked/proxy.js) | Password gate panel, **diparkir** di luar build. |

## Sumber Foto

- Gedung AAC: [Universitas Syiah Kuala](https://usk.ac.id/wp-content/uploads/2025/10/Gedung-AAC.jpg).
- Dokumentasi wisuda: [Universitas Syiah Kuala](https://usk.ac.id/wp-content/uploads/2025/02/2.-USK-Luluskan-1.691-Wisudawan.jpeg) dan [Universitas Syiah Kuala](https://usk.ac.id/wp-content/uploads/2025/02/5.-USK-Luluskan-1.691-Wisudawan.jpeg).
- Galeri kegiatan: [Universitas Syiah Kuala](https://usk.ac.id/wp-content/uploads/2025/02/3.-USK-Luluskan-1.691-Wisudawan.jpeg) dan [Universitas Syiah Kuala](https://usk.ac.id/wp-content/uploads/2025/02/4.-USK-Luluskan-1.691-Wisudawan.jpeg).
