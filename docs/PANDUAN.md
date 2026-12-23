# Panduan teknis DriftLab

Satu kata bisa mengubah aturan bisnis saat pekerjaan berpindah dari satu agent ke agent berikutnya. DriftLab menampilkan kedua jalur eksperimen, kalimat sumber, dan dampaknya terhadap cakupan QA.

**[Buka Demo.html](../Demo.html)** di browser setelah mengunduh atau mengekstrak proyek. Seluruh aplikasi, data contoh, font, dan ikon ada di dalam satu file. Demo berjalan tanpa internet, API key, Docker, atau instalasi.

![Perbandingan eksperimen A dan B di DriftLab](perbandingan.png)

## Demo dua menit

> Pesanan yang sudah dibayar tidak boleh dibatalkan otomatis.

1. Buka **Lihat input** pada Architect A, lalu pilih **Lihat input eksperimen B**. Keduanya menerima hasil PM yang sama. B juga menerima brief asli.
2. Klik **Lihat 3 temuan**. Architect A menghapus kata **otomatis** sehingga larangannya juga mencakup pembatalan manual. Klik kutipan untuk melihat teks sumber lengkap tanpa anotasi.
3. Klik **Temuan berikutnya** dua kali. Developer A menambah batas 15 menit untuk pesanan yang belum dibayar. QA A hanya menguji batas itu.
4. Di **Ringkasan**, periksa cakupan QA. Pada contoh bawaan, A menguji 0 dari 1 aturan asli dengan benar dan B menguji 1 dari 1.
5. Coba **Koreksi status**, tulis alasan, lalu muat ulang. Penilaian awal tetap tersedia dan bisa dipulihkan. **Ekspor JSON** menyimpan salinan hasil beserta input, kutipan sumber, dan koreksi.

**Data contoh disusun untuk demonstrasi.** Tombol **Jalankan ulang → Mulai demo** memutar kembali data yang sama sebagai pasangan baru. Hasil ini tidak mengukur performa suatu model. Satu pasangan eksperimen juga belum cukup untuk menyimpulkan strategi konteks mana yang lebih unggul.

## Menjalankan proyek

Pilih satu cara sesuai kebutuhan. Setiap cara memiliki penyimpanan terpisah.

| Cara | Langkah | Penyimpanan |
| --- | --- | --- |
| File mandiri | Buka `Demo.html` | Penyimpanan lokal browser untuk file itu |
| Server Go | Jalankan `go run .` dari root proyek | File JSON di `.data/` dan antrean dalam proses |
| Stack lengkap | Jalankan `docker compose up --build` | MySQL, RabbitMQ, dan Redis |

