import React, { useMemo } from 'react';
import { Pencil, RotateCcw } from 'lucide-react';
import {
  DokumenPerencanaanOverride,
  RealisasiTransaction,
  RealisasiVendor,
  StandingInstructionSettings,
} from '../types/realisasi';
import { SchoolProfile } from '../types/rkas';
import { formatAngkaId, formatTanggalIndo } from '../utils/terbilang';

interface DokumenPerencanaanSheetProps {
  transaction: RealisasiTransaction;
  school: SchoolProfile;
  vendor?: RealisasiVendor;
  settings: StandingInstructionSettings;
  override?: DokumenPerencanaanOverride;
  showEditor: boolean;
  onToggleEditor: () => void;
  onChangeOverride: (next: DokumenPerencanaanOverride) => void;
  onResetOverride: () => void;
}

export interface DokumenPerencanaanPrintBodyProps {
  transaction: RealisasiTransaction;
  school: SchoolProfile;
  vendor?: RealisasiVendor;
  settings: StandingInstructionSettings;
  override?: DokumenPerencanaanOverride;
  asDocSheet?: boolean;
}

export function resolveDokumenPerencanaanFields(
  transaction: RealisasiTransaction,
  school: SchoolProfile,
  vendor: RealisasiVendor | undefined,
  settings: StandingInstructionSettings,
  override: DokumenPerencanaanOverride | undefined
) {
  const rawSchoolName = (settings.namaSekolah || school.nama_sekolah || '').trim();
  const rawKec = (settings.kecamatan || school.kecamatan || '').trim();
  const hasKecInName = rawKec && rawSchoolName.toLowerCase().includes(rawKec.toLowerCase());
  const namaSatuanPendidikanDefault = (
    hasKecInName || !rawKec ? rawSchoolName : `${rawSchoolName} Kecamatan ${rawKec}`
  ).toUpperCase();

  const alamatSatuanPendidikanDefault = (settings.alamatSekolah || '').trim();

  const uniqueCats = Array.from(
    new Set(transaction.items.map((it) => (it.kategori || '').trim()).filter(Boolean))
  );
  const kategoriBarangJasaDefault =
    uniqueCats.length > 0 ? uniqueCats.join(', ').toUpperCase() : '-';

  const specFromItems = transaction.items
    .map((it) => {
      const label = (it.uraianCustom || it.namaBarang || '').trim();
      if (!label) return '';
      if (it.volRencana > 0 && it.sat) {
        const cleanSat = it.sat.trim().toLowerCase().replace(/\s+/g, '');
        return `${label} @${it.volRencana}${cleanSat}`;
      }
      return label;
    })
    .filter(Boolean)
    .join(', ');

  const spesifikasiDefault = (transaction.keterangan || '').trim() || specFromItems || '-';

  const tahun =
    (transaction.tanggal || '').slice(0, 4) ||
    String(school.tahun_anggaran || new Date().getFullYear());
  const uniqueSources = Array.from(
    new Set(transaction.items.map((it) => (it.sumberDana || '').trim()).filter(Boolean))
  );
  const sourceLabel =
    uniqueSources.length > 0
      ? `${uniqueSources.join(' / ')} ${tahun}`
      : (settings.sumberDanaLabel || `BOSP REGULER ${tahun}`).trim();
  const alokasiAnggaranDefault = sourceLabel.toUpperCase();

  const identitasPenyediaDefault = (vendor?.nama || transaction.vendorNama || '-')
    .trim()
    .toUpperCase();
  const npwpPenyediaDefault = (vendor?.npwp || '-').trim() || '-';
  const kotaDefault = (settings.kotaSurat || settings.kecamatan || school.kecamatan || '').trim();

  return {
    noPesanan: override?.noPesanan ?? (transaction.nomorPo || transaction.noBukti || '-').trim(),
    namaSatuanPendidikan: override?.namaSatuanPendidikan ?? namaSatuanPendidikanDefault,
    alamatSatuanPendidikan:
      override?.alamatSatuanPendidikan ?? (alamatSatuanPendidikanDefault || '-'),
    kategoriBarangJasa: override?.kategoriBarangJasa ?? kategoriBarangJasaDefault,
    spesifikasi: override?.spesifikasi ?? spesifikasiDefault,
    waktuSerahTerima:
      override?.waktuSerahTerima ?? (transaction.tanggal || new Date().toISOString().slice(0, 10)),
    lokasiSerahTerima: override?.lokasiSerahTerima ?? (alamatSatuanPendidikanDefault || '-'),
    alokasiAnggaran: override?.alokasiAnggaran ?? alokasiAnggaranDefault,
    identitasPenyedia: override?.identitasPenyedia ?? identitasPenyediaDefault,
    npwpPenyedia: override?.npwpPenyedia ?? npwpPenyediaDefault,
    kota: override?.kota ?? kotaDefault,
    jabatanPenandatangan: override?.jabatanPenandatangan ?? 'Pelaksana',
    pelaksanaNama:
      override?.pelaksanaNama ?? (settings.bendaharaNama || school.nama_bendahara || '').trim(),
    pelaksanaNip:
      override?.pelaksanaNip ?? (settings.bendaharaNip || school.nip_bendahara || '').trim(),
  };
}

