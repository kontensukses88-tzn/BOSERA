import React, { useRef, useState } from 'react';
import { BookmarkPlus, Check, ImagePlus, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  BuktiPengadaanOverride,
  DaftarHadirPesertaEntry,
  DaftarHadirTemplate,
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
  notulenPimpinan: string;
  notulenNotulis: string;
  notulenSusunanAcara: string;
  notulenUraianHasil: string;
  notulenKesimpulan: string;
  notulenTindakLanjut: string;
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

  const kepsekNama = (siSettings.kepsekNama || school.nama_kepsek || '-').trim();
  const bendaharaNama = (siSettings.bendaharaNama || school.nama_bendahara || '-').trim();

  const defaultSusunanAcara = [
    '1. Pembukaan',
    '2. Sambutan dan arahan Kepala Sekolah',
    `3. Pembahasan agenda: ${defaultAgenda}`,
    '4. Tanya jawab dan diskusi peserta rapat',
    '5. Kesimpulan dan penutup',
  ].join('\n');

  const itemDescriptions = Array.from(
    new Set(
      (tx.items || [])
        .map((it) => (it.uraianCustom || it.namaBarang || '').trim())
        .filter(Boolean)
    )
  );
  const itemSummaryText =
    itemDescriptions.length > 0
      ? ` termasuk dukungan kebutuhan kegiatan (${itemDescriptions.slice(0, 3).join(', ')}${itemDescriptions.length > 3 ? ', dan lainnya' : ''})`
      : '';

  const defaultUraianHasil = `Rapat dipimpin oleh ${kepsekNama} selaku Kepala ${namaSekolah}. Dalam pembahasan rapat koordinasi pelaksanaan program BOSP Tahun Anggaran ${tahun}, dibahas mengenai ${defaultAgenda}${itemSummaryText}. Peserta rapat menyampaikan masukan, evaluasi pelaksanaan kegiatan, serta langkah teknis agar kegiatan berjalan tertib, efektif, dan sesuai dengan ketentuan RKAS serta petunjuk teknis BOSP yang berlaku.`;

  const defaultKesimpulan = [
    `1. Seluruh peserta rapat menyepakati pelaksanaan kegiatan "${defaultAgenda}" sesuai dengan jadwal dan anggaran pada RKAS Tahun ${tahun}.`,
    '2. Pelaksanaan dan administrasi pertanggungjawaban (SPJ) dilaksanakan secara tertib, transparan, dan tepat waktu oleh pengelola BOSP.',
    '3. Koordinasi antar guru dan tenaga kependidikan terus ditingkatkan untuk mendukung kelancaran kegiatan.',
  ].join('\n');

  const defaultTindakLanjut =
    'Hasil rapat segera ditindaklanjuti sesuai pembagian tugas masing-masing dan didokumentasikan sebagai bagian dari laporan pertanggungjawaban dana BOSP.';

  return {
    kabClean,
    namaSekolah,
    alamatSekolah,
    kota,
    tahun,
    kepsekNama,
    kepsekNip: (siSettings.kepsekNip || school.nip_kepsek || '-').trim(),
    bendaharaNama,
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
    notulenPimpinan: (override?.notulenPimpinan ?? kepsekNama).trim(),
    notulenNotulis: (override?.notulenNotulis ?? bendaharaNama).trim(),
    notulenSusunanAcara: (override?.notulenSusunanAcara ?? defaultSusunanAcara).trim(),
    notulenUraianHasil: (override?.notulenUraianHasil ?? defaultUraianHasil).trim(),
    notulenKesimpulan: (override?.notulenKesimpulan ?? defaultKesimpulan).trim(),
    notulenTindakLanjut: (override?.notulenTindakLanjut ?? defaultTindakLanjut).trim(),
  };
}

