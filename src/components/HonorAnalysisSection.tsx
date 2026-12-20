import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { HonorEntry, HonorKelompok, SchoolProfile } from '../types/rkas';
import { formatRupiah } from '../utils/rkasMath';

interface HonorTableConfig {
  kelompok: HonorKelompok;
  title: string;
  nameHeader: string;
  hasNuptk: boolean;
  nuptkHeader?: string;
  monthlyHeader: string;
  annualHeader: string;
  headerBgClass: string;
  nuptkBgClass?: string;
  subtotalLabel: string;
  jabatanPlaceholder: string;
  namePlaceholder: string;
}

const HONOR_GROUPS: HonorTableConfig[] = [
  {
    kelompok: 'guru_nuptk',
    title: '1. Guru Aktif di Dapodik dan Ber-NUPTK',
    nameHeader: 'Nama Guru aktif di Dapodik dan ber NUPTK',
    hasNuptk: true,
    nuptkHeader: 'NUPTK (Wajib diisi), jika tidak ber-NUPTK tidak mengisi pada format ini',
    monthlyHeader: 'Honor per Bulan (Rp)',
    annualHeader: 'Honor per Tahun (Rp)',
    headerBgClass: 'bg-[#C6E0B4]',
    nuptkBgClass: 'bg-[#FFC000]',
    subtotalLabel: 'Subtotal Guru Ber-NUPTK',
    jabatanPlaceholder: 'Contoh: Guru Kelas / Guru Mapel',
    namePlaceholder: 'Nama lengkap sesuai Dapodik',
  },
  {
    kelompok: 'tendik',
    title: '2. Tenaga Kependidikan',
    nameHeader: 'Nama Tenaga Kependidikan',
    hasNuptk: false,
    monthlyHeader: 'Honor per Bulan (Rp)',
    annualHeader: 'Honor per Tahun (Rp)',
    headerBgClass: 'bg-[#C6E0B4]',
    subtotalLabel: 'Subtotal Tenaga Kependidikan',
    jabatanPlaceholder: 'Contoh: Operator Sekolah / Tata Usaha / Pustakawan',
    namePlaceholder: 'Nama Tenaga Kependidikan',
  },
  {
    kelompok: 'penunjang',
    title: '3. Tenaga Penunjang / Pelaksana',
    nameHeader: 'Nama Tenaga Penunjang/Pelaksana',
    hasNuptk: false,
    monthlyHeader: 'Honor per Bulan (Rp)',
    annualHeader: 'Honor per Tahun (Rp)',
    headerBgClass: 'bg-[#C6E0B4]',
    subtotalLabel: 'Subtotal Tenaga Penunjang/Pelaksana',
    jabatanPlaceholder: 'Contoh: Penjaga Sekolah / Petugas Kebersihan / Satpam',
    namePlaceholder: 'Nama Tenaga Penunjang/Pelaksana',
  },
  {
    kelompok: 'p3k_pw',
    title: '4. ASN P3K-PW Guru/Tendik (non-serdik)',
    nameHeader: 'Nama ASN P3K-PW Guru/Tendik (non-serdik)',
    hasNuptk: false,
    monthlyHeader: 'Gaji per Bulan (Rp)',
    annualHeader: 'Gaji per Tahun (Rp)',
    headerBgClass: 'bg-[#FFFF00]',
    subtotalLabel: 'Subtotal ASN P3K-PW (non-serdik)',
    jabatanPlaceholder: 'Contoh: Guru Kelas P3K-PW / Tendik P3K-PW',
    namePlaceholder: 'Nama ASN P3K-PW (non-serdik)',
  },
];

