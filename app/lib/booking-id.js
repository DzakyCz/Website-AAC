// Nomor pemesanan berikutnya: BK-<tahun>-<urutan>, meneruskan urutan tertinggi
// yang sudah dipakai tahun ini.
export function nextBookingId(bookings) {
  const prefix = `BK-${new Date().getFullYear()}-`;
  const highest = bookings.reduce((max, booking) => {
    const id = String(booking.id || "");
    if (!id.startsWith(prefix)) return max;
    return Math.max(max, Number(id.slice(prefix.length)) || 0);
  }, 0);
  return `${prefix}${String(highest + 1).padStart(3, "0")}`;
}
