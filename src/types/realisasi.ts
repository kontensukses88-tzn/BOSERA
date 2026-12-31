import { BudgetItem, SchoolProfile } from './rkas';

export const REALISASI_KATEGORI_LIST = [
  'Habis Pakai',
  'Jasa Kantor',
  'Sewa Peralatan dan Mesin',
  'Sewa Gedung dan Bangunan',
  'Kursus Pelatihan / Bimtek',
  'Pemeliharaan Alat dan Mesin',
  'Pemeliharaan Gedung dan Bangunan',
  'Pemeliharaan Jalan, Jaringan dan Irigasi',
  'Perjalanan Dinas',
  'Modal',
  'Buku',
  'ATK dan Penggandaan',
] as const;

export type RealisasiKategori = (typeof REALISASI_KATEGORI_LIST)[number];

export const DEFAULT_JENIS_TRANSAKSI = [
  'Pembayaran Honor',
  'Pembelanjaan Siplah',
  'Pembayaran Transport',
  'Pendaftaran Lomba / Workshop',
  'Transfer Tunai',
  'Tarik Tunai',
] as const;

export interface RealisasiVendor {
  id: string;
  nama: string;
  alamat: string;
  kontak: string;
  npwp: string;
  namaBank?: string;
  rekening: string;
  catatan: string;
}

export interface RealisasiLockedSnapshot {
  lockedAt: string;
  tahunAnggaran: number;
  totalPagu: number;
  paguT1: number;
  paguT2: number;
  items: BudgetItem[];
}

export interface HonorRecipientEntry {
  id: string;
  nama: string;
  jabatan: string;
  nuptk?: string;
  namaBank: string;
  noRekening: string;
  jumlahBruto: number;
  pph: number;
  ppn: number;
  keterangan?: string;
}

export function isHonorKodeKegiatan(kode?: string): boolean {
  if (!kode) return false;
  return kode.replace(/\s+/g, '').startsWith('07.12');
}

export function isUpahKerjaTransaction(
  tx: Pick<
    RealisasiTransaction,
    'jenisTransaksi' | 'keterangan' | 'vendorNama' | 'items'
  >
): boolean {
  const hay = [
    tx.jenisTransaksi || '',
    tx.keterangan || '',
    tx.vendorNama || '',
    ...(tx.items || []).flatMap((it) => [
      it.namaBarang || '',
      it.uraianKegiatan || '',
      it.uraianCustom || '',
    ]),
  ]
    .join(' ')
    .toLowerCase();
  return /\bupah\s*(kerja|tukang|harian|borongan|pekerja|buruh|tenaga|mandor)\b|\bupah\b/.test(
    hay
  );
}

export function isHonorOrUpahTransaction(
  tx: Pick<
    RealisasiTransaction,
    | 'isHonorTransaction'
    | 'honorRecipients'
    | 'jenisTransaksi'
    | 'keterangan'
    | 'vendorNama'
    | 'items'
  >
): boolean {
  if (tx.isHonorTransaction) return true;
  if (Array.isArray(tx.honorRecipients) && tx.honorRecipients.length > 0) return true;
  const jenisLower = (tx.jenisTransaksi || '').toLowerCase();
  if (jenisLower.includes('honor') || jenisLower.includes('upah')) return true;
  if ((tx.items || []).some((it) => isHonorKodeKegiatan(it.kodeKegiatan))) return true;
  if (isUpahKerjaTransaction(tx)) return true;
  const itemHay = (tx.items || [])
    .flatMap((it) => [it.namaBarang || '', it.uraianKegiatan || '', it.uraianCustom || ''])
    .join(' ')
    .toLowerCase();
  if (/\bhonor(arium)?\b/.test(itemHay)) return true;
  return false;
}

export const KONSUMSI_KODE_REKENING = [
  '5.1.02.01.01.0055',
  '5.1.02.01.01.0052',
  '5.1.02.01.01.0053',
  '5.1.02.01.01.0056',
  '5.1.02.01.01.0057',
  '5.1.02.01.01.0058',
] as const;

const KONSUMSI_KODE_SET = new Set<string>(KONSUMSI_KODE_REKENING);

export const NOTULA_RAPAT_KODE_REKENING = [
  '5.1.02.01.01.0052',
  '5.1.02.01.01.0055',
] as const;

const NOTULA_RAPAT_KODE_SET = new Set<string>(NOTULA_RAPAT_KODE_REKENING);

