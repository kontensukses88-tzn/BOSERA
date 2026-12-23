import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ArkasImportMode,
  ParsedArkasPdfDocument,
  ParsedArkasPdfRow,
  parseArkasMonthlyPdf,
} from '../utils/arkasPdfParser';
import { MONTH_NAMES, MONTH_SHORT, formatNumber, formatRupiah } from '../utils/rkasMath';

interface ImportArkasPdfModalProps {
  open: boolean;
  existingItemCount: number;
  defaultSumberDana: string;
  schoolName: string;
  schoolNpsn: string;
  onClose: () => void;
  onConfirmImport: (payload: {
    docs: ParsedArkasPdfDocument[];
    mode: ArkasImportMode;
    syncSchoolInfo: boolean;
  }) => Promise<void>;
}

export const ImportArkasPdfModal: React.FC<ImportArkasPdfModalProps> = ({
  open,
  existingItemCount,
  defaultSumberDana,
  schoolName,
  schoolNpsn,
  onClose,
  onConfirmImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [docs, setDocs] = useState<ParsedArkasPdfDocument[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [mode, setMode] = useState<ArkasImportMode>('merge');
  const [syncSchoolInfo, setSyncSchoolInfo] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseProgress, setParseProgress] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [rowSearch, setRowSearch] = useState('');
  const [onlyMismatch, setOnlyMismatch] = useState(false);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDocId) || docs[0] || null,
    [docs, activeDocId]
  );

  const summary = useMemo(() => {
    const months = Array.from(
      new Set(docs.map((d) => d.bulan).filter((m): m is number => Boolean(m && m >= 1 && m <= 12)))
    ).sort((a, b) => a - b);
    const totalRows = docs.reduce((a, b) => a + b.rows.length, 0);
    const totalBelanja = docs.reduce((a, b) => a + b.totalBelanja, 0);
    const maxPenerimaan = Math.max(0, ...docs.map((d) => d.totalPenerimaan || 0));
    const missingMonthDocs = docs.filter((d) => !d.bulan || d.bulan < 1 || d.bulan > 12);
    const mismatchCount = docs.reduce(
      (a, b) => a + b.rows.filter((r) => r.hasCalcMismatch).length,
      0
    );
    const firstWithMeta = docs.find((d) => d.namaSekolah || d.npsn || d.tahunAnggaran) || null;
    return {
      months,
      totalRows,
      totalBelanja,
      maxPenerimaan,
      missingMonthDocs,
      mismatchCount,
      firstWithMeta,
    };
  }, [docs]);

  const filteredRows = useMemo(() => {
    if (!activeDoc) return [];
    const q = rowSearch.trim().toLowerCase();
    return activeDoc.rows.filter((r) => {
      if (onlyMismatch && !r.hasCalcMismatch) return false;
      if (!q) return true;
      return (
        r.uraian.toLowerCase().includes(q) ||
        r.kodeRekening.toLowerCase().includes(q) ||
        r.kodeKegiatan.toLowerCase().includes(q) ||
        r.satuan.toLowerCase().includes(q)
      );
    });
  }, [activeDoc, rowSearch, onlyMismatch]);

  if (!open) return null;

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (files.length === 0) {
      setParseError('Pilih file berformat PDF (Rincian Kertas Kerja perBulan dari ARKAS).');
      return;
    }

    setParsing(true);
    setParseError(null);
    const newlyParsed: ParsedArkasPdfDocument[] = [];
    const failedFiles: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setParseProgress(`Membaca (${i + 1}/${files.length}): ${f.name}`);
        try {
          const parsed = await parseArkasMonthlyPdf(f);
          if (!parsed.sumberDana) {
            parsed.sumberDana = defaultSumberDana || 'BOSP Reguler';
          }
          newlyParsed.push(parsed);
        } catch (err) {
          failedFiles.push(
            `${f.name} (${err instanceof Error ? err.message : 'gagal dibaca'})`
          );
        }
      }

      if (newlyParsed.length > 0) {
        setDocs((prev) => {
          // Sort merged list by month (unknown at end)
          const next = [...prev, ...newlyParsed].sort(
            (a, b) => (a.bulan || 99) - (b.bulan || 99)
          );
          return next;
        });
        setActiveDocId((curr) => curr || newlyParsed[0].id);
        setRowSearch('');
        setOnlyMismatch(false);
      }

      if (failedFiles.length > 0) {
        setParseError(`Beberapa file gagal dibaca: ${failedFiles.join(', ')}`);
      }
    } finally {
      setParsing(false);
      setParseProgress('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const updateDoc = (
    docId: string,
    updater: (doc: ParsedArkasPdfDocument) => ParsedArkasPdfDocument
  ) => {
    setDocs((prev) => prev.map((d) => (d.id === docId ? updater(d) : d)));
  };

  const updateRow = (
    docId: string,
    rowKey: string,
    patch: Partial<Pick<ParsedArkasPdfRow, 'uraian' | 'volume' | 'satuan' | 'tarifHarga'>>
  ) => {
    updateDoc(docId, (doc) => {
      const nextRows = doc.rows.map((r) => {
        if (r.rowKey !== rowKey) return r;
        const volume = patch.volume !== undefined ? Math.max(0, patch.volume) : r.volume;
        const tarifHarga =
          patch.tarifHarga !== undefined ? Math.max(0, Math.round(patch.tarifHarga)) : r.tarifHarga;
        const jumlah = Math.round(volume * tarifHarga);
        return {
          ...r,
          ...patch,
          volume,
          tarifHarga,
          jumlah,
          hasCalcMismatch: false,
        };
      });
      return {
        ...doc,
        rows: nextRows,
        totalBelanja: nextRows.reduce((a, b) => a + b.jumlah, 0),
      };
    });
  };

  const deleteRow = (docId: string, rowKey: string) => {
    updateDoc(docId, (doc) => {
      const nextRows = doc.rows.filter((r) => r.rowKey !== rowKey);
      return {
        ...doc,
        rows: nextRows,
        totalBelanja: nextRows.reduce((a, b) => a + b.jumlah, 0),
      };
    });
  };

  const removeDoc = (docId: string) => {
    setDocs((prev) => {
      const next = prev.filter((d) => d.id !== docId);
      if (activeDocId === docId) {
        setActiveDocId(next[0]?.id || null);
      }
      return next;
    });
  };

  const canApply =
    docs.length > 0 &&
    summary.totalRows > 0 &&
    summary.missingMonthDocs.length === 0 &&
    !parsing &&
    !applying;

  const handleApply = async () => {
    if (!canApply) return;
    setApplying(true);
    setParseError(null);
    try {
      await onConfirmImport({ docs, mode, syncSchoolInfo });
      setDocs([]);
      setActiveDocId(null);
      setSyncSchoolInfo(false);
      setMode('merge');
      onClose();
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Gagal menerapkan hasil impor PDF ke Kertas Kerja.'
      );
    } finally {
      setApplying(false);
    }
  };

  const handleClose = () => {
    if (applying || parsing) return;
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/55 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-arkas-pdf-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-cyan-600 text-white flex items-center justify-center shrink-0">
              <FileUp className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="import-arkas-pdf-title"
                className="text-sm font-bold text-slate-900 truncate"
              >
                Impor Kertas Kerja dari PDF Resmi ARKAS (Per Bulan)
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Unggah 1 atau beberapa file PDF &ldquo;Rincian Kertas Kerja perBulan&rdquo; sekaligus (Januari–Desember). Dibaca langsung di browser tanpa internet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup modal impor PDF"
            className="p-1.5 text-slate-500 hover:bg-slate-200/70 rounded-md shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleFiles(e.target.files);
              }
            }}
          />

          {/* Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files.length > 0) {
                void handleFiles(e.dataTransfer.files);
              }
            }}
            onClick={() => !parsing && fileInputRef.current?.click()}
            className={`cursor-pointer border-2 border-dashed rounded-xl transition-colors flex flex-col sm:flex-row items-center justify-between gap-3 ${
              docs.length === 0 ? 'p-7 text-center sm:text-left' : 'px-4 py-3'
            } ${
              dragOver
                ? 'border-cyan-500 bg-cyan-50'
                : 'border-slate-300 bg-slate-50/70 hover:border-cyan-500 hover:bg-cyan-50/40'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-cyan-100 text-cyan-700 flex items-center justify-center shrink-0">
                {parsing ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Upload className="w-5 h-5" />
                )}
              </div>
              <div className="text-left">
                <div className="text-xs font-semibold text-slate-900">
                  {parsing
                    ? parseProgress || 'Membaca file PDF...'
                    : docs.length === 0
                    ? 'Klik atau seret file PDF Rincian Kertas Kerja perBulan ARKAS ke sini'
                    : 'Tambah file PDF bulan lainnya (bisa pilih banyak file sekaligus)'}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Mendukung PDF digital multi-halaman langsung dari tombol Cetak/Ekspor PDF aplikasi ARKAS (Kode Program SNP, Kode Rekening, Volume, Satuan &amp; Tarif Harga).
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={parsing}
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="px-3.5 h-8 text-xs font-semibold text-white bg-cyan-700 hover:bg-cyan-800 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {docs.length === 0 ? 'Pilih File PDF' : '+ Tambah PDF'}
            </button>
          </div>

          {parseError && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Parsed Content */}
          {docs.length > 0 && (
            <>
              {/* Compact Summary Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-[11px] text-slate-500">File &amp; Bulan Terbaca</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    {docs.length} PDF · {summary.months.length} Bln
                  </div>
                  <div className="text-[10px] text-slate-600 mt-0.5 truncate">
                    {summary.months.length > 0
                      ? summary.months.map((m) => MONTH_SHORT[m - 1]).join(', ')
                      : 'Pilih bulan secara manual'}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-[11px] text-slate-500">Baris Belanja Terdeteksi</div>
                  <div className="text-base font-bold font-mono-num text-slate-900 mt-0.5">
                    {formatNumber(summary.totalRows)} baris
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {summary.mismatchCount > 0 ? (
                      <span className="text-amber-700 font-medium">
                        {summary.mismatchCount} baris perlu dicek
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-medium">
                        Seluruh perhitungan cocok
                      </span>
                    )}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-[11px] text-slate-500">Total Belanja dari PDF</div>
                  <div className="text-base font-bold font-mono-num text-blue-900 mt-0.5">
                    {formatRupiah(summary.totalBelanja)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Akumulasi seluruh file terpilih
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-[11px] text-slate-500">Pagu / Penerimaan PDF</div>
                  <div className="text-base font-bold font-mono-num text-emerald-800 mt-0.5">
                    {summary.maxPenerimaan > 0 ? formatRupiah(summary.maxPenerimaan) : '-'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                    {summary.firstWithMeta?.namaSekolah || schoolName}
                  </div>
                </div>
              </div>

              {/* Import Mode & Optional Profile Sync */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {([
                    {
                      id: 'merge' as ArkasImportMode,
                      title: 'Gabung / Perbarui Bulan',
                      desc: 'Pertahankan data lama. Perbarui item yang cocok & tambahkan item baru hanya untuk bulan PDF.',
                    },
                    {
                      id: 'replace_month' as ArkasImportMode,
                      title: 'Ganti Bulan Terpilih',
                      desc: `Kosongkan volume bulan ${
                        summary.months.length > 0
                          ? summary.months.map((m) => MONTH_SHORT[m - 1]).join(', ')
                          : 'PDF'
                      } terlebih dulu, lalu isi ulang sesuai PDF.`,
                    },
                    {
                      id: 'replace_all' as ArkasImportMode,
                      title: 'Ganti Seluruh Kertas Kerja',
                      desc: `Hapus ${existingItemCount} rincian lama dan ganti penuh dengan seluruh hasil impor PDF.`,
                    },
                  ]).map((opt) => {
                    const active = mode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMode(opt.id)}
                        className={`text-left p-2.5 rounded-lg border transition-colors ${
                          active
                            ? opt.id === 'replace_all'
                              ? 'bg-red-50 border-red-400 text-red-950'
                              : 'bg-cyan-50 border-cyan-500 text-cyan-950'
                            : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                          <span>{opt.title}</span>
                          <span
                            className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 ${
                              active
                                ? opt.id === 'replace_all'
                                  ? 'border-red-600 bg-red-600'
                                  : 'border-cyan-600 bg-cyan-600'
                                : 'border-slate-300'
                            }`}
                          />
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 leading-snug">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>

                {summary.firstWithMeta && (
                  <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer pt-1 border-t border-slate-200/80">
                    <input
                      type="checkbox"
                      checked={syncSchoolInfo}
                      onChange={(e) => setSyncSchoolInfo(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-cyan-700 focus:ring-cyan-600"
                    />
                    <span>
                      Perbarui info profil sekolah dari PDF (
                      <strong>{summary.firstWithMeta.namaSekolah || schoolName}</strong>
                      {summary.firstWithMeta.npsn ? `, NPSN ${summary.firstWithMeta.npsn}` : schoolNpsn ? `, NPSN ${schoolNpsn}` : ''}
                      {summary.firstWithMeta.tahunAnggaran ? `, TA ${summary.firstWithMeta.tahunAnggaran}` : ''}
                      {summary.firstWithMeta.sumberDana ? `, ${summary.firstWithMeta.sumberDana}` : ''}
                      ).
                    </span>
                  </label>
                )}
              </div>

              {/* Per-File Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                {docs.map((doc) => {
                  const isActive = activeDoc?.id === doc.id;
                  const missingMonth = !doc.bulan || doc.bulan < 1 || doc.bulan > 12;
                  return (
                    <div
                      key={doc.id}
                      className={`inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-lg border text-xs cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-slate-900 text-white border-slate-900'
                          : missingMonth
                          ? 'bg-amber-50 text-amber-900 border-amber-300'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                      onClick={() => setActiveDocId(doc.id)}
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-semibold">
                        {doc.bulan ? MONTH_SHORT[doc.bulan - 1] : 'Bulan?'}
                      </span>
                      <span className={`text-[11px] max-w-[150px] truncate ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                        {doc.fileName}
                      </span>
                      <span
                        className={`px-1 py-px rounded text-[10px] font-mono-num ${
                          isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {doc.rows.length}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeDoc(doc.id);
                        }}
                        title="Hapus file ini dari daftar impor"
                        className={`p-0.5 rounded ${
                          isActive ? 'hover:bg-white/20 text-slate-300' : 'hover:bg-red-50 text-slate-400 hover:text-red-600'
                        }`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Active File Details & Editable Preview Table */}
              {activeDoc && (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500">Bulan:</span>
                        <select
                          value={activeDoc.bulan || ''}
                          onChange={(e) => {
                            const val = Number(e.target.value) || null;
                            updateDoc(activeDoc.id, (d) => ({
                              ...d,
                              bulan: val,
                              bulanLabel: val ? MONTH_NAMES[val - 1] : '',
                            }));
                          }}
                          className={`h-7 px-2 rounded-md border text-xs font-semibold ${
                            !activeDoc.bulan
                              ? 'border-amber-400 bg-amber-50 text-amber-900'
                              : 'border-slate-300 bg-white text-slate-900'
                          }`}
                        >
                          <option value="">-- Pilih Bulan --</option>
                          {MONTH_NAMES.map((m, idx) => (
                            <option key={m} value={idx + 1}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500">Sumber Dana:</span>
                        <input
                          type="text"
                          value={activeDoc.sumberDana}
                          onChange={(e) =>
                            updateDoc(activeDoc.id, (d) => ({ ...d, sumberDana: e.target.value }))
                          }
                          className="h-7 px-2 w-40 rounded-md border border-slate-300 bg-white text-xs text-slate-900"
                        />
                      </div>

                      <span className="text-[11px] text-slate-500">
                        {activeDoc.pageCount} halaman · Total{' '}
                        <strong className="font-mono-num text-slate-900">
                          {formatRupiah(activeDoc.totalBelanja)}
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {activeDoc.rows.some((r) => r.hasCalcMismatch) && (
                        <button
                          type="button"
                          onClick={() => setOnlyMismatch((v) => !v)}
                          className={`h-7 px-2.5 text-[11px] font-medium rounded-md border ${
                            onlyMismatch
                              ? 'bg-amber-600 text-white border-amber-700'
                              : 'bg-amber-50 text-amber-800 border-amber-300'
                          }`}
                        >
                          Cek Selisih Hitung
                        </button>
                      )}
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1.5" />
                        <input
                          type="text"
                          value={rowSearch}
                          onChange={(e) => setRowSearch(e.target.value)}
                          placeholder="Cari baris..."
                          className="h-7 pl-7 pr-2 w-40 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>
                  </div>

                  {activeDoc.warnings.length > 0 && (
                    <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900 space-y-0.5">
                      {activeDoc.warnings.map((w, i) => (
                        <div key={i} className="flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="overflow-x-auto max-h-[340px]">
                    <table className="w-full text-[11px] border-collapse">
                      <thead className="bg-slate-100 text-slate-600 sticky top-0 z-10 border-b border-slate-200">
                        <tr>
                          <th className="px-2 py-2 text-center w-[38px]">No</th>
                          <th className="px-2 py-2 text-left w-[86px]">Program</th>
                          <th className="px-2 py-2 text-left w-[124px]">Kode Rekening</th>
                          <th className="px-2 py-2 text-left min-w-[220px]">Uraian Belanja</th>
                          <th className="px-2 py-2 text-right w-[68px]">Vol</th>
                          <th className="px-2 py-2 text-left w-[90px]">Satuan</th>
                          <th className="px-2 py-2 text-right w-[104px]">Tarif (Rp)</th>
                          <th className="px-2 py-2 text-right w-[106px]">Jumlah (Rp)</th>
                          <th className="px-2 py-2 text-center w-[62px]">Jenis</th>
                          <th className="px-2 py-2 text-center w-[38px]" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRows.map((r, idx) => (
                          <tr
                            key={r.rowKey}
                            className={
                              r.hasCalcMismatch
                                ? 'bg-amber-50/70 hover:bg-amber-50'
                                : 'hover:bg-slate-50/80'
                            }
                          >
                            <td className="px-2 py-1.5 text-center text-slate-500 font-mono-num">
                              {r.noUrut || idx + 1}
                            </td>
                            <td className="px-2 py-1.5 font-mono-num text-slate-700 whitespace-nowrap">
                              <div>{r.kodeKegiatan}</div>
                              {r.uraianKegiatan && (
                                <div
                                  className="text-[9.5px] text-slate-400 truncate max-w-[92px]"
                                  title={r.uraianKegiatan}
                                >
                                  {r.uraianKegiatan}
                                </div>
                              )}
                            </td>
                            <td className="px-2 py-1.5 font-mono-num text-slate-700 whitespace-nowrap">
                              {r.kodeRekening}
                            </td>
                            <td className="px-1.5 py-1">
                              <input
                                type="text"
                                value={r.uraian}
                                onChange={(e) =>
                                  updateRow(activeDoc.id, r.rowKey, { uraian: e.target.value })
                                }
                                className="w-full h-7 px-1.5 bg-transparent hover:bg-white focus:bg-white border border-transparent hover:border-slate-300 focus:border-cyan-600 rounded text-[11px] text-slate-900"
                              />
                            </td>
                            <td className="px-1.5 py-1">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={r.volume}
                                onChange={(e) =>
                                  updateRow(activeDoc.id, r.rowKey, {
                                    volume: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-full h-7 px-1.5 text-right font-mono-num bg-transparent hover:bg-white focus:bg-white border border-transparent hover:border-slate-300 focus:border-cyan-600 rounded"
                              />
                            </td>
                            <td className="px-1.5 py-1">
                              <input
                                type="text"
                                value={r.satuan}
                                onChange={(e) =>
                                  updateRow(activeDoc.id, r.rowKey, { satuan: e.target.value })
                                }
                                className="w-full h-7 px-1.5 bg-transparent hover:bg-white focus:bg-white border border-transparent hover:border-slate-300 focus:border-cyan-600 rounded"
                              />
                            </td>
                            <td className="px-1.5 py-1">
                              <input
                                type="number"
                                min={0}
                                value={r.tarifHarga}
                                onChange={(e) =>
                                  updateRow(activeDoc.id, r.rowKey, {
                                    tarifHarga: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-full h-7 px-1.5 text-right font-mono-num bg-transparent hover:bg-white focus:bg-white border border-transparent hover:border-slate-300 focus:border-cyan-600 rounded"
                              />
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {r.hasCalcMismatch && (
                                  <span
                                    title={`Vol × Tarif = ${formatRupiah(
                                      r.volume * r.tarifHarga
                                    )}, berbeda dengan PDF ${formatRupiah(r.jumlah)}`}
                                  >
                                    <AlertTriangle className="w-3 h-3 text-amber-600" />
                                  </span>
                                )}
                                <span>{formatNumber(r.jumlah)}</span>
                              </div>
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                  r.kategori === 'MODAL'
                                    ? 'bg-purple-50 text-purple-800 border border-purple-200'
                                    : 'bg-blue-50 text-blue-800 border border-blue-200'
                                }`}
                              >
                                {r.kategori}
                              </span>
                            </td>
                            <td className="px-1.5 py-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => deleteRow(activeDoc.id, r.rowKey)}
                                title="Kecualikan baris ini dari impor"
                                className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                        {filteredRows.length === 0 && (
                          <tr>
                            <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                              Tidak ada baris belanja yang cocok dengan filter.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600">
            {docs.length === 0 ? (
              <span>Belum ada file PDF yang dipilih.</span>
            ) : summary.missingMonthDocs.length > 0 ? (
              <span className="text-amber-700 font-medium">
                Pilih bulan pada semua file PDF sebelum menerapkan impor.
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  Siap impor <strong>{summary.totalRows} baris</strong> (
                  <strong>{summary.months.length} bulan</strong>) · Total{' '}
                  <strong className="font-mono-num text-slate-900">
                    {formatRupiah(summary.totalBelanja)}
                  </strong>
                </span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={applying}
              onClick={handleClose}
              className="px-4 h-9 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!canApply}
              onClick={handleApply}
              className={`inline-flex items-center gap-1.5 px-4 h-9 text-xs font-semibold text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                mode === 'replace_all'
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-cyan-700 hover:bg-cyan-800'
              }`}
            >
              {applying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Menerapkan...</span>
                </>
              ) : (
                <>
                  <FileUp className="w-3.5 h-3.5" />
                  <span>
                    {mode === 'replace_all'
                      ? 'Ganti & Impor ke Kertas Kerja'
                      : 'Terapkan ke Kertas Kerja'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
