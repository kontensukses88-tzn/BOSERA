export type UserRole = 'bendahara' | 'kepsek' | 'pengawas';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  nip?: string;
  schoolId: string;
}

export interface SumberDanaItem {
  kode: string;
  nama: string;
  pagu_tahap_1: number;
  pagu_tahap_2: number;
}

export interface CatalogPrefs {
  hide_default_barjas?: boolean;
  hide_default_modal?: boolean;
  hidden_default_ids?: string[];
}

export interface SchoolProfile {
  id: string;
  ownerUid: string;
  tahun_anggaran: number;
  npsn: string;
  nama_sekolah: string;
  kecamatan: string;
  sumber_dana: string;
  sumber_dana_list: SumberDanaItem[];
  pagu_tahap_1: number;
  pagu_tahap_2: number;
  nama_kepsek: string;
  nip_kepsek: string;
  nama_bendahara: string;
  nip_bendahara: string;
  nama_pengawas: string;
  nip_pengawas: string;
  tgl_verifikasi: string;
  status_verifikasi: 'belum' | 'revisi' | 'terverifikasi';
  catatan_verifikasi: string;
  status_pengesahan: 'draft' | 'diajukan' | 'disetujui';
  tgl_pengesahan: string;
  catalog_prefs?: CatalogPrefs;
}

export interface RefKegiatan {
  id: string;
  kode_program_snp: string; // e.g. "02."
  nama_snp: string;
  kode_komponen: string; // e.g. "02.02."
  nama_komponen: string;
  kode_kegiatan: string; // e.g. "02.02.01."
  kode_penggunaan: string; // e.g. "02"
  uraian_kegiatan: string;
  isCustom?: boolean;
  sourceType?: 'default' | 'excel' | 'manual';
}

export interface RefRekeningBarang {
  id: string;
  kategori: 'BARJAS' | 'MODAL';
  id_barang: string;
  kode_rekening: string;
  nama_rekening_induk: string;
  nama_barang: string;
  satuan_default: string;
  harga_satuan: number;
  isCustom?: boolean;
}

export interface MonthEntry {
  bulan: number; // 1..12
  vol_1: number;
  sat_1: string;
  vol_2: number;
  sat_2: string;
  vol_3: number;
  sat_3: string;
  cost_rp: number;
  jumlah_rp: number;
}

export type MonthsMap = Record<string, MonthEntry>;

export interface BudgetItem {
  id: string;
  schoolId: string;
  ownerUid: string;
  kegiatan_id: string;
  kode_program_snp: string;
  nama_snp: string;
  kode_komponen: string;
  nama_komponen: string;
  kode_kegiatan: string;
  kode_penggunaan: string;
  uraian_kegiatan: string;
  kode_rekening: string;
  nama_rekening_induk: string;
  kode_anggaran: string;
  barang_id: string;
  kategori: 'BARJAS' | 'MODAL';
  nama_barang: string;
  uraian_custom?: string;
  satuan_default: string;
  harga_satuan: number;
  sumber_dana: string;
  months: MonthsMap;
  total_tahap_1: number;
  total_tahap_2: number;
  total_tahunan: number;
  catatan_revisi?: string;
  status_revisi?: 'none' | 'perlu_revisi' | 'disetujui';
}

export interface RecapByKodeAnggaran {
  kode_anggaran: string;
  kode_kegiatan: string;
  uraian_kegiatan: string;
  kode_rekening: string;
  nama_rekening_induk: string;
  tahap_1: number;
  tahap_2: number;
  total: number;
}

export interface RecapByJenisBelanja {
  kelompok: string;
  label: string;
  tahap_1: number;
  tahap_2: number;
  total: number;
  persen_pagu: number;
}

export interface RecapBySnp {
  kode_program_snp: string;
  nama_snp: string;
  item_count: number;
  tahap_1: number;
  tahap_2: number;
  total: number;
  persen_pagu: number;
}

