import { DokumenPelaporanSettings, TimBosMember, TimPbjMember } from '../types/dokumen';
import { BudgetItem, SchoolProfile } from '../types/rkas';

export interface KomponenBospRow {
  no: number;
  kode: string;
  nama: string;
  tahap1: number;
  tahap2: number;
  total: number;
  khususSmaSmk?: boolean;
}

export interface SnpBaRow {
  no: number;
  kode: string;
  nama: string;
  total: number;
}

export interface DokumenAggregates {
  paguT1: number;
  paguT2: number;
  totalPagu: number;
  belanjaT1: number;
  belanjaT2: number;
  totalBelanja: number;
  sisaT1: number;
  sisaT2: number;
  sisaTotal: number;
  isBalanced: boolean;
  komponenRows: KomponenBospRow[];
  snpRows: SnpBaRow[];
  belanjaPegawai: number;
  belanjaBarangJasa: number;
  belanjaOperasi: number;
  modalPeralatanMesin: number;
  modalJalanJaringan: number;
  modalAsetTetapLainnya: number;
  belanjaModal: number;
}

const KOMPONEN_OFFICIAL: Array<{ no: number; kode: string; nama: string; khususSmaSmk?: boolean }> = [
  { no: 1, kode: '01', nama: 'Penerimaan Peserta Didik baru' },
  { no: 2, kode: '02', nama: 'Pengembangan perpustakaan' },
  { no: 3, kode: '03', nama: 'Pelaksanaan kegiatan pembelajaran dan ekstrakurikuler' },
  { no: 4, kode: '04', nama: 'Pelaksanaan kegiatan asesmen dan evaluasi pembelajaran' },
  { no: 5, kode: '05', nama: 'Pelaksanaan administrasi kegiatan sekolah' },
  { no: 6, kode: '06', nama: 'Pengembangan profesi guru dan tenaga kependidikan' },
  { no: 7, kode: '07', nama: 'Pembiayaan langganan daya dan jasa' },
  { no: 8, kode: '08', nama: 'Pemeliharaan sarana dan prasarana sekolah' },
  { no: 9, kode: '09', nama: 'Penyediaan alat multimedia pembelajaran' },
  {
    no: 10,
    kode: '10',
    nama: 'Penyelenggaraan kegiatan peningkatan kompetensi keahlian (khusus untuk SMA/SMK)',
    khususSmaSmk: true,
  },
  {
    no: 11,
    kode: '11',
    nama: 'Penyelenggaraan kegiatan dalam mendukung keterserapan lulusan (khusus untuk SMA/SMK)',
    khususSmaSmk: true,
  },
  { no: 12, kode: '12', nama: 'Pembayaran honor' },
];

const SNP_OFFICIAL: Array<{ no: number; kode: string; nama: string }> = [
  { no: 1, kode: '01', nama: 'Pengembangan Standar Kompetensi Lulusan' },
  { no: 2, kode: '02', nama: 'Pengembangan Standar Isi' },
  { no: 3, kode: '03', nama: 'Pengembangan Standar Proses' },
  { no: 4, kode: '04', nama: 'Pengembangan Pendidik dan Tenaga Kependidikan' },
  { no: 5, kode: '05', nama: 'Pengembangan Sarana dan Prasarana Sekolah' },
  { no: 6, kode: '06', nama: 'Pengembangan Standar Pengelolaan' },
  { no: 7, kode: '07', nama: 'Pengembangan Standar Pembiayaan' },
  { no: 8, kode: '08', nama: 'Pengembangan dan Implementasi Sistem Penilaian' },
];

function extractTwoDigit(raw: string): string {
  const m = String(raw || '').match(/(\d{1,2})/);
  return m ? m[1].padStart(2, '0') : '';
}

function getKomponenKode(it: BudgetItem): string {
  const direct = extractTwoDigit(it.kode_penggunaan);
  if (direct && Number(direct) >= 1 && Number(direct) <= 12) return direct;
  const parts = String(it.kode_komponen || '').split('.');
  if (parts.length >= 2) {
    const p2 = extractTwoDigit(parts[1]);
    if (p2 && Number(p2) >= 1 && Number(p2) <= 12) return p2;
  }
  const kParts = String(it.kode_kegiatan || '').split('.');
  if (kParts.length >= 2) {
    const kp2 = extractTwoDigit(kParts[1]);
    if (kp2 && Number(kp2) >= 1 && Number(kp2) <= 12) return kp2;
  }
  return '05';
}

