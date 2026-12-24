import React from 'react';
import { DokumenPelaporanSettings, KasMonthlyOverride } from '../../types/dokumen';
import { BudgetItem, SchoolProfile } from '../../types/rkas';
import { RealisasiStoreState, getTxMetodePembayaran } from '../../types/realisasi';
import { DokumenAggregates } from '../../utils/dokumenCalc';
import {
  formatAngkaId,
  formatTanggalIndo,
  getPartsTanggalIndo,
  terbilangAngka,
} from '../../utils/terbilang';
import { calcMonthJumlah } from '../../utils/rkasMath';

export const DENOM_KERTAS = [100000, 50000, 20000, 10000, 5000, 2000, 1000] as const;
export const DENOM_LOGAM = [1000, 500, 200, 100] as const;

export interface MonthEndDateInfo {
  month: number; // 1..12
  year: number;
  day: number;
  iso: string; // YYYY-MM-DD
  formatted: string; // dd mmmm yyyy
  hari: string;
  bulanNama: string;
  bulanUpper: string;
  dayTerbilang: string;
  yearTerbilang: string;
}

/**
 * Returns exact calendar last day for a given year & month (1..12),
 * e.g. Jan -> 31 Januari, Feb -> 28/29 Februari, Apr -> 30 April, Jun -> 30 Juni.
 */
export function getMonthEndDateInfo(year: number, month: number): MonthEndDateInfo {
  const safeMonth = Math.min(12, Math.max(1, Math.floor(month)));
  const d = new Date(year, safeMonth, 0); // Day 0 of next month = last day of safeMonth
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const iso = `${yyyy}-${mm}-${dd}`;
  const parts = getPartsTanggalIndo(iso);

  return {
    month: safeMonth,
    year: yyyy,
    day: d.getDate(),
    iso,
    formatted: formatTanggalIndo(iso),
    hari: parts.hari,
    bulanNama: parts.bulan,
    bulanUpper: parts.bulan.toUpperCase(),
    dayTerbilang: terbilangAngka(d.getDate()),
    yearTerbilang: terbilangAngka(yyyy),
  };
}

export function getPreviousMonthEndDateInfo(year: number, month: number): MonthEndDateInfo {
  if (month <= 1) return getMonthEndDateInfo(year - 1, 12);
  return getMonthEndDateInfo(year, month - 1);
}

export interface KasMonthSummary {
  month: number;
  dateInfo: MonthEndDateInfo;
  prevDateInfo: MonthEndDateInfo;
  totalPenerimaan: number;
  totalPengeluaran: number;
  saldoBuku: number;
  kertasRows: Array<{ denom: number; qty: number; subtotal: number }>;
  logamRows: Array<{ denom: number; qty: number; subtotal: number }>;
  subJumlahKertas: number;
  subJumlahLogam: number;
  totalTunai: number;
  saldoBank: number;
  suratBerharga: number;
  subJumlahBankDll: number;
  saldoNonTunai: number;
  saldoKasTunai: number;
  regPenerimaan: number;
  regPengeluaran: number;
  regSaldoBuku: number;
  regSaldoKas: number;
  saldoKas: number;
  perbedaan: number;
  penjelasanPerbedaan: string;
}

