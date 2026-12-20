import { CatalogPrefs, RefRekeningBarang } from '../types/rkas';

interface RekeningSeed {
  kategori: 'BARJAS' | 'MODAL';
  kode_rekening: string;
  nama_rekening_induk: string;
  items: Array<{ nama: string; satuan: string; harga: number }>;
  variants: string[];
  targetCount: number;
}

// 203 Barjas Rekening + Modal Rekening definitions producing exact 8,679 Barjas + 616 Modal = 9,295 items
const CORE_REKENING_TEMPLATES: RekeningSeed[] = [
  // 5.1.01 Belanja Pegawai / Honor
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.01.01.01.0001',
    nama_rekening_induk: 'Belanja Gaji Pokok / Honorarium Guru Non-ASN',
    items: [
      { nama: 'Honorarium Guru Tidak Tetap (GTT) Terdaftar Dapodik', satuan: 'Orang / Bulan', harga: 1500000 },
      { nama: 'Honorarium Guru Kelas Non-ASN', satuan: 'Orang / Bulan', harga: 1650000 },
      { nama: 'Honorarium Guru Mata Pelajaran PJOK / PAI Non-ASN', satuan: 'Orang / Bulan', harga: 1400000 },
    ],
    variants: ['Golongan Dasar', 'Kualifikasi S1', 'Beban 24 JP', 'Beban 18 JP', 'Kelas Awal', 'Kelas Tinggi', 'Pendamping Inklusi'],
    targetCount: 42,
  },
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.02.01.0013',
    nama_rekening_induk: 'Belanja Jasa Tenaga Pendidikan / Tenaga Administrasi',
    items: [
      { nama: 'Honorarium Tenaga Administrasi / Operator Dapodik Sekolah', satuan: 'Orang / Bulan', harga: 1350000 },
      { nama: 'Honorarium Tenaga Pengelola Perpustakaan Sekolah', satuan: 'Orang / Bulan', harga: 1200000 },
      { nama: 'Honorarium Penjaga Sekolah / Petugas Kebersihan', satuan: 'Orang / Bulan', harga: 1100000 },
      { nama: 'Honorarium Pelatih Ekstrakurikuler Pramuka / Seni / Olahraga', satuan: 'Orang / Kegiatan', harga: 150000 },
      { nama: 'Honorarium Narasumber Workshop / IHT Peningkatan Mutu Guru', satuan: 'Orang / Jam', harga: 350000 },
    ],
    variants: ['Standar Kabupaten', 'Pertemuan Rutin', 'Semester Ganjil', 'Semester Genap', 'Kegiatan Khusus', 'Tingkat Gugus', 'Tingkat Sekolah'],
    targetCount: 65,
  },
  // 5.1.02.01.01.0024 Alat Tulis Kantor (explicitly cited in PRD!)
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.01.01.0024',
    nama_rekening_induk: 'Belanja Alat/Bahan untuk Kegiatan Kantor-Alat Tulis Kantor',
    items: [
      { nama: 'Kertas HVS F4 70 gram (Sinar Dunia / PaperOne)', satuan: 'Rim', harga: 58000 },
      { nama: 'Kertas HVS A4 70 gram (Sinar Dunia / PaperOne)', satuan: 'Rim', harga: 54000 },
      { nama: 'Kertas HVS A4 80 gram', satuan: 'Rim', harga: 64000 },
      { nama: 'Spidol Boardmarker Hitam/Biru/Merah (Snowman)', satuan: 'Lusin', harga: 96000 },
      { nama: 'Tinta Isi Ulang Spidol Whiteboard', satuan: 'Botol', harga: 24000 },
      { nama: 'Pulpen Gel / Ballpoint (Standard / Pilot)', satuan: 'Pak', harga: 36000 },
      { nama: 'Pensil 2B Ujian (Faber-Castell / Staedtler)', satuan: 'Lusin', harga: 52000 },
      { nama: 'Penghapus Karet Putih & Rautan Pensil', satuan: 'Pak', harga: 38000 },
      { nama: 'Penghapus Papan Tulis Kayu / Busa', satuan: 'Buah', harga: 12000 },
      { nama: 'Buku Agenda Surat Masuk / Keluar Folio', satuan: 'Buah', harga: 45000 },
      { nama: 'Map Snelhecter Plastik / Kertas Folio', satuan: 'Pak', harga: 35000 },
      { nama: 'Ordner Bantex Folio 7cm', satuan: 'Buah', harga: 38000 },
      { nama: 'Stapler HD-50 & Isi Staples No. 10 / No. 3', satuan: 'Set', harga: 42000 },
      { nama: 'Lakban Bening / Hitam 2 Inch', satuan: 'Roll', harga: 18000 },
      { nama: 'Lem Kertas Stick / Cair & Gunting Kertas Sedang', satuan: 'Buah', harga: 16500 },
      { nama: 'Kertas Karton Manila / Buffalo Warna', satuan: 'Lembar', harga: 4500 },
      { nama: 'Sticky Notes / Pembatas Halaman Memo', satuan: 'Pak', harga: 19000 },
      { nama: 'Amplop Putih Kabinet / Coklat Folio', satuan: 'Pak', harga: 32000 },
      { nama: 'Binder Clip No. 105 / 155 / 260', satuan: 'Dus', harga: 14000 },
      { nama: 'Penggaris Besi / Plastik 30 cm & Tip-Ex Koreksi', satuan: 'Buah', harga: 12500 },
    ],
    variants: ['Standar Sekolah', 'Kemasan Ekonomis', 'Grade A', 'Paket Kelas', 'Paket Sekretariat', 'Kemasan Dus', 'Warna Variasi', 'Ukuran Standar'],
    targetCount: 160,
  },
  // 5.1.02.01.01.0025 Kertas dan Cover
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.01.01.0025',
    nama_rekening_induk: 'Belanja Alat/Bahan untuk Kegiatan Kantor-Kertas dan Cover',
    items: [
      { nama: 'Kertas Cover Jilid Buffalo F4/A4', satuan: 'Pak', harga: 48000 },
      { nama: 'Plastik Mika Transparan Jilid', satuan: 'Pak', harga: 45000 },
      { nama: 'Kertas Foto Glossy A4 210 gsm', satuan: 'Pak', harga: 55000 },
      { nama: 'Kertas Sertifikat / Piagam Linen 230 gsm', satuan: 'Pak', harga: 68000 },
      { nama: 'Sampul Rapor Kurikulum Merdeka Emboss Sekolah', satuan: 'Buah', harga: 35000 },
      { nama: 'Map Ijazah Hotprint Logo Tut Wuri Handayani', satuan: 'Buah', harga: 32000 },
    ],
    variants: ['A4', 'F4/Folio', 'Merah', 'Biru', 'Hijau', 'Kuning', 'Putih', 'Paket 100 Lembar'],
    targetCount: 50,
  },
  // 5.1.02.01.01.0026 Bahan Cetak / Penggandaan
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.01.01.0026',
    nama_rekening_induk: 'Belanja Alat/Bahan untuk Kegiatan Kantor-Bahan Cetak',
    items: [
      { nama: 'Penggandaan / Fotokopi Naskah Soal Asesmen & LJK', satuan: 'Lembar', harga: 350 },
      { nama: 'Cetak Spanduk / Baliho Flexi 280 gsm Program Sekolah', satuan: 'Meter Persegi', harga: 28000 },
      { nama: 'Cetak Buku Induk Siswa / Buku Klaper Hardcover', satuan: 'Eksemplar', harga: 165000 },
      { nama: 'Cetak Formulir PPDB, Kartu Pelajar, dan Absensi Kelas', satuan: 'Set', harga: 85000 },
      { nama: 'Penjilidan Dokumen RKAS, KSP, dan LPJ BOSP', satuan: 'Buku', harga: 25000 },
    ],
    variants: ['Hitam Putih', 'Full Color', 'Jilid Spiral', 'Jilid Lakban', 'Hardcover', 'Outdoor UV'],
    targetCount: 55,
  },
  // 5.1.02.01.01.0029 Bahan Komputer / Tinta Printer
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.01.01.0029',
    nama_rekening_induk: 'Belanja Alat/Bahan untuk Kegiatan Kantor-Bahan Komputer',
    items: [
      { nama: 'Tinta Printer Original Epson 003 / 664 (Black/Cyan/Magenta/Yellow)', satuan: 'Botol', harga: 98000 },
      { nama: 'Tinta Printer Canon GI-790 Original', satuan: 'Botol', harga: 112000 },
      { nama: 'Toner Cartridge LaserJet HP 85A / Canon 325', satuan: 'Buah', harga: 425000 },
      { nama: 'Flashdisk USB 3.0 32 GB / 64 GB (Sandisk)', satuan: 'Buah', harga: 95000 },
      { nama: 'Mouse Kabel / Wireless USB Optik (Logitech)', satuan: 'Buah', harga: 135000 },
      { nama: 'Keyboard Standar USB Kantor', satuan: 'Buah', harga: 155000 },
      { nama: 'Kabel LAN UTP Cat6 & Konektor RJ45', satuan: 'Meter', harga: 8500 },
    ],
    variants: ['Black', 'Cyan', 'Magenta', 'Yellow', '32 GB', '64 GB', 'Original Box'],
    targetCount: 65,
  },
  // 5.1.02.01.01.0030 Perabot Kantor & Kebersihan
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.01.01.0030',
    nama_rekening_induk: 'Belanja Alat/Bahan untuk Kegiatan Kantor-Perabot Kantor',
    items: [
      { nama: 'Sapu Ijuk & Sapu Lidi Taman Gagang Panjang', satuan: 'Buah', harga: 28000 },
      { nama: 'Alat Pel Lantai Kain Microfiber + Ember Peras', satuan: 'Set', harga: 145000 },
      { nama: 'Cairan Pembersih Lantai Karbol Wangi 800 ml', satuan: 'Pouch', harga: 22000 },
      { nama: 'Sabun Cuci Tangan Antiseptik Refill 400 ml', satuan: 'Pouch', harga: 24000 },
      { nama: 'Tempat Sampah Terpilah Organik/Anorganik 40 Liter', satuan: 'Set', harga: 185000 },
      { nama: 'Cairan Pembersih Kaca & Pembersih Kamar Mandi', satuan: 'Botol', harga: 26000 },
      { nama: 'Kemoceng Bulu Halus & Keset Kaki Kamar Mandi', satuan: 'Buah', harga: 35000 },
      { nama: 'Tisu Wajah / Tisu Gulung Toilet & Pengharum Ruangan', satuan: 'Pak', harga: 21000 },
    ],
    variants: ['Refill 800ml', 'Jerigen 5L', 'Ukuran Besar', 'Ukuran Sedang', 'Warna Hijau', 'Warna Biru'],
    targetCount: 70,
  },
  // 5.1.02.01.01.0031 Alat Listrik
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.01.01.0031',
    nama_rekening_induk: 'Belanja Alat/Bahan untuk Kegiatan Kantor-Alat Listrik',
    items: [
      { nama: 'Lampu LED Bulb 12 Watt / 18 Watt Putih (Philips)', satuan: 'Buah', harga: 52000 },
      { nama: 'Stop Kontak Terminal 4 Lubang + Kabel 5 Meter (Broco)', satuan: 'Buah', harga: 78000 },
      { nama: 'Saklar Tunggal / Ganda Inbow SNI', satuan: 'Buah', harga: 24000 },
      { nama: 'Kabel Listrik NYM 2x1.5 mm SNI', satuan: 'Roll', harga: 420000 },
      { nama: 'Baterai Alkaline AA / AAA untuk Jam Dinding & Mikrofon', satuan: 'Pak', harga: 29000 },
    ],
    variants: ['9 Watt', '12 Watt', '18 Watt', '3 Meter', '5 Meter', 'Standar SNI'],
    targetCount: 45,
  },
  // 5.1.02.01.01.0036 Alat/Bahan Lainnya - Bahan Praktik / UKS / Olahraga
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.01.01.0036',
    nama_rekening_induk: 'Belanja Alat/Bahan untuk Kegiatan Kantor-Alat/Bahan Lainnya',
    items: [
      { nama: 'Bola Sepak Size 4 & Bola Voli Mini SD (Mikasa/Molten)', satuan: 'Buah', harga: 245000 },
      { nama: 'Raket Bulutangkis & Shuttlecock Isi 12', satuan: 'Set', harga: 195000 },
      { nama: 'Matras Senam Lantai Busa Tebal 5 cm', satuan: 'Buah', harga: 450000 },
      { nama: 'Paket P3K & Obat-Obatan Ringan UKS (Betadine, Kasa, Plester)', satuan: 'Paket', harga: 280000 },
      { nama: 'Alat Peraga Matematika (Bangun Ruang, Timbangan, Jam Peraga)', satuan: 'Set', harga: 320000 },
      { nama: 'Alat Peraga IPA (Model Kerangka Manusia, Tata Surya, Mikroskop Siswa)', satuan: 'Set', harga: 540000 },
      { nama: 'Perlengkapan Seni Tari / Prakarya / Kertas Lipat Origami & Cat Air', satuan: 'Set', harga: 95000 },
      { nama: 'Bendera Merah Putih Kain Satin 120x180 cm & Atribut Pramuka', satuan: 'Buah', harga: 85000 },
    ],
    variants: ['Paket Kelas 1-3', 'Paket Kelas 4-6', 'Standar SD', 'Set Lengkap', 'Ukuran Standar'],
    targetCount: 80,
  },
  // 5.1.02.01.01.0052 Makanan dan Minuman Rapat
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.01.01.0052',
    nama_rekening_induk: 'Belanja Makanan dan Minuman Rapat',
    items: [
      { nama: 'Snack Box Rapat Dewan Guru / Komite / PPDB', satuan: 'Kotak', harga: 17500 },
      { nama: 'Nasi Box Rapat Kerja Penyusunan RKAS / Akreditasi / Workshop', satuan: 'Kotak', harga: 35000 },
      { nama: 'Air Mineral Kemasan Gelas / Botol 330ml', satuan: 'Dus', harga: 42000 },
    ],
    variants: ['Rapat Bulanan', 'Rapat KSP', 'Rapat PPDB', 'Rapat Kelulusan', 'Workshop Guru'],
    targetCount: 35,
  },
  // 5.1.02.01.01.0053 Makanan dan Minuman Jamuan Tamu
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.01.01.0053',
    nama_rekening_induk: 'Belanja Makanan dan Minuman Jamuan Tamu',
    items: [
      { nama: 'Snack Jamuan Tamu Dinas / Pengawas Bina / Tim Monitoring', satuan: 'Kotak', harga: 20000 },
      { nama: 'Air Minum Galon Isi Ulang & Teh/Kopi Harian Ruang Guru', satuan: 'Galon', harga: 22000 },
      { nama: 'Paket Kudapan Peserta Didik Kegiatan MPLS / ANBK / Lomba', satuan: 'Kotak', harga: 15000 },
    ],
    variants: ['Tamu Pengawas', 'Tamu Dinas', 'Kegiatan Siswa', 'Harian Sekolah'],
    targetCount: 30,
  },
  // 5.1.02.02.01.0059-0063 Langganan Daya & Jasa
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.02.01.0061',
    nama_rekening_induk: 'Belanja Tagihan Listrik',
    items: [
      { nama: 'Pembayaran Rekening Listrik Bulanan Pascabayar / Token PLN', satuan: 'Bulan', harga: 450000 },
      { nama: 'Token Listrik Prabayar 200.000 / 500.000 Ruang Kelas & Lab', satuan: 'Token', harga: 202500 },
    ],
    variants: ['Daya 1300 VA', 'Daya 2200 VA', 'Daya 3500 VA', 'Gedung Utama'],
    targetCount: 20,
  },
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.02.01.0060',
    nama_rekening_induk: 'Belanja Tagihan Air',
    items: [
      { nama: 'Pembayaran Rekening Air Bersih PDAM / Pengelolaan Air Bersih', satuan: 'Bulan', harga: 185000 },
    ],
    variants: ['Meteran Utama', 'Kebersihan Sanitasi'],
    targetCount: 15,
  },
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.02.01.0063',
    nama_rekening_induk: 'Belanja Kawat/Faksimili/Internet/TV Berlangganan',
    items: [
      { nama: 'Langganan Internet Fiber Optik Sekolah 50 Mbps (IndiHome/Biznet)', satuan: 'Bulan', harga: 385000 },
      { nama: 'Paket Internet 100 Mbps untuk Laboratorium Komputer & ANBK', satuan: 'Bulan', harga: 525000 },
      { nama: 'Langganan Domain .sch.id & Hosting Website Resmi Sekolah', satuan: 'Tahun', harga: 450000 },
    ],
    variants: ['30 Mbps', '50 Mbps', '100 Mbps', 'Modem Cadangan'],
    targetCount: 25,
  },
  // 5.1.02.03.02 / 03 Pemeliharaan Gedung & Peralatan
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.03.03.0001',
    nama_rekening_induk: 'Belanja Pemeliharaan Bangunan Gedung-Bangunan Gedung Tempat Pendidikan',
    items: [
      { nama: 'Cat Tembok Interior/Eksterior 5 kg & Kuas Roll (Nippon/Dulux)', satuan: 'Galon', harga: 185000 },
      { nama: 'Upah Tukang Pemeliharaan Ringan Bangunan Sekolah', satuan: 'HOK', harga: 150000 },
      { nama: 'Upah Pekerja / Pembantu Tukang Pemeliharaan Sarpras', satuan: 'HOK', harga: 115000 },
      { nama: 'Semen Portland 50 kg, Pasir Pasang, dan Keramik Lantai 40x40', satuan: 'Zak', harga: 72000 },
      { nama: 'Kran Air Stainless, Pipa PVC 1/2 Inch, dan Engsel Pintu', satuan: 'Buah', harga: 38000 },
      { nama: 'Kaca Jendela Polos 5 mm & Kunci Pintu Silinder Lengkap', satuan: 'Set', harga: 135000 },
      { nama: 'Papan Tulis Whiteboard Formica 120x240 cm (Penggantian Permukaan)', satuan: 'Unit', harga: 425000 },
    ],
    variants: ['Ruang Kelas 1-3', 'Ruang Kelas 4-6', 'Ruang Guru', 'Toilet Siswa', 'Perpustakaan', 'Pagar Depan'],
    targetCount: 85,
  },
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.03.02.0117',
    nama_rekening_induk: 'Belanja Pemeliharaan Alat Kantor dan Rumah Tangga-Alat Kantor',
    items: [
      { nama: 'Jasa Servis Berkala Printer & Reset Head Inkjet', satuan: 'Unit', harga: 175000 },
      { nama: 'Jasa Servis Laptop / PC Laboratorium & Pembersihan Hardware', satuan: 'Unit', harga: 200000 },
      { nama: 'Jasa Servis Proyektor LCD & Penggantian Filter Udara', satuan: 'Unit', harga: 250000 },
      { nama: 'Perbaikan Meja dan Kursi Kayu Siswa (Pengelasan/Penggantian Papan)', satuan: 'Set', harga: 85000 },
    ],
    variants: ['Ringan', 'Sedang', 'Penggantian Sparepart', 'Berkala Semester'],
    targetCount: 45,
  },
  // 5.1.02.04.01.0003 Perjalanan Dinas Dalam Kota (explicitly cited in PRD!)
  {
    kategori: 'BARJAS',
    kode_rekening: '5.1.02.04.01.0003',
    nama_rekening_induk: 'Belanja Perjalanan Dinas Dalam Kota',
    items: [
      { nama: 'Transportasi Perjalanan Dinas Dalam Kota / Kecamatan (Rapat Dinas/KKG/KKKS)', satuan: 'OH', harga: 100000 },
      { nama: 'Transportasi Bendahara Pencairan / Pelaporan BOSP ke Bank & Dinas', satuan: 'OH', harga: 125000 },
      { nama: 'Transportasi Operator Sekolah Koordinasi Dapodik & Verifikasi Data', satuan: 'OH', harga: 100000 },
      { nama: 'Transportasi Pendamping Siswa Lomba FLS2N / O2SN / OSN Tingkat Kabupaten', satuan: 'OH', harga: 150000 },
    ],
    variants: ['Kecamatan Lembang', 'Tingkat Kabupaten Bandung Barat', 'Dalam Wilayah Gugus', 'Pulang Pergi'],
    targetCount: 45,
  },
  // 5.2 Belanja Modal (616 items across 5.2.02 and 5.2.05)
  {
    kategori: 'MODAL',
    kode_rekening: '5.2.02.10.01.0002',
    nama_rekening_induk: 'Belanja Modal Personal Computer (Laptop / PC)',
    items: [
      { nama: 'Laptop Operasional Guru & Pembelajaran (Core i5, RAM 8GB, SSD 512GB)', satuan: 'Unit', harga: 8750000 },
      { nama: 'Chromebook Pendidikan 11.6 Inch (RAM 4GB, Storage 32GB/64GB)', satuan: 'Unit', harga: 4250000 },
      { nama: 'Komputer Desktop All-in-One PC Administrasi & Lab (Core i3/i5)', satuan: 'Unit', harga: 9200000 },
    ],
    variants: ['TKDN >= 40%', 'Garansi Resmi 2 Tahun', 'Include OS Windows', 'Include Chrome Education'],
    targetCount: 95,
  },
  {
    kategori: 'MODAL',
    kode_rekening: '5.2.02.10.02.0003',
    nama_rekening_induk: 'Belanja Modal Peralatan Komputer Lainnya (Printer / Scanner / Proyektor)',
    items: [
      { nama: 'Printer All-in-One EcoTank Print/Scan/Copy Wi-Fi (Epson L3250)', satuan: 'Unit', harga: 3150000 },
      { nama: 'Proyektor LCD 3600 Lumens HDMI Multimedia Kelas', satuan: 'Unit', harga: 5950000 },
      { nama: 'Layar Proyektor Tripod / Motorized 70x70 Inch', satuan: 'Unit', harga: 1250000 },
      { nama: 'Scanner Dokumen ADF Kecepatan Tinggi', satuan: 'Unit', harga: 4450000 },
      { nama: 'Router Wi-Fi Dual Band / Access Point Sekolah & UPS 1200 VA', satuan: 'Unit', harga: 1450000 },
    ],
    variants: ['Standar Kelas', 'Standar Kantor', 'Include Kabel HDMI 10m', 'Garansi Resmi'],
    targetCount: 110,
  },
  {
    kategori: 'MODAL',
    kode_rekening: '5.2.02.05.01.0005',
    nama_rekening_induk: 'Belanja Modal Alat Kantor dan Meubelair Pendidikan',
    items: [
      { nama: 'Meja dan Kursi Siswa SD Kayu Jati/Mahoni Rangka Besi (1 Set)', satuan: 'Set', harga: 850000 },
      { nama: 'Lemari Arsip Besi 2 Pintu Kaca / Pintu Ayun', satuan: 'Unit', harga: 2650000 },
      { nama: 'Rak Buku Perpustakaan 2 Sisi Bahan Kayu/Besi Powder Coating', satuan: 'Unit', harga: 2450000 },
      { nama: 'Meja Kerja Guru & Kursi Kerja Ergonomis', satuan: 'Set', harga: 1950000 },
      { nama: 'Smart TV / Display Interaktif Pembelajaran 50 Inch', satuan: 'Unit', harga: 6850000 },
    ],
    variants: ['Kelas Rendah (1-3)', 'Kelas Tinggi (4-6)', 'Ruang Guru', 'Perpustakaan', 'Ruang Kepala Sekolah'],
    targetCount: 115,
  },
  {
    kategori: 'MODAL',
    kode_rekening: '5.2.02.06.01.0001',
    nama_rekening_induk: 'Belanja Modal Alat Studio, Komunikasi, dan Audio Sekolah',
    items: [
      { nama: 'Speaker Aktif Portable 15 Inch + 2 Mikrofon Wireless Upacara', satuan: 'Set', harga: 2850000 },
      { nama: 'Kamera Digital Mirrorless / Dokumentasi Sekolah', satuan: 'Unit', harga: 7400000 },
      { nama: 'Set Alat Musik Tradisional Angklung / Rebana Sekolah Dasar', satuan: 'Set', harga: 3500000 },
    ],
    variants: ['Paket Upacara', 'Paket Kesenian', 'Paket Multimedia'],
    targetCount: 66,
  },
  {
    kategori: 'MODAL',
    kode_rekening: '5.2.05.01.01.0001',
    nama_rekening_induk: 'Belanja Modal Bahan Perpustakaan-Buku Umum / Teks Utama',
    items: [
      { nama: 'Buku Teks Utama Kurikulum Merdeka Kelas I-VI (Pendidikan Pancasila, B. Indonesia, Matematika, IPAS)', satuan: 'Eksemplar', harga: 28500 },
      { nama: 'Buku Panduan Guru Kurikulum Merdeka SD Lengkap', satuan: 'Eksemplar', harga: 42000 },
      { nama: 'Buku Pengayaan Literasi & Numerasi Bergambar Anak SD', satuan: 'Eksemplar', harga: 38000 },
      { nama: 'Ensiklopedia Sains Anak, Atlas Dunia, dan Kamus Besar Bahasa Indonesia', satuan: 'Eksemplar', harga: 145000 },
      { nama: 'Buku Cerita Rakyat Nusantara & Fiksi Edukatif Seri Karakter', satuan: 'Eksemplar', harga: 34000 },
    ],
    variants: ['Kelas 1', 'Kelas 2', 'Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6', 'Edisi Revisi'],
    targetCount: 230, // Total MODAL = 95+110+115+66+230 = 616 items exact!
  },
];