function getSnpKode(it: BudgetItem): string {
  const direct = extractTwoDigit(it.kode_program_snp);
  if (direct && Number(direct) >= 1 && Number(direct) <= 8) return direct;
  const kParts = String(it.kode_kegiatan || '').split('.');
  if (kParts.length >= 1) {
    const kp1 = extractTwoDigit(kParts[0]);
    if (kp1 && Number(kp1) >= 1 && Number(kp1) <= 8) return kp1;
  }
  return '03';
}

export function computeDokumenAggregates(
  school: SchoolProfile,
  items: BudgetItem[]
): DokumenAggregates {
  const sources = school.sumber_dana_list || [];
  const paguT1 =
    sources.length > 0
      ? sources.reduce((a, b) => a + (Number(b.pagu_tahap_1) || 0), 0)
      : Number(school.pagu_tahap_1) || 0;
  const paguT2 =
    sources.length > 0
      ? sources.reduce((a, b) => a + (Number(b.pagu_tahap_2) || 0), 0)
      : Number(school.pagu_tahap_2) || 0;
  const totalPagu = paguT1 + paguT2;

  const kompMap = new Map<string, { t1: number; t2: number }>();
  KOMPONEN_OFFICIAL.forEach((k) => kompMap.set(k.kode, { t1: 0, t2: 0 }));

  const snpMap = new Map<string, number>();
  SNP_OFFICIAL.forEach((s) => snpMap.set(s.kode, 0));

  let belanjaT1 = 0;
  let belanjaT2 = 0;
  let belanjaPegawai = 0;
  let belanjaBarangJasa = 0;
  let modalPeralatanMesin = 0;
  let modalJalanJaringan = 0;
  let modalAsetTetapLainnya = 0;

  for (const it of items) {
    const t1 = Number(it.total_tahap_1) || 0;
    const t2 = Number(it.total_tahap_2) || 0;
    const tot = Number(it.total_tahunan) || t1 + t2;

    belanjaT1 += t1;
    belanjaT2 += t2;

    const kCode = getKomponenKode(it);
    const kEntry = kompMap.get(kCode) || { t1: 0, t2: 0 };
    kEntry.t1 += t1;
    kEntry.t2 += t2;
    kompMap.set(kCode, kEntry);

    const sCode = getSnpKode(it);
    snpMap.set(sCode, (snpMap.get(sCode) || 0) + tot);

    const rek = String(it.kode_rekening || '').trim();
    if (it.kategori === 'MODAL' || rek.startsWith('5.2')) {
      if (rek.startsWith('5.2.02')) modalPeralatanMesin += tot;
      else if (rek.startsWith('5.2.04')) modalJalanJaringan += tot;
      else modalAsetTetapLainnya += tot;
    } else {
      if (rek.startsWith('5.1.01')) belanjaPegawai += tot;
      else belanjaBarangJasa += tot;
    }
  }

  const totalBelanja = belanjaT1 + belanjaT2;
  const sisaT1 = paguT1 - belanjaT1;
  const sisaT2 = paguT2 - belanjaT2;
  const sisaTotal = totalPagu - totalBelanja;

  return {
    paguT1,
    paguT2,
    totalPagu,
    belanjaT1,
    belanjaT2,
    totalBelanja,
    sisaT1,
    sisaT2,
    sisaTotal,
    isBalanced: totalPagu > 0 && sisaTotal === 0 && sisaT1 >= 0 && sisaT2 >= 0,
    komponenRows: KOMPONEN_OFFICIAL.map((k) => {
      const val = kompMap.get(k.kode) || { t1: 0, t2: 0 };
      return {
        ...k,
        tahap1: val.t1,
        tahap2: val.t2,
        total: val.t1 + val.t2,
      };
    }),
    snpRows: SNP_OFFICIAL.map((s) => ({
      ...s,
      total: snpMap.get(s.kode) || 0,
    })),
    belanjaPegawai,
    belanjaBarangJasa,
    belanjaOperasi: belanjaPegawai + belanjaBarangJasa,
    modalPeralatanMesin,
    modalJalanJaringan,
    modalAsetTetapLainnya,
    belanjaModal: modalPeralatanMesin + modalJalanJaringan + modalAsetTetapLainnya,
  };
}

