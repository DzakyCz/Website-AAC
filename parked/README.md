# Diparkir

Berkas di sini **tidak ikut dibuild**. Panel pengelola dicabut dari aplikasi
sampai bagian publiknya selesai, dan berkas ini satu-satunya yang perlu
dipindahkan kembali saat memasangnya lagi.

| Berkas | Tujuan saat dipasang kembali |
| --- | --- |
| `proxy.js` | ke **root repo** (`./proxy.js`) — Next hanya mengenali konvensi ini di root, jadi selama ada di sini ia tidak dikompilasi sama sekali |
| `admin-panel.css` | isinya ditempelkan ke `app/globals.css` |

Panel itu sendiri ada di [../app/admin-panel.jsx](../app/admin-panel.jsx), juga
tidak diimpor siapa pun. Langkah lengkapnya di
[README utama](../README.md#memasang-kembali-panel-pengelola).