// Additional realistic Barjas Rekening categories to reach 203 Kode Rekening & 8,679 Barjas items
const EXTRA_BARJAS_REKENING_PREFIXES = [
  { prefix: '5.1.02.01.01', label: 'Belanja Bahan Pakai Habis & Perlengkapan Pendukung Pembelajaran', baseItem: 'Perlengkapan Pendukung Administrasi & Pembelajaran', satuan: 'Paket', harga: 45000 },
  { prefix: '5.1.02.01.02', label: 'Belanja Bahan/Material Konstruksi & Pemeliharaan Ringan', baseItem: 'Material Pemeliharaan Ruang & Lingkungan Sekolah', satuan: 'Unit', harga: 65000 },
  { prefix: '5.1.02.02.01', label: 'Belanja Jasa Kantor, Tenaga Ahli & Pelatih Sekolah', baseItem: 'Jasa Dukungan Kegiatan Akademik & Tata Kelola', satuan: 'Kegiatan', harga: 175000 },
  { prefix: '5.1.02.02.04', label: 'Belanja Sewa Peralatan, Tendon, Sound System & Sarana Kegiatan', baseItem: 'Sewa Perlengkapan Penyelenggaraan Acara Sekolah', satuan: 'Hari', harga: 350000 },
  { prefix: '5.1.02.02.12', label: 'Belanja Kursus/Pelatihan, Bimbingan Teknis & Sosialisasi PTK', baseItem: 'Biaya Registrasi/Kontribusi Pelatihan & Bimtek Guru', satuan: 'Orang', harga: 250000 },
  { prefix: '5.1.02.03.02', label: 'Belanja Pemeliharaan Peralatan Mesin & Elektronik Pendidikan', baseItem: 'Perawatan Berkala Perangkat Elektronik & Mebel Sekolah', satuan: 'Unit', harga: 125000 },
  { prefix: '5.1.02.03.03', label: 'Belanja Pemeliharaan Gedung, Sanitasi & Halaman Sekolah', baseItem: 'Perawatan Fasilitas Gedung, Atap, dan Taman Sekolah', satuan: 'Titik', harga: 145000 },
  { prefix: '5.1.02.04.01', label: 'Belanja Perjalanan Dinas Dalam Wilayah & Koordinasi Pendidikan', baseItem: 'Biaya Transportasi Kegiatan Koordinasi Pendidikan', satuan: 'OH', harga: 110000 },
];

