import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  FileSpreadsheet,
  Loader2,
  X,
} from 'lucide-react';
import {
  RealisasiTransaction,
  StandingInstructionSettings,
  getTxMetodePembayaran,
} from '../types/realisasi';
import { SchoolProfile } from '../types/rkas';
import { MONTH_SHORT, formatRupiah } from '../utils/rkasMath';
import { formatTanggalIndo, formatTanggalSingkatId } from '../utils/terbilang';
import { exportRencanaTransaksiToExcel } from '../utils/exportExcel';

interface DaftarRencanaTransaksiModalProps {
  transaction: RealisasiTransaction;
  school?: SchoolProfile;
  siSettings?: StandingInstructionSettings;
  tahunAnggaran?: number;
  onClose: () => void;
}

export const DaftarRencanaTransaksiModal: React.FC<
  DaftarRencanaTransaksiModalProps
> = ({
  transaction,
  school,
  siSettings,
  tahunAnggaran = 2027,
  onClose,
}) => {
  const [exportingExcel, setExportingExcel] = useState(false);

  const items = transaction.items || [];
  const isHonorMode = Boolean(
    transaction.isHonorTransaction ||
      (transaction.honorRecipients && transaction.honorRecipients.length > 0)
  );
  const metodePembayaran = getTxMetodePembayaran(transaction);

  const validHonorRecipients = useMemo(
    () =>
      isHonorMode
        ? (transaction.honorRecipients || []).filter(
            (r) => r.nama.trim() && (Number(r.jumlahBruto) || 0) > 0
          )
        : [],
    [isHonorMode, transaction.honorRecipients]
  );

  const totalRencana = useMemo(
    () => items.reduce((a, b) => a + (Number(b.jumlahRencana) || 0), 0),
    [items]
  );
  const totalBruto = useMemo(
    () => items.reduce((a, b) => a + (Number(b.jumlahRealisasi) || 0), 0),
    [items]
  );
  const totalSelisih = totalRencana - totalBruto;
  const persenSerapan = totalRencana > 0 ? (totalBruto / totalRencana) * 100 : 0;

  const totalPph =
    isHonorMode && validHonorRecipients.length > 0
      ? validHonorRecipients.reduce(
          (a, b) => a + Math.max(0, Math.round(Number(b.pph) || 0)),
          0
        )
      : Math.max(0, Math.round(Number(transaction.pph) || 0));
  const totalPpn =
    isHonorMode && validHonorRecipients.length > 0
      ? validHonorRecipients.reduce(
          (a, b) => a + Math.max(0, Math.round(Number(b.ppn) || 0)),
          0
        )
      : Math.max(0, Math.round(Number(transaction.ppn) || 0));
  const totalNetto = Math.max(0, totalBruto - totalPph - totalPpn);

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const displayVendor = isHonorMode
        ? `Daftar Penerima Honor (${validHonorRecipients.length} orang)`
        : transaction.vendorNama || '-';
      await exportRencanaTransaksiToExcel({
        noBukti: transaction.noBukti,
        tanggal: transaction.tanggal,
        bulan: transaction.bulan,
        jenisTransaksi: transaction.jenisTransaksi,
        metodePembayaran,
        vendorNama: displayVendor,
        namaBank: isHonorMode ? '' : transaction.namaBank || '',
        noRekeningPenerima: isHonorMode ? '' : transaction.noRekeningPenerima || '',
        nomorPo: transaction.nomorPo,
        siplahVendorNama: transaction.siplahVendorNama,
        keterangan: transaction.keterangan || '',
        siKeterangan: transaction.siKeterangan || '',
        pph: totalPph,
        ppn: totalPpn,
        isHonorMode,
        honorRecipients: isHonorMode ? validHonorRecipients : undefined,
        items,
        school,
        siSettings,
        tahunAnggaran,
      });
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daftar-rencana-modal-title"
    >
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[94dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0 bg-slate-50/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-900/10 text-blue-900 flex items-center justify-center shrink-0">
              <ClipboardList className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h3
                id="daftar-rencana-modal-title"
                className="text-sm font-semibold text-slate-900 leading-tight"
              >
                Daftar Rencana Transaksi ({items.length} baris)
              </h3>
              <p className="text-[11px] text-slate-500 leading-tight mt-0.5 truncate">
                <span className="font-mono-num font-semibold text-slate-700">
                  {transaction.noBukti}
                </span>{' '}
                · {formatTanggalIndo(transaction.tanggal)} · {transaction.jenisTransaksi} ·{' '}
                {transaction.vendorNama}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exportingExcel || items.length === 0}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {exportingExcel ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              <span>{exportingExcel ? 'Menyiapkan...' : 'Export Excel (.xlsx)'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup daftar rencana transaksi"
              className="p-1.5 text-slate-500 hover:bg-slate-200/70 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4 text-xs">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Total Rencana
              </div>
              <div className="text-sm font-bold font-mono-num text-slate-900 mt-0.5">
                {formatRupiah(totalRencana)}
              </div>
            </div>
            <div className="px-3 py-2.5 rounded-lg border border-blue-200 bg-blue-50/50">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                Realisasi (Bruto)
              </div>
              <div className="text-sm font-bold font-mono-num text-blue-950 mt-0.5">
                {formatRupiah(totalBruto)}
              </div>
            </div>
            <div className="px-3 py-2.5 rounded-lg border border-amber-200 bg-amber-50/50">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                Selisih (Rencana - Real)
              </div>
              <div
                className={`text-sm font-bold font-mono-num mt-0.5 ${
                  totalSelisih < 0 ? 'text-red-700' : 'text-slate-900'
                }`}
              >
                {formatRupiah(totalSelisih)}
              </div>
            </div>
            <div className="px-3 py-2.5 rounded-lg border border-emerald-200 bg-emerald-50/50">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                Netto SI · Serapan
              </div>
              <div className="text-sm font-bold font-mono-num text-emerald-950 mt-0.5 flex items-baseline justify-between gap-1">
                <span>{formatRupiah(totalNetto)}</span>
                <span className="text-[11px] font-semibold text-emerald-700">
                  {persenSerapan.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          {/* Transaction info bar */}
          {(transaction.keterangan || transaction.nomorPo || totalPph > 0 || totalPpn > 0) && (
            <div className="px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50/60 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-600">
              <div>
                Metode:{' '}
                <strong className="text-slate-800">
                  {metodePembayaran === 'TUNAI' ? 'Tunai' : 'Non Tunai'}
                </strong>
              </div>
              {transaction.nomorPo && (
                <div>
                  No. PO:{' '}
                  <strong className="font-mono-num text-slate-800">
                    {transaction.nomorPo}
                  </strong>
                </div>
              )}
              {(totalPph > 0 || totalPpn > 0) && (
                <div className="font-mono-num">
                  PPh: <strong className="text-slate-800">{formatRupiah(totalPph)}</strong> · PPn:{' '}
                  <strong className="text-slate-800">{formatRupiah(totalPpn)}</strong>
                </div>
              )}
              {transaction.keterangan && (
                <div className="basis-full sm:basis-auto">
                  Keterangan: <strong className="text-slate-800">{transaction.keterangan}</strong>
                </div>
              )}
            </div>
          )}

          {/* Structured Plan Table */}
          <div className="border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="bg-slate-800 text-white">
                <tr>
                  <th className="px-2 py-2.5 text-center font-semibold w-8">No</th>
                  <th className="px-2 py-2.5 text-center font-semibold w-12">Bln</th>
                  <th className="px-2 py-2.5 text-center font-semibold whitespace-nowrap">
                    Tgl Realisasi
                  </th>
                  <th className="px-2.5 py-2.5 text-left font-semibold min-w-[165px]">
                    Kode / Kegiatan
                  </th>
                  <th className="px-2.5 py-2.5 text-left font-semibold min-w-[195px]">
                    Uraian Barang / Jasa
                  </th>
                  <th className="px-2 py-2.5 text-center font-semibold whitespace-nowrap">
                    Vol / Sat
                  </th>
                  <th className="px-2 py-2.5 text-left font-semibold whitespace-nowrap">
                    Kategori
                  </th>
                  <th className="px-2.5 py-2.5 text-right font-semibold whitespace-nowrap">
                    Harga Satuan (Rp)
                  </th>
                  <th className="px-2.5 py-2.5 text-right font-semibold whitespace-nowrap">
                    Rencana (Rp)
                  </th>
                  <th className="px-2.5 py-2.5 text-right font-semibold whitespace-nowrap">
                    Realisasi (Rp)
                  </th>
                  <th className="px-2.5 py-2.5 text-right font-semibold whitespace-nowrap">
                    Selisih (Rp)
                  </th>
                  <th className="px-2 py-2.5 text-center font-semibold w-20">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it, idx) => {
                  const rencana = Number(it.jumlahRencana) || 0;
                  const real = Number(it.jumlahRealisasi) || 0;
                  const selisih = rencana - real;
                  const hargaSatuan =
                    Number(it.hargaSatuan) > 0
                      ? Number(it.hargaSatuan)
                      : it.volRencana > 0
                      ? Math.round(rencana / it.volRencana)
                      : 0;
                  const status =
                    real === 0
                      ? { label: 'Belum', cls: 'bg-slate-100 text-slate-600 border-slate-200' }
                      : real === rencana
                      ? { label: 'Sesuai', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                      : real < rencana
                      ? { label: 'Sebagian', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
                      : { label: 'Melebihi', cls: 'bg-red-50 text-red-700 border-red-200' };
                  return (
                    <tr
                      key={`plan-${it.key || idx}`}
                      className={idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}
                    >
                      <td className="px-2 py-2 text-center font-mono-num text-slate-500 align-top">
                        {idx + 1}
                      </td>
                      <td className="px-2 py-2 text-center font-medium text-slate-700 whitespace-nowrap align-top">
                        {MONTH_SHORT[(it.bulan || 1) - 1] || '-'}
                      </td>
                      <td
                        className="px-2 py-2 text-center font-mono-num text-slate-700 whitespace-nowrap align-top"
                        title={transaction.tanggal ? formatTanggalIndo(transaction.tanggal) : undefined}
                      >
                        {transaction.tanggal ? formatTanggalSingkatId(transaction.tanggal) : '-'}
                      </td>
                      <td className="px-2.5 py-2 align-top">
                        <div className="font-mono-num text-[10px] text-blue-900 leading-snug">
                          {it.kodeAnggaran || it.kodeRekening}
                        </div>
                        <div className="text-[10.5px] text-slate-600 leading-snug">
                          {it.uraianKegiatan || '-'}
                        </div>
                      </td>
                      <td className="px-2.5 py-2 align-top">
                        <div className="font-medium text-slate-900 leading-snug">
                          {it.namaBarang}
                        </div>
                        {it.uraianCustom && (
                          <div className="text-[10px] text-slate-500 leading-snug">
                            {it.uraianCustom}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2 text-center whitespace-nowrap text-slate-700 align-top">
                        {it.volRencana > 0
                          ? `${it.volRencana.toLocaleString('id-ID')} ${it.sat || ''}`.trim()
                          : it.sat || '-'}
                      </td>
                      <td className="px-2 py-2 text-slate-700 whitespace-nowrap align-top">
                        {it.kategori}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono-num text-slate-700 whitespace-nowrap align-top">
                        {formatRupiah(hargaSatuan)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono-num text-slate-700 whitespace-nowrap align-top">
                        {formatRupiah(rencana)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap align-top">
                        {formatRupiah(real)}
                      </td>
                      <td
                        className={`px-2.5 py-2 text-right font-mono-num whitespace-nowrap align-top ${
                          selisih < 0 ? 'text-red-700 font-semibold' : 'text-slate-600'
                        }`}
                      >
                        {formatRupiah(selisih)}
                      </td>
                      <td className="px-2 py-2 text-center align-top">
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] font-semibold rounded border ${status.cls}`}
                        >
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-semibold text-slate-900">
                <tr>
                  <td colSpan={8} className="px-2.5 py-2.5 text-right uppercase text-[10.5px]">
                    Total Rencana Transaksi ({items.length} item)
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono-num whitespace-nowrap">
                    {formatRupiah(totalRencana)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono-num whitespace-nowrap">
                    {formatRupiah(totalBruto)}
                  </td>
                  <td
                    className={`px-2.5 py-2.5 text-right font-mono-num whitespace-nowrap ${
                      totalSelisih < 0 ? 'text-red-700' : 'text-slate-900'
                    }`}
                  >
                    {formatRupiah(totalSelisih)}
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono-num text-[10.5px] text-blue-900">
                    {persenSerapan.toFixed(1)}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Optional Honor Recipients preview */}
          {isHonorMode && validHonorRecipients.length > 0 && (
            <div className="border border-indigo-200 rounded-lg overflow-hidden">
              <div className="px-3.5 py-2 bg-indigo-50 border-b border-indigo-200 text-[11px] font-semibold text-indigo-950">
                Daftar Penerima Honor ({validHonorRecipients.length} orang — ikut diekspor di Sheet ke-2 Excel)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px]">
                  <thead className="bg-indigo-100/60 text-indigo-950">
                    <tr>
                      <th className="px-2 py-1.5 text-center w-8">No</th>
                      <th className="px-2.5 py-1.5 text-left">Nama Penerima</th>
                      <th className="px-2.5 py-1.5 text-left">Jabatan</th>
                      <th className="px-2.5 py-1.5 text-left">Bank / Rekening</th>
                      <th className="px-2.5 py-1.5 text-right">Bruto</th>
                      <th className="px-2.5 py-1.5 text-right">PPh/PPN</th>
                      <th className="px-2.5 py-1.5 text-right">Netto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {validHonorRecipients.map((rec, i) => {
                      const b = Math.max(0, Math.round(Number(rec.jumlahBruto) || 0));
                      const p =
                        Math.max(0, Math.round(Number(rec.pph) || 0)) +
                        Math.max(0, Math.round(Number(rec.ppn) || 0));
                      return (
                        <tr key={rec.id || i}>
                          <td className="px-2 py-1.5 text-center font-mono-num text-slate-500">
                            {i + 1}
                          </td>
                          <td className="px-2.5 py-1.5 font-medium text-slate-900">
                            {rec.nama}
                          </td>
                          <td className="px-2.5 py-1.5 text-slate-600">{rec.jabatan || '-'}</td>
                          <td className="px-2.5 py-1.5 font-mono-num text-[10.5px] text-slate-600">
                            {[rec.namaBank, rec.noRekening].filter(Boolean).join(' · ') || '-'}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono-num">
                            {formatRupiah(b)}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono-num text-slate-600">
                            {formatRupiah(p)}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono-num font-semibold text-emerald-800">
                            {formatRupiah(Math.max(0, b - p))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-slate-600 font-mono-num">
            Rencana: <strong className="text-slate-900">{formatRupiah(totalRencana)}</strong> ·
            Realisasi: <strong className="text-blue-900">{formatRupiah(totalBruto)}</strong> ·
            Netto SI: <strong className="text-emerald-800">{formatRupiah(totalNetto)}</strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
