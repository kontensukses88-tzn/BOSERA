import {
  REALISASI_KATEGORI_LIST,
  RealisasiAnalysisDraftItem,
  RealisasiKategori,
  RealisasiMonthlyLineRow,
  RealisasiTransaction,
} from '../types/realisasi';
import { BudgetItem } from '../types/rkas';
import { calcMonthJumlah } from './rkasMath';

export function classifyRealisasiKategori(
  item: BudgetItem,
  overrides?: Record<string, RealisasiKategori>
): { kategori: RealisasiKategori; overridden: boolean } {
  const override = overrides?.[item.id];
  if (override && REALISASI_KATEGORI_LIST.includes(override)) {
    return { kategori: override, overridden: true };
  }

  const rek = String(item.kode_rekening || '').trim();
  const keg = String(item.kode_kegiatan || '').trim();
  const text = `${item.nama_rekening_induk || ''} ${item.nama_barang || ''} ${item.uraian_kegiatan || ''} ${item.uraian_custom || ''}`.toLowerCase();

  // 1. Buku
  if (
    rek.startsWith('5.2.05') ||
    keg.startsWith('02.02') ||
    /\b(buku|perpustakaan|literasi|eksemplar|ensiklopedia|kamus|novel|cerita anak)\b/.test(text)
  ) {
    return { kategori: 'Buku', overridden: false };
  }

  // 2. Sewa Gedung dan Bangunan
  if (/\bsewa\b/.test(text) && /\b(gedung|bangunan|ruang|aula|tempat|tenda|lapangan)\b/.test(text)) {
    return { kategori: 'Sewa Gedung dan Bangunan', overridden: false };
  }

  // 3. Sewa Peralatan dan Mesin
  if (rek.startsWith('5.1.02.02.04') || /\bsewa\b/.test(text)) {
    return { kategori: 'Sewa Peralatan dan Mesin', overridden: false };
  }

  // 4. Perjalanan Dinas
  if (
    rek.startsWith('5.1.02.04') ||
    /\b(perjalanan dinas|sppd|uang harian|transport|tiket|penginapan|akomodasi|uang saku)\b/.test(
      text
    )
  ) {
    return { kategori: 'Perjalanan Dinas', overridden: false };
  }

  // 5. Kursus Pelatihan / Bimtek
  if (
    /\b(kursus|pelatihan|bimtek|workshop|seminar|diklat|sosialisasi|webinar|lomba|pendaftaran|iht|kkg|mgmp|pendampingan|in house training|uji kompetensi)\b/.test(
      text
    )
  ) {
    return { kategori: 'Kursus Pelatihan / Bimtek', overridden: false };
  }

  // 6. Pemeliharaan Jalan, Jaringan dan Irigasi
  if (
    rek.startsWith('5.1.02.03.04') ||
    (/\b(pemeliharaan|perbaikan|rehabilitasi|instalasi|servis|service)\b/.test(text) &&
      /\b(jalan|jaringan|irigasi|drainase|saluran|listrik|pipa|air bersih|internet|wifi|lan|sanitasi|pagar|kabel)\b/.test(
        text
      ))
  ) {
    return { kategori: 'Pemeliharaan Jalan, Jaringan dan Irigasi', overridden: false };
  }

  // 7. Pemeliharaan Gedung dan Bangunan
  if (
    rek.startsWith('5.1.02.03.03') ||
    keg.startsWith('05.08.01') ||
    /\b(cat tembok|kuas cat|semen|pasir|keramik|plafon|pintu|jendela|atap|genteng|toilet|wc|kamar mandi|teralis|tukang cat|bangunan|gedung|ruang kelas|kran|plug kran|lampu led|lampu listrik|engsel|kunci pintu|kaca jendela|pelitur)\b/.test(
      text
    ) ||
    (/\b(pemeliharaan|perbaikan|pengecatan|rehab|rehabilitasi)\b/.test(text) &&
      /\b(gedung|bangunan|ruang|sekolah|halaman|prasarana|lahan)\b/.test(text))
  ) {
    return { kategori: 'Pemeliharaan Gedung dan Bangunan', overridden: false };
  }

  // 8. Pemeliharaan Alat dan Mesin
  if (
    rek.startsWith('5.1.02.03.02') ||
    rek.startsWith('5.1.02.03.') ||
    /\b(pemeliharaan|service|servis|perbaikan|reparasi|sparepart|suku cadang|oli)\b/.test(text)
  ) {
    return { kategori: 'Pemeliharaan Alat dan Mesin', overridden: false };
  }

  // 9. Modal (non-buku capital expenditure)
  if (item.kategori === 'MODAL' || rek.startsWith('5.2')) {
    return { kategori: 'Modal', overridden: false };
  }

  // 10. ATK dan Penggandaan
  if (
    rek === '5.1.02.01.01.0024' ||
    rek === '5.1.02.01.01.0025' ||
    rek === '5.1.02.01.01.0026' ||
    /\b(atk|alat tulis|kertas|hvs|tinta|toner|cartridge|fotokopi|foto copy|penggandaan|penjilidan|jilid|map|amplop|spidol|pensil|pulpen|bolpoin|penghapus|penggaris|binder|staples|steples|materai|cetak soal|cetak|lakban|lem kertas|gunting|buku tulis|buku gambar|cap|stempel|bantalan|bantex|ordner)\b/.test(
      text
    )
  ) {
    return { kategori: 'ATK dan Penggandaan', overridden: false };
  }

  // 11. Jasa Kantor (Honor, Daya & Jasa, Internet, Tenaga Administrasi, dll.)
  if (
    rek.startsWith('5.1.01') ||
    rek.startsWith('5.1.02.02') ||
    /\b(honor|honorarium|gaji|upah|jasa|daya dan jasa|listrik|pln|air|pdam|internet|indihome|telepon|langganan|kebersihan|keamanan|satpam|narasumber|tenaga administrasi|operator|pustakawan|pengiriman|pos|ekspedisi|retribusi)\b/.test(
      text
    )
  ) {
    return { kategori: 'Jasa Kantor', overridden: false };
  }

  // 12. Habis Pakai (default)
  return { kategori: 'Habis Pakai', overridden: false };
}

