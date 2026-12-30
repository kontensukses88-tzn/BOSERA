import React, { useRef } from 'react';
import { ImagePlus, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  BuktiPengadaanOverride,
  DaftarHadirPesertaEntry,
  RealisasiTransaction,
  StandingInstructionSettings,
} from '../../types/realisasi';
import { HonorEntry, SchoolProfile } from '../../types/rkas';
import { formatTanggalIndo, getPartsTanggalIndo } from '../../utils/terbilang';
import { KabupatenLogo } from './KabupatenLogo';

export interface ResolvedKonsumsiDocData {
  kabClean: string;
  namaSekolah: string;
  alamatSekolah: string;
  kota: string;
  tahun: number;
  kepsekNama: string;
  kepsekNip: string;
  bendaharaNama: string;
  bendaharaNip: string;
  logoKiriDataUrl: string;
  logoKananDataUrl: string;
  undanganNomor: string;
  undanganSifat: string;
  undanganLampiran: string;
  undanganPerihal: string;
  undanganTujuan: string;
  undanganTanggal: string;
  undanganTanggalFormatted: string;
  rapatHariTanggal: string;
  rapatHariLabel: string;
  rapatTanggalFormatted: string;
  rapatWaktu: string;
  rapatTempat: string;
  rapatAgenda: string;
  peserta: DaftarHadirPesertaEntry[];
  fotoKegiatanDataUrls: string[];
}

function buildDefaultAgenda(tx: RealisasiTransaction): string {
  const kegiatanList = Array.from(
    new Set(
      (tx.items || [])
        .map((it) => (it.uraianKegiatan || '').trim())
        .filter(Boolean)
    )
  );
  if (kegiatanList.length > 0) {
    return kegiatanList.slice(0, 2).join('; ');
  }
  const ket = (tx.keterangan || '').trim();
  if (ket) return ket;
  return 'Rapat Koordinasi Pelaksanaan Program BOSP';
}

export function buildDefaultDaftarHadirPeserta(
  siSettings: StandingInstructionSettings,
  school: SchoolProfile,
  honorEntries?: HonorEntry[]
): DaftarHadirPesertaEntry[] {
  const result: DaftarHadirPesertaEntry[] = [];
  const seenNames = new Set<string>();

  const pushUnique = (id: string, namaRaw: string, jabatanRaw: string) => {
    const nama = (namaRaw || '').trim();
    const jabatan = (jabatanRaw || '').trim() || 'Guru / Tenaga Pendidik';
    if (!nama) return;
    const key = nama.toLowerCase().replace(/\s+/g, ' ');
    if (seenNames.has(key)) return;
    seenNames.add(key);
    result.push({ id, nama, jabatan });
  };

  pushUnique(
    'peserta-kepsek',
    siSettings.kepsekNama || school.nama_kepsek || '',
    'Kepala Sekolah'
  );
  pushUnique(
    'peserta-bendahara',
    siSettings.bendaharaNama || school.nama_bendahara || '',
    'Bendahara BOSP'
  );

  if (Array.isArray(honorEntries)) {
    honorEntries.forEach((h, idx) => {
      pushUnique(
        h.id || `peserta-honor-${idx}`,
        h.nama || '',
        h.jabatan || 'Guru / Tenaga Pendidik'
      );
    });
  }

  // Ensure at least 6 clean rows for handwritten attendance if school has few entries
  while (result.length < 6) {
    result.push({
      id: `peserta-blank-${result.length + 1}`,
      nama: '',
      jabatan: '',
    });
  }

  return result;
}