Server Go dan Compose tersedia di [127.0.0.1:8787](http://127.0.0.1:8787). Gunakan satu server pada port tersebut. Mode demo tersedia di ketiga cara tanpa kredensial AI. Pada beberapa browser, penyimpanan file lokal dibatasi. Ekspor JSON sebelum berpindah perangkat atau lokasi file.

Untuk server lokal, gunakan Go 1.25. File `Demo.html` sudah disertakan dan ditanam ke binary saat kompilasi. Untuk Compose, gunakan Docker dengan container Linux. Hentikan stack dengan `docker compose down`. Volume database dan antrean tetap tersedia saat stack dimulai lagi.

## Eksperimen dengan model AI

1. Gunakan server Go atau Compose. Konfigurasikan `DRIFTLAB_API_KEY` **di server**. Untuk Compose, salin `.env.example` menjadi `.env` dan isi di mesin sendiri. Untuk `go run .`, atur variabel lingkungan melalui shell atau pengelola rahasia. Server Go tidak membaca file `.env` secara langsung.
2. Sesuaikan `DRIFTLAB_BASE_URL` dan `DRIFTLAB_MODEL` bila perlu. Adapter mengirim permintaan ke `/chat/completions` di bawah URL tersebut. Nilai awal adalah `https://api.openai.com/v1` dan `gpt-4o-mini`. Gunakan model yang menerima keluaran objek JSON dan suhu 0. Format permintaan mengikuti [referensi Chat Completions](https://platform.openai.com/docs/api-reference/chat/create).
3. Mulai ulang server. Pilih **Jalankan ulang → Model AI → Jalankan dengan AI**. Tindakan ini mengirim brief dan hasil agent ke penyedia yang dikonfigurasi. Satu pasangan normal memerlukan tujuh generasi dan tujuh evaluasi, yang dapat dikenai biaya.

Aplikasi ini ditujukan untuk satu pengguna di localhost. Tidak ada autentikasi. Hindari mengekspos layanan atau kredensial contoh Compose ke internet. File laporan berisi teks input dan output. Periksa isinya sebelum membagikan.

## Cara kerja

| Tahap | Eksperimen A | Eksperimen B |
| --- | --- | --- |
| Product Manager | Brief asli | Salinan hasil PM yang sama |
| Architect | PM | PM + brief asli |
| Developer | Architect A | Architect B + brief asli |
| QA | Developer A | Developer B + brief asli |

- Tiap agent mendapat percakapan baru berisi dua pesan. Instruksi peran, model, dan pengaturan generasi sama untuk kedua jalur. Evaluasi dan catatan reviewer tidak masuk ke prompt agent.
- Evaluator membaca brief, hasil sebelumnya, teks saat ini, dan daftar aturan tambahan yang sudah diketahui. Evaluator mengusulkan status, alasan, nomor kalimat, dan kutipan persis. Untuk aturan yang hilang, tidak ada kutipan baru. Panel menampilkan hasil lengkap tahap itu.
- R-01 adalah aturan brief. N-01 dan seterusnya menandai aturan tambahan per jalur. Perubahan status yang sudah diteruskan dan tambahan dengan ID yang sama hanya dihitung sekali. Parafrasa yang setara tetap sesuai. Penandaan kata membantu membaca perbedaan teks, sedangkan status berasal dari anotasi atau evaluator.
- Kutipan yang tidak cocok dan evaluasi yang gagal ditandai **Perlu ditinjau**. Tahap yang gagal menghentikan cabangnya. Tahap berikutnya ditandai dilewati dan tidak ikut menurunkan cakupan QA.
- Koreksi disimpan terpisah dari penilaian awal per tahap. Koreksi pada PM berlaku untuk kedua jalur. Perubahan terhadap versi data yang sudah usang ditolak agar catatan terbaru tidak tertimpa.

### Komponen

| Lokasi | Fungsi |
| --- | --- |
| `web/` | React, TypeScript, perbandingan teks, ringkasan, serta penyimpanan mode mandiri |
| `main.go` | Gin API, penyajian dashboard, konfigurasi server dan worker |
| `internal/lab/` | Pembentukan input, orkestrasi, data contoh, evaluasi, koreksi, dan penyimpanan lokal |
| `internal/infra/` | Adapter MySQL, RabbitMQ, Redis |
| `cmd/example/` | Sumber data contoh untuk build file mandiri |
| `scripts/smoke.mjs` | Pengujian melalui HTTP ke server yang sedang berjalan |

Di mode stack, satu proses Go mengoordinasikan dua worker. Setiap pesan RabbitMQ membawa ID pasangan, cabang, dan tahap. Setelah PM selesai, kedua jalur bisa diproses paralel. Hasil setiap tahap ditulis sebagai satu snapshot pasangan di tabel MySQL `driftlab_runs`. Redis menyimpan status dan revisi sementara untuk polling. Jika cache kosong, server membaca MySQL.

Jalankan **satu instance aplikasi** per database dan antrean. Server melanjutkan tahap yang belum selesai setelah restart. Panggilan AI yang terputus sebelum hasil disimpan bisa terulang.

### API

| Metode | Path | Kegunaan |
| --- | --- | --- |
| GET | `/api/config` | Status ketersediaan AI dan nama model |
| GET | `/api/runs` | Riwayat pasangan |
| POST | `/api/runs` | Membuat pasangan dengan `{"mode":"demo"}` atau `{"mode":"live"}` |
| GET | `/api/runs/contoh` | Contoh bawaan |
| GET | `/api/runs/{id}` | Seluruh input, hasil, dan anotasi |
| GET | `/api/runs/{id}/progress` | Status serta revisi terbaru |
| PATCH | `/api/runs/{id}/review` | Menyimpan koreksi atau memulihkan penilaian awal |

Nomor tahap dalam JSON dimulai dari 0 untuk PM. Nomor kalimat dimulai dari 1. Nilai 0 pada nomor kalimat berarti tidak ada kutipan. Lihat `scripts/smoke.mjs` untuk contoh payload koreksi dengan nomor revisi.

## Mengembangkan dan menguji

Gunakan Go 1.25 dan Node.js 24. Setelah mengubah antarmuka atau data contoh, bangun ulang `Demo.html` dan mulai ulang server Go.

```sh
npm ci
npm run build
npm test
go test ./...
go vet ./...
```

Dengan server aktif, jalankan `npm run test:api`. Pengujian ini membuat satu pasangan demo baru di riwayat, menguji koreksi, dan memulihkan penilaian awal. Atur `DRIFTLAB_TEST_URL` bila server memakai alamat lain. Pengujian unit adapter AI menggunakan server HTTP tiruan sehingga tidak memerlukan API key.

## Ruang lingkup dan lisensi

MVP ini menggunakan satu brief bahasa Indonesia dan empat peran tetap. Lihat [rancangan dan naskah demo](../Rancangan-MVP-dan-Demo.md) untuk konteks desain.

Kode proyek menggunakan [lisensi MIT](../LICENSE). Pemberitahuan lisensi untuk dependensi yang dibundel ikut disertakan di dalam `Demo.html`.
