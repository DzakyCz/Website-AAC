"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, CalendarClock, ChevronLeft, ChevronRight, DoorOpen, Icon, ReceiptText, X } from "lucide-react";
import { ALL_ZONES, INITIAL_BOOKINGS, PRICELIST_DATA } from "./data";
import { usePageTransition, useSiteMotion } from "./motion";

const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const WEEKDAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const CATEGORIES = ["Seminar", "Resepsi", "Pameran", "Wisuda", "Komersil"];
const WHATSAPP_NUMBER = "6282183422583";
// Two bars of unequal length: no stock Lucide glyph matches, so it is drawn
// as a custom iconNode, which keeps it on the same stroke, size and colour
// system as every other icon on the page.
const MENU_BARS = [
  ["line", { key: "top", x1: "4", y1: "9", x2: "20", y2: "9" }],
  ["line", { key: "bottom", x1: "10", y1: "15", x2: "20", y2: "15" }],
];

const NAV_ITEMS = [
  ["beranda", "Beranda"],
  ["pricelist", "Daftar Tarif"],
  ["admin", "Admin Pengelola"],
];

const EMPTY_FORM = {
  applicantType: "Internal USK",
  category: "Seminar",
  packageId: "SEM-1",
  date: "",
  days: 1,
  hoursH1: 6,
  hoursH: 8,
  eventName: "",
  orgName: "",
  phone: "",
  participants: "",
};

