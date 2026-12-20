import { BudgetItem } from '../types/rkas';

export type AnalysisCategoryId =
  | 'buku'
  | 'honor'
  | 'pemeliharaan_gedung'
  | 'kegiatan_kecamatan'
  | 'ulangan_harian'
  | 'atk'
  | 'modal'
  | 'habis_pakai';

export type AnalysisRuleType = 'MIN' | 'MAX' | 'INFO';

export interface AnalysisCategoryConfig {
  id: AnalysisCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  criteriaSummary: string;
  ruleType: AnalysisRuleType;
  thresholdPercent?: number;
  presetForAdd: {
    itemQuery: string;
    katFilter: 'ALL' | 'BARJAS' | 'MODAL';
    kegQuery: string;
  };
}

export interface AnalysisCategoryResult {
  config: AnalysisCategoryConfig;
  items: BudgetItem[];
  tahap1: number;
  tahap2: number;
  total: number;
  percentOfPagu: number;
  thresholdAmount: number;
  gapAmount: number;
  status: 'compliant' | 'violation' | 'info';
  statusLabel: string;
  recommendation: string;
}

export const ANALYSIS_CATEGORIES: AnalysisCategoryConfig[] = [
  {
    id: 'buku',
    label: 'Pengadaan Buku & Perpustakaan',
    shortLabel: 'Buku',
    description:
      'Buku teks utama, buku panduan guru, buku pengayaan literasi/numerasi, serta koleksi perpustakaan sekolah.',
    criteriaSummary: 'Rekening 5.2.05.* atau kegiatan perpustakaan (02.02 / 05.02)',
    ruleType: 'MIN',
    thresholdPercent: 10,
    presetForAdd: {
      itemQuery: 'Buku',
      katFilter: 'MODAL',
      kegQuery: 'Buku',
    },
  },
  {
    id: 'honor',
    label: 'Pembayaran Honorarium (GTT/PTT/Narasumber)',
    shortLabel: 'Honor',
    description:
      'Honorarium guru non-ASN, tenaga administrasi/operator, petugas kebersihan/penjaga, pelatih ekskul, dan narasumber.',
    criteriaSummary: 'Rekening 5.1.01.*, 5.1.02.02.01.0013, atau kegiatan 07.12.*',
    ruleType: 'MAX',
    thresholdPercent: 20,
    presetForAdd: {
      itemQuery: 'Honorarium',
      katFilter: 'BARJAS',
      kegQuery: 'Honor',
    },
  },
  {
    id: 'pemeliharaan_gedung',
    label: 'Pemeliharaan Gedung dan Bangunan',
    shortLabel: 'Pemeliharaan Gedung',
    description:
      'Perawatan ringan gedung kelas, pengecatan, atap, sanitasi/WC, kelistrikan gedung, pagar, dan upah tukang bangunan.',
    criteriaSummary: 'Rekening 5.1.02.03.03.*, 5.1.02.01.02.*, atau kegiatan 05.08.*',
    ruleType: 'MAX',
    thresholdPercent: 20,
    presetForAdd: {
      itemQuery: '5.1.02.03.03',
      katFilter: 'BARJAS',
      kegQuery: 'Pemeliharaan',
    },
  },
  {
    id: 'kegiatan_kecamatan',
    label: 'Kegiatan Kecamatan & Gugus',
    shortLabel: 'Kegiatan Kecamatan',
    description:
      'Kegiatan KKG/KKKS tingkat kecamatan, lomba akademik/non-akademik gugus-kecamatan, serta perjalanan dinas dalam kota/kecamatan.',
    criteriaSummary: 'Rekening 5.1.02.04.*, kegiatan 04.06.01–02, 06.05.11, 06.05.14',
    ruleType: 'INFO',
    presetForAdd: {
      itemQuery: 'Kecamatan',
      katFilter: 'BARJAS',
      kegQuery: 'Kecamatan',
    },
  },
  {
    id: 'ulangan_harian',
    label: 'Kegiatan Ulangan Harian (Penggandaan Soal)',
    shortLabel: 'Ulangan Harian',
    description:
      'Analisis kebutuhan biaya penggandaan/fotokopi soal Ulangan Harian dengan rumus (Jumlah Siswa × Lembar × Jumlah Pelajaran × Harga).',
    criteriaSummary:
      'Kegiatan 08.04.08 / 08.04.02, rekening 5.1.02.01.01.0026, atau uraian Ulangan Harian',
    ruleType: 'INFO',
    presetForAdd: {
      itemQuery: '5.1.02.01.01.0026',
      katFilter: 'BARJAS',
      kegQuery: '08.04.08',
    },
  },
  {
    id: 'atk',
    label: 'Alat Tulis Kantor (ATK)',
    shortLabel: 'ATK',
    description:
      'Kertas HVS, spidol, tinta printer, kertas cover, serta alat tulis administrasi dan pembelajaran kelas (di luar kegiatan penggandaan/bahan cetak).',
    criteriaSummary: 'Rekening 5.1.02.01.01.0024, 0025 & 0029, kegiatan 06.05.03 & 03.03.17',
    ruleType: 'INFO',
    presetForAdd: {
      itemQuery: '5.1.02.01.01.0024',
      katFilter: 'BARJAS',
      kegQuery: 'Alat Tulis',
    },
  },
  {
    id: 'modal',
    label: 'Belanja Modal (Peralatan, Mesin & Aset)',
    shortLabel: 'Modal',
    description:
      'Seluruh belanja modal aset tetap (peralatan TIK, meubelair, alat audio/kesenian, serta buku perpustakaan 5.2.05).',
    criteriaSummary: 'Kategori MODAL atau awalan rekening 5.2.*',
    ruleType: 'INFO',
    presetForAdd: {
      itemQuery: '',
      katFilter: 'MODAL',
      kegQuery: '',
    },
  },
  {
    id: 'habis_pakai',
    label: 'Belanja Barang Habis Pakai',
    shortLabel: 'Habis Pakai',
    description:
      'Hanya mencakup Perabot Kantor lainnya sebagai perlengkapan habis pakai operasional sekolah (di luar pos ATK).',
    criteriaSummary: 'Rekening 5.1.02.01.01.0030 (Perabot Kantor / Perabot Kantor Lainnya)',
    ruleType: 'INFO',
    presetForAdd: {
      itemQuery: '5.1.02.01.01.0030',
      katFilter: 'BARJAS',
      kegQuery: '',
    },
  },
];