export function buildRealisasiMonthlyRows(
  items: BudgetItem[],
  transactions: RealisasiTransaction[],
  analysisQueue: RealisasiAnalysisDraftItem[],
  categoryOverrides: Record<string, RealisasiKategori>
): RealisasiMonthlyLineRow[] {
  const realizedByKey = new Map<string, number>();
  const datesByKey = new Map<string, Set<string>>();
  for (const tx of transactions) {
    const txTanggal = (tx.tanggal || '').trim();
    for (const ti of tx.items) {
      realizedByKey.set(ti.key, (realizedByKey.get(ti.key) || 0) + (Number(ti.jumlahRealisasi) || 0));
      if (txTanggal) {
        let dSet = datesByKey.get(ti.key);
        if (!dSet) {
          dSet = new Set<string>();
          datesByKey.set(ti.key, dSet);
        }
        dSet.add(txTanggal);
      }
    }
  }

  const queueSet = new Set(analysisQueue.map((q) => q.key));
  const rows: RealisasiMonthlyLineRow[] = [];

  for (const item of items) {
    const { kategori, overridden } = classifyRealisasiKategori(item, categoryOverrides);

    for (let m = 1; m <= 12; m++) {
      const entry = item.months[String(m)];
      if (!entry) continue;
      const jumlahRencana = calcMonthJumlah(entry);
      if (jumlahRencana <= 0) continue;

      const vols = [entry.vol_1, entry.vol_2, entry.vol_3].filter(
        (v) => typeof v === 'number' && Number.isFinite(v) && v > 0
      );
      const volRencana = vols.length > 0 ? vols.reduce((a, b) => a * b, 1) : 0;
      const hargaSatuan =
        typeof entry.cost_rp === 'number' && entry.cost_rp > 0 ? entry.cost_rp : item.harga_satuan;

      const key = `${item.id}__${m}`;
      const sudahRealisasi = realizedByKey.get(key) || 0;
      const sisa = Math.max(0, jumlahRencana - sudahRealisasi);
      const inQueue = queueSet.has(key);

      let status: RealisasiMonthlyLineRow['status'] = 'BELUM';
      if (sudahRealisasi >= jumlahRencana && jumlahRencana > 0) status = 'SELESAI';
      else if (sudahRealisasi > 0) status = 'SEBAGIAN';
      else if (inQueue) status = 'ANALISIS';

      rows.push({
        key,
        itemId: item.id,
        bulan: m,
        tahap: m <= 6 ? 1 : 2,
        kodeAnggaran: item.kode_anggaran,
        kodeKegiatan: item.kode_kegiatan,
        kodeRekening: item.kode_rekening,
        namaBarang: item.nama_barang,
        uraianKegiatan: item.uraian_kegiatan,
        uraianCustom: item.uraian_custom || '',
        sumberDana: item.sumber_dana,
        kategori,
        isKategoriOverridden: overridden,
        volRencana,
        sat: entry.sat_1 || item.satuan_default || 'Unit',
        hargaSatuan,
        jumlahRencana,
        sudahRealisasi,
        sisa,
        tanggalRealisasiList: Array.from(datesByKey.get(key) || []).sort(),
        inQueue,
        status,
      });
    }
  }

  return rows.sort(
    (a, b) =>
      a.bulan - b.bulan ||
      a.kodeAnggaran.localeCompare(b.kodeAnggaran) ||
      a.namaBarang.localeCompare(b.namaBarang)
  );
}

