// One place that decides what each tab is called in the URL. The keys are the
// ids the app uses internally; the values are the paths visitors see and share.
//
// Panel pengelola sengaja tidak ada di sini. Halamannya dicabut sampai bagian
// publiknya selesai. Kodenya diparkir di app/admin-panel.jsx dan parked/, dan
// cara memasangnya kembali ada di README, bagian "Memasang kembali panel
// pengelola".
export const TAB_SLUGS = {
  beranda: "beranda",
  pricelist: "daftar-tarif",
};

export const DEFAULT_TAB = "beranda";

/** The tabs this build serves, in nav order. */
export function availableTabs() {
  return Object.keys(TAB_SLUGS);
}

export function slugForTab(tab) {
  return TAB_SLUGS[tab] || TAB_SLUGS[DEFAULT_TAB];
}

/** The tab a path belongs to, or null when this build does not serve it. */
export function tabForSlug(slug) {
  const found = availableTabs().find((tab) => TAB_SLUGS[tab] === slug);
  return found || null;
}

export function pathForTab(tab) {
  return `/${slugForTab(tab)}`;
}
