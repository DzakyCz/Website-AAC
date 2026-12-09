"use client";

// Panel pengelola: pencatatan pemesanan yang masuk lewat WhatsApp atau
// telepon, verifikasi statusnya, dan penguncian tanggal agenda kampus.
//
// SEDANG DIPARKIR. Tidak ada satu pun berkas yang mengimpor modul ini, jadi
// ia tidak ikut dibuild dan tidak terkirim ke pengunjung — halaman panel memang
// dicabut sampai bagian publiknya selesai.
//
// Dibiarkan utuh di sini supaya bisa dipasang kembali tanpa ditulis ulang:
// impor relatifnya (./data, ./format, ./lib/rules) sudah benar dari posisi ini.
// Langkah pemasangannya ada di README, bagian "Memasang kembali panel
// pengelola".

import { useState } from "react";
import { X } from "lucide-react";

import { ALL_ZONES, CATEGORIES, PRICELIST_DATA } from "./data";
import { formatDateID, formatRupiah } from "./format";
import { findConflicts, quoteFor, validateBookingInput } from "./lib/rules";
import { nextBookingId } from "./lib/booking-id";

const EMPTY_ENTRY = {
  date: "",
  days: 1,
  packageId: "SEM-1",
  eventName: "",
  orgName: "",
  applicantType: "Internal USK",
  status: "Booked",
  note: "",
};

const PENDING_STATUSES = ["Menunggu Verifikasi", "Menunggu Pembayaran"];