export interface RealisasiKategoriRecapRow {
  kategori: RealisasiKategori;
  lineCount: number;
  rencana: number;
  realisasi: number;
  sisa: number;
  persenSerapan: number;
}

export function buildRealisasiKategoriRecap(
  rows: RealisasiMonthlyLineRow[]
): RealisasiKategoriRecapRow[] {
  const map = new Map<RealisasiKategori, RealisasiKategoriRecapRow>();
  for (const k of REALISASI_KATEGORI_LIST) {
    map.set(k, {
      kategori: k,
      lineCount: 0,
      rencana: 0,
      realisasi: 0,
      sisa: 0,
      persenSerapan: 0,
    });
  }

  for (const r of rows) {
    const rec = map.get(r.kategori);
    if (!rec) continue;
    rec.lineCount += 1;
    rec.rencana += r.jumlahRencana;
    rec.realisasi += r.sudahRealisasi;
    rec.sisa += r.sisa;
  }

  return REALISASI_KATEGORI_LIST.map((k) => {
    const rec = map.get(k)!;
    return {
      ...rec,
      persenSerapan: rec.rencana > 0 ? (rec.realisasi / rec.rencana) * 100 : 0,
    };
  });
}

export function makeCategoryBadgeClass(kategori: RealisasiKategori): string {
  switch (kategori) {
    case 'Buku':
      return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    case 'Modal':
      return 'bg-purple-50 text-purple-800 border-purple-200';
    case 'ATK dan Penggandaan':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'Jasa Kantor':
      return 'bg-blue-50 text-blue-900 border-blue-200';
    case 'Perjalanan Dinas':
      return 'bg-cyan-50 text-cyan-800 border-cyan-200';
    case 'Kursus Pelatihan / Bimtek':
      return 'bg-violet-50 text-violet-800 border-violet-200';
    case 'Pemeliharaan Gedung dan Bangunan':
      return 'bg-amber-50 text-amber-900 border-amber-200';
    case 'Pemeliharaan Alat dan Mesin':
      return 'bg-orange-50 text-orange-800 border-orange-200';
    case 'Pemeliharaan Jalan, Jaringan dan Irigasi':
      return 'bg-yellow-50 text-yellow-900 border-yellow-200';
    case 'Sewa Peralatan dan Mesin':
      return 'bg-teal-50 text-teal-800 border-teal-200';
    case 'Sewa Gedung dan Bangunan':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}
