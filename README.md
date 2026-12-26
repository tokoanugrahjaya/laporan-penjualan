# ANUGRAH JAYA – Sistem Informasi Laporan Penjualan

Spreadsheet online untuk Bandung, Cikoneng, dan Tasikmalaya. Next.js + PostgreSQL (Supabase).

## Menjalankan
1. Buat database PostgreSQL (Supabase: **Connect > Transaction pooler**, port 6543).
2. Isi `DATABASE_URL` dan `SETUP_KEY` (minimal 12 karakter) di Vercel, atau di `.env.local` untuk komputer sendiri. Contoh ada di `.env.example`.
3. Deploy, atau di komputer: `npm install`, `npm run dev`, buka http://localhost:3000
4. Buka situsnya, isi kunci setup, lalu buat akun admin pertama. Tabel dibuat otomatis. Setelah admin ada, halaman setup tertutup.
5. Atur **Modal per Kg** lewat tombol Modal, lalu tambah pengguna lewat menu akun.

Uji rumus: `npm test` (membandingkan hasil dengan angka buku Excel).

## Peta kode
| Bagian | Isi |
|---|---|
| `src/lib/rumus.ts` | Semua rumus, kolom, format, dan rekap. Ubah perhitungan hanya di sini. |
| `src/lib/gudang.ts` | Simpan otomatis, antrean offline, undo/redo, sinkron antar pengguna |
| `src/components/Lembar.tsx` | Grid spreadsheet |
| `src/server/` | Skema database, login, simpan data, cadangan, Excel/PDF |
| `src/app/api/` | Alamat API |

## Aturan data
- Yang disimpan hanya sel isian. Fee, TTL Fee, Hari, No, Kg, Stok Akhir, Harga Jual, Sisa Sekarang, dan Total Sisa selalu dihitung.
- Stok Awal mengikuti Stok Akhir baris di atasnya, kecuali diketik manual.
- Md tersimpan di setiap baris, jadi perubahan modal tidak mengubah transaksi lama kecuali admin memintanya.
- Total piutang diambil dari posisi terakhir tiap pelanggan. Sisa Nota Lama kosong berarti belum diisi, sehingga hutang sebelumnya tetap dihitung; isi 0 bila lunas.
- Setiap kiriman punya id unik dan hanya diterapkan sekali, sehingga kirim ulang setelah koneksi putus tidak menggandakan data.

- Transfer dan cek/giro di cabang harus disetujui admin pusat (tab Persetujuan). Persetujuan berlaku untuk nominal yang dicek; bila nominal berubah, statusnya kembali menunggu. Rumus sisa tidak bergantung pada status ini.

## Peran
Kolom berjudul kuning diisi pengguna, kolom navy terisi otomatis. Kolom Aksi mencetak kuitansi (3 per A4, dengan barcode) dan menghapus baris.

Admin pusat: semua akses, modal, pengguna, cadangan, persetujuan dana. Operator: isi dan ubah cabang yang diizinkan. Pengamat: hanya melihat.
