import {
  BudgetItem,
  MonthEntry,
  MonthlyItemDetailRow,
  MonthsMap,
  RecapByJenisBelanja,
  RecapByKegiatan,
  RecapByKodeAnggaran,
  RecapBySnp,
  RecapMonthlyRow,
  RecapMonthlySnpRow,
  SchoolProfile,
} from '../types/rkas';
import { REF_KEGIATAN_LIST } from '../data/refKegiatan';
import { MASTER_CATALOG } from '../data/refRekeningBarang';

export const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID').format(safe);
}

export function calcMonthJumlah(entry: Pick<MonthEntry, 'vol_1' | 'vol_2' | 'vol_3' | 'cost_rp'>): number {
  const vols = [entry.vol_1, entry.vol_2, entry.vol_3].filter(
    (v) => typeof v === 'number' && Number.isFinite(v) && v > 0
  );
  if (vols.length === 0) return 0;
  const product = vols.reduce((acc, v) => acc * v, 1);
  const cost = typeof entry.cost_rp === 'number' && Number.isFinite(entry.cost_rp) && entry.cost_rp > 0 ? entry.cost_rp : 0;
  return Math.round(product * cost);
}

export function createEmptyMonths(defaultSatuan: string, defaultCost: number): MonthsMap {
  const months: MonthsMap = {};
  for (let m = 1; m <= 12; m++) {
    months[String(m)] = {
      bulan: m,
      vol_1: 0,
      sat_1: defaultSatuan,
      vol_2: 0,
      sat_2: '',
      vol_3: 0,
      sat_3: '',
      cost_rp: defaultCost,
      jumlah_rp: 0,
    };
  }
  return months;
}

export function recalcBudgetItem(item: BudgetItem): BudgetItem {
  const nextMonths: MonthsMap = {};
  let tahap1 = 0;
  let tahap2 = 0;

  for (let m = 1; m <= 12; m++) {
    const key = String(m);
    const prev = item.months[key] || {
      bulan: m,
      vol_1: 0,
      sat_1: item.satuan_default,
      vol_2: 0,
      sat_2: '',
      vol_3: 0,
      sat_3: '',
      cost_rp: item.harga_satuan,
      jumlah_rp: 0,
    };
    const jumlah_rp = calcMonthJumlah(prev);
    nextMonths[key] = { ...prev, bulan: m, jumlah_rp };
    if (m <= 6) {
      tahap1 += jumlah_rp;
    } else {
      tahap2 += jumlah_rp;
    }
  }

  return {
    ...item,
    months: nextMonths,
    total_tahap_1: tahap1,
    total_tahap_2: tahap2,
    total_tahunan: tahap1 + tahap2,
  };
}

export function applyDistribution(
  item: BudgetItem,
  sourceMonth: number,
  targetMonths: number[]
): BudgetItem {
  const src = item.months[String(sourceMonth)];
  if (!src) return item;
  const nextMonths: MonthsMap = { ...item.months };

  for (const target of targetMonths) {
    if (target < 1 || target > 12 || target === sourceMonth) continue;
    const copied: MonthEntry = {
      ...src,
      bulan: target,
      jumlah_rp: calcMonthJumlah(src),
    };
    nextMonths[String(target)] = copied;
  }

  return recalcBudgetItem({ ...item, months: nextMonths });
}

