import { NextResponse } from "next/server";

// Asks for a username and password before the pengelola panel is served.
//
// SEDANG TIDAK AKTIF. Halaman /admin-pengelola dicabut dari aplikasi sampai
// bagian publiknya selesai (lihat app/tabs.js), jadi berkas ini belum menjaga
// apa pun: tanpa NEXT_PUBLIC_ADMIN_ENABLED=true ia langsung menyingkir dan
// alamatnya dijawab 404. Dibiarkan di tempatnya supaya panel bisa dipasang
// kembali tanpa menulis ulang password gate-nya.
//
// Setelah panel aktif: berkas ini jalan di deployment pengelola, yang satu-
// satunya membawa route tersebut (NEXT_PUBLIC_ADMIN_ENABLED=true).
//
// Named `proxy`, not `middleware`: Next 16 deprecated the middleware file
// convention and renamed it to proxy.js, with the same behaviour.

const REALM = 'Basic realm="Panel Pengelola AAC", charset="UTF-8"';

/** Length-independent comparison, so a wrong password cannot be found by timing. */
function matches(given, expected) {
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i += 1) {
    diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

function askForPassword() {
  return new NextResponse("Perlu autentikasi pengelola.", {
    status: 401,
    headers: {
      "WWW-Authenticate": REALM,
      // Never let a proxy or CDN keep hold of an unauthenticated answer.
      "Cache-Control": "no-store",
    },
  });
}

export function proxy(request) {
  // The public build has no panel. Step aside and let the app answer 404, the
  // same as for any other address it does not serve: a password prompt or a
  // "not configured" notice here would tell a stranger the panel exists.
  if (process.env.NEXT_PUBLIC_ADMIN_ENABLED !== "true") {
    return NextResponse.next();
  }

  const user = process.env.ADMIN_USER;
  const password = process.env.ADMIN_PASSWORD;

  // No credentials configured means the panel is not ready to be exposed.
  // Closed is the safe way to fail: a misconfigured deployment must not hand
  // the panel to anyone who asks.
  if (!user || !password) {
    return new NextResponse("Panel pengelola belum dikonfigurasi.", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const header = request.headers.get("authorization") || "";
  const [scheme, encoded] = header.split(" ");
  if (scheme !== "Basic" || !encoded) return askForPassword();

  let decoded = "";
  try {
    decoded = atob(encoded);
  } catch {
    return askForPassword();
  }

  // Only the first colon separates the two: a password may contain colons.
  const separator = decoded.indexOf(":");
  if (separator === -1) return askForPassword();

  const givenUser = decoded.slice(0, separator);
  const givenPassword = decoded.slice(separator + 1);
  if (!matches(givenUser, user) || !matches(givenPassword, password)) {
    return askForPassword();
  }

  return NextResponse.next();
}

export const config = {
  // The panel's own page, plus anything that might sit under it later.
  //
  // Spelled out as literals on purpose: Next reads this at build time and
  // ignores any entry built from a variable, which would silently leave the
  // proxy running on every request instead.
  matcher: ["/admin-pengelola", "/admin-pengelola/:path*"],
};
