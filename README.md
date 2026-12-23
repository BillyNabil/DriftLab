<div align="center">

<img src="docs/mark.svg" alt="" width="60" height="60">

<h1>DriftLab</h1>

<strong>Temukan tahap ketika agent AI mengubah makna sebuah aturan.</strong>

<p>Product Manager → Architect → Developer → QA</p>

<a href="https://github.com/BillyNabil/DriftLab/releases/latest/download/Demo.html"><strong>Unduh demo offline</strong></a> &nbsp;·&nbsp; <a href="README.en.md">English</a> &nbsp;·&nbsp; <a href="docs/PANDUAN.md">Panduan teknis</a>

[![Verify](https://github.com/BillyNabil/DriftLab/actions/workflows/verify.yml/badge.svg)](https://github.com/BillyNabil/DriftLab/actions/workflows/verify.yml)
[![MIT](https://img.shields.io/badge/license-MIT-5350df)](LICENSE)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/perbandingan-gelap.png">
  <img src="docs/perbandingan.png" alt="Dua jalur dengan hasil PM yang identik. Kata otomatis hilang di Architect A dan bertahan sampai QA B." width="100%">
</picture>

## Satu kata yang mengubah keputusan

> Pesanan yang sudah dibayar tidak boleh dibatalkan **otomatis**.

Pada contoh ini, Product Manager dan Architect hanya berbeda satu kata.

```diff
- Blokir pembatalan otomatis untuk pesanan yang sudah dibayar.
+ Blokir pembatalan untuk pesanan yang sudah dibayar.
```

Kalimat kedua juga melarang pembatalan manual. Brief tidak mengatur kasus itu. Dua tahap kemudian, QA malah menguji aturan 15 menit yang tidak pernah diminta. DriftLab memperlihatkan **di mana perubahan dimulai, siapa yang meneruskannya, dan apa yang akhirnya diuji**.

## Coba dalam dua menit

1. **[Unduh Demo.html](https://github.com/BillyNabil/DriftLab/releases/latest/download/Demo.html)** dan buka di browser. Satu file ini memuat seluruh data contoh, font, dan antarmuka. Tidak perlu API key, instalasi, atau koneksi internet setelah diunduh.
2. Pilih **Lihat input** di Architect A, lalu pindah ke B. Bandingkan pesan yang diterima kedua agent.
3. Klik **Lihat 3 temuan**. Gunakan **Temuan berikutnya** untuk melacak kata yang hilang, batas 15 menit, dan skenario QA yang terlewat.
4. Buka **Ringkasan**. Coba koreksi satu status dan muat ulang. Gunakan **Ekspor JSON** untuk membawa hasil review beserta teks sumbernya.

<table>
<tr><th>Architect · Berubah</th><th>Developer · Ditambahkan</th><th>QA · Hilang</th></tr>
<tr>
<td width="33%" valign="top"><a href="docs/architect.png"><img src="docs/architect.png" alt="Kata otomatis hilang"></a></td>
<td width="33%" valign="top"><a href="docs/developer.png"><img src="docs/developer.png" alt="Batas waktu baru"></a></td>
<td width="33%" valign="top"><a href="docs/qa.png"><img src="docs/qa.png" alt="QA kehilangan skenario asli"></a></td>
</tr>
</table>

[Lihat ringkasan A/B](docs/ringkasan.png) · [Tampilan ponsel](docs/mobile.png) · [Naskah demo](Rancangan-MVP-dan-Demo.md)

## Apa yang dibandingkan?

Kedua jalur berbagi satu respons PM. Garis putus-putus menunjukkan tahap yang juga menerima brief asli. Setiap agent memulai percakapan baru dengan instruksi peran yang sama di kedua jalur.

```mermaid
flowchart LR
  R[Brief] --> P[Product Manager]
  P --> A[Architect A] --> D[Developer A] --> Q[QA A]
  P --> B[Architect B] --> E[Developer B] --> T[QA B]
  R -.-> B
  R -.-> E
  R -.-> T
  classDef a fill:#eeedff,stroke:#6156e6,color:#30288f
  classDef b fill:#dcf7f1,stroke:#159487,color:#075f59
  class A,D,Q a
  class B,E,T b
```

| Hasil pada contoh bawaan | A · Hanya hasil sebelumnya | B · Hasil sebelumnya + brief |
| --- | --- | --- |
| Penyimpangan pertama | Architect | Tidak ditemukan |
| Aturan baru yang unik | 1 | 0 |
| Aturan asli yang diuji sesuai brief di QA | 0 dari 1 | 1 dari 1 |

**Ini contoh teranotasi.** Pemutaran ulang demo menghasilkan kasus yang sama agar perbandingannya mudah diperiksa. Kesimpulan tentang efektivitas strategi konteks perlu didukung beberapa brief dan pengulangan dengan model nyata.

## Bagaimana bukti diperiksa?

- **Makna dan asal perubahan.** Brief menjadi acuan makna. Hasil tahap sebelumnya menunjukkan tempat perubahan bermula. Batas 15 menit yang diulang QA dihitung satu kali.
- **Kutipan yang bisa ditelusuri.** Evaluator menunjuk nomor kalimat dan teks persis. Server mencocokkannya dengan hasil tersimpan. Bukti yang tidak cocok ditandai *Perlu ditinjau*.
- **Cakupan yang hilang.** Panel memperlihatkan jejak terakhir aturan dan seluruh teks tahap terkini. Tahap yang gagal atau dilewati tidak dihitung sebagai aturan hilang.
- **Kendali reviewer.** Koreksi menyimpan alasan dan referensi kalimat tanpa menghapus penilaian awal. Reviewer bisa memulihkannya kapan saja.

## Menjalankan dari source

```sh
git clone https://github.com/BillyNabil/DriftLab.git
cd DriftLab
```

| Pilihan | Jalankan | Penyimpanan hasil |
| --- | --- | --- |
| Offline | Buka [Demo.html](Demo.html) | Browser |
| Go 1.25 | `go run .` | JSON di `.data/` |
| Docker Compose | `docker compose up --build` | MySQL, RabbitMQ, Redis |

Kedua opsi server memakai [localhost:8787](http://127.0.0.1:8787). Pilih satu. Aplikasi ditujukan untuk pemakaian lokal oleh satu pengguna.

Untuk eksperimen nyata, atur `DRIFTLAB_API_KEY` di server dan buka **Jalankan ulang → Model AI**. Satu pasangan dapat memakai 14 permintaan berbayar, termasuk evaluasi. Panduan [konfigurasi model dan API](docs/PANDUAN.md) menjelaskan cara menjalankan penyedia yang kompatibel dan menyimpan kunci di luar repo.

## Di dalam DriftLab

| Komponen | Tanggung jawab |
| --- | --- |
| [React dan TypeScript](web/) | Perbandingan A/B, sorotan kata, koreksi, dan pemutaran offline |
| [Go dan Gin](main.go) | API, konfigurasi, dan penyajian satu file aplikasi |
| [Orkestrasi agent](internal/lab/) | Input per peran, evaluasi independen, pemulihan tahap, dan validasi bukti |
| [MySQL, RabbitMQ, Redis](internal/infra/) | Snapshot pasangan, antrean per tahap untuk dua worker, dan cache progres |

## Pengujian dan kontribusi

Gunakan Node.js 24 dan Go 1.25. Setelah mengubah data contoh atau antarmuka, sertakan `Demo.html` hasil build terbaru.

```sh
npm ci
npm run build
npm test
go test ./...
go vet ./...
```

Jalankan `npm run test:api` saat server aktif untuk membuat satu pasangan demo dan memeriksa alur sampai koreksi tersimpan. [GitHub Actions](.github/workflows/verify.yml) juga menguji stack Compose tanpa kunci model.

Ada contoh drift yang belum tertangkap? [Buat issue](https://github.com/BillyNabil/DriftLab/issues/new) dengan brief sintetis, dua kalimat yang dibandingkan, dan status yang diharapkan. Hindari data pelanggan dan kredensial.

[Lisensi MIT](LICENSE) · [Panduan teknis](docs/PANDUAN.md) · [Rancangan MVP](Rancangan-MVP-dan-Demo.md)