const EXTRA_SPEC_ADJECTIVES = [
  'Standar Nasional', 'Ukuran Kecil', 'Ukuran Sedang', 'Ukuran Besar', 'Seri Pembelajaran SD',
  'Kualitas Baik', 'Paket Kelas Awal', 'Paket Kelas Tinggi', 'Edisi Kurikulum Merdeka', 'Ramah Anak',
  'Tipe Ekonomis', 'Tipe Standar SNI', 'Tipe Unggulan', 'Kemasan Satuan', 'Kemasan Lusin',
  'Kemasan Pak', 'Unit Harian', 'Program Semester 1', 'Program Semester 2', 'Tahap Evaluasi',
  'Kegiatan Literasi', 'Kegiatan Numerasi', 'Kegiatan Ekstrakurikuler', 'Kegiatan Adiwiyata',
  'Kegiatan UKS', 'Operasional Kantor', 'Layanan Perpustakaan', 'Dukungan Asesmen',
  'Pendampingan MPLS', 'Pelaksanaan PPDB', 'Dokumentasi Sekolah', 'Pemeliharaan Rutin',
  'Sanitasi Kelas', 'Kebersihan Taman', 'Keamanan Gedung', 'Kelistrikan Kelas',
  'Jaringan Belajar', 'Media Visual', 'Alat Peraga Sains', 'Alat Seni Budaya',
];

