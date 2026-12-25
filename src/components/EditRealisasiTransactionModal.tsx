import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ClipboardList,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  HonorRecipientEntry,
  MetodePembayaran,
  REALISASI_KATEGORI_LIST,
  RealisasiKategori,
  RealisasiTransaction,
  RealisasiTransactionItem,
  RealisasiVendor,
  StandingInstructionSettings,
  getTxMetodePembayaran,
} from '../types/realisasi';
import { HonorEntry, SchoolProfile } from '../types/rkas';
import { MONTH_NAMES, MONTH_SHORT, formatRupiah } from '../utils/rkasMath';
import { makeCategoryBadgeClass } from '../utils/realisasiCalc';
import { exportRencanaTransaksiToExcel } from '../utils/exportExcel';
import { HonorRecipientsEditor } from './HonorRecipientsEditor';

interface EditRealisasiTransactionModalProps {
  transaction: RealisasiTransaction;
  vendors: RealisasiVendor[];
  jenisOptions: string[];
  honorEntries?: HonorEntry[];
  previousTransactions?: RealisasiTransaction[];
  tahunAnggaran?: number;
  saldoTunai?: number;
  saldoNonTunai?: number;
  school?: SchoolProfile;
  siSettings?: StandingInstructionSettings;
  onSave: (updated: RealisasiTransaction) => void;
  onClose: () => void;
}

export const EditRealisasiTransactionModal: React.FC<
  EditRealisasiTransactionModalProps
