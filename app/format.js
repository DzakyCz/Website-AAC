// Format tampilan yang dipakai bersama oleh halaman publik dan panel
// pengelola. Dipisah ke berkas sendiri supaya panel bisa dibuang dari build
// publik tanpa ikut membawa serta — atau kehilangan — fungsi-fungsi ini.

export const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function formatRupiah(value) {
  return `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
}

export function formatDateID(value) {
  if (!value) return "-";
  const [year, month, day] = value.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}