export function computeKasMonthSummary(opts: {
  school: SchoolProfile;
  settings: DokumenPelaporanSettings;
  agg: DokumenAggregates;
  items: BudgetItem[];
  realisasi: RealisasiStoreState | null;
  month: number;
}): KasMonthSummary {
  const { school, settings, agg, items, realisasi, month } = opts;
  const year = school.tahun_anggaran || 2027;
  const dateInfo = getMonthEndDateInfo(year, month);
  const prevDateInfo = getPreviousMonthEndDateInfo(year, month);
  const override: KasMonthlyOverride = settings.kasMonthlyOverrides?.[String(month)] || {};
  const source = settings.kasDataSource || 'realisasi';

  const sisaLalu = Number(settings.sisaTahunLalu) || 0;

  // Penerimaan cumulative through end of `month` and previous month (`month - 1`)
  let prevPenerimaan = sisaLalu;
  let monthPenerimaan = 0;
  if (source === 'realisasi' && realisasi?.penerimaanDana && realisasi.penerimaanDana.length > 0) {
    for (const entry of realisasi.penerimaanDana) {
      const m = extractMonthFromIso(entry.tanggal);
      const amt = Number(entry.jumlah) || 0;
      const entryMonth = m !== null ? m : entry.tahap === 1 ? 1 : 7;
      if (entryMonth < month) {
        prevPenerimaan += amt;
      } else if (entryMonth === month) {
        monthPenerimaan += amt;
      }
    }
  } else {
    const cumPrev = month <= 1 ? 0 : month - 1 <= 6 ? agg.paguT1 : agg.paguT1 + agg.paguT2;
    const cumCurr = month <= 6 ? agg.paguT1 : agg.paguT1 + agg.paguT2;
    prevPenerimaan += cumPrev;
    monthPenerimaan = Math.max(0, cumCurr - cumPrev);
  }
  const autoPenerimaan = prevPenerimaan + monthPenerimaan;

  // Pengeluaran previous months (`< month`), selected month (`=== month`), and cumulative (`<= month`)
  let prevPengeluaran = 0;
  let monthPengeluaran = 0;
  let cumBelanjaTunai = 0;
  if (source === 'realisasi') {
    for (const tx of realisasi?.transactions || []) {
      const amt = Number(tx.totalRealisasi) || 0;
      if (tx.bulan < month) {
        prevPengeluaran += amt;
      } else if (tx.bulan === month) {
        monthPengeluaran += amt;
      }
      if (tx.bulan <= month && getTxMetodePembayaran(tx) === 'TUNAI') {
        cumBelanjaTunai += amt;
      }
    }
  } else {
    for (const it of items) {
      for (let m = 1; m <= month; m++) {
        const entry = it.months[String(m)];
        if (entry) {
          const amt = calcMonthJumlah(entry);
          if (m < month) prevPengeluaran += amt;
          else if (m === month) monthPengeluaran += amt;
        }
      }
    }
  }
  const autoPengeluaran = prevPengeluaran + monthPengeluaran;

  // Tarik Tunai cumulative through end of `month` (memindahkan Bank/Non Tunai -> Kas Tunai)
  let cumTarikTunai = 0;
  if (source === 'realisasi' && realisasi?.tarikTunai && realisasi.tarikTunai.length > 0) {
    for (const entry of realisasi.tarikTunai) {
      const m = extractMonthFromIso(entry.tanggal);
      if (m !== null && m <= month) {
        cumTarikTunai += Number(entry.jumlah) || 0;
      }
    }
  }

  const totalPenerimaan =
    typeof override.penerimaanOverride === 'number' && Number.isFinite(override.penerimaanOverride)
      ? Math.max(0, Math.round(override.penerimaanOverride))
      : Math.round(autoPenerimaan);

  const totalPengeluaran =
    typeof override.pengeluaranOverride === 'number' && Number.isFinite(override.pengeluaranOverride)
      ? Math.max(0, Math.round(override.pengeluaranOverride))
      : Math.round(autoPengeluaran);

  const saldoBuku = totalPenerimaan - totalPengeluaran;

  // Register Penutupan Kas:
  // - D = saldo Bank + Tunai akhir bulan sebelumnya (+ penerimaan dana pada bulan terpilih)
  // - K = pengeluaran transaksi pada bulan terpilih saja
  // - A = D - K (tetap identik dengan saldo akhir bulan)
  const prevSaldoAkhir = Math.round(prevPenerimaan - prevPengeluaran);
  const regPenerimaan =
    typeof override.penerimaanOverride === 'number' && Number.isFinite(override.penerimaanOverride)
      ? Math.max(0, Math.round(override.penerimaanOverride))
      : Math.round(prevSaldoAkhir + monthPenerimaan);
  const regPengeluaran =
    typeof override.pengeluaranOverride === 'number' && Number.isFinite(override.pengeluaranOverride)
      ? Math.max(0, Math.round(override.pengeluaranOverride))
      : Math.round(monthPengeluaran);
  const regSaldoBuku = regPenerimaan - regPengeluaran;

  const kertasRows = DENOM_KERTAS.map((denom) => {
    const qty = Math.max(0, Math.floor(Number(override.kertas?.[String(denom)]) || 0));
    return { denom, qty, subtotal: qty * denom };
  });
  const logamRows = DENOM_LOGAM.map((denom) => {
    const qty = Math.max(0, Math.floor(Number(override.logam?.[String(denom)]) || 0));
    return { denom, qty, subtotal: qty * denom };
  });

  const subJumlahKertas = kertasRows.reduce((s, r) => s + r.subtotal, 0);
  const subJumlahLogam = logamRows.reduce((s, r) => s + r.subtotal, 0);
  const totalTunai = subJumlahKertas + subJumlahLogam;

  const suratBerharga = Math.max(0, Math.round(Number(override.suratBerharga) || 0));
  const cumSaldoTunai = Math.max(0, Math.round(cumTarikTunai - cumBelanjaTunai));
  const saldoKasTunai = source === 'realisasi' ? cumSaldoTunai : totalTunai;
  const autoSaldoNonTunai =
    source === 'realisasi'
      ? Math.max(0, saldoBuku - cumSaldoTunai)
      : Math.max(0, saldoBuku - totalTunai);

  const saldoBank =
    typeof override.saldoBankOverride === 'number' && Number.isFinite(override.saldoBankOverride)
      ? Math.round(override.saldoBankOverride)
      : Math.max(0, autoSaldoNonTunai - suratBerharga);

  const subJumlahBankDll = saldoBank + suratBerharga;
  const saldoNonTunai = subJumlahBankDll;
  const regSaldoKas = saldoNonTunai + saldoKasTunai;
  const saldoKas = totalTunai + subJumlahBankDll;
  const perbedaan = saldoBuku - saldoKas;

  return {
    month,
    dateInfo,
    prevDateInfo,
    totalPenerimaan,
    totalPengeluaran,
    saldoBuku,
    kertasRows,
    logamRows,
    subJumlahKertas,
    subJumlahLogam,
    totalTunai,
    saldoBank,
    suratBerharga,
    subJumlahBankDll,
    saldoNonTunai,
    saldoKasTunai,
    regPenerimaan,
    regPengeluaran,
    regSaldoBuku,
    regSaldoKas,
    saldoKas,
    perbedaan,
    penjelasanPerbedaan: (override.penjelasanPerbedaan || '').trim(),
  };
}