export function resolveKonsumsiDocData(
  tx: RealisasiTransaction,
  school: SchoolProfile,
  siSettings: StandingInstructionSettings,
  override: BuktiPengadaanOverride | undefined,
  honorEntries?: HonorEntry[]
): ResolvedKonsumsiDocData {
  const namaSekolah = (siSettings.namaSekolah || school.nama_sekolah || 'NAMA SEKOLAH').trim();
  const kabRaw = (siSettings.kabupaten || '').trim();
  const kabClean = kabRaw.replace(/^KABUPATEN\s+/i, '').trim();
  const alamatSekolah = (siSettings.alamatSekolah || '').trim();
  const kota = (
    override?.kota ||
    siSettings.kotaSurat ||
    siSettings.kecamatan ||
    school.kecamatan ||
    kabClean ||
    ''
  ).trim();

  const txDate = (tx.tanggal || new Date().toISOString().slice(0, 10)).trim();
  const tahun =
    Number(txDate.slice(0, 4)) || school.tahun_anggaran || new Date().getFullYear();

  const undanganTanggal = (override?.undanganTanggal ?? txDate).trim();
  const rapatHariTanggal = (override?.rapatHariTanggal ?? txDate).trim();
  const rapatParts = getPartsTanggalIndo(rapatHariTanggal);

  const defaultNomor = `005/${(tx.noBukti || '001').trim()}/UND/${tahun}`;
  const defaultAgenda = buildDefaultAgenda(tx);

  const peserta =
    Array.isArray(override?.daftarHadirPeserta) && override!.daftarHadirPeserta.length > 0
      ? override!.daftarHadirPeserta
      : buildDefaultDaftarHadirPeserta(siSettings, school, honorEntries);

  return {
    kabClean,
    namaSekolah,
    alamatSekolah,
    kota,
    tahun,
    kepsekNama: (siSettings.kepsekNama || school.nama_kepsek || '-').trim(),
    kepsekNip: (siSettings.kepsekNip || school.nip_kepsek || '-').trim(),
    bendaharaNama: (siSettings.bendaharaNama || school.nama_bendahara || '-').trim(),
    bendaharaNip: (siSettings.bendaharaNip || school.nip_bendahara || '-').trim(),
    logoKiriDataUrl: siSettings.logoKiriDataUrl || '',
    logoKananDataUrl: siSettings.logoKananDataUrl || '',
    undanganNomor: (override?.undanganNomor ?? defaultNomor).trim(),
    undanganSifat: (override?.undanganSifat ?? 'Penting').trim(),
    undanganLampiran: (override?.undanganLampiran ?? '-').trim(),
    undanganPerihal: (
      override?.undanganPerihal ?? 'Undangan Rapat Pelaksanaan Program BOSP'
    ).trim(),
    undanganTujuan: (
      override?.undanganTujuan ?? `Bapak / Ibu Guru & Staf Pegawai ${namaSekolah}`
    ).trim(),
    undanganTanggal,
    undanganTanggalFormatted: formatTanggalIndo(undanganTanggal),
    rapatHariTanggal,
    rapatHariLabel: rapatParts.hari,
    rapatTanggalFormatted: formatTanggalIndo(rapatHariTanggal),
    rapatWaktu: (override?.rapatWaktu ?? '09:00 WIB s.d Selesai').trim(),
    rapatTempat: (override?.rapatTempat ?? `Ruang Rapat ${namaSekolah}`).trim(),
    rapatAgenda: (override?.rapatAgenda ?? defaultAgenda).trim(),
    peserta,
    fotoKegiatanDataUrls: override?.fotoKegiatanDataUrls || [],
  };
}