export const DokumenPerencanaanPrintBody: React.FC<DokumenPerencanaanPrintBodyProps> = ({
  transaction,
  school,
  vendor,
  settings,
  override,
  asDocSheet = false,
}) => {
  const fields = useMemo(
    () => resolveDokumenPerencanaanFields(transaction, school, vendor, settings, override),
    [transaction, school, vendor, settings, override]
  );

  const formattedTanggal = formatTanggalIndo(fields.waktuSerahTerima);
  const formattedNominal = `Rp ${formatAngkaId(transaction.totalRealisasi)},00`;

  const body = (
    <>
      {/* Top-right No Pesanan */}
      <div className="text-right text-xs font-bold mb-6">
        No Pesanan : {fields.noPesanan}
      </div>

      {/* Title */}
      <h2 className="text-center text-lg font-extrabold tracking-wide uppercase mb-7">
        DOKUMEN PERENCANAAN
      </h2>

      {/* School & Category Metadata */}
      <table className="w-full text-[13px] mb-5 border-collapse">
        <tbody>
          <tr>
            <td className="font-bold align-top py-1 pr-2 w-[215px] whitespace-nowrap">
              Nama Satuan Pendidikan
            </td>
            <td className="align-top py-1 pr-1.5 w-[10px]">:</td>
            <td className="font-bold uppercase align-top py-1">
              {fields.namaSatuanPendidikan}
            </td>
          </tr>
          <tr>
            <td className="font-bold align-top py-1 pr-2 whitespace-nowrap">
              Alamat Satuan Pendidikan
            </td>
            <td className="align-top py-1 pr-1.5">:</td>
            <td className="align-top py-1">
              {fields.alamatSatuanPendidikan}
            </td>
          </tr>
          <tr>
            <td className="font-bold align-top py-2.5 pr-2 whitespace-nowrap">
              Kategori Barang/Jasa
            </td>
            <td className="align-top py-2.5 pr-1.5">:</td>
            <td className="align-top py-2.5 uppercase">
              (*) {fields.kategoriBarangJasa}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Main Planning Table */}
      <table className="w-full border-collapse border border-black text-[13px]">
        <thead>
          <tr>
            <th className="border border-black px-2 py-2.5 text-center font-bold w-[46px]">
              No
            </th>
            <th className="border border-black px-3 py-2.5 text-center font-bold w-[240px]">
              Jenis
            </th>
            <th className="border border-black px-3 py-2.5 text-center font-bold">
              Keterangan
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-black px-2 py-2.5 text-center align-top">1</td>
            <td className="border border-black px-3 py-2.5 font-bold align-top">
              Jumlah barang/jasa
            </td>
            <td className="border border-black px-3 py-2.5 font-bold align-top font-mono-num">
              {formattedNominal}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-2.5 text-center align-top">2</td>
            <td className="border border-black px-3 py-2.5 font-bold align-top">
              Spesifikasi/ruang lingkup barang/jasa
            </td>
            <td className="border border-black px-3 py-2.5 font-bold align-top whitespace-pre-line break-words">
              {fields.spesifikasi}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-2.5 text-center align-top">3</td>
            <td className="border border-black px-3 py-2.5 font-bold align-top">
              Waktu serah terima
            </td>
            <td className="border border-black px-3 py-2.5 align-top">
              {formattedTanggal}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-2.5 text-center align-top">4</td>
            <td className="border border-black px-3 py-2.5 font-bold align-top">
              Lokasi serah terima
            </td>
            <td className="border border-black px-3 py-2.5 align-top">
              {fields.lokasiSerahTerima}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-2.5 text-center align-top">5</td>
            <td className="border border-black px-3 py-2.5 font-bold align-top">
              Alokasi anggaran
            </td>
            <td className="border border-black px-3 py-2.5 font-bold uppercase align-top">
              {fields.alokasiAnggaran}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-2.5 text-center align-top">6</td>
            <td className="border border-black px-3 py-2.5 font-bold align-top">
              Persyaratan Penyedia
            </td>
            <td className="border border-black px-3 py-2.5 align-top leading-relaxed">
              <div>Perorangan/Badan Usaha Memenuhi syarat sebagai berikut :</div>
              <div className="font-bold mt-1">
                a. Identitas Penyedia : {fields.identitasPenyedia}
              </div>
              <div className="font-bold mt-0.5">
                b. NPWP : {fields.npwpPenyedia}
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      {/* Signature Block */}
      <div className="flex justify-end mt-12 print-break-inside-avoid">
        <div className="w-[260px] text-center text-[13px]">
          <div>
            {fields.kota ? `${fields.kota}, ` : ''}
            {formattedTanggal}
          </div>
          <div className="font-bold mt-1">{fields.jabatanPenandatangan || 'Pelaksana'}</div>
          <div className="h-20" />
          <div className="font-bold uppercase">{fields.pelaksanaNama || '-'}</div>
          <div>NIP. {fields.pelaksanaNip || '-'}</div>
        </div>
      </div>
    </>
  );

  if (asDocSheet) {
    return (
      <section className="doc-sheet doc-sheet-portrait bg-white text-black font-sans text-[12px] leading-relaxed">
        {body}
      </section>
    );
  }

  return (
    <div className="bg-white text-black px-2 sm:px-6 py-4 text-[13px] leading-relaxed print:px-4 print:py-2">
      {body}
    </div>
  );
};

