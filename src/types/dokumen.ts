export type DokumenId =
  | 'all'
  | 'data_bos'
  | 'surat_edaran'
  | 'pengesahan'
  | 'cover'
  | 'berita_acara'
  | 'daftar_tim'
  | 'sk_tim'
  | 'analisis_honor'
  | 'analisis_buku'
  | 'analisis_pemeliharaan'
  | 'sk_pbj'
  | 'ba_pemeriksaan_kas'
  | 'register_penutupan_kas';

export interface KasMonthlyOverride {
  kertas?: Record<string, number>;
  logam?: Record<string, number>;
  saldoBankOverride?: number | null;
  suratBerharga?: number;
  penjelasanPerbedaan?: string;
  penerimaanOverride?: number | null;
  pengeluaranOverride?: number | null;
}

export interface TimPbjMember {
  id: string;
  nama: string;
  nip: string;
  jabatanKedinasan: string;
  jabatanTim: string;
}

export interface TimBosMember {
  id: string;
  nama: string;
  nip: string;
  jabatan: string;
  keterangan: string;
}

export interface DokumenPelaporanSettings {
  logoDataUrl: string;
  logoScale?: number;
  kabupaten: string;
  provinsi: string;
  alamatSekolah: string;
  emailSekolah: string;
  sisaTahunLalu: number;
  jumlahSiswa: number;
  satuanBiayaSiswa: number;
  bulanCutOffSiswa: string;
  nomorSuratEdaran: string;
  dasarHukumSuratEdaran: string;
  dasarHukumBeritaAcara: string;
  tanggalDokumen: string; // YYYY-MM-DD (tgl cetak / surat edaran / pengesahan)
  tanggalRapat: string; // YYYY-MM-DD (Berita Acara & Daftar Tim)
  tempatRapat: string;
  nomorSk: string;
  tanggalSk: string; // YYYY-MM-DD
  tempatTetapSk: string;
  namaKomite: string;
  namaSekdis: string;
  pangkatSekdis: string;
  nipSekdis: string;
  golKepsek: string;
  golBendahara: string;
  namaUnsurGuru: string;
  nipUnsurGuru: string;
  golUnsurGuru: string;
  namaUnsurOrtu: string;
  daftarTimRows: TimBosMember[];
  nomorSkPbj?: string;
  tanggalSkPbj?: string; // YYYY-MM-DD
  timPbjRows?: TimPbjMember[];
  // Berita Acara Pemeriksaan Kas & Register Penutupan Kas
  kasSumberDanaLabel?: string;
  skKepsekNomor?: string;
  skKepsekTanggal?: string; // YYYY-MM-DD
  skBupatiNomor?: string;
  skBupatiTanggal?: string; // YYYY-MM-DD
  skBendaharaNomor?: string;
  skBendaharaTanggal?: string; // YYYY-MM-DD
  kasDataSource?: 'realisasi' | 'rkas';
  kasMonthlyOverrides?: Record<string, KasMonthlyOverride>;
}