export interface RecapByKegiatan {
  kode_program_snp: string;
  nama_snp: string;
  kode_komponen: string;
  nama_komponen: string;
  kode_kegiatan: string;
  uraian_kegiatan: string;
  item_count: number;
  tahap_1: number;
  tahap_2: number;
  total: number;
  persen_pagu: number;
}

export interface RecapMonthlyRow {
  bulan: number;
  namaBulan: string;
  tahap: 1 | 2;
  activeItemCount: number;
  pegawai: number;
  barjas: number;
  modal: number;
  total: number;
  akumulasiTahap: number;
  akumulasiTahunan: number;
}

export interface RecapMonthlySnpRow {
  kode_program_snp: string;
  nama_snp: string;
  months: number[];
  tahap_1: number;
  tahap_2: number;
  total: number;
}

export interface MonthlyItemDetailRow {
  id: string;
  kode_anggaran: string;
  kode_kegiatan: string;
  uraian_kegiatan: string;
  kode_rekening: string;
  nama_barang: string;
  uraian_custom: string;
  kategori: 'BARJAS' | 'MODAL';
  sumber_dana: string;
  vol: number;
  sat: string;
  cost_rp: number;
  jumlah_rp: number;
}

export type HonorKelompok = 'guru_nuptk' | 'tendik' | 'penunjang' | 'p3k_pw';

export interface HonorEntry {
  id: string;
  schoolId: string;
  ownerUid: string;
  kelompok: HonorKelompok;
  nama: string;
  nuptk: string;
  jabatan: string;
  honor_per_bulan: number;
  honor_per_tahun: number;
}

export interface UlanganEntry {
  id: string;
  schoolId: string;
  ownerUid: string;
  kelas: string;
  jumlah_siswa: number;
  lembar: number;
  jumlah_pelajaran: number;
  harga: number;
  bulan_aktif: number[];
  total_per_kegiatan: number;
  total_tahunan: number;
}

export type RaporPbdSection = 'meta' | 'rekom_keseluruhan' | 'rekom_prioritas' | 'rkjp' | 'rkt';

export interface RaporRekomRow {
  id: string;
  no: number;
  sheetType: 'keseluruhan' | 'prioritas';
  identifikasi: string;
  akar_masalah_1: string;
  akar_masalah_2: string;
  kegiatan_benahi: string;
  implementasi_kegiatan: string;
  tautan_referensi: string;
  kegiatan_arkas_text: string;
  kode_kegiatan_arkas: string;
  membutuhkan_biaya: 'Ya' | 'Tidak';
  checked: boolean;
  linkedBudgetItemId?: string;
}

export interface RaporRkjpRow {
  id: string;
  no: number;
  identifikasi: string;
  akar_masalah: string;
  kegiatan_benahi: string;
  implementasi_kegiatan: string;
  membutuhkan_biaya: 'Ya' | 'Tidak';
  sourceRekId?: string;
  sourceType: 'prioritas' | 'excel' | 'manual';
}

export interface RaporRktRow {
  id: string;
  no: number;
  kegiatan_benahi: string;
  implementasi_kegiatan: string;
  kode_kegiatan: string;
  kegiatan_arkas: string;
  uraian_kegiatan_arkas: string;
  bulan_dianggarkan: string;
  jumlah: number;
  satuan: string;
  harga_satuan: number;
  total: number;
  sourceRekId?: string;
  linkedBudgetItemId?: string;
  sourceType: 'prioritas' | 'excel' | 'manual' | 'rkas';
}

export interface RaporPbdMeta {
  fileName: string;
  tahunRapor: number;
  uploadedAt: string;
  sheetNames: string[];
  countKeseluruhan: number;
  countPrioritas: number;
  countRkjp: number;
  countRkt: number;
}

export interface BackupPayload {
  version: string;
  exportedAt: string;
  school: SchoolProfile;
  items: BudgetItem[];
  customRefs: RefRekeningBarang[];
  honorEntries?: HonorEntry[];
  ulanganEntries?: UlanganEntry[];
  customKegiatan?: RefKegiatan[];
}

