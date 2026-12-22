import React from 'react';
import { DokumenPelaporanSettings } from '../../types/dokumen';
import { SchoolProfile } from '../../types/rkas';
import { cleanKecamatan, DokumenAggregates } from '../../utils/dokumenCalc';
import {
  formatAngkaId,
  formatRupiahDoc,
  formatTanggalIndo,
  getPartsTanggalIndo,
  terbilangRupiah,
} from '../../utils/terbilang';
import { KabupatenLogo } from './KabupatenLogo';

export interface DocRenderProps {
  school: SchoolProfile;
  settings: DokumenPelaporanSettings;
  agg: DokumenAggregates;
}

const getScaledLogoSize = (basePx: number, logoScale?: number, maxPx = 220): number => {
  const pct = Math.min(220, Math.max(60, Number(logoScale) || 125));
  return Math.min(maxPx, Math.round((basePx * pct) / 100));
};

const SignatureCell: React.FC<{
  prefix?: string;
  role: string;
  name: string;
  nip?: string;
  pangkat?: string;
  spaceClass?: string;
  underline?: boolean;
  nipSizeClass?: string;
}> = ({
  prefix,
  role,
  name,
  nip,
  pangkat,
  spaceClass = 'h-[58px]',
  underline = false,
  nipSizeClass = 'text-[8.5pt]',
}) => (
  <div className="flex flex-col items-center text-center leading-snug">
    <div className="h-[2.7em] flex flex-col justify-end w-full">
      {prefix ? (
        <div className="whitespace-nowrap">{prefix}</div>
      ) : (
        <div className="invisible select-none">-</div>
      )}
      <div className="whitespace-nowrap">{role}</div>
    </div>
    <div className={spaceClass} />
    <div className={`font-bold whitespace-nowrap ${underline ? 'underline' : ''}`}>
      {name || '........................'}
    </div>
    {pangkat && <div className={`${nipSizeClass} whitespace-nowrap`}>{pangkat}</div>}
    <div className={`${nipSizeClass} whitespace-nowrap min-h-[1.3em]`}>
      {nip !== undefined ? `NIP. ${nip || '-'}` : ''}
    </div>
  </div>
);

