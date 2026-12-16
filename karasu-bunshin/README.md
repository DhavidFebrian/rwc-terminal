# Karasu Bunshin no Meeting (Demo Kamera & Google Meet)

Program efek kamera ala **Itachi Uchiha — Karasu Bunshin no Jutsu** (menghilang dan muncul kembali dengan ledakan burung gagak + asap hitam) menggunakan Python, OpenCV, dan MediaPipe.

## 1. Demo di Kamera Biasa (Sekarang)
Jalankan:
```bat
run_demo.bat
```
Atau lewat terminal:
```powershell
cd "c:\Users\dhavi\Documents\RWC Terminal\karasu-bunshin"
.venv\Scripts\python.exe main.py
```

### Langkah Mencoba:
1. Saat kamera sudah terbuka, tekan **`B`** (ada hitung mundur 3 detik) lalu **minggir sebentar dari kamera** agar program merekam *background* ruangan kosong yang bersih.
   - Atau tekan **`N`** kalau ruangan sudah kosong untuk rekam instan tanpa hitung mundur.
2. Kembali duduk di depan kamera.
3. Satukan kedua telapak tangan / jari di depan dada atau dagu (**Naruto Hand Seal**) dan tahan ~0.5 detik:
   - Seketika burung gagak dan asap hitam akan meledak keluar dan kamu menghilang dari layar!
   - Ulangi gestur yang sama saat menghilang untuk muncul kembali di tengah kerumunan gagak.

### Kontrol Keyboard
- **`B`** : Rekam background kosong (hitung mundur 3 detik, lalu tersimpan ke `bg_plate.png`)
- **`N`** : Rekam background kosong instan (tanpa hitung mundur)
- **`V`** atau **`Space`** : Trigger manual Menghilang / Muncul Kembali
- **`G`** : Nyalakan / matikan deteksi gestur tangan otomatis
- **`H`** : Sembunyikan / tampilkan HUD overlay di preview
- **`D`** : Tampilkan debug pose & mask segmentasi
- **`C`** : Ganti index kamera (jika punya lebih dari 1 webcam)
- **`Q`** atau **`Esc`** : Keluar

---

## 2. Pakai di Google Meet (Nanti)
Untuk mengirim hasil kamera ke Google Meet, program memakai **OBS Virtual Camera** (tampilan di Meet bersih tanpa tulisan HUD/debug):
1. Install **OBS Studio** (gratis di https://obsproject.com/).
2. Buka OBS sekali saja supaya driver *OBS Virtual Camera* terdaftar di Windows (bisa klik *Start Virtual Camera* lalu *Stop*, lalu tutup OBS).
3. Jalankan `run_meet.bat` (atau `main.py --virtual-cam`).
4. Di Google Meet → **Settings → Video → Camera** → pilih **`OBS Virtual Camera`**.
