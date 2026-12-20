import React, { useEffect, useState } from 'react';
import { Copy, X } from 'lucide-react';
import { BudgetItem } from '../types/rkas';
import { MONTH_NAMES, formatRupiah } from '../utils/rkasMath';

interface QuickDistributePopoverProps {
  item: BudgetItem | null;
  onClose: () => void;
  onApply: (itemId: string, sourceMonth: number, targetMonths: number[]) => void;
}

export const QuickDistributePopover: React.FC<QuickDistributePopoverProps> = ({
  item,
  onClose,
  onApply,
}) => {
  const [sourceMonth, setSourceMonth] = useState<number>(1);
  const [selectedMonths, setSelectedMonths] = useState<number[]>([2, 3, 4, 5, 6]);

  useEffect(() => {
    if (!item) return;
    const active = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find((m) => {
      const e = item.months[String(m)];
      return e && (e.jumlah_rp > 0 || e.vol_1 > 0);
    });
    setSourceMonth(active || 1);
  }, [item]);

  if (!item) return null;

  const srcEntry = item.months[String(sourceMonth)];
  const getEffectiveVol = (m: number) => {
    const e = item.months[String(m)];
    if (!e) return 0;
    const vols = [e.vol_1, e.vol_2, e.vol_3].filter((v) => v > 0);
    return vols.length > 0 ? vols.reduce((a, b) => a * b, 1) : 0;
  };

  const toggleMonth = (m: number) => {
    setSelectedMonths((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m].sort((a, b) => a - b)
    );
  };

  const applyPreset = (targets: number[]) => {
    onApply(item.id, sourceMonth, targets);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-dist-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <div>
            <h3 id="quick-dist-title" className="text-base font-semibold text-slate-900">
              Distribusi Cepat Bulan Aktif (Jan–Des)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-md">{item.nama_barang}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              1. Pilih Bulan Sumber Nilai
            </label>
            <select
              value={sourceMonth}
              onChange={(e) => setSourceMonth(Number(e.target.value))}
              className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
            >
              {MONTH_NAMES.map((name, idx) => {
                const m = idx + 1;
                const entry = item.months[String(m)];
                const effVol = getEffectiveVol(m);
                return (
                  <option key={m} value={m}>
                    {name} — Vol: {effVol} {entry?.sat_1 || item.satuan_default} ({formatRupiah(entry?.jumlah_rp || 0)})
                  </option>
                );
              })}
            </select>
            {srcEntry && (
              <div className="mt-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-mono-num">
                Nilai disalin: {getEffectiveVol(sourceMonth)} {srcEntry.sat_1 || item.satuan_default}
                {' × '}
                {formatRupiah(srcEntry.cost_rp)} ={' '}
                <strong className="text-slate-900">{formatRupiah(srcEntry.jumlah_rp)}</strong>
              </div>
            )}
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700 mb-2">
              2. Terapkan Cepat ke Periode
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => applyPreset(sourceMonth < 12 ? [sourceMonth + 1] : [])}
                disabled={sourceMonth >= 12}
                className="px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 text-left"
              >
                Bulan Berikutnya ({sourceMonth < 12 ? MONTH_NAMES[sourceMonth] : '-'})
              </button>
              <button
                type="button"
                onClick={() => applyPreset([1, 2, 3, 4, 5, 6])}
                className="px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-left"
              >
                Seluruh Semester 1 (Jan–Jun)
              </button>
              <button
                type="button"
                onClick={() => applyPreset([7, 8, 9, 10, 11, 12])}
                className="px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-left"
              >
                Seluruh Semester 2 (Jul–Des)
              </button>
              <button
                type="button"
                onClick={() => applyPreset([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])}
                className="px-3 py-2 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 text-left"
              >
                Semua 12 Bulan (Jan–Des)
              </button>
              <button
                type="button"
                onClick={() => applyPreset([1, 2, 3])}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-left"
              >
                Triwulan 1 (Jan–Mar)
              </button>
              <button
                type="button"
                onClick={() => applyPreset([4, 5, 6])}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-left"
              >
                Triwulan 2 (Apr–Jun)
              </button>
              <button
                type="button"
                onClick={() => applyPreset([7, 8, 9])}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-left"
              >
                Triwulan 3 (Jul–Sep)
              </button>
              <button
                type="button"
                onClick={() => applyPreset([10, 11, 12])}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-left"
              >
                Triwulan 4 (Okt–Des)
              </button>
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700 mb-2">
              3. Atau Pilih Bulan Tertentu
            </div>
            <div className="grid grid-cols-4 gap-2">
              {MONTH_NAMES.map((name, idx) => {
                const m = idx + 1;
                const checked = selectedMonths.includes(m);
                const isSource = m === sourceMonth;
                return (
                  <label
                    key={m}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                      isSource
                        ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                        : checked
                        ? 'bg-blue-50 border-blue-300 text-blue-900 font-medium'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={isSource}
                      checked={checked && !isSource}
                      onChange={() => toggleMonth(m)}
                      className="rounded border-slate-300"
                    />
                    <span className="truncate">{name.slice(0, 3)}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={selectedMonths.length === 0}
            onClick={() => applyPreset(selectedMonths)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Salin ke {selectedMonths.length} Bulan Terpilih</span>
          </button>
        </div>
      </div>
    </div>
  );
};