export function isNotulenRapatTransaction(
  tx: Pick<RealisasiTransaction, 'items'> | null | undefined
): boolean {
  if (!tx || !Array.isArray(tx.items) || tx.items.length === 0) return false;
  return tx.items.some((it) => {
    const rek = (it.kodeRekening || '').replace(/\s+/g, '');
    if (rek && NOTULA_RAPAT_KODE_SET.has(rek)) return true;
    const ang = (it.kodeAnggaran || '').replace(/\s+/g, '');
    if (!ang) return false;
    for (const code of NOTULA_RAPAT_KODE_REKENING) {
      if (ang.includes(code)) return true;
    }
    return false;
  });
}

export function isKonsumsiTransaction(
  tx: Pick<RealisasiTransaction, 'items'> | null | undefined
): boolean {
  if (!tx || !Array.isArray(tx.items) || tx.items.length === 0) return false;
  return tx.items.some((it) => {
    const rek = (it.kodeRekening || '').replace(/\s+/g, '');
    if (rek && KONSUMSI_KODE_SET.has(rek)) return true;
    const ang = (it.kodeAnggaran || '').replace(/\s+/g, '');
    if (!ang) return false;
    for (const code of KONSUMSI_KODE_REKENING) {
      if (ang.includes(code)) return true;
    }
    return false;
  });
}

export interface DaftarHadirPesertaEntry {
  id: string;
  nama: string;
  jabatan: string;
}

export interface DaftarHadirTemplate {
  id: string;
  nama: string;
  peserta: DaftarHadirPesertaEntry[];
  updatedAt: string;
}

export interface RealisasiAnalysisDraftItem {
  key: string; // `${itemId}__${bulan}`
  itemId: string;
  bulan: number;
  namaBarang: string;
  uraianKegiatan: string;
  uraianCustom: string;
  kodeAnggaran: string;
  kodeKegiatan?: string;
  kodeRekening: string;
  sumberDana: string;
  kategori: RealisasiKategori;
  volRencana: number;
  sat: string;
  hargaSatuan: number;
  jumlahRencana: number;
  jumlahRealisasi: number;
}

export interface RealisasiTransactionItem {
  key: string;
  itemId: string;
  bulan: number;
  namaBarang: string;
  uraianKegiatan: string;
  uraianCustom: string;
  kodeAnggaran: string;
  kodeKegiatan?: string;
  kodeRekening: string;
  sumberDana: string;
  kategori: RealisasiKategori;
  volRencana: number;
  sat: string;
  hargaSatuan: number;
  jumlahRencana: number;
  jumlahRealisasi: number;
}

export type MetodePembayaran = 'NON_TUNAI' | 'TUNAI';

export interface RealisasiTransaction {
  id: string;
  tanggal: string; // YYYY-MM-DD
  bulan: number; // 1..12
  noBukti: string;
  jenisTransaksi: string;
  metodePembayaran?: MetodePembayaran;
  vendorId: string;
  vendorNama: string;
  keterangan: string;
  namaBank?: string;
  noRekeningPenerima?: string;
  nomorPo?: string;
  siplahVendorNama?: string;
  pph?: number;
  ppn?: number;
  siKeterangan?: string;
  isHonorTransaction?: boolean;
  honorRecipients?: HonorRecipientEntry[];
  items: RealisasiTransactionItem[];
  totalRealisasi: number;
  createdAt: string;
}

export interface StandingInstructionSettings {
  namaSekolah: string;
  kecamatan: string;
  kabupaten: string;
  alamatSekolah: string;
  kepsekNama: string;
  kepsekNip: string;
  kepsekNik: string;
  kepsekAlamat: string;
  kepsekNoHp: string;
  bendaharaNama: string;
  bendaharaNip: string;
  bendaharaNik: string;
  bendaharaAlamat: string;
  bendaharaNoHp: string;
  noRekeningSekolah: string;
  atasNamaRekening: string;
  sumberDanaLabel: string;
  namaBankTujuan: string;
  cabangBank: string;
  namaBankPenerimaDefault: string;
  nomorSuratPrefix: string;
  nomorSuratSuffix: string;
  lampiran: string;
  perihal: string;
  tujuanPenggunaanDefault: string;
  kotaSurat: string;
  logoKiriDataUrl: string;
  logoKananDataUrl: string;
  minRowsTable: number;
}

export interface StandingInstructionDocOverride {
  nomorSurat?: string;
  lampiran?: string;
  perihal?: string;
  tujuanPenggunaan?: string;
  tanggalSurat?: string; // YYYY-MM-DD
  kotaSurat?: string;
}