export function computeRecapBySnp(items: BudgetItem[], totalPagu: number): RecapBySnp[] {
  const map = new Map<string, RecapBySnp>();
  for (const item of items) {
    const existing = map.get(item.kode_program_snp);
    if (existing) {
      existing.item_count += 1;
      existing.tahap_1 += item.total_tahap_1;
      existing.tahap_2 += item.total_tahap_2;
      existing.total += item.total_tahunan;
    } else {
      map.set(item.kode_program_snp, {
        kode_program_snp: item.kode_program_snp,
        nama_snp: item.nama_snp,
        item_count: 1,
        tahap_1: item.total_tahap_1,
        tahap_2: item.total_tahap_2,
        total: item.total_tahunan,
        persen_pagu: 0,
      });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => a.kode_program_snp.localeCompare(b.kode_program_snp))
    .map((row) => ({
      ...row,
      persen_pagu: totalPagu > 0 ? (row.total / totalPagu) * 100 : 0,
    }));
}

export function computeRecapByKegiatan(
  items: BudgetItem[],
  totalPagu: number
): RecapByKegiatan[] {
  const map = new Map<string, RecapByKegiatan>();
  for (const item of items) {
    const key = item.kode_kegiatan || '-';
    const existing = map.get(key);
    if (existing) {
      existing.item_count += 1;
      existing.tahap_1 += item.total_tahap_1;
      existing.tahap_2 += item.total_tahap_2;
      existing.total += item.total_tahunan;
    } else {
      map.set(key, {
        kode_program_snp: item.kode_program_snp || '',
        nama_snp: item.nama_snp || '',
        kode_komponen: item.kode_komponen || '',
        nama_komponen: item.nama_komponen || '',
        kode_kegiatan: key,
        uraian_kegiatan: item.uraian_kegiatan || '-',
        item_count: 1,
        tahap_1: item.total_tahap_1,
        tahap_2: item.total_tahap_2,
        total: item.total_tahunan,
        persen_pagu: 0,
      });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => a.kode_kegiatan.localeCompare(b.kode_kegiatan))
    .map((row) => ({
      ...row,
      persen_pagu: totalPagu > 0 ? (row.total / totalPagu) * 100 : 0,
    }));
}

export function computeRecapByKodeAnggaran(items: BudgetItem[]): RecapByKodeAnggaran[] {
  const map = new Map<string, RecapByKodeAnggaran>();
  for (const item of items) {
    const key = item.kode_anggaran;
    const existing = map.get(key);
    if (existing) {
      existing.tahap_1 += item.total_tahap_1;
      existing.tahap_2 += item.total_tahap_2;
      existing.total += item.total_tahunan;
    } else {
      map.set(key, {
        kode_anggaran: item.kode_anggaran,
        kode_kegiatan: item.kode_kegiatan,
        uraian_kegiatan: item.uraian_kegiatan,
        kode_rekening: item.kode_rekening,
        nama_rekening_induk: item.nama_rekening_induk,
        tahap_1: item.total_tahap_1,
        tahap_2: item.total_tahap_2,
        total: item.total_tahunan,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.kode_anggaran.localeCompare(b.kode_anggaran));
}

export function computeRecapByJenisBelanja(
  items: BudgetItem[],
  totalPagu: number
): RecapByJenisBelanja[] {
  const groups: Record<string, RecapByJenisBelanja> = {
    '5.1.01': {
      kelompok: '5.1.01',
      label: 'Belanja Pegawai / Honorarium (5.1.01)',
      tahap_1: 0,
      tahap_2: 0,
      total: 0,
      persen_pagu: 0,
    },
    '5.1.02': {
      kelompok: '5.1.02',
      label: 'Belanja Barang dan Jasa (5.1.02)',
      tahap_1: 0,
      tahap_2: 0,
      total: 0,
      persen_pagu: 0,
    },
    '5.2': {
      kelompok: '5.2',
      label: 'Belanja Modal Peralatan, Mesin & Aset Tetap (5.2)',
      tahap_1: 0,
      tahap_2: 0,
      total: 0,
      persen_pagu: 0,
    },
  };

  for (const item of items) {
    let key = '5.1.02';
    if (item.kode_rekening.startsWith('5.1.01')) {
      key = '5.1.01';
    } else if (item.kode_rekening.startsWith('5.2')) {
      key = '5.2';
    }
    groups[key].tahap_1 += item.total_tahap_1;
    groups[key].tahap_2 += item.total_tahap_2;
    groups[key].total += item.total_tahunan;
  }

  return Object.values(groups).map((g) => ({
    ...g,
    persen_pagu: totalPagu > 0 ? (g.total / totalPagu) * 100 : 0,
  }));
}

export function computeMonthlyRecap(items: BudgetItem[]): RecapMonthlyRow[] {
  const rows: RecapMonthlyRow[] = [];
  let runningAnnual = 0;
  let runningT1 = 0;
  let runningT2 = 0;

  for (let m = 1; m <= 12; m++) {
    let pegawai = 0;
    let barjas = 0;
    let modal = 0;
    let activeItemCount = 0;

    for (const item of items) {
      const entry = item.months[String(m)];
      if (!entry) continue;
      const amt = calcMonthJumlah(entry);
      if (amt <= 0) continue;

      activeItemCount += 1;
      if (item.kode_rekening.startsWith('5.1.01')) {
        pegawai += amt;
      } else if (item.kode_rekening.startsWith('5.2')) {
        modal += amt;
      } else {
        barjas += amt;
      }
    }

    const total = pegawai + barjas + modal;
    runningAnnual += total;
    if (m <= 6) {
      runningT1 += total;
    } else {
      runningT2 += total;
    }

    rows.push({
      bulan: m,
      namaBulan: MONTH_NAMES[m - 1],
      tahap: m <= 6 ? 1 : 2,
      activeItemCount,
      pegawai,
      barjas,
      modal,
      total,
      akumulasiTahap: m <= 6 ? runningT1 : runningT2,
      akumulasiTahunan: runningAnnual,
    });
  }

  return rows;
}

export function computeMonthlyRecapBySnp(items: BudgetItem[]): RecapMonthlySnpRow[] {
  const map = new Map<string, RecapMonthlySnpRow>();

  for (const item of items) {
    let row = map.get(item.kode_program_snp);
    if (!row) {
      row = {
        kode_program_snp: item.kode_program_snp,
        nama_snp: item.nama_snp,
        months: Array(12).fill(0),
        tahap_1: 0,
        tahap_2: 0,
        total: 0,
      };
      map.set(item.kode_program_snp, row);
    }

    for (let m = 1; m <= 12; m++) {
      const entry = item.months[String(m)];
      if (!entry) continue;
      const amt = calcMonthJumlah(entry);
      if (amt <= 0) continue;
      row.months[m - 1] += amt;
      if (m <= 6) {
        row.tahap_1 += amt;
      } else {
        row.tahap_2 += amt;
      }
      row.total += amt;
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.kode_program_snp.localeCompare(b.kode_program_snp)
  );
}

export function computeMonthlyItemDetails(
  items: BudgetItem[],
  month: number
): MonthlyItemDetailRow[] {
  const result: MonthlyItemDetailRow[] = [];
  const mKey = String(month);

  for (const item of items) {
    const entry = item.months[mKey];
    if (!entry) continue;
    const vols = [entry.vol_1, entry.vol_2, entry.vol_3].filter(
      (v) => typeof v === 'number' && Number.isFinite(v) && v > 0
    );
    if (vols.length === 0) continue;
    const vol = vols.reduce((acc, v) => acc * v, 1);
    const cost_rp =
      typeof entry.cost_rp === 'number' && Number.isFinite(entry.cost_rp) && entry.cost_rp > 0
        ? entry.cost_rp
        : item.harga_satuan;
    const jumlah_rp = Math.round(vol * cost_rp);
    if (jumlah_rp <= 0 && vol <= 0) continue;

    result.push({
      id: item.id,
      kode_anggaran: item.kode_anggaran,
      kode_kegiatan: item.kode_kegiatan,
      uraian_kegiatan: item.uraian_kegiatan,
      kode_rekening: item.kode_rekening,
      nama_barang: item.nama_barang,
      uraian_custom: item.uraian_custom || '',
      kategori: item.kategori,
      sumber_dana: item.sumber_dana,
      vol,
      sat: entry.sat_1 || item.satuan_default || 'Unit',
      cost_rp,
      jumlah_rp,
    });
  }

  return result.sort(
    (a, b) =>
      a.kode_anggaran.localeCompare(b.kode_anggaran) ||
      a.nama_barang.localeCompare(b.nama_barang)
  );
}

export function createDefaultSchoolProfile(ownerUid: string, schoolId: string): SchoolProfile {
  return {
    id: schoolId,
    ownerUid,
    tahun_anggaran: 2027,
    npsn: '20205370',
    nama_sekolah: 'SD NEGERI 2 PADASUKA',
    kecamatan: 'Kec. Lembang',
    sumber_dana: 'BOSP REGULER',
    sumber_dana_list: [
      {
        kode: 'BOSP REGULER',
        nama: 'BOSP Reguler TA 2027',
        pagu_tahap_1: 72000000,
        pagu_tahap_2: 72000000,
      },
    ],
    pagu_tahap_1: 72000000,
    pagu_tahap_2: 72000000,
    nama_kepsek: 'Drs. H. Ahmad Hidayat, M.Pd.',
    nip_kepsek: '19680514 199403 1 006',
    nama_bendahara: 'Siti Rahmawati, S.Pd.',
    nip_bendahara: '19840721 201001 2 014',
    nama_pengawas: 'Dra. Hj. Ratna Komala, M.M.Pd.',
    nip_pengawas: '19661102 199103 2 004',
    tgl_verifikasi: '',
    status_verifikasi: 'belum',
    catatan_verifikasi: '',
    status_pengesahan: 'draft',
    tgl_pengesahan: '',
  };
}

export function createStarterBudgetItems(ownerUid: string, schoolId: string): BudgetItem[] {
  const findKeg = (kode: string) =>
    REF_KEGIATAN_LIST.find((k) => k.kode_kegiatan === kode) || REF_KEGIATAN_LIST[0];
  const findBarang = (rekening: string, indexOffset = 0) => {
    const list = MASTER_CATALOG.filter((b) => b.kode_rekening === rekening);
    return list[indexOffset] || MASTER_CATALOG[0];
  };

  const makeItem = (
    id: string,
    kegKode: string,
    rekKode: string,
    itemIdx: number,
    activeMonths: Array<{ m: number; v1: number; s1: string; v2?: number; s2?: string }>
  ): BudgetItem => {
    const keg = findKeg(kegKode);
    const brg = findBarang(rekKode, itemIdx);
    const months = createEmptyMonths(brg.satuan_default, brg.harga_satuan);
    for (const act of activeMonths) {
      months[String(act.m)] = {
        bulan: act.m,
        vol_1: act.v1,
        sat_1: act.s1,
        vol_2: act.v2 || 0,
        sat_2: act.s2 || '',
        vol_3: 0,
        sat_3: '',
        cost_rp: brg.harga_satuan,
        jumlah_rp: 0,
      };
    }
    return recalcBudgetItem({
      id,
      schoolId,
      ownerUid,
      kegiatan_id: keg.id,
      kode_program_snp: keg.kode_program_snp,
      nama_snp: keg.nama_snp,
      kode_komponen: keg.kode_komponen,
      nama_komponen: keg.nama_komponen,
      kode_kegiatan: keg.kode_kegiatan,
      kode_penggunaan: keg.kode_penggunaan,
      uraian_kegiatan: keg.uraian_kegiatan,
      kode_rekening: brg.kode_rekening,
      nama_rekening_induk: brg.nama_rekening_induk,
      kode_anggaran: `${keg.kode_kegiatan} - ${brg.kode_rekening}`,
      barang_id: brg.id_barang,
      kategori: brg.kategori,
      nama_barang: brg.nama_barang,
      uraian_custom: '',
      satuan_default: brg.satuan_default,
      harga_satuan: brg.harga_satuan,
      sumber_dana: 'BOSP REGULER',
      months,
      total_tahap_1: 0,
      total_tahap_2: 0,
      total_tahunan: 0,
      catatan_revisi: '',
      status_revisi: 'none',
    });
  };

  return [
    makeItem(
      'item_starter_01',
      '02.02.01.',
      '5.2.05.01.01.0001',
      2,
      [
        { m: 3, v1: 120, s1: 'Eksemplar' },
        { m: 9, v1: 120, s1: 'Eksemplar' },
      ]
    ),
    makeItem(
      'item_starter_02',
      '06.05.03.',
      '5.1.02.01.01.0024',
      0,
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => ({
        m,
        v1: 6,
        s1: 'Rim',
      }))
    ),
    makeItem(
      'item_starter_03',
      '06.05.11.',
      '5.1.02.04.01.0003',
      0,
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => ({
        m,
        v1: 2,
        s1: 'Org',
        v2: 3,
        s2: 'Hari',
      }))
    ),
    makeItem(
      'item_starter_04',
      '06.07.01.',
      '5.1.02.02.01.0061',
      0,
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => ({
        m,
        v1: 1,
        s1: 'Bulan',
      }))
    ),
    makeItem(
      'item_starter_05',
      '06.07.02.',
      '5.1.02.02.01.0063',
      0,
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => ({
        m,
        v1: 1,
        s1: 'Bulan',
      }))
    ),
    makeItem(
      'item_starter_06',
      '07.12.01.',
      '5.1.01.01.01.0001',
      0,
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => ({
        m,
        v1: 2,
        s1: 'Orang',
        v2: 1,
        s2: 'Bulan',
      }))
    ),
    makeItem(
      'item_starter_07',
      '05.09.02.',
      '5.2.02.10.01.0002',
      1,
      [{ m: 4, v1: 2, s1: 'Unit' }]
    ),
  ];
}
