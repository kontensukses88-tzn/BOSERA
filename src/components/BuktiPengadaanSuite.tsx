import React, { useMemo, useRef } from 'react';
import { ImagePlus, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import {
  BuktiPengadaanOverride,
  DaftarHadirPesertaEntry,
  DaftarHadirTemplate,
  DokumenPerencanaanOverride,
  isHonorOrUpahTransaction,
  isKonsumsiTransaction,
  isNotulenRapatTransaction,
  isUpahKerjaTransaction,
  RealisasiTransaction,
  RealisasiVendor,
  StandingInstructionSettings,
} from '../types/realisasi';
import { HonorEntry, SchoolProfile } from '../types/rkas';
import {
  formatAngkaId,
  formatTanggalIndo,
  getPartsTanggalIndo,
  terbilangRupiah,
} from '../utils/terbilang';
import { DokumenPerencanaanPrintBody } from './DokumenPerencanaanSheet';
import {
  buildDefaultDaftarHadirPeserta,
  DocDaftarHadirRapat,
  DocFotoKegiatan,
  DocNotulenRapat,
  DocUndanganRapat,
  KonsumsiDocEditorPanel,
  resolveKonsumsiDocData,
} from './dokumen/DokumenKonsumsiPages';

const MONTH_NAMES_HONOR = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function renderUnitWrap(unit: string): React.ReactNode {
  const parts = (unit || '').split('/');
  if (parts.length <= 1) return unit;
  return parts.map((part, idx) => (
    <React.Fragment key={idx}>
      {idx > 0 && (
        <>
          /<wbr />
        </>
      )}
      {part}
    </React.Fragment>
  ));
}

export type BuktiPengadaanDocId =
  | 'ALL'
  | 'SP'
  | 'BAST'
  | 'GAMBAR_BAST'
  | 'SHP'
  | 'PROFORMA'
  | 'INVOICE'
  | 'KUITANSI'
  | 'PERENCANAAN'
  | 'DAFTAR_HONOR'
  | 'UNDANGAN_RAPAT'
  | 'DAFTAR_HADIR'
  | 'NOTULEN_RAPAT'
  | 'FOTO_KEGIATAN';

interface SuiteProps {
  activeDoc: BuktiPengadaanDocId;
  transaction: RealisasiTransaction;
  school: SchoolProfile;
  vendor?: RealisasiVendor;
  siSettings: StandingInstructionSettings;
  honorEntries?: HonorEntry[];
  isSiplahMode?: boolean;
  override?: BuktiPengadaanOverride;
  perencanaanOverride?: DokumenPerencanaanOverride;
  daftarHadirTemplates?: DaftarHadirTemplate[];
  onSaveDaftarHadirTemplate?: (nama: string, peserta: DaftarHadirPesertaEntry[]) => void;
  onDeleteDaftarHadirTemplate?: (id: string) => void;
  showEditor: boolean;
  onToggleEditor: () => void;
  onChangeOverride: (next: BuktiPengadaanOverride) => void;
  onResetOverride: () => void;
}

interface ComputedLineItem {
  key: string;
  no: number;
  nama: string;
  qty: number;
  qtyRusak: number;
  qtyBaik: number;
  satuan: string;
  hargaSatuan: number; // harga sebelum PPN (atau termasuk pajak jika PPN=0)
  ppnPerItem: number;
  dppPphPerItem: number;
  hargaTermasukPajak: number;
  totalSebelumPpn: number;
  totalPpn: number;
  totalTermasukPajak: number;
}

interface ResolvedBuktiData {
  mitraNama: string;
  mitraPerusahaan: string;
  mitraNpwp: string;
  mitraUrl: string;
  paketPesanan: string;
  nomorSp: string;
  kodeTransaksi: string;
  tanggalSp: string;
  tanggalSpFormatted: string;
  tanggalSpHari: string;
  tanggalNegosiasi: string;
  waktuPengerjaanHari: number;
  waktuPengirimanHari: number;
  tanggalBast: string;
  tanggalBastFormatted: string;
  tanggalBastParts: ReturnType<typeof getPartsTanggalIndo>;
  tanggalBayar: string;
  tanggalBayarFormatted: string;
  tanggalVerifikasi: string;
  tanggalVerifikasiFormatted: string;
  bayarSebelum: string;
  virtualAccount: string;
  metodePengiriman: string;
  catatanPenjual: string;
  penyediaNama: string;
  penyediaAlamat: string;
  penyediaKontak: string;
  penyediaNpwp: string;
  penyediaPenandatangan: string;
  penyediaJabatan: string;
  satdikPerwakilan: string;
  satdikNama: string;
  satdikAlamat: string;
  satdikNpsn: string;
  satdikKontak: string;
  satdikNpwp: string;
  pemeriksaNama: string;
  pemeriksaNip: string;
  bendaharaNama: string;
  bendaharaNip: string;
  kota: string;
  sumberDana: string;
  tahun: number;
  nomorBast: string;
  nomorShp: string;
  nomorProforma: string;
  nomorInvoice: string;
  nomorKuitansi: string;
  lines: ComputedLineItem[];
  totalSebelumPpn: number;
  dppNilaiLainBarang: number;
  totalPpnBarang: number;
  biayaPengiriman: number;
  dppNilaiLainOngkir: number;
  totalPpnOngkir: number;
  totalPpn: number;
  grandTotal: number;
  dppPphBarang: number;
  pphBarang: number;
  dppPphOngkir: number;
  pphOngkir: number;
  totalPph: number;
  tarifPph22Persen: number;
  aktifkanPpn: boolean;
  gambarBastDataUrls: string[];
}

function addDaysIso(iso: string, days: number): string {
  const m = (iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso || new Date().toISOString().slice(0, 10);
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return iso;
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function buildTxCode(tx: RealisasiTransaction): string {
  const digits = (tx.noBukti || tx.id || '').replace(/\D+/g, '');
  if (digits.length >= 6) return digits.slice(-7);
  let hash = 0;
  const s = tx.id || tx.noBukti || '1000001';
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) % 9000000;
  return String(1000000 + Math.abs(hash));
}

function formatRpDot(n: number): string {
  return `Rp. ${formatAngkaId(n)}`;
}

function resolveBuktiData(
  tx: RealisasiTransaction,
  school: SchoolProfile,
  vendor: RealisasiVendor | undefined,
  siSettings: StandingInstructionSettings,
  override: BuktiPengadaanOverride | undefined
): ResolvedBuktiData {
  const tahun =
    Number((tx.tanggal || '').slice(0, 4)) || school.tahun_anggaran || new Date().getFullYear();
  const nomorSp = (override?.nomorSp ?? (tx.nomorPo || tx.noBukti || `PO-${tahun}`)).trim();
  const kodeTransaksi = (override?.kodeTransaksi ?? buildTxCode(tx)).trim();

  const tanggalSp = (override?.tanggalSp ?? (tx.tanggal || new Date().toISOString().slice(0, 10))).trim();
  const waktuPengerjaanHari = Math.max(0, Number(override?.waktuPengerjaanHari ?? 3) || 3);
  const waktuPengirimanHari = Math.max(0, Number(override?.waktuPengirimanHari ?? 1) || 1);
  const tanggalBast = (override?.tanggalBast ?? addDaysIso(tanggalSp, waktuPengerjaanHari)).trim();
  const tanggalBayar = (override?.tanggalBayar ?? addDaysIso(tanggalBast, 1)).trim();
  const tanggalVerifikasi = (override?.tanggalVerifikasi ?? tanggalBayar).trim();
  const bayarSebelum = (override?.bayarSebelum ?? formatTanggalIndo(addDaysIso(tanggalBast, 90))).trim();

  const mitraNama = (override?.mitraNama ?? 'SIPLah Toko Ladang').trim();
  const mitraPerusahaan = (override?.mitraPerusahaan ?? '(PT. Ladang Karya Husada)').trim();
  const mitraNpwp = (override?.mitraNpwp ?? '031133861615000').trim();
  const mitraUrl = (override?.mitraUrl ?? 'siplah.tokoladang.co.id').trim();

  const paketPesanan = (
    override?.paketPesanan ?? `Pengadaan Barang/Jasa`
  ).trim();

  const uniqueSources = Array.from(
    new Set(tx.items.map((it) => (it.sumberDana || '').trim()).filter(Boolean))
  );
  const sumberDana = (
    override?.sumberDana ?? (uniqueSources.join(' / ') || 'BOSP Reguler')
  ).trim();

  const uniqueActivities = Array.from(
    new Set(tx.items.map((it) => (it.uraianKegiatan || it.kategori || '').trim()).filter(Boolean))
  );
  const catatanPenjual = (
    override?.catatanPenjual ?? (tx.keterangan || uniqueActivities.slice(0, 2).join(', ') || '-')
  ).trim();

  const kota = (
    override?.kota ??
    (siSettings.kabupaten
      ? siSettings.kabupaten.toLowerCase().startsWith('kab')
        ? siSettings.kabupaten
        : `Kab. ${siSettings.kabupaten}`
      : school.kecamatan || '')
  ).trim();

  const satdikPerwakilan = (
    override?.satdikPerwakilan ?? (siSettings.kepsekNama || school.nama_kepsek || '-')
  ).trim();
  const satdikAlamat = (override?.satdikAlamat ?? (siSettings.alamatSekolah || '-')).trim();
  const satdikKontak = (override?.satdikKontak ?? (siSettings.kepsekNoHp || '-')).trim();
  const satdikNpwp = (override?.satdikNpwp ?? '-').trim();
  const pemeriksaNama = (override?.pemeriksaNama ?? satdikPerwakilan).trim();
  const pemeriksaNip = (
    override?.pemeriksaNip ?? (siSettings.kepsekNip || school.nip_kepsek || '-')
  ).trim();

  const penyediaNama = (override?.penyediaNama ?? (vendor?.nama || tx.vendorNama || '-')).trim();
  const penyediaAlamat = (override?.penyediaAlamat ?? (vendor?.alamat || '-')).trim();
  const penyediaKontak = (override?.penyediaKontak ?? (vendor?.kontak || '-')).trim();
  const penyediaNpwp = (override?.penyediaNpwp ?? (vendor?.npwp || '-')).trim();
  const penyediaPenandatangan = (override?.penyediaPenandatangan ?? penyediaNama).trim();
  const penyediaJabatan = (override?.penyediaJabatan ?? 'Direktur / Pemilik').trim();

  const aktifkanPpn = Boolean(override?.aktifkanPpn);
  const tarifPph22Persen =
    typeof override?.tarifPph22Persen === 'number' && Number.isFinite(override.tarifPph22Persen)
      ? Math.max(0, override.tarifPph22Persen)
      : 0.5;
  const biayaPengiriman = Math.max(0, Math.round(Number(override?.biayaPengiriman) || 0));

  const lines: ComputedLineItem[] = tx.items.map((it, idx) => {
    const qtyRaw = Number(it.volRencana) || 0;
    const hargaRaw = Number(it.hargaSatuan) || 0;
    const totalLine = Math.round(Number(it.jumlahRealisasi) || 0);
    const qty = qtyRaw > 0 ? qtyRaw : 1;
    const hargaUnitGross =
      hargaRaw > 0 && Math.abs(Math.round(hargaRaw * qty) - totalLine) <= 5
        ? Math.round(hargaRaw)
        : Math.round(totalLine / qty);

    let hargaSebelumPpn = hargaUnitGross;
    let ppnPerItem = 0;
    if (aktifkanPpn) {
      // PMK No. 131 Tahun 2024: tarif efektif PPN 12% atas DPP Nilai Lain (11/12) = 11%
      hargaSebelumPpn = Math.round(hargaUnitGross / 1.11);
      ppnPerItem = hargaUnitGross - hargaSebelumPpn;
    }

    const totalSebelumPpnLine = aktifkanPpn
      ? hargaSebelumPpn * qty
      : totalLine;
    const totalPpnLine = aktifkanPpn ? totalLine - totalSebelumPpnLine : 0;

    const qtyRusak = Math.min(
      qty,
      Math.max(0, Math.floor(Number(override?.itemRusak?.[it.key]) || 0))
    );
    const qtyBaik = Math.max(0, qty - qtyRusak);

    return {
      key: it.key,
      no: idx + 1,
      nama: (it.uraianCustom || it.namaBarang || '-').trim(),
      qty,
      qtyRusak,
      qtyBaik,
      satuan: (it.sat || 'PCS').trim().toUpperCase(),
      hargaSatuan: hargaSebelumPpn,
      ppnPerItem,
      dppPphPerItem: hargaSebelumPpn,
      hargaTermasukPajak: hargaUnitGross,
      totalSebelumPpn: totalSebelumPpnLine,
      totalPpn: totalPpnLine,
      totalTermasukPajak: aktifkanPpn ? totalLine : totalSebelumPpnLine,
    };
  });

  const totalSebelumPpn = lines.reduce((s, l) => s + l.totalSebelumPpn, 0);
  const totalPpnBarang = lines.reduce((s, l) => s + l.totalPpn, 0);
  const dppNilaiLainBarang = aktifkanPpn ? Math.round((totalSebelumPpn * 11) / 12) : 0;
  const dppNilaiLainOngkir =
    aktifkanPpn && biayaPengiriman > 0 ? Math.round((biayaPengiriman * 11) / 12) : 0;
  const totalPpnOngkir =
    aktifkanPpn && biayaPengiriman > 0 ? Math.round(dppNilaiLainOngkir * 0.12) : 0;
  const totalPpn = totalPpnBarang + totalPpnOngkir;
  const grandTotal = totalSebelumPpn + totalPpnBarang + biayaPengiriman + totalPpnOngkir;

  const dppPphBarang = totalSebelumPpn;
  const pphBarang = Math.round((dppPphBarang * tarifPph22Persen) / 100);
  const dppPphOngkir = biayaPengiriman;
  const pphOngkir = Math.round((dppPphOngkir * tarifPph22Persen) / 100);
  const totalPph = pphBarang + pphOngkir;

  const spParts = getPartsTanggalIndo(tanggalSp);
  const bastParts = getPartsTanggalIndo(tanggalBast);

  return {
    mitraNama,
    mitraPerusahaan,
    mitraNpwp,
    mitraUrl,
    paketPesanan,
    nomorSp,
    kodeTransaksi,
    tanggalSp,
    tanggalSpFormatted: formatTanggalIndo(tanggalSp),
    tanggalSpHari: spParts.hari,
    tanggalNegosiasi: (override?.tanggalNegosiasi ?? '-').trim() || '-',
    waktuPengerjaanHari,
    waktuPengirimanHari,
    tanggalBast,
    tanggalBastFormatted: formatTanggalIndo(tanggalBast),
    tanggalBastParts: bastParts,
    tanggalBayar,
    tanggalBayarFormatted: formatTanggalIndo(tanggalBayar),
    tanggalVerifikasi,
    tanggalVerifikasiFormatted: formatTanggalIndo(tanggalVerifikasi),
    bayarSebelum,
    virtualAccount: (
      override?.virtualAccount ??
      (vendor?.rekening || tx.noRekeningPenerima || `98889919${kodeTransaksi}`)
    ).trim(),
    metodePengiriman: (override?.metodePengiriman ?? 'Kurir Toko').trim(),
    catatanPenjual,
    penyediaNama,
    penyediaAlamat,
    penyediaKontak,
    penyediaNpwp,
    penyediaPenandatangan,
    penyediaJabatan,
    satdikPerwakilan,
    satdikNama: (siSettings.namaSekolah || school.nama_sekolah || '-').trim(),
    satdikAlamat,
    satdikNpsn: (school.npsn || '-').trim(),
    satdikKontak,
    satdikNpwp,
    pemeriksaNama,
    pemeriksaNip,
    bendaharaNama: (siSettings.bendaharaNama || school.nama_bendahara || '-').trim(),
    bendaharaNip: (siSettings.bendaharaNip || school.nip_bendahara || '-').trim(),
    kota,
    sumberDana,
    tahun,
    nomorBast: (override?.nomorBast ?? `${kodeTransaksi}/BAST/${nomorSp}`).trim(),
    nomorShp: (override?.nomorShp ?? `${kodeTransaksi}/SHP/${nomorSp}`).trim(),
    nomorProforma: (override?.nomorProforma ?? `${kodeTransaksi}/INV/${nomorSp}/PROFORMA`).trim(),
    nomorInvoice: (override?.nomorInvoice ?? `${kodeTransaksi}/INV/${nomorSp}`).trim(),
    nomorKuitansi: (override?.nomorKuitansi ?? `${kodeTransaksi}/KUITANSI/${nomorSp}`).trim(),
    lines,
    totalSebelumPpn,
    dppNilaiLainBarang,
    totalPpnBarang,
    biayaPengiriman,
    dppNilaiLainOngkir,
    totalPpnOngkir,
    totalPpn,
    grandTotal,
    dppPphBarang,
    pphBarang,
    dppPphOngkir,
    pphOngkir,
    totalPph,
    tarifPph22Persen,
    aktifkanPpn,
    gambarBastDataUrls: override?.gambarBastDataUrls || [],
  };
}

/* ------------------------------------------------------------------ */
/* 1. SURAT PESANAN (SP)                                              */
/* ------------------------------------------------------------------ */
const DocSuratPesanan: React.FC<{ data: ResolvedBuktiData }> = ({ data }) => (
  <section className="doc-sheet doc-sheet-portrait bg-white text-black font-sans text-[8.8pt] leading-[1.35]">
    {/* Header Box */}
    <table className="w-full border-collapse table-fixed border border-slate-400">
      <tbody>
        <tr>
          <td className="w-1/2 border border-slate-400 p-2.5 align-middle">
            <div className="text-[14pt] font-bold tracking-tight text-black">
              SURAT PESANAN (SP)
            </div>
          </td>
          <td className="w-1/2 border border-slate-400 p-2.5 align-top">
            <div className="text-[8.2pt] text-slate-700">Nama Satuan Pendidikan:</div>
            <div className="text-[9.5pt] font-bold uppercase text-black">{data.satdikNama}</div>
          </td>
        </tr>
        <tr>
          <td rowSpan={2} className="border border-slate-400 p-2.5 align-top">
            <div className="text-[8.2pt] text-slate-700">Paket Pesanan:</div>
            <div className="text-[8.8pt] font-medium">{data.paketPesanan}</div>
          </td>
          <td className="border border-slate-400 p-2.5 align-top space-y-0.5">
            <div>
              Nomor SP: <strong>{data.nomorSp}</strong>
            </div>
            <div>
              Tanggal SP: <strong>{data.tanggalSpFormatted}</strong>
            </div>
            <div>
              Sumber Dana: <strong>{data.sumberDana}</strong>
            </div>
          </td>
        </tr>
        <tr>
          <td className="border border-slate-400 px-2.5 py-1.5 align-top">
            Tanggal Negosiasi: <strong>{data.tanggalNegosiasi}</strong>
          </td>
        </tr>
        <tr>
          <td colSpan={2} className="border border-slate-400 px-2.5 py-2 space-y-0.5">
            <div>
              WAKTU PENGERJAAN PESANAN : <strong>{data.waktuPengerjaanHari} Hari</strong>
            </div>
            <div>
              WAKTU PENGIRIMAN PESANAN : <strong>{data.waktuPengirimanHari} Hari</strong>
            </div>
          </td>
        </tr>
        <tr>
          <td className="border border-slate-400 p-2.5 align-top space-y-1">
            <div className="font-bold text-[9.2pt] mb-1">Penyedia</div>
            <div>
              Nama Penyedia: <strong>{data.penyediaNama}</strong>
            </div>
            <div>
              Alamat Penyedia: <strong>{data.penyediaAlamat}</strong>
            </div>
            <div>
              Kontak Penyedia: <strong>{data.penyediaKontak}</strong>
            </div>
            <div>
              NPWP Penyedia: <strong>{data.penyediaNpwp}</strong>
            </div>
          </td>
          <td className="border border-slate-400 p-2.5 align-top space-y-1">
            <div className="font-bold text-[9.2pt] mb-1">Pembeli</div>
            <div>
              Nama Perwakilan Satdik: <strong>{data.satdikPerwakilan}</strong>
            </div>
            <div>
              Nama Satdik: <strong>{data.satdikNama}</strong>
            </div>
            <div>
              Alamat Satdik: <strong>{data.satdikAlamat}</strong>
            </div>
            <div>
              NPSN Satdik: <strong>{data.satdikNpsn}</strong>
            </div>
            <div>
              Kontak Satdik: <strong>{data.satdikKontak}</strong>
            </div>
            <div>
              NPWP Satdik: <strong>{data.satdikNpwp}</strong>
            </div>
          </td>
        </tr>
      </tbody>
    </table>

    {/* Hak dan Kewajiban */}
    <div className="mt-4 text-[8.5pt] leading-[1.4]">
      <div className="font-medium mb-1">Hak dan Kewajiban Penyedia dan Satuan Pendidikan:</div>
      <ol className="list-decimal pl-5 space-y-0.5">
        <li>
          Penyedia berkewajiban untuk menyediakan barang/jasa sesuai dengan Surat Pesanan dan dalam
          jangka waktu transaksi yang berlaku.
        </li>
        <li>
          Penyedia berhak melakukan penagihan dalam bentuk Proforma Invoice setelah pekerjaan dalam
          Surat Pesanan ini sudah dilakukan dan dibuktikan dengan Berita Acara Serah Terima.
        </li>
        <li>
          Penyedia berkewajiban memberikan Invoice sebagai bukti pelunasan pembayaran atas pekerjaan
          dalam Surat Pesanan ini kepada Satuan Pendidikan.
        </li>
        <li>
          Pelaksana dalam kapasitas mewakili Satuan Pendidikan berhak untuk mendapatkan{' '}
          <strong>barang atau jasa</strong> sesuai Surat Pesanan ini.
        </li>
        <li>Pelaksana berhak menolak barang/jasa yang tidak sesuai dengan surat pesanan.</li>
        <li>
          Pelaksana dalam kapasitas mewakili Satuan Pendidikan berkewajiban untuk menyelesaikan
          pembayaran sesuai dengan mekanisme pembayaran yang berlaku pada sistem.
        </li>
        <li>
          Segala perselisihan yang timbul dari Surat Pesanan ini diselesaikan antara para pihak
          sesuai ketentuan yang berlaku.
        </li>
      </ol>
    </div>

    {/* Signatures */}
    <div className="grid grid-cols-2 gap-8 mt-6 mb-5 text-center text-[8.6pt] print-break-inside-avoid">
      <div>
        <div className="h-[16px]" />
        <div>Penyedia</div>
        <div className="h-[58px]" />
        <div className="font-bold">{data.penyediaPenandatangan}</div>
        <div>{data.penyediaJabatan}</div>
      </div>
      <div>
        <div>
          {data.kota}, {data.tanggalSpFormatted}
        </div>
        <div>Pelaksana</div>
        <div className="h-[58px]" />
        <div className="font-bold">{data.satdikPerwakilan}</div>
        <div>NIP. {data.pemeriksaNip}</div>
      </div>
    </div>

    {/* Rincian Pekerjaan */}
    <div className="mt-4">
      <div className="font-semibold text-[8.6pt] mb-1 uppercase">RINCIAN PEKERJAAN</div>
      <table className="w-full border-collapse table-fixed border border-slate-400 text-[8pt]">
        <thead>
          <tr className="bg-slate-50 font-bold text-center">
            <th className="w-[28px] border border-slate-400 px-1 py-1.5">No</th>
            <th className="border border-slate-400 px-2 py-1.5">Uraian Barang/Jasa</th>
            <th className="w-[50px] border border-slate-400 px-1 py-1.5">Jumlah (QTY)</th>
            <th className="w-[84px] border border-slate-400 px-1 py-1.5">Satuan Ukuran</th>
            <th className="w-[94px] border border-slate-400 px-1.5 py-1.5">
              Harga Satuan termasuk Pajak
            </th>
            <th className="w-[122px] border border-slate-400 px-1.5 py-1.5">
              Total Harga termasuk Pajak
            </th>
          </tr>
        </thead>
        <tbody>
          {data.lines.map((l) => (
            <tr key={l.key} className="print-break-inside-avoid">
              <td className="border border-slate-400 px-1 py-1 text-center align-top">{l.no}</td>
              <td className="border border-slate-400 px-2 py-1 align-top break-words">
                <div className="font-bold">{l.nama}</div>
                <div className="text-[7.2pt] text-slate-700">
                  PPN (12%): {formatRpDot(l.ppnPerItem)}
                </div>
                <div className="text-[7.2pt] text-slate-700">
                  DPP PPH: {formatRpDot(l.dppPphPerItem)}
                </div>
              </td>
              <td className="border border-slate-400 px-1 py-1 text-center align-top font-mono-num">
                {formatAngkaId(l.qty)}
              </td>
              <td className="border border-slate-400 px-1 py-1 text-center align-top break-words leading-tight text-[7.4pt] overflow-hidden">
                {renderUnitWrap(l.satuan)}
              </td>
              <td className="border border-slate-400 px-1.5 py-1 text-right align-top font-mono-num whitespace-nowrap">
                {formatRpDot(l.hargaTermasukPajak)}
              </td>
              <td className="border border-slate-400 px-1.5 py-1 text-right align-top font-mono-num whitespace-nowrap">
                {formatRpDot(l.totalTermasukPajak)}
              </td>
            </tr>
          ))}
          <tr className="font-bold">
            <td colSpan={5} className="border border-slate-400 px-2 py-1 text-right">
              Total Harga
            </td>
            <td className="border border-slate-400 px-2 py-1 text-right font-mono-num whitespace-nowrap">
              {formatRpDot(data.totalSebelumPpn + data.totalPpnBarang)}
            </td>
          </tr>
          <tr className="font-bold">
            <td colSpan={5} className="border border-slate-400 px-2 py-1 text-right">
              Biaya Pengiriman
            </td>
            <td className="border border-slate-400 px-2 py-1 text-right font-mono-num whitespace-nowrap">
              {formatRpDot(data.biayaPengiriman)}
            </td>
          </tr>
          <tr className="font-bold">
            <td colSpan={5} className="border border-slate-400 px-2 py-1 text-right">
              PPN (12%)
            </td>
            <td className="border border-slate-400 px-2 py-1 text-right font-mono-num whitespace-nowrap">
              {formatRpDot(data.totalPpn)}
            </td>
          </tr>
          <tr className="font-bold bg-indigo-50 text-[8.8pt]">
            <td colSpan={5} className="border border-slate-400 px-2 py-1.5 text-right">
              Total Pembayaran
            </td>
            <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono-num whitespace-nowrap">
              {formatRpDot(data.grandTotal)}
            </td>
          </tr>
          <tr className="font-bold">
            <td colSpan={5} className="border border-slate-400 px-2 py-1 text-right">
              DPP PPH
            </td>
            <td className="border border-slate-400 px-2 py-1 text-right font-mono-num whitespace-nowrap">
              {formatRpDot(data.dppPphBarang + data.dppPphOngkir)}
            </td>
          </tr>
          <tr className="font-bold">
            <td colSpan={5} className="border border-slate-400 px-2 py-1 text-right">
              PPh Pasal 22 ({data.tarifPph22Persen}%)
            </td>
            <td className="border border-slate-400 px-2 py-1 text-right font-mono-num whitespace-nowrap">
              {formatRpDot(data.totalPph)}
            </td>
          </tr>
        </tbody>
      </table>
      <div className="mt-2 space-y-0.5 text-[7.8pt]">
        <div>
          <strong>Terbilang:</strong> {terbilangRupiah(data.grandTotal)}
        </div>
        <div className="text-slate-700">
          *PPN yang dikenakan telah menggunakan perhitungan terbaru sesuai dengan{' '}
          <span className="text-blue-700 underline">PMK No. 131 Tahun 2024</span>.
        </div>
        <div>
          <strong>Catatan untuk Penjual:</strong> {data.catatanPenjual}
        </div>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* 2. BERITA ACARA SERAH TERIMA (BAST)                                */
/* ------------------------------------------------------------------ */
const DocBast: React.FC<{ data: ResolvedBuktiData }> = ({ data }) => (
  <section className="doc-sheet doc-sheet-portrait bg-white text-black font-sans text-[9pt] leading-[1.42]">
    <div className="text-center mb-4">
      <div className="text-[13pt] font-bold uppercase tracking-wide">
        BERITA ACARA SERAH TERIMA
      </div>
      <div className="text-[8.6pt] text-slate-800 mt-0.5">NO: {data.nomorBast}</div>
    </div>

    <p className="mb-2">
      Pada hari ini,{' '}
      <strong>
        {data.tanggalBastParts.hari} tanggal {String(data.tanggalBastParts.tanggal).padStart(2, '0')}{' '}
        bulan {data.tanggalBastParts.bulan} tahun {data.tanggalBastParts.tahun}
      </strong>
      , sesuai dengan:
    </p>

    <table className="w-full text-[8.8pt] mb-3">
      <tbody>
        <tr>
          <td className="w-[175px] py-0.5">Nomor Surat Pesanan</td>
          <td className="w-[12px]">:</td>
          <td className="font-bold">{data.nomorSp}</td>
        </tr>
        <tr>
          <td className="py-0.5">Nama Pekerjaan</td>
          <td>:</td>
          <td className="font-bold">{data.paketPesanan}</td>
        </tr>
        <tr>
          <td className="py-0.5">Tanggal Pemesanan</td>
          <td>:</td>
          <td className="font-bold">{data.tanggalSpFormatted}</td>
        </tr>
        <tr>
          <td className="py-0.5">Tanggal Barang diterima</td>
          <td>:</td>
          <td className="font-bold">{data.tanggalBastFormatted}</td>
        </tr>
      </tbody>
    </table>

    <div className="mb-1.5">Kami yang tercantum di bawah ini:</div>
    <table className="w-full text-[8.8pt] mb-1.5">
      <tbody>
        <tr>
          <td className="w-[175px] py-0.5">1. Nama</td>
          <td className="w-[12px]">:</td>
          <td className="font-bold">{data.penyediaPenandatangan}</td>
        </tr>
        <tr>
          <td className="py-0.5 pl-4">Jabatan</td>
          <td>:</td>
          <td className="font-bold">{data.penyediaJabatan}</td>
        </tr>
        <tr>
          <td className="py-0.5 pl-4">Nama Perusahaan</td>
          <td>:</td>
          <td className="font-bold">{data.penyediaNama}</td>
        </tr>
        <tr>
          <td className="py-0.5 pl-4">Alamat Perusahaan</td>
          <td>:</td>
          <td className="font-bold">{data.penyediaAlamat}</td>
        </tr>
        <tr>
          <td className="py-0.5 pl-4">No. Telepon</td>
          <td>:</td>
          <td className="font-bold">{data.penyediaKontak}</td>
        </tr>
      </tbody>
    </table>
    <div className="mb-2.5">
      Sebagai pihak yang menyerahkan, selanjutnya disebut <strong>PIHAK PERTAMA</strong>
    </div>

    <table className="w-full text-[8.8pt] mb-1.5">
      <tbody>
        <tr>
          <td className="w-[175px] py-0.5">2. Nama</td>
          <td className="w-[12px]">:</td>
          <td className="font-bold">{data.satdikPerwakilan}</td>
        </tr>
        <tr>
          <td className="py-0.5 pl-4">Jabatan</td>
          <td>:</td>
          <td className="font-bold">Kepala Sekolah</td>
        </tr>
        <tr>
          <td className="py-0.5 pl-4">Nama Satdik</td>
          <td>:</td>
          <td className="font-bold">{data.satdikNama}</td>
        </tr>
        <tr>
          <td className="py-0.5 pl-4">Alamat Satdik</td>
          <td>:</td>
          <td className="font-bold">{data.satdikAlamat}</td>
        </tr>
        <tr>
          <td className="py-0.5 pl-4">No. Telepon</td>
          <td>:</td>
          <td className="font-bold">{data.satdikKontak}</td>
        </tr>
      </tbody>
    </table>
    <div className="mb-3">
      Sebagai pihak yang menerima, selanjutnya disebut <strong>PIHAK KEDUA</strong>
    </div>

    <p className="text-justify indent-8 mb-2">
      <strong>PIHAK PERTAMA</strong> menyerahkan hasil pekerjaan {data.paketPesanan} kepada{' '}
      <strong>PIHAK KEDUA</strong>, dan <strong>PIHAK KEDUA</strong> telah menerima hasil
      pekerjaan tersebut dalam jumlah yang lengkap dan kondisi yang baik sesuai dengan{' '}
      <strong>Lampiran Rincian Pekerjaan</strong>.
    </p>
    <p className="text-justify indent-8 mb-6">
      Berita Acara Serah Terima ini berfungsi sebagai bukti serah terima hasil pekerjaan kepada{' '}
      <strong>PIHAK KEDUA</strong>, untuk selanjutnya dicatat pada buku penerimaan barang sekolah.
      Demikian Berita Acara Serah Terima ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana
      seharusnya.
    </p>

    {/* 3-Party Signatures */}
    <div className="print-break-inside-avoid">
      <div className="grid grid-cols-2 gap-8 text-center text-[8.8pt]">
        <div>
          <div className="h-[16px]" />
          <div>PIHAK PERTAMA</div>
          <div className="h-[62px]" />
          <div className="font-bold">{data.penyediaPenandatangan}</div>
          <div>{data.penyediaJabatan}</div>
        </div>
        <div>
          <div>
            {data.kota}, {data.tanggalBastFormatted}
          </div>
          <div>PIHAK KEDUA</div>
          <div className="h-[62px]" />
          <div className="font-bold">{data.satdikPerwakilan}</div>
          <div>NIP. {data.pemeriksaNip}</div>
        </div>
      </div>

      <div className="text-center text-[8.8pt] mt-6 mb-8">
        <div>PEMERIKSA BARANG</div>
        <div className="h-[62px]" />
        <div className="font-bold">{data.pemeriksaNama}</div>
        <div>{data.pemeriksaNip}</div>
      </div>
    </div>

    {/* Lampiran Rincian Pekerjaan */}
    <div className="mt-4 pt-3 border-t border-slate-300">
      <div className="font-bold text-[8.8pt] mb-1.5">Lampiran Rincian Pekerjaan:</div>
      <table className="w-full border-collapse table-fixed border border-slate-400 text-[8.3pt]">
        <thead>
          <tr className="bg-slate-50 font-bold text-center">
            <th className="w-[32px] border border-slate-400 px-1 py-1.5">No</th>
            <th className="border border-slate-400 px-2 py-1.5">Barang/jasa</th>
            <th className="w-[96px] border border-slate-400 px-1.5 py-1.5">Jumlah Dipesan</th>
            <th className="w-[120px] border border-slate-400 px-1.5 py-1.5">
              Jumlah Diterima Kondisi Baik
            </th>
            <th className="w-[120px] border border-slate-400 px-1.5 py-1.5">
              Jumlah Diterima Kondisi Rusak
            </th>
          </tr>
        </thead>
        <tbody>
          {data.lines.map((l) => (
            <tr key={l.key} className="print-break-inside-avoid">
              <td className="border border-slate-400 px-1 py-1.5 text-center">{l.no}</td>
              <td className="border border-slate-400 px-2 py-1.5 font-semibold break-words">
                {l.nama}
              </td>
              <td className="border border-slate-400 px-2 py-1.5 text-center font-mono-num">
                {formatAngkaId(l.qty)}
              </td>
              <td className="border border-slate-400 px-2 py-1.5 text-center font-mono-num">
                {formatAngkaId(l.qtyBaik)}
              </td>
              <td className="border border-slate-400 px-2 py-1.5 text-center font-mono-num">
                {formatAngkaId(l.qtyRusak)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* 3. LAMPIRAN GAMBAR BAST                                            */
/* ------------------------------------------------------------------ */
const DocGambarBast: React.FC<{
  data: ResolvedBuktiData;
  onRemoveImage?: (idx: number) => void;
}> = ({ data, onRemoveImage }) => (
  <section className="doc-sheet doc-sheet-portrait bg-white text-black font-sans">
    <div className="text-center mb-6">
      <div className="text-[13pt] font-bold">Lampiran Gambar BAST</div>
      <div className="text-[9pt] text-slate-800 mt-0.5">No: {data.nomorBast}</div>
    </div>

    {data.gambarBastDataUrls.length === 0 ? (
      <div className="grid grid-cols-2 gap-4">
        <div className="aspect-square rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-center p-6 text-slate-500">
          <ImagePlus className="w-8 h-8 mb-2 text-slate-400" />
          <div className="text-xs font-medium">Belum ada foto BAST</div>
          <div className="text-[11px] mt-1 no-print">
            Klik <strong>Sesuaikan Data</strong> untuk mengunggah dokumentasi foto barang/jasa.
          </div>
        </div>
      </div>
    ) : (
      <div
        className={`grid gap-4 ${
          data.gambarBastDataUrls.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
        }`}
      >
        {data.gambarBastDataUrls.map((src, idx) => (
          <div
            key={`bast-img-${idx}`}
            className="relative border border-slate-300 rounded-lg overflow-hidden bg-slate-50 print-break-inside-avoid"
          >
            <img
              src={src}
              alt={`Dokumentasi BAST ${idx + 1}`}
              className={`w-full object-contain bg-white ${
                data.gambarBastDataUrls.length === 1 ? 'max-h-[210mm]' : 'h-[100mm]'
              }`}
            />
            {onRemoveImage && (
              <button
                type="button"
                onClick={() => onRemoveImage(idx)}
                title="Hapus foto"
                className="no-print absolute top-2 right-2 p-1.5 rounded-md bg-red-600/90 text-white hover:bg-red-700 shadow"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>
    )}
  </section>
);

/* ------------------------------------------------------------------ */
/* 4. SURAT HASIL PEMERIKSAAN (SHP)                                   */
/* ------------------------------------------------------------------ */
const DocShp: React.FC<{ data: ResolvedBuktiData }> = ({ data }) => (
  <section className="doc-sheet doc-sheet-portrait bg-white text-black font-sans text-[9pt] leading-[1.42]">
    <div className="text-center mb-4">
      <div className="text-[13pt] font-bold uppercase tracking-wide">
        SURAT HASIL PEMERIKSAAN
      </div>
      <div className="text-[8.6pt] text-slate-800 mt-0.5">NO: {data.nomorShp}</div>
    </div>

    <p className="mb-2">
      Pada hari ini,{' '}
      <strong>
        {data.tanggalBastParts.hari} tanggal {String(data.tanggalBastParts.tanggal).padStart(2, '0')}{' '}
        bulan {data.tanggalBastParts.bulan} tahun {data.tanggalBastParts.tahun}
      </strong>
      , sesuai dengan:
    </p>

    <table className="w-full text-[8.8pt] mb-3">
      <tbody>
        <tr>
          <td className="w-[175px] py-0.5">Nomor Surat Pesanan</td>
          <td className="w-[12px]">:</td>
          <td>{data.nomorSp}</td>
        </tr>
        <tr>
          <td className="py-0.5">Tanggal</td>
          <td>:</td>
          <td>
            {data.tanggalSpHari}, {data.tanggalSpFormatted}
          </td>
        </tr>
        <tr>
          <td className="py-0.5">Nama Pekerjaan</td>
          <td>:</td>
          <td>Pengadaan Barang/Jasa di Sekolah</td>
        </tr>
        <tr>
          <td className="py-0.5">Tahun</td>
          <td>:</td>
          <td>{data.tahun}</td>
        </tr>
      </tbody>
    </table>

    <div className="mb-1.5">Yang bertandatangan di bawah ini:</div>
    <table className="w-full text-[8.8pt] mb-3">
      <tbody>
        <tr>
          <td className="w-[175px] py-0.5">Nama</td>
          <td className="w-[12px]">:</td>
          <td>{data.satdikPerwakilan}</td>
        </tr>
        <tr>
          <td className="py-0.5">Jabatan</td>
          <td>:</td>
          <td>Kepala Sekolah</td>
        </tr>
        <tr>
          <td className="py-0.5">Nama Satuan Pendidikan</td>
          <td>:</td>
          <td>{data.satdikNama}</td>
        </tr>
        <tr>
          <td className="py-0.5">Alamat Satuan Pendidikan</td>
          <td>:</td>
          <td>{data.satdikAlamat}</td>
        </tr>
        <tr>
          <td className="py-0.5">No. Telepon</td>
          <td>:</td>
          <td>{data.satdikKontak}</td>
        </tr>
      </tbody>
    </table>

    <p className="text-justify indent-8 mb-6">
      Telah melakukan pemeriksaan terhadap hasil pekerjaan sesuai dengan pesanan yang dimaksud pada{' '}
      <strong>Rincian Pekerjaan</strong>. Demikian Surat Pemeriksaan Hasil Pekerjaan ini dibuat
      dengan sebenarnya untuk dipergunakan sebagaimana seharusnya.
    </p>

    <div className="grid grid-cols-2 gap-8 text-center text-[8.8pt] mb-6 print-break-inside-avoid">
      <div>
        <div className="h-[16px]" />
        <div>PIHAK PERTAMA</div>
        <div className="h-[62px]" />
        <div className="font-bold">{data.penyediaPenandatangan}</div>
        <div>{data.penyediaJabatan}</div>
      </div>
      <div>
        <div>
          {data.kota}, {data.tanggalBastFormatted}
        </div>
        <div>PIHAK KEDUA</div>
        <div className="h-[62px]" />
        <div className="font-bold">{data.satdikPerwakilan}</div>
        <div>NIP. {data.pemeriksaNip}</div>
      </div>
    </div>

    <div>
      <div className="font-bold text-[8.8pt] mb-1.5">Rincian Pekerjaan:</div>
      <table className="w-full border-collapse table-fixed border border-slate-400 text-[8.3pt]">
        <thead>
          <tr className="bg-slate-50 font-bold text-center">
            <th className="w-[32px] border border-slate-400 px-1 py-1.5">No</th>
            <th className="border border-slate-400 px-2 py-1.5">Nama Barang/Jasa</th>
            <th className="w-[70px] border border-slate-400 px-1.5 py-1.5">Jumlah</th>
            <th className="w-[100px] border border-slate-400 px-1.5 py-1.5">Spesifikasi</th>
            <th className="w-[100px] border border-slate-400 px-1.5 py-1.5">Kondisi</th>
          </tr>
        </thead>
        <tbody>
          {data.lines.map((l) => (
            <tr key={l.key} className="print-break-inside-avoid">
              <td className="border border-slate-400 px-1 py-1.5 text-center">{l.no}</td>
              <td className="border border-slate-400 px-2 py-1.5 break-words">{l.nama}</td>
              <td className="border border-slate-400 px-2 py-1.5 text-center font-mono-num">
                {formatAngkaId(l.qty)}
              </td>
              <td className="border border-slate-400 px-2 py-1.5 text-center">Sesuai</td>
              <td className="border border-slate-400 px-2 py-1.5 text-center">
                {l.qtyRusak > 0 ? `${l.qtyBaik} Baik / ${l.qtyRusak} Rusak` : 'Baik'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* 5 & 6. PROFORMA INVOICE / INVOICE (SHARED TEMPLATE)                */
/* ------------------------------------------------------------------ */
const DocInvoiceBase: React.FC<{ data: ResolvedBuktiData; mode: 'PROFORMA' | 'INVOICE' }> = ({
  data,
  mode,
}) => {
  const isPaid = mode === 'INVOICE';
  return (
    <section className="doc-sheet doc-sheet-portrait bg-white text-black font-sans text-[8.4pt] leading-[1.35]">
      {/* Header */}
      <div className="flex items-start justify-end gap-4 pb-3 border-b border-slate-300">
        <div className="text-right">
          <div className="text-[13.5pt] font-bold tracking-tight">
            {isPaid ? 'INVOICE' : 'PROFORMA INVOICE'}
          </div>
          <div className="text-[8.2pt]">
            NO: {isPaid ? data.nomorInvoice : data.nomorProforma}
          </div>
          <div className="text-[8.2pt]">
            Tanggal Dokumen :{' '}
            {isPaid ? data.tanggalBayarFormatted : data.tanggalBastFormatted}
          </div>
        </div>
      </div>

      {/* Dari / Untuk */}
      <div className="grid grid-cols-2 gap-6 py-3">
        <div className="space-y-0.5">
          <div className="font-bold mb-0.5">Dari</div>
          <div>Nama Penyedia: {data.penyediaNama}</div>
          <div>Alamat Penyedia: {data.penyediaAlamat}</div>
          <div>Kontak Penyedia: {data.penyediaKontak}</div>
          <div>NPWP Penyedia: {data.penyediaNpwp}</div>
        </div>
        <div className="space-y-0.5">
          <div className="font-bold mb-0.5">Untuk</div>
          <div>Nama Perwakilan Satdik: {data.satdikPerwakilan}</div>
          <div>Nama Satdik: {data.satdikNama}</div>
          <div>Alamat Satdik: {data.satdikAlamat}</div>
          <div>NPSN Satdik: {data.satdikNpsn}</div>
          <div>Kontak Satdik: {data.satdikKontak}</div>
          <div>NPWP Satdik: {data.satdikNpwp}</div>
        </div>
      </div>

      {/* Pembayaran / Pengiriman */}
      <div className="grid grid-cols-2 gap-6 pb-3">
        <div className="space-y-0.5">
          <div className="font-bold mb-0.5">Pembayaran</div>
          <div>
            No. Rekening : <strong>{data.virtualAccount}</strong>
          </div>
          {!isPaid && (
            <div>
              Bayar Sebelum: <strong>{data.bayarSebelum}</strong>
            </div>
          )}
        </div>
        <div className="space-y-0.5">
          <div className="font-bold mb-0.5">Metode Pengiriman:</div>
          <div>{data.metodePengiriman}</div>
          <div className="font-bold mt-1">Catatan Pesanan:</div>
          <div>{data.catatanPenjual}</div>
        </div>
      </div>

      {/* Table with optional LUNAS watermark */}
      <div className="relative">
        {isPaid && (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden"
          >
            <div className="border-[6px] border-amber-500/20 text-amber-500/20 font-extrabold text-[64pt] tracking-widest px-8 py-2 -rotate-12 rounded-lg">
              LUNAS
            </div>
          </div>
        )}

        <table className="relative z-10 w-full border-collapse table-fixed border border-slate-400 text-[7.9pt]">
          <thead>
            <tr className="bg-slate-50 font-bold text-center">
              <th rowSpan={2} className="w-[28px] border border-slate-400 px-1 py-1">
                No
              </th>
              <th rowSpan={2} className="border border-slate-400 px-2 py-1">
                Barang/jasa
              </th>
              <th rowSpan={2} className="w-[92px] border border-slate-400 px-1.5 py-1">
                Harga sebelum PPN
              </th>
              <th rowSpan={2} className="w-[74px] border border-slate-400 px-1.5 py-1">
                PPN per Item
              </th>
              <th colSpan={2} className="w-[82px] border border-slate-400 px-1 py-1">
                Kuantitas
              </th>
              <th rowSpan={2} className="w-[122px] border border-slate-400 px-1.5 py-1">
                Total Harga sebelum PPN
              </th>
            </tr>
            <tr className="bg-slate-50 font-bold text-center">
              <th className="w-[41px] border border-slate-400 px-1 py-1">Pesan</th>
              <th className="w-[41px] border border-slate-400 px-1 py-1">Terima</th>
            </tr>
          </thead>
          <tbody>
            {data.lines.map((l) => (
              <tr key={l.key} className="print-break-inside-avoid">
                <td className="border border-slate-400 px-1 py-1 text-center align-top">{l.no}</td>
                <td className="border border-slate-400 px-2 py-1 align-top break-words">
                  <div className="font-bold">{l.nama}</div>
                  <div className="text-[7.2pt] text-slate-700 font-mono-num">
                    {formatAngkaId(l.qty)} X {formatRpDot(l.hargaSatuan)} ={' '}
                    {formatRpDot(l.totalSebelumPpn)}
                  </div>
                </td>
                <td className="border border-slate-400 px-1.5 py-1 text-right align-top font-mono-num whitespace-nowrap">
                  {formatRpDot(l.hargaSatuan)}
                </td>
                <td className="border border-slate-400 px-1.5 py-1 text-right align-top font-mono-num whitespace-nowrap">
                  {formatRpDot(l.ppnPerItem)}
                </td>
                <td className="border border-slate-400 px-1 py-1 text-center align-top font-mono-num">
                  {formatAngkaId(l.qty)}
                </td>
                <td className="border border-slate-400 px-1 py-1 text-center align-top font-mono-num">
                  {formatAngkaId(l.qtyBaik)}
                </td>
                <td className="border border-slate-400 px-1.5 py-1 text-right align-top font-mono-num whitespace-nowrap">
                  {formatRpDot(l.totalSebelumPpn)}
                </td>
              </tr>
            ))}

            {/* Tax Summary */}
            <tr className="font-bold">
              <td colSpan={6} className="border border-slate-400 px-2 py-1 text-right">
                DPP Nilai Lain (Barang/Jasa)
              </td>
              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
                {formatRpDot(data.dppNilaiLainBarang)}
              </td>
            </tr>
            <tr className="font-bold">
              <td colSpan={6} className="border border-slate-400 px-2 py-1 text-right">
                PPN (12%)
              </td>
              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
                {formatRpDot(data.totalPpnBarang)}
              </td>
            </tr>
            <tr className="font-bold">
              <td colSpan={6} className="border border-slate-400 px-2 py-1 text-right">
                DPP Nilai Lain (Ongkos Kirim)
              </td>
              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
                {formatRpDot(data.dppNilaiLainOngkir)}
              </td>
            </tr>
            <tr className="font-bold">
              <td colSpan={6} className="border border-slate-400 px-2 py-1 text-right">
                PPN (12%)
              </td>
              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
                {formatRpDot(data.totalPpnOngkir)}
              </td>
            </tr>
            <tr className="font-bold text-[8.8pt] bg-slate-50">
              <td colSpan={6} className="border border-slate-400 px-2 py-1.5 text-left">
                GRAND TOTAL
              </td>
              <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono-num whitespace-nowrap">
                {formatRpDot(data.grandTotal)}
              </td>
            </tr>
            <tr className="font-bold">
              <td colSpan={6} className="border border-slate-400 px-2 py-1 text-right">
                DPP PPh Pasal 22 (Barang/Jasa)
              </td>
              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
                {formatRpDot(data.dppPphBarang)}
              </td>
            </tr>
            <tr className="font-bold">
              <td colSpan={6} className="border border-slate-400 px-2 py-1 text-right">
                PPh Pasal 22 ({data.tarifPph22Persen}%)
              </td>
              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
                {formatRpDot(data.pphBarang)}
              </td>
            </tr>
            <tr className="font-bold">
              <td colSpan={6} className="border border-slate-400 px-2 py-1 text-right">
                DPP PPh Pasal 22 (Ongkir)
              </td>
              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
                {formatRpDot(data.dppPphOngkir)}
              </td>
            </tr>
            <tr className="font-bold">
              <td colSpan={6} className="border border-slate-400 px-2 py-1 text-right">
                PPh Pasal 22 ({data.tarifPph22Persen}%)
              </td>
              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono-num whitespace-nowrap">
                {formatRpDot(data.pphOngkir)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-1.5 text-[7.5pt] text-slate-700 border border-t-0 border-slate-400 px-2 py-1">
        *PPN yang dikenakan telah menggunakan perhitungan terbaru sesuai dengan{' '}
        <span className="text-blue-700 underline">PMK No. 131 Tahun 2024</span>.
      </div>

      {/* Highlight Banner */}
      <div className="mt-3 flex border-l-[6px] border-blue-900 bg-indigo-50/80 px-4 py-2.5 print-break-inside-avoid">
        <div>
          <div className="text-[8pt] text-blue-900">
            {isPaid
              ? 'Pembayaran sudah Lunas dan Terkonfirmasi dengan Nominal:'
              : 'Tagihan yang perlu dibayarkan oleh Sekolah adalah sebagai berikut:'}
          </div>
          <div className="text-[19pt] font-medium text-blue-900 font-mono-num leading-tight mt-0.5">
            {formatRpDot(data.grandTotal)}
          </div>
        </div>
      </div>
      <div className="mt-1.5 text-[8.3pt] font-medium border-b border-slate-400 pb-1.5">
        {terbilangRupiah(data.grandTotal)}
      </div>

      <div className="mt-1.5 text-[7.3pt] text-slate-700 space-y-0.5">
        {isPaid ? (
          <>
            <div>
              *Transaksi ini telah dipotong PPh Pasal 22 sebesar {data.tarifPph22Persen}% kepada
              penyedia dan/atau mitra pengiriman dari nilai invoice diluar PPN
            </div>
            <div>
              **Invoice ini berlaku sebagai dokumen yang dipersamakan dengan bukti pemotongan PPh
              Pasal 22 dan dokumen tertentu yang kedudukannya dipersamakan dengan Faktur Pajak
            </div>
          </>
        ) : (
          <div>
            *Transaksi antar bank akan dikenakan biaya transfer diluar total yang tertera pada
            Proforma Invoice ini.
          </div>
        )}
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* 7. KUITANSI / BUKTI PEMBAYARAN                                     */
/* ------------------------------------------------------------------ */
const DocKuitansi: React.FC<{
  data: ResolvedBuktiData;
  tx: RealisasiTransaction;
  honorMode?: 'HONOR' | 'UPAH' | null;
}> = ({ data, tx, honorMode = null }) => {
  const isHonor = honorMode === 'HONOR' || honorMode === 'UPAH';
  const honorRecipientsCount = Array.isArray(tx.honorRecipients) ? tx.honorRecipients.length : 0;
  const recipientDisplay =
    isHonor && honorRecipientsCount > 1
      ? `Daftar Penerima ${honorMode === 'UPAH' ? 'Upah Kerja' : 'Honor'} (${honorRecipientsCount} orang — terlampir)`
      : isHonor && honorRecipientsCount === 1
      ? tx.honorRecipients![0].nama
      : data.penyediaNama;
  const totalNettoHonor =
    isHonor && honorRecipientsCount > 0
      ? tx.honorRecipients!.reduce(
          (sum, r) =>
            sum +
            Math.max(
              0,
              Math.round((Number(r.jumlahBruto) || 0) - (Number(r.pph) || 0) - (Number(r.ppn) || 0))
            ),
          0
        )
      : data.grandTotal;
  const totalBrutoHonor =
    isHonor && honorRecipientsCount > 0
      ? tx.honorRecipients!.reduce((sum, r) => sum + Math.round(Number(r.jumlahBruto) || 0), 0)
      : data.grandTotal;
  const totalPajakHonor = Math.max(0, totalBrutoHonor - totalNettoHonor);
  const nominalDisplay = isHonor ? totalBrutoHonor : data.grandTotal;
  const honorLabel = honorMode === 'UPAH' ? 'Upah Kerja' : 'Honorarium';
  const honorBulan =
    tx.bulan >= 1 && tx.bulan <= 12 ? `${MONTH_NAMES_HONOR[tx.bulan - 1]} ${data.tahun}` : String(data.tahun);

  return (
    <section className="doc-sheet doc-sheet-portrait bg-white text-slate-900 font-sans text-[9pt] leading-[1.45]">
      <div className="border-2 border-blue-950 p-1 bg-white">
        <div className="border border-slate-300">
          {/* Header Banner */}
          <div className="bg-[#008214] text-white px-6 py-4 flex items-center justify-between gap-4 border-b-4 border-amber-500">
            <div>
              <div className="text-[7.2pt] font-semibold uppercase tracking-[0.22em] text-blue-200 mb-0.5">
                Dokumen Bukti Pengeluaran Kas
              </div>
              <div className="text-[16pt] font-extrabold tracking-wide leading-tight">
                KUITANSI / BUKTI PEMBAYARAN
              </div>
              <div className="text-[8.2pt] text-blue-100 mt-0.5">
                {isHonor
                  ? `Bukti Pembayaran ${honorLabel} · Tahun Anggaran ${data.tahun}`
                  : `Bukti Pembayaran Pengadaan Barang dan Jasa · Tahun Anggaran ${data.tahun}`}
              </div>
            </div>
            <div className="bg-white/10 border border-white/25 rounded px-3.5 py-2 text-right shrink-0">
              <div className="text-[6.8pt] font-semibold uppercase tracking-[0.18em] text-blue-200">
                Nomor Kuitansi
              </div>
              <div className="font-mono-num text-[9.2pt] font-bold text-white mt-0.5 break-all max-w-[220px]">
                {data.nomorKuitansi}
              </div>
            </div>
          </div>

          {/* 3-Column Date Metadata Strip */}
          <div className="grid grid-cols-3 divide-x divide-slate-300 bg-slate-50 border-b border-slate-300 text-[8pt]">
            <div className="px-4 py-2">
              <div className="text-[6.8pt] uppercase tracking-wider text-slate-500 font-semibold">
                {isHonor ? 'No. Bukti Transaksi' : 'Tanggal Pemesanan'}
              </div>
              <div className="font-semibold text-slate-900 mt-0.5 break-words">
                {isHonor ? tx.noBukti : data.tanggalSpFormatted}
              </div>
            </div>
            <div className="px-4 py-2">
              <div className="text-[6.8pt] uppercase tracking-wider text-slate-500 font-semibold">
                Tanggal Pembayaran
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {data.tanggalBayarFormatted}
              </div>
            </div>
            <div className="px-4 py-2">
              <div className="text-[6.8pt] uppercase tracking-wider text-slate-500 font-semibold">
                {isHonor ? 'Jenis Pembayaran' : 'Pembayaran Terverifikasi'}
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {isHonor ? honorLabel : data.tanggalVerifikasiFormatted}
              </div>
            </div>
          </div>

          {/* Receipt Body */}
          <div className="px-6 py-5 space-y-3.5">
            <table className="w-full text-[8.8pt] border-collapse">
              <tbody>
                <tr className="border-b border-slate-200">
                  <td className="w-[175px] py-2 align-top text-slate-600 font-medium">
                    Satuan Pendidikan
                  </td>
                  <td className="w-[14px] py-2 align-top text-slate-500">:</td>
                  <td className="py-2 align-top">
                    <div className="font-bold text-slate-900 uppercase">{data.satdikNama}</div>
                    {data.satdikNpsn && data.satdikNpsn !== '-' && (
                      <div className="text-[7.8pt] text-slate-600">NPSN: {data.satdikNpsn}</div>
                    )}
                  </td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="py-2 align-top text-slate-600 font-medium">Dibayarkan Kepada</td>
                  <td className="py-2 align-top text-slate-500">:</td>
                  <td className="py-2 align-top">
                    <div className="font-bold text-slate-900">{recipientDisplay}</div>
                    {!isHonor && data.penyediaAlamat && data.penyediaAlamat !== '-' && (
                      <div className="text-[7.8pt] text-slate-600">{data.penyediaAlamat}</div>
                    )}
                    {isHonor && honorRecipientsCount === 1 && (
                      <div className="text-[7.8pt] text-slate-600">
                        {tx.honorRecipients![0].jabatan}
                        {tx.honorRecipients![0].noRekening
                          ? ` · Rek: ${tx.honorRecipients![0].noRekening}`
                          : ''}
                      </div>
                    )}
                    {!isHonor && (
                      <div className="text-[8pt] text-slate-700 mt-0.5">
                        No. Rekening:{' '}
                        <span className="font-mono-num font-semibold text-slate-900">
                          {data.virtualAccount}
                        </span>
                      </div>
                    )}
                  </td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="py-2.5 align-top text-slate-600 font-medium">Uang Sejumlah</td>
                  <td className="py-2.5 align-top text-slate-500">:</td>
                  <td className="py-2 align-top">
                    <div className="bg-blue-50/80 border border-blue-200 rounded px-3 py-2 italic font-semibold text-blue-950 text-[8.8pt] leading-snug">
                      # {terbilangRupiah(nominalDisplay)} #
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 align-top text-slate-600 font-medium">Untuk Pembayaran</td>
                  <td className="py-2.5 align-top text-slate-500">:</td>
                  <td className="py-2.5 align-top text-justify leading-relaxed text-slate-800">
                    {isHonor ? (
                      <>
                        Pembayaran <strong>{honorLabel}</strong> Bulan <strong>{honorBulan}</strong>{' '}
                        {tx.keterangan ? `(${tx.keterangan}) ` : ''}
                        kepada <strong>{recipientDisplay}</strong> sesuai Daftar Penerima{' '}
                        {honorMode === 'UPAH' ? 'Upah Kerja' : 'Honor'} terlampir (No. Bukti:{' '}
                        <span className="font-mono-num font-semibold">{tx.noBukti}</span>)
                        {data.sumberDana ? ` melalui sumber dana ${data.sumberDana}` : ''}.
                        {totalPajakHonor > 0 && (
                          <div className="text-[8pt] text-slate-600 mt-1">
                            Bruto: <strong className="font-mono-num">{formatRpDot(totalBrutoHonor)}</strong>
                            {' · '}Pot. Pajak:{' '}
                            <strong className="font-mono-num">{formatRpDot(totalPajakHonor)}</strong>
                            {' · '}Netto Diterima:{' '}
                            <strong className="font-mono-num">{formatRpDot(totalNettoHonor)}</strong>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        Pembayaran <strong>{data.paketPesanan}</strong> kepada{' '}
                        <strong>{data.penyediaNama}</strong> sesuai Surat Pesanan Nomor{' '}
                        <span className="font-mono-num font-semibold">{data.nomorSp}</span>
                        {data.sumberDana ? ` melalui sumber dana ${data.sumberDana}` : ''}.
                      </>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Nominal Callout & Lunas Stamp */}
            <div className="flex items-center justify-between gap-4 pt-2 pb-1">
              <div className="border-l-4 border-blue-900 border-y border-r border-slate-300 bg-slate-50 rounded-r px-4 py-2.5 min-w-[270px]">
                <div className="text-[6.9pt] font-bold uppercase tracking-[0.16em] text-slate-500">
                  Jumlah Yang Dibayarkan
                </div>
                <div className="font-mono-num text-[17pt] font-extrabold text-blue-950 leading-tight mt-0.5">
                  {formatRpDot(nominalDisplay)}
                </div>
              </div>

              <div className="border-2 border-emerald-700 bg-emerald-50/70 text-emerald-800 rounded px-5 py-1.5 text-center -rotate-3 shrink-0">
                <div className="text-[13pt] font-extrabold tracking-[0.22em] leading-none">
                  LUNAS
                </div>
                <div className="text-[6.8pt] font-semibold text-emerald-700 mt-0.5">
                  {data.tanggalBayarFormatted}
                </div>
              </div>
            </div>

            {/* Signature Block */}
            <div className="border-t border-dashed border-slate-300 pt-5 mt-3 grid grid-cols-2 gap-8 text-[8.7pt]">
              <div className="flex flex-col">
                <div className="text-slate-600">
                  {isHonor ? 'Mengetahui / Setuju Dibayar,' : 'Diterbitkan Atas Nama / Penerima,'}
                </div>
                <div className="font-bold text-slate-900 uppercase mt-0.5 leading-snug">
                  {isHonor ? 'Kepala Sekolah' : data.penyediaNama}
                </div>
                <div className="my-3 h-[58px] flex items-center">
                  {!isHonor && (
                    <div className="w-[78px] h-[52px] border border-dashed border-slate-300 rounded flex items-center justify-center text-[6.8pt] text-slate-400 uppercase tracking-wider">
                      Materai
                    </div>
                  )}
                </div>
                <div className="font-bold uppercase underline text-slate-900">
                  {isHonor ? data.satdikPerwakilan : data.penyediaPenandatangan}
                </div>
                <div className="text-[8pt] text-slate-600 uppercase mt-0.5">
                  {isHonor ? `NIP. ${data.pemeriksaNip || '-'}` : data.penyediaJabatan}
                </div>
              </div>

              <div className="flex flex-col text-left">
                <div className="text-slate-700">
                  {data.kota ? `${data.kota}, ` : ''}
                  {data.tanggalBayarFormatted}
                </div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  Yang Membayar / Bendahara,
                </div>
                <div className="my-3 h-[58px]" />
                <div className="font-bold uppercase underline text-slate-900">
                  {data.bendaharaNama}
                </div>
                <div className="text-[8pt] text-slate-600 mt-0.5">
                  NIP. {data.bendaharaNip || '-'}
                </div>
              </div>
            </div>
          </div>

          {/* Footer Strip */}
          <div className="bg-slate-50 border-t border-slate-200 px-6 py-2 flex items-center justify-between gap-4 text-[7.3pt] text-slate-500">
            <span>Dicetak sebagai bukti fisik pembayaran sah</span>
            <span className="font-mono-num">
              {isHonor
                ? `No. Bukti: ${tx.noBukti} · Sumber Dana: ${data.sumberDana}`
                : `Ref. SP: ${data.nomorSp} · Sumber Dana: ${data.sumberDana}`}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* HONOR / UPAH KERJA: DAFTAR PENERIMA DENGAN KOLOM TANDA TANGAN      */
/* ------------------------------------------------------------------ */
interface HonorSheetRow {
  key: string;
  no: number;
  nama: string;
  subText: string;
  jabatanAtauVol: string;
  bruto: number;
  pajak: number;
  netto: number;
  satuan?: string;
}

const DocDaftarPenerimaHonor: React.FC<{
  data: ResolvedBuktiData;
  tx: RealisasiTransaction;
  isUpahOnly: boolean;
}> = ({ data, tx, isUpahOnly }) => {
  const honorRecipients = Array.isArray(tx.honorRecipients) ? tx.honorRecipients : [];
  const hasExplicitRecipients = honorRecipients.length > 0;

  const rows: HonorSheetRow[] = useMemo(() => {
    if (hasExplicitRecipients) {
      return honorRecipients.map((r, idx) => {
        const bruto = Math.max(0, Math.round(Number(r.jumlahBruto) || 0));
        const pph = Math.max(0, Math.round(Number(r.pph) || 0));
        const ppn = Math.max(0, Math.round(Number(r.ppn) || 0));
        const pajak = pph + ppn;
        const netto = Math.max(0, bruto - pajak);
        const subParts: string[] = [];
        if (r.nuptk?.trim()) subParts.push(`NUPTK/NIP: ${r.nuptk.trim()}`);
        if (r.namaBank?.trim() || r.noRekening?.trim()) {
          subParts.push([r.namaBank?.trim(), r.noRekening?.trim()].filter(Boolean).join(' '));
        }
        if (r.keterangan?.trim()) subParts.push(r.keterangan.trim());
        return {
          key: r.id || `rec-${idx}`,
          no: idx + 1,
          nama: (r.nama || '-').trim(),
          subText: subParts.join(' · '),
          jabatanAtauVol: (r.jabatan || '-').trim(),
          bruto,
          pajak,
          netto,
        };
      });
    }

    // Fallback when transaction is Honor / Upah Kerja without explicit honorRecipients
    const txPajakTotal = Math.max(
      0,
      Math.round(Number(tx.pph) || 0) + Math.round(Number(tx.ppn) || 0)
    );
    const totalLineSum = tx.items.reduce(
      (s, it) => s + Math.max(0, Math.round(Number(it.jumlahRealisasi) || 0)),
      0
    );
    return tx.items.map((it, idx) => {
      const bruto = Math.max(0, Math.round(Number(it.jumlahRealisasi) || 0));
      const pajak =
        txPajakTotal > 0 && totalLineSum > 0
          ? idx === tx.items.length - 1
            ? Math.max(
                0,
                txPajakTotal -
                  tx.items
                    .slice(0, idx)
                    .reduce(
                      (acc, prev) =>
                        acc +
                        Math.round(
                          (txPajakTotal * Math.max(0, Number(prev.jumlahRealisasi) || 0)) /
                            totalLineSum
                        ),
                      0
                    )
              )
            : Math.round((txPajakTotal * bruto) / totalLineSum)
          : 0;
      const netto = Math.max(0, bruto - pajak);
      const qty = Number(it.volRencana) || 0;
      const sat = (it.sat || '').trim().toUpperCase();
      return {
        key: it.key || `item-${idx}`,
        no: idx + 1,
        nama: (it.uraianCustom || it.namaBarang || '-').trim(),
        subText: (it.uraianKegiatan || '').trim(),
        jabatanAtauVol: qty > 0 ? `${formatAngkaId(qty)}${sat ? ` ${sat}` : ''}` : sat || '-',
        satuan: sat,
        bruto,
        pajak,
        netto,
      };
    });
  }, [hasExplicitRecipients, honorRecipients, tx.items, tx.pph, tx.ppn]);

  const totalBruto = rows.reduce((s, r) => s + r.bruto, 0);
  const totalPajak = rows.reduce((s, r) => s + r.pajak, 0);
  const totalNetto = rows.reduce((s, r) => s + r.netto, 0);

  const bulanLabel =
    tx.bulan >= 1 && tx.bulan <= 12
      ? `${MONTH_NAMES_HONOR[tx.bulan - 1]} ${data.tahun}`
      : String(data.tahun);
  const titleText = isUpahOnly
    ? 'DAFTAR PENERIMA UPAH KERJA'
    : 'DAFTAR PENERIMA HONORARIUM';

  return (
    <section className="doc-sheet doc-sheet-portrait bg-white text-black font-sans text-[8.4pt] leading-[1.35]">
      {/* Kop / Header */}
      <div className="text-center pb-2.5 border-b-2 border-black mb-4">
        <div className="text-[11pt] font-extrabold uppercase tracking-wide">
          {data.satdikNama}
        </div>
        {data.satdikAlamat && data.satdikAlamat !== '-' && (
          <div className="text-[7.6pt] text-slate-700 mt-0.5">{data.satdikAlamat}</div>
        )}
        <div className="text-[12.5pt] font-extrabold uppercase tracking-wider mt-3">
          {titleText}
        </div>
        <div className="text-[8.2pt] font-medium mt-0.5">
          BULAN {bulanLabel.toUpperCase()} · TAHUN ANGGARAN {data.tahun}
        </div>
      </div>

      {/* Metadata */}
      <table className="w-full text-[8pt] mb-3 border-collapse">
        <tbody>
          <tr>
            <td className="w-[130px] py-0.5 font-semibold">No. Bukti</td>
            <td className="w-[10px] py-0.5">:</td>
            <td className="py-0.5 font-mono-num font-bold">{tx.noBukti}</td>
            <td className="w-[120px] py-0.5 font-semibold pl-4">Tanggal Bayar</td>
            <td className="w-[10px] py-0.5">:</td>
            <td className="py-0.5">{data.tanggalBayarFormatted}</td>
          </tr>
          <tr>
            <td className="py-0.5 font-semibold align-top">Sumber Dana</td>
            <td className="py-0.5 align-top">:</td>
            <td className="py-0.5 align-top font-semibold uppercase">{data.sumberDana}</td>
            <td className="py-0.5 font-semibold pl-4 align-top">Metode Bayar</td>
            <td className="py-0.5 align-top">:</td>
            <td className="py-0.5 align-top">
              {tx.metodePembayaran === 'TUNAI' ? 'Tunai' : 'Non Tunai (Transfer Bank)'}
            </td>
          </tr>
          <tr>
            <td className="py-0.5 font-semibold align-top">Keterangan</td>
            <td className="py-0.5 align-top">:</td>
            <td colSpan={4} className="py-0.5 align-top break-words">
              {tx.keterangan || data.paketPesanan}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Main Recipient Table with Signature Column */}
      <table className="w-full border-collapse table-fixed border border-black text-[7.6pt]">
        <thead>
          <tr className="bg-slate-100 font-bold text-center">
            <th className="w-[26px] border border-black px-1 py-2">No</th>
            <th className="border border-black px-2 py-2">
              {hasExplicitRecipients ? 'Nama Penerima' : 'Nama Penerima / Uraian Pekerjaan'}
            </th>
            <th className="w-[92px] border border-black px-1.5 py-2">
              {hasExplicitRecipients ? 'Jabatan / Tugas' : 'Vol / Satuan'}
            </th>
            <th className="w-[74px] border border-black px-1.5 py-2">Jumlah Bruto</th>
            <th className="w-[60px] border border-black px-1.5 py-2">PPh / Pot.</th>
            <th className="w-[78px] border border-black px-1.5 py-2">Jumlah Diterima</th>
            <th className="w-[116px] border border-black px-2 py-2">Tanda Tangan</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isOdd = r.no % 2 === 1;
            return (
              <tr key={r.key} className="print-break-inside-avoid">
                <td className="border border-black px-1 py-2 text-center align-middle font-mono-num">
                  {r.no}
                </td>
                <td className="border border-black px-2 py-2 align-middle break-words">
                  <div className="font-bold text-black leading-snug">{r.nama}</div>
                  {r.subText && (
                    <div className="text-[6.8pt] text-slate-600 leading-tight mt-0.5 break-words">
                      {r.subText}
                    </div>
                  )}
                </td>
                <td className="border border-black px-1.5 py-2 text-center align-middle break-words leading-tight text-[7.2pt] overflow-hidden">
                  {renderUnitWrap(r.jabatanAtauVol)}
                </td>
                <td className="border border-black px-1.5 py-2 text-right align-middle font-mono-num whitespace-nowrap">
                  {formatAngkaId(r.bruto)}
                </td>
                <td className="border border-black px-1.5 py-2 text-right align-middle font-mono-num whitespace-nowrap">
                  {formatAngkaId(r.pajak)}
                </td>
                <td className="border border-black px-1.5 py-2 text-right align-middle font-mono-num font-bold whitespace-nowrap">
                  {formatAngkaId(r.netto)}
                </td>
                <td className="border border-black px-2 py-1 align-top h-[46px]">
                  <div
                    className={`flex items-start text-[7.2pt] text-slate-800 ${
                      isOdd ? 'justify-start' : 'justify-start pl-10'
                    }`}
                  >
                    <span className="font-mono-num">{r.no}.</span>
                    <span className="ml-1 border-b border-dotted border-slate-400 inline-block w-[48px] mt-[9px]" />
                  </div>
                </td>
              </tr>
            );
          })}
          <tr className="bg-slate-50 font-bold text-[7.9pt] print-break-inside-avoid">
            <td colSpan={3} className="border border-black px-2 py-2 text-right uppercase">
              Jumlah Total ({rows.length} {hasExplicitRecipients ? 'Orang' : 'Baris'})
            </td>
            <td className="border border-black px-1.5 py-2 text-right font-mono-num whitespace-nowrap">
              {formatAngkaId(totalBruto)}
            </td>
            <td className="border border-black px-1.5 py-2 text-right font-mono-num whitespace-nowrap">
              {formatAngkaId(totalPajak)}
            </td>
            <td className="border border-black px-1.5 py-2 text-right font-mono-num whitespace-nowrap">
              {formatAngkaId(totalNetto)}
            </td>
            <td className="border border-black px-2 py-2 text-center text-[7pt] font-normal text-slate-500">
              (Lunas Dibayar)
            </td>
          </tr>
        </tbody>
      </table>

      {/* Terbilang */}
      <div className="mt-2.5 text-[7.9pt] italic border border-black bg-slate-50/70 px-3 py-1.5">
        <strong className="not-italic">Terbilang (Netto Diterima):</strong> #{' '}
        {terbilangRupiah(totalNetto)} #
      </div>

      {/* Signature Block */}
      <div className="grid grid-cols-2 gap-8 mt-8 text-center text-[8.4pt] print-break-inside-avoid">
        <div>
          <div>Mengetahui / Setuju Dibayar,</div>
          <div className="font-bold">Kepala Sekolah</div>
          <div className="h-[60px]" />
          <div className="font-bold uppercase underline">{data.satdikPerwakilan || '-'}</div>
          <div>NIP. {data.pemeriksaNip || '-'}</div>
        </div>
        <div>
          <div>
            {data.kota ? `${data.kota}, ` : ''}
            {data.tanggalBayarFormatted}
          </div>
          <div className="font-bold">Lunas Dibayar / Bendahara,</div>
          <div className="h-[60px]" />
          <div className="font-bold uppercase underline">{data.bendaharaNama || '-'}</div>
          <div>NIP. {data.bendaharaNip || '-'}</div>
        </div>
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* MAIN SUITE COMPONENT + INLINE EDITOR                               */
/* ------------------------------------------------------------------ */
export const BuktiPengadaanSuite: React.FC<SuiteProps> = ({
  activeDoc,
  transaction,
  school,
  vendor,
  siSettings,
  honorEntries,
  isSiplahMode = false,
  override,
  perencanaanOverride,
  daftarHadirTemplates,
  onSaveDaftarHadirTemplate,
  onDeleteDaftarHadirTemplate,
  showEditor,
  onToggleEditor,
  onChangeOverride,
  onResetOverride,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fotoKegiatanInputRef = useRef<HTMLInputElement | null>(null);
  const data = useMemo(
    () => resolveBuktiData(transaction, school, vendor, siSettings, override),
    [transaction, school, vendor, siSettings, override]
  );

  const isHonorOrUpah = useMemo(
    () => !isSiplahMode && isHonorOrUpahTransaction(transaction),
    [isSiplahMode, transaction]
  );
  const isUpahOnly = useMemo(
    () =>
      isHonorOrUpah &&
      isUpahKerjaTransaction(transaction) &&
      !(transaction.honorRecipients && transaction.honorRecipients.length > 0) &&
      !(transaction.jenisTransaksi || '').toLowerCase().includes('honor'),
    [isHonorOrUpah, transaction]
  );
  const isKonsumsi = useMemo(
    () => isKonsumsiTransaction(transaction),
    [transaction]
  );
  const isNotulenRapat = useMemo(
    () => isNotulenRapatTransaction(transaction),
    [transaction]
  );
  const defaultDaftarHadir = useMemo(
    () => buildDefaultDaftarHadirPeserta(siSettings, school, honorEntries),
    [siSettings, school, honorEntries]
  );
  const konsumsiData = useMemo(
    () => resolveKonsumsiDocData(transaction, school, siSettings, override, honorEntries),
    [transaction, school, siSettings, override, honorEntries]
  );

  const hasOverride = Boolean(override && Object.keys(override).length > 0);
  const patch = (p: Partial<BuktiPengadaanOverride>) => {
    onChangeOverride({ ...(override || {}), ...p });
  };

  const compressImageFiles = async (files: File[]): Promise<string[]> => {
    const compressFile = (file: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Gagal membaca gambar'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => resolve(String(reader.result || ''));
          img.onload = () => {
            const maxDim = 1280;
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(String(reader.result || ''));
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          };
          img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
      });
    return Promise.all(files.slice(0, 6).map(compressFile));
  };

  const handleUploadBastImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    try {
      const encoded = await compressImageFiles(files);
      const existing = override?.gambarBastDataUrls || [];
      patch({ gambarBastDataUrls: [...existing, ...encoded] });
    } catch {
      // Ignore failed file
    } finally {
      e.target.value = '';
    }
  };

  const handleUploadFotoKegiatan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    try {
      const encoded = await compressImageFiles(files);
      const existing = override?.fotoKegiatanDataUrls || [];
      patch({ fotoKegiatanDataUrls: [...existing, ...encoded] });
    } catch {
      // Ignore failed file
    } finally {
      e.target.value = '';
    }
  };

  const handleRemoveImage = (idx: number) => {
    const next = (override?.gambarBastDataUrls || []).filter((_, i) => i !== idx);
    patch({ gambarBastDataUrls: next });
  };

  const handleRemoveFotoKegiatan = (idx: number) => {
    const next = (override?.fotoKegiatanDataUrls || []).filter((_, i) => i !== idx);
    patch({ fotoKegiatanDataUrls: next });
  };

  return (
    <div className="space-y-4">
      {/* Screen-only toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg">
        <div className="text-[11px] text-slate-600">
          {isSiplahMode && isKonsumsi ? (
            <>
              Format khusus <strong>Konsumsi (SIPLah)</strong>:{' '}
              <strong>
                Dokumen Perencanaan, Undangan Rapat, Daftar Hadir
                {isNotulenRapat ? ', Notula Rapat' : ''}, &amp; Foto Kegiatan
              </strong>{' '}
              · A4 Portrait Margin 1,5 cm.
            </>
          ) : isHonorOrUpah ? (
            <>
              Format khusus <strong>{isUpahOnly ? 'Upah Kerja' : 'Honor & Upah Kerja'}</strong>:{' '}
              <strong>Dokumen Perencanaan, Daftar Penerima (kolom Tanda Tangan), &amp; Kuitansi</strong>
              {isKonsumsi
                ? `, + Undangan Rapat, Daftar Hadir${isNotulenRapat ? ', Notula Rapat' : ''} & Foto Kegiatan`
                : ''}{' '}
              · A4 Portrait Margin 1,5 cm.
            </>
          ) : (
            <>
              Format <strong>A4 Portrait · Margin 1,5 cm · Fit all columns on one page</strong>.
              {isKonsumsi
                ? ` Termasuk bukti tambahan Konsumsi: Undangan Rapat, Daftar Hadir${isNotulenRapat ? ', Notula Rapat' : ''}, & Foto Kegiatan.`
                : ' Data otomatis dari transaksi, vendor, dan profil sekolah.'}
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isKonsumsi && (
            <>
              <input
                ref={fotoKegiatanInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleUploadFotoKegiatan}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fotoKegiatanInputRef.current?.click()}
                className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium text-amber-950 bg-amber-50 border border-amber-300 rounded hover:bg-amber-100"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Upload Foto Kegiatan ({konsumsiData.fotoKegiatanDataUrls.length})</span>
              </button>
            </>
          )}
          {!isHonorOrUpah && !isSiplahMode && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleUploadBastImages}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Upload Foto BAST ({data.gambarBastDataUrls.length})</span>
              </button>
            </>
          )}
          {hasOverride && (
            <button
              type="button"
              onClick={onResetOverride}
              className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Default</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleEditor}
            className={`inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold rounded border transition-colors ${
              showEditor
                ? 'bg-blue-900 text-white border-blue-900'
                : 'bg-white text-blue-900 border-blue-300 hover:bg-blue-50'
            }`}
          >
            <Pencil className="w-3 h-3" />
            <span>{showEditor ? 'Sembunyikan Edit' : 'Sesuaikan Data'}</span>
          </button>
        </div>
      </div>

      {/* Inline Editor */}
      {showEditor && isHonorOrUpah && (
        <div className="no-print p-4 bg-blue-50/50 border border-blue-200 rounded-lg space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Tanggal Pembayaran
              </label>
              <input
                type="date"
                value={data.tanggalBayar}
                onChange={(e) => patch({ tanggalBayar: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Nomor Kuitansi
              </label>
              <input
                type="text"
                value={data.nomorKuitansi}
                onChange={(e) => patch({ nomorKuitansi: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Kota / Tempat Tanggal
              </label>
              <input
                type="text"
                value={data.kota}
                onChange={(e) => patch({ kota: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Sumber Dana
              </label>
              <input
                type="text"
                value={data.sumberDana}
                onChange={(e) => patch({ sumberDana: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
          </div>
          <div className="text-[11px] text-slate-600">
            Data penerima, nominal Bruto, dan PPh diambil langsung dari transaksi. Untuk menambah atau mengubah daftar penerima, gunakan tombol <strong>Edit Transaksi</strong> di tabel Riwayat.
          </div>
        </div>
      )}

      {showEditor && !isHonorOrUpah && !isSiplahMode && (
        <div className="no-print p-4 bg-blue-50/50 border border-blue-200 rounded-lg space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Nomor SP</label>
              <input
                type="text"
                value={data.nomorSp}
                onChange={(e) => patch({ nomorSp: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Tanggal SP</label>
              <input
                type="date"
                value={data.tanggalSp}
                onChange={(e) => patch({ tanggalSp: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Tanggal BAST / Terima
              </label>
              <input
                type="date"
                value={data.tanggalBast}
                onChange={(e) => patch({ tanggalBast: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Tanggal Bayar / Invoice
              </label>
              <input
                type="date"
                value={data.tanggalBayar}
                onChange={(e) => patch({ tanggalBayar: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Paket Pesanan / Pekerjaan
              </label>
              <input
                type="text"
                value={data.paketPesanan}
                onChange={(e) => patch({ paketPesanan: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Penandatangan Penyedia
              </label>
              <input
                type="text"
                value={data.penyediaPenandatangan}
                onChange={(e) => patch({ penyediaPenandatangan: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Jabatan Penyedia
              </label>
              <input
                type="text"
                value={data.penyediaJabatan}
                onChange={(e) => patch({ penyediaJabatan: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Biaya Pengiriman (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={data.biayaPengiriman}
                onChange={(e) => patch({ biayaPengiriman: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Tarif PPh Pasal 22 (%)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                value={data.tarifPph22Persen}
                onChange={(e) => patch({ tarifPph22Persen: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                No. Rekening
              </label>
              <input
                type="text"
                value={data.virtualAccount}
                onChange={(e) => patch({ virtualAccount: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                NPWP Satdik
              </label>
              <input
                type="text"
                value={data.satdikNpwp}
                onChange={(e) => patch({ satdikNpwp: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs font-mono-num"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Catatan untuk Penjual / Catatan Pesanan
              </label>
              <input
                type="text"
                value={data.catatanPenjual}
                onChange={(e) => patch({ catatanPenjual: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Metode Pengiriman
              </label>
              <input
                type="text"
                value={data.metodePengiriman}
                onChange={(e) => patch({ metodePengiriman: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <label className="flex items-center gap-2 pt-5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={data.aktifkanPpn}
                onChange={(e) => patch({ aktifkanPpn: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-blue-900"
              />
              <span className="text-[11px] font-medium text-slate-800">
                Hitung PPN 12% (PMK 131/2024)
              </span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-blue-200/80">
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Nomor BAST
              </label>
              <input
                type="text"
                value={data.nomorBast}
                onChange={(e) => patch({ nomorBast: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Nomor SHP</label>
              <input
                type="text"
                value={data.nomorShp}
                onChange={(e) => patch({ nomorShp: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Nomor Invoice
              </label>
              <input
                type="text"
                value={data.nomorInvoice}
                onChange={(e) => patch({ nomorInvoice: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Nomor Kuitansi
              </label>
              <input
                type="text"
                value={data.nomorKuitansi}
                onChange={(e) => patch({ nomorKuitansi: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* Konsumsi Meeting Docs Inline Editor */}
      {showEditor && isKonsumsi && (
        <KonsumsiDocEditorPanel
          data={konsumsiData}
          defaultPeserta={defaultDaftarHadir}
          showNotulenFields={isNotulenRapat}
          templates={daftarHadirTemplates}
          onSaveTemplate={onSaveDaftarHadirTemplate}
          onDeleteTemplate={onDeleteDaftarHadirTemplate}
          onPatch={patch}
          onUploadPhotos={handleUploadFotoKegiatan}
        />
      )}

      {/* Printable A4 Portrait Sheets */}
      <div className="doc-print-root flex flex-col items-center gap-5 bg-slate-200/70 p-2.5 sm:p-4 rounded-lg overflow-x-auto touch-scroll-x print:bg-white print:p-0 print:gap-0 print:block print:overflow-visible">
        <div className="flex flex-col items-center gap-5 doc-preview-responsive print:contents">
        {isSiplahMode ? (
          <>
            {activeDoc === 'ALL' && (
              <DokumenPerencanaanPrintBody
                transaction={transaction}
                school={school}
                vendor={vendor}
                settings={siSettings}
                override={perencanaanOverride}
                asDocSheet
              />
            )}
            {isKonsumsi && (activeDoc === 'ALL' || activeDoc === 'UNDANGAN_RAPAT') && (
              <DocUndanganRapat data={konsumsiData} />
            )}
            {isKonsumsi && (activeDoc === 'ALL' || activeDoc === 'DAFTAR_HADIR') && (
              <DocDaftarHadirRapat data={konsumsiData} />
            )}
            {isNotulenRapat && (activeDoc === 'ALL' || activeDoc === 'NOTULEN_RAPAT') && (
              <DocNotulenRapat data={konsumsiData} />
            )}
            {isKonsumsi && (activeDoc === 'ALL' || activeDoc === 'FOTO_KEGIATAN') && (
              <DocFotoKegiatan
                data={konsumsiData}
                onRemoveImage={handleRemoveFotoKegiatan}
              />
            )}
          </>
        ) : isHonorOrUpah ? (
          <>
            {activeDoc === 'ALL' && (
              <DokumenPerencanaanPrintBody
                transaction={transaction}
                school={school}
                vendor={vendor}
                settings={siSettings}
                override={perencanaanOverride}
                asDocSheet
              />
            )}
            {(activeDoc === 'ALL' || activeDoc === 'DAFTAR_HONOR') && (
              <DocDaftarPenerimaHonor
                data={data}
                tx={transaction}
                isUpahOnly={isUpahOnly}
              />
            )}
            {(activeDoc === 'ALL' || activeDoc === 'KUITANSI') && (
              <DocKuitansi
                data={data}
                tx={transaction}
                honorMode={isUpahOnly ? 'UPAH' : 'HONOR'}
              />
            )}
            {isKonsumsi && (activeDoc === 'ALL' || activeDoc === 'UNDANGAN_RAPAT') && (
              <DocUndanganRapat data={konsumsiData} />
            )}
            {isKonsumsi && (activeDoc === 'ALL' || activeDoc === 'DAFTAR_HADIR') && (
              <DocDaftarHadirRapat data={konsumsiData} />
            )}
            {isNotulenRapat && (activeDoc === 'ALL' || activeDoc === 'NOTULEN_RAPAT') && (
              <DocNotulenRapat data={konsumsiData} />
            )}
            {isKonsumsi && (activeDoc === 'ALL' || activeDoc === 'FOTO_KEGIATAN') && (
              <DocFotoKegiatan
                data={konsumsiData}
                onRemoveImage={handleRemoveFotoKegiatan}
              />
            )}
          </>
        ) : (
          <>
            {(activeDoc === 'ALL' || activeDoc === 'SP') && <DocSuratPesanan data={data} />}
            {(activeDoc === 'ALL' || activeDoc === 'BAST') && <DocBast data={data} />}
            {(activeDoc === 'ALL' || activeDoc === 'GAMBAR_BAST') && (
              <DocGambarBast data={data} onRemoveImage={handleRemoveImage} />
            )}
            {(activeDoc === 'ALL' || activeDoc === 'SHP') && <DocShp data={data} />}
            {(activeDoc === 'ALL' || activeDoc === 'PROFORMA') && (
              <DocInvoiceBase data={data} mode="PROFORMA" />
            )}
            {(activeDoc === 'ALL' || activeDoc === 'INVOICE') && (
              <DocInvoiceBase data={data} mode="INVOICE" />
            )}
            {(activeDoc === 'ALL' || activeDoc === 'KUITANSI') && (
              <DocKuitansi data={data} tx={transaction} />
            )}
            {isKonsumsi && (activeDoc === 'ALL' || activeDoc === 'UNDANGAN_RAPAT') && (
              <DocUndanganRapat data={konsumsiData} />
            )}
            {isKonsumsi && (activeDoc === 'ALL' || activeDoc === 'DAFTAR_HADIR') && (
              <DocDaftarHadirRapat data={konsumsiData} />
            )}
            {isNotulenRapat && (activeDoc === 'ALL' || activeDoc === 'NOTULEN_RAPAT') && (
              <DocNotulenRapat data={konsumsiData} />
            )}
            {isKonsumsi && (activeDoc === 'ALL' || activeDoc === 'FOTO_KEGIATAN') && (
              <DocFotoKegiatan
                data={konsumsiData}
                onRemoveImage={handleRemoveFotoKegiatan}
              />
            )}
          </>
        )}
        </div>
      </div>
    </div>
  );
};
