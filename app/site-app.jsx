"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, ChevronLeft, ChevronRight, DoorOpen, Icon, ReceiptText, X } from "lucide-react";
import { ALL_ZONES, CATEGORIES, INITIAL_BOOKINGS, PRICELIST_DATA } from "./data";
import { formatDateID, formatRupiah, MONTHS } from "./format";
import {
  addDays,
  bookingsOnDate as getBookingsOnDate,
  dateToKey,
  datesCovered,
  findConflicts,
  isDateFull,
} from "./lib/rules";
import { useDialogBounce, useGridStagger, usePageTransition, useSiteMotion } from "./motion";
import { availableTabs, DEFAULT_TAB, pathForTab, tabForSlug } from "./tabs";

const WEEKDAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const WHATSAPP_NUMBER = "6282183422583";
// Two bars of unequal length: no stock Lucide glyph matches, so it is drawn
// as a custom iconNode, which keeps it on the same stroke, size and colour
// system as every other icon on the page.
const MENU_BARS = [
  ["line", { key: "top", x1: "4", y1: "9", x2: "20", y2: "9" }],
  ["line", { key: "bottom", x1: "10", y1: "15", x2: "20", y2: "15" }],
];

const NAV_LABELS = {
  beranda: "Beranda",
  pricelist: "Daftar Tarif",
};

// Isi navbar: tab yang dibawa build ini, ditambah "Cara Pesan". Yang terakhir
// bukan halaman tersendiri melainkan dialog alur pemesanan, jadi ia tidak
// pernah ditandai aktif dan bisa dibuka dari tab mana pun.
const NAV_ENTRIES = availableTabs().flatMap((tab) => {
  const entry = { kind: "tab", key: tab, label: NAV_LABELS[tab] };
  return tab === "beranda"
    ? [entry, { kind: "dialog", key: "cara-pesan", label: "Cara Pesan" }]
    : [entry];
});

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

function StatusDot({ tone = "mint" }) {
  return <span className={`status-dot status-dot-${tone}`} aria-hidden="true" />;
}

/**
 * Berapa kartu tarif yang pantas ditampilkan sekaligus di lebar layar ini.
 *
 * 0 berarti "tidak usah dipecah": di tiga kolom seluruh daftar muat tanpa
 * membuat halaman jadi gulungan panjang. Angkanya mengikuti titik putus yang
 * sama dengan kisinya di CSS — dua kolom di bawah 760px, satu kolom di bawah
 * 480px — jadi tiap halaman selalu jatuh di jumlah baris yang rapi.
 *
 * Mulai dari 0 dengan sengaja: render pertama di browser harus sama persis
 * dengan yang dikirim server, dan server tidak tahu lebar layar siapa pun.
 */
function usePricePageSize() {
  const [size, setSize] = useState(0);

  useEffect(() => {
    const satuKolom = window.matchMedia("(max-width: 480px)");
    const duaKolom = window.matchMedia("(max-width: 760px)");
    const update = () => setSize(satuKolom.matches ? 4 : duaKolom.matches ? 6 : 0);

    update();
    satuKolom.addEventListener("change", update);
    duaKolom.addEventListener("change", update);
    return () => {
      satuKolom.removeEventListener("change", update);
      duaKolom.removeEventListener("change", update);
    };
  }, []);

  return size;
}