export default function AdminPanel({
  bookings,
  setBookings,
  onShowSummary,
  onMessage,
  onSelectDate,
  todayKey,
}) {
  const [entryForm, setEntryForm] = useState(EMPTY_ENTRY);
  const [blockDate, setBlockDate] = useState(todayKey);
  const [blockTitle, setBlockTitle] = useState("");

  const packages = PRICELIST_DATA;
  const entryPackage = packages.find((item) => item.id === entryForm.packageId);
  const entryQuote = quoteFor(entryPackage, { days: Number(entryForm.days) || 1 });

  const pendingCount = bookings.filter((booking) => PENDING_STATUSES.includes(booking.status)).length;
  const bookedCount = bookings.filter((booking) => booking.status === "Booked").length;
  const revenue = bookings
    .filter((booking) => booking.status === "Booked" && booking.applicantType === "Eksternal / Umum")
    .reduce((sum, booking) => sum + (booking.totalCost || 0), 0);

  function changeBookingStatus(id, status) {
    setBookings((current) => current.map((booking) => booking.id !== id ? booking : {
      ...booking,
      status,
      paymentProof: status === "Booked" && !booking.paymentProof
        ? booking.applicantType === "Internal USK" ? "Disetujui Admin BUK" : "Tervalidasi Manual Admin"
        : booking.paymentProof,
    }));
    onMessage(`Status pengajuan diperbarui menjadi ${status}.`);
  }

  function addCampusBlock(event) {
    event.preventDefault();
    const clash = findConflicts(bookings, { zones: ALL_ZONES, date: blockDate, days: 1 })[0];
    if (clash) {
      onMessage(`Tanggal itu sudah dipakai ${clash.eventName}. Hapus dulu agendanya.`, "error");
      return;
    }
    setBookings((current) => [{
      id: `USK-${Date.now().toString().slice(-4)}`,
      eventName: blockTitle.trim(),
      orgName: "Universitas Syiah Kuala (Agenda Resmi)",
      applicantType: "Internal USK",
      category: "Agenda Kampus",
      packageName: "Seluruh Zona Gedung AAC Dayan Dawood",
      zones: [...ALL_ZONES],
      date: blockDate,
      days: 1,
      durationText: "1 Hari",
      totalCost: 0,
      status: "Booked",
      paymentProof: "Agenda Resmi Universitas",
      isCampusBlock: true,
    }, ...current]);
    onSelectDate(blockDate);
    setBlockTitle("");
    onMessage(`Tanggal ${formatDateID(blockDate)} berhasil dikunci di kalender publik.`, "warning");
  }

  function removeBooking(booking) {
    const label = booking.isCampusBlock
      ? `Buka kembali blokir ${formatDateID(booking.date)}?`
      : `Hapus ${booking.id} — ${booking.eventName}?`;
    if (!window.confirm(label)) return;
    setBookings((current) => current.filter((entry) => entry.id !== booking.id));
    onMessage(booking.isCampusBlock ? "Blokir dibuka kembali." : `${booking.id} dihapus.`);
  }

  function updateEntry(field, value) {
    setEntryForm((current) => ({ ...current, [field]: value }));
  }

  // Tarif, zona, dan lama acara diambil dari paket, bukan diketik ulang,
  // supaya salah ketik tidak bisa menjadi tarif yang tercatat salah.
  function submitEntry(event) {
    event.preventDefault();

    const problems = validateBookingInput(entryForm, entryPackage);
    const firstProblem = Object.values(problems)[0];
    if (firstProblem) {
      onMessage(firstProblem, "error");
      return;
    }

    const clash = findConflicts(bookings, {
      zones: entryPackage.zones,
      date: entryForm.date,
      days: entryQuote.days,
    })[0];
    if (clash) {
      onMessage(
        `Bertabrakan dengan ${clash.eventName} pada ${formatDateID(clash.date)} (${clash.zones.join(", ")}).`,
        "error",
      );
      return;
    }

    const booking = {
      id: nextBookingId(bookings),
      eventName: entryForm.eventName.trim(),
      orgName: entryForm.orgName.trim(),
      applicantType: entryForm.applicantType,
      category: entryPackage.category,
      packageId: entryPackage.id,
      packageName: entryPackage.name,
      zones: [...entryPackage.zones],
      date: entryForm.date,
      days: entryQuote.days,
      durationText: entryQuote.durationText,
      totalCost: entryQuote.totalCost,
      status: entryForm.status,
      paymentProof: null,
      note: entryForm.note.trim(),
      isCampusBlock: false,
    };
    setBookings((current) => [booking, ...current]);
    onSelectDate(booking.date);
    setEntryForm({ ...EMPTY_ENTRY, date: entryForm.date, status: entryForm.status });

    const late = entryForm.date < todayKey ? " Tanggal ini sudah lewat." : "";
    onMessage(`${booking.id} tercatat untuk ${formatDateID(booking.date)}.${late}`, late ? "warning" : "success");
  }

  const blocked = bookings.filter((booking) => booking.isCampusBlock);

  return (
    <section className="site-width page-section">
      <div className="page-title"><span className="eyebrow">PANEL PENGELOLA</span><h1>Catat pemesanan.</h1><p>Masukkan tanggal yang sudah dibooking agar langsung terlihat di kalender publik.</p></div>
      <form className="panel entry-panel" onSubmit={submitEntry}>
        <div className="panel-heading"><h2>Pemesanan baru</h2><span>{formatRupiah(entryQuote.totalCost)} · {entryQuote.durationText}</span></div>
        <div className="entry-grid">
          <label className="field"><span>Tanggal mulai *</span>
            <input type="date" required value={entryForm.date} onChange={(event) => updateEntry("date", event.target.value)} />
          </label>
          <label className="field"><span>Durasi (hari) *</span>
            <input type="number" min="1" max="30" required value={entryForm.days} onChange={(event) => updateEntry("days", event.target.value)} />
          </label>
          <label className="field entry-wide"><span>Paket ruangan *</span>
            <select required value={entryForm.packageId} onChange={(event) => updateEntry("packageId", event.target.value)}>
              {CATEGORIES.map((category) => (
                <optgroup key={category} label={category}>
                  {packages.filter((item) => item.category === category).map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="field entry-wide"><span>Nama kegiatan *</span>
            <input required maxLength={160} value={entryForm.eventName} onChange={(event) => updateEntry("eventName", event.target.value)} placeholder="Contoh: Wisuda Periode IV" />
          </label>
          <label className="field entry-wide"><span>Pemohon / instansi *</span>
            <input required maxLength={160} value={entryForm.orgName} onChange={(event) => updateEntry("orgName", event.target.value)} placeholder="Contoh: Biro Akademik USK" />
          </label>
          <label className="field"><span>Jenis pemohon *</span>
            <select value={entryForm.applicantType} onChange={(event) => updateEntry("applicantType", event.target.value)}>
              <option>Internal USK</option>
              <option>Eksternal / Umum</option>
            </select>
          </label>
          <label className="field"><span>Status *</span>
            <select value={entryForm.status} onChange={(event) => updateEntry("status", event.target.value)}>
              <option>Booked</option>
              <option>Menunggu Pembayaran</option>
              <option>Menunggu Verifikasi</option>
            </select>
          </label>
          <label className="field entry-wide"><span>Catatan internal</span>
            <input maxLength={400} value={entryForm.note} onChange={(event) => updateEntry("note", event.target.value)} placeholder="Opsional — tidak tampil di kalender publik" />
          </label>
        </div>
        <p className="entry-zones">Zona terpakai: {entryPackage ? entryPackage.zones.join(" · ") : "—"}</p>
        <button className="button button-primary" type="submit">Catat pemesanan</button>
      </form>

      <div className="admin-stats"><div><small>Total pengajuan</small><strong>{bookings.length}</strong></div><div><small>Perlu verifikasi</small><strong>{pendingCount}</strong></div><div><small>Terkonfirmasi</small><strong>{bookedCount}</strong></div><div><small>Estimasi pendapatan</small><strong>{formatRupiah(revenue)}</strong></div></div>
      <div className="admin-layout">
        <div className="panel">
          <div className="panel-heading"><h2>Pengajuan masuk</h2><span>{bookings.length} agenda</span></div>
          <div className="admin-list">
            {bookings.map((booking) => (
              <article className="admin-item" key={booking.id}>
                <div>
                  <span className="request-id">{booking.id} · {booking.applicantType}</span>
                  <h3>{booking.eventName}</h3>
                  <p>{booking.orgName} · {formatDateID(booking.date)} · {booking.packageName}</p>
                  <strong>{formatRupiah(booking.totalCost)}</strong>
                </div>
                <div className="admin-actions">
                  {booking.status === "Menunggu Verifikasi" && (
                    <>
                      <button type="button" className="small-action approve" onClick={() => changeBookingStatus(booking.id, booking.applicantType === "Internal USK" ? "Booked" : "Menunggu Pembayaran")}>Setujui</button>
                      <button type="button" className="small-action reject" onClick={() => changeBookingStatus(booking.id, "Ditolak")}>Tolak</button>
                    </>
                  )}
                  {booking.status === "Menunggu Pembayaran" && (
                    <button type="button" className="small-action approve" onClick={() => changeBookingStatus(booking.id, "Booked")}>Konfirmasi pembayaran</button>
                  )}
                  {booking.status === "Booked" && (
                    <button type="button" className="small-action neutral" onClick={() => onShowSummary(booking)}>Ringkasan</button>
                  )}
                  <button type="button" className="small-action reject" onClick={() => removeBooking(booking)}>Hapus</button>
                </div>
              </article>
            ))}
            {bookings.length === 0 && <p className="admin-empty">Belum ada pemesanan tercatat.</p>}
          </div>
        </div>

        <aside className="panel block-panel">
          <span className="eyebrow">AGENDA RUTIN UNIVERSITAS</span>
          <h2>Blokir tanggal kampus</h2>
          <p>Kunci seluruh ruangan untuk wisuda, Dies Natalis, atau pemeliharaan.</p>
          <form onSubmit={addCampusBlock}>
            <label className="field"><span>Tanggal *</span>
              <input type="date" required value={blockDate} onChange={(event) => setBlockDate(event.target.value)} />
            </label>
            <label className="field"><span>Keterangan agenda *</span>
              <input required value={blockTitle} onChange={(event) => setBlockTitle(event.target.value)} placeholder="Contoh: Wisuda USK" />
            </label>
            <button className="button button-primary" type="submit">Kunci tanggal</button>
          </form>
          <div className="blocked-list">
            <h3>Tanggal terblokir</h3>
            {blocked.length === 0 && <p className="admin-empty">Belum ada tanggal yang dikunci.</p>}
            {blocked.map((booking) => (
              <div key={booking.id}>
                <span>{formatDateID(booking.date)} · {booking.eventName}</span>
                <button type="button" aria-label={`Hapus ${booking.eventName}`} onClick={() => removeBooking(booking)}>
                  <X size={15} strokeWidth={2.4} />
                </button>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </section>
  );
}
