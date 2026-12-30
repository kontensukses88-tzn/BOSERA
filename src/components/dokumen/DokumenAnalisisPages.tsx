import React from 'react';
import { DokumenPelaporanSettings } from '../../types/dokumen';
import { BudgetItem, HonorEntry, HonorKelompok, SchoolProfile } from '../../types/rkas';
import { DokumenAggregates } from '../../utils/dokumenCalc';
import {
  AnalysisCategoryResult,
  computeBudgetAnalysis,
} from '../../utils/rkasAnalysis';
import { formatAngkaId, formatTanggalIndo } from '../../utils/terbilang';
import { KabupatenLogo } from './KabupatenLogo';

interface DocAnalisisProps {
  school: SchoolProfile;
  settings: DokumenPelaporanSettings;
  agg: DokumenAggregates;
  items: BudgetItem[];
  honorEntries?: HonorEntry[];
}

const getScaledLogoSize = (basePx: number, logoScale?: number, maxPx = 150): number => {
  const pct = Math.min(220, Math.max(60, Number(logoScale) || 125));
  return Math.min(maxPx, Math.round((basePx * pct) / 100));
};

const AnalisisKopSurat: React.FC<{
  school: SchoolProfile;
  settings: DokumenPelaporanSettings;
}> = ({ school, settings }) => {
  const logoPx = getScaledLogoSize(62, settings.logoScale, 140);
  return (
    <div className="mb-2">
      <div className="flex items-center gap-3 pb-1.5">
        <KabupatenLogo customLogoUrl={settings.logoDataUrl} sizePx={logoPx} />
        <div className="flex-1 text-center leading-tight min-w-0">
          <div className="text-[11.5pt] font-medium tracking-wide uppercase text-black">
            PEMERINTAH KABUPATEN {settings.kabupaten.toUpperCase()}
          </div>
          <div className="text-[13.5pt] font-bold uppercase tracking-wide text-black mt-0.5">
            {school.nama_sekolah}
          </div>
          <div className="text-[7.5pt] text-black mt-0.5">
            Alamat: {settings.alamatSekolah}
          </div>
          {settings.emailSekolah && (
            <div className="text-[7.5pt] text-black">
              Email: <span className="text-blue-700 underline">{settings.emailSekolah}</span>
            </div>
          )}
        </div>
        <div className="shrink-0" style={{ width: logoPx }} aria-hidden="true" />
      </div>
      <div className="border-t-[2.5px] border-black" />
      <div className="border-t border-black mt-[1.5px]" />
    </div>
  );
};

const AnalisisSignatures: React.FC<{
  school: SchoolProfile;
  settings: DokumenPelaporanSettings;
}> = ({ school, settings }) => {
  const tglTtd = formatTanggalIndo(settings.tanggalDokumen);
  return (
    <div className="print-break-inside-avoid grid grid-cols-3 gap-4 mt-4 text-[8.5pt] text-black">
      {[
        { prefix: 'Mengetahui,', role: 'Pengawas Bina,', name: school.nama_pengawas || '........................', nip: school.nip_pengawas || '-' },
        { prefix: '', role: 'Kepala Sekolah,', name: school.nama_kepsek, nip: school.nip_kepsek || '-', underline: true },
        { prefix: `${settings.kabupaten}, ${tglTtd}`, role: 'Bendahara,', name: school.nama_bendahara, nip: school.nip_bendahara || '-' },
      ].map((sig) => (
        <div key={sig.role} className="flex flex-col items-center text-center leading-snug">
          <div className="h-[2.7em] flex flex-col justify-end w-full">
            {sig.prefix ? (
              <div className="whitespace-nowrap">{sig.prefix}</div>
            ) : (
              <div className="invisible select-none">-</div>
            )}
            <div className="whitespace-nowrap">{sig.role}</div>
          </div>
          <div className="h-[48px]" />
          <div className={`font-bold whitespace-nowrap ${sig.underline ? 'underline' : ''}`}>
            {sig.name}
          </div>
          <div className="text-[8pt] whitespace-nowrap min-h-[1.3em]">
            {sig.nip !== undefined ? `NIP. ${sig.nip}` : ''}
          </div>
        </div>
      ))}
    </div>
  );
};