export function matchesAnalysisCategory(
  item: BudgetItem,
  categoryId: AnalysisCategoryId
): boolean {
  const rek = item.kode_rekening || '';
  const keg = item.kode_kegiatan || '';
  const itemText = `${item.nama_barang} ${item.nama_rekening_induk} ${item.uraian_custom || ''}`.toLowerCase();
  const fullText = `${itemText} ${item.uraian_kegiatan}`.toLowerCase();

  switch (categoryId) {
    case 'buku': {
      if (rek.startsWith('5.2.05')) return true;
      const isAdminBook = /buku induk|buku klaper|buku agenda|buku mutasi|buku cek/.test(itemText);
      if (isAdminBook) return false;
      if (
        (keg.startsWith('05.02.') || keg.startsWith('02.02.') || keg.startsWith('03.02.')) &&
        /buku|majalah|bacaan|literasi|ensiklopedia|kamus|atlas/.test(fullText)
      ) {
        return true;
      }
      return /buku teks|buku panduan|buku pengayaan|buku cerita|buku bacaan|buku perpustakaan|ensiklopedia|kamus besar|atlas dunia/.test(
        itemText
      );
    }

    case 'honor': {
      // Exclude construction labor under building maintenance (5.1.02.03)
      if (rek.startsWith('5.1.02.03')) return false;
      if (rek.startsWith('5.1.01')) return true;
      if (rek === '5.1.02.02.01.0013') return true;
      if (keg.startsWith('07.12.')) return true;
      return /honorarium|\bhonor\b|gaji pokok|pelatih ekstrakurikuler|narasumber/.test(itemText);
    }

    case 'pemeliharaan_gedung': {
      if (rek.startsWith('5.1.02.03.03') || rek.startsWith('5.1.02.01.02')) return true;
      if (
        [
          '05.08.01.',
          '05.08.02.',
          '05.08.04.',
          '05.08.05.',
          '05.08.06.',
          '05.08.09.',
          '05.08.10.',
          '07.05.03.',
        ].includes(keg)
      ) {
        return true;
      }
      return (
        rek.startsWith('5.1.02.03') &&
        /bangunan|gedung|cat tembok|semen|keramik|atap|plafon|kaca|sanitasi|kamar mandi|wc|pagar|tukang/.test(
          itemText
        )
      );
    }

    case 'kegiatan_kecamatan': {
      if (rek.startsWith('5.1.02.04')) return true;
      if (['03.03.20.', '04.06.01.', '04.06.02.', '06.05.11.', '06.05.14.'].includes(keg)) {
        return true;
      }
      return /kecamatan|gugus|\bkkg\b|\bkkks\b|dalam kota/.test(fullText);
    }

    case 'ulangan_harian': {
      if (item.kategori === 'MODAL' || rek.startsWith('5.2')) return false;
      if (item.id.startsWith('uh_')) return true;
      if (/ulangan harian|formatif harian|\buh\b/.test(itemText)) return true;
      return (
        (keg === '08.04.02.' || keg === '08.04.08.') &&
        /soal|naskah|lembar|fotokopi|penggandaan|ulangan/.test(fullText)
      );
    }

    case 'atk': {
      // Hapus kegiatan penggandaan / bahan cetak (5.1.02.01.01.0026, 06.05.05., 02.05.02., 08.04.08.) dari pos ATK
      if (item.id.startsWith('uh_')) return false;
      if (rek.startsWith('5.1.02.01.01.0026')) return false;
      if (['02.05.02.', '06.05.05.', '08.04.02.', '08.04.08.'].includes(keg)) return false;
      if (
        /penggandaan|fotokopi|foto copy|bahan cetak|cetak soal|cetak dokumen|cetak spanduk|penjilidan/.test(
          fullText
        )
      ) {
        return false;
      }

      if (
        rek.startsWith('5.1.02.01.01.0024') ||
        rek.startsWith('5.1.02.01.01.0025') ||
        rek.startsWith('5.1.02.01.01.0029')
      ) {
        return true;
      }
      if (['06.05.03.', '03.03.17.'].includes(keg)) return true;
      return /alat tulis kantor|\batk\b|kertas hvs|spidol|pulpen|pensil|tinta printer|toner|map snelhecter|ordner|stapler/.test(
        itemText
      );
    }

    case 'modal': {
      return item.kategori === 'MODAL' || rek.startsWith('5.2');
    }

    case 'habis_pakai': {
      // Hanya untuk Perabot Kantor lainnya (5.1.02.01.01.0030), tidak termasuk ATK
      if (item.kategori === 'MODAL' || rek.startsWith('5.2')) return false;
      if (rek.startsWith('5.1.02.01.02') || rek.startsWith('5.1.02.03')) return false;
      if (
        rek.startsWith('5.1.02.01.01.0024') ||
        rek.startsWith('5.1.02.01.01.0025') ||
        rek.startsWith('5.1.02.01.01.0026') ||
        rek.startsWith('5.1.02.01.01.0029') ||
        rek.startsWith('5.1.02.01.01.0031') ||
        rek.startsWith('5.1.02.01.01.0036') ||
        rek.startsWith('5.1.02.01.01.0052') ||
        rek.startsWith('5.1.02.01.01.0053')
      ) {
        return false;
      }

      if (rek.startsWith('5.1.02.01.01.0030')) {
        return true;
      }

      const isExcludedItem =
        /alat tulis kantor|\batk\b|kertas hvs|spidol|pulpen|pensil|ordner|stapler|tinta printer|toner|makanan|minuman|snack|nasi box|air minum|jamuan|alat listrik|lampu led|stop kontak|saklar|kabel listrik|p3k|obat-obatan|bola sepak|bola voli|raket|matras|semen|cat tembok|keramik/.test(
          itemText
        );
      if (isExcludedItem) return false;

      return /perabot kantor|perabotan kantor|alat kebersihan kantor|\bsapu\b|alat pel|karbol|pembersih lantai|pembersih kaca|kemoceng|\bkeset\b|tempat sampah|sabun cuci tangan|\btisu\b|pengharum ruangan/.test(
        itemText
      );
    }
  }
}