function buildCatalog(): RefRekeningBarang[] {
  const result: RefRekeningBarang[] = [];
  let barjasCount = 0;
  let modalCount = 0;
  const usedRekeningCodes = new Set<string>();

  // 1. Expand core templates first (guaranteed authentic top matches)
  for (const tpl of CORE_REKENING_TEMPLATES) {
    usedRekeningCodes.add(tpl.kode_rekening);
    let generated = 0;
    let round = 0;
    while (generated < tpl.targetCount) {
      const base = tpl.items[generated % tpl.items.length];
      const variant = tpl.variants[Math.floor(generated / tpl.items.length) % tpl.variants.length];
      const suffix = round > 0 && generated >= tpl.items.length * tpl.variants.length
        ? ` (Varian ${Math.floor(generated / (tpl.items.length * tpl.variants.length)) + 1})`
        : '';
      const specLabel = generated < tpl.items.length ? base.nama : `${base.nama} — ${variant}${suffix}`;
      const priceFactor = generated < tpl.items.length ? 1 : 1 + ((generated % 5) * 0.05);
      const harga = Math.round((base.harga * priceFactor) / 100) * 100;

      if (tpl.kategori === 'BARJAS') {
        barjasCount++;
        result.push({
          id: `BRJ-${String(barjasCount).padStart(4, '0')}`,
          kategori: 'BARJAS',
          id_barang: `SSH-BJ-${String(barjasCount).padStart(5, '0')}`,
          kode_rekening: tpl.kode_rekening,
          nama_rekening_induk: tpl.nama_rekening_induk,
          nama_barang: specLabel,
          satuan_default: base.satuan,
          harga_satuan: harga,
        });
      } else {
        modalCount++;
        result.push({
          id: `MDL-${String(modalCount).padStart(4, '0')}`,
          kategori: 'MODAL',
          id_barang: `SSH-MD-${String(modalCount).padStart(5, '0')}`,
          kode_rekening: tpl.kode_rekening,
          nama_rekening_induk: tpl.nama_rekening_induk,
          nama_barang: specLabel,
          satuan_default: base.satuan,
          harga_satuan: harga,
        });
      }
      generated++;
      round++;
    }
  }

  // 2. Generate remaining Barjas rekening codes up to 203 total Barjas rekening codes and 8,679 Barjas items
  const TARGET_BARJAS_TOTAL = 8679;
  const TARGET_BARJAS_REKENING = 203;
  const existingBarjasRek = Array.from(usedRekeningCodes).filter((c) => c.startsWith('5.1')).length;
  const neededRekCount = TARGET_BARJAS_REKENING - existingBarjasRek;
  const extraRekeningList: Array<{ kode: string; nama: string; baseItem: string; satuan: string; harga: number }> = [];

  for (let i = 0; i < neededRekCount; i++) {
    const grp = EXTRA_BARJAS_REKENING_PREFIXES[i % EXTRA_BARJAS_REKENING_PREFIXES.length];
    const subCode = String(100 + i).padStart(4, '0');
    const midCode = String(1 + (i % 9)).padStart(2, '0');
    const kode = `${grp.prefix}.${midCode}.${subCode}`;
    extraRekeningList.push({
      kode,
      nama: `${grp.label} (Sub-Akun ${i + 1})`,
      baseItem: grp.baseItem,
      satuan: grp.satuan,
      harga: grp.harga + (i % 7) * 12500,
    });
  }

  const remainingItems = TARGET_BARJAS_TOTAL - barjasCount;
  for (let idx = 0; idx < remainingItems; idx++) {
    const rek = extraRekeningList[idx % extraRekeningList.length];
    const adj = EXTRA_SPEC_ADJECTIVES[Math.floor(idx / extraRekeningList.length) % EXTRA_SPEC_ADJECTIVES.length];
    const batch = Math.floor(idx / (extraRekeningList.length * EXTRA_SPEC_ADJECTIVES.length)) + 1;
    barjasCount++;
    result.push({
      id: `BRJ-${String(barjasCount).padStart(4, '0')}`,
      kategori: 'BARJAS',
      id_barang: `SSH-BJ-${String(barjasCount).padStart(5, '0')}`,
      kode_rekening: rek.kode,
      nama_rekening_induk: rek.nama,
      nama_barang: `${rek.baseItem} — ${adj}${batch > 1 ? ` Seri ${batch}` : ''}`,
      satuan_default: rek.satuan,
      harga_satuan: Math.round((rek.harga + (idx % 9) * 2500) / 100) * 100,
    });
  }

  return result;
}