export interface PenerimaanDanaEntry {
  id: string;
  tahap: 1 | 2;
  tanggal: string; // YYYY-MM-DD
  sumberDana: string;
  noReferensi: string;
  jumlah: number;
  keterangan: string;
  createdAt: string;
}

export interface TarikTunaiEntry {
  id: string;
  tanggal: string; // YYYY-MM-DD
  noReferensi: string;
  jumlah: number;
  keterangan: string;
  createdAt: string;
}

export function getTxMetodePembayaran(
  tx: Pick<RealisasiTransaction, 'metodePembayaran'>
): MetodePembayaran {
  return tx.metodePembayaran === 'TUNAI' ? 'TUNAI' : 'NON_TUNAI';
}

export interface KasSaldoSummary {
  totalTerimaNonTunai: number;
  totalTarikTunai: number;
  belanjaTunai: number;
  belanjaNonTunai: number;
  totalBelanja: number;
  saldoTunai: number;
  saldoNonTunai: number;
  totalSaldo: number;
}

export function computeKasSaldoSummary(
  penerimaanDana: PenerimaanDanaEntry[] | undefined,
  tarikTunai: TarikTunaiEntry[] | undefined,
  transactions: RealisasiTransaction[] | undefined
): KasSaldoSummary {
  const totalTerimaNonTunai = (penerimaanDana || []).reduce(
    (sum, e) => sum + (Number(e.jumlah) || 0),
    0
  );
  const totalTarikTunai = (tarikTunai || []).reduce(
    (sum, e) => sum + (Number(e.jumlah) || 0),
    0
  );
  let belanjaTunai = 0;
  let belanjaNonTunai = 0;
  for (const tx of transactions || []) {
    const amt = Number(tx.totalRealisasi) || 0;
    if (getTxMetodePembayaran(tx) === 'TUNAI') {
      belanjaTunai += amt;
    } else {
      belanjaNonTunai += amt;
    }
  }
  const saldoTunai = totalTarikTunai - belanjaTunai;
  const saldoNonTunai = totalTerimaNonTunai - totalTarikTunai - belanjaNonTunai;
  return {
    totalTerimaNonTunai,
    totalTarikTunai,
    belanjaTunai,
    belanjaNonTunai,
    totalBelanja: belanjaTunai + belanjaNonTunai,
    saldoTunai,
    saldoNonTunai,
    totalSaldo: saldoTunai + saldoNonTunai,
  };
}

export interface DokumenPerencanaanOverride {
  noPesanan?: string;
  namaSatuanPendidikan?: string;
  alamatSatuanPendidikan?: string;
  kategoriBarangJasa?: string;
  spesifikasi?: string;
  waktuSerahTerima?: string; // YYYY-MM-DD
  lokasiSerahTerima?: string;
  alokasiAnggaran?: string;
  identitasPenyedia?: string;
  npwpPenyedia?: string;
  kota?: string;
  jabatanPenandatangan?: string;
  pelaksanaNama?: string;
  pelaksanaNip?: string;
}

export interface BuktiPengadaanOverride {
  mitraNama?: string;
  mitraPerusahaan?: string;
  mitraNpwp?: string;
  mitraUrl?: string;
  paketPesanan?: string;
  nomorSp?: string;
  kodeTransaksi?: string;
  tanggalSp?: string; // YYYY-MM-DD
  tanggalNegosiasi?: string;
  waktuPengerjaanHari?: number;
  waktuPengirimanHari?: number;
  tanggalBast?: string; // YYYY-MM-DD
  tanggalBayar?: string; // YYYY-MM-DD
  tanggalVerifikasi?: string; // YYYY-MM-DD
  bayarSebelum?: string;
  virtualAccount?: string;
  metodePengiriman?: string;
  catatanPenjual?: string;
  // Penyedia
  penyediaNama?: string;
  penyediaAlamat?: string;
  penyediaKontak?: string;
  penyediaNpwp?: string;
  penyediaPenandatangan?: string;
  penyediaJabatan?: string;
  // Satdik / Pemeriksa
  satdikPerwakilan?: string;
  satdikAlamat?: string;
  satdikKontak?: string;
  satdikNpwp?: string;
  pemeriksaNama?: string;
  pemeriksaNip?: string;
  kota?: string;
  sumberDana?: string;
  // Pajak & Ongkir
  biayaPengiriman?: number;
  aktifkanPpn?: boolean;
  tarifPph22Persen?: number;
  // Lampiran foto BAST (compressed data URLs)
  gambarBastDataUrls?: string[];
  // Custom nomor dokumen
  nomorBast?: string;
  nomorShp?: string;
  nomorProforma?: string;
  nomorInvoice?: string;
  nomorKuitansi?: string;
  // Per-item kondisi rusak override keyed by item.key
  itemRusak?: Record<string, number>;
  // Dokumen tambahan khusus Konsumsi (Undangan Rapat, Daftar Hadir, Foto Kegiatan)
  undanganNomor?: string;
  undanganSifat?: string;
  undanganLampiran?: string;
  undanganPerihal?: string;
  undanganTujuan?: string;
  undanganTanggal?: string; // YYYY-MM-DD
  rapatHariTanggal?: string; // YYYY-MM-DD
  rapatWaktu?: string;
  rapatTempat?: string;
  rapatAgenda?: string;
  daftarHadirPeserta?: DaftarHadirPesertaEntry[];
  fotoKegiatanDataUrls?: string[];
  // Dokumen tambahan khusus kode rekening 5.1.02.01.01.0052 & 5.1.02.01.01.0055 (Notula Rapat)
  notulenPimpinan?: string;
  notulenNotulis?: string;
  notulenSusunanAcara?: string;
  notulenUraianHasil?: string;
  notulenKesimpulan?: string;
  notulenTindakLanjut?: string;
}

