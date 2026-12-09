// Aturan pemesanan Gedung AAC: kapan dua agenda bertabrakan, kapan sebuah
// tanggal dianggap penuh, dan berapa biayanya.
//
// Berkas ini sengaja murni — tidak menyentuh database, jaringan, maupun DOM —
// supaya aturannya bisa dibaca dan diuji sendiri, dan dipakai sama persis di
// browser (untuk peringatan dini) maupun di server (untuk keputusan akhir).

export const STATUS_PENDING_REVIEW = "Menunggu Verifikasi";
export const STATUS_PENDING_PAYMENT = "Menunggu Pembayaran";
export const STATUS_BOOKED = "Booked";
export const STATUS_REJECTED = "Ditolak";

export const STATUSES = [
  STATUS_PENDING_REVIEW,
  STATUS_PENDING_PAYMENT,
  STATUS_BOOKED,
  STATUS_REJECTED,
];

export const APPLICANT_INTERNAL = "Internal USK";
export const APPLICANT_EXTERNAL = "Eksternal / Umum";
export const APPLICANT_TYPES = [APPLICANT_INTERNAL, APPLICANT_EXTERNAL];

// Gedung punya enam zona. Begitu empat terpakai, sisanya tidak cukup untuk
// menggelar acara tersendiri, jadi tanggalnya dihitung penuh.
export const ZONES_FULL_THRESHOLD = 4;

/** Ubah objek Date menjadi kunci YYYY-MM-DD menurut waktu setempat. */
export function dateToKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

/** Benarkah teks ini tanggal YYYY-MM-DD yang sungguh ada di kalender? */
export function isValidDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // Date menerima 31 Februari dan diam-diam menggesernya ke Maret; bandingkan
  // hasilnya dengan masukannya untuk menangkap tanggal yang tidak ada.
  const parsed = new Date(`${value}T00:00:00`);
  return !Number.isNaN(parsed.getTime()) && dateToKey(parsed) === value;
}

/** Geser kunci tanggal sekian hari. */
export function addDays(dateKey, delta) {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() + delta);
  return dateToKey(date);
}

/** Semua tanggal yang ditempati sebuah pemesanan. */
export function datesCovered(startDate, days) {
  if (!isValidDateKey(startDate)) return [];
  const total = Math.max(1, Number(days) || 1);
  return Array.from({ length: total }, (_, index) => addDays(startDate, index));
}

/** Pemesanan yang ditolak tidak lagi menahan zona apa pun. */
function isBlocking(booking) {
  return booking.status !== STATUS_REJECTED;
}

/** Agenda yang menempati satu tanggal tertentu. */
export function bookingsOnDate(bookings, dateKey) {
  return bookings.filter(
    (booking) => isBlocking(booking) && datesCovered(booking.date, booking.days).includes(dateKey),
  );
}

/**
 * Tabrakan antara rencana pemesanan dan yang sudah tercatat: zona yang sama
 * pada hari yang sama, atau hari yang ditutup seluruhnya oleh agenda kampus.
 *
 * `ignoreId` dipakai saat menyunting sebuah pemesanan, supaya ia tidak
 * dilaporkan bertabrakan dengan dirinya sendiri.
 */
export function findConflicts(bookings, { zones, date, days, ignoreId = null }) {
  const wanted = new Set(zones || []);
  const dates = new Set(datesCovered(date, days));
  const conflicts = [];

  for (const booking of bookings) {
    if (!isBlocking(booking) || booking.id === ignoreId) continue;
    for (const covered of datesCovered(booking.date, booking.days)) {
      if (!dates.has(covered)) continue;
      // Agenda kampus menutup seluruh gedung, apa pun yang diminta.
      const overlap = booking.isCampusBlock
        ? booking.zones
        : (booking.zones || []).filter((zone) => wanted.has(zone));
      if (overlap.length === 0) continue;
      conflicts.push({
        date: covered,
        bookingId: booking.id,
        eventName: booking.eventName,
        zones: overlap,
      });
    }
  }
  return conflicts;
}

/** Tidak ada lagi yang berarti untuk dipesan pada tanggal ini. */
export function isDateFull(bookings, dateKey) {
  const events = bookingsOnDate(bookings, dateKey);
  if (events.some((event) => event.isCampusBlock)) return true;
  const taken = new Set(events.flatMap((event) => event.zones || []));
  return taken.size >= ZONES_FULL_THRESHOLD;
}

/**
 * Biaya dan lama pemesanan, dihitung dari paketnya.
 *
 * Konser ditagih per jam melintasi hari persiapan dan hari pentas, jadi
 * lamanya mengikuti jam yang diminta: dua hari bila ada jam H-1, satu hari
 * bila tidak. Paket lain ditagih per hari.
 */
export function quoteFor(pkg, { days = 1, hoursH1 = 0, hoursDay = 0 } = {}) {
  if (!pkg) return { totalCost: 0, days: 1, durationText: "1 Hari" };

  if (pkg.isConcert) {
    const prep = Math.max(0, Number(hoursH1) || 0);
    const show = Math.max(0, Number(hoursDay) || 0);
    return {
      totalCost: prep * pkg.priceH1 + show * pkg.priceDay,
      days: prep > 0 ? 2 : 1,
      durationText: `H-1 (${prep} Jam) & Hari-H (${show} Jam)`,
    };
  }

  const total = Math.max(1, Number(days) || 1);
  return {
    totalCost: pkg.price * total,
    days: total,
    durationText: `${total} Hari`,
  };
}

/**
 * Tanggal hari ini menurut Banda Aceh (WIB), tempat gedungnya berdiri.
 *
 * Memakai zona waktu server akan menolak tanggal yang sebenarnya masih sah
 * selama beberapa jam setiap malam, karena server bisa saja sudah berganti
 * hari lebih dulu — atau belum.
 */
export function todayInWIB() {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return [
    wib.getUTCFullYear(),
    String(wib.getUTCMonth() + 1).padStart(2, "0"),
    String(wib.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

/**
 * Periksa isian sebuah pemesanan yang dicatat pengelola.
 * Mengembalikan objek berisi pesan per kolom; kosong berarti lolos.
 */
export function validateBookingInput(input, pkg) {
  const problems = {};

  if (!pkg) problems.packageId = "Paket wajib dipilih.";

  const eventName = (input.eventName || "").trim();
  if (!eventName) problems.eventName = "Nama kegiatan wajib diisi.";
  else if (eventName.length > 160) problems.eventName = "Nama kegiatan maksimal 160 karakter.";

  const orgName = (input.orgName || "").trim();
  if (!orgName) problems.orgName = "Nama pemohon atau instansi wajib diisi.";
  else if (orgName.length > 160) problems.orgName = "Nama pemohon maksimal 160 karakter.";

  if (!APPLICANT_TYPES.includes(input.applicantType)) {
    problems.applicantType = "Jenis pemohon tidak dikenali.";
  }
  if (input.status && !STATUSES.includes(input.status)) {
    problems.status = "Status tidak dikenali.";
  }
  if (!isValidDateKey(input.date)) {
    problems.date = "Tanggal tidak dikenali.";
  }

  const days = Number(input.days);
  if (!Number.isInteger(days) || days < 1 || days > 30) {
    problems.days = "Durasi harus 1 sampai 30 hari.";
  }
  if ((input.note || "").length > 400) {
    problems.note = "Catatan maksimal 400 karakter.";
  }

  return problems;
}