const RingkasanKepatuhanTable: React.FC<{
  result: AnalysisCategoryResult;
  totalPagu: number;
  title: string;
  headerBg: string;
}> = ({ result, totalPagu, title, headerBg }) => {
  const isMax = result.config.ruleType === 'MAX';
  const thresholdPct = result.config.thresholdPercent || 0;
  const isViolation = result.status === 'violation';
  const gapLabel = isMax
    ? result.gapAmount >= 0
      ? `Sisa Batas Maksimal`
      : `Melebihi Batas Maksimal`
    : result.gapAmount >= 0
    ? `Melampaui Target Minimal`
    : `Kekurangan dari Target Minimal`;

  return (
    <div className="mb-2.5 print-break-inside-avoid">
      <div
        className="doc-table-title text-black font-bold text-[8pt] px-2.5 py-1 uppercase"
        style={{ backgroundColor: headerBg }}
      >
        {title}
      </div>
      <table className="doc-table text-[8pt]">
        <thead>
          <tr className="bg-white">
            <th className="px-2 py-1 text-left font-bold">Uraian Indikator</th>
            <th className="px-2 py-1 text-right font-bold w-[116px] whitespace-nowrap">
              Tahap 1 (Rp)
            </th>
            <th className="px-2 py-1 text-right font-bold w-[116px] whitespace-nowrap">
              Tahap 2 (Rp)
            </th>
            <th className="px-2 py-1 text-right font-bold w-[124px] whitespace-nowrap">
              Total / Nilai (Rp)
            </th>
            <th className="px-2 py-1 text-right font-bold w-[68px] whitespace-nowrap">
              % Pagu
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="bg-white">
            <td className="px-2 py-1">Total Pagu Penerimaan Dana BOS Reguler</td>
            <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap">
              –
            </td>
            <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap">
              –
            </td>
            <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap font-semibold">
              {formatAngkaId(totalPagu)}
            </td>
            <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap">100,00%</td>
          </tr>
          <tr className="bg-white">
            <td className="px-2 py-1">
              {isMax
                ? `Batas Maksimal Sesuai Juknis (${thresholdPct}% dari Pagu)`
                : `Target Minimal Sesuai Juknis (${thresholdPct}% dari Pagu)`}
            </td>
            <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap">–</td>
            <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap">–</td>
            <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap font-semibold">
              {formatAngkaId(result.thresholdAmount)}
            </td>
            <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap">
              {thresholdPct.toFixed(2).replace('.', ',')}%
            </td>
          </tr>
          <tr className="bg-[#fff2cc] font-bold">
            <td className="px-2 py-1">
              Total Rencana {result.config.shortLabel} pada RKAS ({result.items.length} item)
            </td>
            <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap">
              {formatAngkaId(result.tahap1)}
            </td>
            <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap">
              {formatAngkaId(result.tahap2)}
            </td>
            <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap">
              {formatAngkaId(result.total)}
            </td>
            <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap">
              {result.percentOfPagu.toFixed(2).replace('.', ',')}%
            </td>
          </tr>
          <tr className="bg-white">
            <td className="px-2 py-1 font-semibold">
              {gapLabel}{' '}
              <span
                className={`ml-1 font-bold ${isViolation ? 'text-red-700' : 'text-emerald-800'}`}
              >
                ({result.statusLabel})
              </span>
            </td>
            <td colSpan={2} className="px-2 py-1 text-[7.5pt] italic text-black">
              Kriteria: {result.config.criteriaSummary}
            </td>
            <td
              className={`px-2 py-1 text-right font-mono-num font-bold whitespace-nowrap ${
                isViolation ? 'text-red-700' : 'text-emerald-800'
              }`}
            >
              {formatAngkaId(Math.abs(result.gapAmount))}
            </td>
            <td
              className={`px-2 py-1 text-right font-mono-num font-bold whitespace-nowrap ${
                isViolation ? 'text-red-700' : 'text-emerald-800'
              }`}
            >
              {totalPagu > 0
                ? `${Math.abs((result.gapAmount / totalPagu) * 100)
                    .toFixed(2)
                    .replace('.', ',')}%`
                : '0,00%'}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};

const RincianItemsTable: React.FC<{
  result: AnalysisCategoryResult;
  totalPagu: number;
  title: string;
  headerBg: string;
  emptyLabel: string;
  itemColumnLabel?: string;
  showKegiatanSubtext?: boolean;
}> = ({
  result,
  totalPagu,
  title,
  headerBg,
  emptyLabel,
  itemColumnLabel = 'Rincian Barang / Kegiatan',
  showKegiatanSubtext = true,
}) => (
  <div className="mb-2">
    <div
      className="doc-table-title text-black font-bold text-[8pt] px-2.5 py-1 uppercase"
      style={{ backgroundColor: headerBg }}
    >
      {title}
    </div>
    <table className="doc-table text-[7.8pt]">
      <thead>
        <tr className="bg-white">
          <th className="px-1.5 py-1 text-center font-bold w-[28px]">No</th>
          <th className="px-2 py-1 text-left font-bold">
            {itemColumnLabel}
          </th>
          <th className="px-1.5 py-1 text-right font-bold w-[72px] whitespace-nowrap">
            Harga (Rp)
          </th>
          <th className="px-1.5 py-1 text-right font-bold w-[74px] whitespace-nowrap">
            Tahap 1 (Rp)
          </th>
          <th className="px-1.5 py-1 text-right font-bold w-[74px] whitespace-nowrap">
            Tahap 2 (Rp)
          </th>
          <th className="px-1.5 py-1 text-right font-bold w-[78px] whitespace-nowrap">
            Total (Rp)
          </th>
          <th className="px-1.5 py-1 text-right font-bold w-[46px] whitespace-nowrap">
            % Pagu
          </th>
        </tr>
      </thead>
      <tbody>
        {result.items.length === 0 ? (
          <tr className="bg-white">
            <td colSpan={7} className="px-3 py-4 text-center italic text-black">
              {emptyLabel}
            </td>
          </tr>
        ) : (
          result.items.map((item, idx) => {
            const pct = totalPagu > 0 ? (item.total_tahunan / totalPagu) * 100 : 0;
            return (
              <tr key={item.id} className="bg-white">
                <td className="px-1.5 py-[3px] text-center align-middle">{idx + 1}</td>
                <td className="px-2 py-[3px] leading-snug align-middle">
                  <div className={showKegiatanSubtext ? 'font-semibold' : 'font-normal'}>
                    {item.nama_barang}
                  </div>
                  {showKegiatanSubtext && (
                    <div className="text-[7pt] text-black leading-tight">
                      {item.uraian_kegiatan}
                      {item.uraian_custom ? ` · ${item.uraian_custom}` : ''}
                    </div>
                  )}
                </td>
                <td className="px-1.5 py-[3px] text-right font-mono-num whitespace-nowrap align-middle">
                  {formatAngkaId(item.harga_satuan)}
                </td>
                <td className="px-1.5 py-[3px] text-right font-mono-num whitespace-nowrap align-middle">
                  {formatAngkaId(item.total_tahap_1)}
                </td>
                <td className="px-1.5 py-[3px] text-right font-mono-num whitespace-nowrap align-middle">
                  {formatAngkaId(item.total_tahap_2)}
                </td>
                <td className="px-1.5 py-[3px] text-right font-mono-num font-semibold whitespace-nowrap align-middle">
                  {formatAngkaId(item.total_tahunan)}
                </td>
                <td className="px-1.5 py-[3px] text-right font-mono-num whitespace-nowrap align-middle">
                  {pct.toFixed(2).replace('.', ',')}%
                </td>
              </tr>
            );
          })
        )}
        <tr className="bg-[#fff2cc] font-bold">
          <td colSpan={3} className="px-2 py-1 text-right uppercase">
            Total {result.config.shortLabel} (Rp)
          </td>
          <td className="px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
            {formatAngkaId(result.tahap1)}
          </td>
          <td className="px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
            {formatAngkaId(result.tahap2)}
          </td>
          <td className="px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
            {formatAngkaId(result.total)}
          </td>
          <td className="px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
            {result.percentOfPagu.toFixed(2).replace('.', ',')}%
          </td>
        </tr>
      </tbody>
    </table>
  </div>
);

const HONOR_GROUPS: Array<{
  kelompok: HonorKelompok;
  title: string;
  hasNuptk: boolean;
  headerBg: string;
}> = [
  {
    kelompok: 'guru_nuptk',
    title: '1. Guru Aktif di Dapodik dan Ber-NUPTK',
    hasNuptk: true,
    headerBg: '#C6E0B4',
  },
  {
    kelompok: 'tendik',
    title: '2. Tenaga Kependidikan',
    hasNuptk: false,
    headerBg: '#C6E0B4',
  },
  {
    kelompok: 'penunjang',
    title: '3. Tenaga Penunjang / Pelaksana',
    hasNuptk: false,
    headerBg: '#C6E0B4',
  },
  {
    kelompok: 'p3k_pw',
    title: '4. ASN P3K-PW Guru/Tendik (Non-Serdik)',
    hasNuptk: false,
    headerBg: '#FFFF00',
  },
];

/* ------------------------------------------------------------------ */
/* 8. CETAK ANALISIS HONOR (Portrait, 1 Halaman / Fit-to-Page)        */
/* ------------------------------------------------------------------ */
export const DocAnalisisHonor: React.FC<DocAnalisisProps> = ({
  school,
  settings,
  agg,
  items,
  honorEntries = [],
}) => {
  const analysis = computeBudgetAnalysis(items, agg.totalPagu);
  const honorRes = analysis.find((r) => r.config.id === 'honor')!;
  const totalHonorDaftar = honorEntries.reduce((a, b) => a + (Number(b.honor_per_tahun) || 0), 0);

  return (
    <section className="doc-sheet doc-sheet-portrait bg-white text-black">
      <AnalisisKopSurat school={school} settings={settings} />

      <div className="text-center font-bold uppercase leading-snug mb-3">
        <div className="text-[11.5pt] tracking-wide underline">
          ANALISIS PEMBAYARAN HONORARIUM (GTT / PTT / NARASUMBER)
        </div>
        <div className="text-[9.5pt] mt-0.5">
          BANTUAN OPERASIONAL SATUAN PENDIDIKAN (BOSP) TAHUN ANGGARAN {school.tahun_anggaran}
        </div>
        <div className="text-[8pt] font-normal mt-0.5">
          NPSN: {school.npsn} · {school.nama_sekolah} · Kecamatan {settings.tempatTetapSk || school.kecamatan}
        </div>
      </div>

      <RingkasanKepatuhanTable
        result={honorRes}
        totalPagu={agg.totalPagu}
        title="A. RINGKASAN KEPATUHAN BATAS MAKSIMAL HONORARIUM (MAKS. 20% PAGU)"
        headerBg="#00b0f0"
      />

      {honorEntries.length > 0 && (
        <div className="mb-3">
          <div className="doc-table-title bg-[#C6E0B4] text-black font-bold text-[8pt] px-2.5 py-1 uppercase">
            B. DAFTAR PENERIMA HONORARIUM PER KELOMPOK (DATA ANALISIS HONOR)
          </div>
          <div className="space-y-2 mt-1.5">
            {HONOR_GROUPS.map((grp) => {
              const rows = honorEntries.filter((e) => e.kelompok === grp.kelompok);
              if (rows.length === 0) return null;
              const subMonth = rows.reduce((a, b) => a + (Number(b.honor_per_bulan) || 0), 0);
              const subYear = rows.reduce((a, b) => a + (Number(b.honor_per_tahun) || 0), 0);
              return (
                <table key={grp.kelompok} className="doc-table text-[7.6pt]">
                  <thead>
                    <tr style={{ backgroundColor: grp.headerBg }}>
                      <th colSpan={grp.hasNuptk ? 6 : 5} className="px-2 py-1 text-left font-bold">
                        {grp.title}
                      </th>
                    </tr>
                    <tr className="bg-white">
                      <th className="px-1.5 py-1 text-center font-bold w-[26px]">No</th>
                      <th className="px-2 py-1 text-left font-bold">Nama Lengkap</th>
                      {grp.hasNuptk && (
                        <th className="px-1.5 py-1 text-center font-bold w-[104px] whitespace-nowrap">
                          NUPTK
                        </th>
                      )}
                      <th className="px-2 py-1 text-left font-bold w-[140px]">Jabatan / Tugas</th>
                      <th className="px-1.5 py-1 text-right font-bold w-[90px] whitespace-nowrap">
                        Per Bulan (Rp)
                      </th>
                      <th className="px-1.5 py-1 text-right font-bold w-[96px] whitespace-nowrap">
                        Per Tahun (Rp)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={r.id} className="bg-white">
                        <td className="px-1.5 py-1 text-center">{i + 1}</td>
                        <td className="px-2 py-1 font-medium">{r.nama || '–'}</td>
                        {grp.hasNuptk && (
                          <td className="px-1.5 py-1 text-center font-mono-num whitespace-nowrap">
                            {r.nuptk || '–'}
                          </td>
                        )}
                        <td className="px-2 py-1">{r.jabatan || '–'}</td>
                        <td className="px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
                          {formatAngkaId(r.honor_per_bulan)}
                        </td>
                        <td className="px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
                          {formatAngkaId(r.honor_per_tahun)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-white font-bold">
                      <td colSpan={grp.hasNuptk ? 4 : 3} className="px-2 py-1 text-right">
                        Subtotal {grp.title}
                      </td>
                      <td className="px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
                        {formatAngkaId(subMonth)}
                      </td>
                      <td className="px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
                        {formatAngkaId(subYear)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              );
            })}
            <table className="doc-table text-[8pt]">
              <tbody>
                <tr className="bg-[#fff2cc] font-bold">
                  <td className="px-2 py-1 text-right uppercase">
                    Total Daftar Penerima Honorarium ({honorEntries.length} orang / tahun)
                  </td>
                  <td className="px-1.5 py-1 text-right font-mono-num w-[96px] whitespace-nowrap">
                    {formatAngkaId(totalHonorDaftar)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      <RincianItemsTable
        result={honorRes}
        totalPagu={agg.totalPagu}
        title={
          honorEntries.length > 0
            ? 'C. RINCIAN ITEM HONORARIUM PADA KERTAS KERJA RKAS'
            : 'B. RINCIAN ITEM HONORARIUM PADA KERTAS KERJA RKAS'
        }
        headerBg="#ffe699"
        itemColumnLabel="Rincian Honorarium / Kegiatan"
        emptyLabel="Belum ada rincian pembayaran honorarium pada Kertas Kerja RKAS."
      />

      <div className="print-break-inside-avoid">
        <div className="text-[7.8pt] leading-snug border border-black p-2 bg-white mt-2">
          <strong>Catatan Analisis:</strong> {honorRes.recommendation}
        </div>

        <AnalisisSignatures school={school} settings={settings} />
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* 9. CETAK ANALISIS BUKU (Portrait, 1 Halaman)                      */
/* ------------------------------------------------------------------ */
export const DocAnalisisBuku: React.FC<DocAnalisisProps> = ({
  school,
  settings,
  agg,
  items,
}) => {
  const analysis = computeBudgetAnalysis(items, agg.totalPagu);
  const bukuRes = analysis.find((r) => r.config.id === 'buku')!;

  return (
    <section className="doc-sheet doc-sheet-portrait bg-white text-black">
      <AnalisisKopSurat school={school} settings={settings} />

      <div className="text-center font-bold uppercase leading-snug mb-3">
        <div className="text-[11.5pt] tracking-wide underline">
          ANALISIS PENGADAAN BUKU & PENGEMBANGAN PERPUSTAKAAN
        </div>
        <div className="text-[9.5pt] mt-0.5">
          BANTUAN OPERASIONAL SATUAN PENDIDIKAN (BOSP) TAHUN ANGGARAN {school.tahun_anggaran}
        </div>
        <div className="text-[8pt] font-normal mt-0.5">
          NPSN: {school.npsn} · {school.nama_sekolah} · Kecamatan {settings.tempatTetapSk || school.kecamatan}
        </div>
      </div>

      <RingkasanKepatuhanTable
        result={bukuRes}
        totalPagu={agg.totalPagu}
        title="A. RINGKASAN KEPATUHAN TARGET MINIMAL BUKU & PERPUSTAKAAN (MIN. 10% PAGU)"
        headerBg="#00b0f0"
      />

      <RincianItemsTable
        result={bukuRes}
        totalPagu={agg.totalPagu}
        title="B. RINCIAN PENGADAAN BUKU & PERPUSTAKAAN PADA KERTAS KERJA RKAS"
        headerBg="#ffe699"
        itemColumnLabel="Judul Buku"
        showKegiatanSubtext={false}
        emptyLabel="Belum ada rincian pengadaan buku atau perpustakaan pada Kertas Kerja RKAS."
      />

      <div className="print-break-inside-avoid">
        <div className="text-[7.8pt] leading-snug border border-black p-2 bg-white mt-2">
          <strong>Catatan Analisis:</strong> {bukuRes.recommendation}
        </div>

        <AnalisisSignatures school={school} settings={settings} />
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* 10. CETAK ANALISIS PEMELIHARAAN (Portrait, 1 Halaman)              */
/* ------------------------------------------------------------------ */
export const DocAnalisisPemeliharaan: React.FC<DocAnalisisProps> = ({
  school,
  settings,
  agg,
  items,
}) => {
  const analysis = computeBudgetAnalysis(items, agg.totalPagu);
  const pemeliharaanRes = analysis.find((r) => r.config.id === 'pemeliharaan_gedung')!;

  return (
    <section className="doc-sheet doc-sheet-portrait bg-white text-black">
      <AnalisisKopSurat school={school} settings={settings} />

      <div className="text-center font-bold uppercase leading-snug mb-3">
        <div className="text-[11.5pt] tracking-wide underline">
          ANALISIS PEMELIHARAAN SARANA DAN PRASARANA SEKOLAH
        </div>
        <div className="text-[9.5pt] mt-0.5">
          BANTUAN OPERASIONAL SATUAN PENDIDIKAN (BOSP) TAHUN ANGGARAN {school.tahun_anggaran}
        </div>
        <div className="text-[8pt] font-normal mt-0.5">
          NPSN: {school.npsn} · {school.nama_sekolah} · Kecamatan {settings.tempatTetapSk || school.kecamatan}
        </div>
      </div>

      <RingkasanKepatuhanTable
        result={pemeliharaanRes}
        totalPagu={agg.totalPagu}
        title="A. RINGKASAN KEPATUHAN BATAS MAKSIMAL PEMELIHARAAN (MAKS. 20% PAGU)"
        headerBg="#00b0f0"
      />

      <RincianItemsTable
        result={pemeliharaanRes}
        totalPagu={agg.totalPagu}
        title="B. RINCIAN PEMELIHARAAN SARANA & PRASARANA PADA KERTAS KERJA RKAS"
        headerBg="#ffe699"
        itemColumnLabel="Rincian Pekerjaan / Barang"
        emptyLabel="Belum ada rincian pemeliharaan sarana dan prasarana sekolah pada Kertas Kerja RKAS."
      />

      <div className="print-break-inside-avoid">
        <div className="text-[7.8pt] leading-snug border border-black p-2 bg-white mt-2">
          <strong>Catatan Analisis:</strong> {pemeliharaanRes.recommendation}
        </div>

        <AnalisisSignatures school={school} settings={settings} />
      </div>
    </section>
  );
};