const KopSurat: React.FC<{
  school: SchoolProfile;
  settings: DokumenPelaporanSettings;
  showDisdik?: boolean;
}> = ({ school, settings, showDisdik = false }) => {
  const logoPx = getScaledLogoSize(62, settings.logoScale, 140);
  return (
    <div className="mb-3">
      <div className="flex items-center gap-3 pb-1.5">
        <KabupatenLogo customLogoUrl={settings.logoDataUrl} sizePx={logoPx} />
        <div className="flex-1 text-center leading-tight min-w-0">
          <div className="text-[12pt] font-medium tracking-wide uppercase text-black">
            PEMERINTAH KABUPATEN {settings.kabupaten.toUpperCase()}
          </div>
          <div className="text-[14pt] font-bold uppercase tracking-wide text-black mt-0.5">
            {school.nama_sekolah}
          </div>
          {showDisdik && (
            <div className="text-[12pt] font-bold uppercase text-black">
              DINAS PENDIDIKAN
            </div>
          )}
          <div className="text-[7.5pt] text-black mt-0.5">
            Alamat: {settings.alamatSekolah}
          </div>
          {settings.emailSekolah && (
            <div className="text-[7.5pt] text-black">
              Email: <span className="text-blue-700 underline">{settings.emailSekolah}</span>
            </div>
          )}
        </div>
        <div className="shrink-0" style={{ width: logoPx }} aria-hidden="true" />
      </div>
      <div className="border-t-[2.5px] border-black" />
      <div className="border-t border-black mt-[1.5px]" />
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 1. DATA PENERIMAAN DAN PENGGUNAAN DANA BOS (Portrait, 1 Halaman)   */
/* ------------------------------------------------------------------ */
export const DocDataDanaBos: React.FC<DocRenderProps> = ({ school, settings, agg }) => {
  const kec = cleanKecamatan(school.kecamatan);
  const tglTtd = formatTanggalIndo(settings.tanggalDokumen);
  const sisaLalu = Number(settings.sisaTahunLalu) || 0;
  const sisaT1 = sisaLalu + agg.paguT1 - agg.belanjaT1;
  const sisaT2 = agg.paguT2 - agg.belanjaT2;

  const logoPx = getScaledLogoSize(74, settings.logoScale, 165);

  return (
    <section className="doc-sheet doc-sheet-portrait bg-white text-black">
      <div className="flex items-center gap-3 mb-4">
        <KabupatenLogo customLogoUrl={settings.logoDataUrl} sizePx={logoPx} />
        <div className="flex-1 text-center min-w-0">
          <div className="text-[13pt] font-bold tracking-wide uppercase">
            DATA PENERIMAAN DAN PENGGUNAAN DANA BOS
          </div>
          <div className="text-[12pt] font-bold uppercase mt-0.5">
            TAHUN ANGGARAN {school.tahun_anggaran}
          </div>
        </div>
        <div className="shrink-0" style={{ width: logoPx }} aria-hidden="true" />
      </div>

      {/* Top Info + Rekap Side by Side */}
      <div className="grid grid-cols-12 gap-3 items-end mb-3">
        <div className="col-span-5">
          <table className="doc-table text-[8.2pt]">
            <tbody>
              {[
                ['NPSN', school.npsn],
                ['SEKOLAH', school.nama_sekolah],
                ['KECAMATAN', kec],
                ['KABUPATEN', settings.kabupaten],
                ['PROVINSI', settings.provinsi],
              ].map(([label, val]) => (
                <tr key={label}>
                  <td className="border border-black px-2 py-1 font-bold w-[82px] bg-white whitespace-nowrap">
                    {label}
                  </td>
                  <td className="border border-black px-2 py-1 bg-white">: {val}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="col-span-7">
          <div className="doc-table-title bg-[#00b0f0] text-black font-bold text-[8pt] px-2 py-0.5 uppercase">
            A. REKAP PENERIMAAN DAN PENGGUNAAN DANA BOS
          </div>
          <table className="doc-table text-[8pt]">
            <thead>
              <tr className="bg-white">
                <th className="border border-black px-2 py-1 text-center font-bold">Uraian</th>
                <th className="border border-black px-2 py-1 text-center font-bold w-[108px] whitespace-nowrap">
                  Tahap 1
                </th>
                <th className="border border-black px-2 py-1 text-center font-bold w-[108px] whitespace-nowrap">
                  Tahap 2
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-black px-2 py-1 italic bg-white whitespace-nowrap">
                  Sisa Dana Tahun Lalu
                </td>
                <td className="border border-black px-2 py-1 text-right font-mono-num bg-white whitespace-nowrap">
                  {formatRupiahDoc(sisaLalu)}
                </td>
                <td className="border border-black px-2 py-1 text-right font-mono-num bg-white whitespace-nowrap">
                  {formatRupiahDoc(0)}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 italic bg-white whitespace-nowrap">
                  Penerimaan Dana
                </td>
                <td className="border border-black px-2 py-1 text-right font-mono-num bg-white whitespace-nowrap">
                  {formatRupiahDoc(agg.paguT1)}
                </td>
                <td className="border border-black px-2 py-1 text-right font-mono-num bg-white whitespace-nowrap">
                  {formatRupiahDoc(agg.paguT2)}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 italic bg-white whitespace-nowrap">
                  Penggunaan Dana
                </td>
                <td className="border border-black px-2 py-1 text-right font-mono-num bg-white whitespace-nowrap">
                  {formatRupiahDoc(agg.belanjaT1)}
                </td>
                <td className="border border-black px-2 py-1 text-right font-mono-num bg-white whitespace-nowrap">
                  {formatRupiahDoc(agg.belanjaT2)}
                </td>
              </tr>
              <tr className="bg-white font-bold">
                <td className="border border-black px-2 py-1 italic whitespace-nowrap">Sisa Dana</td>
                <td className="border border-black px-2 py-1 text-right font-mono-num whitespace-nowrap">
                  {formatRupiahDoc(sisaT1)}
                </td>
                <td className="border border-black px-2 py-1 text-right font-mono-num whitespace-nowrap">
                  {formatRupiahDoc(sisaT2)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* B. Rincian Penggunaan Dana */}
      <div className="doc-table-title bg-[#ff0000] text-white font-bold text-[8.5pt] px-2.5 py-1 uppercase">
        B. RINCIAN PENGGUNAAN DANA
      </div>
      <table className="doc-table text-[8.2pt]">
        <thead>
          <tr className="bg-white">
            <th rowSpan={2} className="border border-black px-1.5 py-1 text-center font-bold w-[32px]">
              No
            </th>
            <th rowSpan={2} className="border border-black px-2 py-1 text-center font-bold">
              Komponen Penggunaan
            </th>
            <th colSpan={2} className="border border-black px-2 py-1 text-center font-bold">
              Jumlah (Rp)
            </th>
            <th rowSpan={2} className="border border-black px-2 py-1 text-center font-bold w-[112px] whitespace-nowrap">
              Total (Rp)
            </th>
          </tr>
          <tr className="bg-white">
            <th className="border border-black px-2 py-1 text-center font-bold w-[104px] whitespace-nowrap">
              Tahap 1
            </th>
            <th className="border border-black px-2 py-1 text-center font-bold w-[104px] whitespace-nowrap">
              Tahap 2
            </th>
          </tr>
        </thead>
        <tbody>
          {agg.komponenRows.map((row) => (
            <tr key={row.kode} className="bg-white">
              <td className="border border-black px-1.5 py-1.5 text-center">{row.no}</td>
              <td
                className={`border border-black px-2 py-1.5 ${
                  row.khususSmaSmk ? 'italic text-emerald-700 text-[7.5pt]' : ''
                }`}
              >
                {row.nama}
              </td>
              <td className="border border-black px-2 py-1.5 text-right font-mono-num whitespace-nowrap">
                {formatAngkaId(row.tahap1)}
              </td>
              <td className="border border-black px-2 py-1.5 text-right font-mono-num whitespace-nowrap">
                {formatAngkaId(row.tahap2)}
              </td>
              <td className="border border-black px-2 py-1.5 text-right font-mono-num whitespace-nowrap">
                {formatAngkaId(row.total)}
              </td>
            </tr>
          ))}
          <tr className="bg-[#fff2cc] font-bold">
            <td colSpan={2} className="border border-black px-2 py-1.5 text-right">
              Total (Rp)
            </td>
            <td className="border border-black px-2 py-1.5 text-right font-mono-num whitespace-nowrap">
              {formatAngkaId(agg.belanjaT1)}
            </td>
            <td className="border border-black px-2 py-1.5 text-right font-mono-num whitespace-nowrap">
              {formatAngkaId(agg.belanjaT2)}
            </td>
            <td className="border border-black px-2 py-1.5 text-right font-mono-num whitespace-nowrap">
              {formatAngkaId(agg.totalBelanja)}
            </td>
          </tr>
        </tbody>
      </table>

      {/* 3-Column Signatures */}
      <div className="grid grid-cols-3 gap-4 mt-8 text-[8.5pt]">
        <SignatureCell
          prefix="Mengetahui,"
          role="Komite Sekolah,"
          name={settings.namaKomite}
          spaceClass="h-[58px]"
          nipSizeClass="text-[8pt]"
        />
        <SignatureCell
          role="Kepala Sekolah,"
          name={school.nama_kepsek}
          nip={school.nip_kepsek}
          spaceClass="h-[58px]"
          nipSizeClass="text-[8pt]"
        />
        <SignatureCell
          prefix={`${settings.kabupaten}, ${tglTtd}`}
          role="Bendahara,"
          name={school.nama_bendahara}
          nip={school.nip_bendahara}
          spaceClass="h-[58px]"
          nipSizeClass="text-[8pt]"
        />
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* 2. SURAT EDARAN TRANSPARANSI DANA BOS (Portrait, 2 Halaman)        */
/* ------------------------------------------------------------------ */
export const DocSuratEdaran: React.FC<DocRenderProps> = ({ school, settings, agg }) => {
  const tahun = school.tahun_anggaran;
  return (
    <>
      {/* Page 1 */}
      <section className="doc-sheet doc-sheet-portrait bg-white text-black">
        <KopSurat school={school} settings={settings} />

        <div className="text-center mt-2 mb-3">
          <div className="text-[11.5pt] font-bold tracking-[0.14em] underline uppercase">
            SURAT EDARAN
          </div>
          <div className="text-[9.5pt] mt-0.5">Nomor: {settings.nomorSuratEdaran}</div>
        </div>

        <div className="text-center font-bold text-[10pt] uppercase leading-snug mb-3">
          <div>TENTANG</div>
          <div>RENCANA PENERIMAAN DAN PENGGUNAAN DANA BOS</div>
          <div>{school.nama_sekolah.toUpperCase()}</div>
          <div>TAHUN ANGGARAN {tahun}</div>
        </div>

        <div className="text-[9.2pt] leading-[1.45] text-justify space-y-1.5">
          <p>Dengan hormat,</p>
          <p>
            Berdasarkan {settings.dasarHukumSuratEdaran}, perlu kami sampaikan hal-hal sebagai berikut:
          </p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>
              Satuan Biaya Dana BOS Reguler tahun anggaran {tahun} untuk jenjang SD adalah sebesar{' '}
              <strong>{formatRupiahDoc(settings.satuanBiayaSiswa, true)}</strong> per siswa per tahun;
            </li>
            <li>
              Alokasi Dana BOS Reguler yang akan diterima oleh {school.nama_sekolah} dalam hitungan 1 tahun{' '}
              {tahun} adalah sebesar <strong>{formatRupiahDoc(agg.totalPagu)}</strong> (
              <em>{terbilangRupiah(agg.totalPagu)}</em>);
            </li>
            <li>
              Jumlah dana BOS tahun anggaran {tahun} yang diterima oleh sekolah disesuaikan dengan keadaan
              jumlah siswa pada bulan {settings.bulanCutOffSiswa};
            </li>
            <li>
              Dana BOS disalurkan ke sekolah secara bertahap:
              <div className="pl-4">
                <div>a. Tahap 1 (periode bulan Januari – Juni)</div>
                <div>b. Tahap 2 (periode bulan Juli – Desember)</div>
              </div>
            </li>
            <li>Prioritas utama penggunaan dana BOS adalah untuk kegiatan operasional sekolah;</li>
            <li>
              Sekolah dapat menerima sumbangan dari masyarakat dan orangtua/wali peserta didik yang mampu
              untuk memenuhi kekurangan biaya yang diperlukan oleh sekolah;
            </li>
            <li>
              Dari seluruh BOS yang diterima oleh sekolah, sekolah wajib menggunakan sebagian dana tersebut
              untuk membeli buku teks pelajaran bagi peserta didik dan buku pegangan bagi guru sesuai dengan
              kurikulum yang digunakan oleh sekolah.
            </li>
            <li>
              Rencana Penerimaan dan Penggunaan Dana BOS {school.nama_sekolah} Tahun Anggaran {tahun} adalah
              sebagai berikut:
            </li>
          </ol>
        </div>

        <div className="mt-3 pl-5">
          <div className="text-[9.2pt] font-bold mb-1.5">a. Rencana Penerimaan Dana BOS</div>
          <div className="text-center font-bold text-[9.5pt] uppercase leading-snug mb-2">
            <div>RENCANA PENERIMAAN DANA BOS</div>
            <div>{school.nama_sekolah.toUpperCase()}</div>
            <div>TAHUN ANGGARAN {tahun}</div>
          </div>

          <table className="doc-table text-[8.5pt]">
            <thead>
              <tr className="bg-[#ffe699]">
                <th className="border border-black px-2 py-1.5 text-center w-[36px]">No.</th>
                <th className="border border-black px-2 py-1.5 text-center">Periode</th>
                <th className="border border-black px-2 py-1.5 text-center w-[88px]">
                  Jumlah Peserta Didik
                </th>
                <th className="border border-black px-2 py-1.5 text-center w-[118px] whitespace-nowrap">
                  Jumlah Dana (Rp)
                </th>
                <th className="border border-black px-2 py-1.5 text-center w-[118px] whitespace-nowrap">
                  Jumlah Total (Rp)
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-white">
                <td className="border border-black px-2 py-2 text-center">1</td>
                <td className="border border-black px-2 py-2">
                  <div>Tahap 1</div>
                  <div>(Bulan Januari – Juni)</div>
                </td>
                <td className="border border-black px-2 py-2 text-center font-mono-num whitespace-nowrap">
                  {formatAngkaId(settings.jumlahSiswa)}
                </td>
                <td className="border border-black px-2 py-2 text-right font-mono-num whitespace-nowrap">
                  {formatAngkaId(agg.paguT1)}
                </td>
                <td className="border border-black px-2 py-2 text-right font-mono-num whitespace-nowrap">
                  {formatAngkaId(agg.paguT1)}
                </td>
              </tr>
              <tr className="bg-white">
                <td className="border border-black px-2 py-2 text-center">2</td>
                <td className="border border-black px-2 py-2">
                  <div>Tahap 2</div>
                  <div>(Bulan Juli – Desember)</div>
                </td>
                <td className="border border-black px-2 py-2 text-center font-mono-num whitespace-nowrap">
                  {formatAngkaId(settings.jumlahSiswa)}
                </td>
                <td className="border border-black px-2 py-2 text-right font-mono-num whitespace-nowrap">
                  {formatAngkaId(agg.paguT2)}
                </td>
                <td className="border border-black px-2 py-2 text-right font-mono-num whitespace-nowrap">
                  {formatAngkaId(agg.paguT2)}
                </td>
              </tr>
              <tr className="bg-white font-bold">
                <td colSpan={3} className="border border-black px-2 py-2 text-center">
                  Total Anggaran
                </td>
                <td className="border border-black px-2 py-2 text-right font-mono-num whitespace-nowrap">
                  {formatAngkaId(agg.totalPagu)}
                </td>
                <td className="border border-black px-2 py-2 text-right font-mono-num whitespace-nowrap">
                  {formatAngkaId(agg.totalPagu)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Page 2 */}
      <section className="doc-sheet doc-sheet-portrait bg-white text-black">
        <div className="pl-5">
          <div className="text-[9.5pt] font-bold mb-2">
            b. Rencana Penggunaan Dana BOS Tahun {tahun}
          </div>
          <div className="text-center font-bold text-[10pt] uppercase mb-2">
            RENCANA PENGGUNAAN DANA BOS TAHUN ANGGARAN {tahun}
          </div>

          <table className="doc-table text-[8.8pt]">
            <thead>
              <tr className="bg-[#ffe699]">
                <th className="border border-black px-2 py-1.5 text-center w-[42px]">No</th>
                <th className="border border-black px-2 py-1.5 text-center">
                  Komponen Penggunaan
                </th>
                <th className="border border-black px-2 py-1.5 text-center w-[138px] whitespace-nowrap">
                  Jumlah Dana (Rp)
                </th>
              </tr>
            </thead>
            <tbody>
              {agg.komponenRows.map((row) => (
                <tr key={row.kode} className="bg-white">
                  <td className="border border-black px-2 py-1.5 text-center">{row.no}</td>
                  <td
                    className={`border border-black px-2 py-1.5 ${
                      row.khususSmaSmk ? 'italic text-red-600 text-[8pt]' : ''
                    }`}
                  >
                    {row.nama}
                  </td>
                  <td
                    className={`border border-black px-2 py-1.5 text-right font-mono-num whitespace-nowrap ${
                      row.khususSmaSmk ? 'text-red-600 italic' : ''
                    }`}
                  >
                    {formatAngkaId(row.total)}
                  </td>
                </tr>
              ))}
              <tr className="bg-white font-bold text-[9.2pt]">
                <td colSpan={2} className="border border-black px-2 py-2 text-center">
                  Total
                </td>
                <td className="border border-black px-2 py-2 text-right font-mono-num whitespace-nowrap">
                  {formatAngkaId(agg.totalBelanja)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="text-[9.5pt] leading-relaxed mt-5 indent-8 text-justify">
          Demikian kami sampaikan. Surat edaran ini disampaikan untuk diketahui dalam rangka implementasi
          transparansi dana BOS Tahun Anggaran {tahun}.
        </p>

        <div className="grid grid-cols-2 gap-8 mt-8 text-[9.5pt]">
          <SignatureCell
            prefix="Mengetahui,"
            role="Komite Sekolah,"
            name={settings.namaKomite}
            spaceClass="h-[68px]"
            nipSizeClass="text-[9pt]"
          />
          <SignatureCell
            role="Kepala Sekolah,"
            name={school.nama_kepsek}
            nip={school.nip_kepsek}
            spaceClass="h-[68px]"
            underline
            nipSizeClass="text-[9pt]"
          />
        </div>

        <div className="mt-14 text-[8.5pt] italic leading-relaxed">
          <div>Tembusan :</div>
          <ol className="list-decimal pl-5">
            <li>Yth. Kepala Dinas Pendidikan Kabupaten {settings.kabupaten}</li>
            <li>Yth. Inspektur Daerah Kabupaten {settings.kabupaten};</li>
            <li>Yth. Tim Manajemen BOS Kabupaten {settings.kabupaten};</li>
            <li>Yth. Komite Sekolah {school.nama_sekolah}</li>
          </ol>
        </div>
      </section>
    </>
  );
};

/* ------------------------------------------------------------------ */
/* 3. LEMBAR PENGESAHAN RKAS (Landscape, 1 Halaman)                   */
/* ------------------------------------------------------------------ */
export const DocLembarPengesahan: React.FC<DocRenderProps> = ({ school, settings, agg }) => {
  const tglSah = school.tgl_pengesahan || formatTanggalIndo(settings.tanggalDokumen);

  return (
    <section className="doc-sheet doc-sheet-landscape bg-white text-slate-900">
      <div className="flex flex-col items-center text-center mb-3">
        <KabupatenLogo
          customLogoUrl={settings.logoDataUrl}
          sizePx={getScaledLogoSize(68, settings.logoScale, 145)}
        />
        <div className="text-[12pt] font-bold uppercase tracking-wide mt-2 leading-tight">
          <div>LEMBAR PENGESAHAN</div>
          <div>RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (RKAS)</div>
          <div>{school.nama_sekolah.toUpperCase()}</div>
          <div>TAHUN ANGGARAN {school.tahun_anggaran}</div>
        </div>
      </div>

      <div className="text-[9.5pt] leading-[1.5] text-justify space-y-2 mt-3">
        <p>Ketua Tim Manajemen BOS Kabupaten {settings.kabupaten}:</p>
        <p>
          Memperhatikan hasil evaluasi kegiatan belajar siswa dan upaya-upaya peningkatan pembiayaan
          sekolah Tahun Anggaran {school.tahun_anggaran}, dengan ini mengesahkan Rencana Kegiatan dan
          Anggaran Sekolah (RKAS) {school.nama_sekolah} Tahun Anggaran {school.tahun_anggaran} berdasarkan
          Berita Acara Kesepakatan Penyusunan RKAS tanggal {formatTanggalIndo(settings.tanggalRapat)} dan
          dokumen RKAS lengkap yang telah diverifikasi oleh Tim BOS Sekolah sebagaimana terlampir.
        </p>
        <ol className="list-decimal pl-6 font-bold space-y-1">
          <li>
            Rencana Penerimaan Dana sebesar {formatRupiahDoc(agg.totalPagu, true)} (
            {terbilangRupiah(agg.totalPagu)})
          </li>
          <li>
            Rencana Belanja sebesar {formatRupiahDoc(agg.totalBelanja, true)} (
            {terbilangRupiah(agg.totalBelanja)})
          </li>
        </ol>
        <p>
          Dimohon Kepala Sekolah dan guru-guru menggunakan anggaran BOSP ini secara efektif dan efisien,
          transparan serta akuntabel. Selanjutnya komite sekolah agar terus mengupayakan sumber-sumber
          dana lainnya untuk menunjang kebutuhan program sekolah dapat terealisasi dengan baik.
        </p>
      </div>

      <div className="text-right text-[9.5pt] mt-4 pr-2">
        Disahkan di {settings.kabupaten}, pada tanggal <strong>{tglSah}</strong>
      </div>

      <div className="grid grid-cols-4 gap-3 text-[9pt] mt-3">
        <SignatureCell
          prefix="Mengetahui,"
          role="Pengawas Bina,"
          name={school.nama_pengawas}
          nip={school.nip_pengawas}
          spaceClass="h-[58px]"
          nipSizeClass="text-[8.2pt]"
        />
        <SignatureCell
          prefix="Menyetujui,"
          role="Komite Sekolah,"
          name={settings.namaKomite}
          spaceClass="h-[58px]"
          nipSizeClass="text-[8.2pt]"
        />
        <SignatureCell
          role="Kepala Sekolah,"
          name={school.nama_kepsek}
          nip={school.nip_kepsek}
          spaceClass="h-[58px]"
          nipSizeClass="text-[8.2pt]"
        />
        <SignatureCell
          role="Bendahara,"
          name={school.nama_bendahara}
          nip={school.nip_bendahara}
          spaceClass="h-[58px]"
          nipSizeClass="text-[8.2pt]"
        />
      </div>

      <div className="flex justify-center text-[9pt] mt-4">
        <SignatureCell
          prefix="Mengetahui/Mengesahkan:"
          role={`Sekretaris Dinas Pendidikan Kabupaten ${settings.kabupaten},`}
          name={settings.namaSekdis}
          pangkat={settings.pangkatSekdis}
          nip={settings.nipSekdis}
          spaceClass="h-[58px]"
          nipSizeClass="text-[8.2pt]"
        />
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* 4. COVER / SAMPUL RKAS PBD (Landscape, 1 Halaman)                  */
/* ------------------------------------------------------------------ */
export const DocCoverRkas: React.FC<DocRenderProps> = ({ school, settings }) => {
  const kec = cleanKecamatan(school.kecamatan);
  return (
    <section className="doc-sheet doc-sheet-landscape doc-sheet-cover bg-white text-slate-900 flex flex-col justify-between items-center text-center">
      <div className="pt-4 space-y-1.5">
        <div className="text-[20pt] font-extrabold uppercase tracking-tight leading-tight">
          RENCANA KEGIATAN DAN ANGGARAN SEKOLAH
        </div>
        <div className="text-[20pt] font-extrabold tracking-[0.25em]">
          ( R K A S )
        </div>
        <div className="text-[18pt] font-bold uppercase tracking-tight">
          BANTUAN OPERASIONAL SATUAN PENDIDIKAN (BOSP)
        </div>
        <div className="text-[18pt] font-bold uppercase">
          TAHUN ANGGARAN {school.tahun_anggaran}
        </div>
        <div className="text-[16pt] font-extrabold uppercase tracking-wider text-[#00a651] pt-1 font-serif">
          PERENCANAAN BERBASIS DATA (PBD)
        </div>
      </div>

      <div className="my-2">
        <KabupatenLogo
          customLogoUrl={settings.logoDataUrl}
          sizePx={getScaledLogoSize(136, settings.logoScale, 250)}
        />
      </div>

      <div className="w-full space-y-2 pb-2">
        <div className="w-full bg-[#002060] text-white py-2.5 px-6">
          <div className="text-[22pt] font-extrabold uppercase tracking-wide">
            {school.nama_sekolah}
          </div>
        </div>
        <div className="text-[11pt] font-bold uppercase tracking-wider">
          KECAMATAN {kec.toUpperCase()}
        </div>
        <div className="pt-3 text-[11pt] font-bold uppercase leading-snug">
          <div>PEMERINTAH KABUPATEN {settings.kabupaten.toUpperCase()}</div>
          <div>DINAS PENDIDIKAN</div>
          <div className="text-[12pt] font-medium mt-0.5">{school.tahun_anggaran}</div>
        </div>
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* 5. BERITA ACARA KESEPAKATAN RKAS (Portrait, 2 Halaman)             */
/* ------------------------------------------------------------------ */
export const DocBeritaAcara: React.FC<DocRenderProps> = ({ school, settings, agg }) => {
  const kec = cleanKecamatan(school.kecamatan);
  const rp = getPartsTanggalIndo(settings.tanggalRapat);
  const sisaLalu = Number(settings.sisaTahunLalu) || 0;
  const totalTerima = sisaLalu + agg.totalPagu;

  return (
    <>
      {/* Page 1 */}
      <section className="doc-sheet doc-sheet-portrait bg-white text-slate-900">
        <KopSurat school={school} settings={settings} />

        <div className="text-center font-bold text-[10pt] uppercase leading-snug mt-2 mb-3">
          <div>BERITA ACARA KESEPAKATAN</div>
          <div>PENYUSUNAN RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (RKAS)</div>
          <div>DANA BANTUAN OPERASIONAL SATUAN PENDIDIKAN (BOSP)</div>
          <div>TAHUN ANGGARAN {school.tahun_anggaran}</div>
        </div>

        <div className="text-[9pt] leading-[1.38] text-justify space-y-2">
          <p>
            Pada hari ini <strong>{rp.hari}</strong> tanggal <strong>{rp.tanggal}</strong> ({rp.tanggalTerbilang})
            bulan <strong>{rp.bulan}</strong> tahun <strong>{rp.tahunTerbilang}</strong> ({rp.tahun})
            bertempat di {settings.tempatRapat || school.nama_sekolah} Kecamatan {kec} Kabupaten{' '}
            {settings.kabupaten}, telah dilaksanakan rapat penyusunan RKAS tahun anggaran{' '}
            {school.tahun_anggaran} yang dihadiri oleh Kepala Sekolah, Dewan Guru, Komite Sekolah dan
            perwakilan orangtua peserta didik dengan pokok-pokok hasil kegiatan sebagai berikut.
          </p>

          <ol className="list-decimal pl-5 space-y-1.5">
            <li>
              Penerimaan direncanakan sebesar <strong>{formatRupiahDoc(totalTerima, true)}</strong> (
              <em>{terbilangRupiah(totalTerima, false)}</em>) terdiri dari:
              <div className="pl-4 mt-0.5 space-y-0.5">
                <div>
                  a. Silpa BOS Reguler sebesar {formatRupiahDoc(sisaLalu, true)} (
                  <em>{terbilangRupiah(sisaLalu, false)}</em>)
                </div>
                <div>
                  b. BOS Reguler sebesar {formatRupiahDoc(agg.totalPagu, true)} (
                  <em>{terbilangRupiah(agg.totalPagu, false)}</em>)
                </div>
              </div>
            </li>

            <li>
              Rencana anggaran belanja program dan kegiatan sebesar{' '}
              <strong>{formatRupiahDoc(agg.totalBelanja, true)}</strong> (
              <em>{terbilangRupiah(agg.totalBelanja, false)}</em>) terdiri dari:
              <ol className="list-none pl-4 mt-0.5 space-y-0.5">
                {agg.snpRows.map((s) => (
                  <li key={s.kode}>
                    {s.no}) {s.nama} sebesar {formatRupiahDoc(s.total, true)} (
                    <em>{terbilangRupiah(s.total, false)}</em>);
                  </li>
                ))}
              </ol>
            </li>

            <li>
              Jumlah belanja dari program dan kegiatan yang akan dilaksanakan adalah sebagai berikut:
              <div className="pl-4 mt-0.5 space-y-0.5">
                <div>
                  a. Belanja Operasi sebesar {formatRupiahDoc(agg.belanjaOperasi, true)} (
                  <em>{terbilangRupiah(agg.belanjaOperasi, false)}</em>), terdiri dari:
                  <div className="pl-5">
                    <div>
                      1) Belanja Pegawai sebesar {formatRupiahDoc(agg.belanjaPegawai, true)} (
                      <em>{terbilangRupiah(agg.belanjaPegawai, false)}</em>);
                    </div>
                    <div>
                      2) Belanja Barang dan Jasa sebesar {formatRupiahDoc(agg.belanjaBarangJasa, true)} (
                      <em>{terbilangRupiah(agg.belanjaBarangJasa, false)}</em>).
                    </div>
                  </div>
                </div>
                <div>
                  b. Belanja Modal sebesar {formatRupiahDoc(agg.belanjaModal, true)} (
                  <em>{terbilangRupiah(agg.belanjaModal, false)}</em>), terdiri dari:
                  <div className="pl-5">
                    <div>
                      1) Belanja Modal Peralatan dan Mesin sebesar{' '}
                      {formatRupiahDoc(agg.modalPeralatanMesin, true)} (
                      <em>{terbilangRupiah(agg.modalPeralatanMesin, false)}</em>);
                    </div>
                    <div>
                      2) Belanja Modal Jalan, Jaringan, dan Irigasi sebesar{' '}
                      {formatRupiahDoc(agg.modalJalanJaringan, true)} (
                      <em>{terbilangRupiah(agg.modalJalanJaringan, false)}</em>);
                    </div>
                    <div>
                      3) Belanja Modal Aset Tetap Lainnya sebesar{' '}
                      {formatRupiahDoc(agg.modalAsetTetapLainnya, true)} (
                      <em>{terbilangRupiah(agg.modalAsetTetapLainnya, false)}</em>).
                    </div>
                  </div>
                </div>
              </div>
            </li>

            <li>
              RKAS yang disusun ini merupakan hasil kesepakatan bersama dengan mempertimbangkan dan
              mengutamakan prioritas kegiatan sesuai kebutuhan sekolah;
            </li>

            <li>
              Dalam penyusunan RKAS ini setiap kegiatan yang disusun oleh sekolah dapat diuji validitas
              datanya dan dapat dipertanggungjawabkan oleh pihak sekolah serta telah mempertimbangkan
              analisis kebutuhan belanja dengan mengacu pada Standar Biaya dan Standar Harga Satuan di
              Kabupaten {settings.kabupaten} serta memperhatikan komponen penggunaan Dana BOS sesuai
              petunjuk teknis pengelolaan Dana Bantuan Operasional Satuan Pendidikan;
            </li>

            <li>
              Bahwa dalam rangka pengkoordinasian dan implementasi {settings.dasarHukumBeritaAcara} perlu
              dibentuk:
            </li>
          </ol>
        </div>
      </section>

      {/* Page 2 */}
      <section className="doc-sheet doc-sheet-portrait bg-white text-slate-900">
        <div className="text-[9.5pt] leading-[1.5] text-justify space-y-2.5 pt-2">
          <div className="pl-9 space-y-1">
            <div>1) Tim BOS Sekolah;</div>
            <div>
              2) Tim pelaksana pengadaan barang/jasa sekolah agar pengadaan barang jasa dapat
              dilaksanakan secara efektif, efisien, transparan, terbuka, bersaing, adil, dan akuntabel;
            </div>
            <div>
              3) maksud poin (1) dan (2) diatas perlu ditetapkan dengan Surat Keputusan Kepala Sekolah
              dengan Tugas dan tanggung jawab berdasarkan peraturan perundang-undangan yang berlaku;
            </div>
          </div>

          <div className="flex gap-2">
            <span className="font-medium w-4">7.</span>
            <p className="flex-1">
              RKAS ini dibuat 1 (satu) kali dalam 1 (satu) tahun anggaran dan apabila diperlukan dapat
              dilakukan revisi anggaran sesuai ketentuan yang berlaku.
            </p>
          </div>

          <p className="pt-2">
            Demikian berita acara ini dibuat dan ditandatangani oleh para pihak pada tanggal sebagaimana
            disebutkan diatas untuk dipergunakan sebagaimana mestinya dan segala kesepakatan yang tertuang
            dalam berita acara ini dipakai sebagai acuan penggunaan dan pengelolaan dana BOS dalam
            pelaksanaan kegiatan di sekolah.
          </p>
        </div>

        {/* Staggered 5-signer layout matching sample with exact horizontal baselines */}
        <div className="mt-10 text-[9.5pt] space-y-8">
          <div className="grid grid-cols-2 gap-12">
            <SignatureCell
              role="Unsur Guru,"
              name={settings.namaUnsurGuru}
              nip={settings.nipUnsurGuru || '........................'}
              spaceClass="h-[66px]"
              nipSizeClass="text-[9pt]"
            />
            <SignatureCell
              role="Bendahara,"
              name={school.nama_bendahara}
              nip={school.nip_bendahara}
              spaceClass="h-[66px]"
              nipSizeClass="text-[9pt]"
            />
          </div>

          <div className="flex justify-center">
            <SignatureCell
              role="Unsur Orangtua,"
              name={settings.namaUnsurOrtu}
              spaceClass="h-[66px]"
              nipSizeClass="text-[9pt]"
            />
          </div>

          <div className="grid grid-cols-2 gap-12 pt-2">
            <SignatureCell
              prefix="Mengetahui,"
              role="Komite Sekolah,"
              name={settings.namaKomite}
              spaceClass="h-[66px]"
              nipSizeClass="text-[9pt]"
            />
            <SignatureCell
              role="Kepala Sekolah,"
              name={school.nama_kepsek}
              nip={school.nip_kepsek}
              spaceClass="h-[66px]"
              nipSizeClass="text-[9pt]"
            />
          </div>
        </div>
      </section>
    </>
  );
};

/* ------------------------------------------------------------------ */
/* 6. DAFTAR TIM PENYUSUN RKAS (Portrait, 1 Halaman)                  */
/* ------------------------------------------------------------------ */
export const DocDaftarTim: React.FC<DocRenderProps> = ({ school, settings }) => {
  const rp = getPartsTanggalIndo(settings.tanggalRapat);
  const autoRows = [
    { nama: school.nama_kepsek, nip: school.nip_kepsek, jabatan: 'Kepala Sekolah / Penanggung Jawab' },
    { nama: school.nama_bendahara, nip: school.nip_bendahara, jabatan: 'Bendahara' },
    { nama: settings.namaUnsurGuru, nip: settings.nipUnsurGuru, jabatan: 'Anggota (Unsur Guru)' },
    { nama: settings.namaKomite, nip: '-', jabatan: 'Anggota (Komite Sekolah)' },
    { nama: settings.namaUnsurOrtu, nip: '-', jabatan: 'Anggota (Unsur Orangtua)' },
    ...settings.daftarTimRows.slice(0, 5),
  ];

  return (
    <section className="doc-sheet doc-sheet-portrait bg-white text-black">
      <KopSurat school={school} settings={settings} />

      <div className="text-center font-bold text-[12pt] uppercase tracking-wide mt-4 mb-4">
        DAFTAR TIM PENYUSUN RKAS
      </div>

      <table className="doc-table text-[9.2pt] mb-5">
        <tbody>
          <tr className="bg-white">
            <td className="border border-black px-2.5 py-1.5 w-[130px] font-medium">
              Jenis Kegiatan
            </td>
            <td className="border border-black px-2.5 py-1.5">
              Penyusunan RKAS BOS Reguler {school.nama_sekolah} Tahun Anggaran {school.tahun_anggaran}
            </td>
          </tr>
          <tr className="bg-white">
            <td className="border border-black px-2.5 py-1.5 font-medium">Hari</td>
            <td className="border border-black px-2.5 py-1.5">{rp.hari}</td>
          </tr>
          <tr className="bg-white">
            <td className="border border-black px-2.5 py-1.5 font-medium">Tanggal</td>
            <td className="border border-black px-2.5 py-1.5">
              {formatTanggalIndo(settings.tanggalRapat)}
            </td>
          </tr>
          <tr className="bg-white">
            <td className="border border-black px-2.5 py-1.5 font-medium">Tempat</td>
            <td className="border border-black px-2.5 py-1.5">
              {settings.tempatRapat || school.nama_sekolah}
            </td>
          </tr>
        </tbody>
      </table>

      <table className="doc-table text-[8.8pt]">
        <thead>
          <tr className="bg-white">
            <th className="border border-black px-2 py-2 text-center w-[38px]">No</th>
            <th className="border border-black px-2 py-2 text-center">Nama</th>
            <th className="border border-black px-2 py-2 text-center w-[132px]">NIP</th>
            <th className="border border-black px-2 py-2 text-center w-[160px]">Jabatan</th>
            <th className="border border-black px-2 py-2 text-center w-[98px]">
              Tanda Tangan
            </th>
          </tr>
        </thead>
        <tbody>
          {autoRows.map((row, idx) => (
            <tr key={idx} className="bg-white">
              <td className="border border-black px-2 py-3 text-center h-[42px]">{idx + 1}</td>
              <td className="border border-black px-2 py-3">{row.nama}</td>
              <td className="border border-black px-2 py-3 text-center font-mono-num text-[8pt] whitespace-nowrap">
                {row.nip}
              </td>
              <td className="border border-black px-2 py-3">{row.jabatan}</td>
              <td className="border border-black px-2 py-3 align-bottom text-[7.5pt] text-black">
                <div className={idx % 2 === 0 ? 'text-left' : 'text-right'}>{idx + 1}.</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex justify-end mt-10 pr-8 text-[9.5pt]">
        <div className="text-center min-w-[210px]">
          <div>Kepala Sekolah,</div>
          <div className="h-[68px]" />
          <div className="font-bold underline">{school.nama_kepsek}</div>
          <div className="text-[9pt]">NIP. {school.nip_kepsek || '-'}</div>
        </div>
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* 7. SK PENETAPAN TIM BOS SEKOLAH + LAMPIRAN 1 & 2 (Portrait, 4 Hal) */
/* ------------------------------------------------------------------ */
export const DocSkTimBos: React.FC<DocRenderProps> = ({ school, settings }) => {
  const kec = cleanKecamatan(school.kecamatan);
  const tglSk = formatTanggalIndo(settings.tanggalSk);
  const tahun = school.tahun_anggaran;

  const skMembers = [
    {
      no: 1,
      nama: school.nama_kepsek,
      nip: school.nip_kepsek,
      jabatan: 'Kepala Sekolah / Penanggungjawab',
      ket: settings.golKepsek || 'PNS, Gol. ...',
    },
    {
      no: 2,
      nama: school.nama_bendahara,
      nip: school.nip_bendahara,
      jabatan: 'Anggota sebagai Bendahara',
      ket: settings.golBendahara || 'PNS, Gol. ...',
    },
    {
      no: 3,
      nama: settings.namaUnsurGuru,
      nip: settings.nipUnsurGuru,
      jabatan: 'Anggota (unsur guru)',
      ket: settings.golUnsurGuru || 'PNS, Gol. ...',
    },
    {
      no: 4,
      nama: settings.namaKomite,
      nip: '-',
      jabatan: 'Anggota',
      ket: 'Unsur Komite Sekolah',
    },
    {
      no: 5,
      nama: settings.namaUnsurOrtu,
      nip: '-',
      jabatan: 'Anggota',
      ket: 'Unsur Orangtua Peserta Didik',
    },
  ];

  const LampiranHeader = ({ nomorLampiran }: { nomorLampiran: 1 | 2 }) => (
    <div className="text-[8.8pt] font-serif mb-4">
      <table className="border-collapse">
        <tbody>
          <tr>
            <td className="pr-4 font-semibold w-[96px]">Lampiran {nomorLampiran}</td>
            <td>: KEPUTUSAN KEPALA SEKOLAH {school.nama_sekolah.toUpperCase()}</td>
          </tr>
          <tr>
            <td className="pr-4 font-semibold">Nomor</td>
            <td>: {settings.nomorSk}</td>
          </tr>
          <tr>
            <td className="pr-4 font-semibold">Tanggal</td>
            <td>: {tglSk}</td>
          </tr>
        </tbody>
      </table>
      <div className="border-t-[1.5px] border-black mt-1.5" />
    </div>
  );

  return (
    <>
      {/* Page 1: Menimbang & Mengingat 1-7 */}
      <section className="doc-sheet doc-sheet-portrait bg-white text-slate-900 font-serif">
        <KopSurat school={school} settings={settings} showDisdik />

        <div className="text-center mt-1 mb-2.5">
          <div className="text-[10pt] font-bold underline uppercase">
            KEPUTUSAN KEPALA {school.nama_sekolah.toUpperCase()}
          </div>
          <div className="text-[9.5pt] font-bold mt-0.5">Nomor : {settings.nomorSk}</div>
        </div>

        <div className="text-center text-[9.5pt] uppercase leading-snug mb-3">
          <div className="tracking-[0.25em] mb-1">TENTANG</div>
          <div className="font-medium">PENETAPAN TIM BOS SEKOLAH</div>
          <div>PADA {school.nama_sekolah.toUpperCase()}</div>
          <div>TAHUN ANGGARAN {tahun}</div>
        </div>

        <div className="text-center text-[9.2pt] uppercase leading-snug mb-2.5">
          <div>KEPALA SEKOLAH {school.nama_sekolah.toUpperCase()}</div>
          <div>
            KECAMATAN {kec.toUpperCase()} KABUPATEN {settings.kabupaten.toUpperCase()}
          </div>
        </div>

        <table className="w-full text-[8.5pt] leading-[1.35] text-justify border-collapse">
          <tbody>
            <tr>
              <td className="align-top w-[82px] pr-2 font-medium py-1">Menimbang</td>
              <td className="align-top w-[12px] py-1">:</td>
              <td className="align-top py-1">
                <ol className="list-[lower-alpha] pl-4 space-y-1">
                  <li>
                    bahwa untuk meningkatkan akses dan mutu pendidikan sebagai salah satu prioritas
                    pembangunan nasional, perlu mendorong pemerintah daerah dalam menyelenggarakan
                    pendidikan bagi masyarakat melalui pengalokasian dana bantuan operasional sekolah;
                  </li>
                  <li>
                    bahwa agar pengalokasian dana bantuan operasional sekolah sebagaimana dimaksud dalam
                    huruf a sesuai dengan tujuan dan sasaran perlu petunjuk teknis dan pengelolaan dana
                    BOSP yang efektif, efisien, transparan, dan akuntabel;
                  </li>
                  <li>
                    bahwa dalam rangka kelancaran pelaksanaan pelayanan pendidikan yang didanai melalui
                    Dana Bantuan Operasional Satuan Pendidikan (BOSP) perlu menetapkan Tim Pengelola
                    Dana BOSP untuk Satuan Pendidikan;
                  </li>
                  <li>
                    bahwa berdasarkan pertimbangan sebagaimana dimaksud dalam huruf a, huruf b, dan huruf
                    c perlu menetapkan Surat Keputusan Kepala {school.nama_sekolah} tentang Pembentukan
                    Tim BOS Sekolah tahun anggaran {tahun}.
                  </li>
                </ol>
              </td>
            </tr>
            <tr>
              <td className="align-top pr-2 font-medium pt-2">Mengingat</td>
              <td className="align-top pt-2">:</td>
              <td className="align-top pt-2">
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Undang-undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;</li>
                  <li>
                    Undang-undang Nomor 33 Tahun 2004 tentang perimbangan Keuangan Antara pemerintah
                    Pusat dan pemerintah daerah;
                  </li>
                  <li>
                    Undang-Undang Nomor 23 Tahun 2014 tentang Pemerintahan Daerah (Lembaran Negara
                    Republik Indonesia Tahun 2014 Nomor 244, Tambahan Lembaran Negara Republik Indonesia
                    Nomor 5587) sebagaimana telah beberapa kali diubah, terakhir dengan Undang-Undang
                    Nomor 9 Tahun 2015 tentang Perubahan Kedua atas Undang-Undang Nomor 23 Tahun 2014
                    tentang Pemerintahan Daerah (Lembaran Negara Republik Indonesia Tahun 2015 Nomor 58,
                    Tambahan Lembaran Negara Republik Indonesia Nomor 5679);
                  </li>
                  <li>
                    Undang-undang Nomor 3 Tahun 2017 tentang Sistem Perbukuan (Lembaran Negara Republik
                    Indonesia Tahun 2017 Nomor 102, Tambahan Lembaran Negara Republik Indonesia Nomor
                    6053);
                  </li>
                  <li>Peraturan Pemerintah Nomor 4 Tahun 2022 tentang Standar Nasional Pendidikan;</li>
                  <li>
                    Peraturan Pemerintah Nomor 47 Tahun 2008 tentang Wajib Belajar (Lembaran Negara
                    Republik Indonesia Tahun 2008 Nomor 90, Tambahan Lembaran Negara Republik Indonesia
                    Nomor 4863);
                  </li>
                  <li>
                    Peraturan Pemerintah Nomor 18 Tahun 2022 tentang Perubahan atas Peraturan Pemerintah
                    Nomor 48 Tahun 2008 tentang Pendanaan Pendidikan (Lembaran Negara Republik Indonesia
                    Tahun 2008 Nomor 91, Tambahan Lembaran Negara Republik Indonesia Nomor 4864);
                  </li>
                </ol>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* Page 2: Mengingat 8-13 + MEMUTUSKAN + Signature + Tembusan */}
      <section className="doc-sheet doc-sheet-portrait bg-white text-slate-900 font-serif">
        <div className="pl-[94px] text-[8.8pt] leading-[1.38] text-justify">
          <ol className="list-decimal pl-4 space-y-1" start={8}>
            <li>
              Peraturan Pemerintah Nomor 17 Tahun 2010 tentang Pengelolaan dan Penyelenggaraan Pendidikan
              (Lembaran Negara Republik Indonesia Tahun 2010 Nomor 23, Tambahan Lembaran Negara Republik
              Indonesia Nomor 5105) sebagaimana telah diubah dengan Peraturan Pemerintah Nomor 66 Tahun
              2010 (Lembaran Negara Republik Indonesia Tahun 2010 Nomor 112, Tambahan Lembaran Negara
              Republik Indonesia Nomor 5157);
            </li>
            <li>
              Peraturan Menteri Keuangan Nomor 204/PMK.07/2022 Tentang Pengelolaan Dana Alokasi Khusus
              Non Fisik;
            </li>
            <li>
              Keputusan Menteri Pendidikan Nasional Nomor : 044/U/2002 tentang Dewan Pendidikan dan Komite
              Sekolah;
            </li>
            <li>
              Peraturan Menteri Dalam Negeri Republik Indonesia Nomor 3 Tahun 2023 Tentang Pengelolaan
              Dana Bantuan Operasional Satuan Pendidikan Pada Pemerintah Daerah;
            </li>
            <li>{settings.dasarHukumBeritaAcara}; dan</li>
            <li>
              Peraturan Bupati Kabupaten {settings.kabupaten} Nomor 7 Tahun 2023 Tentang Perubahan Atas
              Peraturan Bupati {settings.kabupaten} Nomor 34 Tahun 2022 Tentang Pelaksanaan Transaksi
              Non Tunai Di Lingkungan Pemerintahan Kabupaten {settings.kabupaten}.
            </li>
          </ol>
        </div>

        <div className="text-center font-bold text-[10pt] tracking-[0.22em] my-4 uppercase">
          MEMUTUSKAN
        </div>

        <table className="w-full text-[8.8pt] leading-[1.42] text-justify border-collapse">
          <tbody>
            <tr>
              <td className="align-top w-[88px] pr-2 font-medium py-1.5">Menetapkan</td>
              <td className="align-top w-[12px] py-1.5">:</td>
              <td className="align-top py-1.5 font-semibold uppercase">
                KEPUTUSAN KEPALA SEKOLAH TENTANG PENETAPAN TIM BOS SEKOLAH PADA{' '}
                {school.nama_sekolah.toUpperCase()} TAHUN ANGGARAN {tahun}
              </td>
            </tr>
            <tr>
              <td className="align-top pr-2 font-medium py-1.5">PERTAMA</td>
              <td className="align-top py-1.5">:</td>
              <td className="align-top py-1.5">
                Struktur Keanggotaan Tim BOS sekolah {school.nama_sekolah} Kecamatan {kec} Kabupaten{' '}
                {settings.kabupaten} pada Tahun Anggaran {tahun} sebagaimana tercantum pada lampiran 1
                dalam keputusan ini yang terhitung mulai tanggal {tglSk};
              </td>
            </tr>
            <tr>
              <td className="align-top pr-2 font-medium py-1.5">KEDUA</td>
              <td className="align-top py-1.5">:</td>
              <td className="align-top py-1.5">
                Tugas dan Tanggungjawab Tim BOS Sekolah Tahun Anggaran {tahun} sebagaimana tercantum
                dalam lampiran 2 yang merupakan bagian tidak terpisahkan dari keputusan ini.
              </td>
            </tr>
            <tr>
              <td className="align-top pr-2 font-medium py-1.5">KETIGA</td>
              <td className="align-top py-1.5">:</td>
              <td className="align-top py-1.5">
                Keputusan ini mulai berlaku sejak tanggal ditetapkan. Apabila dikemudian hari terdapat
                kekeliruan dalam keputusan ini, maka akan dilakukan perbaikan sebagaimana mestinya.
              </td>
            </tr>
          </tbody>
        </table>

        <div className="flex justify-end mt-8 pr-6 text-[9pt]">
          <div className="min-w-[230px]">
            <div className="border-b border-black pb-1 mb-2 leading-snug">
              <div>Ditetapkan di : {settings.tempatTetapSk || kec}</div>
              <div>Pada Tanggal : {tglSk}</div>
            </div>
            <div className="text-center">
              <div>Kepala Sekolah</div>
              <div className="h-[62px]" />
              <div className="font-bold underline">{school.nama_kepsek}</div>
              <div className="text-[8.5pt]">NIP. {school.nip_kepsek || '-'}</div>
            </div>
          </div>
        </div>

        <div className="mt-8 text-[8.5pt] leading-relaxed">
          <div>Tembusan :</div>
          <ol className="list-decimal pl-5">
            <li>Yth. Kepala Dinas Pendidikan Kabupaten {settings.kabupaten};</li>
            <li>Yth. Inspektur Kabupaten {settings.kabupaten};</li>
            <li>Yth. Kepala Badan Keuangan dan Aset Daerah Kabupaten {settings.kabupaten};</li>
            <li>Yth. Tim Manajemen BOS Kabupaten {settings.kabupaten};</li>
            <li>Yang bersangkutan.</li>
          </ol>
        </div>
      </section>

      {/* Page 3: Lampiran 1 - Susunan Keanggotaan */}
      <section className="doc-sheet doc-sheet-portrait bg-white text-slate-900 font-serif">
        <LampiranHeader nomorLampiran={1} />

        <div className="text-center font-bold text-[10pt] uppercase leading-snug mt-4 mb-5">
          <div>SUSUNAN KEANGGOTAAN TIM BOS SEKOLAH</div>
          <div>{school.nama_sekolah.toUpperCase()}</div>
          <div>
            KECAMATAN {kec.toUpperCase()} KABUPATEN {settings.kabupaten.toUpperCase()}
          </div>
          <div>TAHUN ANGGARAN {tahun}</div>
        </div>

        <table className="doc-table text-[9pt]">
          <thead>
            <tr className="bg-white">
              <th className="border border-black px-2 py-2 text-center w-[38px]">No.</th>
              <th className="border border-black px-2 py-2 text-center">Nama</th>
              <th className="border border-black px-2 py-2 text-center w-[132px]">NIP</th>
              <th className="border border-black px-2 py-2 text-center w-[150px]">
                Jabatan/Tugas dalam Tim
              </th>
              <th className="border border-black px-2 py-2 text-center w-[112px]">Ket.</th>
            </tr>
          </thead>
          <tbody>
            {skMembers.map((m) => (
              <tr key={m.no} className="bg-white">
                <td className="border border-black px-2 py-3 text-center">{m.no}</td>
                <td className="border border-black px-2 py-3">{m.nama}</td>
                <td className="border border-black px-2 py-3 text-center font-mono-num text-[8pt] whitespace-nowrap">
                  {m.nip}
                </td>
                <td className="border border-black px-2 py-3">{m.jabatan}</td>
                <td className="border border-black px-2 py-3 text-[8.5pt]">{m.ket}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-end mt-12 pr-8 text-[9.5pt]">
          <div className="text-center min-w-[210px]">
            <div>Kepala Sekolah</div>
            <div className="h-[68px]" />
            <div className="font-bold underline">{school.nama_kepsek}</div>
            <div className="text-[9pt]">NIP. {school.nip_kepsek || '-'}</div>
          </div>
        </div>
      </section>

      {/* Page 4: Lampiran 2 - Tugas dan Tanggung Jawab */}
      <section className="doc-sheet doc-sheet-portrait bg-white text-slate-900 font-serif">
        <LampiranHeader nomorLampiran={2} />

        <div className="text-center font-bold text-[10pt] uppercase leading-snug mt-4 mb-6">
          <div>TUGAS DAN TANGGUNG JAWAB TIM BOS SEKOLAH</div>
          <div>PADA {school.nama_sekolah.toUpperCase()}</div>
          <div>TAHUN ANGGARAN {tahun}</div>
        </div>

        <ol className="list-decimal pl-7 text-[9.8pt] leading-[1.8] space-y-1.5 text-justify">
          <li>
            Mengisi dan memutakhirkan data Satuan Pendidikan secara lengkap dan valid ke dalam Dapodik
            sesuai dengan kondisi riil di Satuan Pendidikan;
          </li>
          <li>
            Melakukan verifikasi dan validasi isian data Satuan Pendidikan yang masuk dalam Dapodik;
          </li>
          <li>Menyusun rencana kegiatan dan anggaran Satuan Pendidikan;</li>
          <li>
            Melakukan konfirmasi penerimaan Dana BOS sudah diterima melalui sistem aplikasi penyaluran
            Dana BOSP yang disediakan oleh Kementerian;
          </li>
          <li>Melakukan penatausahaan Dana BOSP;</li>
          <li>Menggunakan Dana BOSP sesuai rencana kegiatan dan anggaran Satuan Pendidikan;</li>
          <li>Melaksanakan pengadaan barang/jasa dalam penggunaan Dana BOSP;</li>
          <li>Menyampaikan laporan realisasi penggunaan Dana BOSP; dan</li>
          <li>
            Memberikan pelayanan dan penanganan pengaduan masyarakat terhadap pengelolaan Dana BOSP.
          </li>
        </ol>

        <div className="flex justify-end mt-14 pr-8 text-[9.5pt]">
          <div className="text-center min-w-[210px]">
            <div>Kepala Sekolah</div>
            <div className="h-[68px]" />
            <div className="font-bold underline">{school.nama_kepsek}</div>
            <div className="text-[9pt]">NIP. {school.nip_kepsek || '-'}</div>
          </div>
        </div>
      </section>
    </>
  );
};