export interface RealisasiStoreState {
  vendors: RealisasiVendor[];
  customJenisTransaksi: string[];
  categoryOverrides: Record<string, RealisasiKategori>;
  analysisQueue: RealisasiAnalysisDraftItem[];
  transactions: RealisasiTransaction[];
  siSettings?: StandingInstructionSettings;
  siDocOverrides?: Record<string, StandingInstructionDocOverride>;
  perencanaanDocOverrides?: Record<string, DokumenPerencanaanOverride>;
  buktiPengadaanOverrides?: Record<string, BuktiPengadaanOverride>;
  daftarHadirTemplates?: DaftarHadirTemplate[];
  penerimaanDana?: PenerimaanDanaEntry[];
  tarikTunai?: TarikTunaiEntry[];
}

export const EMPTY_REALISASI_STATE: RealisasiStoreState = {
  vendors: [],
  customJenisTransaksi: [],
  categoryOverrides: {},
  analysisQueue: [],
  transactions: [],
  siDocOverrides: {},
  perencanaanDocOverrides: {},
  buktiPengadaanOverrides: {},
  daftarHadirTemplates: [],
  penerimaanDana: [],
  tarikTunai: [],
};

export function normalizeNoBuktiKey(noBukti: string): string {
  return (noBukti || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

export function buildDefaultSiSettings(
  school: SchoolProfile,
  docFallback?: {
    kabupaten?: string;
    kecamatan?: string;
    alamatSekolah?: string;
    namaKepsek?: string;
    nipKepsek?: string;
    namaBendahara?: string;
    nipBendahara?: string;
    logoDataUrl?: string;
  }
): StandingInstructionSettings {
  const tahun = school.tahun_anggaran || 2027;
  const kab = (docFallback?.kabupaten || 'BANDUNG BARAT')
    .replace(/^KABUPATEN\s+/i, '')
    .trim();
  const kec = (docFallback?.kecamatan || school.kecamatan || '').trim();
  const namaSek = (school.nama_sekolah || '').trim();
  const npsn = (school.npsn || '').trim();
  const sumberDefault =
    school.sumber_dana_list?.[0]?.nama
      ? `${school.sumber_dana_list[0].nama} ${tahun}`
      : `BOSP REGULER ${tahun}`;
  const initials = namaSek
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('')
    .slice(0, 6);

  return {
    namaSekolah: namaSek,
    kecamatan: kec,
    kabupaten: kab,
    alamatSekolah: (docFallback?.alamatSekolah || '').trim(),
    kepsekNama: (docFallback?.namaKepsek || school.nama_kepsek || '').trim(),
    kepsekNip: (docFallback?.nipKepsek || school.nip_kepsek || '').trim(),
    kepsekNik: '',
    kepsekAlamat: '',
    kepsekNoHp: '',
    bendaharaNama: (docFallback?.namaBendahara || school.nama_bendahara || '').trim(),
    bendaharaNip: (docFallback?.nipBendahara || school.nip_bendahara || '').trim(),
    bendaharaNik: '',
    bendaharaAlamat: '',
    bendaharaNoHp: '',
    noRekeningSekolah: '',
    atasNamaRekening: [npsn, namaSek].filter(Boolean).join(' '),
    sumberDanaLabel: sumberDefault,
    namaBankTujuan: 'PT. Bank Pembangunan Daerah Jawa Barat & Banten, Tbk',
    cabangBank: kec ? `Kantor Cabang ${kec}` : 'Kantor Cabang',
    namaBankPenerimaDefault: 'BJB',
    nomorSuratPrefix: '400.3.5.5/',
    nomorSuratSuffix: `/${initials || 'SDN'}/${tahun}`,
    lampiran: '-',
    perihal: 'Permohonan Pemindah Bukuan',
    tujuanPenggunaanDefault: '',
    kotaSurat: kec || kab || '',
    logoKiriDataUrl: docFallback?.logoDataUrl || '',
    logoKananDataUrl: '',
    minRowsTable: 5,
  };
}

export interface RealisasiMonthlyLineRow {
  key: string;
  itemId: string;
  bulan: number;
  tahap: 1 | 2;
  kodeAnggaran: string;
  kodeKegiatan: string;
  kodeRekening: string;
  namaBarang: string;
  uraianKegiatan: string;
  uraianCustom: string;
  sumberDana: string;
  kategori: RealisasiKategori;
  isKategoriOverridden: boolean;
  volRencana: number;
  sat: string;
  hargaSatuan: number;
  jumlahRencana: number;
  sudahRealisasi: number;
  sisa: number;
  tanggalRealisasiList?: string[];
  inQueue: boolean;
  status: 'BELUM' | 'ANALISIS' | 'SEBAGIAN' | 'SELESAI';
}

export interface RealizedMonthLockInfo {
  bulan: number;
  txCount: number;
  noBuktis: string[];
  totalRealisasi: number;
}

export interface RealizedItemLockInfo {
  itemId: string;
  txCount: number;
  noBuktis: string[];
  totalRealisasi: number;
  months: number[];
  monthLocks: Record<number, RealizedMonthLockInfo>;
}

export function buildRealizedItemLocks(
  transactions: RealisasiTransaction[] | undefined | null
): Record<string, RealizedItemLockInfo> {
  const map: Record<string, RealizedItemLockInfo> = {};
  if (!Array.isArray(transactions) || transactions.length === 0) return map;

  const txIdSets: Record<string, Set<string>> = {};
  const noBuktiSets: Record<string, Set<string>> = {};
  const monthSets: Record<string, Set<number>> = {};
  const monthTxIdSets: Record<string, Record<number, Set<string>>> = {};
  const monthBuktiSets: Record<string, Record<number, Set<string>>> = {};

  for (const tx of transactions) {
    if (!tx || !Array.isArray(tx.items)) continue;
    const buktiLabel = (tx.noBukti || '').trim() || tx.id;
    for (const line of tx.items) {
      if (!line || !line.itemId) continue;
      const id = line.itemId;
      if (!map[id]) {
        map[id] = {
          itemId: id,
          txCount: 0,
          noBuktis: [],
          totalRealisasi: 0,
          months: [],
          monthLocks: {},
        };
        txIdSets[id] = new Set();
        noBuktiSets[id] = new Set();
        monthSets[id] = new Set();
        monthTxIdSets[id] = {};
        monthBuktiSets[id] = {};
      }
      if (!txIdSets[id].has(tx.id)) {
        txIdSets[id].add(tx.id);
        map[id].txCount += 1;
      }
      if (buktiLabel) noBuktiSets[id].add(buktiLabel);
      const lineAmount = Number(line.jumlahRealisasi) || 0;
      map[id].totalRealisasi += lineAmount;

      if (typeof line.bulan === 'number' && line.bulan >= 1 && line.bulan <= 12) {
        const m = line.bulan;
        monthSets[id].add(m);
        if (!map[id].monthLocks[m]) {
          map[id].monthLocks[m] = {
            bulan: m,
            txCount: 0,
            noBuktis: [],
            totalRealisasi: 0,
          };
          monthTxIdSets[id][m] = new Set();
          monthBuktiSets[id][m] = new Set();
        }
        if (!monthTxIdSets[id][m].has(tx.id)) {
          monthTxIdSets[id][m].add(tx.id);
          map[id].monthLocks[m].txCount += 1;
        }
        if (buktiLabel) monthBuktiSets[id][m].add(buktiLabel);
        map[id].monthLocks[m].totalRealisasi += lineAmount;
      }
    }
  }

  for (const id of Object.keys(map)) {
    map[id].noBuktis = Array.from(noBuktiSets[id]);
    map[id].months = Array.from(monthSets[id]).sort((a, b) => a - b);
    for (const m of map[id].months) {
      map[id].monthLocks[m].noBuktis = Array.from(monthBuktiSets[id][m]);
    }
  }
  return map;
}

