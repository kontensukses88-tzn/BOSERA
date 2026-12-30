import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  Info,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  BudgetItem,
  HonorEntry,
  HonorKelompok,
  SchoolProfile,
  UlanganEntry,
  UserRole,
} from '../types/rkas';
import {
  AnalysisCategoryId,
  AnalysisCategoryResult,
  computeBudgetAnalysis,
} from '../utils/rkasAnalysis';
import { formatRupiah } from '../utils/rkasMath';
import { HonorAnalysisSection } from './HonorAnalysisSection';
import { UlanganHarianSection } from './UlanganHarianSection';

export interface AddItemPreset {
  itemQuery: string;
  katFilter: 'ALL' | 'BARJAS' | 'MODAL';
  kegQuery: string;
}

interface AnalisisBelanjaViewProps {
  school: SchoolProfile;
  items: BudgetItem[];
  honorEntries: HonorEntry[];
  ulanganEntries: UlanganEntry[];
  role: UserRole;
  isLocked: boolean;
  activeSumberDana: string;
  onNavigateToWorksheet: (options: { searchQuery?: string; categoryId?: AnalysisCategoryId }) => void;
  onOpenAddWithPreset: (preset: AddItemPreset) => void;
  onOpenQuickDistribute: (item: BudgetItem) => void;
  onDeleteItem: (itemId: string) => Promise<void>;
  onAddHonorEntry: (kelompok: HonorKelompok) => Promise<void>;
  onUpdateHonorEntry: (
    entryId: string,
    patch: Partial<Pick<HonorEntry, 'kelompok' | 'nama' | 'nuptk' | 'jabatan' | 'honor_per_bulan'>>,
    immediate?: boolean
  ) => void;
  onDeleteHonorEntry: (entryId: string) => Promise<void>;
  onSyncHonorToWorksheet: (options: {
    replaceExistingHonor: boolean;
    sumberDana?: string;
  }) => Promise<{ syncedCount: number; skippedCount: number; totalAnnual: number }>;
  onAddUlanganEntry: () => Promise<void>;
  onAddUlanganTemplateKelas1To6: () => Promise<void>;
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
  onSyncUlanganToWorksheet: (options: {
    replaceExistingUlangan: boolean;
    sumberDana?: string;
  }) => Promise<{ syncedCount: number; skippedCount: number; totalAnnual: number }>;
}

