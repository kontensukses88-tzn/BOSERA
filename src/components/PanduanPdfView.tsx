import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  CloudUpload,
  Database,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HelpCircle,
  Lock,
  Pencil,
  Printer,
  ShieldCheck,
  Store,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SchoolProfile } from '../types/rkas';
import cover3dImg from '../assets/images/guide3d_cover_layout_1798367242728.jpg';
import setup3dImg from '../assets/images/guide3d_setup_modules_1798367242701.jpg';
import rkas3dImg from '../assets/images/guide3d_rkas_engine_1798367244927.jpg';
import realisasi3dImg from '../assets/images/guide3d_realisasi_pipeline_1798367244814.jpg';
import docs3dImg from '../assets/images/guide3d_documents_3d_1798367246118.jpg';
import reporting3dImg from '../assets/images/guide3d_reporting_cloud_1798367244551.jpg';

interface PanduanPdfViewProps {
  school: SchoolProfile;
}

type GuideSectionFilter = 'ALL' | 'INTRO' | 'PLAN' | 'REALISASI' | 'REPORT';

const ZOOM_LEVELS = [40, 50, 60, 75, 85, 100] as const;
const TOTAL_PAGES = 18;

const Guide3DImage: React.FC<{
  src: string;
  alt: string;
  caption?: string;
  aspectClass?: string;
}> = ({ src, alt, caption, aspectClass = 'aspect-[16/7.2]' }) => {
  const [failed, setFailed] = useState(false);
  return (
    <figure className="my-2 print-break-inside-avoid">
      <div className={`w-full ${aspectClass} rounded-xl card-3d overflow-hidden p-1 bg-white`}>
        <div className="w-full h-full rounded-lg overflow-hidden bg-slate-50 flex items-center justify-center">
          {!failed ? (
            <img
              src={src}
              alt={alt}
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-1.5 text-slate-400 p-4 text-center">
              <BookOpen className="w-7 h-7" />
              <span className="text-[8.5pt] font-medium text-slate-600">{alt}</span>
            </div>
          )}
        </div>
      </div>
      {caption && (
        <figcaption className="text-[7.2pt] text-slate-500 italic mt-1 text-center">
          {caption}
        </figcaption>
      )}
    </figure>
  );
};

const PageHeader: React.FC<{
  chapter: string;
  title: string;
  subtitle?: string;
}> = ({ chapter, title, subtitle }) => (
  <div className="border-b-2 border-slate-200 pb-1.5 mb-2.5 flex items-end justify-between gap-3">
    <div className="min-w-0">
      <div className="text-[7.1pt] font-bold tracking-widest text-blue-900 uppercase">
        {chapter}
      </div>
      <div className="text-[11.5pt] font-bold text-slate-900 leading-tight font-display">
        {title}
      </div>
      {subtitle && (
        <div className="text-[7.2pt] text-slate-500 leading-tight mt-0.5">{subtitle}</div>
      )}
    </div>
    <div className="px-2 py-0.5 rounded card-3d text-[6.8pt] font-bold text-blue-950 whitespace-nowrap shrink-0">
      BOSERA · 3D GUIDE
    </div>
  </div>
);

const PageFooter: React.FC<{
  pageNo: number;
  schoolName: string;
  tahun: number;
}> = ({ pageNo, schoolName, tahun }) => (
  <div className="mt-auto pt-1.5 border-t border-slate-200 flex items-center justify-between text-[7.1pt] text-slate-500">
    <span className="truncate max-w-[125mm]">
      Panduan Lengkap BOSERA (Visual 3D) — {schoolName || 'Sekolah'} · TA {tahun}
    </span>
    <span className="font-mono-num font-bold text-blue-950 whitespace-nowrap">
      Halaman {pageNo} / {TOTAL_PAGES}
    </span>
  </div>
);

const PointCard: React.FC<{
  code: string;
  title: string;
  tone?: 'white' | 'blue' | 'emerald' | 'amber' | 'indigo' | 'rose';
  children: React.ReactNode;
}> = ({ code, title, tone = 'white', children }) => {
  const cardCls =
    tone === 'blue'
      ? 'card-3d-blue'
      : tone === 'emerald'
      ? 'card-3d-emerald'
      : tone === 'amber'
      ? 'card-3d-amber'
      : tone === 'indigo'
      ? 'card-3d-indigo'
      : tone === 'rose'
      ? 'card-3d-rose'
      : 'card-3d';
  const badgeCls =
    tone === 'emerald'
      ? 'bg-emerald-700'
      : tone === 'amber'
      ? 'bg-amber-600'
      : tone === 'indigo'
      ? 'bg-indigo-800'
      : tone === 'rose'
      ? 'bg-rose-700'
      : 'bg-blue-900';

  return (
    <div className={`rounded-lg p-2.5 print-break-inside-avoid ${cardCls}`}>
      <div className="flex items-start gap-2">
        <span
          className={`badge-3d px-1.5 py-0.5 rounded text-[7pt] font-mono-num font-bold text-white shrink-0 mt-0.5 ${badgeCls}`}
        >
          {code}
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-[8.4pt] font-bold text-slate-900 leading-snug">{title}</div>
          <div className="text-[7.5pt] text-slate-700 leading-relaxed mt-0.5">{children}</div>
        </div>
      </div>
    </div>
  );
};

const TipStrip: React.FC<{
  title: string;
  tone?: 'blue' | 'emerald' | 'amber';
  children: React.ReactNode;
}> = ({ title, tone = 'emerald', children }) => {
  const cls =
    tone === 'blue'
      ? 'card-3d-blue text-blue-950'
      : tone === 'amber'
      ? 'card-3d-amber text-amber-950'
      : 'card-3d-emerald text-emerald-950';
  return (
    <div className={`rounded-lg px-3 py-2 text-[7.4pt] leading-relaxed print-break-inside-avoid ${cls}`}>
      <span className="font-bold">{title}: </span>
      <span>{children}</span>
    </div>
  );
};

