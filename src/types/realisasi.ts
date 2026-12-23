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

export interface RealisasiTransaction {
  id: string;
  tanggal: string; // YYYY-MM-DD
  bulan: number; // 1..12
  noBukti: string;
  jenisTransaksi: string;
  vendorId: string;
  vendorNama: string;
  keterangan: string;
  namaBank?: string;
  noRekeningPenerima?: string;
  nomorPo?: string;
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

export interface RealisasiStoreState {
  vendors: RealisasiVendor[];
  customJenisTransaksi: string[];
  categoryOverrides: Record<string, RealisasiKategori>;
  analysisQueue: RealisasiAnalysisDraftItem[];
  transactions: RealisasiTransaction[];
  siSettings?: StandingInstructionSettings;
  siDocOverrides?: Record<string, StandingInstructionDocOverride>;
  penerimaanDana?: PenerimaanDanaEntry[];
}

export const EMPTY_REALISASI_STATE: RealisasiStoreState = {
  vendors: [],
  customJenisTransaksi: [],
  categoryOverrides: {},
  analysisQueue: [],
  transactions: [],
  siDocOverrides: {},
  penerimaanDana: [],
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
  inQueue: boolean;
  status: 'BELUM' | 'ANALISIS' | 'SEBAGIAN' | 'SELESAI';
}
