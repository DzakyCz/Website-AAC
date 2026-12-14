import { dateToKey } from "./lib/rules";

// Kategori acara, urut seperti di daftar tarif resmi.
export const CATEGORIES = ["Seminar", "Resepsi", "Pameran", "Wisuda", "Komersil"];

export const ALL_ZONES = [
  "Event Hall",
  "Lobby Bawah",
  "Lobby VIP",
  "Ruang VIP",
  "Flamboyan Lt. III",
  "Area Luar Gedung",
];

export const PRICELIST_DATA = [
  { id: "SEM-1", category: "Seminar", categoryLabel: "Kegiatan Seminar", name: "Ruang Event Hall + Lobby Bawah", unit: "Hari", price: 8500000, zones: ["Event Hall", "Lobby Bawah"] },
  { id: "SEM-2", category: "Seminar", categoryLabel: "Kegiatan Seminar", name: "Lobby VIP", unit: "Hari", price: 1000000, zones: ["Lobby VIP"] },
  { id: "SEM-3", category: "Seminar", categoryLabel: "Kegiatan Seminar", name: "Ruang VIP", unit: "Hari", price: 4000000, zones: ["Ruang VIP"] },
  { id: "SEM-5", category: "Seminar", categoryLabel: "Kegiatan Seminar", name: "Flamboyan Lantai III", unit: "Hari", price: 3500000, zones: ["Flamboyan Lt. III"] },
  { id: "RES-1", category: "Resepsi", categoryLabel: "Kegiatan Resepsi", name: "Paket I (Ruang Event Hall + Lobby Bawah + Lobby VIP + Ruang VIP)", unit: "Hari", price: 18000000, zones: ["Event Hall", "Lobby Bawah", "Lobby VIP", "Ruang VIP"] },
  { id: "RES-2", category: "Resepsi", categoryLabel: "Kegiatan Resepsi", name: "Paket II (Ruang Event Hall + Lobby Bawah + Lobby VIP)", unit: "Hari", price: 15000000, zones: ["Event Hall", "Lobby Bawah", "Lobby VIP"] },
  { id: "RES-3", category: "Resepsi", categoryLabel: "Kegiatan Resepsi", name: "Paket III (Ruang Event Hall + Lobby Bawah)", unit: "Hari", price: 12000000, zones: ["Event Hall", "Lobby Bawah"] },
  { id: "PAM-1", category: "Pameran", categoryLabel: "Kegiatan Pameran", name: "Ruang Event Hall", unit: "Hari", price: 7000000, zones: ["Event Hall"] },
  { id: "PAM-2", category: "Pameran", categoryLabel: "Kegiatan Pameran", name: "Lobby Bawah", unit: "Hari", price: 3300000, zones: ["Lobby Bawah"] },
  { id: "PAM-4", category: "Pameran", categoryLabel: "Kegiatan Pameran", name: "Lobby VIP", unit: "Hari", price: 2750000, zones: ["Lobby VIP"] },
  { id: "PAM-5", category: "Pameran", categoryLabel: "Kegiatan Pameran", name: "Ruang VIP", unit: "Hari", price: 4000000, zones: ["Ruang VIP"] },
  { id: "PAM-6", category: "Pameran", categoryLabel: "Kegiatan Pameran", name: "Pemasangan di Luar Gedung", unit: "Hari", price: 2000000, zones: ["Area Luar Gedung"] },
  { id: "WIS-1", category: "Wisuda", categoryLabel: "Kegiatan Wisuda", name: "Paket I (Ruang Event Hall + Lobby Bawah + Lobby VIP + Ruang VIP)", unit: "Hari", price: 15000000, zones: ["Event Hall", "Lobby Bawah", "Lobby VIP", "Ruang VIP"] },
  { id: "WIS-2", category: "Wisuda", categoryLabel: "Kegiatan Wisuda", name: "Paket II (Ruang Event Hall + Lobby Bawah + Lobby VIP)", unit: "Hari", price: 12000000, zones: ["Event Hall", "Lobby Bawah", "Lobby VIP"] },
  { id: "WIS-3", category: "Wisuda", categoryLabel: "Kegiatan Wisuda", name: "Paket III (Ruang Event Hall + Lobby Bawah)", unit: "Hari", price: 10000000, zones: ["Event Hall", "Lobby Bawah"] },
  { id: "KON-ALL", category: "Komersil", categoryLabel: "Komersil (Konser)", name: "Event Hall + Lobby Bawah + Lobby VIP", unit: "Jam (H-1 & Hari-H)", priceH1: 1000000, priceDay: 1500000, zones: ["Event Hall", "Lobby Bawah", "Lobby VIP"], isConcert: true },
];

