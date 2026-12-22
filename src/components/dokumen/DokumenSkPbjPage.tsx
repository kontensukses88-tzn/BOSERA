import React from 'react';
import { DokumenPelaporanSettings, TimPbjMember } from '../../types/dokumen';
import { SchoolProfile } from '../../types/rkas';
import { buildDefaultPbjRows, cleanKecamatan } from '../../utils/dokumenCalc';
import { formatTanggalIndo } from '../../utils/terbilang';
import { KabupatenLogo } from './KabupatenLogo';

interface DocSkPbjProps {
  school: SchoolProfile;
  settings: DokumenPelaporanSettings;
}

const getScaledLogoSize = (basePx: number, logoScale?: number, maxPx = 150): number => {
  const pct = Math.min(220, Math.max(60, Number(logoScale) || 125));
  return Math.min(maxPx, Math.round((basePx * pct) / 100));
};

const SkPbjKopSurat: React.FC<{
  school: SchoolProfile;
  settings: DokumenPelaporanSettings;
}> = ({ school, settings }) => {
  const logoPx = getScaledLogoSize(62, settings.logoScale, 140);
  return (
    <div className="mb-3">
      <div className="flex items-center gap-3 pb-1.5">
        <KabupatenLogo customLogoUrl={settings.logoDataUrl} sizePx={logoPx} />
        <div className="flex-1 text-center leading-tight min-w-0 font-sans">
          <div className="text-[12pt] font-medium tracking-wide uppercase text-black">
            PEMERINTAH KABUPATEN {settings.kabupaten.toUpperCase()}
          </div>
          <div className="text-[14pt] font-bold uppercase tracking-wide text-black mt-0.5">
            {school.nama_sekolah}
          </div>
          <div className="text-[12pt] font-bold uppercase text-black">
            DINAS PENDIDIKAN
          </div>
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
/* 11. SK TIM PELAKSANA PBJ SATUAN PENDIDIKAN (Portrait, 4 Halaman)   */
/* ------------------------------------------------------------------ */
export const DocSkPbj: React.FC<DocSkPbjProps> = ({ school, settings }) => {
  const kec = cleanKecamatan(school.kecamatan);
  const tahun = school.tahun_anggaran || 2027;
  const prevYear = tahun - 1;
  const nomorSkPbj = settings.nomorSkPbj?.trim() || `400.3.5.5/ - /${prevYear}`;
  const tglSkPbjRaw = settings.tanggalSkPbj || `${prevYear}-12-07`;
  const tglSkPbj = formatTanggalIndo(tglSkPbjRaw);

  // Merge editable timPbjRows with profile fallbacks so rows 1-3 are ready out of the box
  const rawRows: TimPbjMember[] =
    settings.timPbjRows && settings.timPbjRows.length > 0
      ? settings.timPbjRows
      : buildDefaultPbjRows(school);

  const members = rawRows.map((row, idx) => {
    let nama = row.nama;
    let nip = row.nip;
    if (idx === 0 && !nama.trim()) {
      nama = school.nama_kepsek || '';
      if (!nip.trim()) nip = school.nip_kepsek || '';
    } else if (idx === 1 && !nama.trim()) {
      nama = school.nama_bendahara || '';
      if (!nip.trim()) nip = school.nip_bendahara || '';
    } else if (idx === 2 && !nama.trim() && settings.namaUnsurGuru) {
      nama = settings.namaUnsurGuru;
      if (!nip.trim() && settings.nipUnsurGuru) nip = settings.nipUnsurGuru;
    }
    return {
      no: idx + 1,
      id: row.id || `pbj_${idx + 1}`,
      nama,
      nip,
      jabatanKedinasan: row.jabatanKedinasan,
      jabatanTim: row.jabatanTim,
    };
  });

  return (
    <>
      {/* Page 1: Kop Surat, Judul, Menimbang (a-e), Mengingat (1-5) */}
      <section className="doc-sheet doc-sheet-portrait bg-white text-black font-serif">
        <SkPbjKopSurat school={school} settings={settings} />

        <div className="text-center mt-2 mb-3">
          <div className="text-[10.5pt] font-bold underline uppercase">
            SURAT KEPUTUSAN KEPALA {school.nama_sekolah.toUpperCase()}
          </div>
          <div className="text-[9.5pt] font-semibold mt-0.5">
            Nomor : {nomorSkPbj}
          </div>
        </div>

        <div className="text-center text-[9.5pt] uppercase leading-snug mb-3.5">
          <div className="tracking-[0.22em] mb-1.5">TENTANG</div>
          <div className="font-semibold">
            PENETAPAN TIM PELAKSANA PENGADAAN BARANG DAN JASA SATUAN PENDIDIKAN
          </div>
          <div>PADA {school.nama_sekolah.toUpperCase()}</div>
          <div>TAHUN ANGGARAN {tahun}</div>
        </div>

        <div className="text-center text-[9.2pt] uppercase leading-snug mb-3">
          <div>KEPALA SEKOLAH {school.nama_sekolah.toUpperCase()}</div>
          <div>
            KECAMATAN {kec.toUpperCase()} KABUPATEN {settings.kabupaten.toUpperCase()}
          </div>
        </div>

        <table className="w-full text-[8.8pt] leading-[1.4] text-justify border-collapse">
          <tbody>
            <tr>
              <td className="align-top w-[86px] pr-2 font-medium py-1">Menimbang</td>
              <td className="align-top w-[12px] py-1">:</td>
              <td className="align-top py-1">
                <ol className="list-[lower-alpha] pl-4 space-y-1">
                  <li>
                    bahwa satuan pendidikan sebagai entitas layanan pendidikan dalam melakukan
                    pengelolaan dana dan belanja barang/jasa untuk mencapai tujuan pendidikan harus
                    dilakukan sesuai dengan kebutuhan dan dapat terkelola secara efektif, efisien,
                    transparan, dan akuntabel;
                  </li>
                  <li>
                    bahwa agar pelaksanaan pengadaan barang/jasa oleh satuan pendidikan dapat
                    dilakukan sesuai dengan kebutuhan satuan pendidikan dan tidak memberikan beban
                    administrasi diperlukan sistem pelaksanaan pengadaan barang/jasa yang sederhana
                    dan akuntabel;
                  </li>
                  <li>
                    bahwa dalam rangka usaha meningkatkan ketertiban dalam pelaksanaan pengadaan
                    Barang/Jasa di sekolah perlu dilaksanakan dengan sebaik-baiknya sesuai dengan
                    peraturan perundang-undangan yang berlaku;
                  </li>
                  <li>
                    bahwa berdasarkan pertimbangan sebagaimana dimaksud dalam huruf a, huruf b, dan
                    huruf c perlu menetapkan Tim Pelaksana Pengadaan Barang/Jasa yang ditetapkan
                    dengan Surat Keputusan Kepala Sekolah;
                  </li>
                  <li>
                    bahwa nama yang tercantum pada lampiran Keputusan ini dipandang cakap dan mampu
                    untuk melaksanakan tugas sebagai Tim Pelaksana Pengadaan Barang/Jasa Sekolah
                    Tahun Anggaran {tahun}.
                  </li>
                </ol>
              </td>
            </tr>
            <tr>
              <td className="align-top pr-2 font-medium pt-2.5">Mengingat</td>
              <td className="align-top pt-2.5">:</td>
              <td className="align-top pt-2.5">
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Undang-undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;</li>
                  <li>
                    Undang-undang Nomor 33 Tahun 2004 tentang Perimbangan Keuangan Antara Pemerintah
                    Pusat dan Pemerintah Daerah;
                  </li>
                  <li>
                    Undang-Undang Nomor 23 Tahun 2014 tentang Pemerintahan Daerah (Lembaran Negara
                    Republik Indonesia Tahun 2014 Nomor 244, Tambahan Lembaran Negara Republik
                    Indonesia Nomor 5587) sebagaimana telah beberapa kali diubah terakhir dengan
                    Undang-Undang Nomor 9 Tahun 2015 tentang Perubahan Kedua atas Undang-Undang
                    Nomor 23 Tahun 2014 tentang Pemerintahan Daerah (Lembaran Negara Republik
                    Indonesia Tahun 2015 Nomor 58, Tambahan Lembaran Negara Republik Indonesia Nomor
                    5679);
                  </li>
                  <li>Peraturan Pemerintah Nomor 4 Tahun 2022 tentang Standar Nasional Pendidikan;</li>
                  <li>
                    Peraturan Pemerintah Nomor 18 Tahun 2022 tentang Perubahan atas Peraturan
                    Pemerintah Nomor 48 Tahun 2008 tentang Pendanaan Pendidikan (Lembaran Negara
                    Republik Indonesia Tahun 2008 Nomor 91, Tambahan Lembaran Negara Republik
                    Indonesia Nomor 4864);
                  </li>
                </ol>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* Page 2: Mengingat (6-13) + MEMUTUSKAN + MENETAPKAN, PERTAMA, KEDUA */}
      <section className="doc-sheet doc-sheet-portrait bg-white text-black font-serif">
        <div className="pl-[98px] text-[8.8pt] leading-[1.4] text-justify">
          <ol className="list-decimal pl-4 space-y-1" start={6}>
            <li>
              Peraturan Pemerintah Nomor 17 Tahun 2010 tentang Pengelolaan dan Penyelenggaraan
              Pendidikan (Lembaran Negara Republik Indonesia Tahun 2010 Nomor 23, Tambahan Lembaran
              Negara Republik Indonesia Nomor 5105) sebagaimana telah diubah dengan Peraturan
              Pemerintah Nomor 66 Tahun 2010 (Lembaran Negara Republik Indonesia Tahun 2010 Nomor
              112, Tambahan Lembaran Negara Republik Indonesia Nomor 5157);
            </li>
            <li>
              Peraturan Pemerintah Republik Indonesia Nomor 28 Tahun 2020 tentang Perubahan atas
              Peraturan Pemerintah Nomor 27 Tahun 2014 tentang Pengelolaan Barang Milik
              Negara/Daerah (Lembaran Negara Republik Indonesia Tahun 2014 Nomor 92, Tambahan
              Lembaran Negara Republik Indonesia Nomor 5533);
            </li>
            <li>
              Peraturan Presiden Republik Indonesia Nomor 12 Tahun 2021 tentang Perubahan atas
              Peraturan Presiden Nomor 16 Tahun 2018 tentang Pengadaan Barang/Jasa Pemerintah;
            </li>
            <li>
              Peraturan Menteri Keuangan Nomor 204/PMK.07/2022 Tentang Pengelolaan Dana Alokasi
              Khusus Non Fisik;
            </li>
            <li>
              Peraturan Menteri Dalam Negeri Republik Indonesia Nomor 3 Tahun 2023 tentang
              Pengelolaan Dana Bantuan Operasional Satuan Pendidikan Pada Pemerintah Daerah;
            </li>
            <li>
              Peraturan Menteri Pendidikan Dasar dan Menengah Republik Indonesia Nomor 15 Tahun 2026
              Tentang Tata Cara Belanja Barang/Jasa Oleh Satuan Pendidikan;
            </li>
            <li>
              Peraturan Menteri Pendidikan Dasar dan Menengah Republik Indonesia Nomor 8 Tahun 2026
              Tentang Petunjuk Teknis Pengelolaan Dana Bantuan Operasional Satuan Pendidikan; dan
            </li>
            <li>
              Peraturan Bupati Kabupaten {settings.kabupaten} Nomor 7 Tahun 2023 Tentang Perubahan
              Atas Peraturan Bupati {settings.kabupaten} Nomor 34 Tahun 2022 Tentang Pelaksanaan
              Transaksi Non Tunai Di Lingkungan Pemerintahan Kabupaten {settings.kabupaten}.
            </li>
          </ol>
        </div>

        <div className="text-center font-bold text-[10pt] tracking-[0.22em] my-5 uppercase">
          MEMUTUSKAN
        </div>

        <table className="w-full text-[8.8pt] leading-[1.42] text-justify border-collapse">
          <tbody>
            <tr>
              <td className="align-top w-[86px] pr-2 font-medium py-1.5">MENETAPKAN</td>
              <td className="align-top w-[12px] py-1.5">:</td>
              <td className="align-top py-1.5 font-semibold uppercase">
                KEPUTUSAN KEPALA SEKOLAH {school.nama_sekolah.toUpperCase()} TENTANG PENETAPAN TIM
                PELAKSANA PENGADAAN BARANG/JASA SATUAN PENDIDIKAN TAHUN ANGGARAN {tahun}.
              </td>
            </tr>
            <tr>
              <td className="align-top pr-2 font-medium py-1.5">PERTAMA</td>
              <td className="align-top py-1.5">:</td>
              <td className="align-top py-1.5">
                Membentuk Tim Pelaksana Pengadaan Barang/Jasa Sekolah Tahun Anggaran {tahun} dengan
                susunan keanggotaan sebagaimana tercantum dalam lampiran Surat Keputusan ini yang
                terhitung mulai tanggal <strong>{tglSkPbj}</strong>;
              </td>
            </tr>
            <tr>
              <td className="align-top pr-2 font-medium py-1.5">KEDUA</td>
              <td className="align-top py-1.5">:</td>
              <td className="align-top py-1.5">
                <div>
                  Dalam melaksanakan Pengadaan Barang/Jasa Satuan Pendidikan, bertanggung jawab
                  untuk:
                </div>
                <ol className="list-decimal pl-5 mt-1 space-y-1">
                  <li>
                    melaksanakan PBJ Satuan Pendidikan sesuai dengan prinsip PBJ, yaitu efektif,
                    efisien, transparan, terbuka, bersaing, adil dan akuntabel;
                  </li>
                  <li>
                    bekerja secara profesional, mandiri, dan menjaga kerahasiaan informasi yang
                    menurut sifatnya harus dirahasiakan untuk mencegah penyimpangan dalam PBJ Satuan
                    Pendidikan;
                  </li>
                  <li>
                    tidak saling mempengaruhi baik langsung maupun tidak langsung yang mengakibatkan
                    persaingan usaha tidak sehat dalam PBJ Satuan Pendidikan;
                  </li>
                  <li>
                    menerima dan bertanggung jawab atas segala keputusan yang ditetapkan sesuai
                    dengan kesepakatan PBJ Satuan Pendidikan;
                  </li>
                  <li>
                    menghindari dan mencegah terjadinya pertentangan kepentingan pihak yang terkait,
                    baik secara langsung maupun tidak langsung, yang berakibat persaingan usaha
                    tidak sehat dalam PBJ Satuan Pendidikan;
                  </li>
                  <li>
                    menghindari dan mencegah pemborosan dan kebocoran keuangan Satuan Pendidikan;
                    dan
                  </li>
                  <li>
                    menghindari dan mencegah penyalahgunaan wewenang dan/atau kolusi dalam PBJ
                    Satuan Pendidikan.
                  </li>
                </ol>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* Page 3: KETIGA, KEEMPAT, KELIMA + Tanda Tangan + Tembusan */}
      <section className="doc-sheet doc-sheet-portrait bg-white text-black font-serif">
        <table className="w-full text-[9pt] leading-[1.45] text-justify border-collapse mt-2">
          <tbody>
            <tr>
              <td className="align-top w-[86px] pr-2 font-medium py-2">KETIGA</td>
              <td className="align-top w-[12px] py-2">:</td>
              <td className="align-top py-2">
                Segala biaya yang timbul akibat pelaksanaan Surat Keputusan ini dibebankan pada
                anggaran yang ada;
              </td>
            </tr>
            <tr>
              <td className="align-top pr-2 font-medium py-2">KEEMPAT</td>
              <td className="align-top py-2">:</td>
              <td className="align-top py-2">
                Keputusan ini dievaluasi setiap 1 (satu) tahun sekali;
              </td>
            </tr>
            <tr>
              <td className="align-top pr-2 font-medium py-2">KELIMA</td>
              <td className="align-top py-2">:</td>
              <td className="align-top py-2">
                Keputusan ini berlaku sejak tanggal ditetapkan selama satu tahun anggaran dengan
                ketentuan apabila terdapat kekeliruan dalam keputusan ini akan diadakan perbaikan
                sebagaimana mestinya.
              </td>
            </tr>
          </tbody>
        </table>

        <div className="print-break-inside-avoid flex justify-end mt-12 pr-6 text-[9.2pt]">
          <div className="min-w-[240px]">
            <div className="border-b border-black pb-1 mb-2.5 leading-snug">
              <div>Ditetapkan di : {settings.tempatTetapSk || kec}</div>
              <div>Pada Tanggal : {tglSkPbj}</div>
            </div>
            <div className="text-center">
              <div>Kepala Sekolah,</div>
              <div className="h-[68px]" />
              <div className="font-bold underline whitespace-nowrap">{school.nama_kepsek}</div>
              <div className="text-[8.8pt] whitespace-nowrap">NIP. {school.nip_kepsek || '-'}</div>
            </div>
          </div>
        </div>

        <div className="mt-12 text-[8.8pt] leading-relaxed">
          <div className="font-medium underline mb-1">Tembusan :</div>
          <ol className="list-decimal pl-5 space-y-0.5">
            <li>Yth. Kepala Dinas Pendidikan Kabupaten {settings.kabupaten};</li>
            <li>Yth. Inspektur Kabupaten {settings.kabupaten};</li>
            <li>Yth. Kepala Badan Keuangan dan Aset Daerah Kabupaten {settings.kabupaten};</li>
            <li>Yth. Tim Manajemen BOS Kabupaten {settings.kabupaten};</li>
            <li>Yth. Bendahara Barang Kabupaten {settings.kabupaten};</li>
            <li>Yth. Komite {school.nama_sekolah};</li>
            <li>Yth. Yang bersangkutan.</li>
          </ol>
        </div>
      </section>

      {/* Page 4: Lampiran - Susunan Tim Pelaksana Pengadaan Barang/Jasa */}
      <section className="doc-sheet doc-sheet-portrait bg-white text-black font-serif">
        <div className="text-[8.8pt] leading-snug mb-3">
          <table className="border-collapse">
            <tbody>
              <tr>
                <td className="pr-4 font-semibold">Lampiran</td>
                <td>: SURAT KEPUTUSAN KEPALA SEKOLAH {school.nama_sekolah.toUpperCase()}</td>
              </tr>
              <tr>
                <td className="pr-4 font-semibold">Nomor</td>
                <td>: {nomorSkPbj}</td>
              </tr>
              <tr>
                <td className="pr-4 font-semibold">Tanggal</td>
                <td>: {tglSkPbj}</td>
              </tr>
            </tbody>
          </table>
          <div className="border-t-[1.5px] border-black mt-1.5" />
        </div>

        <div className="text-center font-bold text-[10pt] uppercase leading-snug mt-5 mb-5">
          <div>SUSUNAN TIM PELAKSANA PENGADAAN BARANG/JASA</div>
          <div>{school.nama_sekolah.toUpperCase()}</div>
          <div>TAHUN ANGGARAN {tahun}</div>
        </div>

        <table className="doc-table text-[9pt]">
          <thead>
            <tr className="bg-white">
              <th className="px-2 py-2 text-center font-bold w-[38px]">No</th>
              <th className="px-2.5 py-2 text-center font-bold">Nama</th>
              <th className="px-2 py-2 text-center font-bold w-[142px] whitespace-nowrap">NIP</th>
              <th className="px-2 py-2 text-center font-bold w-[112px]">Jabatan Kedinasan</th>
              <th className="px-2 py-2 text-center font-bold w-[124px]">Jabatan dalam Tim</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id} className="bg-white">
                <td className="px-2 py-3.5 text-center align-middle">{m.no}</td>
                <td className="px-2.5 py-3.5 align-middle font-medium">{m.nama}</td>
                <td className="px-2 py-3.5 text-center font-mono-num text-[8.2pt] whitespace-nowrap align-middle">
                  {m.nip}
                </td>
                <td className="px-2 py-3.5 text-center align-middle">{m.jabatanKedinasan}</td>
                <td className="px-2 py-3.5 text-center align-middle">{m.jabatanTim}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="print-break-inside-avoid flex justify-end mt-14 pr-8 text-[9.5pt]">
          <div className="text-center min-w-[220px]">
            <div>Kepala Sekolah,</div>
            <div className="h-[68px]" />
            <div className="font-bold underline whitespace-nowrap">{school.nama_kepsek}</div>
            <div className="text-[9pt] whitespace-nowrap">NIP. {school.nip_kepsek || '-'}</div>
          </div>
        </div>
      </section>
    </>
  );
};
