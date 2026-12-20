import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Layers,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { SchoolProfile, UlanganEntry } from '../types/rkas';
import { formatNumber, formatRupiah, MONTH_NAMES } from '../utils/rkasMath';

const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'] as const;

interface UlanganHarianSectionProps {
  school: SchoolProfile;
  ulanganEntries: UlanganEntry[];
  totalPagu: number;
  activeSumberDana: string;
  canEdit: boolean;
  onAddUlanganEntry: () => Promise<void>;
  onAddTemplateKelas1To6: () => Promise<void>;
  onUpdateUlanganEntry: (
    entryId: string,
    patch: Partial<
      Pick<
        UlanganEntry,
        'kelas' | 'jumlah_siswa' | 'lembar' | 'jumlah_pelajaran' | 'harga' | 'bulan_aktif'
      >
    >,
    immediate?: boolean
  ) => void;
  onDeleteUlanganEntry: (entryId: string) => Promise<void>;
  onSyncToWorksheet: (options: {
    replaceExistingUlangan: boolean;
    sumberDana?: string;
  }) => Promise<{ syncedCount: number; skippedCount: number; totalAnnual: number }>;
  onNavigateToUlanganWorksheet: () => void;
}

export const UlanganHarianSection: React.FC<UlanganHarianSectionProps> = ({
  school,
  ulanganEntries,
  totalPagu,
  activeSumberDana,
  canEdit,
  onAddUlanganEntry,
  onAddTemplateKelas1To6,
  onUpdateUlanganEntry,
  onDeleteUlanganEntry,
  onSyncToWorksheet,
  onNavigateToUlanganWorksheet,
}) => {
  const [addingRow, setAddingRow] = useState(false);
  const [addingTemplate, setAddingTemplate] = useState(false);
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

  const sumberDanaOptions = useMemo(() => {
    const list = (school.sumber_dana_list || []).map((s) => s.kode);
    if (!list.includes(school.sumber_dana)) {
      list.unshift(school.sumber_dana);
    }
    return list.length > 0 ? list : ['BOSP REGULER'];
  }, [school]);

  const totals = useMemo(() => {
    let siswa = 0;
    let lembarPerKegiatan = 0;
    let lembarTahunan = 0;
    let biayaPerKegiatan = 0;
    let biayaTahunan = 0;
    let validCount = 0;
    let incompleteCount = 0;

    for (const e of ulanganEntries) {
      const lembarKeg = e.jumlah_siswa * e.lembar * e.jumlah_pelajaran;
      const biayaKeg = lembarKeg * e.harga;
      const bulanCount = e.bulan_aktif.length;
      const biayaThn = biayaKeg * bulanCount;

      siswa += e.jumlah_siswa;
      lembarPerKegiatan += lembarKeg;
      lembarTahunan += lembarKeg * bulanCount;
      biayaPerKegiatan += biayaKeg;
      biayaTahunan += biayaThn;

      const hasAnyInput = e.kelas.trim().length > 0 || e.jumlah_siswa > 0;
      const isComplete =
        e.kelas.trim().length > 0 &&
        e.jumlah_siswa > 0 &&
        e.lembar > 0 &&
        e.jumlah_pelajaran > 0 &&
        e.harga > 0 &&
        bulanCount > 0;

      if (isComplete) {
        validCount += 1;
      } else if (hasAnyInput) {
        incompleteCount += 1;
      }
    }

    return {
      siswa,
      lembarPerKegiatan,
      lembarTahunan,
      biayaPerKegiatan,
      biayaTahunan,
      validCount,
      incompleteCount,
    };
  }, [ulanganEntries]);

  const percentOfPagu = totalPagu > 0 ? (totals.biayaTahunan / totalPagu) * 100 : 0;

  const handleAddRow = async () => {
    setAddingRow(true);
    setSyncResult(null);
    await onAddUlanganEntry();
    setAddingRow(false);
  };

  const handleAddTemplate = async () => {
    setAddingTemplate(true);
    setSyncResult(null);
    await onAddTemplateKelas1To6();
    setAddingTemplate(false);
  };

  const handleToggleMonth = (entry: UlanganEntry, month: number) => {
    if (!canEdit) return;
    setSyncResult(null);
    const exists = entry.bulan_aktif.includes(month);
    const nextMonths = exists
      ? entry.bulan_aktif.filter((m) => m !== month)
      : [...entry.bulan_aktif, month].sort((a, b) => a - b);
    onUpdateUlanganEntry(entry.id, { bulan_aktif: nextMonths }, true);
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    const res = await onSyncToWorksheet({
      replaceExistingUlangan: replaceExisting,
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
            Analisis Kegiatan Ulangan Harian (Rumus: Jumlah Siswa × Lembar × Jumlah Pelajaran × Harga)
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Isi jumlah siswa per kelas, jumlah lembar per soal, jumlah mata pelajaran, harga fotokopi/cetak per lembar, serta ceklis bulan pelaksanaan (Jan–Des). Hasil perhitungan otomatis masuk ke <span className="font-semibold text-slate-900">Kertas Kerja RKAS</span> (Kode Kegiatan 08.04.08 · Rekening 5.1.02.01.01.0026).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="text-right">
            <div className="text-[11px] text-slate-500">Total Lembar / Tahun</div>
            <div className="font-mono-num font-semibold text-slate-800">
              {formatNumber(totals.lembarTahunan)} lbr
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-500">Total Biaya Tahunan</div>
            <div className="font-mono-num font-bold text-sm text-blue-900">
              {formatRupiah(totals.biayaTahunan)} ({percentOfPagu.toFixed(2)}%)
            </div>
          </div>
        </div>
      </div>

      {/* Action Strip & Formula Table */}
      <div className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            <span className="font-semibold text-slate-900">Rincian Per Kelas / Kelompok</span>{' '}
            <span className="font-mono-num text-slate-500">
              ({ulanganEntries.length} baris · {formatNumber(totals.siswa)} siswa)
            </span>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={addingTemplate}
                onClick={handleAddTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5 text-blue-900" />
                <span>
                  {addingTemplate ? 'Menambahkan...' : '+ Template Kelas I–VI'}
                </span>
              </button>
              <button
                type="button"
                disabled={addingRow}
                onClick={handleAddRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{addingRow ? 'Menambah...' : 'Tambah Baris'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto border border-slate-300 rounded-lg">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border-b border-r border-slate-300 px-2.5 py-2.5 text-center font-semibold w-10">
                  No
                </th>
                <th className="border-b border-r border-slate-300 px-3 py-2.5 text-left font-semibold min-w-[140px]">
                  Kelas / Keterangan
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2.5 text-center font-semibold w-24">
                  Jml Siswa
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2.5 text-center font-semibold w-20">
                  Lembar
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2.5 text-center font-semibold w-24">
                  Jml Pelajaran
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2.5 text-right font-semibold w-28">
                  Total Lembar
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2.5 text-right font-semibold w-28">
                  Harga (Rp)
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2.5 text-right font-semibold w-32 bg-blue-50/70">
                  Total / Kegiatan
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2.5 text-center font-semibold min-w-[235px]">
                  Bulan Aktif (Jan–Des)
                </th>
                <th
                  className={`border-b ${
                    canEdit ? 'border-r' : ''
                  } border-slate-300 px-3 py-2.5 text-right font-semibold w-36 bg-emerald-50/70`}
                >
                  Total Tahunan (Rp)
                </th>
                {canEdit && (
                  <th className="border-b border-slate-300 px-2 py-2.5 text-center font-semibold w-12">
                    Hapus
                  </th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200 bg-white">
              {ulanganEntries.map((entry, idx) => {
                const totalLembar = entry.jumlah_siswa * entry.lembar * entry.jumlah_pelajaran;
                const totalPerKegiatan = totalLembar * entry.harga;
                const activeMonthsCount = entry.bulan_aktif.length;
                const totalTahunan = totalPerKegiatan * activeMonthsCount;
                const needsMonths = totalPerKegiatan > 0 && activeMonthsCount === 0;

                return (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="border-r border-slate-200 px-2 py-1.5 text-center font-mono-num text-slate-600">
                      {idx + 1}
                    </td>

                    <td className="border-r border-slate-200 px-2 py-1.5">
                      {canEdit ? (
                        <input
                          type="text"
                          value={entry.kelas}
                          placeholder="Contoh: Kelas I"
                          onChange={(e) => {
                            setSyncResult(null);
                            onUpdateUlanganEntry(entry.id, { kelas: e.target.value });
                          }}
                          onBlur={(e) =>
                            onUpdateUlanganEntry(entry.id, { kelas: e.target.value }, true)
                          }
                          className="w-full px-2 py-1 text-xs font-medium text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded outline-none"
                        />
                      ) : (
                        <span className="px-1 font-medium text-slate-900">
                          {entry.kelas || '-'}
                        </span>
                      )}
                    </td>

                    <td className="border-r border-slate-200 px-2 py-1.5">
                      {canEdit ? (
                        <input
                          type="number"
                          min={0}
                          value={entry.jumlah_siswa === 0 ? '' : entry.jumlah_siswa}
                          placeholder="0"
                          onChange={(e) => {
                            setSyncResult(null);
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            onUpdateUlanganEntry(entry.id, { jumlah_siswa: val });
                          }}
                          onBlur={(e) => {
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            onUpdateUlanganEntry(entry.id, { jumlah_siswa: val }, true);
                          }}
                          className="w-full px-2 py-1 text-xs text-right font-mono-num text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded outline-none"
                        />
                      ) : (
                        <div className="px-1 text-right font-mono-num text-slate-900">
                          {formatNumber(entry.jumlah_siswa)}
                        </div>
                      )}
                    </td>

                    <td className="border-r border-slate-200 px-2 py-1.5">
                      {canEdit ? (
                        <input
                          type="number"
                          min={0}
                          value={entry.lembar === 0 ? '' : entry.lembar}
                          placeholder="0"
                          onChange={(e) => {
                            setSyncResult(null);
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            onUpdateUlanganEntry(entry.id, { lembar: val });
                          }}
                          onBlur={(e) => {
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            onUpdateUlanganEntry(entry.id, { lembar: val }, true);
                          }}
                          className="w-full px-2 py-1 text-xs text-right font-mono-num text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded outline-none"
                        />
                      ) : (
                        <div className="px-1 text-right font-mono-num text-slate-900">
                          {formatNumber(entry.lembar)}
                        </div>
                      )}
                    </td>

                    <td className="border-r border-slate-200 px-2 py-1.5">
                      {canEdit ? (
                        <input
                          type="number"
                          min={0}
                          value={entry.jumlah_pelajaran === 0 ? '' : entry.jumlah_pelajaran}
                          placeholder="0"
                          onChange={(e) => {
                            setSyncResult(null);
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            onUpdateUlanganEntry(entry.id, { jumlah_pelajaran: val });
                          }}
                          onBlur={(e) => {
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            onUpdateUlanganEntry(entry.id, { jumlah_pelajaran: val }, true);
                          }}
                          className="w-full px-2 py-1 text-xs text-right font-mono-num text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded outline-none"
                        />
                      ) : (
                        <div className="px-1 text-right font-mono-num text-slate-900">
                          {formatNumber(entry.jumlah_pelajaran)}
                        </div>
                      )}
                    </td>

                    <td className="border-r border-slate-200 px-3 py-1.5 text-right font-mono-num text-slate-700 bg-slate-50/40 whitespace-nowrap">
                      {formatNumber(totalLembar)} lbr
                    </td>

                    <td className="border-r border-slate-200 px-2 py-1.5">
                      {canEdit ? (
                        <input
                          type="number"
                          min={0}
                          step={50}
                          value={entry.harga === 0 ? '' : entry.harga}
                          placeholder="0"
                          onChange={(e) => {
                            setSyncResult(null);
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            onUpdateUlanganEntry(entry.id, { harga: val });
                          }}
                          onBlur={(e) => {
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            onUpdateUlanganEntry(entry.id, { harga: val }, true);
                          }}
                          className="w-full px-2 py-1 text-xs text-right font-mono-num text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-600 focus:bg-white rounded outline-none"
                        />
                      ) : (
                        <div className="px-1 text-right font-mono-num text-slate-900">
                          {formatRupiah(entry.harga)}
                        </div>
                      )}
                    </td>

                    <td className="border-r border-slate-200 px-3 py-1.5 text-right font-mono-num font-semibold text-blue-900 bg-blue-50/30 whitespace-nowrap">
                      {formatRupiah(totalPerKegiatan)}
                    </td>

                    <td
                      className={`border-r border-slate-200 px-2 py-1.5 ${
                        needsMonths ? 'bg-amber-50' : ''
                      }`}
                    >
                      <div className="flex items-center justify-center gap-0.5">
                        {MONTH_LETTERS.map((letter, mIdx) => {
                          const monthNum = mIdx + 1;
                          const active = entry.bulan_aktif.includes(monthNum);
                          return (
                            <button
                              key={monthNum}
                              type="button"
                              disabled={!canEdit}
                              onClick={() => handleToggleMonth(entry, monthNum)}
                              title={`${MONTH_NAMES[mIdx]} (${active ? 'Aktif' : 'Tidak aktif'})`}
                              className={`w-[18px] h-5 text-[10px] font-semibold rounded transition-colors ${
                                active
                                  ? 'bg-blue-900 text-white'
                                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                              } disabled:cursor-default`}
                            >
                              {letter}
                            </button>
                          );
                        })}
                        <span className="ml-1 text-[10px] font-mono-num text-slate-500 whitespace-nowrap">
                          {activeMonthsCount}×
                        </span>
                      </div>
                    </td>

                    <td
                      className={`${
                        canEdit ? 'border-r border-slate-200' : ''
                      } px-3 py-1.5 text-right font-mono-num font-semibold text-slate-900 bg-emerald-50/30 whitespace-nowrap`}
                    >
                      {formatRupiah(totalTahunan)}
                    </td>

                    {canEdit && (
                      <td className="px-2 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setSyncResult(null);
                            onDeleteUlanganEntry(entry.id);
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

              {ulanganEntries.length === 0 && (
                <tr>
                  <td
                    colSpan={canEdit ? 11 : 10}
                    className="px-4 py-8 text-center text-slate-500 text-xs"
                  >
                    <div>Belum ada rincian perhitungan Ulangan Harian.</div>
                    {canEdit && (
                      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          disabled={addingTemplate}
                          onClick={handleAddTemplate}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                        >
                          <Layers className="w-3.5 h-3.5 text-blue-900" />
                          <span>Buat Template Kelas I–VI</span>
                        </button>
                        <button
                          type="button"
                          disabled={addingRow}
                          onClick={handleAddRow}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-900 rounded-md hover:bg-blue-800"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Baris Pertama</span>
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              )}

              {/* Grand Subtotal */}
              {ulanganEntries.length > 0 && (
                <tr className="bg-slate-50 border-t border-slate-300 font-semibold text-slate-900">
                  <td
                    colSpan={2}
                    className="border-r border-slate-200 px-3 py-2 text-right text-xs"
                  >
                    Total Keseluruhan
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2 text-right font-mono-num">
                    {formatNumber(totals.siswa)}
                  </td>
                  <td colSpan={2} className="border-r border-slate-200 px-3 py-2 text-center text-[11px] font-normal text-slate-500">
                    Siswa × Lbr × Mapel
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2 text-right font-mono-num whitespace-nowrap">
                    {formatNumber(totals.lembarPerKegiatan)} lbr
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2 text-right text-[11px] font-normal text-slate-500">
                    × Harga
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2 text-right font-mono-num text-blue-900 whitespace-nowrap">
                    {formatRupiah(totals.biayaPerKegiatan)}
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2 text-center text-[11px] font-normal text-slate-500">
                    {formatNumber(totals.lembarTahunan)} lbr/thn
                  </td>
                  <td
                    className={`${
                      canEdit ? 'border-r border-slate-200' : ''
                    } px-3 py-2 text-right font-mono-num text-emerald-800 whitespace-nowrap`}
                  >
                    {formatRupiah(totals.biayaTahunan)}
                  </td>
                  {canEdit && <td />}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer Sync Summary */}
      <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 space-y-3">
        {totals.incompleteCount > 0 && (
          <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              Terdapat <strong>{totals.incompleteCount}</strong> baris yang belum lengkap (nama kelas, jumlah siswa/lembar/pelajaran, harga, atau minimal 1 bulan aktif harus terisi). Baris yang belum lengkap akan dilewati saat masuk ke Kertas Kerja.
            </span>
          </div>
        )}

        {syncResult && (
          <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
              <span>
                <strong>{syncResult.syncedCount}</strong> rincian Ulangan Harian sebesar{' '}
                <strong className="font-mono-num">{formatRupiah(syncResult.totalAnnual)}</strong>/tahun
                telah masuk ke Kertas Kerja RKAS.
                {syncResult.skippedCount > 0 &&
                  ` (${syncResult.skippedCount} baris belum lengkap dilewati.)`}
              </span>
            </div>
            <button
              type="button"
              onClick={onNavigateToUlanganWorksheet}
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
                Biaya Per Kegiatan:{' '}
                <strong className="font-mono-num text-slate-900">
                  {formatRupiah(totals.biayaPerKegiatan)}
                </strong>
              </span>
              <span>
                Total Tahunan:{' '}
                <strong className="font-mono-num text-slate-900">
                  {formatRupiah(totals.biayaTahunan)}/thn
                </strong>
              </span>
              <span>
                Porsi Pagu:{' '}
                <strong className="font-mono-num text-slate-900">
                  {percentOfPagu.toFixed(2)}%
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
                    Gantikan rincian ulangan harian lama di Kertas Kerja agar tidak terhitung ganda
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
              disabled={syncing || totals.validCount === 0}
              onClick={handleSync}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {syncing
                  ? 'Memasukkan ke Kertas Kerja...'
                  : `Simpan & Masukkan ke Kertas Kerja (${totals.validCount} Baris)`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