interface HonorAnalysisSectionProps {
  school: SchoolProfile;
  honorEntries: HonorEntry[];
  totalPagu: number;
  activeSumberDana: string;
  canEdit: boolean;
  onAddHonorEntry: (kelompok: HonorKelompok) => Promise<void>;
  onUpdateHonorEntry: (
    entryId: string,
    patch: Partial<Pick<HonorEntry, 'kelompok' | 'nama' | 'nuptk' | 'jabatan' | 'honor_per_bulan'>>,
    immediate?: boolean
  ) => void;
  onDeleteHonorEntry: (entryId: string) => Promise<void>;
  onSyncToWorksheet: (options: {
    replaceExistingHonor: boolean;
    sumberDana?: string;
  }) => Promise<{ syncedCount: number; skippedCount: number; totalAnnual: number }>;
  onNavigateToHonorWorksheet: () => void;
}

export const HonorAnalysisSection: React.FC<HonorAnalysisSectionProps> = ({
  school,
  honorEntries,
  totalPagu,
  activeSumberDana,
  canEdit,
  onAddHonorEntry,
  onUpdateHonorEntry,
  onDeleteHonorEntry,
  onSyncToWorksheet,
  onNavigateToHonorWorksheet,
}) => {
  const [addingKelompok, setAddingKelompok] = useState<HonorKelompok | null>(null);
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [selectedSumberDana, setSelectedSumberDana] = useState<string>(
    activeSumberDana !== 'ALL' ? activeSumberDana : school.sumber_dana
  );
  useEffect(() => {
    setSelectedSumberDana(activeSumberDana !== 'ALL' ? activeSumberDana : school.sumber_dana);
  }, [activeSumberDana, school.sumber_dana]);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<{
    syncedCount: number;
    skippedCount: number;
    totalAnnual: number;
  } | null>(null);

  const grouped = useMemo(() => {
    const map: Record<HonorKelompok, HonorEntry[]> = {
      guru_nuptk: [],
      tendik: [],
      penunjang: [],
      p3k_pw: [],
    };
    for (const entry of honorEntries) {
      if (map[entry.kelompok]) {
        map[entry.kelompok].push(entry);
      }
    }
    return map;
  }, [honorEntries]);

  const missingNuptkCount = useMemo(
    () =>
      grouped.guru_nuptk.filter(
        (e) => (e.nama.trim().length > 0 || e.honor_per_bulan > 0) && e.nuptk.trim().length === 0
      ).length,
    [grouped]
  );

  const validEntriesCount = useMemo(
    () =>
      honorEntries.filter((e) => {
        if (!e.nama.trim() || e.honor_per_bulan <= 0) return false;
        if (e.kelompok === 'guru_nuptk' && !e.nuptk.trim()) return false;
        return true;
      }).length,
    [honorEntries]
  );

  const grandTotalMonthly = useMemo(
    () => honorEntries.reduce((acc, e) => acc + (Number(e.honor_per_bulan) || 0), 0),
    [honorEntries]
  );
  const grandTotalAnnual = grandTotalMonthly * 12;
  const maxHonorAllowed = Math.round(totalPagu * 0.2);
  const honorPercentOfPagu = totalPagu > 0 ? (grandTotalAnnual / totalPagu) * 100 : 0;
  const isOverLimit =
    (totalPagu > 0 && honorPercentOfPagu > 20 + 1e-9) || (totalPagu <= 0 && grandTotalAnnual > 0);
  const remainingLimit = maxHonorAllowed - grandTotalAnnual;

  const sumberDanaOptions = useMemo(() => {
    const list = (school.sumber_dana_list || []).map((s) => s.kode);
    if (!list.includes(school.sumber_dana)) {
      list.unshift(school.sumber_dana);
    }
    return list.length > 0 ? list : ['BOSP REGULER'];
  }, [school]);

  const handleAddRow = async (kelompok: HonorKelompok) => {
    setAddingKelompok(kelompok);
    setSyncResult(null);
    await onAddHonorEntry(kelompok);
    setAddingKelompok(null);
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    const res = await onSyncToWorksheet({
      replaceExistingHonor: replaceExisting,
      sumberDana: selectedSumberDana,
    });
    setSyncResult(res);
    setSyncing(false);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Header Section */}
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <h3 className="text-sm font-semibold text-slate-900">
            Format Analisis Honorarium & Gaji P3K-PW (4 Kelompok Standar)
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Isi rincian penerima honor pada keempat tabel sesuai format standar di bawah. Nilai tahunan dihitung otomatis (12 bulan), divalidasi terhadap batas maksimal <span className="font-semibold text-slate-900">20% Pagu</span>, lalu dimasukkan langsung ke <span className="font-semibold text-slate-900">Kertas Kerja RKAS</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="text-right">
            <div className="text-[11px] text-slate-500">Total Format Honor (12 Bln)</div>
            <div
              className={`font-mono-num font-bold text-sm ${
                isOverLimit ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {formatRupiah(grandTotalAnnual)} ({honorPercentOfPagu.toFixed(2)}%)
            </div>
          </div>
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              isOverLimit ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {isOverLimit ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>
              {isOverLimit
                ? `Melebihi 20% (+${formatRupiah(Math.abs(remainingLimit))})`
                : `Sesuai <= 20% (Sisa ${formatRupiah(Math.max(0, remainingLimit))})`}
            </span>
          </div>
        </div>
      </div>

      {/* 4 Tables */}
      <div className="p-5 space-y-6">
        {HONOR_GROUPS.map((group) => {
          const rows = grouped[group.kelompok];
          const groupMonthly = rows.reduce((acc, r) => acc + (Number(r.honor_per_bulan) || 0), 0);
          const groupAnnual = groupMonthly * 12;
          const colSpanTotal = group.hasNuptk ? (canEdit ? 7 : 6) : canEdit ? 6 : 5;

          return (
            <div key={group.kelompok} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-900">
                  {group.title}{' '}
                  <span className="font-normal text-slate-500 font-mono-num">
                    ({rows.length} orang · {formatRupiah(groupAnnual)}/tahun)
                  </span>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    disabled={addingKelompok === group.kelompok}
                    onClick={() => handleAddRow(group.kelompok)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {addingKelompok === group.kelompok ? 'Menambah...' : 'Tambah Baris'}
                    </span>
                  </button>
                )}
              </div>

              <div className="overflow-x-auto border border-slate-300 rounded-lg">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="text-slate-900">
                      <th
                        className={`${group.headerBgClass} border-b border-r border-slate-400 px-3 py-2.5 text-center font-semibold w-12`}
                      >
                        No
                      </th>
                      <th
                        className={`${group.headerBgClass} border-b border-r border-slate-400 px-3 py-2.5 text-center font-semibold min-w-[210px]`}
                      >
                        {group.nameHeader}
                      </th>
                      {group.hasNuptk && (
                        <th
                          className={`${group.nuptkBgClass} border-b border-r border-slate-400 px-3 py-2.5 text-center font-semibold min-w-[220px]`}
                        >
                          {group.nuptkHeader}
                        </th>
                      )}
                      <th
                        className={`${group.headerBgClass} border-b border-r border-slate-400 px-3 py-2.5 text-center font-semibold min-w-[180px]`}
                      >
                        Jabatan
                      </th>
                      <th
                        className={`${group.headerBgClass} border-b border-r border-slate-400 px-3 py-2.5 text-center font-semibold w-44`}
                      >
                        {group.monthlyHeader}
                      </th>
                      <th
                        className={`${group.headerBgClass} border-b ${
                          canEdit ? 'border-r' : ''
                        } border-slate-400 px-3 py-2.5 text-center font-semibold w-44`}
                      >
                        {group.annualHeader}
                      </th>
                      {canEdit && (
                        <th
                          className={`${group.headerBgClass} border-b border-slate-400 px-2 py-2.5 text-center font-semibold w-14`}
                        >
                          Hapus
                        </th>
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200 bg-white">
                    {rows.map((entry, idx) => {
                      const missingNuptk =
                        group.hasNuptk &&
                        (entry.nama.trim().length > 0 || entry.honor_per_bulan > 0) &&
                        entry.nuptk.trim().length === 0;

                      return (
                        <tr key={entry.id} className="hover:bg-slate-50/70">
                          <td className="border-r border-slate-200 px-2 py-1.5 text-center font-mono-num text-slate-600">
                            {idx + 1}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-1.5">
                            {canEdit ? (
                              <input
                                type="text"
                                value={entry.nama}
                                placeholder={group.namePlaceholder}
                                onChange={(e) => {
                                  setSyncResult(null);
                                  onUpdateHonorEntry(entry.id, { nama: e.target.value });
                                }}
                                onBlur={(e) =>
                                  onUpdateHonorEntry(entry.id, { nama: e.target.value }, true)
                                }
                                className="w-full px-2 py-1 text-xs text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded outline-none"
                              />
                            ) : (
                              <span className="px-1 text-slate-900">{entry.nama || '-'}</span>
                            )}
                          </td>

                          {group.hasNuptk && (
                            <td
                              className={`border-r border-slate-200 px-2 py-1.5 ${
                                missingNuptk ? 'bg-amber-50' : ''
                              }`}
                            >
                              {canEdit ? (
                                <input
                                  type="text"
                                  value={entry.nuptk}
                                  placeholder="16 digit NUPTK (Wajib)"
                                  onChange={(e) => {
                                    setSyncResult(null);
                                    onUpdateHonorEntry(entry.id, { nuptk: e.target.value });
                                  }}
                                  onBlur={(e) =>
                                    onUpdateHonorEntry(entry.id, { nuptk: e.target.value }, true)
                                  }
                                  className={`w-full px-2 py-1 text-xs font-mono-num bg-transparent border rounded outline-none ${
                                    missingNuptk
                                      ? 'border-amber-500 text-amber-900 placeholder:text-amber-600 bg-white'
                                      : 'border-transparent text-slate-900 hover:border-slate-300 focus:border-blue-600 focus:bg-white'
                                  }`}
                                />
                              ) : (
                                <span className="px-1 font-mono-num text-slate-800">
                                  {entry.nuptk || '-'}
                                </span>
                              )}
                            </td>
                          )}

                          <td className="border-r border-slate-200 px-2 py-1.5">
                            {canEdit ? (
                              <input
                                type="text"
                                value={entry.jabatan}
                                placeholder={group.jabatanPlaceholder}
                                onChange={(e) => {
                                  setSyncResult(null);
                                  onUpdateHonorEntry(entry.id, { jabatan: e.target.value });
                                }}
                                onBlur={(e) =>
                                  onUpdateHonorEntry(entry.id, { jabatan: e.target.value }, true)
                                }
                                className="w-full px-2 py-1 text-xs text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded outline-none"
                              />
                            ) : (
                              <span className="px-1 text-slate-700">{entry.jabatan || '-'}</span>
                            )}
                          </td>

                          <td className="border-r border-slate-200 px-2 py-1.5">
                            {canEdit ? (
                              <input
                                type="number"
                                min={0}
                                step={50000}
                                value={entry.honor_per_bulan === 0 ? '' : entry.honor_per_bulan}
                                placeholder="0"
                                onChange={(e) => {
                                  setSyncResult(null);
                                  const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                                  onUpdateHonorEntry(entry.id, { honor_per_bulan: val });
                                }}
                                onBlur={(e) => {
                                  const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                                  onUpdateHonorEntry(entry.id, { honor_per_bulan: val }, true);
                                }}
                                className="w-full px-2 py-1 text-xs text-right font-mono-num text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded outline-none"
                              />
                            ) : (
                              <div className="px-1 text-right font-mono-num text-slate-900">
                                {formatRupiah(entry.honor_per_bulan)}
                              </div>
                            )}
                          </td>

                          <td
                            className={`${
                              canEdit ? 'border-r border-slate-200' : ''
                            } px-3 py-1.5 text-right font-mono-num font-semibold text-slate-900 bg-slate-50/50`}
                          >
                            {formatRupiah(entry.honor_per_bulan * 12)}
                          </td>

                          {canEdit && (
                            <td className="px-2 py-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setSyncResult(null);
                                  onDeleteHonorEntry(entry.id);
                                }}
                                title="Hapus baris"
                                className="p-1 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}

                    {rows.length === 0 && (
                      <tr>
                        <td
                          colSpan={colSpanTotal}
                          className="px-4 py-4 text-center text-slate-500 text-xs"
                        >
                          Belum ada data pada kelompok ini.{' '}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleAddRow(group.kelompok)}
                              className="text-blue-800 font-medium hover:underline ml-1"
                            >
                              + Tambah Baris Pertama
                            </button>
                          )}
                        </td>
                      </tr>
                    )}

                    {/* Subtotal per Table */}
                    <tr className="bg-slate-50 border-t border-slate-300 font-semibold text-slate-900">
                      <td
                        colSpan={group.hasNuptk ? 4 : 3}
                        className="border-r border-slate-200 px-3 py-2 text-right text-xs"
                      >
                        {group.subtotalLabel}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2 text-right font-mono-num">
                        {formatRupiah(groupMonthly)}
                      </td>
                      <td
                        className={`${
                          canEdit ? 'border-r border-slate-200' : ''
                        } px-3 py-2 text-right font-mono-num`}
                      >
                        {formatRupiah(groupAnnual)}
                      </td>
                      {canEdit && <td />}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Sync & Compliance Summary */}
      <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 space-y-3">
        {missingNuptkCount > 0 && (
          <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              Terdapat <strong>{missingNuptkCount}</strong> baris pada tabel <em>Guru aktif di Dapodik dan ber NUPTK</em> yang belum diisi NUPTK-nya. Sesuai aturan format, kolom NUPTK wajib diisi; baris tanpa NUPTK akan dilewati saat masuk ke Kertas Kerja.
            </span>
          </div>
        )}

        {syncResult && (
          <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
              <span>
                <strong>{syncResult.syncedCount}</strong> rincian honor sebesar{' '}
                <strong className="font-mono-num">{formatRupiah(syncResult.totalAnnual)}</strong>/tahun
                telah masuk ke Kertas Kerja RKAS (terdistribusi Jan–Des).
                {syncResult.skippedCount > 0 &&
                  ` (${syncResult.skippedCount} baris belum lengkap/tanpa NUPTK dilewati.)`}
              </span>
            </div>
            <button
              type="button"
              onClick={onNavigateToHonorWorksheet}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-md hover:bg-emerald-100 transition-colors whitespace-nowrap"
            >
              <span>Lihat di Kertas Kerja RKAS</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
              <span>
                Total 4 Kelompok:{' '}
                <strong className="font-mono-num text-slate-900">
                  {formatRupiah(grandTotalMonthly)}/bln
                </strong>{' '}
                ·{' '}
                <strong className="font-mono-num text-slate-900">
                  {formatRupiah(grandTotalAnnual)}/thn
                </strong>
              </span>
              <span>
                Batas Maks. 20% Pagu:{' '}
                <strong className="font-mono-num text-slate-900">
                  {formatRupiah(maxHonorAllowed)}
                </strong>
              </span>
            </div>

            {canEdit && (
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                    className="rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                  />
                  <span>
                    Gantikan rincian honor lama di Kertas Kerja agar tidak terhitung ganda
                  </span>
                </label>

                {sumberDanaOptions.length > 1 && (
                  <div className="inline-flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500">Sumber Dana:</span>
                    <select
                      value={selectedSumberDana}
                      onChange={(e) => setSelectedSumberDana(e.target.value)}
                      className="h-7 px-2 text-xs bg-white border border-slate-300 rounded text-slate-800"
                    >
                      {sumberDanaOptions.map((sd) => (
                        <option key={sd} value={sd}>
                          {sd}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {canEdit && (
            <button
              type="button"
              disabled={syncing || validEntriesCount === 0}
              onClick={handleSync}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {syncing
                  ? 'Memasukkan ke Kertas Kerja...'
                  : `Simpan & Masukkan ke Kertas Kerja (${validEntriesCount} Baris)`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
