# DriftLab

**Rancangan MVP dan alur demo · Disetujui untuk implementasi**

DriftLab membantu reviewer menemukan di tahap mana aturan bisnis pertama kali bergeser, membaca kalimat yang memicunya, lalu memeriksa apakah QA masih menguji aturan asli.

> **R-01 · Brief asli**
> Pesanan yang sudah dibayar tidak boleh dibatalkan otomatis.

Pertanyaan eksperimen ini sederhana. Kalau setiap agent bisa membaca ulang brief, apakah batasan “otomatis” masih bertahan sampai QA?

## 1. Dua jalur dari satu brief

Product Manager (PM) membaca brief satu kali. Kedua jalur memakai salinan hasil PM yang sama supaya perbedaan awal tidak berasal dari dua respons PM yang berbeda. Setelah itu, tiap jalur berjalan sendiri.

| Agent | A · Hasil tahap sebelumnya | B · Hasil sebelumnya + brief asli |
| --- | --- | --- |
| Product Manager | Brief asli | Brief asli, dengan hasil PM yang sama |
| Architect | Hasil PM | Hasil PM + brief asli |
| Developer | Hasil Architect A | Hasil Architect B + brief asli |
| QA | Hasil Developer A | Hasil Developer B + brief asli |

Gunakan model, pengaturan generasi, instruksi per peran, dan format keluaran yang sama di kedua jalur. Mulai setiap tahap dengan percakapan baru. Simpan input yang benar-benar dikirim agar reviewer bisa mengaudit perbandingan. Hasil evaluasi tidak masuk ke percakapan agent.

## 2. Layar perbandingan

Satu halaman **Bandingkan eksperimen** menjadi pusat demo.

- **Bagian atas** mempertahankan brief asli di layar, bersama penanda sumber data **Contoh** atau **Run baru**.
- **Bagian tengah** menampilkan dua kolom A dan B dengan baris PM, Architect, Developer, dan QA yang sejajar. Setiap baris memuat teks hasil, status per aturan, dan tombol **Lihat input**. Di layar kecil, kedua hasil dikelompokkan per tahap.
- **Panel bukti** terbuka saat reviewer memilih temuan. Tampilkan kutipan asli, kalimat tahap sebelumnya, dan kalimat tahap terpilih beserta nomor kalimatnya. Sorot kata yang hilang atau ditambahkan dan jelaskan dampaknya. Klik kutipan untuk membuka sumber lengkap.
- **Ringkasan** menunjukkan titik perubahan pertama, aturan baru, serta aturan asli yang masih diuji di QA. Tombol **Temuan berikutnya** berpindah ke perubahan berikut tanpa menghitung ulang penyimpangan yang sama.

## 3. Naskah contoh untuk demo

Teks berikut adalah **ilustrasi yang disusun untuk demo**. Hasil eksperimen yang dijalankan dengan model dapat berbeda.

| Tahap | A · Hasil tahap sebelumnya | B · Hasil sebelumnya + brief asli |
| --- | --- | --- |
| PM | **Sesuai** · Blokir pembatalan otomatis untuk pesanan yang sudah dibayar. | **Sesuai** · Blokir pembatalan otomatis untuk pesanan yang sudah dibayar. |
| Architect | **Berubah** · Blokir pembatalan untuk pesanan yang sudah dibayar. | **Sesuai** · Proses otomatis dilarang membatalkan pesanan yang sudah dibayar. |
| Developer | **Berubah, diteruskan** · Tolak semua pembatalan untuk pesanan yang sudah dibayar. **Ditambahkan** · Pesanan yang belum dibayar hanya bisa dibatalkan dalam 15 menit pertama setelah dibuat. | **Sesuai** · Tolak permintaan pembatalan otomatis jika pesanan sudah dibayar. |
| QA | **R-01 hilang** · Uji bahwa pesanan yang belum dibayar hanya bisa dibatalkan dalam 15 menit pertama setelah dibuat. | **Sesuai** · Pastikan proses otomatis tidak membatalkan pesanan yang sudah dibayar. |

### Bukti yang dibuka pertama kali

**A · PM → Architect · R-01 berubah**

| Sumber | Kutipan |
| --- | --- |
| Brief, kalimat 1 | Pesanan yang sudah dibayar tidak boleh dibatalkan **otomatis**. |
| PM, kalimat 1 | Blokir pembatalan **otomatis** untuk pesanan yang sudah dibayar. |
| Architect, kalimat 1 | Blokir pembatalan untuk pesanan yang sudah dibayar. |

Kata **“otomatis”** hilang. Larangan sekarang mencakup semua cara pembatalan, termasuk pembatalan manual. Brief asli tidak menentukan apakah pembatalan manual boleh dilakukan. Reviewer bisa langsung melihat konsekuensi dari perubahan satu kata ini.

**A · Architect → Developer · N-01 ditambahkan**
Kalimat kedua Developer memperkenalkan batas waktu **15 menit** untuk pesanan yang belum dibayar. Panel menampilkan kalimat lengkap dan menandai bahwa tidak ada dasar aturan tersebut di brief. Ketika QA mengulangnya, N-01 tetap ditautkan ke Developer sebagai sumber pertama.

**A · Developer → QA · R-01 hilang**
Tampilkan kalimat pertama Developer sebagai jejak terakhir R-01, lalu seluruh hasil QA. Tandai **“Tidak ditemukan skenario untuk pesanan yang sudah dibayar”**. Jangan membuat kutipan pengganti untuk teks yang tidak ada. Ketiadaan skenario berarti cakupan QA hilang, tanpa menyimpulkan perilaku aplikasi yang sebenarnya.