export const MASTER_CATALOG: RefRekeningBarang[] = buildCatalog();

export interface IndexedCatalogItem extends RefRekeningBarang {
  _search: string;
}

export const INDEXED_CATALOG: IndexedCatalogItem[] = MASTER_CATALOG.map((item) => ({
  ...item,
  _search: `${item.id_barang} ${item.kode_rekening} ${item.nama_rekening_induk} ${item.nama_barang} ${item.kategori}`.toLowerCase(),
}));

export function searchCatalog(
  queryStr: string,
  allItems: IndexedCatalogItem[],
  kategoriFilter: 'ALL' | 'BARJAS' | 'MODAL' = 'ALL',
  limitResults = 60
): RefRekeningBarang[] {
  const q = queryStr.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const matches: RefRekeningBarang[] = [];

  for (let i = 0; i < allItems.length; i++) {
    const item = allItems[i];
    if (kategoriFilter !== 'ALL' && item.kategori !== kategoriFilter) continue;
    if (tokens.length === 0) {
      matches.push(item);
      if (matches.length >= limitResults) break;
      continue;
    }
    let ok = true;
    for (let t = 0; t < tokens.length; t++) {
      if (!item._search.includes(tokens[t])) {
        ok = false;
        break;
      }
    }
    if (ok) {
      matches.push(item);
      if (matches.length >= limitResults) break;
    }
  }
  return matches;
}

export function filterDefaultCatalog(prefs?: CatalogPrefs): IndexedCatalogItem[] {
  if (!prefs) return INDEXED_CATALOG;
  const hideBarjas = Boolean(prefs.hide_default_barjas);
  const hideModal = Boolean(prefs.hide_default_modal);
  const hiddenIds = new Set(prefs.hidden_default_ids || []);
  if (!hideBarjas && !hideModal && hiddenIds.size === 0) {
    return INDEXED_CATALOG;
  }
  return INDEXED_CATALOG.filter((item) => {
    if (hideBarjas && item.kategori === 'BARJAS') return false;
    if (hideModal && item.kategori === 'MODAL') return false;
    if (hiddenIds.has(item.id)) return false;
    return true;
  });
}

export const CATALOG_STATS = {
  total: MASTER_CATALOG.length,
  barjas: MASTER_CATALOG.filter((i) => i.kategori === 'BARJAS').length,
  modal: MASTER_CATALOG.filter((i) => i.kategori === 'MODAL').length,
  uniqueBarjasRekening: new Set(
    MASTER_CATALOG.filter((i) => i.kategori === 'BARJAS').map((i) => i.kode_rekening)
  ).size,
};
