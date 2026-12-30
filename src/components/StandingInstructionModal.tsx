import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Printer, Settings, X } from 'lucide-react';
import {
  HonorRecipientEntry,
  RealisasiTransaction,
  RealisasiVendor,
  StandingInstructionDocOverride,
  StandingInstructionSettings,
} from '../types/realisasi';
import { MONTH_NAMES } from '../utils/rkasMath';
import { formatAngkaId, formatTanggalIndo, terbilangRupiah } from '../utils/terbilang';
import { KabupatenLogo } from './dokumen/KabupatenLogo';

interface StandingInstructionModalProps {
  noBukti: string;
  transactions: RealisasiTransaction[];
  vendors: RealisasiVendor[];
  settings: StandingInstructionSettings;
  docOverride?: StandingInstructionDocOverride;
  onSaveOverride: (next: StandingInstructionDocOverride) => void;
  onUpdateTransaction: (
    txId: string,
    patch: Partial<
      Pick<
        RealisasiTransaction,
        'noRekeningPenerima' | 'namaBank' | 'pph' | 'ppn' | 'siKeterangan'
      >
    >
  ) => void;
  onUpdateHonorRecipient?: (
    txId: string,
    recipientId: string,
    patch: Partial<
      Pick<
        HonorRecipientEntry,
        'noRekening' | 'namaBank' | 'pph' | 'ppn' | 'keterangan'
      >
    >
  ) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export const StandingInstructionModal: React.FC<StandingInstructionModalProps> = ({
  noBukti,
  transactions,
  vendors,
  settings,
  docOverride,
  onSaveOverride,
  onUpdateTransaction,
  onUpdateHonorRecipient,
  onOpenSettings,
  onClose,
}) => {
  const [showEditor, setShowEditor] = useState(false);

  // Enforce PDF A4 Portrait, margin 1,5 cm (15mm), clean white background, fit all columns on one page
  useEffect(() => {
    const styleId = 'rkas-standing-instruction-page-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `
      @media print {
        @page { size: A4 portrait; margin: 15mm; }
        html, body, #root, main {
          background: #ffffff !important;
          color: #000000 !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        .doc-sheet-si,
        .doc-sheet-si * {
          box-sizing: border-box !important;
        }
        .doc-sheet-si {
          page: auto !important;
          width: 100% !important;
          max-width: none !important;
          min-height: 0 !important;
          padding: 0 !important;
          margin: 0 !important;
          background: #ffffff !important;
          box-shadow: none !important;
          border: 0 !important;
        }
        .doc-sheet-si .si-data-table {
          width: 100% !important;
          table-layout: fixed !important;
          border-collapse: collapse !important;
          box-sizing: border-box !important;
        }
        .doc-sheet-si .si-data-table th,
        .doc-sheet-si .si-data-table td {
          border: 1px solid #000000 !important;
          background: #ffffff !important;
          overflow-wrap: anywhere !important;
          word-break: break-word !important;
        }
        .doc-sheet-si .si-kv-table {
          width: 100% !important;
          table-layout: auto !important;
          border-collapse: collapse !important;
        }
      }
    `;
    return () => {
      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
    };
  }, []);

  const vendorMap = useMemo(() => {
    const m = new Map<string, RealisasiVendor>();
    for (const v of vendors) m.set(v.id, v);
    return m;
  }, [vendors]);

  const orderedTxs = useMemo(
    () => [...transactions].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [transactions]
  );

  const hasHonorRows = useMemo(
    () => orderedTxs.some((t) => t.honorRecipients && t.honorRecipients.length > 0),
    [orderedTxs]
  );

  const defaultDate = orderedTxs[0]?.tanggal || new Date().toISOString().slice(0, 10);
  const firstBulan = orderedTxs[0]?.bulan || 1;
  const firstTahun = (defaultDate || '').slice(0, 4) || '';
  const defaultTujuan = hasHonorRows
    ? `Pembayaran Honorarium Bulan ${MONTH_NAMES[firstBulan - 1] || ''} ${firstTahun} (Kode 07.12.)`.replace(
        /\s+/g,
        ' '
      ).trim()
    : settings.tujuanPenggunaanDefault?.trim() ||
      Array.from(new Set(orderedTxs.map((t) => t.jenisTransaksi))).join(' / ') ||
      'Pembayaran Belanja Sekolah';
  const defaultNomorSurat = noBukti;

  const nomorSurat = docOverride?.nomorSurat ?? defaultNomorSurat;
  const lampiran =
    docOverride?.lampiran ??
    (hasHonorRows && (!settings.lampiran || settings.lampiran === '-')
      ? 'Daftar Nominatif Honorarium (07.12.)'
      : settings.lampiran ?? '-');
  const perihal =
    docOverride?.perihal ??
    (hasHonorRows
      ? 'Permohonan Pemindah Bukuan Honorarium'
      : settings.perihal ?? 'Permohonan Pemindah Bukuan');
  const tujuanPenggunaan = docOverride?.tujuanPenggunaan ?? defaultTujuan;
  const tanggalSurat = docOverride?.tanggalSurat ?? defaultDate;
  const kotaSurat = docOverride?.kotaSurat ?? settings.kotaSurat ?? settings.kecamatan ?? '';

  const rows = useMemo(() => {
    const out: Array<{
      rowKey: string;
      tx: RealisasiTransaction;
      recipientId?: string;
      penerima: string;
      subPenerima?: string;
      rekening: string;
      namaBank: string;
      pph: number;
      ppn: number;
      bruto: number;
      netto: number;
      ket: string;
      rawKetValue: string;
    }> = [];

    for (const tx of orderedTxs) {
      if (tx.honorRecipients && tx.honorRecipients.length > 0) {
        const txMonth = MONTH_NAMES[(tx.bulan || 1) - 1] || '';
        const txYear = (tx.tanggal || '').slice(0, 4);
        for (const rec of tx.honorRecipients) {
          const pph = Math.max(0, Math.round(Number(rec.pph) || 0));
          const ppn = Math.max(0, Math.round(Number(rec.ppn) || 0));
          const bruto = Math.max(0, Math.round(Number(rec.jumlahBruto) || 0));
          const netto = Math.max(0, bruto - pph - ppn);
          const defaultKet = `Honorarium ${rec.jabatan || 'Tendik'} Bln ${txMonth} ${txYear}`.trim();
          const ket = (rec.keterangan || '').trim() || defaultKet;
          out.push({
            rowKey: `${tx.id}__${rec.id}`,
            tx,
            recipientId: rec.id,
            penerima: rec.nama || '-',
            subPenerima: rec.jabatan || undefined,
            rekening: (rec.noRekening || '').trim(),
            namaBank: (rec.namaBank || 'BJB').trim() || 'BJB',
            pph,
            ppn,
            bruto,
            netto,
            ket,
            rawKetValue: rec.keterangan ?? ket,
          });
        }
        continue;
      }

      const vendor = vendorMap.get(tx.vendorId);
      const rekening = (tx.noRekeningPenerima ?? vendor?.rekening ?? '').trim();
      const namaBank = (tx.namaBank ?? vendor?.namaBank ?? 'BJB').trim() || 'BJB';
      const pph = Math.max(0, Math.round(Number(tx.pph) || 0));
      const ppn = Math.max(0, Math.round(Number(tx.ppn) || 0));
      const bruto = Math.max(0, Math.round(Number(tx.totalRealisasi) || 0));
      const netto = Math.max(0, bruto - pph - ppn);
      const baseKet = (tx.keterangan || '').trim();
      const hasJenisInKet =
        baseKet.toLowerCase().includes(tx.jenisTransaksi.toLowerCase()) ||
        (tx.nomorPo && baseKet.toLowerCase().includes('po'));
      const ket =
        (tx.siKeterangan || '').trim() ||
        (baseKet
          ? hasJenisInKet
            ? baseKet
            : `${tx.jenisTransaksi} ${baseKet}`
          : [tx.jenisTransaksi, tx.items.map((i) => i.namaBarang).slice(0, 2).join(', ')]
              .filter(Boolean)
              .join(' '));
      out.push({
        rowKey: tx.id,
        tx,
        penerima: tx.vendorNama,
        rekening,
        namaBank,
        pph,
        ppn,
        bruto,
        netto,
        ket,
        rawKetValue: tx.siKeterangan ?? ket,
      });
    }
    return out;
  }, [orderedTxs, vendorMap]);

  const totalPph = rows.reduce((a, b) => a + b.pph, 0);
  const totalPpn = rows.reduce((a, b) => a + b.ppn, 0);
  const totalNetto = rows.reduce((a, b) => a + b.netto, 0);
  const minRows = Math.max(rows.length, Number(settings.minRowsTable) || 5);
  const blankCount = Math.max(0, minRows - rows.length);

  const kabClean = (settings.kabupaten || '').replace(/^KABUPATEN\s+/i, '').trim();
  const formattedDate = formatTanggalIndo(tanggalSurat);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4 print:static print:inset-auto print:bg-white print:p-0 print:block">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-[900px] max-h-[94vh] flex flex-col overflow-hidden print:bg-white print:shadow-none print:border-0 print:rounded-none print:max-w-none print:max-h-none print:w-full print:overflow-visible">
        {/* Action Bar (hidden when printing) */}
        <div className="no-print px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">
              Standing Instruction — No. Bukti: {noBukti}
            </div>
            <div className="text-[11px] text-slate-500">
              {hasHonorRows
                ? `Format Khusus Honor (07.12.) · ${rows.length} penerima transfer`
                : `${rows.length} transaksi digabung otomatis dalam 1 surat pemindahbukuan`}{' '}
              · Total Netto: Rp {formatAngkaId(totalNetto)} ·{' '}
              <span className="font-semibold text-blue-900">
                PDF A4 · Margin 1,5 cm · Fit all columns on one page
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowEditor((v) => !v)}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-md border ${
                showEditor
                  ? 'bg-blue-50 text-blue-900 border-blue-300'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{showEditor ? 'Tutup Edit' : 'Edit Isi & Pajak'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Pengaturan SI</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak / Simpan PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Standing Instruction"
              className="p-1.5 text-slate-500 hover:bg-slate-200/70 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Quick Editor (hidden when printing) */}
        {showEditor && (
          <div className="no-print px-4 py-3 border-b border-slate-200 bg-blue-50/40 space-y-3 max-h-[34vh] overflow-y-auto shrink-0 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                  Nomor Surat SI
                </label>
                <input
                  type="text"
                  value={nomorSurat}
                  onChange={(e) =>
                    onSaveOverride({ ...docOverride, nomorSurat: e.target.value })
                  }
                  className="w-full h-7 px-2 bg-white border border-slate-300 rounded font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                  Lampiran
                </label>
                <input
                  type="text"
                  value={lampiran}
                  onChange={(e) =>
                    onSaveOverride({ ...docOverride, lampiran: e.target.value })
                  }
                  className="w-full h-7 px-2 bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                  Perihal
                </label>
                <input
                  type="text"
                  value={perihal}
                  onChange={(e) =>
                    onSaveOverride({ ...docOverride, perihal: e.target.value })
                  }
                  className="w-full h-7 px-2 bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                  Tujuan Penggunaan Dana
                </label>
                <input
                  type="text"
                  value={tujuanPenggunaan}
                  onChange={(e) =>
                    onSaveOverride({ ...docOverride, tujuanPenggunaan: e.target.value })
                  }
                  className="w-full h-7 px-2 bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                  Kota
                </label>
                <input
                  type="text"
                  value={kotaSurat}
                  onChange={(e) =>
                    onSaveOverride({ ...docOverride, kotaSurat: e.target.value })
                  }
                  className="w-full h-7 px-2 bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                  Tanggal Surat
                </label>
                <input
                  type="date"
                  value={tanggalSurat}
                  onChange={(e) =>
                    onSaveOverride({ ...docOverride, tanggalSurat: e.target.value })
                  }
                  className="w-full h-7 px-2 bg-white border border-slate-300 rounded"
                />
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-2 py-1.5 text-left">Penerima</th>
                    <th className="px-2 py-1.5 text-left w-[140px]">No. Rekening</th>
                    <th className="px-2 py-1.5 text-left w-[76px]">Bank</th>
                    <th className="px-2 py-1.5 text-right w-[90px]">PPh (Rp)</th>
                    <th className="px-2 py-1.5 text-right w-[90px]">PPn (Rp)</th>
                    <th className="px-2 py-1.5 text-left">Keterangan Baris SI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => {
                    const isRec = Boolean(r.recipientId && onUpdateHonorRecipient);
                    return (
                      <tr key={r.rowKey}>
                        <td className="px-2 py-1">
                          <div className="font-medium text-slate-800">{r.penerima}</div>
                          {r.subPenerima && (
                            <div className="text-[10px] text-indigo-700">{r.subPenerima}</div>
                          )}
                        </td>
                        <td className="px-1.5 py-1">
                          <input
                            type="text"
                            value={r.rekening}
                            onChange={(e) => {
                              if (isRec) {
                                onUpdateHonorRecipient!(r.tx.id, r.recipientId!, {
                                  noRekening: e.target.value,
                                });
                              } else {
                                onUpdateTransaction(r.tx.id, {
                                  noRekeningPenerima: e.target.value,
                                });
                              }
                            }}
                            placeholder="No. rekening..."
                            className="w-full h-6 px-1.5 border border-slate-300 rounded font-mono-num"
                          />
                        </td>
                        <td className="px-1.5 py-1">
                          <input
                            type="text"
                            value={r.namaBank}
                            onChange={(e) => {
                              if (isRec) {
                                onUpdateHonorRecipient!(r.tx.id, r.recipientId!, {
                                  namaBank: e.target.value,
                                });
                              } else {
                                onUpdateTransaction(r.tx.id, { namaBank: e.target.value });
                              }
                            }}
                            className="w-full h-6 px-1.5 border border-slate-300 rounded"
                          />
                        </td>
                        <td className="px-1.5 py-1">
                          <input
                            type="number"
                            min={0}
                            value={r.pph || 0}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              if (isRec) {
                                onUpdateHonorRecipient!(r.tx.id, r.recipientId!, { pph: val });
                              } else {
                                onUpdateTransaction(r.tx.id, { pph: val });
                              }
                            }}
                            className="w-full h-6 px-1.5 border border-slate-300 rounded text-right font-mono-num"
                          />
                        </td>
                        <td className="px-1.5 py-1">
                          <input
                            type="number"
                            min={0}
                            value={r.ppn || 0}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              if (isRec) {
                                onUpdateHonorRecipient!(r.tx.id, r.recipientId!, { ppn: val });
                              } else {
                                onUpdateTransaction(r.tx.id, { ppn: val });
                              }
                            }}
                            className="w-full h-6 px-1.5 border border-slate-300 rounded text-right font-mono-num"
                          />
                        </td>
                        <td className="px-1.5 py-1">
                          <input
                            type="text"
                            value={r.rawKetValue}
                            onChange={(e) => {
                              if (isRec) {
                                onUpdateHonorRecipient!(r.tx.id, r.recipientId!, {
                                  keterangan: e.target.value,
                                });
                              } else {
                                onUpdateTransaction(r.tx.id, { siKeterangan: e.target.value });
                              }
                            }}
                            className="w-full h-6 px-1.5 border border-slate-300 rounded"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Printable A4 Sheet (margin 1,5 cm, fit all columns on one page) */}
        <div className="overflow-auto touch-scroll-x flex-1 bg-slate-200/70 p-2.5 sm:p-6 print:bg-white print:p-0 print:m-0 print:overflow-visible">
          <div className="doc-print-root w-fit min-w-full flex justify-center print:w-auto print:min-w-0 print:block print:bg-white">
            <section className="doc-sheet doc-sheet-portrait doc-sheet-si doc-preview-responsive bg-white mx-auto border border-slate-200 text-black font-sans text-[9pt] leading-[1.35] print:border-0 print:shadow-none print:bg-white">
            {/* KOP SURAT */}
            <div className="flex items-center justify-between gap-3 pb-2 border-b-[3px] border-double border-black">
              <div className="w-[68px] h-[68px] shrink-0 flex items-center justify-center">
                <KabupatenLogo customLogoUrl={settings.logoKiriDataUrl} sizePx={64} />
              </div>
              <div className="flex-1 text-center leading-tight">
                <div className="text-[11.5pt] font-bold uppercase tracking-wide">
                  PEMERINTAH KABUPATEN {kabClean || '...'}
                </div>
                <div className="text-[16pt] font-extrabold uppercase mt-0.5">
                  {settings.namaSekolah || 'NAMA SEKOLAH'}
                </div>
                <div className="text-[7.5pt] mt-0.5 text-black whitespace-pre-line">
                  {settings.alamatSekolah || 'Alamat Sekolah'}
                </div>
              </div>
              <div className="w-[68px] h-[68px] shrink-0 flex items-center justify-center">
                {settings.logoKananDataUrl ? (
                  <img
                    src={settings.logoKananDataUrl}
                    alt="Logo Sekolah"
                    className="max-w-[64px] max-h-[64px] object-contain"
                  />
                ) : null}
              </div>
            </div>

            {/* JUDUL */}
            <div className="text-center font-bold italic text-[11pt] mt-2.5 mb-2 tracking-wide">
              STANDING INSTRUCTION
            </div>

            {/* TUJUAN BANK */}
            <div className="text-[9.5pt] mb-2 leading-snug">
              <div className="font-bold">Kepada Yth.</div>
              <div>{settings.namaBankTujuan || 'PT. Bank Pembangunan Daerah Jawa Barat & Banten, Tbk'}</div>
              <div>{settings.cabangBank || 'Kantor Cabang'}</div>
            </div>

            {/* METADATA SURAT */}
            <table className="si-kv-table w-full text-[9.2pt] mb-2.5 leading-snug">
              <tbody>
                <tr>
                  <td className="w-[165px] py-0.5 align-top whitespace-nowrap">Nomor</td>
                  <td className="w-[12px] py-0.5 align-top">:</td>
                  <td className="py-0.5 align-top">{nomorSurat}</td>
                </tr>
                <tr>
                  <td className="py-0.5 align-top whitespace-nowrap">Lampiran</td>
                  <td className="py-0.5 align-top">:</td>
                  <td className="py-0.5 align-top">{lampiran}</td>
                </tr>
                <tr>
                  <td className="py-0.5 align-top whitespace-nowrap">Perihal</td>
                  <td className="py-0.5 align-top">:</td>
                  <td className="py-0.5 align-top">{perihal}</td>
                </tr>
              </tbody>
            </table>

            {/* PENANDA TANGAN */}
            <div className="mb-1 text-[9pt]">Yang bertanda tangan di bawah ini,</div>
            <table className="si-data-table w-full table-fixed border-collapse border border-black text-[8.2pt] mb-2.5">
              <thead>
                <tr className="bg-white font-bold text-center">
                  <th className="border border-black px-1 py-1.5 w-[5%]">NO</th>
                  <th className="border border-black px-1.5 py-1.5 w-[19%]">JABATAN</th>
                  <th className="border border-black px-1.5 py-1.5 w-[24%]">NAMA</th>
                  <th className="border border-black px-1.5 py-1.5 w-[34%]">NIK dan ALAMAT</th>
                  <th className="border border-black px-1.5 py-1.5 w-[18%]">NO. HANDPHONE</th>
                </tr>
              </thead>
              <tbody>
                <tr className="text-center">
                  <td className="border border-black px-1 py-1.5 font-bold">1.</td>
                  <td className="border border-black px-1.5 py-1.5 font-bold break-words">Kepala Sekolah</td>
                  <td className="border border-black px-1.5 py-1.5 break-words">{settings.kepsekNama || '-'}</td>
                  <td className="border border-black px-1.5 py-1.5 leading-tight break-words">
                    {[settings.kepsekNik, settings.kepsekAlamat].filter(Boolean).join(' - ') || '-'}
                  </td>
                  <td className="border border-black px-1.5 py-1.5 font-bold break-words">
                    {settings.kepsekNoHp || '-'}
                  </td>
                </tr>
                <tr className="text-center">
                  <td className="border border-black px-1 py-1.5 font-bold">2.</td>
                  <td className="border border-black px-1.5 py-1.5 font-bold break-words">Bendahara Sekolah</td>
                  <td className="border border-black px-1.5 py-1.5 break-words">{settings.bendaharaNama || '-'}</td>
                  <td className="border border-black px-1.5 py-1.5 leading-tight break-words">
                    {[settings.bendaharaNik, settings.bendaharaAlamat].filter(Boolean).join(' - ') || '-'}
                  </td>
                  <td className="border border-black px-1.5 py-1.5 font-bold break-words">
                    {settings.bendaharaNoHp || '-'}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* INFO REKENING */}
            <table className="si-kv-table w-full text-[9.2pt] mb-2.5 leading-snug">
              <tbody>
                <tr>
                  <td className="w-[165px] py-0.5 align-top whitespace-nowrap">No Rekening</td>
                  <td className="w-[12px] py-0.5 align-top">:</td>
                  <td className="py-0.5 align-top">{settings.noRekeningSekolah || '-'}</td>
                </tr>
                <tr>
                  <td className="py-0.5 align-top whitespace-nowrap">Atas Nama Rekening</td>
                  <td className="py-0.5 align-top">:</td>
                  <td className="py-0.5 align-top">{settings.atasNamaRekening || '-'}</td>
                </tr>
                <tr>
                  <td className="py-0.5 align-top whitespace-nowrap">Sumber Dana</td>
                  <td className="py-0.5 align-top">:</td>
                  <td className="py-0.5 align-top">{settings.sumberDanaLabel || '-'}</td>
                </tr>
                <tr>
                  <td className="py-0.5 align-top whitespace-nowrap">Tujuan penggunaan Dana</td>
                  <td className="py-0.5 align-top">:</td>
                  <td className="py-0.5 align-top">{tujuanPenggunaan || '-'}</td>
                </tr>
              </tbody>
            </table>

            {/* TABEL TRANSFER */}
            <div className="mb-1 text-[8.8pt]">
              Mohon agar dilakukan pemindahbukuan/transfer dana dari Rekening Saya/Kami*) tersebut di
              atas sebagai berikut :
            </div>
            <table className="si-data-table w-full table-fixed border-collapse border border-black text-[7.8pt] mb-2.5">
              <thead>
                <tr className="bg-white font-bold text-center">
                  <th className="border border-black px-0.5 py-1.5 w-[4%]">No</th>
                  <th className="border border-black px-1 py-1.5 w-[18%]">Nama Penerima</th>
                  <th className="border border-black px-1 py-1.5 w-[16%]">
                    No. rekening
                    <br />
                    Penerima*)
                  </th>
                  <th className="border border-black px-0.5 py-1.5 w-[7%]">
                    Nama
                    <br />
                    Bank
                  </th>
                  <th className="border border-black px-0.5 py-1.5 w-[9%]">PPh</th>
                  <th className="border border-black px-0.5 py-1.5 w-[9%]">PPn</th>
                  <th className="border border-black px-1 py-1.5 w-[14%]">Netto</th>
                  <th className="border border-black px-1 py-1.5 w-[23%]">Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, idx) => (
                  <tr key={r.rowKey}>
                    <td className="border border-black px-0.5 py-1.5 text-center">{idx + 1}</td>
                    <td className="border border-black px-1 py-1.5 leading-tight break-words">
                      <div className={r.subPenerima ? 'font-semibold' : ''}>{r.penerima}</div>
                      {r.subPenerima && (
                        <div className="text-[7pt] text-slate-700">{r.subPenerima}</div>
                      )}
                    </td>
                    <td className="border border-black px-1 py-1.5 text-center font-mono-num break-all">
                      {r.rekening || '-'}
                    </td>
                    <td className="border border-black px-0.5 py-1.5 text-center break-words">{r.namaBank}</td>
                    <td className="border border-black px-0.5 py-1.5 text-right font-mono-num">
                      {formatAngkaId(r.pph)}
                    </td>
                    <td className="border border-black px-0.5 py-1.5 text-right font-mono-num">
                      {formatAngkaId(r.ppn)}
                    </td>
                    <td className="border border-black px-1 py-1.5 text-right font-mono-num font-semibold">
                      {formatAngkaId(r.netto)}
                    </td>
                    <td className="border border-black px-1 py-1.5 italic text-[7.4pt] leading-tight break-words">
                      {r.ket}
                    </td>
                  </tr>
                ))}
                {Array.from({ length: blankCount }).map((_, i) => (
                  <tr key={`blank_${i}`} className="h-[22px]">
                    <td className="border border-black">&nbsp;</td>
                    <td className="border border-black">&nbsp;</td>
                    <td className="border border-black">&nbsp;</td>
                    <td className="border border-black">&nbsp;</td>
                    <td className="border border-black">&nbsp;</td>
                    <td className="border border-black">&nbsp;</td>
                    <td className="border border-black">&nbsp;</td>
                    <td className="border border-black">&nbsp;</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td colSpan={4} className="border border-black px-2 py-1 text-center">
                    Total
                  </td>
                  <td className="border border-black px-1 py-1 text-right font-mono-num">
                    {totalPph > 0 ? formatAngkaId(totalPph) : ''}
                  </td>
                  <td className="border border-black px-1 py-1 text-right font-mono-num">
                    {totalPpn > 0 ? formatAngkaId(totalPpn) : ''}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-right font-mono-num">
                    {formatAngkaId(totalNetto)}
                  </td>
                  <td className="border border-black">&nbsp;</td>
                </tr>
              </tbody>
            </table>

            {/* TERBILANG */}
            <div className="flex items-stretch mb-3 text-[9.2pt]">
              <div className="font-bold pr-2 pt-1.5 shrink-0">Terbilang :</div>
              <div className="flex-1 border-[1.5px] border-black px-2.5 py-1.5 font-bold">
                {terbilangRupiah(totalNetto, true)}
              </div>
            </div>

            {/* PERNYATAAN */}
            <div className="text-[9pt] leading-snug mb-5">
              <div>Dengan adanya Standing Instruction ini</div>
              <div>maka :</div>
              <ol className="list-decimal pl-6 space-y-0.5 mt-0.5">
                <li>
                  Bank dibebaskan dari segala akibat yang mungkin timbul dari pelaksanaan
                  pemindahbukuan berdasarkan Standing Instruction ini;
                </li>
                <li>
                  Saya/Kami*) meyakini atas kebenaran data dan informasi pada Standing Instruction
                  ini.
                </li>
              </ol>
              <p className="mt-2">
                Demikian surat ini Saya/Kami*) buat untuk dipergunakan sebagaimana mestinya dan
                akibat apapun yang akan timbul dari pelaksanaan pemindahbukuan dan transfer
                berdasarkan Standing Instruction ini menjadi tanggung jawab kami.
              </p>
              {hasHonorRows && (
                <p className="mt-1.5 text-[8.2pt] italic">
                  *) Dilampirkan Daftar Nominatif Penerima Honorarium sebanyak {rows.length}{' '}
                  penerima (Kode Kegiatan 07.12.) sesuai RKAS Tahun Anggaran {firstTahun || '-'}.
                </p>
              )}
            </div>

            {/* TANDA TANGAN */}
            <div className="text-center text-[9.3pt] print-break-inside-avoid">
              <div>
                {kotaSurat ? `${kotaSurat}, ` : ''}
                {formattedDate}
              </div>
              <div className="mt-0.5">Pemohon</div>
              <div className="grid grid-cols-2 gap-10 mt-1">
                <div>
                  <div>Kepala Sekolah,</div>
                  <div className="h-[68px]" />
                  <div className="font-bold underline">{settings.kepsekNama || '-'}</div>
                  <div>NIP. {settings.kepsekNip || '-'}</div>
                </div>
                <div>
                  <div>Bendahara,</div>
                  <div className="h-[68px]" />
                  <div className="font-bold underline">{settings.bendaharaNama || '-'}</div>
                  <div>NIP. {settings.bendaharaNip || '-'}</div>
                </div>
              </div>
            </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
