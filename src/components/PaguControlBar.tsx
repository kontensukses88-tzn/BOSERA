import React from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, Lock, LockOpen } from 'lucide-react';
import { BudgetItem, SchoolProfile } from '../types/rkas';
import { formatRupiah } from '../utils/rkasMath';

interface PaguControlBarProps {
  school: SchoolProfile;
  items: BudgetItem[];
  activeSumberDana: string;
  onChangeSumberDanaFilter: (val: string) => void;
  isLocked?: boolean;
  onLockBudget?: () => void;
  onUnlockBudget?: () => void;
}

export const PaguControlBar: React.FC<PaguControlBarProps> = ({
  school,
  items,
  activeSumberDana,
  onChangeSumberDanaFilter,
  isLocked = false,
  onLockBudget,
  onUnlockBudget,
}) => {
  const [mobileExpanded, setMobileExpanded] = React.useState(false);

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
  const isBalanced = sisaTotal === 0 && totalPagu > 0;

  return (
    <section
      aria-label="Kontrol Saldo Pagu dan Tahap Pencairan"
      className="no-print lg:sticky lg:top-0 z-20 shrink-0 bg-white border-b border-slate-200 px-3 sm:px-4 py-1.5"
    >
      {/* Compact mobile summary row (< md) */}
      <div className="flex md:hidden items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMobileExpanded((prev) => !prev)}
          aria-expanded={mobileExpanded}
          className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left py-1 px-2 -mx-1 rounded-md hover:bg-slate-50 active:bg-slate-100"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] leading-tight">
              <span className="font-semibold text-slate-800 whitespace-nowrap">
                Pagu {school.tahun_anggaran}
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              {isBalanced ? (
                <span className="text-emerald-700 font-medium whitespace-nowrap">Seimbang</span>
              ) : sisaTotal < 0 ? (
                <span className="text-red-700 font-medium whitespace-nowrap">Defisit</span>
              ) : (
                <span className="text-amber-700 font-medium whitespace-nowrap">Sisa</span>
              )}
              {(overT1 || overT2) && (
                <span className="text-red-600 font-semibold whitespace-nowrap">(!)</span>
              )}
            </div>
            <div className="text-[11px] font-mono-num text-slate-600 truncate leading-tight mt-0.5">
              Selisih:{' '}
              <span
                className={`font-semibold ${
                  sisaTotal === 0
                    ? 'text-emerald-700'
                    : sisaTotal < 0
                    ? 'text-red-700'
                    : 'text-amber-700'
                }`}
              >
                {formatRupiah(sisaTotal)}
              </span>
              <span className="text-slate-400"> · {mobileExpanded ? 'Tutup' : 'Rincian'}</span>
            </div>
          </div>
          <svg
            className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
              mobileExpanded ? 'rotate-180' : ''
            }`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {isLocked ? (
          <button
            type="button"
            onClick={onUnlockBudget}
            title="Anggaran terkunci. Klik untuk membuka kunci."
            className="inline-flex items-center gap-1 h-9 px-2.5 text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-300 rounded-md hover:bg-emerald-100 shrink-0 whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>Terkunci</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={!isBalanced}
            onClick={onLockBudget}
            className={`inline-flex items-center gap-1 h-9 px-2.5 text-[11px] font-semibold rounded-md border shrink-0 whitespace-nowrap ${
              isBalanced
                ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
            }`}
          >
            <LockOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Kunci</span>
          </button>
        )}
      </div>

      <div
        className={`${
          mobileExpanded ? 'flex mt-2 pt-2 border-t border-slate-100' : 'hidden md:flex'
        } flex-wrap lg:flex-nowrap items-center justify-between gap-2`}
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full lg:w-auto lg:flex-1 min-w-0">
          {/* Tahunan */}
          <div className="border border-slate-200 rounded-md px-2.5 py-1 bg-slate-50/70 min-w-0">
            <div className="flex items-center justify-between gap-1.5 leading-tight">
              <span className="text-[11px] font-medium text-slate-600 truncate">
                Tahunan (TA {school.tahun_anggaran})
              </span>
              {isBalanced ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 shrink-0">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  <span>Seimbang</span>
                </span>
              ) : sisaTotal < 0 ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 shrink-0">
                  <AlertOctagon className="w-3 h-3 shrink-0" />
                  <span>Defisit Pagu</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 shrink-0">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>Sisa Anggaran</span>
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2 leading-tight">
              <div
                className="text-[11px] font-mono-num text-slate-600 truncate"
                title={`Pagu ${formatRupiah(totalPagu)} / Belanja ${formatRupiah(totalBelanja)}`}
              >
                {formatRupiah(totalPagu)} /{' '}
                <span className="font-semibold text-slate-900">
                  {formatRupiah(totalBelanja)}
                </span>
              </div>
              <div
                className={`text-xs font-semibold font-mono-num shrink-0 ${
                  sisaTotal === 0
                    ? 'text-emerald-700'
                    : sisaTotal < 0
                    ? 'text-red-700'
                    : 'text-amber-700'
                }`}
                title="Selisih Pagu dan Rencana Belanja"
              >
                {formatRupiah(sisaTotal)}
              </div>
            </div>
          </div>

          {/* Tahap 1 */}
          <div
            className={`border rounded-md px-2.5 py-1 min-w-0 ${
              overT1
                ? 'border-red-300 bg-red-50/70'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 leading-tight">
              <span className="text-[11px] font-medium text-slate-700 truncate">
                Tahap 1 (Jan–Jun)
              </span>
              {overT1 ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 shrink-0">
                  <AlertOctagon className="w-3 h-3 shrink-0" />
                  <span>Over T1</span>
                </span>
              ) : (
                <span className="text-[11px] text-slate-500 font-mono-num shrink-0">
                  {paguT1 > 0 ? `${Math.round((belanjaT1 / paguT1) * 100)}%` : '0%'}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2 leading-tight">
              <div
                className="text-[11px] font-mono-num text-slate-600 truncate"
                title={`Pagu T1 ${formatRupiah(paguT1)} / Belanja T1 ${formatRupiah(belanjaT1)}`}
              >
                {formatRupiah(paguT1)} /{' '}
                <span className="font-semibold text-slate-900">
                  {formatRupiah(belanjaT1)}
                </span>
              </div>
              <div
                className={`text-xs font-semibold font-mono-num shrink-0 ${
                  overT1
                    ? 'text-red-700'
                    : sisaT1 === 0
                    ? 'text-emerald-700'
                    : 'text-slate-900'
                }`}
                title="Sisa Tahap 1"
              >
                {formatRupiah(sisaT1)}
              </div>
            </div>
          </div>

          {/* Tahap 2 */}
          <div
            className={`border rounded-md px-2.5 py-1 min-w-0 ${
              overT2
                ? 'border-red-300 bg-red-50/70'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 leading-tight">
              <span className="text-[11px] font-medium text-slate-700 truncate">
                Tahap 2 (Jul–Des)
              </span>
              {overT2 ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 shrink-0">
                  <AlertOctagon className="w-3 h-3 shrink-0" />
                  <span>Over T2</span>
                </span>
              ) : (
                <span className="text-[11px] text-slate-500 font-mono-num shrink-0">
                  {paguT2 > 0 ? `${Math.round((belanjaT2 / paguT2) * 100)}%` : '0%'}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2 leading-tight">
              <div
                className="text-[11px] font-mono-num text-slate-600 truncate"
                title={`Pagu T2 ${formatRupiah(paguT2)} / Belanja T2 ${formatRupiah(belanjaT2)}`}
              >
                {formatRupiah(paguT2)} /{' '}
                <span className="font-semibold text-slate-900">
                  {formatRupiah(belanjaT2)}
                </span>
              </div>
              <div
                className={`text-xs font-semibold font-mono-num shrink-0 ${
                  overT2
                    ? 'text-red-700'
                    : sisaT2 === 0
                    ? 'text-emerald-700'
                    : 'text-slate-900'
                }`}
                title="Sisa Tahap 2"
              >
                {formatRupiah(sisaT2)}
              </div>
            </div>
          </div>
        </div>

        {/* Sumber Dana Filter & Lock Action */}
        <div className="shrink-0 flex items-center gap-1.5 w-full md:w-auto">
          <select
            aria-label="Filter Sumber Dana"
            title="Filter Sumber Dana"
            value={activeSumberDana}
            onChange={(e) => onChangeSumberDanaFilter(e.target.value)}
            className="flex-1 md:flex-none h-9 md:h-8 px-2.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
          >
            <option value="ALL">Semua Sumber Dana</option>
            {sources.map((src) => (
              <option key={src.kode} value={src.kode}>
                {src.kode}
              </option>
            ))}
          </select>

          <div className="hidden md:block shrink-0">
            {isLocked ? (
              <button
                type="button"
                onClick={onUnlockBudget}
                title="Anggaran terkunci agar database RKAS tidak berubah. Klik untuk membuka kunci."
                className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-300 rounded-md hover:bg-emerald-100 transition-colors whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Terkunci</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!isBalanced}
                onClick={onLockBudget}
                title={
                  isBalanced
                    ? overT1 || overT2
                      ? 'Total Pagu sama dengan total anggaran (selisih Rp 0). Kertas Kerja tetap dapat dikunci meskipun Tahap 1/2 tidak sesuai.'
                      : 'Kunci anggaran RKAS (selisih Rp 0) agar database tidak berubah dan siap direalisasikan'
                    : 'Total Pagu harus sama dengan total anggaran Kertas Kerja (selisih Rp 0) untuk mengunci'
                }
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
                  isBalanced
                    ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                    : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                }`}
              >
                <LockOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Kunci Anggaran</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {(overT1 || overT2 || (!isBalanced && totalBelanja > 0)) && (
        <div
          className={`${
            mobileExpanded ? 'flex' : 'hidden md:flex'
          } mt-1 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-tight text-slate-700 pt-1 border-t border-slate-100`}
        >
          {overT1 && (
            <span className="inline-flex items-center gap-1 font-medium text-red-700">
              <AlertOctagon className="w-3 h-3 shrink-0" />
              Belanja Tahap 1 melebihi pagu pencairan Semester 1 sebesar {formatRupiah(Math.abs(sisaT1))}
              {isBalanced ? ' (tetap bisa dikunci karena Total Pagu sudah sesuai).' : '.'}
            </span>
          )}
          {overT2 && (
            <span className="inline-flex items-center gap-1 font-medium text-red-700">
              <AlertOctagon className="w-3 h-3 shrink-0" />
              Belanja Tahap 2 melebihi pagu pencairan Semester 2 sebesar {formatRupiah(Math.abs(sisaT2))}
              {isBalanced ? ' (tetap bisa dikunci karena Total Pagu sudah sesuai).' : '.'}
            </span>
          )}
          {sisaTotal !== 0 && (
            <span className="inline-flex items-center gap-1 text-amber-800">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Kunci Kertas Kerja dibuka bila Total Pagu sama dengan total anggaran (selisih Rp 0).
            </span>
          )}
        </div>
      )}
    </section>
  );
};