export const PanduanPdfView: React.FC<PanduanPdfViewProps> = ({ school }) => {
  const [zoom, setZoom] = useState<(typeof ZOOM_LEVELS)[number]>(() => {
    if (typeof window === 'undefined') return 85;
    if (window.innerWidth < 460) return 40;
    if (window.innerWidth < 680) return 50;
    if (window.innerWidth < 1024) return 75;
    return 85;
  });
  const [section, setSection] = useState<GuideSectionFilter>('ALL');

  const schoolName = school.nama_sekolah || 'Sekolah Pengguna BOSERA';
  const tahun = school.tahun_anggaran || 2027;

  const visiblePages = useMemo(() => {
    if (section === 'INTRO') return [1, 2, 3];
    if (section === 'PLAN') return [4, 5, 6, 7, 8, 9];
    if (section === 'REALISASI') return [10, 11, 12, 13, 14, 15];
    if (section === 'REPORT') return [16, 17, 18];
    return Array.from({ length: TOTAL_PAGES }, (_, i) => i + 1);
  }, [section]);

  const showPage = (n: number) => visiblePages.includes(n);

  const handlePrintPdf = () => {
    if (section !== 'ALL') {
      setSection('ALL');
      setTimeout(() => window.print(), 140);
      return;
    }
    window.print();
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-200/80 print:bg-white">
      {/* Toolbar */}
      <div className="no-print sticky top-0 z-20 bg-white border-b border-slate-200 px-3 sm:px-4 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2 min-w-0 flex-1 lg:flex-none">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-900 text-white flex items-center justify-center shrink-0 badge-3d">
            <GraduationCap className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-bold text-slate-900 leading-tight truncate">
              Panduan BOSERA — 3D Visual (18 Hal.)
            </h1>
            <p className="hidden sm:block text-[11px] text-slate-500 leading-tight">
              Terperinci per poin dengan visualisasi 3D · Save as PDF, A4 Portrait, aktifkan “Background graphics”
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg border border-slate-200 w-full sm:w-auto max-w-full overflow-x-auto touch-scroll-x">
            {(
              [
                { id: 'ALL', label: 'Semua (18)' },
                { id: 'INTRO', label: 'Pengantar (1–3)' },
                { id: 'PLAN', label: 'Perencanaan (4–9)' },
                { id: 'REALISASI', label: 'Realisasi & SI (10–15)' },
                { id: 'REPORT', label: 'Laporan & FAQ (16–18)' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setSection(btn.id)}
                className={`px-2.5 py-1.5 sm:py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  section === btn.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 w-full sm:w-auto">
            <div className="flex items-center gap-1 border border-slate-200 rounded-md px-1.5 py-0.5 bg-white">
              <button
                type="button"
                onClick={() => {
                  const idx = ZOOM_LEVELS.indexOf(zoom);
                  if (idx > 0) setZoom(ZOOM_LEVELS[idx - 1]);
                }}
                disabled={zoom === ZOOM_LEVELS[0]}
                aria-label="Perkecil"
                className="p-1 text-slate-600 hover:text-slate-900 disabled:opacity-40"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono-num font-semibold text-slate-700 w-9 text-center">
                {zoom}%
              </span>
              <button
                type="button"
                onClick={() => {
                  const idx = ZOOM_LEVELS.indexOf(zoom);
                  if (idx < ZOOM_LEVELS.length - 1) setZoom(ZOOM_LEVELS[idx + 1]);
                }}
                disabled={zoom === ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
                aria-label="Perbesar"
                className="p-1 text-slate-600 hover:text-slate-900 disabled:opacity-40"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-8 px-3.5 text-xs font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap badge-3d"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Cetak / PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Document Pages */}
      <div className="flex-1 overflow-auto touch-scroll-x p-3 sm:p-6 print:p-0">
        <div
          className={`doc-print-root mx-auto flex flex-col items-center gap-7 print:gap-0 doc-preview-scale-${zoom}`}
        >
          {/* ================= PAGE 1: 3D COVER ================= */}
          {showPage(1) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <div className="card-3d-dark rounded-xl p-4 text-white flex items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white text-blue-900 flex items-center justify-center font-extrabold text-lg font-display badge-3d">
                    B
                  </div>
                  <div>
                    <div className="text-[12pt] font-bold tracking-tight font-display leading-none">
                      BOSERA
                    </div>
                    <div className="text-[7.6pt] text-blue-200 mt-0.5">
                      BOS Elektronik, Realisasi &amp; Akuntansi
                    </div>
                  </div>
                </div>
                <div className="text-right text-[7.5pt]">
                  <div className="font-bold text-amber-300 uppercase tracking-wider">
                    Edisi Visual 3D Lengkap
                  </div>
                  <div className="text-blue-100 font-mono-num mt-0.5">
                    18 Halaman · Tahun Anggaran {tahun}
                  </div>
                </div>
              </div>

              <div className="mb-3">
                <div className="text-[8pt] font-bold tracking-widest text-blue-900 uppercase">
                  Buku Panduan Operasional Per Poin · Ramah Pemula
                </div>
                <h1 className="text-[25pt] font-bold text-slate-900 leading-[1.1] tracking-tight mt-1.5 font-display">
                  Panduan Lengkap Penggunaan Aplikasi BOSERA
                </h1>
                <p className="text-[9.5pt] text-slate-600 leading-relaxed mt-2">
                  Pembahasan rinci <strong>langkah demi langkah per poin</strong> dilengkapi visualisasi
                  <strong> 3D visual layout</strong> — dari pengaturan profil &amp; pagu, penyusunan RKAS,
                  realisasi kas tunai/non-tunai, Standing Instruction Bank, bukti pengadaan, hingga pelaporan PDF/Excel &amp; Google Sheets.
                </p>
              </div>

              {/* 3D Ecosystem Cover Render */}
              <div className="my-2.5 rounded-xl card-3d p-1.5 bg-white">
                <div className="rounded-lg overflow-hidden bg-slate-50 aspect-[4/3] max-h-[112mm] w-full">
                  <img
                    src={cover3dImg}
                    alt="Visualisasi 3D ekosistem aplikasi keuangan sekolah BOSERA"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              {/* 4 3D Pillar Cards */}
              <div className="grid grid-cols-4 gap-2 my-2 text-[7.1pt]">
                <div className="card-3d-blue rounded-lg p-2">
                  <div className="font-bold text-blue-950">01 · Persiapan</div>
                  <div className="text-slate-600 mt-0.5 leading-snug">
                    Layar utama, peran, profil, pagu &amp; referensi.
                  </div>
                </div>
                <div className="card-3d-indigo rounded-lg p-2">
                  <div className="font-bold text-indigo-950">02 · Perencanaan</div>
                  <div className="text-slate-600 mt-0.5 leading-snug">
                    Rapor PBD, RKAS, aturan kunci &amp; ARKAS.
                  </div>
                </div>
                <div className="card-3d-emerald rounded-lg p-2">
                  <div className="font-bold text-emerald-950">03 · Realisasi</div>
                  <div className="text-slate-600 mt-0.5 leading-snug">
                    Kas, belanja, SI Bank, Excel &amp; SPJ 3 paket.
                  </div>
                </div>
                <div className="card-3d-amber rounded-lg p-2">
                  <div className="font-bold text-amber-950">04 · Pelaporan</div>
                  <div className="text-slate-600 mt-0.5 leading-snug">
                    RBK, 13 dokumen, Cloud Sheets, FAQ &amp; glosarium.
                  </div>
                </div>
              </div>

              {/* Active School Cover Card */}
              <div className="mt-auto pt-3 border-t-2 border-slate-200 grid grid-cols-2 gap-4 text-[7.8pt]">
                <div className="card-3d rounded-lg p-2.5">
                  <div className="text-[6.8pt] font-bold uppercase tracking-wider text-slate-400">
                    Satuan Pendidikan Aktif
                  </div>
                  <div className="font-bold text-slate-900 text-[9.2pt] mt-0.5">{schoolName}</div>
                  <div className="text-slate-600 mt-0.5">
                    NPSN: <span className="font-mono-num font-semibold">{school.npsn || '-'}</span> · Kec. {school.kecamatan || '-'}
                  </div>
                </div>
                <div className="card-3d rounded-lg p-2.5 text-right">
                  <div className="text-[6.8pt] font-bold uppercase tracking-wider text-slate-400">
                    Ditujukan Untuk
                  </div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    Bendahara · Kepala Sekolah · Pengawas Bina
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    Penyimpanan Lokal (IndexedDB) &amp; Cloud Sheets v3
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ================= PAGE 2: TOC & 3D ARCHITECTURE ================= */}
          {showPage(2) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Pengantar"
                title="Daftar Isi Lengkap & Peta Arsitektur 3D"
                subtitle="Navigasi cepat seluruh 14 bab dan hubungan antar modul BOSERA"
              />

              {/* Compact 2-Column TOC */}
              <div className="card-3d rounded-xl overflow-hidden mb-3">
                <div className="bg-blue-900 text-white px-3 py-1.5 text-[8.2pt] font-bold flex items-center justify-between">
                  <span>Daftar Isi Modul (18 Halaman Terperinci)</span>
                  <span className="text-[7pt] text-blue-200 font-normal">Urut dari Pemula → Mahir</span>
                </div>
                <div className="grid grid-cols-2 divide-x divide-slate-200 text-[7.3pt]">
                  <div className="divide-y divide-slate-100">
                    {[
                      ['01', 'Sampul 3D & Ringkasan Modul', '1'],
                      ['02', 'Daftar Isi & Peta Arsitektur 3D', '2'],
                      ['03', 'Anatomi Layar Utama, Sidebar & 3 Peran', '3'],
                      ['04', 'Bab 1 — Profil & Pagu Sekolah', '4'],
                      ['05', 'Bab 2 — Master Referensi & Katalog', '5'],
                      ['06', 'Bab 3 — Rapor Pendidikan & PBD', '6'],
                      ['07', 'Bab 4 — Kertas Kerja RKAS (Input & Edit)', '7'],
                      ['08', 'Bab 5 — Kontrol Pagu & Aturan Kunci', '8'],
                      ['09', 'Bab 6 — Analisis, Rekap & Input ARKAS', '9'],
                    ].map(([no, t, p], i) => (
                      <div key={no} className={`flex justify-between px-2.5 py-1.5 ${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}`}>
                        <span><strong className="font-mono-num text-blue-900 mr-1.5">{no}.</strong>{t}</span>
                        <span className="font-mono-num font-bold text-slate-600 ml-2 shrink-0">{p}</span>
                      </div>
                    ))}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {[
                      ['10', 'Bab 7 — Kas, Penerimaan Dana & Vendor', '10'],
                      ['11', 'Bab 8 — Rincian Bulanan & Status (Tab 1)', '11'],
                      ['12', 'Bab 9 — Mencatat Transaksi (Tab 2)', '12'],
                      ['13', 'Bab 10 — Riwayat, Duplikat & Aksi (Tab 3)', '13'],
                      ['14', 'Bab 11 — SI Bank & Rencana Tx (Excel)', '14'],
                      ['15', 'Bab 12 — Bukti Pengadaan (3 Paket)', '15'],
                      ['16', 'Bab 13 — Rekap, RBK, 13 Dok. & Sheets', '16'],
                      ['17', 'Bab 14 — Checklist & FAQ Pemula', '17'],
                      ['18', 'Lampiran — Glosarium & Cetak PDF', '18'],
                    ].map(([no, t, p], i) => (
                      <div key={no} className={`flex justify-between px-2.5 py-1.5 ${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}`}>
                        <span><strong className="font-mono-num text-emerald-800 mr-1.5">{no}.</strong>{t}</span>
                        <span className="font-mono-num font-bold text-slate-600 ml-2 shrink-0">{p}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3D Layered Architecture Stage */}
              <div className="iso-stage rounded-xl p-3.5 mb-3 print-break-inside-avoid">
                <div className="text-[8.6pt] font-bold text-slate-900 mb-2">
                  Visualisasi 3D: Arsitektur Lapisan Kerja BOSERA (Dari Atas ke Bawah)
                </div>
                <div className="space-y-2.5">
                  <div className="iso-deck-layer card-3d-blue rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-[7.5pt]">
                    <div className="flex items-center gap-2">
                      <span className="badge-3d bg-blue-900 text-white px-2 py-0.5 rounded font-bold text-[7pt]">LAPIS 1</span>
                      <strong className="text-blue-950">Fondasi Data &amp; Referensi</strong>
                    </div>
                    <span className="text-slate-600">Profil &amp; Pagu → Master Referensi → Rapor Pendidikan</span>
                  </div>
                  <div className="iso-deck-layer card-3d-indigo rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-[7.5pt]">
                    <div className="flex items-center gap-2">
                      <span className="badge-3d bg-indigo-800 text-white px-2 py-0.5 rounded font-bold text-[7pt]">LAPIS 2</span>
                      <strong className="text-indigo-950">Mesin Perencanaan RKAS</strong>
                    </div>
                    <span className="text-slate-600">Kertas Kerja RKAS → Analisis/Rekap → Input ARKAS → Kunci Total Pagu</span>
                  </div>
                  <div className="iso-deck-layer card-3d-emerald rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-[7.5pt]">
                    <div className="flex items-center gap-2">
                      <span className="badge-3d bg-emerald-700 text-white px-2 py-0.5 rounded font-bold text-[7pt]">LAPIS 3</span>
                      <strong className="text-emerald-950">Eksekusi Kas &amp; Realisasi</strong>
                    </div>
                    <span className="text-slate-600">Penerimaan Dana &amp; Tarik Tunai → Belanja Bulanan → Transaksi</span>
                  </div>
                  <div className="iso-deck-layer card-3d-amber rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-[7.5pt]">
                    <div className="flex items-center gap-2">
                      <span className="badge-3d bg-amber-600 text-white px-2 py-0.5 rounded font-bold text-[7pt]">LAPIS 4</span>
                      <strong className="text-amber-950">Output Dokumen &amp; Arsip</strong>
                    </div>
                    <span className="text-slate-600">SI Bank → Excel Rencana Tx → Bukti SPJ → 13 Dokumen → Sheets Cloud</span>
                  </div>
                </div>
              </div>

              {/* 4 Aturan Emas Pemula */}
              <div className="text-[8.6pt] font-bold text-slate-900 mb-1.5">
                4 Aturan Emas Agar Pengguna Pemula Tidak Pernah Terkendala
              </div>
              <div className="grid grid-cols-2 gap-2 text-[7.4pt]">
                <PointCard code="A" title="Isi Berurutan dari Lapis 1 → Lapis 4" tone="white">
                  Jangan langsung loncat ke Realisasi sebelum Profil, Pagu, dan Kunci Kertas Kerja selesai.
                </PointCard>
                <PointCard code="B" title="Catat Dana Masuk Sebelum Belanja" tone="emerald">
                  Saldo <strong>Non Tunai</strong> dan <strong>Kas Tunai</strong> wajib terisi di Tab 6 agar transaksi dapat disimpan.
                </PointCard>
                <PointCard code="C" title="Gunakan Data Master, Hindari Ketik Ulang" tone="blue">
                  Daftarkan Vendor, Honor, dan Barang di Master agar seluruh surat dan tabel terisi otomatis.
                </PointCard>
                <PointCard code="D" title="Cadangkan JSON / Sync Sheets Mingguan" tone="amber">
                  Browser menyimpan otomatis, namun backup file JSON &amp; Sheets menjaga keamanan data saat pindah laptop.
                </PointCard>
              </div>

              <PageFooter pageNo={2} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 3: ANATOMI LAYAR UTAMA ================= */}
          {showPage(3) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Pengantar · Anatomi Antarmuka"
                title="Mengenal 6 Zona Layar Utama & 3 Peran Pengguna"
                subtitle="Peta visual jendela aplikasi BOSERA agar pemula langsung akrab dengan lokasi setiap tombol"
              />

              {/* 3D Exploded Window Anatomy */}
              <div className="iso-stage rounded-xl p-3 mb-3 print-break-inside-avoid">
                <div className="text-[7.5pt] font-bold text-slate-600 mb-1.5">
                  Tata Letak Jendela Aplikasi BOSERA (Perhatikan Nomor 1 s/d 6)
                </div>
                <div className="grid grid-cols-12 gap-2">
                  {/* Sidebar mockup */}
                  <div className="col-span-3 card-3d-dark rounded-lg p-2 text-white flex flex-col justify-between min-h-[58mm]">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-[8pt]">BOSERA</span>
                        <span className="badge-3d bg-sky-500 text-white w-4 h-4 rounded-full text-[6.8pt] font-bold flex items-center justify-center">1</span>
                      </div>
                      <div className="space-y-1 text-[6.4pt] text-slate-200">
                        <div className="bg-white/15 rounded px-1.5 py-0.5">Dashboard</div>
                        <div className="text-slate-400 font-semibold pt-0.5">Perencanaan</div>
                        <div>• Kertas Kerja RKAS</div>
                        <div>• Rapor Pendidikan</div>
                        <div>• Analisis &amp; Rekap</div>
                        <div>• Master &amp; Profil</div>
                        <div className="text-slate-400 font-semibold pt-0.5">Pelaporan</div>
                        <div>• Realisasi Anggaran</div>
                        <div>• RBK, Dok. &amp; ARKAS</div>
                        <div>• Panduan PDF</div>
                      </div>
                    </div>
                    <div className="mt-2 space-y-1 pt-1.5 border-t border-white/15">
                      <div className="bg-white/10 rounded px-1.5 py-1 flex items-center justify-between text-[6.3pt]">
                        <span>Sheets / Lokal</span>
                        <span className="badge-3d bg-emerald-500 text-white w-3.5 h-3.5 rounded-full text-[6.2pt] font-bold flex items-center justify-center">5</span>
                      </div>
                      <div className="bg-slate-800 rounded px-1.5 py-1 flex items-center justify-between text-[6.3pt]">
                        <span>Peran Aktif</span>
                        <span className="badge-3d bg-amber-500 text-white w-3.5 h-3.5 rounded-full text-[6.2pt] font-bold flex items-center justify-center">6</span>
                      </div>
                    </div>
                  </div>

                  {/* Main side */}
                  <div className="col-span-9 flex flex-col gap-2">
                    <div className="card-3d rounded-lg px-2.5 py-1.5 flex items-center justify-between text-[6.8pt]">
                      <div className="flex items-center gap-1.5">
                        <span className="badge-3d bg-blue-900 text-white w-4 h-4 rounded-full text-[6.8pt] font-bold flex items-center justify-center">2</span>
                        <span className="font-semibold text-slate-800">Header Atas: Nama Sekolah / TA / Menu Aktif</span>
                      </div>
                      <div className="flex gap-1">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-700 text-white font-semibold">Simpan</span>
                        <span className="px-1.5 py-0.5 rounded bg-blue-900 text-white font-semibold">+ Rincian</span>
                        <span className="px-1.5 py-0.5 rounded border border-slate-300 text-slate-700">Ekspor RBK</span>
                      </div>
                    </div>

                    <div className="card-3d-blue rounded-lg px-2.5 py-2 flex items-center justify-between text-[6.8pt]">
                      <div className="flex items-center gap-1.5">
                        <span className="badge-3d bg-sky-700 text-white w-4 h-4 rounded-full text-[6.8pt] font-bold flex items-center justify-center">3</span>
                        <strong className="text-blue-950">Sticky Bar Kontrol Pagu</strong>
                      </div>
                      <div className="flex gap-1.5 font-mono-num text-[6.3pt]">
                        <span className="bg-white border border-slate-200 rounded px-1.5 py-0.5">Tahunan</span>
                        <span className="bg-white border border-slate-200 rounded px-1.5 py-0.5">Tahap 1</span>
                        <span className="bg-white border border-slate-200 rounded px-1.5 py-0.5">Tahap 2</span>
                        <span className="bg-blue-900 text-white rounded px-1.5 py-0.5 font-semibold">Kunci</span>
                      </div>
                    </div>

                    <div className="flex-1 card-3d rounded-lg p-2.5 flex items-center justify-center text-center bg-white">
                      <div>
                        <span className="badge-3d bg-indigo-800 text-white w-5 h-5 rounded-full text-[7.5pt] font-bold inline-flex items-center justify-center mb-1">4</span>
                        <div className="text-[8.2pt] font-bold text-slate-900">Area Kerja Utama (Kanvas Konten)</div>
                        <div className="text-[7pt] text-slate-500 mt-0.5 max-w-[95mm]">
                          Menampilkan tabel Kertas Kerja, grafik Dashboard, form Realisasi, pratinjau Cetak PDF, atau modul panduan ini.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Point-by-point explanation of 6 zones */}
              <div className="grid grid-cols-2 gap-2 mb-3">
                <PointCard code="1" title="Sidebar Navigasi (Bisa Disembunyikan)">
                  Kelompok menu <em>Utama, Perencanaan, Pelaporan &amp; Realisasi</em>, dan <em>Bantuan</em>. Tekan tombol lipat sidebar di header kiri untuk memperluas tabel.
                </PointCard>
                <PointCard code="2" title="Header Atas & Tombol Simpan Cepat">
                  Menunjukkan lokasi menu aktif, tombol hijau <strong>Simpan / Simpan*</strong> (tanda bintang berarti ada perubahan baru), <strong>+ Tambah Rincian</strong>, dan <strong>Ekspor RBK</strong>.
                </PointCard>
                <PointCard code="3" title="Bar Kontrol Pagu (Selalu Terlihat)" tone="blue">
                  Menampilkan <strong>Total Pagu, Belanja, dan Sisa</strong> untuk Tahunan, T1, dan T2, filter sumber dana, serta tombol <strong>Kunci / Buka Kunci Kertas Kerja</strong>.
                </PointCard>
                <PointCard code="4" title="Area Kerja Utama (Interaktif)">
                  Seluruh input data, filter, tombol aksi baris, modal pop-up, dan pratinjau dokumen cetak berada di area ini.
                </PointCard>
                <PointCard code="5" title="Kartu Penyimpanan & Google Sheets" tone="emerald">
                  Menunjukkan status <strong>Penyimpanan Lokal</strong> atau nama spreadsheet terhubung, plus tombol <strong>Hubungkan / Sinkron Sheets</strong>.
                </PointCard>
                <PointCard code="6" title="Dropdown Peran Aktif Pengguna" tone="amber">
                  Mengatur hak akses tampilan antara Bendahara (Admin), Kepala Sekolah (Approver), dan Pengawas Bina (Verifikator).
                </PointCard>
              </div>

              {/* Role comparison */}
              <div className="card-3d rounded-lg overflow-hidden text-[7.4pt]">
                <div className="bg-slate-800 text-white px-3 py-1 font-bold">
                  Perbandingan Hak Akses 3 Peran Pengguna
                </div>
                <table className="w-full">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="px-2.5 py-1 text-left">Peran</th>
                      <th className="px-2.5 py-1 text-left">Edit RKAS &amp; Profil</th>
                      <th className="px-2.5 py-1 text-left">Input Realisasi</th>
                      <th className="px-2.5 py-1 text-left">Lihat / Cetak Laporan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="px-2.5 py-1 font-bold text-blue-900">Bendahara (Admin)</td>
                      <td className="px-2.5 py-1 text-emerald-700 font-semibold">Penuh (jika belum dikunci)</td>
                      <td className="px-2.5 py-1 text-emerald-700 font-semibold">Penuh</td>
                      <td className="px-2.5 py-1">Ya, semua dokumen</td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td className="px-2.5 py-1 font-bold text-slate-800">Kepala Sekolah</td>
                      <td className="px-2.5 py-1 text-slate-600">Tinjau &amp; Verifikasi</td>
                      <td className="px-2.5 py-1 text-slate-600">Pemantauan</td>
                      <td className="px-2.5 py-1">Ya, semua dokumen</td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-1 font-bold text-slate-800">Pengawas Bina</td>
                      <td className="px-2.5 py-1 text-slate-600">Verifikasi saja</td>
                      <td className="px-2.5 py-1 text-slate-600">Pemantauan</td>
                      <td className="px-2.5 py-1">Ya, semua dokumen</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <PageFooter pageNo={3} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 4: BAB 1 PROFIL & PAGU ================= */}
          {showPage(4) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 1 · Persiapan Awal"
                title="Mengatur Profil Sekolah, Pagu Dana & Backup JSON"
                subtitle="Menu: Sidebar → Perencanaan → Profil & Pagu (lakukan pertama kali di awal tahun)"
              />

              <Guide3DImage
                src={setup3dImg}
                alt="Visualisasi 3D modul profil sekolah, timbangan pagu anggaran, dan laci referensi"
                caption="Gambar 1.1 — Tiga modul fondasi: Identitas Sekolah, Keseimbangan Pagu, dan Laci Referensi."
              />

              <div className="space-y-2 mb-2.5">
                <PointCard code="1.1" title="Pastikan Peran Aktif = Bendahara Sekolah (Admin)" tone="blue">
                  Cek dropdown di pojok kiri bawah sidebar. Bila peran masih Kepala Sekolah atau Pengawas, tombol simpan profil dan edit pagu tidak akan aktif.
                </PointCard>
                <PointCard code="1.2" title="Isi Data Identitas Satuan Pendidikan">
                  Lengkapi <strong>Nama Sekolah</strong>, <strong>NPSN</strong>, <strong>Kecamatan</strong>, dan <strong>Tahun Anggaran</strong> (mis. 2027). Data ini otomatis tercetak pada kop seluruh surat, Standing Instruction, Excel, dan laporan PDF.
                </PointCard>
                <PointCard code="1.3" title="Lengkapi Data Pejabat Penandatangan Resmi">
                  Masukkan nama lengkap beserta gelar &amp; NIP (tanpa spasi berlebih) untuk: <strong>Kepala Sekolah</strong>, <strong>Bendahara BOS</strong>, dan <strong>Pengawas Bina</strong>. Kolom NIP boleh diisi <code>-</code> jika belum ber-NIP.
                </PointCard>
                <PointCard code="1.4" title="Tentukan Sumber Dana & Nominal Pagu Tahap 1 / Tahap 2" tone="emerald">
                  Tambahkan atau sesuaikan daftar sumber dana (mis. <em>BOSP Reguler</em>, <em>BOSP Kinerja</em>, dll.). Untuk setiap sumber dana, isi:
                  <br />• <strong>Pagu Tahap 1 (Jan–Jun):</strong> angka rupiah sesuai SK alokasi tahap 1.
                  <br />• <strong>Pagu Tahap 2 (Jul–Des):</strong> angka rupiah sesuai SK alokasi tahap 2.
                  <br />Sistem otomatis menjumlahkan <strong>Total Pagu Tahunan = T1 + T2</strong>.
                </PointCard>
                <PointCard code="1.5" title="Klik Simpan Profil, Lalu Ekspor JSON sebagai Cadangan Pertama" tone="amber">
                  Tekan tombol <strong>Simpan Profil</strong>. Setelah tersimpan, klik <strong>Ekspor JSON</strong> untuk mengunduh file cadangan ke komputer/flashdisk. Gunakan <strong>Restore JSON</strong> kapan saja bila ingin mengembalikan data atau memindahkannya ke laptop lain.
                </PointCard>
              </div>

              {/* Field checklist table */}
              <div className="card-3d rounded-lg overflow-hidden text-[7.3pt] mb-2">
                <div className="bg-slate-800 text-white px-3 py-1 font-bold flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Contoh Isian Kolom Profil &amp; Pagu yang Benar</span>
                </div>
                <table className="w-full">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="px-2.5 py-1 text-left">Kolom</th>
                      <th className="px-2.5 py-1 text-left">Contoh Isian Tepat</th>
                      <th className="px-2.5 py-1 text-left">Dampak di Aplikasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="px-2.5 py-1 font-semibold">Nama Sekolah</td>
                      <td className="px-2.5 py-1">SDN Contoh Negeri 1</td>
                      <td className="px-2.5 py-1">Kop dokumen, PDF, SI Bank, Excel</td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td className="px-2.5 py-1 font-semibold">Sumber Dana</td>
                      <td className="px-2.5 py-1">BOSP Reguler</td>
                      <td className="px-2.5 py-1">Filter pagu &amp; pengelompokan RKAS</td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-1 font-semibold">Pagu T1 / T2</td>
                      <td className="px-2.5 py-1 font-mono-num">50000000 (tanpa titik/Rp)</td>
                      <td className="px-2.5 py-1">Acuan kunci kertas kerja &amp; sisa dana</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <TipStrip title="Kesalahan Umum Pemula" tone="amber">
                Hindari menulis 2 nama sumber dana yang berbeda tipis (mis. <em>BOS Reguler</em> vs <em>BOSP Reguler</em>). Gunakan penulisan seragam agar perhitungan saldo pagu tidak terpecah.
              </TipStrip>

              <PageFooter pageNo={4} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 5: BAB 2 MASTER REFERENSI ================= */}
          {showPage(5) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 2 · Basis Data Katalog"
                title="Mengelola Master Referensi (Rekening, Barang & Kegiatan)"
                subtitle="Menu: Sidebar → Perencanaan → Master Referensi"
              />

              <p className="text-[7.9pt] text-slate-700 leading-relaxed mb-2.5">
                <strong>Master Referensi</strong> adalah “kamus belanja” yang berisi daftar resmi <strong>Kode Kegiatan</strong>,
                <strong> Kode Rekening Belanja</strong>, serta katalog <strong>Barang/Jasa &amp; Harga Satuan</strong>. Semakin lengkap
                referensi Anda, semakin cepat proses penyusunan Kertas Kerja RKAS.
              </p>

              {/* 3D Visual Diagram of Reference Hierarchy */}
              <div className="iso-stage rounded-xl p-3 mb-3 print-break-inside-avoid">
                <div className="text-[7.5pt] font-bold text-slate-700 mb-2">
                  Struktur 3 Tingkat Referensi (Saling Terhubung Otomatis ke RKAS)
                </div>
                <div className="grid grid-cols-3 gap-2.5 text-[7.3pt]">
                  <div className="card-3d-blue rounded-lg p-2.5">
                    <div className="font-bold text-blue-950 flex items-center gap-1">
                      <span className="badge-3d bg-blue-900 text-white px-1.5 rounded text-[6.5pt]">1</span>
                      Kode Kegiatan
                    </div>
                    <div className="font-mono-num text-[7pt] text-blue-800 mt-1">Contoh: 03.03.06.</div>
                    <div className="text-slate-600 mt-0.5 leading-snug">
                      Menentukan standar SNP dan program kegiatan sekolah (mis. Ekstrakurikuler).
                    </div>
                  </div>
                  <div className="card-3d-emerald rounded-lg p-2.5">
                    <div className="font-bold text-emerald-950 flex items-center gap-1">
                      <span className="badge-3d bg-emerald-700 text-white px-1.5 rounded text-[6.5pt]">2</span>
                      Kode Rekening
                    </div>
                    <div className="font-mono-num text-[7pt] text-emerald-800 mt-1">Contoh: 5.1.02.01.01.0024</div>
                    <div className="text-slate-600 mt-0.5 leading-snug">
                      Menentukan jenis belanja (Habis Pakai / Jasa / Modal) untuk klasifikasi laporan.
                    </div>
                  </div>
                  <div className="card-3d-amber rounded-lg p-2.5">
                    <div className="font-bold text-amber-950 flex items-center gap-1">
                      <span className="badge-3d bg-amber-600 text-white px-1.5 rounded text-[6.5pt]">3</span>
                      Item Barang / Jasa
                    </div>
                    <div className="font-mono-num text-[7pt] text-amber-800 mt-1">Contoh: Kertas HVS A4 · Rim</div>
                    <div className="text-slate-600 mt-0.5 leading-snug">
                      Menyimpan satuan ukuran dan harga satuan standar agar tidak salah ketik.
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2 mb-3">
                <PointCard code="2.1" title="Mencari Katalog Bawaan & Referensi Sekolah">
                  Gunakan kolom pencarian untuk mencari berdasarkan nama barang, kode rekening, atau kategori (<em>Barang &amp; Jasa</em> vs <em>Belanja Modal</em>). Katalog bawaan langsung siap dipakai tanpa perlu unggah apa pun.
                </PointCard>
                <PointCard code="2.2" title="Menambah Item Barang / Kegiatan Secara Manual" tone="blue">
                  Bila suatu barang daerah belum ada di katalog, isi formulir <strong>Tambah Referensi Kustom</strong>: pilih kategori, ketik kode rekening, nama barang, satuan, dan harga satuan referensi.
                </PointCard>
                <PointCard code="2.3" title="Mengimpor Katalog dari File Excel (Unggah Massal)" tone="emerald">
                  Punya daftar SSH/SBU daerah atau daftar kegiatan dalam format Excel? Gunakan tombol <strong>Impor Excel</strong>. Setiap file yang diunggah tersimpan sebagai <strong>batch terpisah</strong> sehingga mudah dikelola.
                </PointCard>
                <PointCard code="2.4" title="Menghapus Item / Batch Unggahan yang Keliru" tone="rose">
                  Jika ada kesalahan file Excel yang terlanjur diunggah, Anda dapat menghapus <strong>per item</strong> maupun <strong>hapus seluruh batch</strong> unggahan tersebut tanpa mengganggu katalog bawaan atau item RKAS yang sudah dibuat.
                </PointCard>
                <PointCard code="2.5" title="Mengatur Preferensi Tampilan Katalog Bawaan">
                  Anda dapat menyembunyikan kategori bawaan (mis. menyembunyikan daftar default jika sekolah sudah menggunakan katalog SSH Excel sendiri) agar dropdown saat menambah rincian menjadi lebih ringkas dan bersih.
                </PointCard>
              </div>

              <TipStrip title="Tips Pemula: Kapan Perlu Mengunggah Excel?" tone="blue">
                Jika Anda akan <strong>mengimpor file PDF ARKAS 4</strong> yang sudah jadi, Anda <strong>tidak wajib</strong> mengunggah katalog Excel terlebih dahulu — seluruh kode dan harga dari PDF ARKAS akan langsung terbaca ke Kertas Kerja.
              </TipStrip>

              <PageFooter pageNo={5} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 6: BAB 3 RAPOR PENDIDIKAN ================= */}
          {showPage(6) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 3 · Perencanaan Berbasis Data (PBD)"
                title="Rapor Pendidikan, Pemetaan RKJP & RKT ke RKAS"
                subtitle="Menu: Sidebar → Perencanaan → Rapor Pendidikan"
              />

              <p className="text-[7.9pt] text-slate-700 leading-relaxed mb-2.5">
                Fitur <strong>Rapor Pendidikan</strong> membantu sekolah memastikan bahwa anggaran yang direncanakan di RKAS benar-benar
                menjawab akar masalah dan rekomendasi prioritas hasil Rapor Pendidikan sekolah Anda.
              </p>

              {/* 3D Step Flow */}
              <div className="iso-stage rounded-xl p-3 mb-3 print-break-inside-avoid">
                <div className="flex items-center justify-between gap-1.5 text-[7pt]">
                  {[
                    ['1', 'Impor Rapor', 'Unggah file rapor PBD', 'card-3d-blue'],
                    ['2', 'Cek Prioritas', 'Indikator merah/kuning', 'card-3d-rose'],
                    ['3', 'Petakan Kode', 'Tautkan ke keg. RKAS', 'card-3d-indigo'],
                    ['4', 'RKJP & RKT', 'Susun rencana kerja', 'card-3d-amber'],
                    ['5', 'Sinkron RKAS', 'Terkoneksi langsung', 'card-3d-emerald'],
                  ].map(([n, t, s, cls], idx) => (
                    <React.Fragment key={n}>
                      <div className={`flex-1 rounded-lg p-2 text-center ${cls}`}>
                        <span className="badge-3d bg-blue-900 text-white w-4 h-4 rounded-full text-[6.6pt] font-bold inline-flex items-center justify-center mb-1">
                          {n}
                        </span>
                        <div className="font-bold text-slate-900">{t}</div>
                        <div className="text-[6.4pt] text-slate-600 mt-0.5">{s}</div>
                      </div>
                      {idx < 4 && <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div className="space-y-2 mb-3">
                <PointCard code="3.1" title="Impor Data Rapor Pendidikan Sekolah">
                  Klik tombol impor pada halaman Rapor Pendidikan, lalu unggah file unduhan Rapor Pendidikan (Excel/spreadsheet resmi). Seluruh nilai capaian keseluruhan dan daftar rekomendasi prioritas langsung terkelompok rapi.
                </PointCard>
                <PointCard code="3.2" title="Tinjau Rekomendasi Prioritas & Akar Masalah" tone="rose">
                  Periksa tab capaian keseluruhan dan daftar prioritas (mis. Literasi, Numerasi, Karakter, Iklim Keamanan, Kualitas Pembelajaran). Fokuskan anggaran pada indikator dengan label capaian terendah terlebih dahulu.
                </PointCard>
                <PointCard code="3.3" title="Tandai “Masukkan ke RKAS” & Lakukan Mapping Kegiatan" tone="blue">
                  Aktifkan pilihan <strong>Masuk RKAS</strong> pada rekomendasi yang akan dibiayai tahun ini, kemudian pilih <strong>Kode Kegiatan</strong> dari Master Referensi yang sesuai.
                </PointCard>
                <PointCard code="3.4" title="Kelola Tabel RKJP (Jangka Pendek) & RKT (Rencana Kerja Tahunan)" tone="amber">
                  Anda dapat mengedit, menambah, atau menyempurnakan uraian kegiatan pada tabel <strong>RKJP</strong> dan <strong>RKT</strong>. Klik <strong>Sinkron RKT dari RKAS</strong> untuk menarik total kegiatan RKAS secara otomatis.
                </PointCard>
                <PointCard code="3.5" title="Buka Langsung Kertas Kerja Terfilter dari Rapor" tone="emerald">
                  Gunakan tautan pintasan di baris rekomendasi untuk melompat langsung ke <strong>Kertas Kerja RKAS</strong> dengan kata kunci pencarian sudah terisi otomatis.
                </PointCard>
              </div>

              <TipStrip title="Catatan Keamanan Data Rapor" tone="amber">
                Tombol <strong>Hapus Data Rapor</strong> akan mengosongkan seluruh rekomendasi, RKJP, dan RKT di penyimpanan lokal. Pastikan Anda sudah menyimpan cadangan <strong>JSON / Google Sheets</strong> sebelum mengosongkan data.
              </TipStrip>

              <PageFooter pageNo={6} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 7: BAB 4 KERTAS KERJA RKAS ================= */}
          {showPage(7) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 4 · Penyusunan Anggaran"
                title="Kertas Kerja RKAS: Impor PDF, Tambah Item & Distribusi"
                subtitle="Menu: Sidebar → Perencanaan → Kertas Kerja RKAS"
              />

              <Guide3DImage
                src={rkas3dImg}
                alt="Visualisasi 3D tabel kertas kerja RKAS dua tahap dengan papan Rapor dan gembok penguncian"
                caption="Gambar 4.1 — Kertas Kerja membagi rencana volume ke 12 bulan (Tahap 1 & Tahap 2) dan siap dikunci setelah seimbang."
              />

              <div className="space-y-1.5 mb-2.5">
                <PointCard code="4.1" title="Cara Tercepat: Impor File PDF Cetak Kertas Kerja ARKAS 4" tone="blue">
                  Klik tombol <strong>Impor PDF ARKAS</strong> di toolbar Kertas Kerja. Pilih 1 atau beberapa file PDF RKAS dari ARKAS 4 (pilih mode <em>Gabung / Ganti</em>). Sistem membaca kode kegiatan, rekening, nama barang, harga satuan, serta volume Jan–Des otomatis.
                </PointCard>
                <PointCard code="4.2" title="Cara Manual: Klik Tombol “+ Tambah Rincian” di Header Atas">
                  Pilih <strong>Sumber Dana</strong> → <strong>Kegiatan</strong> → <strong>Rekening</strong> → <strong>Barang/Jasa</strong> dari katalog (atau ketik manual) → masukkan <strong>Harga Satuan</strong> → isi volume bulan. Anda juga bisa menambah banyak item sekaligus (mode batch).
                </PointCard>
                <PointCard code="4.3" title="Mengisi Volume Bulanan & Fitur Distribusi Cepat" tone="emerald">
                  Klik angka pada kolom <strong>Jan–Des</strong> untuk mengedit volume langsung di tabel. Untuk belanja rutin (honor, listrik, internet, air), klik ikon <strong>Distribusi Cepat</strong> agar 1 angka langsung disalin rata ke bulan-bulan pilihan Anda.
                </PointCard>
                <PointCard code="4.4" title="Edit Kegiatan, Duplikat Baris & Revisi Item">
                  • <strong>Duplikat:</strong> Gandakan 1/beberapa item untuk kebutuhan kelas atau semester berikutnya.<br />
                  • <strong>Edit Kegiatan Massal:</strong> Ubah pengelompokan kegiatan bila item masuk ke sub-kegiatan yang salah.<br />
                  • <strong>Revisi Item:</strong> Catat penyesuaian rencana tanpa kehilangan jejak awal.
                </PointCard>
                <PointCard code="4.5" title="Proteksi Otomatis Item yang Sudah Terealisasi" tone="amber">
                  Jika sebuah item bulan tertentu sudah dipakai di transaksi <strong>Realisasi Anggaran</strong>, bulan tersebut otomatis dilindungi agar Anda tidak sengaja mengubah/menghapus rencana yang sudah memiliki kuitansi/SPJ.
                </PointCard>
              </div>

              {/* 3D Mini Grid Preview */}
              <div className="card-3d rounded-lg overflow-hidden text-[6.8pt] print-break-inside-avoid">
                <div className="bg-slate-800 text-white px-2.5 py-1 font-bold flex justify-between">
                  <span>Contoh Struktur Kolom Kertas Kerja RKAS</span>
                  <span className="text-sky-300 font-normal">Scroll horizontal untuk lihat semua 12 bulan</span>
                </div>
                <div className="grid grid-cols-12 text-center font-mono-num divide-x divide-slate-200 bg-slate-50 font-semibold text-slate-700 py-1 border-b border-slate-200">
                  <div className="col-span-4 text-left px-2 font-sans">Kegiatan / Uraian Barang</div>
                  <div className="col-span-2">Harga</div>
                  <div className="col-span-1 text-blue-900">Jan–Mar</div>
                  <div className="col-span-1 text-blue-900">Apr–Jun</div>
                  <div className="col-span-1 text-emerald-800">Jul–Sep</div>
                  <div className="col-span-1 text-emerald-800">Okt–Des</div>
                  <div className="col-span-2">Total (Rp)</div>
                </div>
                <div className="grid grid-cols-12 text-center font-mono-num divide-x divide-slate-100 py-1.5 bg-white">
                  <div className="col-span-4 text-left px-2 font-sans font-medium text-slate-900">Kertas HVS A4 (Rim)</div>
                  <div className="col-span-2">55.000</div>
                  <div className="col-span-1">4</div>
                  <div className="col-span-1">4</div>
                  <div className="col-span-1">4</div>
                  <div className="col-span-1">4</div>
                  <div className="col-span-2 font-bold text-blue-950">880.000</div>
                </div>
              </div>

              <PageFooter pageNo={7} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 8: BAB 5 KONTROL PAGU & KUNCI ================= */}
          {showPage(8) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 5 · Validasi & Penguncian"
                title="Bar Kontrol Pagu & Aturan Baru Kunci Kertas Kerja"
                subtitle="Posisi: Strip horizontal di atas area kerja (muncul di semua menu kerja)"
              />

              <p className="text-[8pt] text-slate-700 leading-relaxed mb-3">
                Sebelum masuk ke menu <strong>Realisasi Anggaran</strong>, Kertas Kerja RKAS harus <strong>dikunci</strong> terlebih dahulu.
                Penguncian menjaga agar anggaran rencana menjadi patokan tetap saat pencatatan transaksi bulanan berjalan.
              </p>

              {/* 3D Visual Balance Bar Mockup */}
              <div className="iso-stage rounded-xl p-3 mb-3 print-break-inside-avoid">
                <div className="text-[7.5pt] font-bold text-slate-700 mb-2">
                  Anatomi 3 Kartu pada Bar Kontrol Pagu (Filter Sumber Dana + Tombol Kunci)
                </div>
                <div className="grid grid-cols-3 gap-2.5 text-[7.2pt]">
                  <div className="card-3d rounded-lg p-2.5">
                    <div className="font-bold text-slate-900">1. Tahunan (WAJIB SEIMBANG)</div>
                    <div className="mt-1 space-y-0.5 font-mono-num text-[6.9pt]">
                      <div className="flex justify-between"><span className="text-slate-500">Pagu:</span><strong>Rp 100.000.000</strong></div>
                      <div className="flex justify-between"><span className="text-slate-500">Belanja:</span><strong>Rp 100.000.000</strong></div>
                      <div className="flex justify-between text-emerald-700 font-bold border-t border-slate-200 pt-0.5">
                        <span>Sisa Total:</span><span>Rp 0 ✓</span>
                      </div>
                    </div>
                  </div>
                  <div className="card-3d-blue rounded-lg p-2.5">
                    <div className="font-bold text-blue-950">2. Tahap 1 (Jan–Jun)</div>
                    <div className="mt-1 space-y-0.5 font-mono-num text-[6.9pt]">
                      <div className="flex justify-between"><span className="text-slate-500">Pagu T1:</span><strong>Rp 50.000.000</strong></div>
                      <div className="flex justify-between"><span className="text-slate-500">Belanja:</span><strong>Rp 48.000.000</strong></div>
                      <div className="flex justify-between text-amber-800 font-bold border-t border-blue-200 pt-0.5">
                        <span>Selisih:</span><span>+Rp 2.000.000</span>
                      </div>
                    </div>
                  </div>
                  <div className="card-3d-amber rounded-lg p-2.5">
                    <div className="font-bold text-amber-950">3. Tahap 2 (Jul–Des)</div>
                    <div className="mt-1 space-y-0.5 font-mono-num text-[6.9pt]">
                      <div className="flex justify-between"><span className="text-slate-500">Pagu T2:</span><strong>Rp 50.000.000</strong></div>
                      <div className="flex justify-between"><span className="text-slate-500">Belanja:</span><strong>Rp 52.000.000</strong></div>
                      <div className="flex justify-between text-amber-900 font-bold border-t border-amber-300 pt-0.5">
                        <span>Selisih:</span><span>−Rp 2.000.000</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="mt-2 text-center text-[7.1pt] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded py-1">
                  Contoh di atas TETAP BISA DIKUNCI karena Sisa Total Tahunan = Rp 0!
                </div>
              </div>

              {/* Valid vs Invalid Comparison */}
              <div className="grid grid-cols-2 gap-3 mb-3 print-break-inside-avoid">
                <div className="card-3d-emerald rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[8.6pt] font-bold text-emerald-950 mb-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>Bisa Dikunci (Aturan Baru)</span>
                  </div>
                  <ul className="space-y-1 text-[7.5pt] text-slate-700 list-disc pl-4 leading-snug">
                    <li><strong>Total Pagu &gt; Rp 0</strong> (sudah diisi di Profil &amp; Pagu).</li>
                    <li><strong>Total Belanja Kertas Kerja = Total Pagu</strong> (<em>Sisa Total = Rp 0</em>).</li>
                    <li><strong>Walaupun T1 &amp; T2 tidak seimbang</strong> (mis. geser bulan antar tahap), sistem tetap mengizinkan penguncian dengan catatan informatif.</li>
                  </ul>
                </div>

                <div className="card-3d-rose rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[8.6pt] font-bold text-rose-950 mb-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-700" />
                    <span>Belum Bisa Dikunci</span>
                  </div>
                  <ul className="space-y-1 text-[7.5pt] text-slate-700 list-disc pl-4 leading-snug">
                    <li><strong>Total Pagu masih Rp 0</strong> (belum mengisi pagu di Profil).</li>
                    <li><strong>Sisa Total &gt; Rp 0</strong> (anggaran rencana masih kurang dari pagu).</li>
                    <li><strong>Sisa Total &lt; Rp 0</strong> (anggaran rencana melebihi pagu tahunan).</li>
                  </ul>
                </div>
              </div>

              <div className="space-y-2 mb-3">
                <PointCard code="5.1" title="Cara Mengunci Kertas Kerja" tone="blue">
                  Setelah Sisa Total menunjukkan <strong>Rp 0</strong>, klik tombol <strong>Kunci Kertas Kerja</strong> pada Bar Kontrol Pagu (atau dari Dashboard). Akan muncul dialog konfirmasi — klik setuju untuk mengaktifkan status terkunci.
                </PointCard>
                <PointCard code="5.2" title="Cara Membuka Kunci untuk Revisi / Pergeseran" tone="amber">
                  Bila sekolah mengalami perubahan RKAS, Bendahara dapat mengklik <strong>Buka Kunci</strong> untuk kembali mengedit baris yang <em>belum terealisasi</em>. Setelah selesai dan Sisa Total kembali Rp 0, kunci ulang kertas kerja.
                </PointCard>
              </div>

              <TipStrip title="Manfaat Aturan Kunci Baru" tone="emerald">
                Fleksibilitas ini sangat membantu ketika pembelanjaan riil sekolah lebih besar di Tahap 1 atau Tahap 2 (mis. pengadaan buku/kegiatan ujian), selama total anggaran setahun tetap tepat 100% sama dengan pagu SK.
              </TipStrip>

              <PageFooter pageNo={8} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 9: BAB 6 ANALISIS, REKAP & INPUT ARKAS ================= */}
          {showPage(9) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 6 · Evaluasi & Integrasi ARKAS"
                title="Analisis Belanja, Rekapitulasi & Asisten Input ARKAS"
                subtitle="Tiga menu pendukung sebelum pengesahan dan input ke aplikasi desktop ARKAS 4"
              />

              <div className="space-y-3 mb-3">
                <div className="card-3d rounded-xl p-3 print-break-inside-avoid">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 mb-2">
                    <div className="text-[9.2pt] font-bold text-slate-900">
                      6.1 Menu Analisis Belanja
                    </div>
                    <span className="badge-3d bg-pink-700 text-white px-2 py-0.5 rounded text-[6.8pt] font-bold">
                      Kontrol Proporsi &amp; Rincian Khusus
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[7.3pt]">
                    <div className="card-3d-blue rounded-lg p-2">
                      <div className="font-bold text-blue-950">a. Proporsi Kategori</div>
                      <p className="text-slate-600 mt-0.5 leading-snug">
                        Mengecek persentase belanja Honor, Buku, Pemeliharaan, Listrik/Internet, Ekskul, dll. terhadap pagu agar patuh juknis.
                      </p>
                    </div>
                    <div className="card-3d-indigo rounded-lg p-2">
                      <div className="font-bold text-indigo-950">b. Hitung Honor PTK</div>
                      <p className="text-slate-600 mt-0.5 leading-snug">
                        Daftarkan penerima honor, jabatan, dan nominal bulanan. Klik <strong>Sinkronkan ke Kertas Kerja</strong> untuk masuk otomatis ke RKAS.
                      </p>
                    </div>
                    <div className="card-3d-emerald rounded-lg p-2">
                      <div className="font-bold text-emerald-950">c. Ulangan Harian</div>
                      <p className="text-slate-600 mt-0.5 leading-snug">
                        Gunakan tombol <strong>Template Kelas 1–6</strong> untuk menghitung kebutuhan soal/fotokopi otomatis dan sinkron ke RKAS.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="card-3d rounded-xl p-3 print-break-inside-avoid">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 mb-2">
                    <div className="text-[9.2pt] font-bold text-slate-900">
                      6.2 Menu Rekapitulasi Anggaran
                    </div>
                    <span className="badge-3d bg-teal-700 text-white px-2 py-0.5 rounded text-[6.8pt] font-bold">
                      Ringkasan Rapat Tim BOS
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-[7.4pt] text-slate-700">
                    <div>
                      • <strong>Per Bulan (Jan–Des):</strong> Lihat arus rencana kas bulanan untuk mengantisipasi bulan beban tinggi.<br />
                      • <strong>Per Tahap (T1 vs T2):</strong> Pantau keseimbangan penyerapan semester 1 dan semester 2.
                    </div>
                    <div>
                      • <strong>Per Jenis Belanja:</strong> Pisahkan Belanja Operasi (Habis Pakai &amp; Jasa) dari Belanja Modal (Aset).<br />
                      • <strong>Filter Sumber Dana:</strong> Cek tiap sumber dana satu per satu atau gabungan keseluruhan.
                    </div>
                  </div>
                </div>

                <div className="card-3d rounded-xl p-3 print-break-inside-avoid">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 mb-2">
                    <div className="text-[9.2pt] font-bold text-slate-900">
                      6.3 Menu Input ARKAS (Copy Assistant)
                    </div>
                    <span className="badge-3d bg-cyan-700 text-white px-2 py-0.5 rounded text-[6.8pt] font-bold">
                      Anti Salah Ketik
                    </span>
                  </div>
                  <p className="text-[7.5pt] text-slate-600 mb-2">
                    Dirancang khusus saat Anda harus memindahkan rancangan dari BOSERA ke aplikasi resmi <strong>ARKAS 4</strong>:
                  </p>
                  <div className="grid grid-cols-4 gap-2 text-[7.2pt]">
                    {[
                      ['1. Filter', 'Pilih sumber dana / cari kegiatan'],
                      ['2. Salin', '1 klik salin kode, uraian & harga'],
                      ['3. Tempel', 'Paste langsung ke form ARKAS 4'],
                      ['4. Centang', 'Tandai item yang sudah terinput'],
                    ].map(([h, d]) => (
                      <div key={h} className="bg-cyan-50/80 border border-cyan-200 rounded-md p-2 text-center">
                        <div className="font-bold text-cyan-950">{h}</div>
                        <div className="text-slate-600 mt-0.5 leading-snug">{d}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick Transition Box */}
              <div className="card-3d-amber rounded-xl p-3 mt-auto mb-2 print-break-inside-avoid">
                <div className="text-[8.4pt] font-bold text-amber-950 mb-1 flex items-center gap-1.5">
                  <Lock className="w-4 h-4" />
                  <span>Gerbang Masuk ke Bagian Realisasi Anggaran (Bab 7–12)</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[7.4pt] text-amber-950/90">
                  <div>☐ Profil &amp; Pagu sudah lengkap.</div>
                  <div>☐ Sisa Total Pagu = <strong>Rp 0</strong>.</div>
                  <div>☐ Status Kertas Kerja = <strong>Terkunci</strong>.</div>
                </div>
              </div>

              <PageFooter pageNo={9} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 10: BAB 7 KAS & VENDOR (TAB 5 & 6) ================= */}
          {showPage(10) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 7 · Realisasi Anggaran (Persiapan Kas)"
                title="Penerimaan Dana, Tarik Tunai (Tab 6) & Master Vendor (Tab 5)"
                subtitle="Menu: Sidebar → Pelaporan & Realisasi → Realisasi Anggaran"
              />

              <Guide3DImage
                src={realisasi3dImg}
                alt="Visualisasi 3D aliran kas dari bank menuju dompet tunai dan kartu non-tunai lalu ke keranjang belanja"
                caption="Gambar 7.1 — Dana salur masuk ke saldo Non-Tunai (Bank); Tarik Tunai memindahkan sebagian dana ke Kas Tunai."
              />

              <div className="text-[8.4pt] font-bold text-slate-900 mb-1.5">
                A. Tab 6 — Penerimaan Dana &amp; Pengelolaan Saldo Kas
              </div>
              <div className="space-y-1.5 mb-2.5">
                <PointCard code="7.1" title="Catat Dana Masuk (Salur Tahap 1 / Tahap 2)" tone="blue">
                  Buka <strong>Tab 6. Penerimaan Dana</strong> → isi tanggal terima, tahap/sumber dana, dan nominal dana yang cair ke rekening bank sekolah. Nominal ini otomatis menambah saldo <strong>Non Tunai</strong> di kanan atas halaman Realisasi.
                </PointCard>
                <PointCard code="7.2" title="Catat Penarikan Tunai (Bila Ada Belanja Tunai)" tone="emerald">
                  Masih di Tab 6, gunakan bagian <strong>Tarik Tunai</strong>: isi tanggal, no. bukti/cek, dan nominal yang ditarik. Saldo <strong>Non Tunai berkurang</strong> dan saldo <strong>Kas Tunai bertambah</strong> sesuai nominal yang ditarik.
                </PointCard>
                <PointCard code="7.3" title="Validasi Otomatis Saat Belanja" tone="amber">
                  BOSERA selalu mengecek kecukupan saldo sebelum menyimpan transaksi. Bila muncul peringatan merah <em>Saldo Rp 0 / Kurang</em>, kembali ke Tab 6 untuk memastikan penerimaan atau tarik tunai sudah tercatat.
                </PointCard>
              </div>

              <div className="text-[8.4pt] font-bold text-slate-900 mb-1.5">
                B. Tab 5 — Master Vendor &amp; Jenis Transaksi Kustom
              </div>
              <div className="grid grid-cols-2 gap-2 text-[7.4pt] mb-2">
                <PointCard code="7.4" title="Mendaftarkan Vendor / Rekanan">
                  Isi <strong>Nama Toko/CV</strong>, <strong>Alamat</strong>, <strong>Kontak</strong>, <strong>NPWP</strong>, <strong>Nama Bank</strong> (mis. BJB), dan <strong>No. Rekening</strong>. Data ini otomatis muncul di form belanja, surat SI Bank, dan Bukti Pengadaan.
                </PointCard>
                <PointCard code="7.5" title="Menambah Jenis Transaksi Kustom">
                  Selain jenis bawaan (<em>Pembayaran Honor, Pembelanjaan SIPLah, dll.</em>), Anda bisa menambah jenis baru seperti <em>Langganan Daya &amp; Jasa</em> atau <em>Upah Kerja Harian</em> agar filter riwayat rapi.
                </PointCard>
              </div>

              {/* Mini Formula Box */}
              <div className="card-3d rounded-lg p-2.5 text-[7.4pt] flex items-center justify-between gap-3 bg-white print-break-inside-avoid">
                <div className="flex items-center gap-2 font-bold text-slate-800">
                  <Database className="w-4 h-4 text-emerald-700" />
                  <span>Rumus Saldo Real-Time:</span>
                </div>
                <div className="font-mono-num text-[7.2pt] text-slate-700">
                  <strong>Non-Tunai</strong> = Salur − Tarik Tunai − Belanja Non-Tunai ·{' '}
                  <strong>Tunai</strong> = Tarik Tunai − Belanja Tunai
                </div>
              </div>

              <PageFooter pageNo={10} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 11: BAB 8 TAB 1 RINCIAN BULANAN ================= */}
          {showPage(11) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 8 · Realisasi Anggaran (Tab 1)"
                title="Rincian Belanja Bulanan & Tab Status Realisasi"
                subtitle="Memantau mana anggaran yang sudah selesai, sebagian, atau belum dibelanjakan"
              />

              {/* 3D Replica of #009bfe sub-tab bar */}
              <div className="iso-stage rounded-xl p-3 mb-3 print-break-inside-avoid">
                <div className="text-[7.5pt] font-bold text-slate-700 mb-1.5">
                  Tampilan Bar 6 Sub-Tab Biru di Menu Realisasi Anggaran (Urutan Kerja Harian)
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1.5 bg-[#009bfe] rounded-lg text-[6.7pt] font-semibold badge-3d">
                  <span className="px-2 py-1 rounded bg-white text-slate-900 shadow-sm">
                    1. Rincian Belanja Bulanan
                  </span>
                  <span className="px-2 py-1 rounded text-white">2. Analisis &amp; Belanja</span>
                  <span className="px-2 py-1 rounded text-white">3. Riwayat Transaksi</span>
                  <span className="px-2 py-1 rounded text-white">4. Rekap Realisasi</span>
                  <span className="px-2 py-1 rounded text-white">5. Vendor &amp; Jenis Transaksi</span>
                  <span className="px-2 py-1 rounded text-white">6. Penerimaan Dana</span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[6.9pt] text-slate-600">
                  <div><strong>Tab 6 &amp; 5:</strong> Siapkan saldo kas &amp; vendor lebih dulu.</div>
                  <div><strong>Tab 1 → 2:</strong> Pilih item bulanan → catat belanja.</div>
                  <div><strong>Tab 3 &amp; 4:</strong> Cetak SI/SPJ/Excel &amp; lihat grafik rekap.</div>
                </div>
              </div>

              <div className="text-[8.4pt] font-bold text-slate-900 mb-1.5">
                8.1 Mengenal 4 Tab Status Realisasi (Filter Cepat Progres)
              </div>
              <div className="grid grid-cols-2 gap-2.5 mb-3 print-break-inside-avoid">
                <div className="card-3d rounded-lg p-2.5 text-[7.5pt]">
                  <div className="font-bold text-slate-900">1. Tab “Semua”</div>
                  <p className="text-slate-600 mt-0.5 leading-snug">
                    Menampilkan seluruh item RKAS pada bulan yang sedang dipilih tanpa membedakan status realisasinya.
                  </p>
                </div>
                <div className="card-3d-emerald rounded-lg p-2.5 text-[7.5pt]">
                  <div className="font-bold text-emerald-950">2. Tab “Sudah Terealisasi”</div>
                  <p className="text-slate-700 mt-0.5 leading-snug">
                    Item yang realisasinya sudah mencapai <strong>100% dari rencana</strong> bulan tersebut.
                  </p>
                </div>
                <div className="card-3d-amber rounded-lg p-2.5 text-[7.5pt]">
                  <div className="font-bold text-amber-950">3. Tab “Realisasi Sebagian”</div>
                  <p className="text-slate-700 mt-0.5 leading-snug">
                    Item yang baru dibelanjakan sebagian — masih memiliki sisa nominal rencana untuk transaksi berikutnya.
                  </p>
                </div>
                <div className="card-3d-rose rounded-lg p-2.5 text-[7.5pt]">
                  <div className="font-bold text-rose-950">4. Tab “Belum Terealisasi”</div>
                  <p className="text-slate-700 mt-0.5 leading-snug">
                    Item yang sama sekali <strong>belum dibelanjakan</strong> — fokus utama bendahara di bulan berjalan.
                  </p>
                </div>
              </div>

              <div className="space-y-2 mb-3">
                <PointCard code="8.2" title="Gunakan Filter Bulan, Kategori & Pencarian" tone="blue">
                  Saring daftar berdasarkan <strong>Bulan (Semua / Jan–Des)</strong>, <strong>Kategori</strong> (Habis Pakai, Modal, Jasa Kantor, Buku, dll.), atau ketik nama barang/kode rekening di kotak cari.
                </PointCard>
                <PointCard code="8.3" title="Masukkan Item ke Antrean Transaksi (Tab 2)" tone="emerald">
                  Klik tombol <strong>Analisis / Belanja</strong> pada baris item yang akan dibeli. Angka jumlah antrean pada label <strong>Tab 2. Analisis &amp; Belanja</strong> akan langsung bertambah. Anda dapat memilih beberapa item sekaligus untuk digabung dalam 1 transaksi/kuitansi.
                </PointCard>
                <PointCard code="8.4" title="Cara Mengubah Kategori Belanja Item">
                  Setiap item memiliki dropdown <strong>Kategori</strong> yang dapat disesuaikan langsung (mis. mengubah dari <em>Habis Pakai</em> ke <em>ATK</em> atau <em>Modal</em>) sehingga Rekap per Kategori tetap akurat.
                </PointCard>
              </div>

              <TipStrip title="Tips Praktis Bendahara" tone="blue">
                Di akhir setiap bulan, klik tab <strong>Belum Terealisasi</strong> dan pilih bulan berjalan untuk memastikan tidak ada kewajiban rutin (honor, listrik, internet) yang terlewat dicatat.
              </TipStrip>

              <PageFooter pageNo={11} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 12: BAB 9 TAB 2 INPUT TRANSAKSI ================= */}
          {showPage(12) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 9 · Realisasi Anggaran (Tab 2)"
                title="Mencatat Transaksi Belanja: Umum, SIPLah & Honor (07.12.)"
                subtitle="Panduan detail per kolom saat menyimpan transaksi di Tab 2. Analisis & Belanja"
              />

              {/* Field-by-field walkthrough table */}
              <div className="card-3d rounded-lg overflow-hidden text-[7.2pt] mb-3 print-break-inside-avoid">
                <div className="bg-blue-900 text-white px-3 py-1.5 font-bold">
                  Panduan Pengisian Setiap Kolom pada Formulir Transaksi
                </div>
                <table className="w-full">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="px-2.5 py-1 text-left w-[120px]">Nama Kolom</th>
                      <th className="px-2.5 py-1 text-left w-[58px]">Wajib?</th>
                      <th className="px-2.5 py-1 text-left">Cara Mengisi &amp; Penjelasan Pemula</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr>
                      <td className="px-2.5 py-1 font-bold text-slate-900">Tanggal Transaksi</td>
                      <td className="px-2.5 py-1 text-rose-700 font-bold">Ya</td>
                      <td className="px-2.5 py-1">Tanggal faktur/kuitansi/transfer bank.</td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td className="px-2.5 py-1 font-bold text-slate-900">Bulan Realisasi</td>
                      <td className="px-2.5 py-1 text-rose-700 font-bold">Ya</td>
                      <td className="px-2.5 py-1">Bulan pelaporan BKU/SPJ (Jan–Des).</td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-1 font-bold text-slate-900">No. Bukti / Surat</td>
                      <td className="px-2.5 py-1 text-rose-700 font-bold">Ya</td>
                      <td className="px-2.5 py-1">Format nomor surat sekolah. <strong>No. yang sama = otomatis gabung 1 SI Bank.</strong></td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td className="px-2.5 py-1 font-bold text-slate-900">Jenis Transaksi</td>
                      <td className="px-2.5 py-1 text-rose-700 font-bold">Ya</td>
                      <td className="px-2.5 py-1">Menentukan paket dokumen SPJ (Umum, SIPLah, Honor, Upah Kerja).</td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-1 font-bold text-slate-900">Metode Pembayaran</td>
                      <td className="px-2.5 py-1 text-rose-700 font-bold">Ya</td>
                      <td className="px-2.5 py-1">Pilih <strong>Non Tunai</strong> (bank) atau <strong>Tunai</strong> — saldo tersedia tampil di tombol.</td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td className="px-2.5 py-1 font-bold text-slate-900">Vendor / Penerima</td>
                      <td className="px-2.5 py-1 text-rose-700 font-bold">Ya</td>
                      <td className="px-2.5 py-1">Pilih dari Master Vendor (rekening auto-terisi) atau ketik manual.</td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-1 font-bold text-slate-900">Bank &amp; No. Rekening</td>
                      <td className="px-2.5 py-1 text-slate-500">Opsional</td>
                      <td className="px-2.5 py-1">Digunakan pada tabel pemindahbukuan Standing Instruction Bank.</td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td className="px-2.5 py-1 font-bold text-slate-900">PPh &amp; PPn (Rp)</td>
                      <td className="px-2.5 py-1 text-slate-500">Opsional</td>
                      <td className="px-2.5 py-1">Mengurangi Bruto → menghasilkan nominal <strong>Netto SI</strong> otomatis.</td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-1 font-bold text-slate-900">Keterangan Umum / SI</td>
                      <td className="px-2.5 py-1 text-slate-500">Opsional</td>
                      <td className="px-2.5 py-1">Catatan belanja; kolom SI khusus menimpa baris keterangan di surat SI.</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 2 Special Modes side by side */}
              <div className="grid grid-cols-2 gap-3 mb-2.5 print-break-inside-avoid">
                <div className="card-3d-amber rounded-xl p-2.5">
                  <div className="text-[8.3pt] font-bold text-amber-950 mb-1">
                    9.1 Mode Khusus Pembelanjaan SIPLah
                  </div>
                  <div className="text-[7.4pt] text-slate-700 leading-relaxed space-y-1">
                    <p>Saat Jenis Transaksi mengandung kata <strong>SIPLah</strong>, 2 kolom wajib otomatis muncul:</p>
                    <div>• <strong>Nomor PO (SIPLah) *</strong></div>
                    <div>• <strong>Nama Vendor (SIPLah) *</strong> (tersedia tombol <em>Salin dari Penerima</em>)</div>
                    <p className="pt-0.5">Keduanya otomatis disisipkan ke Keterangan belanja dan tabel SI Bank.</p>
                  </div>
                </div>

                <div className="card-3d-indigo rounded-xl p-2.5">
                  <div className="text-[8.3pt] font-bold text-indigo-950 mb-1">
                    9.2 Mode Khusus Honor (Kode 07.12.)
                  </div>
                  <div className="text-[7.4pt] text-slate-700 leading-relaxed space-y-1">
                    <p>Centang kotak <strong>Mode Transaksi Khusus Honor</strong> untuk membuka editor daftar penerima:</p>
                    <div>• Input per orang: Nama, Jabatan, Bank, Rekening, Bruto, PPh/PPn.</div>
                    <div>• Gunakan tombol sinkronisasi total ke item belanja RKAS.</div>
                    <p className="pt-0.5">Otomatis mencetak daftar TTD zig-zag di Bukti Pengadaan &amp; Sheet ke-2 Excel.</p>
                  </div>
                </div>
              </div>

              <PointCard code="9.3" title="Menyesuaikan Nominal Item & Menyimpan Transaksi" tone="emerald">
                Di tabel <strong>Rincian Item Belanja</strong> di bawah formulir, Anda dapat mengubah nominal realisasi tiap barang
                (bila berbeda dari rencana) atau menekan ikon <strong>panah putar</strong> untuk menyamakan persis dengan rencana.
                Setelah selesai, klik <strong>Simpan Transaksi</strong> — item otomatis berpindah ke <strong>Tab 3. Riwayat Transaksi</strong>.
              </PointCard>

              <PageFooter pageNo={12} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 13: BAB 10 TAB 3 RIWAYAT & AKSI ================= */}
          {showPage(13) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 10 · Realisasi Anggaran (Tab 3)"
                title="Riwayat Transaksi, Duplikat No. Surat & Bedah Kolom Aksi"
                subtitle="Semua transaksi tersimpan dikelola melalui 5 tombol aksi cepat di sisi kanan tabel"
              />

              {/* 3D Exploded Aksi Column Showcase */}
              <div className="iso-stage rounded-xl p-3 mb-3 print-break-inside-avoid">
                <div className="text-[7.6pt] font-bold text-slate-700 mb-2">
                  Visualisasi 3D Kolom “Aksi” pada Tabel Riwayat Transaksi
                </div>
                <div className="grid grid-cols-5 gap-2 text-center text-[6.9pt]">
                  <div className="card-3d-blue rounded-lg p-2">
                    <div className="mx-auto w-9 h-7 rounded bg-blue-50 border border-blue-300 text-blue-900 font-bold flex items-center justify-center gap-0.5 mb-1 badge-3d">
                      <FileText className="w-3 h-3" /> SI
                    </div>
                    <div className="font-bold text-blue-950">1. Buka SI</div>
                    <div className="text-slate-600 mt-0.5 leading-tight">Cetak surat bank SI</div>
                  </div>
                  <div className="card-3d-emerald rounded-lg p-2">
                    <div className="mx-auto w-8 h-7 rounded bg-emerald-50 border border-emerald-300 text-emerald-700 flex items-center justify-center mb-1 badge-3d">
                      <ClipboardList className="w-3.5 h-3.5" />
                    </div>
                    <div className="font-bold text-emerald-950">2. Rencana Tx</div>
                    <div className="text-slate-600 mt-0.5 leading-tight">List &amp; Export Excel</div>
                  </div>
                  <div className="card-3d-amber rounded-lg p-2">
                    <div className="mx-auto w-8 h-7 rounded bg-amber-50 border border-amber-300 text-amber-700 flex items-center justify-center mb-1 badge-3d">
                      <Pencil className="w-3.5 h-3.5" />
                    </div>
                    <div className="font-bold text-amber-950">3. Edit</div>
                    <div className="text-slate-600 mt-0.5 leading-tight">Ubah data &amp; item</div>
                  </div>
                  <div className="card-3d rounded-lg p-2">
                    <div className="mx-auto w-8 h-7 rounded bg-white border border-slate-300 text-slate-700 flex items-center justify-center mb-1 badge-3d">
                      <Printer className="w-3.5 h-3.5" />
                    </div>
                    <div className="font-bold text-slate-900">4. Bukti SPJ</div>
                    <div className="text-slate-600 mt-0.5 leading-tight">Cetak 3 / 7 dok.</div>
                  </div>
                  <div className="card-3d-rose rounded-lg p-2">
                    <div className="mx-auto w-8 h-7 rounded bg-red-50 border border-red-300 text-red-600 flex items-center justify-center mb-1 badge-3d">
                      <Trash2 className="w-3.5 h-3.5" />
                    </div>
                    <div className="font-bold text-rose-900">5. Hapus</div>
                    <div className="text-slate-600 mt-0.5 leading-tight">Pulihkan saldo</div>
                  </div>
                </div>
              </div>

              <div className="space-y-2 mb-3">
                <PointCard code="10.1" title="Tombol SI (Biru) — Standing Instruction Bank" tone="blue">
                  Membuka surat perintah transfer bank untuk transaksi tersebut. Bila ada transaksi lain dengan <strong>No. Bukti yang sama</strong> (ditandai lencana jumlah <em>tx</em>), seluruhnya otomatis digabung menjadi 1 surat SI rapi.
                </PointCard>
                <PointCard code="10.2" title="Ikon Clipboard (Hijau) — Daftar Rencana Transaksi & Excel" tone="emerald">
                  Membuka jendela khusus berisi kartu ringkasan KPI (<em>Total Rencana, Realisasi Bruto, Selisih, Netto SI &amp; Serapan %</em>), tabel perbandingan per item, pratinjau penerima honor, dan tombol <strong>Export Excel (.xlsx)</strong>.
                </PointCard>
                <PointCard code="10.3" title="Ikon Pensil (Oranye) — Edit Transaksi" tone="amber">
                  Mengubah tanggal, bulan, no. bukti, jenis transaksi, metode pembayaran, vendor, rekening, pajak PPh/PPn, daftar penerima honor, atau nominal item. Seluruh saldo kas dan RKAS langsung menyesuaikan otomatis.
                </PointCard>
                <PointCard code="10.4" title="Ikon Printer (Gelap) — Dokumen Bukti Pengadaan">
                  Membuka paket dokumen pengadaan yang sesuai secara otomatis (lihat detail lengkap di Bab 12, Hal. 15).
                </PointCard>
                <PointCard code="10.5" title="Ikon Tempat Sampah (Merah) — Hapus & Pulihkan Saldo" tone="rose">
                  Menghapus transaksi dari riwayat. Nominal realisasi yang tadinya terpotong akan <strong>kembali utuh</strong> ke saldo RKAS dan saldo kas (Tunai / Non-Tunai).
                </PointCard>
              </div>

              <TipStrip title="Fitur Duplikat dengan No. Surat yang Sama" tone="blue">
                Ketika Anda perlu mencatat beberapa transaksi terpisah (mis. 2 faktur berbeda dari toko berbeda) namun dibayarkan
                dalam <strong>1 surat Standing Instruction</strong>, cukup gunakan <strong>No. Bukti yang persis sama</strong>.
                BOSERA akan memberi tanda jumlah baris yang tergabung di tabel Riwayat dan panel SI Bank.
              </TipStrip>

              <PageFooter pageNo={13} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 14: BAB 11 SI BANK & EXCEL ================= */}
          {showPage(14) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 11 · Dokumen Bank & Excel"
                title="Standing Instruction Bank & Daftar Rencana Transaksi (.xlsx)"
                subtitle="Mengatur surat bank yang rapi dan mengekspor rencana transaksi berformula otomatis"
              />

              <Guide3DImage
                src={docs3dImg}
                alt="Visualisasi 3D tumpukan dokumen surat bank, workbook Excel, daftar honor, dan kuitansi"
                caption="Gambar 11.1 — Satu transaksi menghasilkan surat bank SI, workbook Excel berformula, daftar tanda tangan honor, & bukti SPJ."
              />

              <div className="text-[8.4pt] font-bold text-slate-900 mb-1.5">
                A. Panel Standing Instruction Bank (Bagian Atas Tab 3)
              </div>
              <div className="grid grid-cols-2 gap-2 mb-2.5">
                <PointCard code="11.1" title="Filter, Cari & Mode Kartu vs Tabel">
                  • Klik tab bulan (<em>Semua, Jan–Des</em>) untuk melihat surat per bulan.<br />
                  • Cari berdasarkan No. Bukti atau nama penerima.<br />
                  • Ganti tampilan antara <strong>Kartu</strong> (dikelompokkan per bulan + subtotal netto) atau <strong>Tabel</strong> ringkas.
                </PointCard>
                <PointCard code="11.2" title="Tombol Sembunyikan & Pengaturan Kuning" tone="amber">
                  • Klik <strong>Sembunyikan / Tampilkan</strong> untuk melipat panel SI agar tabel Riwayat Transaksi di bawah lebih luas.<br />
                  • Klik tombol kuning <strong>Pengaturan Standing Instruction</strong> untuk mengatur kop surat, rekening bank sekolah, tujuan bank, dan pejabat TTD.
                </PointCard>
              </div>

              <div className="text-[8.4pt] font-bold text-slate-900 mb-1.5">
                B. Struktur File Export Excel (.xlsx) dari Daftar Rencana Transaksi
              </div>
              <div className="card-3d-emerald rounded-xl p-3 text-[7.4pt] mb-2 print-break-inside-avoid">
                <div className="flex items-center justify-between border-b border-emerald-200 pb-1 mb-2">
                  <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                    Isi Workbook Excel Otomatis (Format A4 Landscape Siap Cetak)
                  </span>
                  <span className="font-mono-num text-[6.8pt] font-bold text-emerald-800">2 Sheet Otomatis</span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-slate-700">
                  <div className="space-y-0.5">
                    <div className="font-bold text-emerald-950">Sheet 1 — Rencana Transaksi</div>
                    <div>• <strong>Kop &amp; Judul:</strong> Nama sekolah, TA, label dokumen resmi.</div>
                    <div>• <strong>Metadata Grid:</strong> No. Bukti, Tanggal, Bulan, Jenis, Metode, Vendor, Bank/Rek, No. PO.</div>
                    <div>• <strong>Kartu KPI:</strong> Total Rencana, Realisasi Bruto, Selisih, Netto SI &amp; % Serapan.</div>
                    <div>• <strong>Tabel Berformula Asli:</strong> Kolom <em>Selisih</em> (<code>=Rencana-Real</code>), <em>Status</em> (<code>IF</code>), <em>Total</em> (<code>SUM</code>).</div>
                    <div>• <strong>Rekap &amp; TTD:</strong> Baris PPh/PPn, tabel rekap per kategori, blok TTD Kepala Sekolah &amp; Bendahara.</div>
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-bold text-indigo-950">Sheet 2 — Penerima Honor (Khusus Mode Honor)</div>
                    <div>• Otomatis dibuat bila transaksi memiliki penerima honor valid.</div>
                    <div>• Memuat No, Nama Penerima, Jabatan, Bank/Rekening, Nominal Bruto, PPh/PPn, Netto.</div>
                    <div>• Dilengkapi <strong>kolom tanda tangan zig-zag</strong> (kiri/kanan bergantian) yang lega untuk tanda tangan basah.</div>
                    <div>• Baris total bruto, pajak, dan netto memakai formula <code>SUM</code> otomatis.</div>
                  </div>
                </div>
              </div>

              <TipStrip title="Tips Mencetak File Excel Hasil Ekspor" tone="emerald">
                Pengaturan kertas (A4 Landscape, margin rapi, fit-to-1-page width, header &amp; footer halaman) sudah disetel otomatis di dalam file <code>.xlsx</code> — Anda cukup membuka di Microsoft Excel lalu tekan <strong>Ctrl + P</strong>.
              </TipStrip>

              <PageFooter pageNo={14} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 15: BAB 12 BUKTI PENGADAAN ================= */}
          {showPage(15) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 12 · Paket SPJ Otomatis"
                title="Dokumen Bukti Pengadaan (3 Paket Sesuai Jenis Belanja)"
                subtitle="Klik ikon Printer gelap pada kolom Aksi di Tab 3. Riwayat Transaksi"
              />

              <p className="text-[7.9pt] text-slate-700 leading-relaxed mb-3">
                Setiap jenis belanja memiliki aturan dokumen SPJ yang berbeda. BOSERA otomatis memilihkan paket dokumen yang tepat
                sehingga pengguna pemula tidak salah mencetak formulir:
              </p>

              {/* 3D Stacked Decks */}
              <div className="space-y-3 mb-3">
                <div className="card-3d-blue rounded-xl p-3 print-break-inside-avoid">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="text-[8.8pt] font-bold text-blue-950">
                      12.1 Paket A — Belanja Umum / Toko / Jasa (7 Dokumen + Perencanaan)
                    </div>
                    <span className="badge-3d bg-blue-900 text-white px-2 py-0.5 rounded text-[6.7pt] font-bold">
                      Non-SIPLah · Non-Honor
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 text-[7.1pt]">
                    {[
                      '1. Surat Pesanan (SP)',
                      '2. BAST',
                      '3. Gambar BAST',
                      '4. Hasil Pemeriksaan',
                      '5. Proforma Invoice',
                      '6. Invoice',
                      '7. Kuitansi',
                      '+ Dok. Perencanaan',
                    ].map((d) => (
                      <div key={d} className="bg-white border border-blue-200 rounded px-2 py-1.5 font-semibold text-blue-950 text-center shadow-sm">
                        {d}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card-3d-amber rounded-xl p-3 print-break-inside-avoid">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="text-[8.8pt] font-bold text-amber-950">
                      12.2 Paket B — Khusus Pembelanjaan SIPLah
                    </div>
                    <span className="badge-3d bg-amber-600 text-white px-2 py-0.5 rounded text-[6.7pt] font-bold">
                      Marketplace SIPLah
                    </span>
                  </div>
                  <p className="text-[7.5pt] text-slate-700 leading-relaxed">
                    Saat transaksi berjenis <strong>SIPLah</strong>, sistem langsung menampilkan tab <strong>Dokumen Perencanaan (SIPLah)</strong>.
                    Bukti SP, BAST, Invoice, dan Kuitansi tetap menggunakan dokumen resmi yang diterbitkan oleh platform SIPLah agar tidak ganda.
                  </p>
                </div>

                <div className="card-3d-indigo rounded-xl p-3 print-break-inside-avoid">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="text-[8.8pt] font-bold text-indigo-950">
                      12.3 Paket C — Khusus Honor &amp; Upah Kerja (3 Dokumen)
                    </div>
                    <span className="badge-3d bg-indigo-800 text-white px-2 py-0.5 rounded text-[6.7pt] font-bold">
                      Tanpa SP / BAST
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[7.3pt]">
                    <div className="bg-white border border-indigo-200 rounded-lg p-2">
                      <div className="font-bold text-indigo-950">1. Dokumen Perencanaan</div>
                      <div className="text-slate-600 mt-0.5 leading-snug">
                        Dasar kegiatan, anggaran rencana, dan tujuan pembayaran honor/upah kerja.
                      </div>
                    </div>
                    <div className="bg-white border border-indigo-200 rounded-lg p-2">
                      <div className="font-bold text-indigo-950">2. Daftar Penerima Honor</div>
                      <div className="text-slate-600 mt-0.5 leading-snug">
                        Daftar nama, jabatan, bruto, pajak, netto &amp; <strong>kolom tanda tangan zig-zag</strong>.
                      </div>
                    </div>
                    <div className="bg-white border border-indigo-200 rounded-lg p-2">
                      <div className="font-bold text-indigo-950">3. Kuitansi Pembayaran</div>
                      <div className="text-slate-600 mt-0.5 leading-snug">
                        Kuitansi lengkap nominal dan teks <em>terbilang</em> otomatis.
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <PointCard code="12.4" title="Cetak Semua Sekaligus atau Per Tab">
                  Pilih tab <strong>Semua Dokumen</strong> untuk mencetak satu bendel penuh sekaligus dalam 1 klik <strong>Cetak</strong>, atau pilih 1 tab tertentu jika hanya perlu mencetak ulang Kuitansi/BAST.
                </PointCard>
                <PointCard code="12.5" title="Edit Isi Dokumen & Unggah Foto BAST" tone="emerald">
                  Gunakan tombol editor di toolbar modal untuk menyesuaikan nomor surat, tanggal pemeriksaan, keterangan tambahan, serta melampirkan foto fisik barang pada tab <strong>3. Gambar BAST</strong>. Kolom <strong>Satuan Ukuran</strong> sudah diperlebar agar teks panjang (mis. <em>ORANG/KEGIATAN</em>) terbungkus rapi tanpa menabrak harga.
                </PointCard>
              </div>

              <PageFooter pageNo={15} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 16: BAB 13 LAPORAN & CLOUD ================= */}
          {showPage(16) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 13 · Pelaporan & Backup Cloud"
                title="Rekap Realisasi, Cetak RBK, 13 Dokumen & Google Sheets"
                subtitle="Tahap akhir pelaporan resmi dan penyimpanan cloud lintas perangkat"
              />

              <Guide3DImage
                src={reporting3dImg}
                alt="Visualisasi 3D printer laporan A4, grafik rekapitulasi, spreadsheet Excel, dan sinkronisasi cloud"
                caption="Gambar 13.1 — Seluruh laporan PDF, daftar per kategori, Excel, dan arsip Google Sheets diambil dari 1 sumber data."
              />

              <div className="grid grid-cols-2 gap-2 mb-2">
                <PointCard code="13.1" title="Tab 4. Rekap Realisasi (Grafik & Kategori)" tone="blue">
                  Menampilkan grafik serapan anggaran dan <strong>Rincian List Anggaran &amp; Barang per Kategori</strong> (Habis Pakai, Modal, Buku, dll.) lengkap dengan filter bulan dan tombol cetak PDF <strong>A4 Portrait margin 1,5 cm fit 1 halaman</strong>.
                </PointCard>
                <PointCard code="13.2" title="Menu Cetak & Ekspor RBK" tone="emerald">
                  Filter periode <strong>Semua (Jan–Des)</strong>, <strong>Tahap 1</strong>, atau <strong>Tahap 2</strong>. Juga dilengkapi tampilan &amp; ekspor <strong>Rincian List Anggaran &amp; Barang per Kategori</strong> yang bisa difilter per bulan.
                </PointCard>
              </div>

              {/* 13 Dokumen Pelaporan */}
              <div className="card-3d rounded-lg overflow-hidden text-[7.1pt] mb-2 print-break-inside-avoid">
                <div className="bg-slate-800 text-white px-3 py-1 font-bold flex justify-between">
                  <span>13.3 Menu Dokumen Pelaporan (13 Jenis Resmi · 21+ Halaman)</span>
                  <span className="text-slate-300 font-normal">P = Portrait · L = Landscape</span>
                </div>
                <div className="p-2 grid grid-cols-3 gap-x-2 gap-y-1 bg-white">
                  <div><strong>01.</strong> Data Dana BOS (P)</div>
                  <div><strong>06.</strong> Daftar Tim BOS (P)</div>
                  <div><strong>11.</strong> SK PBJ (P)</div>
                  <div><strong>02.</strong> Surat Edaran (P)</div>
                  <div><strong>07.</strong> SK Tim BOS (P)</div>
                  <div><strong>12.</strong> BA Pemeriksaan Kas (P)</div>
                  <div><strong>03.</strong> Lembar Pengesahan (L)</div>
                  <div><strong>08.</strong> Analisis Honor (P)</div>
                  <div><strong>13.</strong> Register Penutupan Kas (P)</div>
                  <div><strong>04.</strong> Cover / Sampul (L)</div>
                  <div><strong>09.</strong> Analisis Buku (P)</div>
                  <div className="text-blue-900 font-semibold">✓ Tab “Semua Dokumen”</div>
                  <div><strong>05.</strong> Berita Acara (P)</div>
                  <div><strong>10.</strong> Analisis Pemeliharaan (P)</div>
                  <div className="text-slate-500 italic">Otomatis dari Profil &amp; RKAS</div>
                </div>
              </div>

              {/* Google Sheets Sync v3 */}
              <div className="card-3d-blue rounded-xl p-2.5 text-[7.3pt] print-break-inside-avoid">
                <div className="font-bold text-blue-950 flex items-center gap-1.5 mb-1.5">
                  <CloudUpload className="w-4 h-4 text-sky-700" />
                  <span>13.4 Sinkronisasi Google Sheets (Arsip 13 Tab Cloud Otomatis)</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-white border border-blue-200 rounded p-1.5">
                    <strong>1. Hubungkan</strong><br />Klik <em>Hubungkan Sheets</em> di kiri bawah → tempel URL Web App Apps Script v3.
                  </div>
                  <div className="bg-white border border-blue-200 rounded p-1.5">
                    <strong>2. Push (Simpan)</strong><br />Kirim semua 9 tab RKAS/Rapor + 4 tab Realisasi ke Google Sheets.
                  </div>
                  <div className="bg-white border border-blue-200 rounded p-1.5">
                    <strong>3. Pull (Ambil)</strong><br />Tarik data terbaru saat pindah ke laptop lain.
                  </div>
                </div>
              </div>

              <PageFooter pageNo={16} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 17: BAB 14 CHECKLIST & FAQ ================= */}
          {showPage(17) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Bab 14 · Panduan Operasional Harian"
                title="Checklist Rutin Bendahara & Solusi Masalah (FAQ)"
                subtitle="Daftar periksa siap cetak dan jawaban langkah demi langkah atas kendala umum pemula"
              />

              <div className="grid grid-cols-3 gap-2 mb-3 text-[7.2pt] print-break-inside-avoid">
                <div className="card-3d-blue rounded-lg p-2.5">
                  <div className="font-bold text-blue-950 mb-1.5">Awal Tahun Anggaran</div>
                  {[
                    'Isi Profil & NIP pejabat',
                    'Input Pagu T1 & T2',
                    'Lengkapi Master Vendor',
                    'Impor Rapor Pendidikan',
                    'Susun RKAS / Impor PDF',
                    'Cek Analisis & Rekap',
                    'Kunci Kertas Kerja',
                  ].map((it) => (
                    <div key={it} className="flex items-start gap-1.5 mb-0.5">
                      <span className="w-3 h-3 border border-blue-500 rounded-[2px] bg-white shrink-0 mt-0.5" />
                      <span>{it}</span>
                    </div>
                  ))}
                </div>
                <div className="card-3d-emerald rounded-lg p-2.5">
                  <div className="font-bold text-emerald-950 mb-1.5">Rutinitas Setiap Bulan</div>
                  {[
                    'Catat dana salur (Tab 6)',
                    'Catat Tarik Tunai bila perlu',
                    'Cek tab Belum Terealisasi',
                    'Input transaksi (Tab 2)',
                    'Cetak SI & Export Excel',
                    'Cetak Bukti SPJ / Honor',
                    'Backup JSON / Push Sheets',
                  ].map((it) => (
                    <div key={it} className="flex items-start gap-1.5 mb-0.5">
                      <span className="w-3 h-3 border border-emerald-600 rounded-[2px] bg-white shrink-0 mt-0.5" />
                      <span>{it}</span>
                    </div>
                  ))}
                </div>
                <div className="card-3d-amber rounded-lg p-2.5">
                  <div className="font-bold text-amber-950 mb-1.5">Akhir Tahap / Tahun</div>
                  {[
                    'Pastikan semua tx tercatat',
                    'Periksa Tab 4 Rekap',
                    'Cetak RBK & List Kategori',
                    'Cetak 13 Dok. Pelaporan',
                    'Cek BA & Register Kas',
                    'Cetak PDF panduan ini',
                    'Simpan arsip JSON final',
                  ].map((it) => (
                    <div key={it} className="flex items-start gap-1.5 mb-0.5">
                      <span className="w-3 h-3 border border-amber-600 rounded-[2px] bg-white shrink-0 mt-0.5" />
                      <span>{it}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card-3d rounded-xl overflow-hidden print-break-inside-avoid">
                <div className="bg-slate-800 text-white px-3 py-1.5 text-[8.1pt] font-bold flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Pemecahan Masalah Cepat (Penyebab &amp; Langkah Perbaikan)</span>
                </div>
                <div className="divide-y divide-slate-200 text-[7.3pt]">
                  {[
                    ['Tombol "Kunci Kertas Kerja" tidak bisa diklik', 'Cek Bar Kontrol Pagu. Pastikan Total Pagu > Rp 0 dan Sisa Total Tahunan = Rp 0 (beda nominal antara T1 & T2 tetap boleh dikunci).'],
                    ['Gagal simpan transaksi: "Saldo Rp 0 / Kurang"', 'Buka Tab 6. Penerimaan Dana → catat dana salur untuk Non-Tunai, atau catat Tarik Tunai untuk menambah Kas Tunai.'],
                    ['Gagal simpan transaksi SIPLah', 'Lengkapi 2 kolom wajib khusus SIPLah: Nomor PO (SIPLah) dan Nama Vendor (SIPLah).'],
                    ['2 transaksi tergabung ke 1 surat SI Bank', 'Karena memakai No. Bukti/Surat yang persis sama. Bila ingin terpisah, ubah salah satu No. Bukti (mis. tambah akhiran A/B).'],
                    ['Tidak bisa mengubah item di Kertas Kerja RKAS', 'Cek 3 hal: (1) Peran aktif harus Bendahara, (2) Kertas Kerja harus tidak terkunci, (3) bulan item belum memiliki transaksi realisasi.'],
                    ['Warna & border tabel hilang saat cetak PDF', 'Di jendela cetak browser, pastikan kotak centang "Background graphics" (Grafik latar belakang) diaktifkan.'],
                    ['Salah ketik nominal transaksi yang sudah tersimpan', 'Jangan dihapus. Klik ikon Pensil oranye (Edit) pada Tab 3 Riwayat, perbaiki angka, lalu klik Simpan Perubahan.'],
                    ['Ingin memindahkan seluruh data ke komputer baru', 'Di komputer lama: Profil & Pagu → Ekspor JSON. Di komputer baru: Restore JSON (atau pakai Google Sheets Push/Pull).'],
                  ].map(([q, a], i) => (
                    <div key={q} className={`px-3 py-1.5 ${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}`}>
                      <div className="font-bold text-slate-900">{i + 1}. {q}</div>
                      <div className="text-slate-600 mt-0.5 leading-snug">→ {a}</div>
                    </div>
                  ))}
                </div>
              </div>

              <PageFooter pageNo={17} schoolName={schoolName} tahun={tahun} />
            </section>
          )}

          {/* ================= PAGE 18: LAMPIRAN GLOSARIUM & CETAK ================= */}
          {showPage(18) && (
            <section className="doc-sheet doc-sheet-portrait panduan-sheet flex flex-col">
              <PageHeader
                chapter="Lampiran"
                title="Glosarium Lengkap, Kalibrasi Cetak PDF & Kartu Sekolah"
                subtitle="Referensi cepat istilah keuangan sekolah dan panduan cetak bebas potong"
              />

              <div className="card-3d rounded-lg overflow-hidden mb-3 text-[7.2pt] print-break-inside-avoid">
                <div className="bg-blue-900 text-white px-3 py-1 font-bold">
                  Glosarium Istilah Penting (16 Istilah)
                </div>
                <div className="grid grid-cols-2 divide-x divide-slate-200">
                  <div className="divide-y divide-slate-100">
                    {[
                      ['ARKAS 4', 'Aplikasi resmi Kemendikdasmen penyusunan RKAS sekolah.'],
                      ['BOSP', 'Bantuan Operasional Satuan Pendidikan (Reguler/Kinerja).'],
                      ['Pagu Anggaran', 'Batas maksimal dana yang boleh direncanakan dalam 1 tahun/tahap.'],
                      ['Tahap 1 & Tahap 2', 'Pembagian periode salur: T1 (Jan–Jun) dan T2 (Jul–Des).'],
                      ['Sisa Total Rp 0', 'Seluruh pagu tahunan sudah terbagi habis di kertas kerja.'],
                      ['Standing Instruction', 'Surat perintah ke bank untuk memindahbukukan dana.'],
                      ['Bruto vs Netto', 'Bruto = harga kotor; Netto = bersih setelah dikurangi pajak.'],
                      ['PPh / PPn', 'Potongan pajak penghasilan / pajak pertambahan nilai.'],
                    ].map(([k, v], i) => (
                      <div key={k} className={`px-2.5 py-1.5 ${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}`}>
                        <strong className="text-slate-900">{k}:</strong> <span className="text-slate-600">{v}</span>
                      </div>
                    ))}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {[
                      ['SIPLah', 'Marketplace pengadaan resmi barang/jasa dana BOS.'],
                      ['SP', 'Surat Pesanan barang/jasa ke toko/rekanan.'],
                      ['BAST', 'Berita Acara Serah Terima barang dari penyedia.'],
                      ['SHP', 'Surat Hasil Pemeriksaan kesesuaian kondisi barang.'],
                      ['Proforma / Invoice', 'Tagihan sementara (Proforma) & tagihan resmi (Invoice).'],
                      ['Habis Pakai / Modal', 'Habis pakai = sekali pakai (ATK); Modal = aset jangka panjang.'],
                      ['IndexedDB', 'Penyimpanan lokal otomatis di dalam browser perangkat.'],
                      ['GAS v3', 'Google Apps Script penghubung 13 tab Google Sheets.'],
                    ].map(([k, v], i) => (
                      <div key={k} className={`px-2.5 py-1.5 ${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}`}>
                        <strong className="text-slate-900">{k}:</strong> <span className="text-slate-600">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3D Print Calibration Steps */}
              <div className="card-3d-blue rounded-xl p-3 mb-3 print-break-inside-avoid">
                <div className="text-[8.6pt] font-bold text-blue-950 flex items-center gap-1.5 mb-2">
                  <Printer className="w-4 h-4 text-blue-900" />
                  <span>4 Pengaturan Wajib Saat Menyimpan Modul Ini ke PDF</span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-[7.2pt] text-center">
                  <div className="bg-white border border-blue-200 rounded-lg p-2">
                    <div className="badge-3d bg-blue-900 text-white w-5 h-5 rounded-full text-[7pt] font-bold mx-auto flex items-center justify-center mb-1">1</div>
                    <div className="font-bold text-slate-900">Destination</div>
                    <div className="text-slate-600 mt-0.5">Save as PDF</div>
                  </div>
                  <div className="bg-white border border-blue-200 rounded-lg p-2">
                    <div className="badge-3d bg-blue-900 text-white w-5 h-5 rounded-full text-[7pt] font-bold mx-auto flex items-center justify-center mb-1">2</div>
                    <div className="font-bold text-slate-900">Paper Size</div>
                    <div className="text-slate-600 mt-0.5">A4 · Portrait</div>
                  </div>
                  <div className="bg-white border border-blue-200 rounded-lg p-2">
                    <div className="badge-3d bg-blue-900 text-white w-5 h-5 rounded-full text-[7pt] font-bold mx-auto flex items-center justify-center mb-1">3</div>
                    <div className="font-bold text-slate-900">Margins &amp; Scale</div>
                    <div className="text-slate-600 mt-0.5">1,5 cm · 100%</div>
                  </div>
                  <div className="bg-white border border-blue-200 rounded-lg p-2">
                    <div className="badge-3d bg-emerald-700 text-white w-5 h-5 rounded-full text-[7pt] font-bold mx-auto flex items-center justify-center mb-1">4</div>
                    <div className="font-bold text-slate-900">Options</div>
                    <div className="text-emerald-800 font-semibold mt-0.5">✓ Background graphics</div>
                  </div>
                </div>
              </div>

              {/* Active School Profile Card */}
              <div className="card-3d rounded-xl p-3.5 mt-auto mb-2.5 print-break-inside-avoid">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 text-blue-900 font-bold text-[8.8pt]">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Kartu Identitas Sekolah Aktif (Otomatis dari Profil &amp; Pagu)</span>
                  </div>
                  <span className="text-[7pt] font-mono-num font-bold text-slate-500">TA {tahun}</span>
                </div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[7.7pt] text-slate-700">
                  <div><span className="text-slate-500">Nama Sekolah:</span> <strong className="text-slate-900">{schoolName}</strong></div>
                  <div><span className="text-slate-500">NPSN:</span> <strong className="font-mono-num text-slate-900">{school.npsn || '-'}</strong></div>
                  <div><span className="text-slate-500">Kepala Sekolah:</span> <strong className="text-slate-900">{school.nama_kepsek || '-'}</strong></div>
                  <div><span className="text-slate-500">Bendahara BOS:</span> <strong className="text-slate-900">{school.nama_bendahara || '-'}</strong></div>
                  <div><span className="text-slate-500">Pengawas Bina:</span> <strong className="text-slate-900">{school.nama_pengawas || '-'}</strong></div>
                  <div><span className="text-slate-500">Kecamatan:</span> <strong className="text-slate-900">{school.kecamatan || '-'}</strong></div>
                </div>
              </div>

              <div className="text-center text-[7.4pt] text-slate-500 mb-1.5 flex items-center justify-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-slate-400" />
                <span>Modul Panduan 3D Visual Layout · Dirancang agar pengguna pemula menguasai BOSERA tanpa kendala.</span>
              </div>

              <PageFooter pageNo={18} schoolName={schoolName} tahun={tahun} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