export const AnalisisBelanjaView: React.FC<AnalisisBelanjaViewProps> = ({
  school,
  items,
  honorEntries,
  ulanganEntries,
  role,
  isLocked,
  activeSumberDana,
  onNavigateToWorksheet,
  onOpenAddWithPreset,
  onOpenQuickDistribute,
  onDeleteItem,
  onAddHonorEntry,
  onUpdateHonorEntry,
  onDeleteHonorEntry,
  onSyncHonorToWorksheet,
  onAddUlanganEntry,
  onAddUlanganTemplateKelas1To6,
  onUpdateUlanganEntry,
  onDeleteUlanganEntry,
  onSyncUlanganToWorksheet,
}) => {
  const [selectedCategoryId, setSelectedCategoryId] = useState<AnalysisCategoryId>('honor');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const canEdit = role === 'bendahara' && !isLocked;

  const scopedItems = useMemo(
    () =>
      activeSumberDana === 'ALL'
        ? items
        : items.filter((i) => i.sumber_dana === activeSumberDana),
    [items, activeSumberDana]
  );

  const totalPagu = useMemo(() => {
    const sources = school.sumber_dana_list || [];
    if (activeSumberDana === 'ALL') {
      if (sources.length > 0) {
        return sources.reduce(
          (acc, s) => acc + (Number(s.pagu_tahap_1) || 0) + (Number(s.pagu_tahap_2) || 0),
          0
        );
      }
      return school.pagu_tahap_1 + school.pagu_tahap_2;
    }
    const found = sources.find((s) => s.kode === activeSumberDana);
    return found
      ? (Number(found.pagu_tahap_1) || 0) + (Number(found.pagu_tahap_2) || 0)
      : school.pagu_tahap_1 + school.pagu_tahap_2;
  }, [school, activeSumberDana]);

  const results = useMemo(
    () => computeBudgetAnalysis(scopedItems, totalPagu),
    [scopedItems, totalPagu]
  );

  const mandatoryCards = useMemo(
    () =>
      results.filter((r) =>
        ['honor', 'buku', 'pemeliharaan_gedung'].includes(r.config.id)
      ),
    [results]
  );

  const selectedResult: AnalysisCategoryResult = useMemo(
    () => results.find((r) => r.config.id === selectedCategoryId) || results[0],
    [results, selectedCategoryId]
  );

  const violationCount = mandatoryCards.filter((c) => c.status === 'violation').length;

  return (
    <div className="p-3.5 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Analisis Belanja & Kepatuhan Batasan Pagu BOSP
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pemantauan waktu-nyata untuk Buku (Min. 10%), Honor (Maks. 20%), Pemeliharaan Gedung (Maks. 20%), Kegiatan Kecamatan, Ulangan Harian, ATK, Modal, dan Barang Habis Pakai terhadap Pagu {formatRupiah(totalPagu)}.
          </p>
        </div>

        <div className="text-xs font-medium flex items-center gap-1.5">
          {violationCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-red-700">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{violationCount} aturan pagu memerlukan penyesuaian di Kertas Kerja</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Seluruh aturan batas pagu terpenuhi</span>
            </span>
          )}
        </div>
      </div>

      {/* 3 Mandatory Rule Cards: Honor Max 20%, Buku Min 10%, Pemeliharaan Gedung Max 20% */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {mandatoryCards.map((card) => {
          const isSelected = selectedCategoryId === card.config.id;
          const isViolation = card.status === 'violation';
          const thresholdPct = card.config.thresholdPercent || 0;
          // Scale bar nicely up to max(30%, threshold*1.5, actual) so 10% and 20% markers sit comfortably inside
          const barScaleMax = Math.max(30, thresholdPct * 1.5, card.percentOfPagu);
          const fillWidth = Math.min(100, (card.percentOfPagu / barScaleMax) * 100);
          const markerPos = Math.min(100, (thresholdPct / barScaleMax) * 100);

          return (
            <button
              type="button"
              key={card.config.id}
              onClick={() => setSelectedCategoryId(card.config.id)}
              className={`text-left bg-white rounded-xl p-5 border transition-colors ${
                isSelected
                  ? 'border-blue-900 ring-1 ring-blue-900/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    {card.config.shortLabel}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {card.config.ruleType === 'MAX'
                      ? `Batas Maksimal ${thresholdPct}% Pagu`
                      : `Target Minimal ${thresholdPct}% Pagu`}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                    isViolation ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {isViolation ? (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{card.statusLabel}</span>
                </span>
              </div>

              <div className="mt-4 flex items-baseline justify-between gap-2">
                <span
                  className={`text-2xl font-bold font-mono-num ${
                    isViolation ? 'text-red-700' : 'text-slate-900'
                  }`}
                >
                  {card.percentOfPagu.toFixed(2)}%
                </span>
                <span className="text-xs font-mono-num text-slate-600">
                  {formatRupiah(card.total)}
                </span>
              </div>

              {/* Progress bar with rule threshold tick */}
              <div className="mt-3 relative h-2.5 bg-slate-100 rounded-full overflow-visible">
                <div
                  className={`h-full rounded-full transition-all ${
                    isViolation ? 'bg-red-600' : 'bg-emerald-600'
                  }`}
                  style={{ width: `${fillWidth}%` }}
                />
                <div
                  className="absolute -top-1 -bottom-1 w-0.5 bg-slate-900"
                  style={{ left: `${markerPos}%` }}
                  title={`Batas aturan ${thresholdPct}% (${formatRupiah(card.thresholdAmount)})`}
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {card.config.ruleType === 'MAX' ? 'Batas:' : 'Target:'}{' '}
                  <span className="font-mono-num font-medium text-slate-700">
                    {formatRupiah(card.thresholdAmount)}
                  </span>
                </span>
                <span
                  className={`font-mono-num font-medium ${
                    isViolation ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {card.config.ruleType === 'MAX'
                    ? card.gapAmount >= 0
                      ? `Sisa ${formatRupiah(card.gapAmount)}`
                      : `Lebih ${formatRupiah(Math.abs(card.gapAmount))}`
                    : card.gapAmount >= 0
                    ? `Lebih +${formatRupiah(card.gapAmount)}`
                    : `Kurang ${formatRupiah(Math.abs(card.gapAmount))}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Horizontal Tab Bar: 8 Pos Analisis Belanja */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div
          role="tablist"
          aria-label="Pos Analisis Belanja RKAS"
          className="flex items-stretch overflow-x-auto border-b border-slate-200 bg-slate-50"
        >
          {results.map((row) => {
            const isSelected = selectedCategoryId === row.config.id;
            return (
              <button
                type="button"
                role="tab"
                aria-selected={isSelected}
                key={row.config.id}
                onClick={() => setSelectedCategoryId(row.config.id)}
                className={`relative flex items-center gap-2 px-4 py-3 text-xs border-r border-slate-200 last:border-r-0 transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-white text-blue-900 font-semibold shadow-[inset_0_-2px_0_0_#1e3a8a]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
              >
                {row.status === 'violation' && (
                  <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                )}
                {row.status === 'compliant' && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                )}
                <span>{row.config.shortLabel}</span>
                <span
                  className={`font-mono-num text-[11px] ${
                    row.status === 'violation'
                      ? 'text-red-700 font-semibold'
                      : isSelected
                      ? 'text-blue-900'
                      : 'text-slate-500'
                  }`}
                >
                  {row.percentOfPagu.toFixed(1)}%
                </span>
              </button>
            );
          })}
        </div>

        {/* Compact Active Tab Summary Strip */}
        <div className="px-5 py-3 bg-white flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-600">
            <span className="font-semibold text-slate-900">
              {selectedResult.config.label}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[11px] text-slate-500">
              {selectedResult.config.criteriaSummary}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                selectedResult.status === 'violation'
                  ? 'text-red-700'
                  : selectedResult.status === 'compliant'
                  ? 'text-emerald-700'
                  : 'text-slate-600'
              }`}
            >
              {selectedResult.status === 'violation' && (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              {selectedResult.status === 'compliant' && (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              )}
              {selectedResult.status === 'info' && (
                <Info className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{selectedResult.statusLabel}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono-num text-slate-700">
            <span>
              <span className="font-sans text-slate-500">Item:</span>{' '}
              <strong className="text-slate-900">{selectedResult.items.length}</strong>
            </span>
            <span>
              <span className="font-sans text-slate-500">Tahap 1:</span>{' '}
              <strong className="text-slate-900">{formatRupiah(selectedResult.tahap1)}</strong>
            </span>
            <span>
              <span className="font-sans text-slate-500">Tahap 2:</span>{' '}
              <strong className="text-slate-900">{formatRupiah(selectedResult.tahap2)}</strong>
            </span>
            <span>
              <span className="font-sans text-slate-500">Total:</span>{' '}
              <strong className="text-slate-900">{formatRupiah(selectedResult.total)}</strong>
            </span>
            <span>
              <span className="font-sans text-slate-500">% Pagu:</span>{' '}
              <strong
                className={
                  selectedResult.status === 'violation' ? 'text-red-700' : 'text-slate-900'
                }
              >
                {selectedResult.percentOfPagu.toFixed(2)}%
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Dedicated 4-Table Honor Format when Honor is selected */}
      {selectedCategoryId === 'honor' && (
        <HonorAnalysisSection
          school={school}
          honorEntries={honorEntries}
          totalPagu={totalPagu}
          activeSumberDana={activeSumberDana}
          canEdit={canEdit}
          onAddHonorEntry={onAddHonorEntry}
          onUpdateHonorEntry={onUpdateHonorEntry}
          onDeleteHonorEntry={onDeleteHonorEntry}
          onSyncToWorksheet={onSyncHonorToWorksheet}
          onNavigateToHonorWorksheet={() =>
            onNavigateToWorksheet({ categoryId: 'honor' })
          }
        />
      )}

      {/* Dedicated Ulangan Harian Calculator when Ulangan Harian is selected */}
      {selectedCategoryId === 'ulangan_harian' && (
        <UlanganHarianSection
          school={school}
          ulanganEntries={ulanganEntries}
          totalPagu={totalPagu}
          activeSumberDana={activeSumberDana}
          canEdit={canEdit}
          onAddUlanganEntry={onAddUlanganEntry}
          onAddTemplateKelas1To6={onAddUlanganTemplateKelas1To6}
          onUpdateUlanganEntry={onUpdateUlanganEntry}
          onDeleteUlanganEntry={onDeleteUlanganEntry}
          onSyncToWorksheet={onSyncUlanganToWorksheet}
          onNavigateToUlanganWorksheet={() =>
            onNavigateToWorksheet({ categoryId: 'ulangan_harian' })
          }
        />
      )}

      {/* Connected Drill-Down Panel -> Direct Link to Kertas Kerja */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Rincian Kertas Kerja: {selectedResult.config.label}
              </h3>
              <span className="text-xs font-mono-num text-slate-600">
                ({selectedResult.items.length} item · {formatRupiah(selectedResult.total)} · {selectedResult.percentOfPagu.toFixed(2)}%)
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              {selectedResult.config.description}
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              {selectedResult.recommendation}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => onOpenAddWithPreset(selectedResult.config.presetForAdd)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah {selectedResult.config.shortLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onNavigateToWorksheet({ categoryId: selectedResult.config.id })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <span>Buka di Kertas Kerja</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Kode Anggaran</th>
                <th className="px-4 py-2.5 text-left font-semibold">Rincian Barang / Kegiatan</th>
                <th className="px-4 py-2.5 text-right font-semibold">Harga Satuan</th>
                <th className="px-4 py-2.5 text-right font-semibold">Tahap 1</th>
                <th className="px-4 py-2.5 text-right font-semibold">Tahap 2</th>
                <th className="px-4 py-2.5 text-right font-semibold">Total Tahunan</th>
                <th className="px-4 py-2.5 text-right font-semibold">% Pagu</th>
                <th className="px-4 py-2.5 text-center font-semibold">Aksi Kertas Kerja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {selectedResult.items.map((item) => {
                const itemPct = totalPagu > 0 ? (item.total_tahunan / totalPagu) * 100 : 0;
                const isConfirmingDel = confirmDeleteId === item.id;
                return (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono-num text-blue-900 whitespace-nowrap">
                      <div>{item.kode_anggaran}</div>
                      <div className="text-[11px] text-slate-400">{item.sumber_dana}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-900">{item.nama_barang}</div>
                      <div className="text-[11px] text-slate-500">
                        {item.uraian_kegiatan}
                        {item.uraian_custom ? ` · ${item.uraian_custom}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-slate-700 whitespace-nowrap">
                      {formatRupiah(item.harga_satuan)}
                      <span className="text-[11px] text-slate-400">/{item.satuan_default}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                      {formatRupiah(item.total_tahap_1)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                      {formatRupiah(item.total_tahap_2)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900">
                      {formatRupiah(item.total_tahunan)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                      {itemPct.toFixed(2)}%
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onNavigateToWorksheet({ searchQuery: item.nama_barang })}
                          title="Edit volume 12 bulan pada baris ini di Kertas Kerja"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap"
                        >
                          <span>Edit di Kertas Kerja</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenQuickDistribute(item)}
                              title="Distribusi Cepat Volume Bulanan"
                              className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-blue-50 rounded"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {isConfirmingDel ? (
                              <div className="inline-flex items-center gap-1 ml-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteItem(item.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-0.5 text-[11px] font-medium text-white bg-red-700 rounded hover:bg-red-800"
                                >
                                  Ya
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-0.5 text-[11px] font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                title="Hapus rincian dari Kertas Kerja"
                                className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {selectedResult.items.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    <div>
                      Belum ada rincian untuk kategori <strong>{selectedResult.config.shortLabel}</strong> pada Kertas Kerja.
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onOpenAddWithPreset(selectedResult.config.presetForAdd)}
                        className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Item {selectedResult.config.shortLabel} Sekarang</span>
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