export function computeBudgetAnalysis(
  items: BudgetItem[],
  totalPagu: number
): AnalysisCategoryResult[] {
  return ANALYSIS_CATEGORIES.map((config) => {
    const matched = items.filter((it) => matchesAnalysisCategory(it, config.id));
    const tahap1 = matched.reduce((acc, it) => acc + it.total_tahap_1, 0);
    const tahap2 = matched.reduce((acc, it) => acc + it.total_tahap_2, 0);
    const total = matched.reduce((acc, it) => acc + it.total_tahunan, 0);
    const percentOfPagu = totalPagu > 0 ? (total / totalPagu) * 100 : 0;

    const thresholdAmount =
      config.thresholdPercent !== undefined ? Math.round((totalPagu * config.thresholdPercent) / 100) : 0;

    let status: 'compliant' | 'violation' | 'info' = 'info';
    let statusLabel = 'Pemantauan Aktif';
    let gapAmount = 0;
    let recommendation =
      matched.length === 0
        ? 'Belum ada rincian terpetakan di kategori ini pada kertas kerja.'
        : `Tercatat ${matched.length} rincian aktif sebesar ${percentOfPagu.toFixed(2)}% dari total pagu.`;

    if (config.ruleType === 'MAX' && config.thresholdPercent !== undefined) {
      gapAmount = thresholdAmount - total; // positive = remaining headroom; negative = exceeded
      if (totalPagu <= 0 && total > 0) {
        status = 'violation';
        statusLabel = `Melebihi Batas (Pagu 0)`;
        recommendation = 'Atur pagu penerimaan terlebih dahulu atau kurangi belanja pada kategori ini.';
      } else if (percentOfPagu <= config.thresholdPercent + 1e-9) {
        status = 'compliant';
        statusLabel = `Sesuai (Maks ${config.thresholdPercent}%)`;
        recommendation = `Masih tersedia ruang alokasi sebesar Rp ${Math.max(0, gapAmount).toLocaleString('id-ID')} sebelum batas ${config.thresholdPercent}%.`;
      } else {
        status = 'violation';
        statusLabel = `Melebihi ${config.thresholdPercent}%`;
        recommendation = `Alokasi melampaui batas maksimal ${config.thresholdPercent}% sebesar Rp ${Math.abs(gapAmount).toLocaleString('id-ID')}. Kurangi volume atau geser pos belanja di Kertas Kerja.`;
      }
    } else if (config.ruleType === 'MIN' && config.thresholdPercent !== undefined) {
      gapAmount = total - thresholdAmount; // positive = surplus above min; negative = shortfall
      if (totalPagu <= 0) {
        status = 'violation';
        statusLabel = `Pagu Belum Diisi`;
        recommendation = 'Atur pagu penerimaan pada Profil & Pagu untuk menghitung target minimal 10%.';
      } else if (percentOfPagu + 1e-9 >= config.thresholdPercent) {
        status = 'compliant';
        statusLabel = `Terpenuhi (Min ${config.thresholdPercent}%)`;
        recommendation = `Target minimal ${config.thresholdPercent}% telah terpenuhi dengan selisih lebih Rp ${Math.max(0, gapAmount).toLocaleString('id-ID')}.`;
      } else {
        status = 'violation';
        statusLabel = `Kurang dari ${config.thresholdPercent}%`;
        recommendation = `Masih perlu tambahan alokasi buku minimal Rp ${Math.abs(gapAmount).toLocaleString('id-ID')} agar mencapai ${config.thresholdPercent}% pagu.`;
      }
    }

    return {
      config,
      items: matched,
      tahap1,
      tahap2,
      total,
      percentOfPagu,
      thresholdAmount,
      gapAmount,
      status,
      statusLabel,
      recommendation,
    };
  });
}
