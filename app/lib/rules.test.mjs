// node --test app/lib/rules.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  STATUS_BOOKED,
  STATUS_PENDING_REVIEW,
  STATUS_REJECTED,
  addDays,
  datesCovered,
  findConflicts,
  isDateFull,
  isValidDateKey,
  quoteFor,
  validateBookingInput,
} from "./rules.js";

function booking(id, zones, date, days, status = STATUS_BOOKED, isCampusBlock = false) {
  return { id, eventName: `Agenda ${id}`, zones, date, days, status, isCampusBlock };
}

test("datesCovered menghitung lintas bulan dan tahun", () => {
  assert.deepEqual(datesCovered("2026-12-30", 3), ["2026-12-30", "2026-12-31", "2027-01-01"]);
  assert.deepEqual(datesCovered("2026-12-01", 0), ["2026-12-01"], "durasi 0 dihitung 1 hari");
  assert.deepEqual(datesCovered("bukan-tanggal", 2), [], "tanggal rusak tidak ditebak");
});

test("addDays bisa mundur melewati awal bulan", () => {
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
  assert.equal(addDays("2028-03-01", -1), "2028-02-29", "2028 tahun kabisat");
});

test("isValidDateKey menolak tanggal yang tidak ada di kalender", () => {
  assert.equal(isValidDateKey("2026-02-28"), true);
  assert.equal(isValidDateKey("2026-02-31"), false, "31 Februari tidak ada");
  assert.equal(isValidDateKey("2026-13-01"), false);
  assert.equal(isValidDateKey("12 Desember"), false);
  assert.equal(isValidDateKey(null), false);
});

test("zona sama pada hari sama bertabrakan, zona berbeda tidak", () => {
  const existing = [booking("BK-1", ["Event Hall", "Lobby Bawah"], "2026-12-20", 1)];

  assert.equal(findConflicts(existing, { zones: ["Event Hall"], date: "2026-12-20", days: 1 }).length, 1);
  assert.equal(findConflicts(existing, { zones: ["Ruang VIP"], date: "2026-12-20", days: 1 }).length, 0);
  assert.equal(findConflicts(existing, { zones: ["Event Hall"], date: "2026-12-21", days: 1 }).length, 0);
});

test("tabrakan terdeteksi di tengah agenda yang panjang", () => {
  const existing = [booking("BK-1", ["Event Hall"], "2026-12-20", 3)];

  assert.equal(
    findConflicts(existing, { zones: ["Event Hall"], date: "2026-12-22", days: 1 }).length, 1,
    "hari terakhir agenda tiga hari",
  );
  // Agenda berjalan 20–22; permintaan 18–21 menimpa dua harinya saja.
  assert.deepEqual(
    findConflicts(existing, { zones: ["Event Hall"], date: "2026-12-18", days: 4 })
      .map((clash) => clash.date),
    ["2026-12-20", "2026-12-21"],
  );
  assert.equal(
    findConflicts(existing, { zones: ["Event Hall"], date: "2026-12-18", days: 6 }).length, 3,
    "rentang yang menelan seluruh agenda",
  );
});

test("ignoreId membuat penyuntingan tidak bertabrakan dengan dirinya sendiri", () => {
  const existing = [booking("BK-1", ["Event Hall"], "2026-12-20", 1)];
  const clashes = findConflicts(existing, {
    zones: ["Event Hall"], date: "2026-12-20", days: 1, ignoreId: "BK-1",
  });
  assert.equal(clashes.length, 0);
});

test("pemesanan yang ditolak tidak menahan apa pun", () => {
  const existing = [booking("BK-1", ["Event Hall"], "2026-12-20", 1, STATUS_REJECTED)];

  assert.equal(findConflicts(existing, { zones: ["Event Hall"], date: "2026-12-20", days: 1 }).length, 0);
  assert.equal(isDateFull(existing, "2026-12-20"), false);
});

test("agenda kampus menutup seluruh gedung", () => {
  const existing = [booking("USK-0001", ["Event Hall"], "2026-12-25", 1, STATUS_BOOKED, true)];

  // Zona yang diminta tidak disebut di agenda kampus pun tetap tertutup.
  const clashes = findConflicts(existing, { zones: ["Area Luar Gedung"], date: "2026-12-25", days: 1 });
  assert.equal(clashes.length, 1);
  assert.equal(isDateFull(existing, "2026-12-25"), true);
});

test("tanggal penuh setelah empat zona terpakai", () => {
  const tiga = [booking("BK-1", ["Event Hall", "Lobby Bawah", "Lobby VIP"], "2026-12-20", 1)];
  assert.equal(isDateFull(tiga, "2026-12-20"), false);

  const empat = [...tiga, booking("BK-2", ["Ruang VIP"], "2026-12-20", 1, STATUS_PENDING_REVIEW)];
  assert.equal(isDateFull(empat, "2026-12-20"), true, "yang belum diverifikasi tetap menahan zona");
});

test("tarif harian dikalikan jumlah hari", () => {
  const pkg = { price: 8_500_000 };

  assert.deepEqual(quoteFor(pkg, { days: 3 }), {
    totalCost: 25_500_000, days: 3, durationText: "3 Hari",
  });
  assert.equal(quoteFor(pkg, { days: 0 }).totalCost, 8_500_000, "durasi 0 ditagih satu hari");
});

test("konser ditagih per jam dan lamanya mengikuti jam persiapan", () => {
  const pkg = { isConcert: true, priceH1: 1_000_000, priceDay: 1_500_000 };

  const denganPersiapan = quoteFor(pkg, { days: 9, hoursH1: 6, hoursDay: 8 });
  assert.equal(denganPersiapan.totalCost, 6_000_000 + 12_000_000);
  assert.equal(denganPersiapan.days, 2, "jumlah hari dari paket, bukan dari permintaan");
  assert.equal(denganPersiapan.durationText, "H-1 (6 Jam) & Hari-H (8 Jam)");

  const tanpaPersiapan = quoteFor(pkg, { hoursH1: 0, hoursDay: 8 });
  assert.equal(tanpaPersiapan.days, 1);
  assert.equal(tanpaPersiapan.totalCost, 12_000_000);
});

test("validasi menyebut setiap kolom yang bermasalah", () => {
  const pkg = { id: "SEM-1", category: "Seminar" };

  const kosong = validateBookingInput(
    { eventName: "", orgName: "", applicantType: "Tamu", date: "bukan", days: 0 },
    null,
  );
  assert.ok(kosong.packageId && kosong.eventName && kosong.orgName);
  assert.ok(kosong.applicantType && kosong.date && kosong.days);

  const benar = validateBookingInput(
    {
      eventName: "Seminar Nasional", orgName: "BEM USK",
      applicantType: "Internal USK", date: "2027-01-20", days: 2, status: "Booked",
    },
    pkg,
  );
  assert.deepEqual(benar, {});

  const terlaluPanjang = validateBookingInput(
    {
      eventName: "x".repeat(161), orgName: "BEM USK",
      applicantType: "Internal USK", date: "2027-01-20", days: 2,
    },
    pkg,
  );
  assert.ok(terlaluPanjang.eventName);
});