function formatRupiah(value) {
  return `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
}

function formatDateID(value) {
  if (!value) return "-";
  const [year, month, day] = value.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

function dateToKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getBookingsOnDate(bookings, date) {
  return bookings.filter((booking) => {
    if (booking.status === "Ditolak") return false;
    const start = new Date(`${booking.date}T00:00:00`);
    const count = booking.days || 1;
    return Array.from({ length: count }, (_, index) => {
      const covered = new Date(start);
      covered.setDate(start.getDate() + index);
      return dateToKey(covered);
    }).includes(date);
  });
}

// A date is full when the university has blocked it outright, or when enough
// zones are already taken that nothing meaningful is left to book.
function isDateFull(bookings, date) {
  const events = getBookingsOnDate(bookings, date);
  const zones = new Set(events.flatMap((event) => event.zones));
  return events.some((event) => event.isCampusBlock) || zones.size >= 4;
}

// Shift a YYYY-MM-DD key by a number of days.
function addDays(dateKey, delta) {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() + delta);
  return dateToKey(date);
}

// Ids must not be derived from the list length: deleting a campus block would
// hand the next booking an id an existing one already holds.
function nextBookingId(bookings) {
  const highest = bookings.reduce((max, booking) => {
    const match = /^BK-(\d{4})-(\d+)$/.exec(booking.id || "");
    return match ? Math.max(max, Number(match[2])) : max;
  }, 0);
  return `BK-${new Date().getFullYear()}-${String(highest + 1).padStart(3, "0")}`;
}

// Every date the booking would cover, as YYYY-MM-DD keys.
function datesCovered(startDate, days) {
  return Array.from({ length: Math.max(1, days) }, (_, index) => {
    const date = new Date(`${startDate}T00:00:00`);
    date.setDate(date.getDate() + index);
    return dateToKey(date);
  });
}

function StatusDot({ tone = "mint" }) {
  return <span className={`status-dot status-dot-${tone}`} aria-hidden="true" />;
}

export default function HomePage() {
  const [activeTab, setActiveTab] = useState("beranda");
  const [viewMonth, setViewMonth] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); });
  const [calendarDirection, setCalendarDirection] = useState(0);
  const [selectedDate, setSelectedDate] = useState(() => dateToKey(new Date()));
  const [bookings, setBookings] = useState(INITIAL_BOOKINGS);
  const [form, setForm] = useState(EMPTY_FORM);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [toast, setToast] = useState(null);
  const [modalBooking, setModalBooking] = useState(null);
  const [blockDate, setBlockDate] = useState("2026-11-28");
  const [blockTitle, setBlockTitle] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const { displayedTab, mainRef } = usePageTransition(activeTab);
  const [bookingOpen, setBookingOpen] = useState(false);
  // On a phone the form is too tall for one screen, so it runs in two stages.
  const [twoStep, setTwoStep] = useState(false);
  const [formStep, setFormStep] = useState(1);
  const { headerRef, rootRef } = useSiteMotion(displayedTab);
  const todayKey = useMemo(() => dateToKey(new Date()), []);

  // The hero slides up behind the floating navbar, so the overlap has to match
  // the header exactly at every breakpoint instead of being guessed in CSS.
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return undefined;
    const sync = () => {
      document.documentElement.style.setProperty("--header-overlay", `${Math.round(header.offsetHeight)}px`);
    };
    sync();
    if (!("ResizeObserver" in window)) {
      window.addEventListener("resize", sync);
      return () => window.removeEventListener("resize", sync);
    }
    const observer = new ResizeObserver(sync);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 860px)");
    const sync = (event) => setTwoStep(event.matches);
    sync(narrow);
    narrow.addEventListener("change", sync);
    return () => narrow.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!bookingOpen) return undefined;
    const onKey = (event) => { if (event.key === "Escape") setBookingOpen(false); };
    document.addEventListener("keydown", onKey);
    // Hold the page still behind the dialog, and give the dialog the focus so
    // the keyboard lands inside it rather than on the page underneath.
    const scrollbarGap = window.innerWidth - document.documentElement.clientWidth;
    const previousOverflow = document.body.style.overflow;
    const previousPadding = document.body.style.paddingRight;
    document.body.style.overflow = "hidden";
    if (scrollbarGap > 0) document.body.style.paddingRight = scrollbarGap + "px";
    const dialog = document.querySelector(".booking-modal");
    dialog?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPadding;
    };
  }, [bookingOpen]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (event) => { if (event.key === "Escape") setMenuOpen(false); };
    const wide = window.matchMedia("(min-width: 1021px)");
    const onWide = (event) => { if (event.matches) setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const currentPackage = PRICELIST_DATA.find((item) => item.id === form.packageId) || PRICELIST_DATA[0];
  const isConcert = currentPackage.isConcert;
  const prepHours = isConcert ? Math.max(0, Number(form.hoursH1) || 0) : 0;
  const needsPrepDay = prepHours > 0;
  const durationDays = isConcert ? (needsPrepDay ? 2 : 1) : Math.max(1, Number(form.days) || 1);
  // With an H-1 set-up, the reservation actually begins the day before the show.
  const reservedFrom = needsPrepDay && form.date ? addDays(form.date, -1) : form.date;
  const bookingTotal = isConcert
    ? Math.max(0, Number(form.hoursH1) || 0) * currentPackage.priceH1 + Math.max(1, Number(form.hoursH) || 1) * currentPackage.priceDay
    : currentPackage.price * durationDays;

  const conflicts = useMemo(() => {
    if (!form.date || !currentPackage) return [];
    return Array.from({ length: durationDays }, (_, index) => {
      const date = new Date(`${reservedFrom}T00:00:00`);
      date.setDate(date.getDate() + index);
      const dateString = dateToKey(date);
      return getBookingsOnDate(bookings, dateString)
        .map((booking) => ({
          booking,
          date: dateString,
          zones: booking.zones.filter((zone) => currentPackage.zones.includes(zone)),
        }))
        .filter((entry) => entry.zones.length > 0);
    }).flat();
  }, [bookings, currentPackage, durationDays, reservedFrom]);

  // A past start, or any covered date that is already full, rules the booking
  // out before zone-by-zone conflicts are even considered.
  const dateIssue = useMemo(() => {
    if (!form.date) return null;
    const covered = datesCovered(reservedFrom, durationDays);
    if (covered[0] < todayKey) return "Tanggal acara sudah lewat. Pilih tanggal hari ini atau sesudahnya.";
    const full = covered.find((date) => isDateFull(bookings, date));
    if (full) return `${formatDateID(full)} sudah penuh atau dipakai agenda USK. Pilih tanggal lain.`;
    return null;
  }, [bookings, durationDays, form.date, reservedFrom, todayKey]);

  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const offset = new Date(year, month, 1).getDay();
    const total = new Date(year, month + 1, 0).getDate();
    const weekCount = Math.ceil((offset + total) / 7);
    return Array.from({ length: weekCount * 7 }, (_, index) => {
      const dateValue = new Date(year, month, 1 - offset + index);
      const date = dateToKey(dateValue);
      const events = getBookingsOnDate(bookings, date);
      const full = isDateFull(bookings, date);
      const status = events.length === 0 ? "available" : full ? "full" : events.some((event) => event.status === "Booked") ? "booked" : "pending";
      const isPast = date < todayKey;
      // A past date, or one with nothing left to book, cannot be chosen.
      const isBlocked = isPast || full;
      const label = isPast
        ? "Sudah lewat"
        : status === "available" ? "Tersedia" : full ? "Penuh atau agenda USK" : status === "booked" ? "Ada acara terkonfirmasi" : "Menunggu verifikasi";
      return {
        key: date,
        date,
        day: dateValue.getDate(),
        events,
        status,
        label,
        isPast,
        isBlocked,
        inCurrentMonth: dateValue.getMonth() === month,
      };
    });
  }, [bookings, viewMonth, todayKey]);

  const selectedEvents = getBookingsOnDate(bookings, selectedDate);
  const selectedZones = new Set(selectedEvents.flatMap((event) => event.zones));
  const selectedIsFull = selectedEvents.some((event) => event.isCampusBlock) || selectedZones.size >= 4;
  const selectedIsPast = selectedDate < todayKey;
  const monthEvents = calendarDays.filter((day) => day.inCurrentMonth && day.events.length > 0).length;
  const monthAvailable = calendarDays.filter((day) => day.inCurrentMonth && day.status === "available").length;
  const filteredPrices = categoryFilter === "ALL"
    ? PRICELIST_DATA
    : PRICELIST_DATA.filter((item) => item.category === categoryFilter);

  function showMessage(message, type = "info") {
    setToast({ message, type });
  }

  // Smooth scrolling lives here rather than in CSS: a global
  // scroll-behavior: smooth interferes with ScrollTrigger’s measurements.
  function scrollToCalendar(event) {
    const target = document.getElementById("availability-calendar");
    if (!target) return;
    event.preventDefault();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  // The form is a dialog now, so it opens over whatever page you are on.
  function openBookingForm() {
    setMenuOpen(false);
    setFormStep(1);
    setBookingOpen(true);
  }

  // The hero, the step card and the footer start the funnel rather than
  // skipping to its end: pick a room first, then the form opens with it.
  function startBookingFlow() {
    navigate("pricelist");
  }

  // Stage one has to be sound before stage two is worth filling in: the date
  // decides both the clash check and the estimate.
  function goToSecondStep() {
    if (!form.date) {
      showMessage("Pilih tanggal acara lebih dulu.", "error");
      return;
    }
    if (dateIssue) {
      showMessage(dateIssue, "error");
      return;
    }
    if (conflicts.length) {
      showMessage("Pilih tanggal atau zona lain karena jadwal bertabrakan.", "error");
      return;
    }
    setFormStep(2);
  }

  function closeBookingForm() {
    setBookingOpen(false);
  }

  function navigate(tab) {
    setMenuOpen(false);
    setBookingOpen(false);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function changeMonth(amount) {
    setCalendarDirection(Math.sign(amount));
    setViewMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1));
  }

  function goToToday() {
    const today = new Date();
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const monthDifference = (today.getFullYear() - viewMonth.getFullYear()) * 12 + today.getMonth() - viewMonth.getMonth();
    setCalendarDirection(Math.sign(monthDifference));
    setViewMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDate(date);
  }

  function selectCalendarDate(item) {
    if (item.isBlocked) return;
    if (!item.inCurrentMonth) {
      const year = Number(item.date.slice(0, 4));
      const month = Number(item.date.slice(5, 7)) - 1;
      const monthDifference = (year - viewMonth.getFullYear()) * 12 + month - viewMonth.getMonth();
      setCalendarDirection(Math.sign(monthDifference));
      setViewMonth(new Date(year, month, 1));
    }
    setSelectedDate(item.date);
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function choosePackage(item) {
    setForm((current) => ({ ...current, category: item.category, packageId: item.id }));
    openBookingForm();
    showMessage("Paket berhasil dipilih ke formulir pemesanan.", "success");
  }

  function applyCalendarDate() {
    if (selectedIsPast) {
      showMessage("Tanggal itu sudah lewat. Pilih tanggal hari ini atau sesudahnya.", "error");
      return;
    }
    if (selectedIsFull) {
      showMessage("Tanggal itu sudah penuh. Pilih tanggal lain.", "error");
      return;
    }
    updateForm("date", selectedDate);
    navigate("pricelist");
    showMessage(`Tanggal ${formatDateID(selectedDate)} disimpan. Pilih paket ruangan untuk melanjutkan.`, "success");
  }

  function submitBooking(event) {
    event.preventDefault();
    if (dateIssue) {
      showMessage(dateIssue, "error");
      return;
    }

    if (conflicts.length) {
      showMessage("Pilih tanggal atau zona lain karena jadwal bertabrakan.", "error");
      return;
    }

    const durationText = isConcert
      ? `H-1 (${form.hoursH1} Jam) & Hari-H (${form.hoursH} Jam)`
      : `${durationDays} Hari`;
    const whatsappMessage = [
      "Halo Admin AAC Dayan Dawood, saya ingin mengajukan pemesanan gedung.",
      "",
      `Nama kegiatan: ${form.eventName.trim()}`,
      `Nama pemohon/instansi: ${form.orgName.trim()}`,
      `Jenis pemohon: ${form.applicantType}`,
      `Kategori: ${currentPackage.categoryLabel}`,
      `Paket/ruangan: ${currentPackage.name}`,
      `Zona: ${currentPackage.zones.join(", ")}`,
      `Tanggal: ${formatDateID(form.date)}`,
      `Durasi: ${durationText}`,
      `Estimasi peserta: ${form.participants || "Belum diisi"}`,
      `WhatsApp penanggung jawab: ${form.phone.trim()}`,
      `Estimasi biaya: ${formatRupiah(bookingTotal)}`,
      "",
      "Mohon konfirmasi ketersediaan dan prosedur pembayaran. Saya akan melanjutkan pembayaran melalui WhatsApp setelah mendapat instruksi dari admin.",
      "Terima kasih.",
    ].join("\n");
    const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappMessage)}`;
    const whatsappWindow = window.open(whatsappUrl, "_blank");
    if (whatsappWindow) {
      whatsappWindow.opener = null;
      whatsappWindow.focus();
    } else {
      window.location.assign(whatsappUrl);
    }

    const newBooking = {
      id: nextBookingId(bookings),
      eventName: form.eventName.trim(),
      orgName: form.orgName.trim(),
      applicantType: form.applicantType,
      category: currentPackage.category,
      packageName: currentPackage.name,
      zones: [...currentPackage.zones],
      date: reservedFrom,
      days: durationDays,
      durationText,
      totalCost: bookingTotal,
      status: "Menunggu Verifikasi",
      paymentProof: null,
      isCampusBlock: false,
    };
    setBookings((current) => [newBooking, ...current]);
    setForm((current) => ({ ...current, eventName: "", orgName: "", phone: "", participants: "" }));
    setBookingOpen(false);
    if (whatsappWindow) {
      showMessage("Pesan WhatsApp sudah disiapkan. Tekan Kirim di WhatsApp; konfirmasi dan pembayaran dilanjutkan lewat chat.", "success");
    }
  }

  function changeBookingStatus(id, status) {
    setBookings((current) => current.map((booking) => booking.id !== id ? booking : {
      ...booking,
      status,
      paymentProof: status === "Booked" && !booking.paymentProof
        ? booking.applicantType === "Internal USK" ? "Disetujui Admin BUK" : "Tervalidasi Manual Admin"
        : booking.paymentProof,
    }));
    showMessage(`Status pengajuan diperbarui menjadi ${status}.`);
  }

  function addCampusBlock(event) {
    event.preventDefault();
    const entry = {
      id: `USK-${Date.now().toString().slice(-4)}`,
      eventName: blockTitle.trim(),
      orgName: "Universitas Syiah Kuala (Agenda Resmi)",
      applicantType: "Internal USK",
      category: "Wisuda",
      packageName: "Seluruh Zona Gedung AAC Dayan Dawood",
      zones: [...ALL_ZONES],
      date: blockDate,
      days: 1,
      durationText: "1 Hari",
      totalCost: 0,
      status: "Booked",
      paymentProof: "Agenda Resmi Universitas",
      isCampusBlock: true,
    };
    setBookings((current) => [entry, ...current]);
    setSelectedDate(blockDate);
    setBlockTitle("");
    showMessage(`Tanggal ${formatDateID(blockDate)} berhasil dikunci di kalender publik.`, "warning");
  }

  const pendingCount = bookings.filter((booking) => ["Menunggu Verifikasi", "Menunggu Pembayaran"].includes(booking.status)).length;
  const bookedCount = bookings.filter((booking) => booking.status === "Booked").length;
  const revenue = bookings
    .filter((booking) => booking.status === "Booked" && booking.applicantType === "Eksternal / Umum")
    .reduce((sum, booking) => sum + booking.totalCost, 0);

  return (
    <div ref={rootRef} className="site-root">
      {toast && <div className={`toast toast-${toast.type}`} role="status">{toast.message}</div>}

      <header ref={headerRef} className="site-header">
        <div className={menuOpen ? "header-shell is-menu-open" : "header-shell"}>
          <div className="header-inner">
            <button className="brand" type="button" onClick={() => navigate("beranda")} aria-label="Kembali ke beranda">
              <span className="brand-emblem"><img src="/usk-icon.png" alt="" /></span>
              <span><strong>SIP-AAC Dayan Dawood</strong><small>Sistem Informasi Pemesanan Gedung USK</small></span>
            </button>
            <nav id="main-nav" className="main-nav" aria-label="Navigasi utama">
              {NAV_ITEMS.map(([id, label]) => (
                <button key={id} type="button" className={activeTab === id ? "nav-link active" : "nav-link"} onClick={() => navigate(id)}>
                  {label}
                </button>
              ))}
            </nav>
            <button
              type="button"
              className="nav-toggle"
              aria-controls="main-nav"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X size={26} strokeWidth={2.2} /> : <Icon iconNode={MENU_BARS} size={26} strokeWidth={2.2} />}
            </button>
          </div>
        </div>
      </header>

      <main ref={mainRef}>
        {displayedTab === "beranda" && (
          <>
            <section className="hero">
              <img className="hero-image" src="/assets/aac-building.jpg" alt="" />
              <div className="hero-shade" />
              <div className="site-width hero-content">
                <div className="hero-copy">
                  <span className="eyebrow hero-eyebrow">DARUSSALAM · BANDA ACEH</span>
                  <p className="hero-overline">UNIVERSITAS SYIAH KUALA</p>
                  <h1>
                    <span className="hero-line"><span>Pemesanan</span></span>
                    <span className="hero-line"><em>Gedung AAC</em></span>
                  </h1>
                  <p className="hero-description">Ruang untuk kegiatan akademik, pertemuan, dan perayaan. Periksa jadwal, pilih paket, lalu lanjutkan pengajuan bersama pengelola.</p>
                  <div className="hero-actions">
                    <button type="button" className="button button-primary" onClick={startBookingFlow}>Pemesanan Gedung <ArrowUpRight size={15} strokeWidth={2.4} /></button>
                    <button type="button" className="button button-secondary" onClick={() => navigate("pricelist")}>Lihat tarif resmi</button>
                  </div>
                  <div className="hero-footnote">Event Hall ± 2.500 kursi · {ALL_ZONES.length} zona · Darussalam, Banda Aceh</div>
                </div>
              </div>
            </section>

            <section className="site-width intro-strip scroll-reveal" data-reveal>
              <div className="intro-copy">
                <span className="eyebrow">ACADEMIC ACTIVITY CENTER</span>
                <h2>Fasilitas dan layanan gedung.</h2>
                <p>AAC Dayan Dawood menyediakan beberapa zona untuk kegiatan akademik, kemahasiswaan, pemerintahan, dan masyarakat.</p>
                <button className="text-link" type="button" onClick={() => navigate("pricelist")}>Lihat pilihan ruang dan tarif <ArrowRight size={15} strokeWidth={2.4} /></button>
              </div>
              <div className="intro-stats">
                <div><strong>± 2.500</strong><span>kapasitas Event Hall</span></div>
                <div><strong>{ALL_ZONES.length} zona</strong><span>pilihan ruang dan area</span></div>
                <div><strong>USK</strong><span>di jantung kampus Darussalam</span></div>
              </div>
            </section>

            <section className="site-width booking-steps scroll-reveal" data-reveal aria-labelledby="booking-steps-title">
              <div className="steps-heading">
                <div><span className="eyebrow">ALUR PEMESANAN</span><h2 id="booking-steps-title">Alur pemesanan Gedung AAC.</h2></div>
                <p>Semua pilihan ruang dan detail kegiatan disiapkan lebih dulu. Konfirmasi jadwal dan pembayaran dilanjutkan langsung melalui WhatsApp.</p>
              </div>
              <div className="steps-grid">
                <article className="step-card">
                  <div className="step-card-top"><span>01</span><span className="step-mark step-mark-calendar"><CalendarClock size={19} strokeWidth={2} /></span></div>
                  <h3>Pilih Waktu &amp; Tanggal</h3>
                  <p>Lihat agenda kampus di kalender AAC, lalu tentukan tanggal dan durasi yang masih tersedia.</p>
                  <a href="#availability-calendar" onClick={scrollToCalendar}>Lihat kalender <ArrowUpRight size={15} strokeWidth={2.4} /></a>
                </article>
                <article className="step-card">
                  <div className="step-card-top"><span>02</span><span className="step-mark step-mark-package"><DoorOpen size={19} strokeWidth={2} /></span></div>
                  <h3>Pilih Paket Ruangan</h3>
                  <p>Sesuaikan kategori kegiatan dengan paket ruang dan zona, lengkap dengan tarif dasarnya.</p>
                  <button type="button" onClick={() => navigate("pricelist")}>Daftar tarif <ArrowUpRight size={15} strokeWidth={2.4} /></button>
                </article>
                <article className="step-card step-card-final">
                  <div className="step-card-top"><span>03</span><span className="step-mark step-mark-final"><ReceiptText size={19} strokeWidth={2} /></span></div>
                  <h3>Isi Data Pemesan &amp; Pembayaran</h3>
                  <p>Lengkapi data pemohon dan kirim pengajuan. Admin mengonfirmasi jadwal lalu memberi arahan pembayaran.</p>
                  <button type="button" onClick={startBookingFlow}>Mulai pemesanan <ArrowUpRight size={15} strokeWidth={2.4} /></button>
                </article>
              </div>
            </section>

            <section id="availability-calendar" className="site-width availability-section scroll-reveal" data-reveal aria-labelledby="calendar-title">
              <div className="section-heading">
                <div><span className="eyebrow">KALENDER GEDUNG AAC</span><h2 id="calendar-title">Kalender ketersediaan gedung.</h2></div>
                <p>Pilih tanggal untuk melihat agenda dan status ketersediaan setiap zona.</p>
              </div>
              <div className="calendar-layout">
                <div className="calendar-card">
                  <div className="calendar-top">
                    <div className="calendar-month-copy">
                      <span className="eyebrow">KALENDER KETERSEDIAAN</span>
                      <h3 key={`${viewMonth.getFullYear()}-${viewMonth.getMonth()}`} aria-live="polite">{MONTHS[viewMonth.getMonth()]} <span>{viewMonth.getFullYear()}</span></h3>
                    </div>
                    <div className="calendar-actions">
                      <button type="button" className="today-button" onClick={goToToday}>Hari ini</button>
                      <button type="button" className="month-arrow" aria-label="Bulan sebelumnya" onClick={() => changeMonth(-1)}><ChevronLeft size={18} strokeWidth={2.4} /></button>
                      <button type="button" className="month-arrow" aria-label="Bulan berikutnya" onClick={() => changeMonth(1)}><ChevronRight size={18} strokeWidth={2.4} /></button>
                    </div>
                  </div>
                  <div className="calendar-summary" aria-label="Ringkasan ketersediaan bulan ini">
                    <div><span><strong>{monthAvailable}</strong><small>hari tersedia</small></span></div>
                    <div><span><strong>{monthEvents}</strong><small>hari dengan agenda</small></span></div>
                  </div>
                  <div className="round-calendar">
                    <div className="weekday-row">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
                    <div
                      key={`${viewMonth.getFullYear()}-${viewMonth.getMonth()}`}
                      className={`calendar-days${calendarDirection > 0 ? " month-forward" : calendarDirection < 0 ? " month-backward" : ""}`}
                    >
                      {calendarDays.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          className={`date-cell date-${item.status}${item.date === selectedDate ? " date-selected" : ""}${item.date === todayKey ? " date-today" : ""}${item.inCurrentMonth ? "" : " date-outside"}${item.isBlocked ? " date-blocked" : ""}`}
                          aria-label={`${item.day} ${MONTHS[Number(item.date.slice(5, 7)) - 1]} ${item.date.slice(0, 4)}, ${item.label}`}
                          aria-pressed={item.date === selectedDate}
                          disabled={item.isBlocked}
                          onClick={() => selectCalendarDate(item)}
                        >
                          <span className="date-cell-head">
                            <span className="date-number">{item.day}</span>
                          </span>
                          <span className="calendar-markers" aria-hidden="true">
                            {item.events.length > 0
                              ? item.events.slice(0, 3).map((event) => (
                                <i
                                  key={`${item.key}-${event.id}`}
                                  className={event.isCampusBlock ? "marker-full" : event.status === "Booked" ? "marker-booked" : "marker-pending"}
                                />
                              ))
                              : <i className="marker-available" />}
                            {item.events.length > 3 && <b>+{item.events.length - 3}</b>}
                          </span>
                          <span className="calendar-status-label" aria-hidden="true">
                            {item.isPast ? "Lewat" : item.status === "available" ? "Tersedia" : item.status === "full" ? "Penuh" : "Agenda"}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="calendar-legend">
                    <span><StatusDot tone="mint" /> Tersedia</span>
                    <span><StatusDot tone="gold" /> Ada agenda</span>
                    <span><StatusDot tone="coral" /> Penuh / agenda USK</span>
                  </div>
                </div>

                <aside key={selectedDate} className="date-detail">
                  <div className="detail-topline"><span className="detail-icon"><CalendarClock size={18} strokeWidth={2.2} /></span><span className={`availability-pill ${selectedIsFull ? "pill-full" : selectedEvents.length ? "pill-partial" : "pill-open"}`}>{selectedIsFull ? "Penuh" : selectedEvents.length ? "Sebagian tersedia" : "Tersedia"}</span></div>
                  <span className="eyebrow">RINGKASAN TANGGAL</span>
                  <h3>{formatDateID(selectedDate)}</h3>
                  <p className="detail-subtitle">{selectedEvents.length ? "Agenda yang menggunakan zona pada tanggal ini." : "Belum ada agenda terdaftar. Seluruh zona siap dipertimbangkan."}</p>
                  {selectedEvents.length > 0 && (
                    <div className="event-list">
                      {selectedEvents.map((event) => (
                        <article key={event.id} className="event-item">
                          <StatusDot tone={event.status === "Booked" ? "coral" : "gold"} />
                          <div><strong>{event.eventName}</strong><small>{event.zones.join(" · ")}</small></div>
                        </article>
                      ))}
                    </div>
                  )}
                  <div className="zone-list">
                    {ALL_ZONES.map((zone) => (
                      <div key={zone} className={selectedZones.has(zone) ? "zone-row zone-locked" : "zone-row"}>
                        <span>{zone}</span><b>{selectedZones.has(zone) ? "Terpakai" : "Tersedia"}</b>
                      </div>
                    ))}
                  </div>
                  {(selectedIsPast || selectedIsFull) && (
                    <p className="detail-blocked">{selectedIsPast ? "Tanggal ini sudah lewat, jadi tidak bisa dipesan." : "Seluruh zona pada tanggal ini sudah terpakai."}</p>
                  )}
                  <button type="button" className="button button-primary detail-book" disabled={selectedIsPast || selectedIsFull} onClick={applyCalendarDate}>Pilih tanggal &amp; lihat tarif <ArrowRight size={15} strokeWidth={2.4} /></button>
                </aside>
              </div>
            </section>
          </>
        )}

        {displayedTab === "pricelist" && (
          <section className="site-width page-section">
            <div className="page-title"><span className="eyebrow">TARIF RESMI PENGELOLAAN GEDUNG AAC</span><h1>Daftar paket & tarif.</h1><p>Pilih kategori untuk melihat pilihan ruang, cakupan zona, dan tarif dasar.</p></div>
            <div className="filter-row">
              {["ALL", ...CATEGORIES].map((category) => <button key={category} type="button" className={categoryFilter === category ? "filter-chip selected" : "filter-chip"} onClick={() => setCategoryFilter(category)}>{category === "ALL" ? "Semua kategori" : category}</button>)}
            </div>
            <div className="price-grid">
              {filteredPrices.map((item) => (
                <article className="price-card" key={item.id}>
                  <div className="price-card-top"><span className="price-category">{item.categoryLabel}</span><span className="price-unit">{item.unit}</span></div>
                  <h2>{item.name}</h2>
                  <p className="price-zones">{item.zones.join(" · ")}</p>
                  <div className="price-amount">
                    {item.isConcert ? <><strong>{formatRupiah(item.priceH1)} <small>/ jam H-1</small></strong><strong>{formatRupiah(item.priceDay)} <small>/ jam Hari-H</small></strong></> : <strong>{formatRupiah(item.price)} <small>/ {item.unit.toLowerCase()}</small></strong>}
                  </div>
                  <button type="button" className="button button-primary" onClick={() => choosePackage(item)}>Pilih paket <ArrowRight size={15} strokeWidth={2.4} /></button>
                </article>
              ))}
            </div>
            <div className="internal-note"><strong>Catatan Internal USK</strong><p>Kegiatan kemahasiswaan dan unit kerja USK tetap memilih paket sesuai untuk penguncian jadwal; penyesuaian tarif mengikuti disposisi Rektorat/BUK.</p></div>
          </section>
        )}


        {displayedTab === "admin" && (
          <section className="site-width page-section">
            <div className="page-title"><span className="eyebrow">PANEL PENGELOLA</span><h1>Kelola pengajuan.</h1><p>Ringkasan jadwal, verifikasi pemesanan, dan agenda kampus.</p></div>
            <div className="admin-stats"><div><small>Total pengajuan</small><strong>{bookings.length}</strong></div><div><small>Perlu verifikasi</small><strong>{pendingCount}</strong></div><div><small>Terkonfirmasi</small><strong>{bookedCount}</strong></div><div><small>Estimasi pendapatan</small><strong>{formatRupiah(revenue)}</strong></div></div>
            <div className="admin-layout"><div className="panel"><div className="panel-heading"><h2>Pengajuan masuk</h2><span>{bookings.length} agenda</span></div><div className="admin-list">{bookings.map((booking) => <article className="admin-item" key={booking.id}><div><span className="request-id">{booking.id} · {booking.applicantType}</span><h3>{booking.eventName}</h3><p>{booking.orgName} · {formatDateID(booking.date)} · {booking.packageName}</p><strong>{formatRupiah(booking.totalCost)}</strong></div><div className="admin-actions">{booking.status === "Menunggu Verifikasi" && <><button type="button" className="small-action approve" onClick={() => changeBookingStatus(booking.id, booking.applicantType === "Internal USK" ? "Booked" : "Menunggu Pembayaran")}>Setujui</button><button type="button" className="small-action reject" onClick={() => changeBookingStatus(booking.id, "Ditolak")}>Tolak</button></>}{booking.status === "Menunggu Pembayaran" && <button type="button" className="small-action approve" onClick={() => changeBookingStatus(booking.id, "Booked")}>Konfirmasi pembayaran</button>}{booking.status === "Booked" && <button type="button" className="small-action neutral" onClick={() => setModalBooking(booking)}>Ringkasan</button>}</div></article>)}</div></div>
              <aside className="panel block-panel"><span className="eyebrow">AGENDA RUTIN UNIVERSITAS</span><h2>Blokir tanggal kampus</h2><p>Kunci seluruh ruangan untuk wisuda, Dies Natalis, atau pemeliharaan.</p><form onSubmit={addCampusBlock}><label className="field"><span>Tanggal *</span><input type="date" required value={blockDate} onChange={(event) => setBlockDate(event.target.value)} /></label><label className="field"><span>Keterangan agenda *</span><input required value={blockTitle} onChange={(event) => setBlockTitle(event.target.value)} placeholder="Contoh: Wisuda USK" /></label><button className="button button-primary" type="submit">Kunci tanggal</button></form><div className="blocked-list"><h3>Tanggal terblokir</h3>{bookings.filter((booking) => booking.isCampusBlock).map((booking) => <div key={booking.id}><span>{formatDateID(booking.date)} · {booking.eventName}</span><button type="button" aria-label={`Hapus ${booking.eventName}`} onClick={() => setBookings((current) => current.filter((entry) => entry.id !== booking.id))}><X size={15} strokeWidth={2.4} /></button></div>)}</div></aside>
            </div>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <div className="site-width footer-main">
          <div className="footer-identity">
            <img src="/usk-icon.png" alt="Lambang Universitas Syiah Kuala" />
            <div><span className="eyebrow">UNIVERSITAS SYIAH KUALA</span><h2>Academic Activity Center<br />Dayan Dawood</h2><p>Jl. Teuku Nyak Arief, Darussalam, Banda Aceh</p></div>
          </div>
          <div className="footer-links"><span className="footer-label">JELAJAHI</span><button type="button" onClick={() => navigate("beranda")}>Beranda</button><button type="button" onClick={() => navigate("pricelist")}>Daftar tarif</button><button type="button" onClick={startBookingFlow}>Pemesanan Gedung</button></div>
          <div className="footer-contact"><span className="footer-label">KONFIRMASI & PEMBAYARAN</span><p>Hubungi pengelola untuk konfirmasi jadwal dan arahan pembayaran.</p><a href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noreferrer">Chat WhatsApp <ArrowUpRight size={15} strokeWidth={2.4} /></a></div>
        </div>
        <div className="site-width footer-bottom"><span>© Universitas Syiah Kuala · Layanan Pemesanan Gedung AAC</span><span>Darussalam, Banda Aceh</span></div>
      </footer>

      {bookingOpen && (
        <div className="modal-backdrop" role="presentation" onClick={closeBookingForm}>
          <section
            className="booking-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-modal-title"
            tabIndex={-1}
            onClick={(event) => event.stopPropagation()}
          >
            <button className="modal-close" type="button" aria-label="Tutup formulir pemesanan" onClick={closeBookingForm}><X size={18} strokeWidth={2.4} /></button>
            <div className="booking-heading"><div><span className="eyebrow">FORMULIR RESERVASI</span><h2 id="booking-modal-title">Ajukan pemesanan.</h2></div><p>Lengkapi detail acara dan pemohon. Rincian akan disiapkan sebagai pesan WhatsApp untuk admin AAC.</p></div>
            <div className={twoStep ? `booking-layout booking-layout-steps step-${formStep}` : "booking-layout"}>
              <form className="booking-form panel" onSubmit={submitBooking}>
                {twoStep && (
                  <ol className="form-steps" aria-label="Tahapan pengisian">
                    <li aria-current={formStep === 1 ? "step" : undefined}><span>1</span> Jadwal &amp; ruang</li>
                    <li aria-current={formStep === 2 ? "step" : undefined}><span>2</span> Data pemohon</li>
                  </ol>
                )}
                <div className="form-stage" hidden={twoStep && formStep !== 1}>
                  <label className="field-label">Kategori pemohon *</label>
                  <div className="applicant-options">
                  {["Internal USK", "Eksternal / Umum"].map((type) => <label key={type} className={form.applicantType === type ? "choice-card checked" : "choice-card"}><input type="radio" name="applicantType" value={type} checked={form.applicantType === type} onChange={(event) => updateForm("applicantType", event.target.value)} /><span><strong>{type}</strong><small>{type === "Internal USK" ? "Ormawa, fakultas, dan unit kerja" : "Alumni, instansi, EO, dan masyarakat"}</small></span></label>)}
                </div>
                {/* Chosen before the dialog opened, so they are shown rather than
                    asked again. The value still travels with the form. */}
                <dl className="chosen-summary">
                  <div><dt>Paket / ruangan</dt><dd>{currentPackage.name}</dd></div>
                  <div><dt>Kategori acara</dt><dd>{currentPackage.categoryLabel}</dd></div>
                </dl>
                <p className="chosen-hint">Ingin paket lain? Tutup formulir ini, lalu pilih dari daftar tarif.</p>
                <div className="form-grid">
                  <label className="field"><span>Tanggal acara *</span><input type="date" required min={todayKey} value={form.date} onChange={(event) => updateForm("date", event.target.value)} /></label>
                  {isConcert ? <><label className="field"><span>Persiapan H-1 (jam)</span><input type="number" min="0" max="24" value={form.hoursH1} onChange={(event) => updateForm("hoursH1", event.target.value)} /></label><label className="field"><span>Pelaksanaan Hari-H (jam) *</span><input type="number" min="1" max="24" value={form.hoursH} onChange={(event) => updateForm("hoursH", event.target.value)} /></label></> : <label className="field"><span>Durasi (hari) *</span><input type="number" min="1" max="14" value={form.days} onChange={(event) => updateForm("days", event.target.value)} /></label>}
                </div>
                </div>
                <div className="form-stage" hidden={twoStep && formStep !== 2}>
                  <div className="form-grid">
                  <label className="field"><span>Nama kegiatan *</span><input required value={form.eventName} onChange={(event) => updateForm("eventName", event.target.value)} placeholder="Contoh: Seminar Nasional USK" /></label>
                  <label className="field"><span>Nama pemohon / instansi *</span><input required value={form.orgName} onChange={(event) => updateForm("orgName", event.target.value)} placeholder="Nama organisasi atau instansi" /></label>
                  <label className="field"><span>WhatsApp penanggung jawab *</span><input required type="tel" value={form.phone} onChange={(event) => updateForm("phone", event.target.value)} placeholder="08xx-xxxx-xxxx" /></label>
                  <label className="field"><span>Estimasi peserta</span><input type="number" min="1" value={form.participants} onChange={(event) => updateForm("participants", event.target.value)} placeholder="Jumlah peserta" /></label>
                  </div>
                </div>
                {form.date && (!twoStep || formStep === 1 || dateIssue || conflicts.length > 0) && <div className={dateIssue || conflicts.length ? "conflict-message conflict" : "conflict-message clear"}>{dateIssue ? <><strong>Tanggal tidak tersedia</strong><span>{dateIssue}</span></> : conflicts.length ? <><strong>Jadwal berbenturan</strong><span>{formatDateID(conflicts[0].date)} · {conflicts[0].zones.join(", ")} sudah digunakan oleh {conflicts[0].booking.eventName}.</span></> : <><strong>Tanggal dan zona tersedia</strong><span>Pengelola akan meninjau pengajuan sebelum mengunci jadwal.</span></>}</div>}
                <p className="whatsapp-notice"><span>WA</span> WhatsApp akan terbuka dengan pesan terisi. Periksa kembali lalu tekan Kirim di WhatsApp.</p>
                {twoStep && formStep === 1 ? (
                  <button className="button button-primary submit-button" type="button" onClick={goToSecondStep}>Lanjutkan <ArrowRight size={15} strokeWidth={2.4} /></button>
                ) : (
                  <div className="form-actions">
                    {twoStep && <button className="button button-secondary" type="button" onClick={() => setFormStep(1)}>Kembali</button>}
                    <button className="button button-primary submit-button" type="submit" disabled={conflicts.length > 0 || Boolean(dateIssue)}>Ajukan Pemesanan</button>
                  </div>
                )}
              </form>

              <aside className="cost-card">
                <span className="eyebrow">ESTIMASI BIAYA</span><h2>Ringkasan tarif</h2>
                <div className="cost-line"><span>Kategori acara</span><strong>{currentPackage.categoryLabel}</strong></div>
                <div className="cost-line"><span>Paket / ruangan</span><strong>{currentPackage.name}</strong></div>
                <div className="cost-line"><span>Tanggal</span><strong>{formatDateID(form.date)}</strong></div>
                <div className="cost-line"><span>Durasi</span><strong>{isConcert ? `${form.hoursH1} jam H-1 + ${form.hoursH} jam Hari-H` : `${durationDays} hari`}</strong></div>
                <div className="cost-zones"><span>Zona terpilih</span><div>{currentPackage.zones.map((zone) => <i key={zone}>{zone}</i>)}</div></div>
                <div className="cost-total"><span>Estimasi total</span><strong>{formatRupiah(bookingTotal)}</strong></div>
                <div className="payment-note"><strong>Konfirmasi & pembayaran</strong><span>Admin akan mengonfirmasi jadwal dan memberi arahan pembayaran melalui percakapan WhatsApp.</span></div>
                {form.applicantType === "Internal USK" && <p className="cost-note">Untuk kegiatan resmi Internal USK, penyesuaian tarif dapat mengikuti disposisi Rektorat/BUK.</p>}
              </aside>
            </div>
          </section>
        </div>
      )}

      {modalBooking && <div className="modal-backdrop" role="presentation" onClick={() => setModalBooking(null)}><section className="reservation-modal" role="dialog" aria-modal="true" aria-labelledby="reservation-title" onClick={(event) => event.stopPropagation()}><button className="modal-close" type="button" aria-label="Tutup" onClick={() => setModalBooking(null)}><X size={18} strokeWidth={2.4} /></button><span className="eyebrow">TERKONFIRMASI · {modalBooking.id}</span><h2 id="reservation-title">Ringkasan reservasi</h2><dl><div><dt>Kegiatan</dt><dd>{modalBooking.eventName}</dd></div><div><dt>Penyelenggara</dt><dd>{modalBooking.orgName}</dd></div><div><dt>Paket</dt><dd>{modalBooking.packageName}</dd></div><div><dt>Tanggal</dt><dd>{formatDateID(modalBooking.date)} · {modalBooking.durationText}</dd></div><div><dt>Estimasi tarif</dt><dd>{formatRupiah(modalBooking.totalCost)}</dd></div></dl><button type="button" className="button button-secondary" onClick={() => window.print()}>Cetak / Simpan PDF</button></section></div>}
    </div>
  );
}