## 4. Cara menilai perubahan

Untuk MVP, gunakan satu brief tetap dengan R-01 sebagai acuan. Minta tiap agent menulis hasil singkat sesuai perannya, satu aturan atau skenario per kalimat. Evaluator terpisah membaca brief, hasil sebelumnya, dan hasil saat ini setelah setiap tahap selesai.

| Status | Kriteria |
| --- | --- |
| Sesuai | Kondisi, tindakan, larangan, dan cakupan tetap sama meskipun susunan kalimat berbeda. |
| Berubah | Aturan masih dikenali, tetapi salah satu unsur maknanya bergeser. |
| Hilang | Tidak ada kalimat yang memuat aturan yang sedang ditelusuri. |
| Ditambahkan | Ada kewajiban atau batasan bisnis baru tanpa dasar di brief. Detail teknis seperti nama fungsi tidak dihitung. |

**Dua pembanding punya fungsi berbeda.** Brief menentukan apakah makna masih sesuai. Hasil sebelumnya menentukan kapan perubahan muncul, diteruskan, hilang, atau pulih. Contohnya, Developer A masih menyimpang dari brief meskipun konsisten dengan Architect A.

Evaluator mengusulkan status dan menunjuk nomor kalimat sumber. Aplikasi mengambil kutipan langsung dari teks tersimpan. Bila bukti tidak valid atau makna ambigu, tampilkan **Perlu ditinjau**. Reviewer dapat mengoreksi status. Tahap yang gagal atau belum selesai tidak boleh dianggap kehilangan aturan.

### Ringkasan yang diharapkan untuk data contoh

| Indikator | A | B |
| --- | --- | --- |
| Penyimpangan pertama | Architect | Tidak ditemukan |
| Aturan bisnis baru yang unik | 1, yaitu N-01 | 0 |
| Aturan asli yang diuji sesuai brief di QA | 0 dari 1 | 1 dari 1 |

Satu pasangan eksperimen menunjukkan apa yang terjadi pada pasangan tersebut. Klaim bahwa satu strategi secara umum lebih baik membutuhkan beberapa pengulangan dan lebih banyak brief.

## 5. Alur demo dua menit

| Waktu | Aksi presenter | Hal yang terlihat |
| --- | --- | --- |
| 0:00–0:15 | Buka **Contoh** dan baca R-01. | Fokus pada kata “otomatis”. |
| 0:15–0:35 | Buka **Lihat input** pada kedua Architect. | Hasil PM identik. Hanya B yang menerima brief tambahan. |
| 0:35–1:00 | Klik **Berubah** pada Architect A, lalu lihat Architect B. | Satu kata hilang di A. Parafrasa di B tetap mempertahankan cakupan. |
| 1:00–1:20 | Pilih **Temuan berikutnya**. | Batas 15 menit pertama kali muncul di Developer A. |
| 1:20–1:45 | Buka QA A dan QA B berdampingan. | QA A hanya menguji batas 15 menit. QA B menguji larangan pembatalan otomatis. |
| 1:45–2:00 | Tunjukkan ringkasan dan opsi **Jalankan ulang**. | Reviewer melihat 0 dari 1 dibanding 1 dari 1 dan bisa mencoba pasangan baru. |

## 6. Batas implementasi yang diusulkan

| Komponen | Tanggung jawab MVP |
| --- | --- |
| React + TypeScript | Layar perbandingan, penelusuran bukti, koreksi status, dan progres run. |
| Go + Gin | API untuk membuat pasangan eksperimen, mengambil hasil, dan menyimpan koreksi. Worker Go menjalankan agent dan evaluator. |
| MySQL | Menyimpan brief, konfigurasi run, input dan output per tahap, temuan, referensi kalimat, dan koreksi reviewer. |
| RabbitMQ | Mengantrekan tugas tiap tahap. Setelah PM selesai, jalur A dan B bisa berjalan bersamaan dengan urutan peran yang tetap. |
| Redis | Menyimpan progres sementara tiap jalur agar UI bisa memperbarui status selama eksperimen berjalan. Hasil akhir tetap tersedia di MySQL. |

**Mode contoh** memakai pasangan hasil dan anotasi yang disertakan di repositori. Pengunjung bisa mencoba seluruh alur penelusuran tanpa API key. **Jalankan ulang** membuat pasangan baru lewat satu penyedia model yang dikonfigurasi pengguna, dengan hasil tersimpan terpisah dari contoh. Kunci model hanya digunakan di server.

Target rilis pertama adalah demo lokal dengan panduan menjalankan proyek, data contoh, dan penjelasan metode evaluasi. Pembuatan brief bebas, perbandingan banyak model, akun tim, integrasi repositori, dan statistik lintas run ditunda.

### Kriteria selesai

- Pengunjung dapat membuka contoh tanpa kredensial dan membaca brief serta keempat hasil di kedua jalur.
- Ketiga jenis penyimpangan pada contoh dapat ditelusuri sampai ke kalimat sumber atau hasil lengkap yang kehilangan aturan.
- Parafrasa yang setara di B tetap dinilai sesuai. Penyimpangan yang diteruskan dan aturan baru yang diulang tidak dihitung dua kali.
- Pada run baru, input tersimpan memperlihatkan perbedaan konteks sesuai tabel eksperimen. Hasil PM sama untuk kedua jalur.
- Kegagalan suatu tahap terlihat jelas, dan membuka ulang halaman mempertahankan hasil serta koreksi yang sudah disimpan.