/* ------------------------------------------------------------------ */
/* SHARED KOP SURAT                                                   */
/* ------------------------------------------------------------------ */
const KopSuratKonsumsi: React.FC<{ data: ResolvedKonsumsiDocData }> = ({ data }) => (
  <div className="flex items-center justify-between gap-3 pb-2 border-b-[2.5px] border-black mb-4">
    <div className="w-[64px] h-[64px] shrink-0 flex items-center justify-center">
      <KabupatenLogo customLogoUrl={data.logoKiriDataUrl} sizePx={60} />
    </div>
    <div className="flex-1 text-center leading-tight">
      <div className="text-[11pt] font-bold uppercase tracking-wide text-black">
        PEMERINTAH KABUPATEN {data.kabClean ? data.kabClean.toUpperCase() : '...'}
      </div>
      <div className="text-[14pt] font-extrabold uppercase mt-0.5 text-black">
        {data.namaSekolah}
      </div>
      {data.alamatSekolah && (
        <div className="text-[7.5pt] mt-0.5 text-black whitespace-pre-line">
          {data.alamatSekolah}
        </div>
      )}
    </div>
    <div className="w-[64px] h-[64px] shrink-0 flex items-center justify-center">
      {data.logoKananDataUrl ? (
        <img
          src={data.logoKananDataUrl}
          alt="Logo Sekolah"
          className="max-w-[60px] max-h-[60px] object-contain"
        />
      ) : null}
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/* 1. UNDANGAN RAPAT                                                  */
/* ------------------------------------------------------------------ */
export const DocUndanganRapat: React.FC<{ data: ResolvedKonsumsiDocData }> = ({ data }) => (
  <section className="doc-sheet doc-sheet-portrait bg-white text-black font-sans text-[10pt] leading-[1.45]">
    <KopSuratKonsumsi data={data} />

    {/* Meta Nomor / Sifat / Lampiran / Perihal + Tanggal kanan */}
    <div className="flex items-start justify-between gap-4 mb-5">
      <table className="border-collapse text-[9.8pt] leading-[1.4]">
        <tbody>
          <tr>
            <td className="pr-3 py-0.5 align-top font-semibold whitespace-nowrap w-[84px]">
              Nomor
            </td>
            <td className="py-0.5 align-top">: {data.undanganNomor}</td>
          </tr>
          <tr>
            <td className="pr-3 py-0.5 align-top font-semibold whitespace-nowrap">Sifat</td>
            <td className="py-0.5 align-top">: {data.undanganSifat}</td>
          </tr>
          <tr>
            <td className="pr-3 py-0.5 align-top font-semibold whitespace-nowrap">Lampiran</td>
            <td className="py-0.5 align-top">: {data.undanganLampiran}</td>
          </tr>
          <tr>
            <td className="pr-3 py-0.5 align-top font-semibold whitespace-nowrap">Perihal</td>
            <td className="py-0.5 align-top font-bold">: {data.undanganPerihal}</td>
          </tr>
        </tbody>
      </table>
      <div className="text-[9.8pt] whitespace-nowrap pt-0.5">
        {data.kota ? `${data.kota}, ` : ''}
        {data.undanganTanggalFormatted}
      </div>
    </div>

    {/* Tujuan */}
    <div className="mb-5 text-[9.8pt] leading-[1.5]">
      <div>Kepada Yth.</div>
      <div className="font-bold mt-2">{data.undanganTujuan}</div>
      <div className="mt-2">di Tempat</div>
    </div>

    {/* Isi Surat */}
    <div className="text-[9.8pt] leading-[1.55] space-y-3.5 text-justify">
      <p>Dengan hormat,</p>
      <p>
        Sehubungan dengan pelaksanaan program kegiatan Bantuan Operasional Satuan Pendidikan
        (BOSP) tahun anggaran {data.tahun}, kami mengundang Bapak/Ibu untuk dapat hadir dalam
        rapat koordinasi yang akan dilaksanakan pada:
      </p>

      <table className="border-collapse ml-6 text-[9.8pt] leading-[1.5]">
        <tbody>
          <tr>
            <td className="py-0.5 pr-4 font-semibold whitespace-nowrap align-top w-[128px]">
              Hari / Tanggal
            </td>
            <td className="py-0.5 align-top">
              : {data.rapatHariLabel}, {data.rapatTanggalFormatted}
            </td>
          </tr>
          <tr>
            <td className="py-0.5 pr-4 font-semibold whitespace-nowrap align-top">Waktu</td>
            <td className="py-0.5 align-top">: {data.rapatWaktu}</td>
          </tr>
          <tr>
            <td className="py-0.5 pr-4 font-semibold whitespace-nowrap align-top">Tempat</td>
            <td className="py-0.5 align-top">: {data.rapatTempat}</td>
          </tr>
          <tr>
            <td className="py-0.5 pr-4 font-semibold whitespace-nowrap align-top">
              Agenda Rapat
            </td>
            <td className="py-0.5 align-top">: {data.rapatAgenda}</td>
          </tr>
        </tbody>
      </table>

      <p>
        Mengingat pentingnya acara tersebut, kami memohon kehadiran Bapak/Ibu tepat pada
        waktunya. Demikian surat undangan ini kami sampaikan, atas perhatian dan kerjasamanya
        kami ucapkan terima kasih.
      </p>
    </div>

    {/* Tanda Tangan Kepala Sekolah */}
    <div className="mt-14 flex justify-end print-break-inside-avoid">
      <div className="w-[260px] text-center text-[9.8pt] leading-[1.4]">
        <div>Kepala {data.namaSekolah}</div>
        <div className="h-[68px]" />
        <div className="font-bold underline">{data.kepsekNama}</div>
        <div>NIP. {data.kepsekNip}</div>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* 2. DAFTAR HADIR RAPAT                                              */
/* ------------------------------------------------------------------ */
export const DocDaftarHadirRapat: React.FC<{ data: ResolvedKonsumsiDocData }> = ({ data }) => (
  <section className="doc-sheet doc-sheet-portrait bg-white text-black font-sans text-[9.5pt] leading-[1.35]">
    <KopSuratKonsumsi data={data} />

    {/* Judul */}
    <div className="text-center font-bold uppercase underline text-[11.5pt] tracking-wide mb-3.5">
      DAFTAR HADIR RAPAT
    </div>

    {/* Info Rapat */}
    <table className="border-collapse mb-3.5 text-[9.3pt] leading-[1.45]">
      <tbody>
        <tr>
          <td className="pr-4 py-0.5 font-semibold whitespace-nowrap align-top w-[124px]">
            Hari / Tanggal
          </td>
          <td className="py-0.5 align-top">
            : {data.rapatHariLabel}, {data.rapatTanggalFormatted}
          </td>
        </tr>
        <tr>
          <td className="pr-4 py-0.5 font-semibold whitespace-nowrap align-top">Tempat</td>
          <td className="py-0.5 align-top">: {data.rapatTempat}</td>
        </tr>
        <tr>
          <td className="pr-4 py-0.5 font-semibold whitespace-nowrap align-top">Agenda Rapat</td>
          <td className="py-0.5 align-top">: {data.rapatAgenda}</td>
        </tr>
      </tbody>
    </table>

    {/* Tabel Peserta dengan Tanda Tangan Zig-Zag */}
    <table className="doc-table table-fixed text-[9pt]">
      <thead>
        <tr className="bg-slate-100 print:bg-white font-bold text-center">
          <th className="w-[7%] py-2 px-1">NO</th>
          <th className="w-[41%] py-2 px-2">NAMA PESERTA</th>
          <th className="w-[26%] py-2 px-2">JABATAN</th>
          <th colSpan={2} className="w-[26%] py-2 px-2">
            TANDA TANGAN
          </th>
        </tr>
      </thead>
      <tbody>
        {data.peserta.map((p, idx) => {
          const nomor = idx + 1;
          const isOdd = nomor % 2 === 1;
          return (
            <tr key={p.id || `dh-${idx}`}>
              <td className="text-center py-2.5 px-1 font-mono-num">{nomor}</td>
              <td className="py-2.5 px-2.5 font-semibold break-words">
                {p.nama || '\u00A0'}
              </td>
              <td className="py-2.5 px-2 break-words">{p.jabatan || '\u00A0'}</td>
              <td className="py-2.5 px-2 text-[8pt] align-middle whitespace-nowrap">
                {isOdd ? `${nomor}. .........` : ''}
              </td>
              <td className="py-2.5 px-2 text-[8pt] align-middle whitespace-nowrap">
                {!isOdd ? `${nomor}. .........` : ''}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>

    {/* Tanda Tangan Bawah */}
    <div className="mt-10 grid grid-cols-2 gap-8 text-center text-[9.3pt] leading-[1.4] print-break-inside-avoid">
      <div>
        <div>Notulis / Bendahara,</div>
        <div className="h-[64px]" />
        <div className="font-bold underline">{data.bendaharaNama}</div>
        <div>NIP. {data.bendaharaNip}</div>
      </div>
      <div>
        <div>Mengetahui,</div>
        <div>Kepala Sekolah</div>
        <div className="h-[48px]" />
        <div className="font-bold underline">{data.kepsekNama}</div>
        <div>NIP. {data.kepsekNip}</div>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* 3. FOTO KEGIATAN                                                   */
/* ------------------------------------------------------------------ */
export const DocFotoKegiatan: React.FC<{
  data: ResolvedKonsumsiDocData;
  onRemoveImage?: (idx: number) => void;
}> = ({ data, onRemoveImage }) => (
  <section className="doc-sheet doc-sheet-portrait bg-white text-black font-sans text-[9.5pt] leading-[1.35]">
    <KopSuratKonsumsi data={data} />

    {/* Judul */}
    <div className="text-center font-bold uppercase underline text-[11.5pt] tracking-wide mb-3.5">
      DOKUMENTASI FOTO KEGIATAN
    </div>

    {/* Ringkasan Rapat */}
    <table className="border-collapse mb-5 text-[9.2pt] leading-[1.45]">
      <tbody>
        <tr>
          <td className="pr-4 py-0.5 font-semibold whitespace-nowrap align-top w-[124px]">
            Hari / Tanggal
          </td>
          <td className="py-0.5 align-top">
            : {data.rapatHariLabel}, {data.rapatTanggalFormatted}
          </td>
        </tr>
        <tr>
          <td className="pr-4 py-0.5 font-semibold whitespace-nowrap align-top">Waktu</td>
          <td className="py-0.5 align-top">: {data.rapatWaktu}</td>
        </tr>
        <tr>
          <td className="pr-4 py-0.5 font-semibold whitespace-nowrap align-top">Tempat</td>
          <td className="py-0.5 align-top">: {data.rapatTempat}</td>
        </tr>
        <tr>
          <td className="pr-4 py-0.5 font-semibold whitespace-nowrap align-top">
            Agenda / Kegiatan
          </td>
          <td className="py-0.5 align-top">: {data.rapatAgenda}</td>
        </tr>
      </tbody>
    </table>

    {data.fotoKegiatanDataUrls.length === 0 ? (
      <div className="grid grid-cols-2 gap-4">
        {[1, 2].map((n) => (
          <div
            key={`foto-empty-${n}`}
            className="aspect-[4/3] rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 print:bg-white flex flex-col items-center justify-center text-center p-5 text-slate-500 print:text-slate-400"
          >
            <ImagePlus className="w-7 h-7 mb-2 text-slate-400 no-print" />
            <div className="text-[9pt] font-medium">Foto Dokumentasi {n}</div>
            <div className="text-[7.5pt] mt-1 no-print">
              Klik <strong>Upload Foto Kegiatan</strong> untuk menambahkan foto rapat.
            </div>
          </div>
        ))}
      </div>
    ) : (
      <div
        className={`grid gap-4 ${
          data.fotoKegiatanDataUrls.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
        }`}
      >
        {data.fotoKegiatanDataUrls.map((src, idx) => (
          <figure
            key={`keg-img-${idx}`}
            className="relative border border-black bg-white overflow-hidden print-break-inside-avoid"
          >
            <img
              src={src}
              alt={`Foto Kegiatan ${idx + 1}`}
              className={`w-full object-contain bg-white ${
                data.fotoKegiatanDataUrls.length === 1 ? 'max-h-[155mm]' : 'h-[78mm]'
              }`}
            />
            <figcaption className="border-t border-black px-2 py-1 text-center text-[8pt] font-medium">
              Foto Kegiatan {idx + 1} — {data.rapatAgenda}
            </figcaption>
            {onRemoveImage && (
              <button
                type="button"
                onClick={() => onRemoveImage(idx)}
                title="Hapus foto kegiatan"
                className="no-print absolute top-2 right-2 p-1.5 bg-red-600 text-white rounded-md shadow hover:bg-red-700"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </figure>
        ))}
      </div>
    )}

    {/* Tanda tangan pengesahan */}
    <div className="mt-10 grid grid-cols-2 gap-8 text-center text-[9.3pt] leading-[1.4] print-break-inside-avoid">
      <div>
        <div>Mengetahui,</div>
        <div>Kepala Sekolah</div>
        <div className="h-[58px]" />
        <div className="font-bold underline">{data.kepsekNama}</div>
        <div>NIP. {data.kepsekNip}</div>
      </div>
      <div>
        <div>
          {data.kota ? `${data.kota}, ` : ''}
          {data.rapatTanggalFormatted}
        </div>
        <div>Bendahara BOSP</div>
        <div className="h-[58px]" />
        <div className="font-bold underline">{data.bendaharaNama}</div>
        <div>NIP. {data.bendaharaNip}</div>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* INLINE EDITOR PANEL FOR KONSUMSI MEETING DOCS                      */
/* ------------------------------------------------------------------ */
interface KonsumsiDocEditorPanelProps {
  data: ResolvedKonsumsiDocData;
  defaultPeserta: DaftarHadirPesertaEntry[];
  onPatch: (p: Partial<BuktiPengadaanOverride>) => void;
  onUploadPhotos: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export const KonsumsiDocEditorPanel: React.FC<KonsumsiDocEditorPanelProps> = ({
  data,
  defaultPeserta,
  onPatch,
  onUploadPhotos,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);

  const updatePeserta = (idx: number, field: 'nama' | 'jabatan', value: string) => {
    const next = data.peserta.map((p, i) => (i === idx ? { ...p, [field]: value } : p));
    onPatch({ daftarHadirPeserta: next });
  };

  const addPeserta = () => {
    const next: DaftarHadirPesertaEntry[] = [
      ...data.peserta,
      { id: `peserta-${Date.now()}`, nama: '', jabatan: 'Guru / Anggota' },
    ];
    onPatch({ daftarHadirPeserta: next });
  };

  const removePeserta = (idx: number) => {
    const next = data.peserta.filter((_, i) => i !== idx);
    onPatch({ daftarHadirPeserta: next });
  };

  const resetPeserta = () => {
    onPatch({ daftarHadirPeserta: defaultPeserta });
  };

  return (
    <div className="no-print p-4 bg-amber-50/60 border border-amber-200 rounded-lg space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-amber-950">
          Pengaturan Dokumen Rapat &amp; Konsumsi (Undangan, Daftar Hadir, Foto Kegiatan)
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            onChange={onUploadPhotos}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-amber-950 bg-white border border-amber-300 rounded hover:bg-amber-100"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Upload Foto Kegiatan ({data.fotoKegiatanDataUrls.length})</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Nomor Surat Undangan
          </label>
          <input
            type="text"
            value={data.undanganNomor}
            onChange={(e) => onPatch({ undanganNomor: e.target.value })}
            className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">Sifat</label>
          <input
            type="text"
            value={data.undanganSifat}
            onChange={(e) => onPatch({ undanganSifat: e.target.value })}
            className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">Lampiran</label>
          <input
            type="text"
            value={data.undanganLampiran}
            onChange={(e) => onPatch({ undanganLampiran: e.target.value })}
            className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Tanggal Surat Undangan
          </label>
          <input
            type="date"
            value={data.undanganTanggal}
            onChange={(e) => onPatch({ undanganTanggal: e.target.value })}
            className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-slate-700 mb-1">Perihal</label>
          <input
            type="text"
            value={data.undanganPerihal}
            onChange={(e) => onPatch({ undanganPerihal: e.target.value })}
            className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Kepada Yth. (Tujuan Undangan)
          </label>
          <input
            type="text"
            value={data.undanganTujuan}
            onChange={(e) => onPatch({ undanganTujuan: e.target.value })}
            className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Hari / Tanggal Rapat
          </label>
          <input
            type="date"
            value={data.rapatHariTanggal}
            onChange={(e) => onPatch({ rapatHariTanggal: e.target.value })}
            className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">Waktu Rapat</label>
          <input
            type="text"
            value={data.rapatWaktu}
            onChange={(e) => onPatch({ rapatWaktu: e.target.value })}
            className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Tempat Rapat
          </label>
          <input
            type="text"
            value={data.rapatTempat}
            onChange={(e) => onPatch({ rapatTempat: e.target.value })}
            className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-4">
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Agenda Rapat
          </label>
          <input
            type="text"
            value={data.rapatAgenda}
            onChange={(e) => onPatch({ rapatAgenda: e.target.value })}
            className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
          />
        </div>
      </div>

      {/* Daftar Peserta */}
      <div className="pt-2 border-t border-amber-200/80 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-semibold text-slate-800">
            Peserta Daftar Hadir ({data.peserta.length} baris)
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={resetPeserta}
              className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Isi Otomatis</span>
            </button>
            <button
              type="button"
              onClick={addPeserta}
              className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-900 rounded hover:bg-blue-800"
            >
              <Plus className="w-3 h-3" />
              <span>Tambah Peserta</span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
          {data.peserta.map((p, idx) => (
            <div key={p.id || `edit-p-${idx}`} className="flex items-center gap-1.5">
              <span className="w-5 text-center text-[11px] font-mono-num text-slate-500 shrink-0">
                {idx + 1}.
              </span>
              <input
                type="text"
                value={p.nama}
                placeholder="Nama Peserta"
                onChange={(e) => updatePeserta(idx, 'nama', e.target.value)}
                className="flex-1 min-w-0 h-7 px-2 bg-white border border-slate-300 rounded text-[11px]"
              />
              <input
                type="text"
                value={p.jabatan}
                placeholder="Jabatan"
                onChange={(e) => updatePeserta(idx, 'jabatan', e.target.value)}
                className="w-36 h-7 px-2 bg-white border border-slate-300 rounded text-[11px]"
              />
              <button
                type="button"
                onClick={() => removePeserta(idx)}
                title="Hapus baris"
                className="p-1 text-red-600 hover:bg-red-50 rounded shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
