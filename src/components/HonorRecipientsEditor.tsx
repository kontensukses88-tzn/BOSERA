import React, { useMemo } from 'react';
import { Download, Plus, Trash2, Users } from 'lucide-react';
import {
  HonorRecipientEntry,
  RealisasiTransaction,
} from '../types/realisasi';
import { HonorEntry } from '../types/rkas';
import { MONTH_NAMES, formatRupiah } from '../utils/rkasMath';

interface HonorRecipientsEditorProps {
  recipients: HonorRecipientEntry[];
  onChange: (next: HonorRecipientEntry[]) => void;
  honorEntries: HonorEntry[];
  previousTransactions?: RealisasiTransaction[];
  bulan: number;
  tahunAnggaran: number;
  defaultBank?: string;
  targetItemTotal?: number;
  onSyncItemsTotal?: (newTotal: number) => void;
  compact?: boolean;
}

export const HonorRecipientsEditor: React.FC<HonorRecipientsEditorProps> = ({
  recipients,
  onChange,
  honorEntries,
  previousTransactions = [],
  bulan,
  tahunAnggaran,
  defaultBank = 'BJB',
  targetItemTotal,
  onSyncItemsTotal,
  compact = false,
}) => {
  // Build lookup of previously used bank & account numbers keyed by normalized recipient name
  const rememberedBankMap = useMemo(() => {
    const map = new Map<string, { namaBank: string; noRekening: string }>();
    // Sort oldest -> newest so latest saved bank/rekening wins
    const sorted = [...previousTransactions].sort((a, b) =>
      (a.createdAt || '').localeCompare(b.createdAt || '')
    );
    for (const tx of sorted) {
      if (!tx.honorRecipients) continue;
      for (const rec of tx.honorRecipients) {
        const key = (rec.nama || '').trim().toLowerCase();
        if (!key) continue;
        if (rec.noRekening || rec.namaBank) {
          map.set(key, {
            namaBank: rec.namaBank || defaultBank,
            noRekening: rec.noRekening || '',
          });
        }
      }
    }
    return map;
  }, [previousTransactions, defaultBank]);

  const totals = useMemo(() => {
    const bruto = recipients.reduce((a, b) => a + (Number(b.jumlahBruto) || 0), 0);
    const pph = recipients.reduce((a, b) => a + (Number(b.pph) || 0), 0);
    const ppn = recipients.reduce((a, b) => a + (Number(b.ppn) || 0), 0);
    const netto = recipients.reduce((a, b) => {
      const n =
        (Number(b.jumlahBruto) || 0) - (Number(b.pph) || 0) - (Number(b.ppn) || 0);
      return a + Math.max(0, n);
    }, 0);
    return { bruto, pph, ppn, netto };
  }, [recipients]);

  const monthLabel = MONTH_NAMES[(bulan || 1) - 1] || '';

  const handleImportFromHonorRkas = () => {
    const valid = honorEntries.filter(
      (e) => (e.nama || '').trim() && (Number(e.honor_per_bulan) || 0) > 0
    );
    if (valid.length === 0) return;

    const imported: HonorRecipientEntry[] = valid.map((e, idx) => {
      const key = e.nama.trim().toLowerCase();
      const prev = rememberedBankMap.get(key);
      const jab = (e.jabatan || e.kelompok || '').trim();
      return {
        id: `hr_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        nama: e.nama.trim(),
        jabatan: jab,
        nuptk: e.nuptk || '',
        namaBank: prev?.namaBank || defaultBank,
        noRekening: prev?.noRekening || '',
        jumlahBruto: Math.round(Number(e.honor_per_bulan) || 0),
        pph: 0,
        ppn: 0,
        keterangan: `Honorarium ${jab || 'Tendik'} Bln ${monthLabel} ${tahunAnggaran}`.trim(),
      };
    });
    onChange(imported);
  };

  const handleAddRow = () => {
    const next: HonorRecipientEntry = {
      id: `hr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nama: '',
      jabatan: '',
      namaBank: defaultBank,
      noRekening: '',
      jumlahBruto: 0,
      pph: 0,
      ppn: 0,
      keterangan: `Honorarium Bln ${monthLabel} ${tahunAnggaran}`.trim(),
    };
    onChange([...recipients, next]);
  };

  const handleUpdateRow = (
    id: string,
    patch: Partial<HonorRecipientEntry>
  ) => {
    onChange(
      recipients.map((r) => {
        if (r.id !== id) return r;
        const updated = { ...r, ...patch };
        // Auto-fill remembered bank/rekening if user types an exact known recipient name and rekening is empty
        if (patch.nama !== undefined && !updated.noRekening.trim()) {
          const prev = rememberedBankMap.get(patch.nama.trim().toLowerCase());
          if (prev) {
            updated.noRekening = prev.noRekening;
            if (!updated.namaBank.trim()) updated.namaBank = prev.namaBank;
          }
        }
        return updated;
      })
    );
  };

  const handleDeleteRow = (id: string) => {
    onChange(recipients.filter((r) => r.id !== id));
  };

  const diff =
    typeof targetItemTotal === 'number' ? totals.bruto - targetItemTotal : 0;
  const hasValidHonorMaster = honorEntries.some(
    (e) => (e.nama || '').trim() && (Number(e.honor_per_bulan) || 0) > 0
  );

  return (
    <div className="bg-white border border-indigo-200 rounded-xl overflow-hidden">
      {/* Header */}
      <div
        className={`px-4 py-3 bg-indigo-50/70 border-b border-indigo-200 flex flex-wrap items-center justify-between gap-2 ${
          compact ? 'py-2.5' : ''
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 mt-0.5">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-semibold text-indigo-950">
              Daftar Penerima Honorarium (Kode Kegiatan 07.12.)
            </h4>
            <p className="text-[11px] text-indigo-900/75 leading-snug">
              Setiap nama penerima akan otomatis menjadi 1 baris transfer terpisah di surat{' '}
              <strong>Standing Instruction</strong> bank. Rekening yang pernah dipakai otomatis terisi saat menarik ulang.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {hasValidHonorMaster && (
            <button
              type="button"
              onClick={handleImportFromHonorRkas}
              className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-indigo-900 bg-white border border-indigo-300 rounded-md hover:bg-indigo-100 transition-colors"
              title="Ambil nama, jabatan, dan nominal honor bulanan dari menu Analisis Belanja → Honor"
            >
              <Download className="w-3 h-3" />
              <span>Tarik dari Daftar Honor RKAS</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-indigo-700 rounded-md hover:bg-indigo-800 transition-colors"
          >
            <Plus className="w-3 h-3" />
            <span>Tambah Penerima</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-[11px]">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-2 py-2 text-center font-semibold w-[32px]">No</th>
              <th className="px-2 py-2 text-left font-semibold min-w-[155px]">Nama Penerima *</th>
              <th className="px-2 py-2 text-left font-semibold min-w-[125px]">Jabatan / Peran</th>
              <th className="px-2 py-2 text-left font-semibold w-[78px]">Bank</th>
              <th className="px-2 py-2 text-left font-semibold min-w-[130px]">No. Rekening</th>
              <th className="px-2 py-2 text-right font-semibold w-[112px]">Bruto (Rp)</th>
              <th className="px-2 py-2 text-right font-semibold w-[90px]">PPh (Rp)</th>
              <th className="px-2 py-2 text-right font-semibold w-[86px]">PPn (Rp)</th>
              <th className="px-2 py-2 text-right font-semibold w-[108px]">Netto (Rp)</th>
              <th className="px-2 py-2 text-left font-semibold min-w-[150px]">Keterangan SI</th>
              <th className="px-2 py-2 text-center font-semibold w-[36px]"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {recipients.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-6 text-center text-slate-500">
                  Belum ada penerima honor.{' '}
                  {hasValidHonorMaster ? (
                    <>
                      Klik <strong>Tarik dari Daftar Honor RKAS</strong> untuk memuat otomatis ({honorEntries.length} orang) atau klik <strong>Tambah Penerima</strong>.
                    </>
                  ) : (
                    <>
                      Klik <strong>Tambah Penerima</strong> untuk menambahkan nama penerima honorarium.
                    </>
                  )}
                </td>
              </tr>
            ) : (
              recipients.map((rec, idx) => {
                const netto = Math.max(
                  0,
                  (Number(rec.jumlahBruto) || 0) -
                    (Number(rec.pph) || 0) -
                    (Number(rec.ppn) || 0)
                );
                return (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="px-2 py-1.5 text-center font-mono-num text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input
                        type="text"
                        value={rec.nama}
                        onChange={(e) => handleUpdateRow(rec.id, { nama: e.target.value })}
                        placeholder="Nama lengkap..."
                        className="w-full h-7 px-2 bg-white border border-slate-300 rounded focus:border-indigo-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input
                        type="text"
                        value={rec.jabatan}
                        onChange={(e) => handleUpdateRow(rec.id, { jabatan: e.target.value })}
                        placeholder="Mis. Guru Honorer"
                        className="w-full h-7 px-2 bg-white border border-slate-300 rounded focus:border-indigo-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input
                        type="text"
                        value={rec.namaBank}
                        onChange={(e) => handleUpdateRow(rec.id, { namaBank: e.target.value })}
                        placeholder="BJB"
                        className="w-full h-7 px-1.5 bg-white border border-slate-300 rounded focus:border-indigo-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input
                        type="text"
                        value={rec.noRekening}
                        onChange={(e) => handleUpdateRow(rec.id, { noRekening: e.target.value })}
                        placeholder="No. rekening..."
                        className="w-full h-7 px-2 bg-white border border-slate-300 rounded font-mono-num focus:border-indigo-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input
                        type="number"
                        min={0}
                        value={rec.jumlahBruto || 0}
                        onChange={(e) =>
                          handleUpdateRow(rec.id, {
                            jumlahBruto: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full h-7 px-1.5 bg-white border border-slate-300 rounded text-right font-mono-num focus:border-indigo-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input
                        type="number"
                        min={0}
                        value={rec.pph || 0}
                        onChange={(e) =>
                          handleUpdateRow(rec.id, {
                            pph: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full h-7 px-1.5 bg-white border border-slate-300 rounded text-right font-mono-num focus:border-indigo-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input
                        type="number"
                        min={0}
                        value={rec.ppn || 0}
                        onChange={(e) =>
                          handleUpdateRow(rec.id, {
                            ppn: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full h-7 px-1.5 bg-white border border-slate-300 rounded text-right font-mono-num focus:border-indigo-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono-num font-semibold text-emerald-700 whitespace-nowrap">
                      {formatRupiah(netto)}
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input
                        type="text"
                        value={rec.keterangan || ''}
                        onChange={(e) =>
                          handleUpdateRow(rec.id, { keterangan: e.target.value })
                        }
                        placeholder="Honor bulan..."
                        className="w-full h-7 px-2 bg-white border border-slate-300 rounded focus:border-indigo-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-1.5 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(rec.id)}
                        title="Hapus penerima"
                        className="p-1 text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {recipients.length > 0 && (
            <tfoot className="bg-slate-100 border-t border-slate-300 font-semibold text-slate-900">
              <tr>
                <td colSpan={5} className="px-3 py-2 text-right">
                  Total ({recipients.length} penerima)
                </td>
                <td className="px-2 py-2 text-right font-mono-num whitespace-nowrap">
                  {formatRupiah(totals.bruto)}
                </td>
                <td className="px-2 py-2 text-right font-mono-num whitespace-nowrap">
                  {formatRupiah(totals.pph)}
                </td>
                <td className="px-2 py-2 text-right font-mono-num whitespace-nowrap">
                  {formatRupiah(totals.ppn)}
                </td>
                <td className="px-2 py-2 text-right font-mono-num text-emerald-800 whitespace-nowrap">
                  {formatRupiah(totals.netto)}
                </td>
                <td colSpan={2}></td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Reconciliation bar */}
      {typeof targetItemTotal === 'number' && recipients.length > 0 && (
        <div
          className={`px-4 py-2 border-t text-[11px] flex flex-wrap items-center justify-between gap-2 ${
            diff === 0
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="font-mono-num">
            Total Item RKAS: <strong>{formatRupiah(targetItemTotal)}</strong> · Total Bruto Penerima:{' '}
            <strong>{formatRupiah(totals.bruto)}</strong> ·{' '}
            {diff === 0 ? (
              <span className="font-sans font-semibold text-emerald-700">Seimbang (Rp 0)</span>
            ) : (
              <span>
                Selisih: <strong>{diff > 0 ? '+' : ''}{formatRupiah(diff)}</strong>
              </span>
            )}
          </div>
          {diff !== 0 && onSyncItemsTotal && totals.bruto > 0 && (
            <button
              type="button"
              onClick={() => onSyncItemsTotal(totals.bruto)}
              className="px-2.5 py-1 text-[11px] font-semibold text-amber-950 bg-white border border-amber-300 rounded hover:bg-amber-100 transition-colors"
            >
              Samakan Item RKAS ke {formatRupiah(totals.bruto)}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
