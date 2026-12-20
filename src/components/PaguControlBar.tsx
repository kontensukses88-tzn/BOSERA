import React from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { BudgetItem, SchoolProfile } from '../types/rkas';
import { formatRupiah } from '../utils/rkasMath';

interface PaguControlBarProps {
  school: SchoolProfile;
  items: BudgetItem[];
  activeSumberDana: string;
  onChangeSumberDanaFilter: (val: string) => void;
}

export const PaguControlBar: React.FC<PaguControlBarProps> = ({
  school,
  items,
  activeSumberDana,
  onChangeSumberDanaFilter,
}) => {
  const sources = school.sumber_dana_list && school.sumber_dana_list.length > 0
    ? school.sumber_dana_list
    : [
        {
          kode: school.sumber_dana,
          nama: school.sumber_dana,
          pagu_tahap_1: school.pagu_tahap_1,
          pagu_tahap_2: school.pagu_tahap_2,
        },
      ];

  const selectedSource =
    activeSumberDana === 'ALL'
      ? null
      : sources.find((s) => s.kode === activeSumberDana);

  const paguT1 = selectedSource
    ? selectedSource.pagu_tahap_1
    : sources.reduce((a, b) => a + (Number(b.pagu_tahap_1) || 0), 0) || school.pagu_tahap_1;

  const paguT2 = selectedSource
    ? selectedSource.pagu_tahap_2
    : sources.reduce((a, b) => a + (Number(b.pagu_tahap_2) || 0), 0) || school.pagu_tahap_2;

  const totalPagu = paguT1 + paguT2;

  const scopedItems =
    activeSumberDana === 'ALL'
      ? items
      : items.filter((i) => i.sumber_dana === activeSumberDana);

  const belanjaT1 = scopedItems.reduce((a, b) => a + b.total_tahap_1, 0);
  const belanjaT2 = scopedItems.reduce((a, b) => a + b.total_tahap_2, 0);
  const totalBelanja = belanjaT1 + belanjaT2;

  const sisaT1 = paguT1 - belanjaT1;
  const sisaT2 = paguT2 - belanjaT2;
  const sisaTotal = totalPagu - totalBelanja;

  const overT1 = sisaT1 < 0;
  const overT2 = sisaT2 < 0;
  const isBalanced = sisaTotal === 0 && !overT1 && !overT2 && totalPagu > 0;

  return (
    <section
      aria-label="Kontrol Saldo Pagu dan Tahap Pencairan"
      className="no-print sticky top-0 z-20 shrink-0 bg-white border-b border-slate-200 px-6 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1 min-w-0">
          {/* Tahunan */}
          <div className="border border-slate-200 rounded-lg px-3.5 py-2.5 bg-slate-50/70">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">
                Rencana Tahunan (TA {school.tahun_anggaran})
              </span>
              {isBalanced ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Seimbang</span>
                </span>
              ) : sisaTotal < 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                  <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
                  <span>Defisit Pagu</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Sisa Anggaran</span>
                </span>
              )}
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-500">Pagu / Belanja</div>
                <div className="text-xs font-mono-num text-slate-700">
                  {formatRupiah(totalPagu)} /{' '}
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(totalBelanja)}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">Selisih</div>
                <div
                  className={`text-sm font-semibold font-mono-num ${
                    sisaTotal === 0
                      ? 'text-emerald-700'
                      : sisaTotal < 0
                      ? 'text-red-700'
                      : 'text-amber-700'
                  }`}
                >
                  {formatRupiah(sisaTotal)}
                </div>
              </div>
            </div>
          </div>

          {/* Tahap 1 */}
          <div
            className={`border rounded-lg px-3.5 py-2.5 ${
              overT1
                ? 'border-red-300 bg-red-50/70'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">
                Tahap 1 (Januari – Juni)
              </span>
              {overT1 ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                  <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
                  <span>Melampaui Tahap 1</span>
                </span>
              ) : (
                <span className="text-xs text-slate-500 font-mono-num">
                  {paguT1 > 0 ? `${Math.round((belanjaT1 / paguT1) * 100)}%` : '0%'}
                </span>
              )}
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-500">Pagu / Belanja</div>
                <div className="text-xs font-mono-num text-slate-700">
                  {formatRupiah(paguT1)} /{' '}
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(belanjaT1)}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">Sisa Tahap 1</div>
                <div
                  className={`text-sm font-semibold font-mono-num ${
                    overT1
                      ? 'text-red-700'
                      : sisaT1 === 0
                      ? 'text-emerald-700'
                      : 'text-slate-900'
                  }`}
                >
                  {formatRupiah(sisaT1)}
                </div>
              </div>
            </div>
          </div>

          {/* Tahap 2 */}
          <div
            className={`border rounded-lg px-3.5 py-2.5 ${
              overT2
                ? 'border-red-300 bg-red-50/70'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">
                Tahap 2 (Juli – Desember)
              </span>
              {overT2 ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                  <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
                  <span>Melampaui Tahap 2</span>
                </span>
              ) : (
                <span className="text-xs text-slate-500 font-mono-num">
                  {paguT2 > 0 ? `${Math.round((belanjaT2 / paguT2) * 100)}%` : '0%'}
                </span>
              )}
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-500">Pagu / Belanja</div>
                <div className="text-xs font-mono-num text-slate-700">
                  {formatRupiah(paguT2)} /{' '}
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(belanjaT2)}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">Sisa Tahap 2</div>
                <div
                  className={`text-sm font-semibold font-mono-num ${
                    overT2
                      ? 'text-red-700'
                      : sisaT2 === 0
                      ? 'text-emerald-700'
                      : 'text-slate-900'
                  }`}
                >
                  {formatRupiah(sisaT2)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sumber Dana Filter */}
        <div className="shrink-0">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Filter Sumber Dana
          </label>
          <select
            value={activeSumberDana}
            onChange={(e) => onChangeSumberDanaFilter(e.target.value)}
            className="h-9 px-3 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
          >
            <option value="ALL">Semua Sumber Dana</option>
            {sources.map((src) => (
              <option key={src.kode} value={src.kode}>
                {src.kode}
              </option>
            ))}
          </select>
        </div>
      </div>

      {(overT1 || overT2 || (!isBalanced && totalBelanja > 0)) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-slate-700 pt-2 border-t border-slate-100">
          {overT1 && (
            <span className="inline-flex items-center gap-1.5 font-medium text-red-700">
              <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
              Belanja Tahap 1 melebihi pagu pencairan Semester 1 sebesar {formatRupiah(Math.abs(sisaT1))}.
            </span>
          )}
          {overT2 && (
            <span className="inline-flex items-center gap-1.5 font-medium text-red-700">
              <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
              Belanja Tahap 2 melebihi pagu pencairan Semester 2 sebesar {formatRupiah(Math.abs(sisaT2))}.
            </span>
          )}
          {!overT1 && !overT2 && sisaTotal !== 0 && (
            <span className="inline-flex items-center gap-1.5 text-amber-800">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Pengesahan final dikunci hingga selisih Rencana Belanja dan Total Pagu bernilai Rp 0.
            </span>
          )}
        </div>
      )}
    </section>
  );
};