export const DokumenPerencanaanSheet: React.FC<DokumenPerencanaanSheetProps> = ({
  transaction,
  school,
  vendor,
  settings,
  override,
  showEditor,
  onToggleEditor,
  onChangeOverride,
  onResetOverride,
}) => {
  const defaults = useMemo(() => {
    const rawSchoolName = (settings.namaSekolah || school.nama_sekolah || '').trim();
    const rawKec = (settings.kecamatan || school.kecamatan || '').trim();
    const hasKecInName = rawKec && rawSchoolName.toLowerCase().includes(rawKec.toLowerCase());
    const namaSatuanPendidikan = (
      hasKecInName || !rawKec ? rawSchoolName : `${rawSchoolName} Kecamatan ${rawKec}`
    ).toUpperCase();

    const alamatSatuanPendidikan = (settings.alamatSekolah || '').trim();

    const uniqueCats = Array.from(
      new Set(transaction.items.map((it) => (it.kategori || '').trim()).filter(Boolean))
    );
    const kategoriBarangJasa = uniqueCats.length > 0 ? uniqueCats.join(', ').toUpperCase() : '-';

    const specFromItems = transaction.items
      .map((it) => {
        const label = (it.uraianCustom || it.namaBarang || '').trim();
        if (!label) return '';
        if (it.volRencana > 0 && it.sat) {
          const cleanSat = it.sat.trim().toLowerCase().replace(/\s+/g, '');
          return `${label} @${it.volRencana}${cleanSat}`;
        }
        return label;
      })
      .filter(Boolean)
      .join(', ');

    const spesifikasi = (transaction.keterangan || '').trim() || specFromItems || '-';

    const tahun =
      (transaction.tanggal || '').slice(0, 4) || String(school.tahun_anggaran || new Date().getFullYear());
    const uniqueSources = Array.from(
      new Set(transaction.items.map((it) => (it.sumberDana || '').trim()).filter(Boolean))
    );
    const sourceLabel =
      uniqueSources.length > 0
        ? `${uniqueSources.join(' / ')} ${tahun}`
        : (settings.sumberDanaLabel || `BOSP REGULER ${tahun}`).trim();
    const alokasiAnggaran = sourceLabel.toUpperCase();

    const identitasPenyedia = (vendor?.nama || transaction.vendorNama || '-').trim().toUpperCase();
    const npwpPenyedia = (vendor?.npwp || '-').trim() || '-';
    const kota = (settings.kotaSurat || settings.kecamatan || school.kecamatan || '').trim();

    return {
      noPesanan: (transaction.nomorPo || transaction.noBukti || '-').trim(),
      namaSatuanPendidikan,
      alamatSatuanPendidikan: alamatSatuanPendidikan || '-',
      kategoriBarangJasa,
      spesifikasi,
      waktuSerahTerima: transaction.tanggal || new Date().toISOString().slice(0, 10),
      lokasiSerahTerima: alamatSatuanPendidikan || '-',
      alokasiAnggaran,
      identitasPenyedia,
      npwpPenyedia,
      kota,
      jabatanPenandatangan: 'Pelaksana',
      pelaksanaNama: (settings.bendaharaNama || school.nama_bendahara || '').trim(),
      pelaksanaNip: (settings.bendaharaNip || school.nip_bendahara || '').trim(),
    };
  }, [transaction, school, vendor, settings]);

  const noPesanan = override?.noPesanan ?? defaults.noPesanan;
  const namaSatuanPendidikan = override?.namaSatuanPendidikan ?? defaults.namaSatuanPendidikan;
  const alamatSatuanPendidikan =
    override?.alamatSatuanPendidikan ?? defaults.alamatSatuanPendidikan;
  const kategoriBarangJasa = override?.kategoriBarangJasa ?? defaults.kategoriBarangJasa;
  const spesifikasi = override?.spesifikasi ?? defaults.spesifikasi;
  const waktuSerahTerima = override?.waktuSerahTerima ?? defaults.waktuSerahTerima;
  const lokasiSerahTerima = override?.lokasiSerahTerima ?? defaults.lokasiSerahTerima;
  const alokasiAnggaran = override?.alokasiAnggaran ?? defaults.alokasiAnggaran;
  const identitasPenyedia = override?.identitasPenyedia ?? defaults.identitasPenyedia;
  const npwpPenyedia = override?.npwpPenyedia ?? defaults.npwpPenyedia;
  const kota = override?.kota ?? defaults.kota;
  const jabatanPenandatangan = override?.jabatanPenandatangan ?? defaults.jabatanPenandatangan;
  const pelaksanaNama = override?.pelaksanaNama ?? defaults.pelaksanaNama;
  const pelaksanaNip = override?.pelaksanaNip ?? defaults.pelaksanaNip;

  const hasOverride = Boolean(override && Object.keys(override).length > 0);

  const patch = (next: Partial<DokumenPerencanaanOverride>) => {
    onChangeOverride({ ...(override || {}), ...next });
  };

  return (
    <div className="space-y-4">
      {/* Inline Editor Controls (screen only) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg">
        <div className="text-[11px] text-slate-600">
          Format <strong>Dokumen Perencanaan</strong> otomatis mengikuti data bukti realisasi, vendor, dan profil sekolah.
        </div>
        <div className="flex items-center gap-2">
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

      {showEditor && (
        <div className="no-print p-4 bg-blue-50/50 border border-blue-200 rounded-lg space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                No Pesanan
              </label>
              <input
                type="text"
                value={noPesanan}
                onChange={(e) => patch({ noPesanan: e.target.value })}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Waktu Serah Terima (Tanggal)
              </label>
              <input
                type="date"
                value={waktuSerahTerima}
                onChange={(e) => patch({ waktuSerahTerima: e.target.value })}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Nama Satuan Pendidikan
              </label>
              <input
                type="text"
                value={namaSatuanPendidikan}
                onChange={(e) => patch({ namaSatuanPendidikan: e.target.value })}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Alamat Satuan Pendidikan
              </label>
              <input
                type="text"
                value={alamatSatuanPendidikan}
                onChange={(e) => patch({ alamatSatuanPendidikan: e.target.value })}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Kategori Barang/Jasa
              </label>
              <input
                type="text"
                value={kategoriBarangJasa}
                onChange={(e) => patch({ kategoriBarangJasa: e.target.value })}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Spesifikasi / Ruang Lingkup Barang/Jasa
              </label>
              <textarea
                rows={2}
                value={spesifikasi}
                onChange={(e) => patch({ spesifikasi: e.target.value })}
                className="w-full p-2 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Lokasi Serah Terima
              </label>
              <input
                type="text"
                value={lokasiSerahTerima}
                onChange={(e) => patch({ lokasiSerahTerima: e.target.value })}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Alokasi Anggaran
              </label>
              <input
                type="text"
                value={alokasiAnggaran}
                onChange={(e) => patch({ alokasiAnggaran: e.target.value })}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Kota / Tempat Tanggal
              </label>
              <input
                type="text"
                value={kota}
                onChange={(e) => patch({ kota: e.target.value })}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Identitas Penyedia
              </label>
              <input
                type="text"
                value={identitasPenyedia}
                onChange={(e) => patch({ identitasPenyedia: e.target.value })}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                NPWP Penyedia
              </label>
              <input
                type="text"
                value={npwpPenyedia}
                onChange={(e) => patch({ npwpPenyedia: e.target.value })}
                className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div className="sm:col-span-2 pt-2 border-t border-blue-200/80 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-800">
                  Penandatangan Dokumen
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      patch({
                        jabatanPenandatangan: 'Pelaksana',
                        pelaksanaNama: (settings.bendaharaNama || school.nama_bendahara || '').trim(),
                        pelaksanaNip: (settings.bendaharaNip || school.nip_bendahara || '').trim(),
                      })
                    }
                    className="px-2 py-0.5 text-[10px] font-medium bg-white border border-slate-300 rounded hover:bg-slate-100"
                  >
                    Pakai Bendahara
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patch({
                        jabatanPenandatangan: 'Pelaksana',
                        pelaksanaNama: (settings.kepsekNama || school.nama_kepsek || '').trim(),
                        pelaksanaNip: (settings.kepsekNip || school.nip_kepsek || '').trim(),
                      })
                    }
                    className="px-2 py-0.5 text-[10px] font-medium bg-white border border-slate-300 rounded hover:bg-slate-100"
                  >
                    Pakai Kepsek
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Jabatan (mis. Pelaksana)"
                  value={jabatanPenandatangan}
                  onChange={(e) => patch({ jabatanPenandatangan: e.target.value })}
                  className="h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
                />
                <input
                  type="text"
                  placeholder="Nama Lengkap"
                  value={pelaksanaNama}
                  onChange={(e) => patch({ pelaksanaNama: e.target.value })}
                  className="h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
                />
                <input
                  type="text"
                  placeholder="NIP"
                  value={pelaksanaNip}
                  onChange={(e) => patch({ pelaksanaNip: e.target.value })}
                  className="h-8 px-2.5 bg-white border border-slate-300 rounded text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Document Sheet matching formal reference */}
      <DokumenPerencanaanPrintBody
        transaction={transaction}
        school={school}
        vendor={vendor}
        settings={settings}
        override={override}
      />
    </div>
  );
};