export function createDefaultDokumenSettings(school: SchoolProfile): DokumenPelaporanSettings {
  const prevYear = (school.tahun_anggaran || 2027) - 1;
  const cutOffYear = (school.tahun_anggaran || 2027) - 2;
  const totalPagu = (Number(school.pagu_tahap_1) || 0) + (Number(school.pagu_tahap_2) || 0);
  const estSiswa = totalPagu > 0 ? Math.round(totalPagu / 960000) : 0;

  return {
    logoDataUrl: '',
    logoScale: 125,
    kabupaten: 'Bandung Barat',
    provinsi: 'Jawa Barat',
    alamatSekolah: `Jl. Wangunsari RT 1 RW 5 Desa Wangunsari Kec. ${school.kecamatan.replace(/^Kec\.\s*/i, '')} Kab. Bandung Barat`,
    emailSekolah: 'sdn2padasuka@gmail.com',
    sisaTahunLalu: 0,
    jumlahSiswa: estSiswa,
    satuanBiayaSiswa: 960000,
    bulanCutOffSiswa: `Agustus ${cutOffYear}`,
    nomorSuratEdaran: `400.3.5.5/286/SDN/XII/${prevYear}`,
    dasarHukumSuratEdaran:
      'Peraturan Menteri Pendidikan Dasar dan Menengah Republik Indonesia Nomor 8 Tahun 2025 Tentang Petunjuk Teknis Pengelolaan Dana Bantuan Operasional Satuan Pendidikan',
    dasarHukumBeritaAcara:
      'Permendikdasmen RI Nomor 8 Tahun 2026 Tentang Petunjuk Teknis Pengelolaan Dana Bantuan Operasional Satuan Pendidikan',
    tanggalDokumen: `${prevYear}-12-31`,
    tanggalRapat: `${prevYear}-12-10`,
    tempatRapat: school.nama_sekolah,
    nomorSk: `900/Kep. - /${prevYear}`,
    tanggalSk: `${prevYear}-12-08`,
    tempatTetapSk: school.kecamatan.replace(/^Kec\.\s*/i, '') || 'Lembang',
    namaKomite: 'Dana Sutisna',
    namaSekdis: 'Dr. H. Rustiyana, ST., MT., M.Pd., M.A.P',
    pangkatSekdis: 'Pembina, IV/a',
    nipSekdis: '197701162010011002',
    golKepsek: 'PNS, Gol. ...',
    golBendahara: 'PNS, Gol. ...',
    namaUnsurGuru: '',
    nipUnsurGuru: '',
    golUnsurGuru: 'PNS, Gol. ...',
    namaUnsurOrtu: '',
    daftarTimRows: buildEmptyExtraRows(5),
    nomorSkPbj: `400.3.5.5/ - /${prevYear}`,
    tanggalSkPbj: `${prevYear}-12-07`,
    timPbjRows: buildDefaultPbjRows(school),
  };
}

export function buildDefaultPbjRows(school: SchoolProfile): TimPbjMember[] {
  return [
    {
      id: 'pbj_1',
      nama: school.nama_kepsek || '',
      nip: school.nip_kepsek || '',
      jabatanKedinasan: 'Kepala Sekolah',
      jabatanTim: 'Ketua',
    },
    {
      id: 'pbj_2',
      nama: school.nama_bendahara || '',
      nip: school.nip_bendahara || '',
      jabatanKedinasan: 'Bendahara BOS',
      jabatanTim: 'Anggota / Bendahara',
    },
    {
      id: 'pbj_3',
      nama: '',
      nip: '',
      jabatanKedinasan: 'Guru',
      jabatanTim: 'Anggota',
    },
    {
      id: 'pbj_4',
      nama: '',
      nip: '',
      jabatanKedinasan: 'Guru / Tendik',
      jabatanTim: 'Anggota',
    },
  ];
}

export function buildEmptyExtraRows(count: number): TimBosMember[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `extra_${idx + 1}`,
    nama: '',
    nip: '',
    jabatan: '',
    keterangan: '',
  }));
}

export function cleanKecamatan(raw: string): string {
  return String(raw || '')
    .replace(/^kecamatan\s+/i, '')
    .replace(/^kec\.\s*/i, '')
    .trim();
}