/* ------------------------------------------------------------------ */
/* SHARED KOP SURAT                                                   */
/* ------------------------------------------------------------------ */
export const KopSuratKonsumsi: React.FC<{ data: ResolvedKonsumsiDocData }> = ({ data }) => (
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
/* 3. NOTULA RAPAT (KHUSUS KODE REKENING 5.1.02.01.01.0052 & 0055)   */
/* ------------------------------------------------------------------ */
export const DocNotulenRapat: React.FC<{ data: ResolvedKonsumsiDocData }> = ({ data }) => {
  const jumlahHadir = data.peserta.filter((p) => (p.nama || '').trim().length > 0).length;
  return (
    <section className="doc-sheet doc-sheet-portrait bg-white text-black font-sans text-[9.5pt] leading-[1.45]">
      <KopSuratKonsumsi data={data} />

      {/* Judul */}
      <div className="text-center font-bold uppercase underline text-[11.5pt] tracking-wide mb-4">
        NOTULA RAPAT
      </div>

      {/* Identitas Rapat */}
      <table className="border-collapse mb-4 text-[9.3pt] leading-[1.45] w-full">
        <tbody>
          <tr>
            <td className="pr-4 py-0.5 font-semibold whitespace-nowrap align-top w-[150px]">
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
              Agenda Rapat
            </td>
            <td className="py-0.5 align-top font-semibold">: {data.rapatAgenda}</td>
          </tr>
          <tr>
            <td className="pr-4 py-0.5 font-semibold whitespace-nowrap align-top">
              Pimpinan Rapat
            </td>
            <td className="py-0.5 align-top">: {data.notulenPimpinan}</td>
          </tr>
          <tr>
            <td className="pr-4 py-0.5 font-semibold whitespace-nowrap align-top">Notulis</td>
            <td className="py-0.5 align-top">: {data.notulenNotulis}</td>
          </tr>
          <tr>
            <td className="pr-4 py-0.5 font-semibold whitespace-nowrap align-top">
              Jumlah Peserta
            </td>
            <td className="py-0.5 align-top">
              : {jumlahHadir > 0 ? `${jumlahHadir} orang (Daftar Hadir Terlampir)` : 'Daftar Hadir Terlampir'}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Isi Notula */}
      <div className="space-y-3.5 text-[9.3pt] leading-[1.5]">
        <div className="print-break-inside-avoid">
          <div className="font-bold mb-1">A. Susunan Acara</div>
          <div className="pl-5 whitespace-pre-line text-justify">
            {data.notulenSusunanAcara}
          </div>
        </div>

        <div className="print-break-inside-avoid">
          <div className="font-bold mb-1">B. Uraian / Jalannya Rapat</div>
          <div className="pl-5 whitespace-pre-line text-justify">
            {data.notulenUraianHasil}
          </div>
        </div>

        <div className="print-break-inside-avoid">
          <div className="font-bold mb-1">C. Kesimpulan / Keputusan Rapat</div>
          <div className="pl-5 whitespace-pre-line text-justify">
            {data.notulenKesimpulan}
          </div>
        </div>

        <div className="print-break-inside-avoid">
          <div className="font-bold mb-1">D. Tindak Lanjut &amp; Penutup</div>
          <div className="pl-5 whitespace-pre-line text-justify">
            {data.notulenTindakLanjut}
          </div>
          <p className="pl-5 mt-2 text-justify">
            Demikian notula rapat ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana
            mestinya.
          </p>
        </div>
      </div>

      {/* Tanda Tangan */}
      <div className="mt-10 grid grid-cols-2 gap-8 text-center text-[9.3pt] leading-[1.4] print-break-inside-avoid">
        <div>
          <div className="h-[18px]" />
          <div>Mengetahui,</div>
          <div>Pimpinan Rapat / Kepala Sekolah</div>
          <div className="h-[58px]" />
          <div className="font-bold underline">{data.kepsekNama}</div>
          <div>NIP. {data.kepsekNip}</div>
        </div>
        <div>
          <div>
            {data.kota ? `${data.kota}, ` : ''}
            {data.rapatTanggalFormatted}
          </div>
          <div>Notulis / Bendahara,</div>
          <div className="h-[74px]" />
          <div className="font-bold underline">{data.bendaharaNama}</div>
          <div>NIP. {data.bendaharaNip}</div>
        </div>
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* 4. FOTO KEGIATAN                                                   */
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
  showNotulenFields?: boolean;
  templates?: DaftarHadirTemplate[];
  onSaveTemplate?: (nama: string, peserta: DaftarHadirPesertaEntry[]) => void;
  onDeleteTemplate?: (id: string) => void;
  onPatch: (p: Partial<BuktiPengadaanOverride>) => void;
  onUploadPhotos: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export const KonsumsiDocEditorPanel: React.FC<KonsumsiDocEditorPanelProps> = ({
  data,
  defaultPeserta,
  showNotulenFields = false,
  templates = [],
  onSaveTemplate,
  onDeleteTemplate,
  onPatch,
  onUploadPhotos,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [showSaveTemplateForm, setShowSaveTemplateForm] = useState<boolean>(false);
  const [templateNameInput, setTemplateNameInput] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);

  const flashNotice = (msg: string) => {
    setTemplateNotice(msg);
    setTimeout(() => setTemplateNotice((cur) => (cur === msg ? null : cur)), 3000);
  };

  const activeTemplate =
    templates.find((t) => t.id === selectedTemplateId) || templates[0] || null;

  const clonePesertaList = (
    list: DaftarHadirPesertaEntry[]
  ): DaftarHadirPesertaEntry[] =>
    list.map((p, idx) => ({
      id: `peserta-${Date.now()}-${idx}`,
      nama: p.nama || '',
      jabatan: p.jabatan || '',
    }));

  const handleSaveCurrentAsTemplate = () => {
    const cleanName = templateNameInput.trim();
    if (!cleanName || !onSaveTemplate) return;
    const validRows = data.peserta.filter(
      (p) => (p.nama || '').trim().length > 0 || (p.jabatan || '').trim().length > 0
    );
    const payload = (validRows.length > 0 ? validRows : data.peserta).map((p, idx) => ({
      id: `tpl-p-${Date.now()}-${idx}`,
      nama: (p.nama || '').trim(),
      jabatan: (p.jabatan || '').trim(),
    }));
    onSaveTemplate(cleanName, payload);
    setTemplateNameInput('');
    setShowSaveTemplateForm(false);
    flashNotice(`Template "${cleanName}" tersimpan (${payload.length} baris).`);
  };

  const handleApplyTemplate = (mode: 'REPLACE' | 'APPEND') => {
    if (!activeTemplate) return;
    const cloned = clonePesertaList(activeTemplate.peserta);
    if (mode === 'REPLACE') {
      onPatch({ daftarHadirPeserta: cloned });
      flashNotice(`Template "${activeTemplate.nama}" diterapkan.`);
    } else {
      const existingNames = new Set(
        data.peserta.map((p) => (p.nama || '').trim().toLowerCase()).filter(Boolean)
      );
      const nonEmptyCurrent = data.peserta.filter(
        (p) => (p.nama || '').trim().length > 0 || (p.jabatan || '').trim().length > 0
      );
      const additions = cloned.filter((p) => {
        const key = (p.nama || '').trim().toLowerCase();
        if (!key) return false;
        if (existingNames.has(key)) return false;
        existingNames.add(key);
        return true;
      });
      if (additions.length === 0) {
        flashNotice(`Semua peserta dari "${activeTemplate.nama}" sudah ada di daftar.`);
        return;
      }
      onPatch({ daftarHadirPeserta: [...nonEmptyCurrent, ...additions] });
      flashNotice(`${additions.length} peserta dari "${activeTemplate.nama}" ditambahkan.`);
    }
  };

  const handleConfirmDeleteTemplate = (id: string, nama: string) => {
    if (!onDeleteTemplate) return;
    onDeleteTemplate(id);
    setConfirmDeleteId(null);
    if (selectedTemplateId === id) setSelectedTemplateId('');
    flashNotice(`Template "${nama}" dihapus.`);
  };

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
          Pengaturan Dokumen Rapat &amp; Konsumsi (Undangan, Daftar Hadir
          {showNotulenFields ? ', Notula Rapat' : ''}, Foto Kegiatan)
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
      <div className="pt-2 border-t border-amber-200/80 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-semibold text-slate-800">
            Peserta Daftar Hadir ({data.peserta.length} baris)
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {onSaveTemplate && (
              <button
                type="button"
                onClick={() => {
                  setShowSaveTemplateForm((v) => !v);
                  setConfirmDeleteId(null);
                }}
                className={`inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold rounded border transition-colors ${
                  showSaveTemplateForm
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                }`}
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Simpan Template</span>
              </button>
            )}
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

        {/* Form Simpan Template Baru */}
        {showSaveTemplateForm && onSaveTemplate && (
          <div className="flex flex-wrap items-center gap-2 p-2.5 bg-emerald-50 border border-emerald-200 rounded-md">
            <input
              type="text"
              value={templateNameInput}
              onChange={(e) => setTemplateNameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveCurrentAsTemplate();
                } else if (e.key === 'Escape') {
                  setShowSaveTemplateForm(false);
                }
              }}
              placeholder="Nama template (mis. Rapat Dewan Guru, Rapat Komite)..."
              className="flex-1 min-w-[200px] h-7 px-2.5 bg-white border border-emerald-300 rounded text-[11px]"
              autoFocus
            />
            <button
              type="button"
              onClick={handleSaveCurrentAsTemplate}
              disabled={!templateNameInput.trim()}
              className="inline-flex items-center gap-1 h-7 px-3 text-[11px] font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 disabled:opacity-50"
            >
              <Check className="w-3 h-3" />
              <span>Simpan</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSaveTemplateForm(false);
                setTemplateNameInput('');
              }}
              className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-100"
            >
              <X className="w-3 h-3" />
              <span>Batal</span>
            </button>
            <span className="w-full text-[10px] text-emerald-800">
              Jika nama template sama dengan yang sudah ada, daftar peserta template tersebut akan diperbarui.
            </span>
          </div>
        )}

        {/* Bar Pilih & Terapkan Template Tersimpan */}
        {templates.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 p-2 bg-white border border-amber-200 rounded-md">
            <span className="text-[11px] font-medium text-slate-600 shrink-0">
              Template:
            </span>
            <select
              value={activeTemplate?.id || ''}
              onChange={(e) => {
                setSelectedTemplateId(e.target.value);
                setConfirmDeleteId(null);
              }}
              className="flex-1 min-w-[180px] h-7 px-2 bg-slate-50 border border-slate-300 rounded text-[11px] text-slate-800"
            >
              {templates.map((tpl) => {
                const filledCount = tpl.peserta.filter((p) => (p.nama || '').trim().length > 0).length;
                return (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.nama} ({filledCount || tpl.peserta.length} peserta)
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => handleApplyTemplate('REPLACE')}
              disabled={!activeTemplate}
              title="Ganti seluruh daftar peserta saat ini dengan template"
              className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-blue-900 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100"
            >
              <span>Pakai Template</span>
            </button>
            <button
              type="button"
              onClick={() => handleApplyTemplate('APPEND')}
              disabled={!activeTemplate}
              title="Tambahkan peserta dari template ke daftar saat ini (hindari duplikat nama)"
              className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded hover:bg-slate-100"
            >
              <Plus className="w-3 h-3" />
              <span>Tambahkan</span>
            </button>
            {onDeleteTemplate && activeTemplate && (
              confirmDeleteId === activeTemplate.id ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleConfirmDeleteTemplate(activeTemplate.id, activeTemplate.nama)}
                    className="h-7 px-2 text-[11px] font-semibold text-white bg-red-600 rounded hover:bg-red-700"
                  >
                    Hapus?
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="h-7 px-2 text-[11px] font-medium text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-100"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(activeTemplate.id)}
                  title="Hapus template terpilih"
                  className="p-1.5 text-red-600 hover:bg-red-50 rounded shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )
            )}
          </div>
        )}

        {templateNotice && (
          <div className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1">
            {templateNotice}
          </div>
        )}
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

      {/* Editor Notula Rapat (Khusus kode rekening 5.1.02.01.01.0052 & 0055) */}
      {showNotulenFields && (
        <div className="pt-3 border-t border-amber-200/80 space-y-2.5">
          <div className="text-[11px] font-semibold text-amber-950">
            Isi Notula Rapat (Khusus Kode Rekening 5.1.02.01.01.0052 &amp; 5.1.02.01.01.0055)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Pimpinan Rapat
              </label>
              <input
                type="text"
                value={data.notulenPimpinan}
                onChange={(e) => onPatch({ notulenPimpinan: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Notulis
              </label>
              <input
                type="text"
                value={data.notulenNotulis}
                onChange={(e) => onPatch({ notulenNotulis: e.target.value })}
                className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                A. Susunan Acara
              </label>
              <textarea
                rows={4}
                value={data.notulenSusunanAcara}
                onChange={(e) => onPatch({ notulenSusunanAcara: e.target.value })}
                className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs leading-relaxed"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                B. Uraian / Jalannya Rapat
              </label>
              <textarea
                rows={4}
                value={data.notulenUraianHasil}
                onChange={(e) => onPatch({ notulenUraianHasil: e.target.value })}
                className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs leading-relaxed"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                C. Kesimpulan / Keputusan Rapat
              </label>
              <textarea
                rows={3}
                value={data.notulenKesimpulan}
                onChange={(e) => onPatch({ notulenKesimpulan: e.target.value })}
                className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs leading-relaxed"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                D. Tindak Lanjut
              </label>
              <textarea
                rows={2}
                value={data.notulenTindakLanjut}
                onChange={(e) => onPatch({ notulenTindakLanjut: e.target.value })}
                className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs leading-relaxed"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