export default function SiteApp({ initialTab = DEFAULT_TAB }) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [viewMonth, setViewMonth] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); });
  const [calendarDirection, setCalendarDirection] = useState(0);
  const [selectedDate, setSelectedDate] = useState(() => dateToKey(new Date()));
  // Jadwal masih hidup di browser masing-masing: belum ada server maupun
  // database, jadi apa pun yang dicatat pengelola hilang saat halaman ditutup.
  const [bookings, setBookings] = useState(INITIAL_BOOKINGS);
  const [form, setForm] = useState(EMPTY_FORM);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [requestedPricePage, setRequestedPricePage] = useState(1);
  const [toast, setToast] = useState(null);
  const [modalBooking, setModalBooking] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const { displayedTab, mainRef } = usePageTransition(activeTab);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  // On a phone the form is too tall for one screen, so it runs in two stages.
  const [twoStep, setTwoStep] = useState(false);
  const [formStep, setFormStep] = useState(1);
  const { headerRef, rootRef } = useSiteMotion(displayedTab);
  const stepsPanelRef = useDialogBounce(stepsOpen);

  /**
   * Zona yang sudah terpakai pada tanggal yang dipilih pengunjung, per paket.
   *
   * Tanpa ini, memilih 24 Desember di kalender lalu menekan "Pilih paket" pada
   * Ruang Event Hall membawa pengunjung sampai ke dalam formulir sebelum ada
   * yang memberi tahu bahwa ruangannya sudah dipakai Expo hari itu. Kartunya
   * sekarang mengatakannya di daftar, sebelum ditekan.
   *
   * Diperiksa untuk tanggal itu saja, satu hari. Durasi acara baru diisi di
   * formulir, jadi pemesanan dua hari yang bentrok di hari keduanya tetap
   * dijaring pesan bentrok di formulir - label di sini sengaja menyebut
   * tanggalnya supaya tidak menjanjikan lebih dari yang diperiksanya.
   */
  const takenZonesByPackage = useMemo(() => {
    const map = new Map();
    if (!form.date) return map;
    for (const item of PRICELIST_DATA) {
      const bentrok = findConflicts(bookings, { zones: item.zones, date: form.date, days: 1 });
      const zona = [...new Set(bentrok.flatMap((entry) => entry.zones))];
      if (zona.length) map.set(item.id, zona);
    }
    return map;
  }, [bookings, form.date]);

  // Daftar tarif: disaring kategori dulu, lalu dipecah jadi beberapa halaman
  // kalau layarnya sempit.
  const filteredPrices = categoryFilter === "ALL"
    ? PRICELIST_DATA
    : PRICELIST_DATA.filter((item) => item.category === categoryFilter);
  const pricePageSize = usePricePageSize();
  const pricePageCount = pricePageSize
    ? Math.max(1, Math.ceil(filteredPrices.length / pricePageSize))
    : 1;
  // Halaman yang terakhir diminta bisa saja sudah tidak ada — filternya
  // menyempit, atau layarnya dilebarkan. Dijepit ke halaman terakhir yang
  // masih ada, bukan dibiarkan menunjuk ke kisi kosong.
  const pricePage = Math.min(requestedPricePage, pricePageCount);
  const visiblePrices = pricePageSize
    ? filteredPrices.slice((pricePage - 1) * pricePageSize, pricePage * pricePageSize)
    : filteredPrices;
  // Kuncinya menggabungkan tab, filter, dan halaman: ketiganya mengganti isi
  // kisi, dan ketiganya harus memainkan ulang munculnya kartu satu per satu.
  const priceGridRef = useGridStagger(`${displayedTab}:${categoryFilter}:${pricePage}`);
  const todayKey = useMemo(() => dateToKey(new Date()), []);
  // Bagian yang diminta sebelum tabnya sempat dirender.
  const pendingScrollRef = useRef(null);
  // Panel "Ringkasan tanggal". Di layar sempit ia tersusun di bawah kalender,
  // jadi letaknya perlu diketahui saat sebuah tanggal dipilih.
  const dateDetailRef = useRef(null);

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
    const onPopState = () => {
      const slug = window.location.pathname.split("/").filter(Boolean)[0] || "";
      const tab = tabForSlug(slug);
      if (tab) {
        setBookingOpen(false);
        setMenuOpen(false);
        setActiveTab(tab);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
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
    if (!stepsOpen) return undefined;
    const onKey = (event) => { if (event.key === "Escape") setStepsOpen(false); };
    document.addEventListener("keydown", onKey);
    // Tahan halaman di belakang dialog, dan ganti lebar scrollbar yang hilang
    // supaya isinya tidak bergeser saat dialog terbuka.
    const scrollbarGap = window.innerWidth - document.documentElement.clientWidth;
    const previousOverflow = document.body.style.overflow;
    const previousPadding = document.body.style.paddingRight;
    document.body.style.overflow = "hidden";
    if (scrollbarGap > 0) document.body.style.paddingRight = scrollbarGap + "px";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPadding;
    };
  }, [stepsOpen]);

  useEffect(() => {
    const id = pendingScrollRef.current;
    if (!id) return;
    pendingScrollRef.current = null;
    scrollToSection(id);
  }, [displayedTab]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const packages = PRICELIST_DATA;
  const zoneNames = ALL_ZONES;
  const currentPackage = packages.find((item) => item.id === form.packageId) || packages[0];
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
  // Agenda kampus menutup gedungnya, bukan sebagian zonanya. Tanpa baris ini
  // panel masih menulis "Tersedia" di sebelah Flamboyan dan Area Luar pada
  // hari wisuda - tepat di bawah kalimat yang mengatakan tanggalnya penuh.
  const selectedHasCampusBlock = selectedEvents.some((event) => event.isCampusBlock);
  const selectedZones = new Set(selectedHasCampusBlock ? zoneNames : selectedEvents.flatMap((event) => event.zones));
  const selectedIsFull = selectedHasCampusBlock || selectedZones.size >= 4;
  const selectedIsPast = selectedDate < todayKey;
  const monthEvents = calendarDays.filter((day) => day.inCurrentMonth && day.events.length > 0).length;
  const monthAvailable = calendarDays.filter((day) => day.inCurrentMonth && day.status === "available").length;

  function showMessage(message, type = "info") {
    setToast({ message, type });
  }

  /**
   * Pindah halaman daftar tarif, lalu bawa pandangan kembali ke kartu pertama.
   *
   * Tanpa gulirnya, menekan "Berikutnya" di kaki daftar meninggalkan pembaca di
   * bawah halaman baru yang isinya sudah berganti di atas layar — terasa
   * seperti tombolnya tidak bekerja.
   */
  function goToPricePage(page) {
    setRequestedPricePage(page);

    const grid = priceGridRef.current;
    if (!grid) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    grid.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  // Smooth scrolling lives here rather than in CSS: a global
  // scroll-behavior: smooth interferes with ScrollTrigger’s measurements.
  function scrollToSection(id) {
    const target = document.getElementById(id);
    if (!target) return false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    return true;
  }

  // Dibuka dari navbar, jadi di layar sempit menu hamburgernya harus ikut
  // tertutup — kalau tidak ia tetap terbentang di belakang dialog.
  function openSteps() {
    setMenuOpen(false);
    setStepsOpen(true);
  }

  // Dari dialog alur pemesanan ke kalender. Kalendernya hanya ada di beranda,
  // dan dari tab lain ia belum dirender — jadi gulirannya dititipkan sampai
  // beranda tampil (lihat efek di bawah), bukan dijalankan sekarang dan gagal
  // diam-diam.
  function goToCalendar() {
    setStepsOpen(false);
    setMenuOpen(false);
    if (activeTab === "beranda") {
      scrollToSection("availability-calendar");
      return;
    }
    pendingScrollRef.current = "availability-calendar";
    window.history.pushState(null, "", pathForTab("beranda"));
    setActiveTab("beranda");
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
    if (tab !== activeTab && typeof window !== "undefined") {
      window.history.pushState(null, "", pathForTab(tab));
    }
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

  /**
   * Buka sebuah tanggal di panel ringkasan.
   *
   * Tanggal penuh tetap bisa dibuka: justru di situlah agendanya tercatat, dan
   * menutupnya menyembunyikan satu-satunya keterangan yang dicari pengunjung
   * ketika melihat sel merah - acara apa yang memakai gedung hari itu.
   * Larangan memesannya tetap berlaku, tapi dipegang tombol "Pilih tanggal"
   * di panel, bukan oleh sel kalendernya.
   *
   * Hari yang sudah lewat masih tertutup: tanggalnya tidak bisa dipesan dan
   * tidak ada agenda mendatang untuk dibaca di sana.
   */
  function selectCalendarDate(item) {
    if (item.isPast) return;
    if (!item.inCurrentMonth) {
      const year = Number(item.date.slice(0, 4));
      const month = Number(item.date.slice(5, 7)) - 1;
      const monthDifference = (year - viewMonth.getFullYear()) * 12 + month - viewMonth.getMonth();
      setCalendarDirection(Math.sign(monthDifference));
      setViewMonth(new Date(year, month, 1));
    }
    setSelectedDate(item.date);
    revealDateDetail();
  }

  /**
   * Bawa panel ringkasan ke layar bila ia tidak terlihat.
   *
   * Di telepon panelnya tersusun di bawah kalender, jauh di luar layar.
   * Menyentuh tanggal 17 di sana mengganti isi panel yang tidak kelihatan -
   * dari tempat duduk pengunjung, ketukannya seolah tidak melakukan apa-apa,
   * padahal agenda yang dicarinya baru saja dimuat.
   *
   * Di layar lebar panelnya sudah berdampingan dengan kalender, jadi
   * pemeriksaan letaknya membuat baris ini diam dan halaman tidak melompat.
   */
  function revealDateDetail() {
    requestAnimationFrame(() => {
      const panel = dateDetailRef.current;
      if (!panel) return;
      const { top, bottom } = panel.getBoundingClientRect();
      const terlihat = top < window.innerHeight - 120 && bottom > 0;
      if (terlihat) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      panel.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    });
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function choosePackage(item) {
    // Tombolnya memang sudah dipadamkan, tapi penjaganya tetap di sini: yang
    // memutuskan boleh-tidaknya adalah aturan, bukan atribut disabled yang
    // bisa dilepas siapa saja dari peramban.
    const terpakai = takenZonesByPackage.get(item.id);
    if (terpakai) {
      showMessage(
        `${terpakai.join(", ")} sudah terpakai pada ${formatDateID(form.date)}. Pilih paket atau tanggal lain.`,
        "error",
      );
      return;
    }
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

    // Formulir ini tidak menulis apa pun ke database. Ia menyusun pesan
    // WhatsApp; pengelola yang memutuskan dan mencatatnya di panel. Jadi
    // pengunjung tidak bisa mengunci tanggal hanya dengan mengisi formulir.
    const whatsappMessage = [
      "Halo Admin AAC Dayan Dawood, saya ingin mengajukan pemesanan gedung.",
      "",
      `Nama kegiatan: ${form.eventName.trim()}`,
      `Nama pemohon/instansi: ${form.orgName.trim()}`,
      `Jenis pemohon: ${form.applicantType}`,
      `Kategori: ${currentPackage.categoryLabel}`,
      `Paket/ruangan: ${currentPackage.name}`,
      `Zona: ${currentPackage.zones.join(", ")}`,
      `Tanggal: ${formatDateID(reservedFrom)}`,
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

    setForm((current) => ({ ...current, eventName: "", orgName: "", phone: "", participants: "" }));
    setBookingOpen(false);
    if (whatsappWindow) {
      showMessage(
        "Pesan WhatsApp sudah disiapkan. Tekan Kirim di WhatsApp; pengelola akan mengonfirmasi jadwal dan pembayaran lewat chat.",
        "success",
      );
    }
  }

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
              {NAV_ENTRIES.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  className={entry.kind === "tab" && activeTab === entry.key ? "nav-link active" : "nav-link"}
                  onClick={() => entry.kind === "tab" ? navigate(entry.key) : openSteps()}
                >
                  {entry.label}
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
                    <button type="button" className="button button-primary" onClick={startBookingFlow}>Pesan Sekarang</button>
                  </div>
                  <div className="hero-footnote">Event Hall ± 2.500 kursi · {zoneNames.length} zona · Darussalam, Banda Aceh</div>
                </div>
              </div>
            </section>

            <section className="site-width intro-strip scroll-reveal" data-reveal>
              <div className="intro-copy">
                <span className="eyebrow">ACADEMIC ACTIVITY CENTER</span>
                <h2>Fasilitas dan layanan gedung</h2>
                <p>AAC Dayan Dawood menyediakan beberapa zona untuk kegiatan akademik, kemahasiswaan, pemerintahan, dan masyarakat.</p>
                <button className="button button-primary" type="button" onClick={() => navigate("pricelist")}>Lihat pilihan ruang dan tarif</button>
              </div>
              <div className="intro-stats">
                <div><strong>± 2.500</strong><span>kapasitas Event Hall</span></div>
                <div><strong>{zoneNames.length} zona</strong><span>pilihan ruang dan area</span></div>
                <div><strong>USK</strong><span>di jantung kampus Darussalam</span></div>
              </div>
            </section>

            <section id="availability-calendar" className="site-width availability-section scroll-reveal" data-reveal aria-labelledby="calendar-title">
              <div className="section-heading">
                <div><span className="eyebrow">KALENDER GEDUNG AAC</span><h2 id="calendar-title">Kalender ketersediaan gedung</h2></div>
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
                  <p className="calendar-demo-note">Data contoh untuk peragaan, bukan jadwal gedung yang sebenarnya.</p>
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
                          className={`date-cell date-${item.status}${item.date === selectedDate ? " date-selected" : ""}${item.date === todayKey ? " date-today" : ""}${item.inCurrentMonth ? "" : " date-outside"}${item.isBlocked ? " date-blocked" : ""}${item.isPast ? " date-past" : ""}`}
                          aria-label={`${item.day} ${MONTHS[Number(item.date.slice(5, 7)) - 1]} ${item.date.slice(0, 4)}, ${item.label}`}
                          aria-pressed={item.date === selectedDate}
                          disabled={item.isPast}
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
                              : null}
                            {item.events.length > 3 && <b>+{item.events.length - 3}</b>}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="calendar-legend">
                    <span><StatusDot tone="mint" /> Tersedia</span>
                    <span><StatusDot tone="gold" /> Ada agenda</span>
                    <span><StatusDot tone="coral" /> Penuh / agenda USK</span>
                    <span><StatusDot tone="slate" /> Sudah lewat</span>
                  </div>
                </div>

                <aside key={selectedDate} ref={dateDetailRef} className="date-detail">
                  <div className="detail-topline"><span className="detail-icon"><CalendarClock size={18} strokeWidth={2.2} /></span><span className={`availability-pill ${selectedIsFull ? "pill-full" : selectedEvents.length ? "pill-partial" : "pill-open"}`}>{selectedIsFull ? "Penuh" : selectedEvents.length ? "Sebagian tersedia" : "Tersedia"}</span></div>
                  <span className="eyebrow">RINGKASAN TANGGAL</span>
                  <h3>{formatDateID(selectedDate)}</h3>
                  <p className="detail-subtitle">{selectedEvents.length ? "Agenda yang menggunakan zona pada tanggal ini." : "Belum ada agenda terdaftar. Seluruh zona siap dipertimbangkan."}</p>
                  {selectedEvents.length > 0 && (
                    <div className="event-list">
                      {selectedEvents.map((event) => (
                        <article key={event.id} className="event-item">
                          <StatusDot tone={event.status === "Booked" ? "coral" : "gold"} />
                          <div>
                            <strong>{event.eventName}</strong>
                            {/* Statusnya ditulis, bukan cuma diwakili warna titiknya:
                                merah dan kuning tidak terbaca pembaca layar maupun
                                pengunjung yang buta warna. */}
                            <small>{event.durationText} · {event.status === "Booked" ? "Terkonfirmasi" : event.status}</small>
                            {/* Nama pemohon sengaja tidak ditampilkan di sini. Sebagian
                                di antaranya orang perseorangan - kalender ini halaman
                                umum, dan daftar agenda tidak perlu menyiarkan namanya. */}
                            <small>{event.isCampusBlock ? "Agenda USK · seluruh gedung terpakai" : `Zona: ${event.zones.join(" · ")}`}</small>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                  <div className="zone-list">
                    {zoneNames.map((zone) => (
                      <div key={zone} className={selectedZones.has(zone) ? "zone-row zone-locked" : "zone-row"}>
                        <span>{zone}</span><b>{selectedZones.has(zone) ? "Terpakai" : "Tersedia"}</b>
                      </div>
                    ))}
                  </div>
                  {(selectedIsPast || selectedIsFull) && (
                    <p className="detail-blocked">{selectedIsPast ? "Tanggal ini sudah lewat, jadi tidak bisa dipesan." : selectedHasCampusBlock ? "Seluruh gedung dipakai agenda USK pada tanggal ini, jadi tidak bisa dipesan." : "Seluruh zona pada tanggal ini sudah terpakai."}</p>
                  )}
                  <button type="button" className="button button-primary detail-book" disabled={selectedIsPast || selectedIsFull} onClick={applyCalendarDate}>Pilih tanggal &amp; lihat tarif</button>
                </aside>
              </div>
            </section>
          </>
        )}

        {displayedTab === "pricelist" && (
          <section className="site-width page-section">
            <div className="page-title"><span className="eyebrow">TARIF RESMI PENGELOLAAN GEDUNG AAC</span><h1>Daftar paket & tarif</h1><p>Pilih kategori untuk melihat pilihan ruang, cakupan zona, dan tarif dasar.</p></div>
            <div className="filter-row">
              {["ALL", ...CATEGORIES].map((category) => <button key={category} type="button" className={categoryFilter === category ? "filter-chip selected" : "filter-chip"} onClick={() => { setCategoryFilter(category); setRequestedPricePage(1); }}>{category === "ALL" ? "Semua kategori" : category}</button>)}
            </div>
            {/* Kartu yang padam perlu sebabnya disebutkan di satu tempat. Tanpa
                baris ini, pengunjung yang datang dari kalender melihat separuh
                daftarnya mati tanpa penjelasan apa pun. */}
            {form.date && (
              <p className="price-date-note">
                Ketersediaan ditampilkan untuk <strong>{formatDateID(form.date)}</strong>.
                {takenZonesByPackage.size > 0
                  ? " Paket yang ruangannya sudah terpakai pada tanggal itu tidak bisa dipilih."
                  : " Seluruh paket masih bisa dipesan pada tanggal itu."}
              </p>
            )}
            <div className="price-grid" data-own-entrance ref={priceGridRef}>
              {visiblePrices.map((item) => {
                const terpakai = takenZonesByPackage.get(item.id);
                return (
                <article className={terpakai ? "price-card price-card-taken" : "price-card"} key={item.id}>
                  <div className="price-card-top"><span className="price-category">{item.categoryLabel}</span><span className="price-unit">{item.unit}</span></div>
                  <h2>{item.name}</h2>
                  <p className="price-zones">{item.zones.join(" · ")}</p>
                  <div className="price-amount">
                    {item.isConcert ? <><strong>{formatRupiah(item.priceH1)} <small>/ jam H-1</small></strong><strong>{formatRupiah(item.priceDay)} <small>/ jam Hari-H</small></strong></> : <strong>{formatRupiah(item.price)} <small>/ {item.unit.toLowerCase()}</small></strong>}
                  </div>
                  {/* Zona yang bentrok disebutkan namanya, bukan cuma "tidak
                      tersedia": pada paket berisi empat zona, mengetahui yang
                      mana yang terpakai menentukan paket pengganti mana yang
                      masuk akal dicoba. */}
                  {terpakai && <p className="price-taken-note">{terpakai.join(", ")} sudah terpakai pada tanggal ini.</p>}
                  <button
                    type="button"
                    className="button button-primary"
                    disabled={Boolean(terpakai)}
                    onClick={() => choosePackage(item)}
                  >
                    {terpakai ? "Ruangan tidak tersedia" : "Pilih paket"}
                  </button>
                </article>
                );
              })}
            </div>
            {pricePageCount > 1 && (
              <nav className="pager" aria-label="Halaman daftar tarif">
                <button type="button" className="pager-step" disabled={pricePage === 1} onClick={() => goToPricePage(pricePage - 1)}>Sebelumnya</button>
                <div className="pager-numbers">
                  {Array.from({ length: pricePageCount }, (unused, index) => index + 1).map((page) => (
                    <button key={page} type="button" className={page === pricePage ? "pager-number selected" : "pager-number"} aria-current={page === pricePage ? "page" : undefined} aria-label={`Halaman ${page}`} onClick={() => goToPricePage(page)}>{page}</button>
                  ))}
                </div>
                <button type="button" className="pager-step" disabled={pricePage === pricePageCount} onClick={() => goToPricePage(pricePage + 1)}>Berikutnya</button>
              </nav>
            )}
            <div className="internal-note"><strong>Catatan Internal USK</strong><p>Kegiatan kemahasiswaan dan unit kerja USK tetap memilih paket sesuai untuk penguncian jadwal; penyesuaian tarif mengikuti disposisi Rektorat/BUK.</p></div>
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
          <div className="footer-contact"><span className="footer-label">KONFIRMASI & PEMBAYARAN</span><p>Hubungi pengelola untuk konfirmasi jadwal dan arahan pembayaran.</p><a href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noreferrer">Chat WhatsApp</a></div>
        </div>
        <div className="site-width footer-bottom"><span>© Universitas Syiah Kuala · Layanan Pemesanan Gedung AAC</span><span>Darussalam, Banda Aceh</span></div>
      </footer>

      {stepsOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setStepsOpen(false)}>
          <section
            ref={stepsPanelRef}
            className="steps-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-steps-title"
            tabIndex={-1}
            onClick={(event) => event.stopPropagation()}
          >
            <button className="modal-close" type="button" aria-label="Tutup alur pemesanan" onClick={() => setStepsOpen(false)}><X size={18} strokeWidth={2.4} /></button>
            <div className="steps-heading">
              <span className="eyebrow">ALUR PEMESANAN</span>
              <h2 id="booking-steps-title">Alur pemesanan Gedung AAC</h2>
            </div>
            <div className="steps-grid">
              <article className="step-card">
                <div className="step-card-top"><span className="step-mark"><CalendarClock size={19} strokeWidth={2} /></span></div>
                <h3>Pilih Waktu &amp; Tanggal</h3>
                <p>Lihat agenda kampus di kalender AAC, lalu tentukan tanggal dan durasi yang masih tersedia.</p>
                <button type="button" onClick={goToCalendar}>Lihat kalender</button>
              </article>
              <article className="step-card">
                <div className="step-card-top"><span className="step-mark"><DoorOpen size={19} strokeWidth={2} /></span></div>
                <h3>Pilih Paket Ruangan</h3>
                <p>Sesuaikan kategori kegiatan dengan paket ruang dan zona, lengkap dengan tarif dasarnya.</p>
                <button type="button" onClick={() => { setStepsOpen(false); navigate("pricelist"); }}>Daftar tarif</button>
              </article>
              <article className="step-card step-card-final">
                <div className="step-card-top"><span className="step-mark"><ReceiptText size={19} strokeWidth={2} /></span></div>
                <h3>Isi Data Pemesan &amp; Pembayaran</h3>
                <p>Lengkapi data pemohon dan kirim pengajuan. Admin mengonfirmasi jadwal lalu memberi arahan pembayaran.</p>
                <button type="button" onClick={() => { setStepsOpen(false); startBookingFlow(); }}>Mulai pemesanan</button>
              </article>
            </div>
          </section>
        </div>
      )}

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
            <div className="booking-heading"><div><span className="eyebrow">FORMULIR RESERVASI</span><h2 id="booking-modal-title">Ajukan pemesanan</h2></div><p>Lengkapi detail acara dan pemohon. Rincian akan disiapkan sebagai pesan WhatsApp untuk admin AAC.</p></div>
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
                {twoStep && formStep === 1 ? (
                  <button className="button button-primary submit-button" type="button" onClick={goToSecondStep}>Lanjutkan</button>
                ) : (
                  <div className="form-actions">
                    {twoStep && <button className="button button-secondary" type="button" onClick={() => setFormStep(1)}>Kembali</button>}
                    <button className="button button-primary submit-button" type="submit" disabled={conflicts.length > 0 || Boolean(dateIssue)}>Pesan Sekarang</button>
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
