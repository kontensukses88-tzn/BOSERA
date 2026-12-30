const SATUAN = [
  '',
  'satu',
  'dua',
  'tiga',
  'empat',
  'lima',
  'enam',
  'tujuh',
  'delapan',
  'sembilan',
  'sepuluh',
  'sebelas',
];

function terbilangRaw(n: number): string {
  const num = Math.floor(Math.abs(n));
  if (num < 12) return SATUAN[num];
  if (num < 20) return `${terbilangRaw(num - 10)} belas`;
  if (num < 100) {
    const puluh = Math.floor(num / 10);
    const sisa = num % 10;
    return `${terbilangRaw(puluh)} puluh${sisa ? ` ${terbilangRaw(sisa)}` : ''}`;
  }
  if (num < 200) return `seratus${num - 100 ? ` ${terbilangRaw(num - 100)}` : ''}`;
  if (num < 1000) {
    const ratus = Math.floor(num / 100);
    const sisa = num % 100;
    return `${terbilangRaw(ratus)} ratus${sisa ? ` ${terbilangRaw(sisa)}` : ''}`;
  }
  if (num < 2000) return `seribu${num - 1000 ? ` ${terbilangRaw(num - 1000)}` : ''}`;
  if (num < 1_000_000) {
    const ribu = Math.floor(num / 1000);
    const sisa = num % 1000;
    return `${terbilangRaw(ribu)} ribu${sisa ? ` ${terbilangRaw(sisa)}` : ''}`;
  }
  if (num < 1_000_000_000) {
    const juta = Math.floor(num / 1_000_000);
    const sisa = num % 1_000_000;
    return `${terbilangRaw(juta)} juta${sisa ? ` ${terbilangRaw(sisa)}` : ''}`;
  }
  if (num < 1_000_000_000_000) {
    const miliar = Math.floor(num / 1_000_000_000);
    const sisa = num % 1_000_000_000;
    return `${terbilangRaw(miliar)} miliar${sisa ? ` ${terbilangRaw(sisa)}` : ''}`;
  }
  const triliun = Math.floor(num / 1_000_000_000_000);
  const sisa = num % 1_000_000_000_000;
  return `${terbilangRaw(triliun)} triliun${sisa ? ` ${terbilangRaw(sisa)}` : ''}`;
}

export function terbilangAngka(value: number): string {
  const num = Math.round(Number(value) || 0);
  if (num === 0) return 'nol';
  const words = terbilangRaw(num).replace(/\s+/g, ' ').trim();
  return num < 0 ? `minus ${words}` : words;
}

export function terbilangRupiah(value: number, capitalize = true): string {
  const base = `${terbilangAngka(value)} rupiah`;
  if (!capitalize) return base;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

const BULAN_INDO = [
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

const HARI_INDO = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function parseLocalDate(rawDate: string): Date | null {
  const s = (rawDate || '').trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD (with optional ISO time suffix)
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (iso) {
    const d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Already Indonesian month name e.g. "7 Januari 2027" or "24 Desember 2026"
  const indo = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (indo) {
    const mIdx = BULAN_INDO.findIndex(
      (b) => b.toLowerCase() === indo[2].toLowerCase()
    );
    if (mIdx >= 0) {
      const d = new Date(Number(indo[3]), mIdx, Number(indo[1]));
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }

  return null;
}

export function formatTanggalIndo(isoDate: string): string {
  const d = parseLocalDate(isoDate);
  if (!d) return isoDate || '—';
  const dd = String(d.getDate()).padStart(2, '0');
  return `${dd} ${BULAN_INDO[d.getMonth()]} ${d.getFullYear()}`;
}

const BULAN_SINGKAT_INDO = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatTanggalSingkatId(isoDate: string): string {
  const d = parseLocalDate(isoDate);
  if (!d) return (isoDate || '').trim() || '-';
  const dd = String(d.getDate()).padStart(2, '0');
  return `${dd} ${BULAN_SINGKAT_INDO[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatTanggalRealisasiList(
  dates?: string[],
  maxInline?: number
): string {
  if (!dates || dates.length === 0) return '-';
  const uniq = Array.from(
    new Set(dates.map((d) => (d || '').trim()).filter(Boolean))
  ).sort((a, b) => {
    const da = parseLocalDate(a);
    const db = parseLocalDate(b);
    if (da && db) return da.getTime() - db.getTime();
    return a.localeCompare(b);
  });
  if (uniq.length === 0) return '-';
  if (maxInline && uniq.length > maxInline) {
    const shown = uniq.slice(0, maxInline).map(formatTanggalSingkatId);
    return `${shown.join(', ')} +${uniq.length - maxInline}`;
  }
  return uniq.map(formatTanggalSingkatId).join(', ');
}

export function getPartsTanggalIndo(isoDate: string): {
  hari: string;
  tanggal: string;
  tanggalTerbilang: string;
  bulan: string;
  tahun: number;
  tahunTerbilang: string;
} {
  const d = parseLocalDate(isoDate) || new Date(2026, 11, 10);
  return {
    hari: HARI_INDO[d.getDay()],
    tanggal: String(d.getDate()),
    tanggalTerbilang: terbilangAngka(d.getDate()),
    bulan: BULAN_INDO[d.getMonth()],
    tahun: d.getFullYear(),
    tahunTerbilang: terbilangAngka(d.getFullYear()),
  };
}

export function formatAngkaId(value: number): string {
  return Math.round(Number(value) || 0).toLocaleString('id-ID');
}

export function formatRupiahDoc(value: number, withDecimals = false): string {
  const formatted = formatAngkaId(value);
  return withDecimals ? `Rp. ${formatted},00` : `Rp. ${formatted}`;
}