> = ({
  transaction,
  vendors,
  jenisOptions,
  honorEntries = [],
  previousTransactions = [],
  tahunAnggaran = 2027,
  saldoTunai,
  saldoNonTunai,
  school,
  siSettings,
  onSave,
  onClose,
}) => {
  const [tanggal, setTanggal] = useState(transaction.tanggal);
  const [bulan, setBulan] = useState(transaction.bulan);
  const [noBukti, setNoBukti] = useState(transaction.noBukti);
  const [jenisTransaksi, setJenisTransaksi] = useState(transaction.jenisTransaksi);
  const prevMetode = getTxMetodePembayaran(transaction);
  const [metodePembayaran, setMetodePembayaran] = useState<MetodePembayaran>(prevMetode);
  const [vendorId, setVendorId] = useState(transaction.vendorId || '');
  const [vendorNamaCustom, setVendorNamaCustom] = useState(
    transaction.vendorId && vendors.some((v) => v.id === transaction.vendorId)
      ? ''
      : transaction.vendorNama
  );
  const [namaBank, setNamaBank] = useState(transaction.namaBank || 'BJB');
  const [noRekeningPenerima, setNoRekeningPenerima] = useState(
    transaction.noRekeningPenerima || ''
  );
  const [nomorPo, setNomorPo] = useState(transaction.nomorPo || '');
  const [siplahVendorNama, setSiplahVendorNama] = useState(() => {
    if (transaction.siplahVendorNama?.trim()) return transaction.siplahVendorNama.trim();
    const m = (transaction.keterangan || '').match(
      /Pembelanjaan SIPLah\s*-\s*PO:\s*[^-|]+\s*-\s*([^|]+)/i
    );
    return m && m[1] ? m[1].trim() : '';
  });
  const [pph, setPph] = useState(String(transaction.pph || 0));
  const [ppn, setPpn] = useState(String(transaction.ppn || 0));
  const [keterangan, setKeterangan] = useState(transaction.keterangan || '');
  const [siKeterangan, setSiKeterangan] = useState(transaction.siKeterangan || '');
  const [items, setItems] = useState<RealisasiTransactionItem[]>(
    transaction.items.map((it) => ({ ...it }))
  );
  const [isHonorMode, setIsHonorMode] = useState<boolean>(
    Boolean(
      transaction.isHonorTransaction ||
        (transaction.honorRecipients && transaction.honorRecipients.length > 0)
    )
  );
  const [honorRecipients, setHonorRecipients] = useState<HonorRecipientEntry[]>(
    (transaction.honorRecipients || []).map((r) => ({ ...r }))
  );
  const [error, setError] = useState('');
  const [showPlanList, setShowPlanList] = useState<boolean>(true);
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);

  const allJenis = useMemo(
    () => Array.from(new Set([transaction.jenisTransaksi, ...jenisOptions])),
    [transaction.jenisTransaksi, jenisOptions]
  );

  const isSiplah = useMemo(
    () => jenisTransaksi.trim().toLowerCase().includes('siplah'),
    [jenisTransaksi]
  );

  const activeVendorName = useMemo(() => {
    const found = vendors.find((v) => v.id === vendorId);
    return found ? found.nama : vendorNamaCustom.trim();
  }, [vendors, vendorId, vendorNamaCustom]);

  // Auto-sync Nomor PO + Nama Vendor (SIPLah) into keterangan when editing a SIPLah transaction
  const lastAutoPrefix = useRef<string>('');
  const didMount = useRef(false);
  useEffect(() => {
    const vendorForKet = siplahVendorNama.trim() || activeVendorName;
    if (!didMount.current) {
      didMount.current = true;
      if (isSiplah && (nomorPo.trim() || vendorForKet)) {
        const parts: string[] = [];
        if (nomorPo.trim()) parts.push(`PO: ${nomorPo.trim()}`);
        if (vendorForKet) parts.push(vendorForKet);
        lastAutoPrefix.current = `Pembelanjaan SIPLah - ${parts.join(' - ')}`;
      }
      return;
    }

    if (!isSiplah) return;
    const parts: string[] = [];
    if (nomorPo.trim()) parts.push(`PO: ${nomorPo.trim()}`);
    if (vendorForKet) parts.push(vendorForKet);
    const nextPrefix = parts.length > 0 ? `Pembelanjaan SIPLah - ${parts.join(' - ')}` : '';
    const oldPrefix = lastAutoPrefix.current;

    if (nextPrefix !== oldPrefix) {
      setKeterangan((prev) => {
        const trimmed = prev.trim();
        let extra = trimmed;
        if (oldPrefix) {
          if (trimmed === oldPrefix) extra = '';
          else if (trimmed.startsWith(`${oldPrefix} | `)) {
            extra = trimmed.slice(oldPrefix.length + 3).trim();
          } else if (trimmed.startsWith(oldPrefix)) {
            extra = trimmed.slice(oldPrefix.length).replace(/^[\s\-|]+/, '').trim();
          }
        }
        if (!nextPrefix) return extra;
        return extra ? `${nextPrefix} | ${extra}` : nextPrefix;
      });
      lastAutoPrefix.current = nextPrefix;
    }
  }, [isSiplah, nomorPo, siplahVendorNama, activeVendorName]);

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
  const totalPph = isHonorMode && honorRecipients.length > 0
    ? honorRecipients.reduce((a, b) => a + Math.max(0, Math.round(Number(b.pph) || 0)), 0)
    : Math.max(0, Math.round(Number(pph) || 0));
  const totalPpn = isHonorMode && honorRecipients.length > 0
    ? honorRecipients.reduce((a, b) => a + Math.max(0, Math.round(Number(b.ppn) || 0)), 0)
    : Math.max(0, Math.round(Number(ppn) || 0));
  const totalNetto = Math.max(0, totalBruto - totalPph - totalPpn);

  const validHonorRecipientsPreview = useMemo(
    () =>
      isHonorMode
        ? honorRecipients.filter((r) => r.nama.trim() && (Number(r.jumlahBruto) || 0) > 0)
        : [],
    [isHonorMode, honorRecipients]
  );

  const handleExportPlanExcel = async () => {
    setExportingExcel(true);
    try {
      const displayVendor = isHonorMode
        ? `Daftar Penerima Honor (${validHonorRecipientsPreview.length} orang)`
        : activeVendorName || transaction.vendorNama || '-';
      await exportRencanaTransaksiToExcel({
        noBukti: noBukti.trim() || transaction.noBukti,
        tanggal: tanggal || transaction.tanggal,
        bulan: bulan || transaction.bulan,
        jenisTransaksi: jenisTransaksi.trim() || transaction.jenisTransaksi,
        metodePembayaran,
        vendorNama: displayVendor,
        namaBank: isHonorMode ? '' : namaBank.trim(),
        noRekeningPenerima: isHonorMode ? '' : noRekeningPenerima.trim(),
        nomorPo: isSiplah ? nomorPo.trim() : undefined,
        siplahVendorNama: isSiplah ? siplahVendorNama.trim() : undefined,
        keterangan: keterangan.trim(),
        siKeterangan: siKeterangan.trim(),
        pph: totalPph,
        ppn: totalPpn,
        isHonorMode,
        honorRecipients: isHonorMode ? validHonorRecipientsPreview : undefined,
        items,
        school,
        siSettings,
        tahunAnggaran,
      });
    } finally {
      setExportingExcel(false);
    }
  };

  const updateItem = (
    key: string,
    patch: Partial<Pick<RealisasiTransactionItem, 'jumlahRealisasi' | 'kategori'>>
  ) => {
    setItems((prev) =>
      prev.map((it) =>
        it.key === key
          ? {
              ...it,
              ...patch,
              jumlahRealisasi:
                patch.jumlahRealisasi !== undefined
                  ? Math.max(0, Math.round(Number(patch.jumlahRealisasi) || 0))
                  : it.jumlahRealisasi,
            }
          : it
      )
    );
  };

  const removeItem = (key: string) => {
    if (items.length <= 1) {
      setError('Minimal harus ada 1 item belanja dalam transaksi. Gunakan tombol Hapus di tabel riwayat untuk membatalkan seluruh transaksi.');
      return;
    }
    setItems((prev) => prev.filter((it) => it.key !== key));
    setError('');
  };

  const handleSave = () => {
    const cleanNoBukti = noBukti.trim();
    if (!cleanNoBukti) {
      setError('No. Bukti wajib diisi.');
      return;
    }

    const validRecipients = isHonorMode
      ? honorRecipients.filter((r) => r.nama.trim() && (Number(r.jumlahBruto) || 0) > 0)
      : [];

    if (isHonorMode && validRecipients.length === 0) {
      setError('Tambahkan minimal 1 penerima honor dengan nama dan nominal Bruto > Rp 0.');
      return;
    }

    const finalVendorNama = isHonorMode
      ? `Daftar Penerima Honor (${validRecipients.length} orang)`
      : activeVendorName;

    if (!finalVendorNama) {
      setError('Pilih vendor atau ketik nama vendor penerima.');
      return;
    }
    const cleanPo = nomorPo.trim();
    const cleanSiplahVendor = siplahVendorNama.trim();
    if (isSiplah && !cleanPo) {
      setError('Nomor PO wajib diisi untuk transaksi Pembelanjaan SIPLah.');
      return;
    }
    if (isSiplah && !cleanSiplahVendor) {
      setError('Nama Vendor wajib diisi di sebelah Nomor PO untuk Pembelanjaan SIPLah.');
      return;
    }
    const validItems = items.filter((it) => (Number(it.jumlahRealisasi) || 0) > 0);
    if (validItems.length === 0) {
      setError('Minimal satu item belanja harus memiliki nominal realisasi lebih besar dari Rp 0.');
      return;
    }

    let finalKeterangan = keterangan.trim();
    if (isSiplah) {
      const hasPo = finalKeterangan.toLowerCase().includes(cleanPo.toLowerCase());
      const hasVendor = finalKeterangan.toLowerCase().includes(cleanSiplahVendor.toLowerCase());
      if (!hasPo || !hasVendor) {
        const autoLine = `Pembelanjaan SIPLah - PO: ${cleanPo} - ${cleanSiplahVendor}`;
        finalKeterangan = finalKeterangan ? `${autoLine} | ${finalKeterangan}` : autoLine;
      }
    }

    const nextTotal = validItems.reduce((a, b) => a + (Number(b.jumlahRealisasi) || 0), 0);
    if (saldoTunai !== undefined && saldoNonTunai !== undefined) {
      const prevAmount = Number(transaction.totalRealisasi) || 0;
      const availableTunai = saldoTunai + (prevMetode === 'TUNAI' ? prevAmount : 0);
      const availableNonTunai = saldoNonTunai + (prevMetode === 'NON_TUNAI' ? prevAmount : 0);
      const selectedAvailable = metodePembayaran === 'TUNAI' ? availableTunai : availableNonTunai;
      if (selectedAvailable <= 0) {
        setError(
          `Saldo ${metodePembayaran === 'TUNAI' ? 'Kas Tunai' : 'Non Tunai'} Rp 0. Transaksi tidak dapat disimpan dengan metode ${metodePembayaran === 'TUNAI' ? 'Tunai' : 'Non Tunai'}.`
        );
        return;
      }
      if (nextTotal > selectedAvailable) {
        setError(
          `Total transaksi (${formatRupiah(nextTotal)}) melebihi saldo ${metodePembayaran === 'TUNAI' ? 'Kas Tunai' : 'Non Tunai'} yang tersedia (${formatRupiah(selectedAvailable)}).`
        );
        return;
      }
    }

    const pickedVendor = isHonorMode ? undefined : vendors.find((v) => v.id === vendorId);
    onSave({
      ...transaction,
      tanggal: tanggal || transaction.tanggal,
      bulan: bulan || transaction.bulan,
      noBukti: cleanNoBukti,
      jenisTransaksi: jenisTransaksi.trim() || transaction.jenisTransaksi,
      metodePembayaran,
      vendorId: pickedVendor?.id || '',
      vendorNama: finalVendorNama,
      namaBank: isHonorMode ? '' : namaBank.trim() || pickedVendor?.namaBank || 'BJB',
      noRekeningPenerima: isHonorMode ? '' : noRekeningPenerima.trim(),
      nomorPo: isSiplah ? cleanPo : undefined,
      siplahVendorNama: isSiplah ? cleanSiplahVendor : undefined,
      pph: isHonorMode
        ? validRecipients.reduce((a, b) => a + Math.max(0, Math.round(Number(b.pph) || 0)), 0)
        : totalPph,
      ppn: isHonorMode
        ? validRecipients.reduce((a, b) => a + Math.max(0, Math.round(Number(b.ppn) || 0)), 0)
        : totalPpn,
      keterangan: finalKeterangan,
      siKeterangan: siKeterangan.trim() || undefined,
      isHonorTransaction: isHonorMode || undefined,
      honorRecipients: isHonorMode ? validRecipients : undefined,
      items: validItems,
      totalRealisasi: nextTotal,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 bg-slate-50/70">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Edit Transaksi Realisasi
            </h3>
            <p className="text-[11px] text-slate-500">
              Perubahan No. Bukti otomatis menyesuaikan pengelompokan Standing Instruction dan saldo RKAS.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup edit transaksi"
            className="p-1.5 text-slate-500 hover:bg-slate-200/70 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Tanggal Transaksi
              </label>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Bulan Realisasi
              </label>
              <select
                value={bulan}
                onChange={(e) => setBulan(Number(e.target.value))}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
              >
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                No. Bukti / Kwitansi / Faktur *
              </label>
              <input
                type="text"
                value={noBukti}
                onChange={(e) => setNoBukti(e.target.value)}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Jenis Transaksi
              </label>
              <select
                value={jenisTransaksi}
                onChange={(e) => setJenisTransaksi(e.target.value)}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-medium"
              >
                {allJenis.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Metode Pembayaran
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['NON_TUNAI', 'TUNAI'] as const).map((m) => {
                  const prevAmount = Number(transaction.totalRealisasi) || 0;
                  const avail =
                    saldoTunai !== undefined && saldoNonTunai !== undefined
                      ? m === 'TUNAI'
                        ? saldoTunai + (prevMetode === 'TUNAI' ? prevAmount : 0)
                        : saldoNonTunai + (prevMetode === 'NON_TUNAI' ? prevAmount : 0)
                      : null;
                  const active = metodePembayaran === m;
                  const empty = avail !== null && avail <= 0;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMetodePembayaran(m);
                        setError('');
                      }}
                      className={`px-2.5 py-1.5 rounded-md border text-left transition-colors ${
                        active
                          ? m === 'TUNAI'
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                            : 'bg-blue-50 border-blue-500 text-blue-950'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-[11px] font-semibold leading-tight">
                        {m === 'TUNAI' ? 'Tunai' : 'Non Tunai'}
                      </div>
                      {avail !== null && (
                        <div
                          className={`text-[10px] font-mono-num leading-tight mt-0.5 ${
                            empty ? 'text-red-600 font-semibold' : 'text-slate-500'
                          }`}
                        >
                          Saldo: {formatRupiah(avail)}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="block text-[11px] font-medium text-slate-600">
                Vendor / Penyedia / Penerima *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <select
                  value={vendorId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setVendorId(nextId);
                    if (nextId) {
                      setVendorNamaCustom('');
                      const found = vendors.find((v) => v.id === nextId);
                      if (found) {
                        setNamaBank(found.namaBank || 'BJB');
                        setNoRekeningPenerima(found.rekening || '');
                      }
                    }
                  }}
                  className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                >
                  <option value="">-- Pilih Master Vendor --</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nama}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={vendorNamaCustom}
                  onChange={(e) => {
                    setVendorNamaCustom(e.target.value);
                    if (e.target.value) setVendorId('');
                  }}
                  placeholder="Atau ketik nama vendor..."
                  className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Nama Bank Penerima
              </label>
              <input
                type="text"
                value={namaBank}
                onChange={(e) => setNamaBank(e.target.value)}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                No. Rekening Penerima
              </label>
              <input
                type="text"
                value={noRekeningPenerima}
                onChange={(e) => setNoRekeningPenerima(e.target.value)}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                PPh (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={pph}
                onChange={(e) => setPph(e.target.value)}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num text-right"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                PPn (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={ppn}
                onChange={(e) => setPpn(e.target.value)}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num text-right"
              />
            </div>

            {isSiplah && (
              <div className="md:col-span-4 p-3 rounded-lg bg-blue-50/70 border border-blue-200 space-y-2">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-blue-950 mb-1">
                      Nomor PO (SIPLah) <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={nomorPo}
                      onChange={(e) => setNomorPo(e.target.value)}
                      placeholder="Contoh: PO-SIPLAH/2027/00123"
                      className={`w-full h-8 px-2.5 bg-white border rounded-md font-mono-num ${
                        !nomorPo.trim() ? 'border-amber-400' : 'border-blue-300'
                      }`}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-[11px] font-semibold text-blue-950">
                        Nama Vendor (SIPLah) <span className="text-red-600">*</span>
                      </label>
                      {activeVendorName &&
                        vendors.some((v) => v.nama === activeVendorName) &&
                        siplahVendorNama.trim() !== activeVendorName && (
                          <button
                            type="button"
                            onClick={() => setSiplahVendorNama(activeVendorName)}
                            className="text-[10px] font-medium text-blue-800 hover:underline"
                          >
                            Salin dari Penerima
                          </button>
                        )}
                    </div>
                    <select
                      value={siplahVendorNama}
                      onChange={(e) => setSiplahVendorNama(e.target.value)}
                      className={`w-full h-8 px-2.5 bg-white border rounded-md ${
                        !siplahVendorNama.trim() ? 'border-amber-400' : 'border-blue-300'
                      }`}
                    >
                      <option value="">
                        {vendors.length > 0
                          ? '-- Pilih Vendor Terdaftar --'
                          : '-- Belum ada vendor terdaftar --'}
                      </option>
                      {siplahVendorNama.trim() &&
                        !vendors.some((v) => v.nama === siplahVendorNama.trim()) && (
                          <option value={siplahVendorNama.trim()}>
                            {siplahVendorNama.trim()}
                          </option>
                        )}
                      {vendors.map((v) => (
                        <option key={v.id} value={v.nama}>
                          {v.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="text-[11px] text-blue-900/80 leading-snug">
                  Wajib diisi untuk Pembelanjaan SIPLah. Nomor PO dan Nama Vendor otomatis masuk ke{' '}
                  <strong>Keterangan / Catatan Belanja</strong> &amp; tabel Standing Instruction.
                </div>
              </div>
            )}

            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Keterangan / Catatan Belanja
              </label>
              <input
                type="text"
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Keterangan Khusus Baris SI (opsional)
              </label>
              <input
                type="text"
                value={siKeterangan}
                onChange={(e) => setSiKeterangan(e.target.value)}
                placeholder="Kosongkan = ikuti keterangan di atas"
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
              />
            </div>

            <div className="md:col-span-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-indigo-900 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isHonorMode}
                  onChange={(e) => setIsHonorMode(e.target.checked)}
                  className="rounded border-indigo-300 accent-indigo-700"
                />
                <span>Mode Transaksi Khusus Honor (Kode Kegiatan 07.12.) — Daftar Penerima per Orang di SI</span>
              </label>
            </div>
          </div>

          {isHonorMode && (
            <HonorRecipientsEditor
              recipients={honorRecipients}
              onChange={setHonorRecipients}
              honorEntries={honorEntries}
              previousTransactions={previousTransactions}
              bulan={bulan}
              tahunAnggaran={tahunAnggaran}
              defaultBank={namaBank || 'BJB'}
              targetItemTotal={totalBruto}
              onSyncItemsTotal={(newTotal) => {
                if (items.length === 1) {
                  updateItem(items[0].key, { jumlahRealisasi: newTotal });
                } else if (items.length > 1) {
                  const firstKey = items[0].key;
                  const othersTotal = items
                    .slice(1)
                    .reduce((a, b) => a + (Number(b.jumlahRealisasi) || 0), 0);
                  updateItem(firstKey, {
                    jumlahRealisasi: Math.max(0, newTotal - othersTotal),
                  });
                }
              }}
              compact
            />
          )}

          {/* Items Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="font-semibold text-slate-800">
                Rincian Item Belanja ({items.length} item)
              </span>
              <span className="font-mono-num text-[11px] text-slate-600">
                Bruto: <strong className="text-slate-900">{formatRupiah(totalBruto)}</strong> · Netto SI:{' '}
                <strong className="text-emerald-800">{formatRupiah(totalNetto)}</strong>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Bln</th>
                    <th className="px-3 py-2 text-left font-semibold">Uraian Barang</th>
                    <th className="px-3 py-2 text-left font-semibold min-w-[190px]">Kategori</th>
                    <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">
                      Rencana (Rp)
                    </th>
                    <th className="px-3 py-2 text-right font-semibold w-[160px]">
                      Realisasi (Rp)
                    </th>
                    <th className="px-2 py-2 text-center w-[44px]">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it) => (
                    <tr key={it.key} className="hover:bg-slate-50">
                      <td className="px-3 py-2 whitespace-nowrap font-medium text-slate-700">
                        {MONTH_SHORT[it.bulan - 1]}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-900">{it.namaBarang}</div>
                        <div className="text-[11px] text-slate-500">
                          <span className="font-mono-num text-blue-900">{it.kodeAnggaran}</span> ·{' '}
                          {it.uraianKegiatan}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={it.kategori}
                          onChange={(e) =>
                            updateItem(it.key, {
                              kategori: e.target.value as RealisasiKategori,
                            })
                          }
                          className={`h-7 px-2 text-[11px] font-medium rounded-md border w-full ${makeCategoryBadgeClass(
                            it.kategori
                          )}`}
                        >
                          {REALISASI_KATEGORI_LIST.map((kat) => (
                            <option key={kat} value={kat} className="bg-white text-slate-900">
                              {kat}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num text-slate-600 whitespace-nowrap">
                        {formatRupiah(it.jumlahRencana)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            min={0}
                            value={it.jumlahRealisasi}
                            onChange={(e) =>
                              updateItem(it.key, {
                                jumlahRealisasi: Number(e.target.value),
                              })
                            }
                            className="w-28 h-7 px-2 text-right font-mono-num text-xs bg-white border border-slate-300 rounded-md"
                          />
                          <button
                            type="button"
                            title="Samakan dengan rencana"
                            onClick={() =>
                              updateItem(it.key, { jumlahRealisasi: it.jumlahRencana })
                            }
                            className="p-1 text-slate-500 hover:text-blue-900"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeItem(it.key)}
                          title="Hapus item dari transaksi"
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Daftar Rencana Transaksi + Export Excel */}
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-md bg-blue-900/10 text-blue-900 flex items-center justify-center shrink-0">
                  <ClipboardList className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-semibold text-slate-900 leading-tight">
                    Daftar Rencana Transaksi ({items.length} baris)
                  </h4>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    Ringkasan rencana vs realisasi transaksi siap ekspor ke format Excel (.xlsx) rapi
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleExportPlanExcel}
                  disabled={exportingExcel || items.length === 0}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-[11px] font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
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
                  onClick={() => setShowPlanList((prev) => !prev)}
                  aria-expanded={showPlanList}
                  className="inline-flex items-center gap-1 h-8 px-2.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors"
                >
                  {showPlanList ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Sembunyikan</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Tampilkan</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {showPlanList && (
              <div className="p-3 space-y-3">
                {/* Summary Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="px-3 py-2 rounded-md border border-slate-200 bg-slate-50/70">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Total Rencana
                    </div>
                    <div className="text-xs font-bold font-mono-num text-slate-900 mt-0.5">
                      {formatRupiah(totalRencana)}
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-md border border-blue-200 bg-blue-50/50">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                      Realisasi (Bruto)
                    </div>
                    <div className="text-xs font-bold font-mono-num text-blue-950 mt-0.5">
                      {formatRupiah(totalBruto)}
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-md border border-amber-200 bg-amber-50/50">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                      Selisih (Rencana - Real)
                    </div>
                    <div
                      className={`text-xs font-bold font-mono-num mt-0.5 ${
                        totalSelisih < 0 ? 'text-red-700' : 'text-slate-900'
                      }`}
                    >
                      {formatRupiah(totalSelisih)}
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-md border border-emerald-200 bg-emerald-50/50">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                      Netto SI · Serapan
                    </div>
                    <div className="text-xs font-bold font-mono-num text-emerald-950 mt-0.5 flex items-baseline justify-between gap-1">
                      <span>{formatRupiah(totalNetto)}</span>
                      <span className="text-[10px] font-semibold text-emerald-700">
                        {persenSerapan.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Structured Plan Table */}
                <div className="border border-slate-200 rounded-md overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead className="bg-slate-800 text-white">
                      <tr>
                        <th className="px-2 py-2 text-center font-semibold w-8">No</th>
                        <th className="px-2 py-2 text-center font-semibold w-12">Bln</th>
                        <th className="px-2.5 py-2 text-left font-semibold min-w-[160px]">
                          Kode / Kegiatan
                        </th>
                        <th className="px-2.5 py-2 text-left font-semibold min-w-[190px]">
                          Uraian Barang / Jasa
                        </th>
                        <th className="px-2 py-2 text-center font-semibold whitespace-nowrap">
                          Vol / Sat
                        </th>
                        <th className="px-2 py-2 text-left font-semibold whitespace-nowrap">
                          Kategori
                        </th>
                        <th className="px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                          Rencana (Rp)
                        </th>
                        <th className="px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                          Realisasi (Rp)
                        </th>
                        <th className="px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                          Selisih (Rp)
                        </th>
                        <th className="px-2 py-2 text-center font-semibold w-20">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.map((it, idx) => {
                        const rencana = Number(it.jumlahRencana) || 0;
                        const real = Number(it.jumlahRealisasi) || 0;
                        const selisih = rencana - real;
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
                            key={`plan-${it.key}`}
                            className={idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}
                          >
                            <td className="px-2 py-1.5 text-center font-mono-num text-slate-500 align-top">
                              {idx + 1}
                            </td>
                            <td className="px-2 py-1.5 text-center font-medium text-slate-700 whitespace-nowrap align-top">
                              {MONTH_SHORT[(it.bulan || 1) - 1] || '-'}
                            </td>
                            <td className="px-2.5 py-1.5 align-top">
                              <div className="font-mono-num text-[10px] text-blue-900 leading-snug">
                                {it.kodeAnggaran || it.kodeRekening}
                              </div>
                              <div className="text-[10.5px] text-slate-600 leading-snug">
                                {it.uraianKegiatan || '-'}
                              </div>
                            </td>
                            <td className="px-2.5 py-1.5 align-top">
                              <div className="font-medium text-slate-900 leading-snug">
                                {it.namaBarang}
                              </div>
                              {it.uraianCustom && (
                                <div className="text-[10px] text-slate-500 leading-snug">
                                  {it.uraianCustom}
                                </div>
                              )}
                            </td>
                            <td className="px-2 py-1.5 text-center whitespace-nowrap text-slate-700 align-top">
                              {it.volRencana > 0
                                ? `${it.volRencana.toLocaleString('id-ID')} ${it.sat || ''}`.trim()
                                : it.sat || '-'}
                            </td>
                            <td className="px-2 py-1.5 text-slate-700 whitespace-nowrap align-top">
                              {it.kategori}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono-num text-slate-700 whitespace-nowrap align-top">
                              {formatRupiah(rencana)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap align-top">
                              {formatRupiah(real)}
                            </td>
                            <td
                              className={`px-2.5 py-1.5 text-right font-mono-num whitespace-nowrap align-top ${
                                selisih < 0 ? 'text-red-700 font-semibold' : 'text-slate-600'
                              }`}
                            >
                              {formatRupiah(selisih)}
                            </td>
                            <td className="px-2 py-1.5 text-center align-top">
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
                        <td colSpan={6} className="px-2.5 py-2 text-right uppercase text-[10.5px]">
                          Total Rencana Transaksi ({items.length} item)
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono-num whitespace-nowrap">
                          {formatRupiah(totalRencana)}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono-num whitespace-nowrap">
                          {formatRupiah(totalBruto)}
                        </td>
                        <td
                          className={`px-2.5 py-2 text-right font-mono-num whitespace-nowrap ${
                            totalSelisih < 0 ? 'text-red-700' : 'text-slate-900'
                          }`}
                        >
                          {formatRupiah(totalSelisih)}
                        </td>
                        <td className="px-2 py-2 text-center font-mono-num text-[10.5px] text-blue-900">
                          {persenSerapan.toFixed(1)}%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Optional Honor Recipients preview */}
                {isHonorMode && validHonorRecipientsPreview.length > 0 && (
                  <div className="border border-indigo-200 rounded-md overflow-hidden">
                    <div className="px-3 py-1.5 bg-indigo-50 border-b border-indigo-200 text-[11px] font-semibold text-indigo-950">
                      Daftar Penerima Honor ({validHonorRecipientsPreview.length} orang — ikut diekspor di Sheet ke-2 Excel)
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
                          {validHonorRecipientsPreview.map((rec, i) => {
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
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-slate-600 font-mono-num">
            Total Realisasi: <strong className="text-slate-900">{formatRupiah(totalBruto)}</strong>
            {(totalPph > 0 || totalPpn > 0) && (
              <span className="ml-2">
                · Netto SI: <strong className="text-emerald-800">{formatRupiah(totalNetto)}</strong>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 h-8 px-4 text-xs font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Perubahan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
