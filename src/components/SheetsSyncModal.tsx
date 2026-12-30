import React, { useEffect, useState } from 'react';
import {
  Check,
  CloudDownload,
  CloudUpload,
  Copy,
  ExternalLink,
  Link2,
  Sheet,
  Unlink,
  X,
} from 'lucide-react';
import { GasSyncConfig } from '../services/localDb';
import { APPS_SCRIPT_TEMPLATE } from '../services/sheetsGas';

interface SheetsSyncModalProps {
  open: boolean;
  onClose: () => void;
  gasConfig: GasSyncConfig | null;
  onConnect: (rawUrl: string) => Promise<{ ok: boolean; message: string }>;
  onDisconnect: () => Promise<void>;
  onPushAll: (
    onProgress?: (tabName: string, current: number, total: number) => void
  ) => Promise<{ ok: boolean; message: string }>;
  onPullAll: () => Promise<{ ok: boolean; message: string }>;
}

export const SheetsSyncModal: React.FC<SheetsSyncModalProps> = ({
  open,
  onClose,
  gasConfig,
  onConnect,
  onDisconnect,
  onPushAll,
  onPullAll,
}) => {
  const [urlInput, setUrlInput] = useState(gasConfig?.webAppUrl || '');
  const [busy, setBusy] = useState<'connect' | 'push' | 'pull' | 'disconnect' | null>(null);
  const [progressText, setProgressText] = useState<string>('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [showScript, setShowScript] = useState(!gasConfig?.webAppUrl);
  const [copied, setCopied] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'push' | 'pull' | 'disconnect' | null>(null);

  useEffect(() => {
    if (open) {
      setUrlInput(gasConfig?.webAppUrl || '');
      setNotice(null);
      setProgressText('');
      setConfirmAction(null);
      setShowScript(!gasConfig?.webAppUrl);
    }
  }, [open, gasConfig?.webAppUrl]);

  if (!open) return null;

  const handleConnect = async () => {
    setBusy('connect');
    setNotice(null);
    const res = await onConnect(urlInput);
    setNotice({ ok: res.ok, text: res.message });
    setBusy(null);
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setNotice({
        ok: false,
        text: 'Gagal menyalin otomatis. Silakan blok teks kode lalu tekan Ctrl+C.',
      });
    }
  };

  const executeConfirmed = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (!action) return;

    setBusy(action);
    setNotice(null);
    setProgressText('');

    try {
      if (action === 'push') {
        const res = await onPushAll((tabName, current, total) => {
          setProgressText(`Mengirim tab ${tabName} (${current}/${total})...`);
        });
        setNotice({ ok: res.ok, text: res.message });
      } else if (action === 'pull') {
        setProgressText('Mengambil data terbaru dari Google Sheets...');
        const res = await onPullAll();
        setNotice({ ok: res.ok, text: res.message });
      } else if (action === 'disconnect') {
        await onDisconnect();
        setUrlInput('');
        setNotice({ ok: true, text: 'Koneksi Google Sheets dilepas. Data lokal tetap aman.' });
      }
    } finally {
      setBusy(null);
      setProgressText('');
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-sync-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] bg-white border border-slate-200 rounded-xl shadow-lg flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <Sheet className="w-5 h-5 text-emerald-700 shrink-0" />
            <div>
              <h2 id="sheets-sync-title" className="text-sm font-bold text-slate-900">
                Sinkronisasi Google Sheets (Tanpa Login & Tanpa Firebase)
              </h2>
              <p className="text-[11px] text-slate-500">
                Data utama selalu tersimpan otomatis di browser Anda. Hubungkan URL Apps Script jika ingin sinkron ke Google Spreadsheet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy !== null}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {notice && (
            <div
              className={`px-4 py-2.5 text-xs rounded-lg border ${
                notice.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {notice.text}
            </div>
          )}

          {progressText && (
            <div className="px-4 py-2.5 text-xs rounded-lg border bg-blue-50 border-blue-200 text-blue-900">
              {progressText}
            </div>
          )}

          {/* Connected status card */}
          {gasConfig?.webAppUrl && (
            <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-emerald-900 truncate">
                    Terhubung ke: {gasConfig.sheetTitle || 'Google Sheets'}
                  </div>
                  <div className="text-[11px] text-emerald-800 truncate mt-0.5">
                    {gasConfig.webAppUrl}
                  </div>
                  {gasConfig.lastSyncedAt && (
                    <div className="text-[11px] text-emerald-700 mt-1">
                      Sinkron terakhir: {new Date(gasConfig.lastSyncedAt).toLocaleString('id-ID')}
                    </div>
                  )}
                </div>
                {gasConfig.sheetUrl && (
                  <a
                    href={gasConfig.sheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 shrink-0"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Buka Sheet</span>
                  </a>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setConfirmAction('push')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>{busy === 'push' ? 'Mengirim...' : 'Kirim Semua ke Sheets'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setConfirmAction('pull')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  <CloudDownload className="w-3.5 h-3.5" />
                  <span>{busy === 'pull' ? 'Mengambil...' : 'Tarik dari Sheets'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setConfirmAction('disconnect')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50 ml-auto"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>Putuskan</span>
                </button>
              </div>
            </div>
          )}

          {/* Inline Confirmation Box */}
          {confirmAction && (
            <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl space-y-3">
              <div className="text-xs font-semibold text-amber-950">
                {confirmAction === 'push'
                  ? 'Timpa isi Google Sheets dengan data aplikasi saat ini?'
                  : confirmAction === 'pull'
                  ? 'Ganti data aplikasi saat ini dengan isi terbaru dari Google Sheets?'
                  : 'Putuskan koneksi URL Google Apps Script?'}
              </div>
              <p className="text-[11px] text-amber-900 leading-relaxed">
                {confirmAction === 'push'
                  ? 'Seluruh 13 tab di spreadsheet tujuan akan diperbarui sesuai data RKAS, honor, ulangan harian, master referensi, Rapor Pendidikan, dan Realisasi Anggaran saat ini (maks. 100.000 baris per tab).'
                  : confirmAction === 'pull'
                  ? 'Data lokal di browser ini akan diganti dengan isi dari spreadsheet yang terhubung.'
                  : 'File Google Sheets dan data lokal Anda di browser tidak akan dihapus.'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={executeConfirmed}
                  className={`px-3.5 py-1.5 text-xs font-semibold text-white rounded-lg ${
                    confirmAction === 'disconnect'
                      ? 'bg-red-700 hover:bg-red-800'
                      : 'bg-blue-900 hover:bg-blue-800'
                  }`}
                >
                  Ya, Lanjutkan
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
              </div>
            </div>
          )}

          {/* URL Input */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              URL Web App Google Apps Script
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="flex-1 h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              />
              <button
                type="button"
                disabled={busy !== null || !urlInput.trim()}
                onClick={handleConnect}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 shrink-0"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{busy === 'connect' ? 'Memeriksa...' : 'Tes & Hubungkan'}</span>
              </button>
            </div>
          </div>

          {/* Setup Guide & Script */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowScript((prev) => !prev)}
              className="w-full px-4 py-3 bg-slate-50 text-left flex items-center justify-between text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <span>Panduan & Kode Apps Script (1x Pasang di Google Sheets)</span>
              <span className="text-[11px] font-medium text-blue-900">
                {showScript ? 'Sembunyikan' : 'Tampilkan'}
              </span>
            </button>

            {showScript && (
              <div className="p-4 space-y-3 bg-white border-t border-slate-200">
                <ol className="list-decimal list-inside text-xs text-slate-700 space-y-1 leading-relaxed">
                  <li>Buat atau buka Google Spreadsheet baru di browser Anda.</li>
                  <li>Klik menu <strong>Ekstensi → Apps Script</strong>, hapus isi lama, lalu tempel kode di bawah.</li>
                  <li>Klik <strong>Deploy → Deployment baru</strong> (atau <strong>Kelola deployment → ikon pensil → Versi baru</strong> jika memperbarui script lama), pilih <strong>Aplikasi web</strong>.</li>
                  <li>Atur <strong>Jalankan sebagai: Saya</strong> &amp; <strong>Yang memiliki akses: Siapa saja</strong>, lalu salin URL <code>.../exec</code> ke kolom di atas.</li>
                </ol>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] font-medium text-slate-500">
                    Versi Skema <strong>v3</strong>: mendukung 13 tab (termasuk 4 tab Realisasi Anggaran) &amp; format teks otomatis agar kode program (<code>02.03.</code>) tidak berubah jadi tanggal.
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin Kode</span>
                      </>
                    )}
                  </button>
                </div>

                <pre className="p-3 bg-slate-900 text-slate-100 text-[11px] leading-relaxed rounded-lg overflow-x-auto max-h-56 font-mono">
                  {APPS_SCRIPT_TEMPLATE}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