/**
 * Tanggal data contoh dihitung relatif terhadap hari ini, bukan ditulis tetap.
 *
 * Versi sebelumnya memakai tanggal November 2026 yang ditulis langsung. Begitu
 * November lewat, kalender bulan berjalan jadi kosong melompong dan melaporkan
 * seluruh hari tersedia - keterangan yang keliru tentang gedung yang nyata.
 * Dengan selisih hari, peragaannya tidak pernah basi lagi.
 *
 * Ini tetap data karangan. Label "Data contoh" di kartu kalender yang
 * mengatakannya kepada pengunjung; jangan dihapus selama data ini masih di sini.
 */
function hariDariSekarang(selisih) {
  const tanggal = new Date();
  tanggal.setDate(tanggal.getDate() + selisih);
  return dateToKey(tanggal);
}

const BULAN_SINGKAT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** "2 Hari (17 - 18 Des 2026)", dan "30 Nov - 1 Des" saat menyeberang bulan. */
function rentangDuaHari(kunci) {
  const [tahun, bulan, hari] = kunci.split("-").map(Number);
  const mulai = new Date(tahun, bulan - 1, hari);
  const akhir = new Date(tahun, bulan - 1, hari + 1);
  const awalTertulis = mulai.getMonth() === akhir.getMonth()
    ? String(mulai.getDate())
    : `${mulai.getDate()} ${BULAN_SINGKAT[mulai.getMonth()]}`;
  return `2 Hari (${awalTertulis} - ${akhir.getDate()} ${BULAN_SINGKAT[akhir.getMonth()]} ${akhir.getFullYear()})`;
}

const DEMO_WISUDA = hariDariSekarang(3);
const DEMO_PAMERAN = hariDariSekarang(10);
const DEMO_RESEPSI = hariDariSekarang(14);

export const INITIAL_BOOKINGS = [
  {
    id: "BK-2026-001",
    eventName: "Wisuda Sarjana & Pascasarjana USK Periode IV",
    orgName: "Biro Akademik Universitas Syiah Kuala",
    applicantType: "Internal USK",
    category: "Wisuda",
    packageName: "Paket I (Ruang Event Hall + Lobby Bawah + Lobby VIP + Ruang VIP)",
    zones: ["Event Hall", "Lobby Bawah", "Lobby VIP", "Ruang VIP"],
    date: DEMO_WISUDA,
    days: 2,
    durationText: rentangDuaHari(DEMO_WISUDA),
    totalCost: 30000000,
    status: "Booked",
    paymentProof: "Disposisi Internal USK",
    isCampusBlock: true,
  },
  {
    id: "BK-2026-002",
    eventName: "Aceh Tech & Innovation Expo 2026",
    orgName: "Ikatan Alumni Teknik USK",
    applicantType: "Eksternal / Umum",
    category: "Pameran",
    packageName: "Ruang Event Hall",
    zones: ["Event Hall"],
    date: DEMO_PAMERAN,
    days: 1,
    durationText: "1 Hari",
    totalCost: 7000000,
    status: "Booked",
    paymentProof: "Bukti_Transfer_BSI_7jt.pdf",
    isCampusBlock: false,
  },
  {
    id: "BK-2026-003",
    eventName: "Seminar Nasional Kewirausahaan Mahasiswa",
    orgName: "BEM Universitas Syiah Kuala",
    applicantType: "Internal USK",
    category: "Seminar",
    packageName: "Flamboyan Lantai III",
    zones: ["Flamboyan Lt. III"],
    date: DEMO_PAMERAN,
    days: 1,
    durationText: "1 Hari",
    totalCost: 3500000,
    status: "Menunggu Verifikasi",
    paymentProof: null,
    isCampusBlock: false,
  },
  {
    id: "BK-2026-004",
    eventName: "Resepsi Pernikahan Keluarga Besar H. Sulaiman",
    orgName: "dr. Cut Meutia Sari",
    applicantType: "Eksternal / Umum",
    category: "Resepsi",
    packageName: "Paket II (Ruang Event Hall + Lobby Bawah + Lobby VIP)",
    zones: ["Event Hall", "Lobby Bawah", "Lobby VIP"],
    date: DEMO_RESEPSI,
    days: 1,
    durationText: "1 Hari",
    totalCost: 15000000,
    status: "Menunggu Pembayaran",
    paymentProof: null,
    isCampusBlock: false,
  },
];