function extractMonthFromIso(raw: string): number | null {
  const m = (raw || '').trim().match(/^\d{4}[-/](\d{1,2})[-/]\d{1,2}/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 12 ? n : null;
}

function getSumberDanaLabel(school: SchoolProfile, settings: DokumenPelaporanSettings): string {
  const fromSettings = (settings.kasSumberDanaLabel || '').trim();
  if (fromSettings) return fromSettings.toUpperCase();
  const fromSchool = (school.sumber_dana_list?.[0]?.nama || '').trim();
  return (fromSchool || 'BOSP REGULER').toUpperCase();
}

interface KasDocProps {
  school: SchoolProfile;
  settings: DokumenPelaporanSettings;
  agg: DokumenAggregates;
  items: BudgetItem[];
  realisasi: RealisasiStoreState | null;
  months: number[];
}

/* ------------------------------------------------------------------ */
/* 12. BERITA ACARA PEMERIKSAAN KAS (Portrait, 1 Hal. / Bulan)        */
/* ------------------------------------------------------------------ */
export const DocBaPemeriksaanKas: React.FC<KasDocProps> = ({
  school,
  settings,
  agg,
  items,
  realisasi,
  months,
}) => {
  const sumberLabel = getSumberDanaLabel(school, settings);
  const kab = (settings.kabupaten || 'Bandung Barat').replace(/^kabupaten\s+/i, '').trim();
  const skKepsekNo = (settings.skKepsekNomor || '').trim() || '........................';
  const skKepsekTgl = settings.skKepsekTanggal
    ? formatTanggalIndo(settings.skKepsekTanggal)
    : '........................';
  const skBupatiNo = (settings.skBupatiNomor || '').trim() || '........................';
  const skBupatiTgl = settings.skBupatiTanggal
    ? formatTanggalIndo(settings.skBupatiTanggal)
    : '........................';
  const skBendaharaNo =
    (settings.skBendaharaNomor || settings.nomorSk || '').trim() || '........................';
  const skBendaharaTgl = settings.skBendaharaTanggal
    ? formatTanggalIndo(settings.skBendaharaTanggal)
    : settings.tanggalSk
    ? formatTanggalIndo(settings.tanggalSk)
    : '........................';

  return (
    <>
      {months.map((m) => {
        const s = computeKasMonthSummary({ school, settings, agg, items, realisasi, month: m });
        return (
          <section
            key={`ba-kas-${m}`}
            className="doc-sheet doc-sheet-portrait bg-white text-black font-serif"
          >
            <div className="px-6 py-4 text-[10.5pt] leading-[1.45]">
              {/* Title */}
              <div className="text-center font-bold uppercase tracking-wide mb-7">
                <div className="text-[12pt]">BERITA ACARA PEMERIKSAAN KAS</div>
                <div className="text-[11.5pt]">{sumberLabel}</div>
                <div className="text-[9.5pt] mt-0.5">
                  PERIODE : BULAN {s.dateInfo.bulanUpper} {s.dateInfo.year}
                </div>
              </div>

              {/* Opening paragraph */}
              <p className="text-justify mb-5">
                Pada hari ini {s.dateInfo.hari} tanggal {s.dateInfo.dayTerbilang} bulan{' '}
                {s.dateInfo.bulanNama} tahun {s.dateInfo.yearTerbilang}. Yang bertanda tangan di
                bawah ini, kami Kepala Sekolah yang ditunjuk berdasarkan Surat Keputusan Nomor :{' '}
                {skKepsekNo} tanggal {skKepsekTgl}.
              </p>

              {/* Examiner identity */}
              <table className="w-full mb-5 ml-4">
                <tbody>
                  <tr>
                    <td className="w-[180px] py-0.5">Nama</td>
                    <td className="w-[14px]">:</td>
                    <td className="font-bold">{school.nama_kepsek || '[Nama Kepala Sekolah]'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Jabatan</td>
                    <td>:</td>
                    <td>Kepala Sekolah</td>
                  </tr>
                </tbody>
              </table>

              <p className="mb-5">melakukan pemeriksaan kas kepada:</p>

              {/* Treasurer identity */}
              <table className="w-full mb-5 ml-4">
                <tbody>
                  <tr>
                    <td className="w-[180px] py-0.5">Nama</td>
                    <td className="w-[14px]">:</td>
                    <td className="font-bold">{school.nama_bendahara || '[Nama Bendahara]'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Jabatan</td>
                    <td>:</td>
                    <td>Bendahara</td>
                  </tr>
                </tbody>
              </table>

              {/* Appointment reference */}
              <p className="text-justify mb-5">
                yang berdasarkan Surat Keputusan Bupati {kab} Nomor : {skBupatiNo} tanggal{' '}
                {skBupatiTgl} dan Surat Keputusan Kepala Sekolah Nomor : {skBendaharaNo} tanggal{' '}
                {skBendaharaTgl} ditunjuk sebagai Bendahara Bantuan Operasional Satuan Pendidikan
                Tingkat Sekolah Dasar Tahun Anggaran {s.dateInfo.year}.
              </p>

              {/* Findings */}
              <p className="text-justify mb-4">
                Berdasarkan pemeriksaan kas serta bukti-bukti dalam pengurusan itu, kami menemui
                kenyataan sebagai berikut:
              </p>

              <p className="mb-2">
                Jumlah uang yang dihitung dihadapan Bendahara/Pemegang Kas adalah :
              </p>

              <table className="w-full mb-6 text-[10.5pt]">
                <tbody>
                  <tr>
                    <td className="py-0.5 pl-1">a)&nbsp;&nbsp;Uang kertas bank, uang logam</td>
                    <td className="w-[40px] text-left">Rp</td>
                    <td className="w-[140px] text-right font-mono-num">
                      {formatAngkaId(s.totalTunai)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5 pl-1">b)&nbsp;&nbsp;Saldo Bank</td>
                    <td className="text-left">Rp</td>
                    <td className="text-right font-mono-num">{formatAngkaId(s.saldoBank)}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 pl-1">c)&nbsp;&nbsp;Surat berharga, dll.</td>
                    <td className="text-left">Rp</td>
                    <td className="text-right font-mono-num">
                      {formatAngkaId(s.suratBerharga)}
                    </td>
                  </tr>
                  <tr className="font-bold">
                    <td className="py-1.5 text-center">Jumlah</td>
                    <td className="text-left">Rp</td>
                    <td className="text-right font-mono-num">{formatAngkaId(s.saldoKas)}</td>
                  </tr>
                  <tr>
                    <td colSpan={3} className="h-4" />
                  </tr>
                  <tr>
                    <td className="py-0.5">Saldo uang menurut Kas Umum</td>
                    <td className="text-left">Rp</td>
                    <td className="text-right font-mono-num">{formatAngkaId(s.saldoBuku)}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Perbedaan antara saldo Kas dan saldo Buku</td>
                    <td className="text-left">Rp</td>
                    <td className="text-right font-mono-num">{formatAngkaId(s.perbedaan)}</td>
                  </tr>
                </tbody>
              </table>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 mt-12 text-[10.5pt]">
                <div>
                  <div className="h-[22px]" />
                  <div>Bendahara/Pemegang Kas,</div>
                  <div className="h-[88px]" />
                  <div className="font-bold">
                    {school.nama_bendahara || '[Nama Bendahara]'}
                  </div>
                  <div>NIP. {school.nip_bendahara || '—'}</div>
                </div>
                <div className="pl-12">
                  <div className="font-bold">Tanggal : {s.dateInfo.formatted}</div>
                  <div>Kepala Sekolah,</div>
                  <div className="h-[88px]" />
                  <div className="font-bold">
                    {school.nama_kepsek || '[Nama Kepala Sekolah]'}
                  </div>
                  <div>NIP. {school.nip_kepsek || '—'}</div>
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </>
  );
};

/* ------------------------------------------------------------------ */
/* 13. REGISTER PENUTUPAN KAS (Portrait, 1 Hal. / Bulan)              */
/* ------------------------------------------------------------------ */
export const DocRegisterPenutupanKas: React.FC<KasDocProps> = ({
  school,
  settings,
  agg,
  items,
  realisasi,
  months,
}) => {
  const sumberLabel = getSumberDanaLabel(school, settings);

  return (
    <>
      {months.map((m) => {
        const s = computeKasMonthSummary({ school, settings, agg, items, realisasi, month: m });
        return (
          <section
            key={`reg-kas-${m}`}
            className="doc-sheet doc-sheet-portrait bg-white text-black font-serif"
          >
            <div className="px-6 py-4 text-[10pt] leading-[1.4]">
              {/* Title */}
              <div className="text-center font-bold uppercase tracking-wide mb-6">
                <div className="text-[12pt]">REGISTER PENUTUPAN KAS</div>
                <div className="text-[11.5pt]">{sumberLabel}</div>
                <div className="text-[9.5pt] mt-0.5">
                  PERIODE : BULAN {s.dateInfo.bulanUpper} {s.dateInfo.year}
                </div>
              </div>

              {/* Top Summary */}
              <table className="w-full mb-5 text-[10pt]">
                <tbody>
                  <tr>
                    <td className="w-[270px] py-0.5">Tanggal Penutupan Kas</td>
                    <td className="w-[14px]">:</td>
                    <td colSpan={2}>
                      {s.dateInfo.hari}, {s.dateInfo.formatted}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Nama Penutup Kas (Pemegang kas)</td>
                    <td>:</td>
                    <td colSpan={2}>{school.nama_bendahara || '[Nama Bendahara]'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Tanggal penutupan Kas yang lalu</td>
                    <td>:</td>
                    <td colSpan={2}>
                      {s.prevDateInfo.hari}, {s.prevDateInfo.formatted}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Jumlah Total Penerimaan (D)</td>
                    <td>:</td>
                    <td className="w-[34px]">Rp</td>
                    <td className="w-[140px] text-right font-mono-num pr-16">
                      {formatAngkaId(s.regPenerimaan)},-
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5">Jumlah Total Pengeluaran (K)</td>
                    <td>:</td>
                    <td>Rp</td>
                    <td className="text-right font-mono-num pr-16">
                      {formatAngkaId(s.regPengeluaran)},-
                    </td>
                  </tr>
                  <tr className="font-bold">
                    <td className="py-0.5 text-right pr-6">Saldo Buku (A = D - K)</td>
                    <td>:</td>
                    <td>Rp</td>
                    <td className="text-right font-mono-num pr-16">
                      {formatAngkaId(s.regSaldoBuku)},-
                    </td>
                  </tr>
                  <tr className="font-bold">
                    <td className="py-0.5 text-right pr-6">Saldo Kas ( B )</td>
                    <td>:</td>
                    <td>Rp</td>
                    <td className="text-right font-mono-num pr-16">
                      {formatAngkaId(s.regSaldoKas)},-
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Denomination Breakdown */}
              <div className="mb-1 pl-6">Saldo Kas B terdiri dari :</div>

              <table className="w-full text-[9.6pt]">
                <tbody>
                  {/* 1. Uang Kertas */}
                  {s.kertasRows.map((row, idx) => (
                    <tr key={`k-${row.denom}`}>
                      <td className="w-[24px] py-0.5 align-top">{idx === 0 ? '1.' : ''}</td>
                      <td className="w-[145px] py-0.5">Lembaran uang kertas</td>
                      <td className="w-[24px] py-0.5">Rp</td>
                      <td className="w-[74px] py-0.5 text-right font-mono-num pr-2">
                        {formatAngkaId(row.denom)},-
                      </td>
                      <td className="w-[54px] py-0.5 text-center border-b border-dotted border-black font-mono-num">
                        {row.qty}
                      </td>
                      <td className="w-[58px] py-0.5 pl-2">Lembar</td>
                      <td className="w-[24px] py-0.5 border-b border-dotted border-black">Rp</td>
                      <td className="w-[110px] py-0.5 text-right border-b border-dotted border-black font-mono-num">
                        {formatAngkaId(row.subtotal)}
                      </td>
                    </tr>
                  ))}
                  <tr className="font-bold">
                    <td colSpan={6} className="py-1.5 text-center pl-24">
                      Sub Jumlah (1)
                    </td>
                    <td className="py-1.5">Rp</td>
                    <td className="py-1.5 text-right font-mono-num">
                      {formatAngkaId(s.subJumlahKertas)}
                    </td>
                  </tr>

                  <tr>
                    <td colSpan={8} className="h-3" />
                  </tr>

                  {/* 2. Uang Logam */}
                  {s.logamRows.map((row, idx) => (
                    <tr key={`l-${row.denom}`}>
                      <td className="py-0.5 align-top">{idx === 0 ? '2.' : ''}</td>
                      <td className="py-0.5">Keping uang logam</td>
                      <td className="py-0.5">Rp</td>
                      <td className="py-0.5 text-right font-mono-num pr-2">
                        {formatAngkaId(row.denom)},-
                      </td>
                      <td className="py-0.5 text-center border-b border-dotted border-black font-mono-num">
                        {row.qty}
                      </td>
                      <td className="py-0.5 pl-2">Keping</td>
                      <td className="py-0.5 border-b border-dotted border-black">Rp</td>
                      <td className="py-0.5 text-right border-b border-dotted border-black font-mono-num">
                        {formatAngkaId(row.subtotal)}
                      </td>
                    </tr>
                  ))}
                  <tr className="font-bold">
                    <td colSpan={6} className="py-1.5 text-center pl-24">
                      Sub Jumlah (2)
                    </td>
                    <td className="py-1.5">Rp</td>
                    <td className="py-1.5 text-right font-mono-num">
                      {formatAngkaId(s.subJumlahLogam)}
                    </td>
                  </tr>

                  <tr>
                    <td colSpan={8} className="h-3" />
                  </tr>

                  {/* 3. Saldo Bank, Surat Berharga, dll. */}
                  <tr>
                    <td className="py-1">3.</td>
                    <td colSpan={3} className="py-1">
                      Saldo Bank, Surat Berharga, dll.
                    </td>
                    <td colSpan={2} className="py-1 font-bold text-center">
                      Sub Jumlah (3)
                    </td>
                    <td className="py-1 font-bold">Rp</td>
                    <td className="py-1 font-bold text-right font-mono-num">
                      {formatAngkaId(s.subJumlahBankDll)}
                    </td>
                  </tr>

                  <tr>
                    <td colSpan={8} className="h-3" />
                  </tr>

                  <tr className="font-bold">
                    <td colSpan={6} className="py-1 text-right pr-8">
                      Jumlah ( 1 + 2 + 3 )
                    </td>
                    <td className="py-1">Rp</td>
                    <td className="py-1 text-right font-mono-num">
                      {formatAngkaId(s.saldoKas)}
                    </td>
                  </tr>

                  <tr>
                    <td colSpan={8} className="h-3" />
                  </tr>

                  <tr className="font-bold">
                    <td colSpan={6} className="py-1">
                      Perbedaan (A - B)
                    </td>
                    <td className="py-1">Rp</td>
                    <td className="py-1 text-right font-mono-num">
                      {formatAngkaId(s.regSaldoBuku - s.regSaldoKas)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Explanation */}
              <div className="mt-4 flex items-baseline gap-2 text-[9.6pt]">
                <span className="w-[155px] shrink-0">Penjelasan Perbedaan</span>
                <span>:</span>
                <span className="flex-1 border-b border-dotted border-black min-h-[16px] px-1">
                  {s.penjelasanPerbedaan}
                </span>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 mt-10 text-[10pt]">
                <div>
                  <div className="h-[22px]" />
                  <div>Yang diperiksa,</div>
                  <div>Bendahara/Pemegang Kas,</div>
                  <div className="h-[80px]" />
                  <div className="font-bold">
                    {school.nama_bendahara || '[Nama Bendahara]'}
                  </div>
                  <div>NIP. {school.nip_bendahara || '—'}</div>
                </div>
                <div className="pl-12">
                  <div className="font-bold">
                    Tanggal : {s.dateInfo.hari}, {s.dateInfo.formatted}
                  </div>
                  <div>Yang memeriksa</div>
                  <div>Kepala Sekolah,</div>
                  <div className="h-[80px]" />
                  <div className="font-bold">
                    {school.nama_kepsek || '[Nama Kepala Sekolah]'}
                  </div>
                  <div>NIP. {school.nip_kepsek || '—'}</div>
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </>
  );
};
