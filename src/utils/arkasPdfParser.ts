import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  BudgetItem,
  RefKegiatan,
  RefRekeningBarang,
} from '../types/rkas';
import {
  MONTH_NAMES,
  createEmptyMonths,
  recalcBudgetItem,
} from './rkasMath';
import { repairPenggunaanCode } from './codeRepair';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedArkasPdfRow {
  rowKey: string;
  noUrut: number;
  kodeRekening: string;
  kodeProgramSnp: string;
  namaSnp: string;
  kodeKomponen: string;
  namaKomponen: string;
  kodeKegiatan: string;
  uraianKegiatan: string;
  uraian: string;
  volume: number;
  satuan: string;
  tarifHarga: number;
  jumlah: number;
  kategori: 'BARJAS' | 'MODAL';
  hasCalcMismatch: boolean;
  pageNumber: number;
}

export interface ParsedArkasPdfDocument {
  id: string;
  fileName: string;
  pageCount: number;
  tahunAnggaran: number | null;
  npsn: string;
  namaSekolah: string;
  alamat: string;
  kabupaten: string;
  provinsi: string;
  bulan: number | null; // 1..12
  bulanLabel: string;
  sumberDana: string;
  totalPenerimaan: number;
  rows: ParsedArkasPdfRow[];
  totalBelanja: number;
  warnings: string[];
  rawHeaderCount: number;
}

export type ArkasImportMode = 'merge' | 'replace_month' | 'replace_all';

interface TextToken {
  str: string;
  x: number;
  xEnd: number;
  y: number;
  width: number;
  height: number;
}

interface VisualLine {
  y: number;
  tokens: TextToken[];
  text: string;
}

interface TableColumnBounds {
  noUrutMax: number;
  kodeRekMax: number;
  kodeProgMax: number;
  uraianMax: number;
  volumeMax: number;
  satuanMax: number;
  tarifMax: number;
  tableLeft: number;
  tableRight: number;
}

const INDONESIAN_MONTHS: Record<string, number> = {
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agu: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  november: 11,
  nov: 11,
  desember: 12,
  des: 12,
  dec: 12,
};

function cleanSpaces(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

export function normalizeKodeKegiatanPdf(raw: string): {
  snp: string;
  komponen: string;
  kegiatan: string;
  level: 1 | 2 | 3 | 0;
} {
  const digits = raw.match(/\d{2}/g) || [];
  if (digits.length === 1) {
    return { snp: `${digits[0]}.`, komponen: '', kegiatan: '', level: 1 };
  }
  if (digits.length === 2) {
    return {
      snp: `${digits[0]}.`,
      komponen: `${digits[0]}.${digits[1]}.`,
      kegiatan: '',
      level: 2,
    };
  }
  if (digits.length >= 3) {
    return {
      snp: `${digits[0]}.`,
      komponen: `${digits[0]}.${digits[1]}.`,
      kegiatan: `${digits[0]}.${digits[1]}.${digits[2]}.`,
      level: 3,
    };
  }
  return { snp: '', komponen: '', kegiatan: '', level: 0 };
}

export function normalizeKodeRekeningPdf(raw: string): string {
  return cleanSpaces(raw).replace(/\s*\.\s*/g, '.').replace(/\.+$/, '');
}

/**
 * Parse Indonesian or standard decimal formatted numbers safely:
 * "314.880.000" -> 314880000
 * "15.000" -> 15000
 * "1,5" -> 1.5
 * "1.250,50" -> 1250.5
 */
export function parseIdNumber(raw: string): number {
  const s = (raw || '').replace(/[^\d.,-]/g, '').trim();
  if (!s) return 0;

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  if (hasComma && hasDot) {
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot) {
      // Indonesian: 1.250,50
      const n = Number(s.replace(/\./g, '').replace(',', '.'));
      return Number.isFinite(n) ? n : 0;
    }
    // US: 1,250.50
    const n = Number(s.replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  if (hasComma) {
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      const n = Number(s.replace(',', '.'));
      return Number.isFinite(n) ? n : 0;
    }
    const n = Number(s.replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  if (hasDot) {
    const parts = s.split('.');
    // "15.000", "2.400.000" -> thousands separators
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      const n = Number(s.replace(/\./g, ''));
      return Number.isFinite(n) ? n : 0;
    }
    // "1.5" -> decimal
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }

  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function detectMonthFromText(text: string): { bulan: number | null; label: string } {
  const lower = text.toLowerCase();
  for (const [name, num] of Object.entries(INDONESIAN_MONTHS)) {
    const re = new RegExp(`\\b${name}\\b`, 'i');
    if (re.test(lower)) {
      return { bulan: num, label: MONTH_NAMES[num - 1] };
    }
  }
  return { bulan: null, label: '' };
}

function groupTokensIntoLines(tokens: TextToken[], yTolerance = 3.2): VisualLine[] {
  const filtered = tokens.filter((t) => t.str.length > 0 && t.str.trim().length > 0);
  if (filtered.length === 0) return [];

  // Sort top-to-bottom (descending Y in PDF coordinate space)
  const sorted = [...filtered].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: VisualLine[] = [];

  for (const tok of sorted) {
    let targetLine: VisualLine | null = null;
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 4); i--) {
      if (Math.abs(lines[i].y - tok.y) <= yTolerance) {
        targetLine = lines[i];
        break;
      }
    }
    if (!targetLine) {
      targetLine = { y: tok.y, tokens: [tok], text: '' };
      lines.push(targetLine);
    } else {
      targetLine.tokens.push(tok);
      // Running average Y keeps multi-token rows aligned accurately
      const n = targetLine.tokens.length;
      targetLine.y = (targetLine.y * (n - 1) + tok.y) / n;
    }
  }

  for (const line of lines) {
    line.tokens.sort((a, b) => a.x - b.x);
    line.text = cleanSpaces(joinTokensWithSpacing(line.tokens));
  }

  return lines.sort((a, b) => b.y - a.y);
}

function joinTokensWithSpacing(tokens: TextToken[]): string {
  if (tokens.length === 0) return '';
  const sorted = [...tokens].sort((a, b) => a.x - b.x);
  let out = sorted[0].str;
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const gap = curr.x - prev.xEnd;
    if (gap > 1.2 && !out.endsWith(' ') && !curr.str.startsWith(' ')) {
      out += ' ';
    }
    out += curr.str;
  }
  return cleanSpaces(out);
}

function isFooterOrNoiseLine(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.startsWith('kertas kerja perbulan') ||
    lower.includes('halaman ') && /\bhalaman\s+\d+\s+dari\s+\d+/i.test(lower) ||
    lower === 'b. belanja' ||
    lower === 'a. penerimaan' ||
    lower.includes('rincian kertas kerja perbulan')
  );
}

function isSignatureOrEndLine(text: string): boolean {
  const lower = text.toLowerCase().trim();
  // Never treat actual belanja rows with a rekening code as signature/footer
  if (/\b5\.\d+\.\d+\.\d+/.test(lower)) return false;
  return (
    /^mengetahui\b/.test(lower) ||
    /^kepala\s+sekolah\s*,?$/.test(lower) ||
    /^nip\.?\s*\d/.test(lower) ||
    /^bendahara(\s+(bos|bosp|sekolah))?\s*,?$/.test(lower) ||
    /^(jumlah\s+total|total\s+belanja|grand\s+total)\b/.test(lower) ||
    /^(jumlah|total)\s+[\d.,]+$/.test(lower) ||
    /^[\w\s.]+\s*,\s*\d{1,2}\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+\d{4}$/.test(
      lower
    )
  );
}

/**
 * Extract horizontal lines from PDF graphics operators to accurately split multi-line rows.
 * Works directly on vector PDFs exported by official ARKAS.
 */
async function extractHorizontalRuleYs(
  page: pdfjsLib.PDFPageProxy,
  pageWidth: number
): Promise<number[]> {
  try {
    const opList = await page.getOperatorList();
    const { OPS } = pdfjsLib;

    // Track CTM stack to transform local line coords into page space
    const ctmStack: number[][] = [[1, 0, 0, 1, 0, 0]];
    const mulMatrix = (a: number[], b: number[]): number[] => [
      a[0] * b[0] + a[2] * b[1],
      a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3],
      a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4],
      a[1] * b[4] + a[3] * b[5] + a[5],
    ];
    const applyM = (m: number[], x: number, y: number): [number, number] => [
      m[0] * x + m[2] * y + m[4],
      m[1] * x + m[3] * y + m[5],
    ];

    const ys: number[] = [];
    const minSpan = pageWidth * 0.5;
    let curX = 0;
    let curY = 0;

    const recordHoriz = (x1: number, y1: number, x2: number, y2: number) => {
      if (Math.abs(y1 - y2) <= 1.2 && Math.abs(x2 - x1) >= minSpan) {
        ys.push((y1 + y2) / 2);
      }
    };

    const fnArr = opList.fnArray;
    const argsArr = opList.argsArray;

    for (let i = 0; i < fnArr.length; i++) {
      const fn = fnArr[i];
      const args = argsArr[i];
      const ctm = ctmStack[ctmStack.length - 1];

      if (fn === OPS.save) {
        ctmStack.push([...ctm]);
      } else if (fn === OPS.restore) {
        if (ctmStack.length > 1) ctmStack.pop();
      } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
        ctmStack[ctmStack.length - 1] = mulMatrix(ctm, args as number[]);
      } else if (fn === OPS.moveTo && Array.isArray(args) && args.length >= 2) {
        [curX, curY] = applyM(ctm, args[0], args[1]);
      } else if (fn === OPS.lineTo && Array.isArray(args) && args.length >= 2) {
        const [nx, ny] = applyM(ctm, args[0], args[1]);
        recordHoriz(curX, curY, nx, ny);
        curX = nx;
        curY = ny;
      } else if (fn === OPS.rectangle && Array.isArray(args) && args.length >= 4) {
        const [x, y, w, h] = args as number[];
        const [p1x, p1y] = applyM(ctm, x, y);
        const [p2x, p2y] = applyM(ctm, x + w, y + h);
        if (Math.abs(p2x - p1x) >= minSpan) {
          ys.push(p1y, p2y);
        } else if (Math.abs(p2y - p1y) <= 2.5 && Math.abs(p2x - p1x) >= minSpan) {
          ys.push((p1y + p2y) / 2);
        }
      } else if (fn === OPS.constructPath && Array.isArray(args) && args.length >= 2) {
        // pdfjs-dist v6: args = [paintOp, [Float32Array | number[]], minMax?]
        const rawDataContainer = args[1];
        const drawBuf =
          Array.isArray(rawDataContainer) && rawDataContainer.length > 0
            ? (rawDataContainer[0] as ArrayLike<number>)
            : null;
        if (drawBuf && typeof drawBuf.length === 'number' && !Array.isArray(args[0])) {
          // DrawOPS: moveTo=0, lineTo=1, curveTo=2, quadraticCurveTo=3, closePath=4
          let p = 0;
          let startX = 0;
          let startY = 0;
          while (p < drawBuf.length) {
            const sop = drawBuf[p++];
            if (sop === 0 && p + 1 < drawBuf.length) {
              [curX, curY] = applyM(ctm, drawBuf[p], drawBuf[p + 1]);
              startX = curX;
              startY = curY;
              p += 2;
            } else if (sop === 1 && p + 1 < drawBuf.length) {
              const [nx, ny] = applyM(ctm, drawBuf[p], drawBuf[p + 1]);
              recordHoriz(curX, curY, nx, ny);
              curX = nx;
              curY = ny;
              p += 2;
            } else if (sop === 2) {
              p += 6;
            } else if (sop === 3) {
              p += 4;
            } else if (sop === 4) {
              recordHoriz(curX, curY, startX, startY);
              curX = startX;
              curY = startY;
            } else {
              break;
            }
          }
          // Also capture bounding horizontal edges of wide filled/stroked table rectangles
          const minMax = args[2] as ArrayLike<number> | undefined;
          if (minMax && minMax.length >= 4) {
            const [p1x, p1y] = applyM(ctm, minMax[0], minMax[1]);
            const [p2x, p2y] = applyM(ctm, minMax[2], minMax[3]);
            if (Math.abs(p2x - p1x) >= minSpan) {
              ys.push(p1y, p2y);
            }
          }
        } else if (Array.isArray(args[0]) && Array.isArray(args[1])) {
          // Fallback for older pdfjs v3/v4 constructPath([subOps], [subArgs])
          const subOps = args[0] as number[];
          const subArgs = args[1] as number[];
          let k = 0;
          for (const sop of subOps) {
            if (sop === OPS.moveTo && k + 1 < subArgs.length) {
              [curX, curY] = applyM(ctm, subArgs[k], subArgs[k + 1]);
              k += 2;
            } else if (sop === OPS.lineTo && k + 1 < subArgs.length) {
              const [nx, ny] = applyM(ctm, subArgs[k], subArgs[k + 1]);
              recordHoriz(curX, curY, nx, ny);
              curX = nx;
              curY = ny;
              k += 2;
            } else if (sop === OPS.curveTo) {
              k += 6;
            } else if (sop === OPS.curveTo2 || sop === OPS.curveTo3) {
              k += 4;
            } else if (sop === OPS.rectangle && k + 3 < subArgs.length) {
              const [p1x, p1y] = applyM(ctm, subArgs[k], subArgs[k + 1]);
              const [p2x, p2y] = applyM(
                ctm,
                subArgs[k] + subArgs[k + 2],
                subArgs[k + 1] + subArgs[k + 3]
              );
              if (Math.abs(p2x - p1x) >= minSpan) {
                ys.push(p1y, p2y);
              }
              k += 4;
            }
          }
        }
      }
    }

    // Deduplicate nearby horizontal lines within 2.5px, sorted top-to-bottom
    ys.sort((a, b) => b - a);
    const deduped: number[] = [];
    for (const y of ys) {
      if (deduped.length === 0 || Math.abs(deduped[deduped.length - 1] - y) > 2.5) {
        deduped.push(y);
      }
    }
    return deduped;
  } catch {
    return [];
  }
}

/**
 * Detect table header X boundaries from the ARKAS "B. BELANJA" header lines.
 */
function detectColumnBounds(
  lines: VisualLine[],
  pageWidth: number
): { bounds: TableColumnBounds; headerBottomY: number } | null {
  let headerTopIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const low = lines[i].text.toLowerCase();
    if (
      low.includes('kode rekening') &&
      (low.includes('kode program') || low.includes('uraian') || low.includes('program'))
    ) {
      headerTopIdx = i;
      break;
    }
  }
  if (headerTopIdx === -1) return null;

  // Gather header lines belonging to the 2-row merged header block (within ~26px below)
  const topY = lines[headerTopIdx].y;
  const headerTokens: TextToken[] = [];
  let headerBottomY = topY;
  for (let i = headerTopIdx; i < Math.min(lines.length, headerTopIdx + 5); i++) {
    if (topY - lines[i].y > 28) break;
    // Stop early if line looks like data row 1.
    if (i > headerTopIdx && /^\d+\./.test(lines[i].text)) break;
    headerTokens.push(...lines[i].tokens);
    headerBottomY = Math.min(headerBottomY, lines[i].y);
  }

  const findToken = (predicate: (s: string) => boolean): TextToken | undefined =>
    headerTokens.find((t) => predicate(t.str.toLowerCase().trim()));

  const noTok = findToken((s) => s === 'no.' || s === 'no' || s === 'urut');
  const rekTok = findToken((s) => s.includes('rekening'));
  const progTok = findToken((s) => s.includes('program'));
  const uraianTok = findToken((s) => s.includes('uraian'));
  const volTok = findToken((s) => s.includes('volume'));
  const satTok = findToken((s) => s.includes('satuan'));
  const tarifTok = findToken((s) => s.includes('tarif') || s === 'harga');
  const jumlahTok = findToken((s) => s.includes('jumlah'));

  if (!volTok || !satTok || !jumlahTok) {
    return null;
  }

  // Compute safe default ratios for landscape A4 (~842pt) if any single header token wasn't isolated
  const tableLeft = Math.max(0, (noTok?.x ?? pageWidth * 0.03) - 10);
  const tableRight = Math.min(pageWidth, (jumlahTok.xEnd ?? pageWidth * 0.96) + 25);

  const kodeRekTokStart = findToken((s) => s === 'kode' && (rekTok ? Math.abs((rekTok.x - (noTok?.xEnd ?? 0))) > 0 : true));
  void kodeRekTokStart;

  // Estimate column edges using midpoint between header labels & known ARKAS proportions
  const noUrutMax = noTok && rekTok
    ? Math.max(noTok.xEnd + 6, tableLeft + (pageWidth * 0.036))
    : tableLeft + pageWidth * 0.035;

  const kodeRekMax = rekTok && progTok
    ? (rekTok.xEnd + progTok.x) / 2
    : noUrutMax + pageWidth * 0.11;

  // Notice: in ARKAS PDF, "Uraian" header is CENTERED in a very wide column!
  // So do NOT use uraianTok.x as the left boundary of Uraian.
  // Use the right edge of the "Kode Program" header text + padding!
  const kodeProgRight = progTok ? progTok.xEnd : kodeRekMax + pageWidth * 0.06;
  const kodeProgMax = uraianTok
    ? Math.min(kodeProgRight + 14, (kodeProgRight + uraianTok.x) / 2)
    : kodeRekMax + pageWidth * 0.08;

  const uraianMax = volTok ? volTok.x - 10 : pageWidth * 0.62;
  const volumeMax = (volTok.xEnd + satTok.x) / 2;
  const satuanMax = tarifTok ? (satTok.xEnd + tarifTok.x) / 2 : satTok.xEnd + 45;
  const tarifMax = tarifTok ? (tarifTok.xEnd + jumlahTok.x) / 2 : jumlahTok.x - 45;

  return {
    bounds: {
      noUrutMax,
      kodeRekMax,
      kodeProgMax,
      uraianMax,
      volumeMax,
      satuanMax,
      tarifMax,
      tableLeft,
      tableRight,
    },
    headerBottomY,
  };
}

/**
 * Refine column boundaries using actual data rows on the page (e.g. Kode Rekening & Kode Program X coords).
 * This makes column classification rock-solid even with varying fonts or DPI.
 */
function refineBoundsFromDataTokens(
  base: TableColumnBounds,
  tokens: TextToken[]
): TableColumnBounds {
  const rekEnds: number[] = [];
  const rekStarts: number[] = [];
  const progStarts: number[] = [];
  const progEnds: number[] = [];
  const jumlahStarts: number[] = [];

  for (const t of tokens) {
    const s = t.str.trim();
    if (/^5\.\d+\.\d+\.\d+/.test(s)) {
      rekStarts.push(t.x);
      rekEnds.push(t.xEnd);
    } else if (/^\d{2}\.\s*$/.test(s) || /^\d{2}\.\s*\d{2}\./.test(s)) {
      if (t.x > base.noUrutMax && t.x < base.uraianMax * 0.65) {
        progStarts.push(t.x);
        progEnds.push(t.xEnd);
      }
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s) && t.x > base.satuanMax) {
      if (t.x > base.tarifMax) jumlahStarts.push(t.x);
    }
  }

  let { noUrutMax, kodeRekMax, kodeProgMax, uraianMax, volumeMax, satuanMax, tarifMax } = base;

  if (rekStarts.length > 0) {
    const minRekX = Math.min(...rekStarts);
    noUrutMax = Math.max(base.tableLeft + 18, minRekX - 6);
  }
  if (rekEnds.length > 0 && progStarts.length > 0) {
    const maxRekEnd = Math.max(...rekEnds);
    const minProgStart = Math.min(...progStarts.filter((x) => x > maxRekEnd - 8));
    if (Number.isFinite(minProgStart) && minProgStart > maxRekEnd - 4) {
      kodeRekMax = (maxRekEnd + minProgStart) / 2;
    } else {
      kodeRekMax = maxRekEnd + 4;
    }
  }
  if (progEnds.length > 0) {
    // Only consider rightmost "Kode Program" sub-code pieces (< kodeRekMax + 115)
    const maxProgEnd = Math.max(...progEnds.filter((x) => x < kodeRekMax + 115));
    if (Number.isFinite(maxProgEnd)) {
      // Find leftmost Uraian text just to the right of maxProgEnd
      const uraianStarts = tokens
        .filter(
          (t) =>
            t.x > maxProgEnd + 1 &&
            t.x < base.uraianMax &&
            /^[A-Za-z(]/.test(t.str.trim()) &&
            t.str.trim().length >= 2
        )
        .map((t) => t.x);
      if (uraianStarts.length > 0) {
        const minUraianX = Math.min(...uraianStarts);
        if (minUraianX - maxProgEnd < 40) {
          kodeProgMax = (maxProgEnd + minUraianX) / 2;
        } else {
          kodeProgMax = maxProgEnd + 8;
        }
      } else {
        kodeProgMax = maxProgEnd + 8;
      }
    }
  }

  return {
    ...base,
    noUrutMax,
    kodeRekMax,
    kodeProgMax,
    uraianMax,
    volumeMax,
    satuanMax,
    tarifMax,
  };
}

function splitTokenAcrossColumnBoundaries(
  tok: TextToken,
  boundaries: number[]
): TextToken[] {
  const str = tok.str;
  if (!str || !/\s/.test(str) || tok.width <= 0) return [tok];

  const crossesBoundary = boundaries.some((b) => tok.x < b - 2 && tok.xEnd > b + 4);
  if (!crossesBoundary) return [tok];

  // Split into non-whitespace chunks while tracking exact proportional X positions
  const parts: TextToken[] = [];
  const charW = tok.width / str.length;
  const re = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(str)) !== null) {
    const word = match[0];
    const startX = tok.x + match.index * charW;
    const width = word.length * charW;
    parts.push({
      str: word,
      x: startX,
      xEnd: startX + width,
      y: tok.y,
      width,
      height: tok.height,
    });
  }
  return parts.length > 0 ? parts : [tok];
}

const KNOWN_ARKAS_UNITS = new Set([
  'paket', 'pkt', 'boks', 'box', 'dus', 'rim', 'buah', 'bh', 'pcs', 'pc',
  'unit', 'set', 'lembar', 'lbr', 'exp', 'eks', 'eksemplar', 'buku', 'judul',
  'botol', 'btl', 'kaleng', 'klg', 'meter', 'mtr', 'm', 'm2', 'm3', 'cm', 'mm',
  'kg', 'gram', 'gr', 'liter', 'ltr', 'lusin', 'lsn', 'koli', 'karung', 'zak',
  'rol', 'roll', 'tabung', 'batang', 'btg', 'karton', 'kardus', 'pack', 'pak',
  'bungkus', 'bks', 'sachet', 'strip', 'galon', 'jerigen', 'can', 'tube', 'pot',
  'pasang', 'psg', 'lembaga', 'sekolah', 'dokumen', 'berkas', 'laporan',
  'sertifikat', 'piagam', 'piala', 'medali', 'spanduk', 'banner', 'baliho',
  'stiker', 'map', 'amplop', 'tinta', 'toner', 'cartridge', 'orang', 'org',
  'oj', 'ob', 'ok', 'oh', 'ot', 'op', 'jam', 'hari', 'bulan', 'bln', 'tahun',
  'thn', 'kegiatan', 'keg', 'kali', 'sesi', 'ruang', 'kelas', 'siswa', 'guru',
  'peserta', 'rombongan', 'tim', 'regu', 'ekor', 'pohon', 'bibit', 'titik',
  'bendel', 'bundel', 'lampu', 'porsi', 'kotak', 'gelas', 'cup', 'tray', 'ikat',
  'saku', 'kantong', 'kal', 'stel', 'setel', 'bidang', 'lokal', 'unit/bulan',
]);

function isKnownArkasUnit(raw: string): boolean {
  const norm = cleanSpaces(raw).toLowerCase();
  if (!norm) return false;
  if (KNOWN_ARKAS_UNITS.has(norm)) return true;
  if (
    /^orang\s*\/\s*(kali|hari|bulan|kegiatan|jam|sesi|paket|tahun|semester|triwulan|orang)$/i.test(
      norm
    )
  ) {
    return true;
  }
  if (/^[a-z]+\s*\/\s*[a-z]+$/i.test(norm)) {
    const [a, b] = norm.split('/').map((x) => x.trim());
    return KNOWN_ARKAS_UNITS.has(a) || KNOWN_ARKAS_UNITS.has(b);
  }
  return false;
}

function recoverMergedTrailingFields(input: {
  uraian: string;
  volume: number;
  satuan: string;
  tarifHarga: number;
  jumlah: number;
}): {
  uraian: string;
  volume: number;
  satuan: string;
  tarifHarga: number;
  jumlah: number;
} {
  let { uraian, volume, satuan, tarifHarga, jumlah } = input;
  uraian = cleanSpaces(uraian);
  satuan = cleanSpaces(satuan);

  // Case 0: Tarif & Jumlah leaked at the very end of Uraian (e.g. "... 1 paket 2.400.000 2.400.000")
  if (tarifHarga === 0 && jumlah === 0 && uraian) {
    const mTwoMoney = uraian.match(
      /^(.+?\S)\s+(\d{1,3}(?:\.\d{3})+)\s+(\d{1,3}(?:\.\d{3})+)$/
    );
    if (mTwoMoney) {
      uraian = cleanSpaces(mTwoMoney[1]);
      tarifHarga = parseIdNumber(mTwoMoney[2]);
      jumlah = parseIdNumber(mTwoMoney[3]);
    }
  }

  // Case A: Both volume === 0 and satuan empty, while Uraian ends with "<vol> <satuan>"
  // Example: "Pendaftaran Lomba-lomba Pentas PAI 1 paket" -> uraian="Pendaftaran Lomba-lomba Pentas PAI", vol=1, satuan="paket"
  if (volume === 0 && !satuan && uraian) {
    const mCompound = uraian.match(
      /^(.+?\S)\s+(\d+(?:[.,]\d+)?)\s+(orang\s*\/\s*[a-zA-Z]+|orang\s+(?:kali|hari|bulan|kegiatan)|[a-zA-Z]+\s*\/\s*[a-zA-Z]+|[a-zA-Z]+)$/i
    );
    if (mCompound) {
      const candUraian = cleanSpaces(mCompound[1]);
      const candVol = parseIdNumber(mCompound[2]);
      const candSat = cleanSpaces(mCompound[3]);
      const arithmeticMatch =
        tarifHarga > 0 && jumlah > 0 && Math.abs(Math.round(candVol * tarifHarga) - jumlah) <= 5;
      const unitLooksValid = isKnownArkasUnit(candSat);
      const numbersCompatible =
        tarifHarga === 0 || jumlah === 0 || arithmeticMatch;

      if (candVol > 0 && candUraian.length >= 2 && (arithmeticMatch || (unitLooksValid && numbersCompatible))) {
        uraian = candUraian;
        volume = candVol;
        satuan = candSat;
      }
    }
  }

  // Case A2: Compact "<vol><unit>" without space (e.g. "... PAI 1paket") — only for known units
  if (volume === 0 && !satuan && uraian) {
    const mCompact = uraian.match(/^(.+?\S)\s+(\d+(?:[.,]\d+)?)([a-zA-Z]{2,})$/);
    if (mCompact) {
      const candUraian = cleanSpaces(mCompact[1]);
      const candVol = parseIdNumber(mCompact[2]);
      const candSat = cleanSpaces(mCompact[3]);
      const arithmeticMatch =
        tarifHarga > 0 && jumlah > 0 && Math.abs(Math.round(candVol * tarifHarga) - jumlah) <= 5;
      if (candVol > 0 && isKnownArkasUnit(candSat) && (arithmeticMatch || tarifHarga === 0 || jumlah === 0)) {
        uraian = candUraian;
        volume = candVol;
        satuan = candSat;
      }
    }
  }

  // Case B: volume === 0 but satuan already captured, while trailing volume number stayed in Uraian
  if (volume === 0 && satuan && uraian) {
    const mTrailVol = uraian.match(/^(.+?\S)\s+(\d+(?:[.,]\d+)?)$/);
    if (mTrailVol) {
      const candUraian = cleanSpaces(mTrailVol[1]);
      const candVol = parseIdNumber(mTrailVol[2]);
      const arithmeticMatch =
        tarifHarga > 0 && jumlah > 0 && Math.abs(Math.round(candVol * tarifHarga) - jumlah) <= 5;
      if (candVol > 0 && (arithmeticMatch || (tarifHarga === 0 && jumlah > 0 && isKnownArkasUnit(satuan)))) {
        uraian = candUraian;
        volume = candVol;
      }
    }
  }

  // Case C: volume > 0 but satuan empty, while trailing known unit stayed in Uraian
  if (volume > 0 && !satuan && uraian) {
    const mTrailSat = uraian.match(
      /^(.+?\S)\s+(orang\s*\/\s*[a-zA-Z]+|[a-zA-Z]+\s*\/\s*[a-zA-Z]+|[a-zA-Z]+)$/i
    );
    if (mTrailSat && isKnownArkasUnit(mTrailSat[2])) {
      uraian = cleanSpaces(mTrailSat[1]);
      satuan = cleanSpaces(mTrailSat[2]);
    }
  }

  return { uraian, volume, satuan, tarifHarga, jumlah };
}

function classifyRowTokens(
  tokens: TextToken[],
  bounds: TableColumnBounds
): {
  noUrutText: string;
  kodeRekText: string;
  kodeProgText: string;
  uraianText: string;
  volumeText: string;
  satuanText: string;
  tarifText: string;
  jumlahText: string;
} {
  const buckets = {
    noUrut: [] as TextToken[],
    kodeRek: [] as TextToken[],
    kodeProg: [] as TextToken[],
    uraian: [] as TextToken[],
    volume: [] as TextToken[],
    satuan: [] as TextToken[],
    tarif: [] as TextToken[],
    jumlah: [] as TextToken[],
  };

  const splitBounds = [
    bounds.noUrutMax,
    bounds.kodeRekMax,
    bounds.kodeProgMax,
    bounds.uraianMax,
    bounds.volumeMax,
    bounds.satuanMax,
    bounds.tarifMax,
  ];
  const expandedTokens = tokens.flatMap((t) => splitTokenAcrossColumnBoundaries(t, splitBounds));

  for (const tok of expandedTokens) {
    const cx = tok.x + tok.width / 2;
    const s = tok.str.trim();
    if (!s) continue;

    // Pattern-assisted rescue for tightly packed columns
    if (/^5\.\d+\.\d+\.\d+/.test(s) && tok.x < bounds.kodeProgMax) {
      buckets.kodeRek.push(tok);
    } else if (tok.x < bounds.noUrutMax) {
      buckets.noUrut.push(tok);
    } else if (cx < bounds.kodeRekMax) {
      buckets.kodeRek.push(tok);
    } else if (cx < bounds.kodeProgMax) {
      buckets.kodeProg.push(tok);
    } else if (tok.x < bounds.uraianMax) {
      buckets.uraian.push(tok);
    } else if (tok.x < bounds.volumeMax) {
      // Guard split words near the right edge of Uraian from leaking into Volume
      if (/^[\d.,]+$/.test(s)) {
        buckets.volume.push(tok);
      } else {
        buckets.uraian.push(tok);
      }
    } else if (tok.x < bounds.satuanMax) {
      buckets.satuan.push(tok);
    } else if (tok.x < bounds.tarifMax) {
      buckets.tarif.push(tok);
    } else {
      buckets.jumlah.push(tok);
    }
  }

  // Sort multi-line text inside Uraian / Satuan top-to-bottom then left-to-right
  const joinCol = (arr: TextToken[]) => {
    if (arr.length === 0) return '';
    const subLines = groupTokensIntoLines(arr, 3.0);
    return cleanSpaces(subLines.map((l) => l.text).join(' '));
  };

  return {
    noUrutText: joinCol(buckets.noUrut),
    kodeRekText: joinCol(buckets.kodeRek),
    kodeProgText: joinCol(buckets.kodeProg),
    uraianText: joinCol(buckets.uraian),
    volumeText: joinCol(buckets.volume),
    satuanText: joinCol(buckets.satuan),
    tarifText: joinCol(buckets.tarif),
    jumlahText: joinCol(buckets.jumlah),
  };
}

function parsePage1Metadata(lines: VisualLine[]): {
  tahunAnggaran: number | null;
  npsn: string;
  namaSekolah: string;
  alamat: string;
  kabupaten: string;
  provinsi: string;
  bulan: number | null;
  bulanLabel: string;
  sumberDana: string;
  totalPenerimaan: number;
} {
  let tahunAnggaran: number | null = null;
  let npsn = '';
  let namaSekolah = '';
  let alamat = '';
  let kabupaten = '';
  let provinsi = '';
  let bulan: number | null = null;
  let bulanLabel = '';
  let sumberDana = '';
  let totalPenerimaan = 0;

  let inPenerimaan = false;
  let beforeBelanja = true;

  for (const line of lines) {
    const txt = line.text;
    const low = txt.toLowerCase();

    if (low.includes('b. belanja')) {
      beforeBelanja = false;
      inPenerimaan = false;
      continue;
    }
    if (!beforeBelanja) continue;

    if (low.includes('a. penerimaan')) {
      inPenerimaan = true;
      continue;
    }

    const thMatch = txt.match(/tahun\s+anggaran\s*:?\s*(\d{4})/i);
    if (thMatch) {
      tahunAnggaran = Number(thMatch[1]);
      continue;
    }

    if (!inPenerimaan) {
      const mNpsn = txt.match(/^npsn\s*:?\s*(.+)$/i);
      if (mNpsn) {
        npsn = mNpsn[1].trim();
        continue;
      }
      const mNama = txt.match(/^nama\s+sekolah\s*:?\s*(.+)$/i);
      if (mNama) {
        namaSekolah = mNama[1].trim();
        continue;
      }
      const mAlamat = txt.match(/^alamat\s*:?\s*(.+)$/i);
      if (mAlamat) {
        alamat = mAlamat[1].trim();
        continue;
      }
      const mKab = txt.match(/^kabupaten(?:\/kota)?\s*:?\s*(.+)$/i);
      if (mKab) {
        kabupaten = mKab[1].trim();
        continue;
      }
      const mProv = txt.match(/^provinsi\s*:?\s*(.+)$/i);
      if (mProv) {
        provinsi = mProv[1].trim();
        continue;
      }
      const mBulan = txt.match(/^bulan\s*:?\s*(.+)$/i);
      if (mBulan) {
        const val = mBulan[1].trim();
        const det = detectMonthFromText(val);
        bulan = det.bulan;
        bulanLabel = det.label ? `${det.label}${val.match(/\d{4}/) ? ` ${val.match(/\d{4}/)![0]}` : ''}` : val;
        const yr = val.match(/(20\d{2})/);
        if (!tahunAnggaran && yr) tahunAnggaran = Number(yr[1]);
        continue;
      }
      const mSd = txt.match(/^sumber\s+dana\s*:?\s*(.+)$/i);
      if (mSd) {
        const candidate = mSd[1].trim();
        if (candidate && candidate !== ':') {
          sumberDana = candidate;
        }
        continue;
      }
    } else {
      // Section A. Penerimaan
      const mTotal = txt.match(/total\s+penerimaan\s+([\d.,]+)/i);
      if (mTotal) {
        totalPenerimaan = parseIdNumber(mTotal[1]);
        continue;
      }
      const mRow = txt.match(/^\d+(?:\.\d+)*\.?\s+(.+?)\s+([\d.,]+)$/);
      if (mRow && !low.startsWith('no. kode')) {
        if (!sumberDana) sumberDana = mRow[1].trim();
        if (!totalPenerimaan) totalPenerimaan = parseIdNumber(mRow[2]);
      }
    }
  }

  return {
    tahunAnggaran,
    npsn,
    namaSekolah,
    alamat,
    kabupaten,
    provinsi,
    bulan,
    bulanLabel,
    sumberDana,
    totalPenerimaan,
  };
}

/**
 * Group table body tokens into logical rows using either:
 * 1. Exact horizontal grid borders from PDF vector graphics (preferred), OR
 * 2. Nearest-anchor clustering around "No. Urut" baselines (fallback).
 */
function groupBodyTokensIntoRows(
  bodyTokens: TextToken[],
  bounds: TableColumnBounds,
  ruleYs: number[],
  maxBodyY: number
): TextToken[][] {
  // Filter out tokens clearly above table body
  const tokens = bodyTokens.filter((t) => t.y < maxBodyY + 2 && t.str.trim().length > 0);
  if (tokens.length === 0) return [];

  // Strategy 1: Horizontal vector grid borders
  const bodyRules = ruleYs.filter((y) => y < maxBodyY + 4).sort((a, b) => b - a);
  if (bodyRules.length >= 2) {
    // Pair consecutive horizontal lines into row bands
    const bands: Array<{ top: number; bottom: number; tokens: TextToken[] }> = [];
    for (let i = 0; i < bodyRules.length - 1; i++) {
      const top = bodyRules[i];
      const bottom = bodyRules[i + 1];
      const height = top - bottom;
      if (height < 6 || height > 120) continue; // skip degenerate/huge empty bands
      bands.push({ top, bottom, tokens: [] });
    }

    let matchedCount = 0;
    for (const tok of tokens) {
      const band = bands.find((b) => tok.y <= b.top + 1.5 && tok.y >= b.bottom - 1.5);
      if (band) {
        band.tokens.push(tok);
        matchedCount++;
      }
    }

    // Use vector grid bands if they cleanly captured almost all tokens
    if (matchedCount >= tokens.length * 0.85 && bands.some((b) => b.tokens.length > 0)) {
      return bands.map((b) => b.tokens).filter((arr) => arr.length > 0);
    }
  }

  // Strategy 2: Fallback nearest-anchor clustering
  const lines = groupTokensIntoLines(tokens, 3.0);
  const anchorIndices: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const first = lines[i].tokens[0];
    if (!first) continue;
    const isNoUrut = first.x < bounds.noUrutMax && /^\d+\.?$/.test(first.str.trim());
    const hasKodeRek = lines[i].tokens.some(
      (t) => t.x < bounds.kodeProgMax && /^5\.\d+\.\d+\.\d+/.test(t.str.trim())
    );
    const hasKodeProg = lines[i].tokens.some(
      (t) =>
        t.x >= bounds.kodeRekMax - 8 &&
        t.x < bounds.kodeProgMax &&
        /^\d{2}\./.test(t.str.trim())
    );
    if (isNoUrut || hasKodeRek || hasKodeProg) {
      anchorIndices.push(i);
    }
  }

  if (anchorIndices.length === 0) return [];

  const buckets: TextToken[][] = anchorIndices.map(() => []);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Find nearest anchor by vertical Y distance
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let a = 0; a < anchorIndices.length; a++) {
      const dist = Math.abs(line.y - lines[anchorIndices[a]].y);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = a;
      }
    }
    if (bestDist <= 40) {
      buckets[bestIdx].push(...line.tokens);
    }
  }

  return buckets.filter((arr) => arr.length > 0);
}

export async function parseArkasMonthlyPdf(file: File): Promise<ParsedArkasPdfDocument> {
  const warnings: string[] = [];
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;

  let meta = {
    tahunAnggaran: null as number | null,
    npsn: '',
    namaSekolah: '',
    alamat: '',
    kabupaten: '',
    provinsi: '',
    bulan: null as number | null,
    bulanLabel: '',
    sumberDana: '',
    totalPenerimaan: 0,
  };

  let lastBounds: TableColumnBounds | null = null;
  let currentSnp = { kode: '', nama: '' };
  let currentKomponen = { kode: '', nama: '' };
  let currentKegiatan = { kode: '', nama: '' };
  let rawHeaderCount = 0;

  const parsedRows: ParsedArkasPdfRow[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();

    const tokens: TextToken[] = [];
    for (const item of textContent.items) {
      if (!('str' in item)) continue;
      const str = item.str;
      if (!str || !str.trim()) continue;
      const x = item.transform[4];
      const y = item.transform[5];
      const width = item.width || 0;
      const height = item.height || 8;
      tokens.push({ str, x, xEnd: x + width, y, width, height });
    }

    const lines = groupTokensIntoLines(tokens, 3.2);

    if (p === 1) {
      meta = parsePage1Metadata(lines);
    }

    // Detect table header on this page
    const headerInfo = detectColumnBounds(lines, viewport.width);
    if (headerInfo) {
      lastBounds = headerInfo.bounds;
    }

    if (!lastBounds) {
      // Skip pages that don't contain the Belanja table
      continue;
    }

    // Determine vertical body range (below header, above footer/signature)
    let bodyTopY = headerInfo ? headerInfo.headerBottomY - 4 : viewport.height - 30;
    let bodyBottomY = 0;

    // Exclude footer lines and signature block lines from body tokens
    const footerOrEndLineYs: number[] = [];
    for (const line of lines) {
      if (line.y >= bodyTopY) continue;
      if (isFooterOrNoiseLine(line.text) || isSignatureOrEndLine(line.text)) {
        footerOrEndLineYs.push(line.y);
      }
    }
    if (footerOrEndLineYs.length > 0) {
      // Only cut off strictly at real bottom footers or clean signature/total lines (never matching 5.x rekening rows)
      const sigLines = lines.filter(
        (l) => l.y < bodyTopY && (isFooterOrNoiseLine(l.text) || isSignatureOrEndLine(l.text))
      );
      if (sigLines.length > 0) {
        bodyBottomY = Math.max(...sigLines.map((l) => l.y));
      }
    }

    const bodyTokens = tokens.filter((t) => {
      if (t.y >= bodyTopY) return false;
      if (t.y <= bodyBottomY + 2) return false;
      return true;
    });

    // Exclude tokens belonging to exact footer lines just in case
    const cleanedBodyTokens = bodyTokens.filter((t) => {
      const parentLine = lines.find((l) => Math.abs(l.y - t.y) <= 3.0);
      if (!parentLine) return true;
      return !isFooterOrNoiseLine(parentLine.text) && !isSignatureOrEndLine(parentLine.text);
    });

    const activeBounds = refineBoundsFromDataTokens(lastBounds, cleanedBodyTokens);
    const ruleYs = await extractHorizontalRuleYs(page, viewport.width);
    const rowBuckets = groupBodyTokensIntoRows(
      cleanedBodyTokens,
      activeBounds,
      ruleYs,
      bodyTopY
    );

    for (const rowTokens of rowBuckets) {
      const cols = classifyRowTokens(rowTokens, activeBounds);
      const fullLineText = cleanSpaces(
        `${cols.noUrutText} ${cols.kodeRekText} ${cols.kodeProgText} ${cols.uraianText}`
      );
      const lowFull = fullLineText.toLowerCase();

      if (
        !fullLineText ||
        isFooterOrNoiseLine(fullLineText) ||
        isSignatureOrEndLine(fullLineText) ||
        lowFull.includes('rincian perhitungan') ||
        (lowFull.includes('kode rekening') && lowFull.includes('uraian'))
      ) {
        continue;
      }

      const kodeRek = normalizeKodeRekeningPdf(cols.kodeRekText);
      const progInfo = normalizeKodeKegiatanPdf(cols.kodeProgText);
      const noUrutMatch = cols.noUrutText.match(/\d+/);
      const noUrut = noUrutMatch ? Number(noUrutMatch[0]) : 0;

      // Update active hierarchy from summary rows (no Kode Rekening)
      if (!kodeRek) {
        if (progInfo.level === 1) {
          currentSnp = { kode: progInfo.snp, nama: cols.uraianText };
          currentKomponen = { kode: '', nama: '' };
          currentKegiatan = { kode: '', nama: '' };
          rawHeaderCount++;
          continue;
        }
        if (progInfo.level === 2) {
          if (progInfo.snp && currentSnp.kode !== progInfo.snp) {
            currentSnp = { kode: progInfo.snp, nama: currentSnp.nama };
          }
          currentKomponen = { kode: progInfo.komponen, nama: cols.uraianText };
          currentKegiatan = { kode: '', nama: '' };
          rawHeaderCount++;
          continue;
        }
        if (progInfo.level === 3) {
          if (progInfo.snp && currentSnp.kode !== progInfo.snp) {
            currentSnp = { kode: progInfo.snp, nama: currentSnp.nama };
          }
          if (progInfo.komponen && currentKomponen.kode !== progInfo.komponen) {
            currentKomponen = { kode: progInfo.komponen, nama: currentKomponen.nama };
          }
          currentKegiatan = { kode: progInfo.kegiatan, nama: cols.uraianText };
          rawHeaderCount++;
          continue;
        }
        // Continuation or subtotal row without code -> skip
        if (
          lowFull.startsWith('jumlah') ||
          lowFull.startsWith('total') ||
          !cols.uraianText
        ) {
          continue;
        }
        // If it has volume+tarif+jumlah (rare wrapped item where kodeRek broke onto another line), keep warning
        const checkVol = parseIdNumber(cols.volumeText);
        const checkTarif = parseIdNumber(cols.tarifText);
        const checkJumlah = parseIdNumber(cols.jumlahText);
        if (checkVol > 0 && checkTarif > 0 && checkJumlah > 0 && parsedRows.length > 0) {
          // Rare edge case: append text to previous row if needed, otherwise skip
          warnings.push(
            `Baris halaman ${p} ("${cols.uraianText.slice(0, 40)}") tidak memiliki Kode Rekening sehingga dilewati.`
          );
        }
        continue;
      }

      // Actual Belanja item row (has Kode Rekening!)
      const kodeSnp = progInfo.snp || currentSnp.kode || '00.';
      const kodeKomp = progInfo.komponen || currentKomponen.kode || `${kodeSnp}00.`;
      const kodeKeg = progInfo.kegiatan || currentKegiatan.kode || `${kodeKomp}00.`;

      let uraian = cleanSpaces(cols.uraianText);
      let volume = parseIdNumber(cols.volumeText);
      let satuan = cleanSpaces(cols.satuanText);
      let tarifHarga = parseIdNumber(cols.tarifText);
      let jumlah = parseIdNumber(cols.jumlahText);

      // Recovery 1: if volume + satuan accidentally landed together in satuanText or volumeText
      if (volume === 0 && satuan) {
        const mSat = satuan.match(/^([\d.,]+)\s+(.+)$/);
        if (mSat) {
          volume = parseIdNumber(mSat[1]);
          satuan = mSat[2].trim();
        }
      }
      if (!satuan && cols.volumeText) {
        const mVol = cols.volumeText.match(/^([\d.,]+)\s+(.+)$/);
        if (mVol) {
          volume = parseIdNumber(mVol[1]);
          satuan = mVol[2].trim();
        }
      }

      // Recovery 2: if volume and/or satuan (or tarif/jumlah) stayed merged at the end of Uraian Belanja
      const recovered = recoverMergedTrailingFields({
        uraian,
        volume,
        satuan,
        tarifHarga,
        jumlah,
      });
      uraian = recovered.uraian;
      volume = recovered.volume;
      satuan = recovered.satuan;
      tarifHarga = recovered.tarifHarga;
      jumlah = recovered.jumlah;

      // Recovery 3: if tarifHarga is 0 but volume & jumlah > 0
      if (tarifHarga === 0 && volume > 0 && jumlah > 0) {
        tarifHarga = Math.round(jumlah / volume);
      }
      // Recovery 4: if jumlah is 0 but volume & tarif > 0
      if (jumlah === 0 && volume > 0 && tarifHarga > 0) {
        jumlah = Math.round(volume * tarifHarga);
      }

      const calc = Math.round(volume * tarifHarga);
      const hasCalcMismatch =
        jumlah > 0 && volume > 0 && tarifHarga > 0 && Math.abs(calc - jumlah) > 5;

      const kategori: 'BARJAS' | 'MODAL' = kodeRek.startsWith('5.2.') ? 'MODAL' : 'BARJAS';

      parsedRows.push({
        rowKey: `p${p}_r${noUrut || parsedRows.length + 1}_${kodeKeg}_${kodeRek}_${parsedRows.length}`,
        noUrut: noUrut || parsedRows.length + 1,
        kodeRekening: kodeRek,
        kodeProgramSnp: kodeSnp,
        namaSnp: currentSnp.kode === kodeSnp ? currentSnp.nama : '',
        kodeKomponen: kodeKomp,
        namaKomponen: currentKomponen.kode === kodeKomp ? currentKomponen.nama : '',
        kodeKegiatan: kodeKeg,
        uraianKegiatan: currentKegiatan.kode === kodeKeg ? currentKegiatan.nama : '',
        uraian: cleanSpaces(uraian) || kodeRek,
        volume,
        satuan: satuan || 'unit',
        tarifHarga,
        jumlah,
        kategori,
        hasCalcMismatch,
        pageNumber: p,
      });
    }
  }

  // Fallback month detection from filename if header did not contain "Bulan :"
  if (!meta.bulan) {
    const fnDet = detectMonthFromText(file.name);
    if (fnDet.bulan) {
      meta.bulan = fnDet.bulan;
      meta.bulanLabel = fnDet.label;
      warnings.push(
        `Bulan terdeteksi dari nama file (${fnDet.label}). Pastikan sudah sesuai.`
      );
    } else {
      warnings.push(
        'Bulan tidak terdeteksi otomatis dari PDF. Silakan pilih bulan pada pratinjau.'
      );
    }
  }

  const totalBelanja = parsedRows.reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
  const mismatchCount = parsedRows.filter((r) => r.hasCalcMismatch).length;
  if (mismatchCount > 0) {
    warnings.push(
      `${mismatchCount} baris memiliki selisih hitung (Volume × Tarif ≠ Jumlah). Silakan cek tanda peringatan pada tabel.`
    );
  }
  if (parsedRows.length === 0) {
    warnings.push(
      'Tidak ditemukan baris belanja pada PDF. Pastikan file adalah ekspor digital "Rincian Kertas Kerja perBulan" dari aplikasi ARKAS (bukan hasil scan gambar).'
    );
  }

  return {
    id: `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    fileName: file.name,
    pageCount: pdf.numPages,
    tahunAnggaran: meta.tahunAnggaran,
    npsn: meta.npsn,
    namaSekolah: meta.namaSekolah,
    alamat: meta.alamat,
    kabupaten: meta.kabupaten,
    provinsi: meta.provinsi,
    bulan: meta.bulan,
    bulanLabel: meta.bulanLabel,
    sumberDana: meta.sumberDana || 'BOSP Reguler',
    totalPenerimaan: meta.totalPenerimaan,
    rows: parsedRows,
    totalBelanja,
    warnings,
    rawHeaderCount,
  };
}

function normalizeMatchText(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface MergeArkasPdfOptions {
  docs: ParsedArkasPdfDocument[];
  existingItems: BudgetItem[];
  mode: ArkasImportMode;
  kegiatanList: RefKegiatan[];
  catalogRefs: RefRekeningBarang[];
  schoolId: string;
  ownerUid: string;
  defaultSumberDana: string;
  lockedMonthsByItemId?: Record<string, Set<number>>;
}

export interface MergeArkasPdfResult {
  nextItems: BudgetItem[];
  addedCount: number;
  updatedItemCount: number;
  skippedLockedCount: number;
  importedRowCount: number;
  monthsTouched: number[];
  totalImportedNominal: number;
}

export function mergeArkasPdfsIntoBudgetItems(
  opts: MergeArkasPdfOptions
): MergeArkasPdfResult {
  const {
    docs,
    existingItems,
    mode,
    kegiatanList,
    catalogRefs,
    schoolId,
    ownerUid,
    defaultSumberDana,
    lockedMonthsByItemId,
  } = opts;
  const lockedMap = lockedMonthsByItemId || {};
  const hasAnyLockedMonth = (id: string) => Boolean(lockedMap[id] && lockedMap[id].size > 0);
  const isMonthLocked = (id: string, m: number) => Boolean(lockedMap[id]?.has(m));

  const validDocs = docs.filter((d) => d.bulan && d.bulan >= 1 && d.bulan <= 12 && d.rows.length > 0);
  const monthsTouchedSet = new Set<number>(validDocs.map((d) => d.bulan as number));
  const monthsTouched = Array.from(monthsTouchedSet).sort((a, b) => a - b);

  // Build quick lookup maps for Master Referensi enrichment
  const kegByCode = new Map<string, RefKegiatan>();
  for (const k of kegiatanList) {
    const key = k.kode_kegiatan.replace(/\s+/g, '');
    kegByCode.set(key, k);
    kegByCode.set(key.replace(/\.+$/, ''), k);
  }

  const refByRek = new Map<string, RefRekeningBarang>();
  for (const r of catalogRefs) {
    const rk = normalizeKodeRekeningPdf(r.kode_rekening);
    if (rk && !refByRek.has(rk)) {
      refByRek.set(rk, r);
    }
  }

  const makeKey = (
    kodeKegiatan: string,
    kodeRekening: string,
    namaBarang: string,
    hargaSatuan: number,
    sumberDana: string
  ) =>
    [
      kodeKegiatan.replace(/\s+/g, '').replace(/\.+$/, ''),
      normalizeKodeRekeningPdf(kodeRekening),
      normalizeMatchText(namaBarang),
      Math.round(Number(hargaSatuan) || 0),
      normalizeMatchText(sumberDana),
    ].join('|');

  const cloneBudgetItem = (it: BudgetItem): BudgetItem => ({
    ...it,
    months: Object.fromEntries(
      Object.entries(it.months).map(([k, v]) => [k, { ...v }])
    ),
  });

  const zeroMonthEntry = (it: BudgetItem, m: number) => {
    const key = String(m);
    const prev = it.months[key];
    return {
      bulan: m,
      vol_1: 0,
      sat_1: prev?.sat_1 || it.satuan_default,
      vol_2: 0,
      sat_2: '',
      vol_3: 0,
      sat_3: '',
      cost_rp: prev?.cost_rp ?? it.harga_satuan,
      jumlah_rp: 0,
    };
  };

  let workingItems: BudgetItem[] =
    mode === 'replace_all'
      ? existingItems
          .filter((it) => hasAnyLockedMonth(it.id))
          .map((it) => {
            const cloned = cloneBudgetItem(it);
            for (let m = 1; m <= 12; m++) {
              if (!isMonthLocked(it.id, m)) {
                cloned.months[String(m)] = zeroMonthEntry(cloned, m);
              }
            }
            return recalcBudgetItem(cloned);
          })
      : existingItems.map(cloneBudgetItem);

  if (mode === 'replace_month' && monthsTouched.length > 0) {
    workingItems = workingItems.map((it) => {
      const nextMonths = { ...it.months };
      for (const m of monthsTouched) {
        if (isMonthLocked(it.id, m)) continue;
        nextMonths[String(m)] = zeroMonthEntry(it, m);
      }
      return recalcBudgetItem({ ...it, months: nextMonths });
    });
  }

  const indexMap = new Map<string, number>();
  workingItems.forEach((it, idx) => {
    const key = makeKey(
      it.kode_kegiatan,
      it.kode_rekening,
      it.nama_barang,
      it.harga_satuan,
      it.sumber_dana
    );
    if (!indexMap.has(key)) indexMap.set(key, idx);
  });

  // Track duplicates within the same month inside a single PDF upload so they sum cleanly or stay distinct
  const writtenKeysInMonth = new Set<string>();
  const existingIds = new Set<string>(workingItems.map((i) => i.id));
  const updatedExistingIds = new Set<string>();
  const skippedLockedKeys = new Set<string>();
  let addedCount = 0;
  let importedRowCount = 0;
  let totalImportedNominal = 0;
  const now = Date.now();

  for (const doc of validDocs) {
    const m = doc.bulan as number;
    const mKey = String(m);
    const sumberDana = (doc.sumberDana || defaultSumberDana || 'BOSP Reguler').slice(0, 80);

    for (let rIdx = 0; rIdx < doc.rows.length; rIdx++) {
      const row = doc.rows[rIdx];
      if (!row.kodeRekening || (row.volume <= 0 && row.jumlah <= 0)) continue;

      const cleanKegCode = row.kodeKegiatan.replace(/\s+/g, '');
      const matchedKeg =
        kegByCode.get(cleanKegCode) || kegByCode.get(cleanKegCode.replace(/\.+$/, ''));
      const matchedRef = refByRek.get(normalizeKodeRekeningPdf(row.kodeRekening));

      const effectiveHarga =
        row.tarifHarga > 0
          ? Math.round(row.tarifHarga)
          : row.volume > 0 && row.jumlah > 0
          ? Math.round(row.jumlah / row.volume)
          : 0;
      const effectiveVol = row.volume > 0 ? row.volume : 1;
      const effectiveSat = (row.satuan || matchedRef?.satuan_default || 'unit').slice(0, 60);
      const effectiveNamaBarang = row.uraian.slice(0, 300);

      const key = makeKey(
        cleanKegCode,
        row.kodeRekening,
        effectiveNamaBarang,
        effectiveHarga,
        sumberDana
      );
      const monthDupKey = `${m}|${key}`;
      const existingIdx = indexMap.get(key);

      if (existingIdx !== undefined) {
        const target = workingItems[existingIdx];
        if (isMonthLocked(target.id, m)) {
          skippedLockedKeys.add(`${target.id}:${m}`);
          continue;
        }
        const prevEntry = target.months[mKey];
        const nextVol = writtenKeysInMonth.has(monthDupKey)
          ? (Number(prevEntry?.vol_1) || 0) + effectiveVol
          : effectiveVol;

        const nextMonths = {
          ...target.months,
          [mKey]: {
            bulan: m,
            vol_1: nextVol,
            sat_1: effectiveSat,
            vol_2: 0,
            sat_2: '',
            vol_3: 0,
            sat_3: '',
            cost_rp: effectiveHarga,
            jumlah_rp: Math.round(nextVol * effectiveHarga),
          },
        };
        workingItems[existingIdx] = recalcBudgetItem({
          ...target,
          satuan_default: target.satuan_default || effectiveSat,
          months: nextMonths,
        });
        if (existingIds.has(target.id)) {
          updatedExistingIds.add(target.id);
        }
      } else {
        const kodeSnp = matchedKeg?.kode_program_snp || row.kodeProgramSnp || '00.';
        const namaSnp = matchedKeg?.nama_snp || row.namaSnp || `Program ${kodeSnp}`;
        const kodeKomponen = matchedKeg?.kode_komponen || row.kodeKomponen || `${kodeSnp}00.`;
        const namaKomponen =
          matchedKeg?.nama_komponen || row.namaKomponen || `Komponen ${kodeKomponen}`;
        const kodeKegiatan = matchedKeg?.kode_kegiatan || cleanKegCode || `${kodeKomponen}00.`;
        const uraianKegiatan =
          matchedKeg?.uraian_kegiatan || row.uraianKegiatan || kodeKegiatan;
        const repairedPenggunaan = repairPenggunaanCode('', kodeKomponen, kodeKegiatan);
        const penggunaanNum = Number(repairedPenggunaan);
        const kodePenggunaan =
          matchedKeg?.kode_penggunaan ||
          (repairedPenggunaan && penggunaanNum >= 1 && penggunaanNum <= 12
            ? repairedPenggunaan
            : '05');

        const months = createEmptyMonths(effectiveSat, effectiveHarga);
        months[mKey] = {
          bulan: m,
          vol_1: effectiveVol,
          sat_1: effectiveSat,
          vol_2: 0,
          sat_2: '',
          vol_3: 0,
          sat_3: '',
          cost_rp: effectiveHarga,
          jumlah_rp: Math.round(effectiveVol * effectiveHarga),
        };

        const itemId = `pdf_${now}_${m}_${rIdx}_${Math.random().toString(36).slice(2, 6)}`
          .replace(/[^a-zA-Z0-9_-]/g, '_');

        const newItem: BudgetItem = recalcBudgetItem({
          id: itemId,
          schoolId,
          ownerUid,
          kegiatan_id: (matchedKeg?.id || `KEG_${kodeKegiatan}`).slice(0, 64),
          kode_program_snp: kodeSnp.slice(0, 16),
          nama_snp: namaSnp.slice(0, 200),
          kode_komponen: kodeKomponen.slice(0, 16),
          nama_komponen: namaKomponen.slice(0, 200),
          kode_kegiatan: kodeKegiatan.slice(0, 20),
          kode_penggunaan: kodePenggunaan.slice(0, 16),
          uraian_kegiatan: uraianKegiatan.slice(0, 350),
          kode_rekening: normalizeKodeRekeningPdf(row.kodeRekening).slice(0, 40),
          nama_rekening_induk: (matchedRef?.nama_rekening_induk || row.uraian).slice(0, 200),
          kode_anggaran: `${kodeKegiatan} - ${normalizeKodeRekeningPdf(row.kodeRekening)}`.slice(
            0,
            80
          ),
          barang_id: (matchedRef?.id_barang || `PDF_${rIdx + 1}`).slice(0, 64),
          kategori: row.kategori,
          nama_barang: effectiveNamaBarang,
          uraian_custom: '',
          satuan_default: effectiveSat,
          harga_satuan: effectiveHarga,
          sumber_dana: sumberDana,
          months,
          total_tahap_1: 0,
          total_tahap_2: 0,
          total_tahunan: 0,
          catatan_revisi: '',
          status_revisi: 'none',
        });

        indexMap.set(key, workingItems.length);
        workingItems.push(newItem);
        addedCount++;
      }

      writtenKeysInMonth.add(monthDupKey);
      importedRowCount++;
      totalImportedNominal += row.jumlah > 0 ? row.jumlah : Math.round(effectiveVol * effectiveHarga);
    }
  }

  // When replacing months, drop rows that became completely 0 across all 12 months (never drop items with realized months)
  if (mode === 'replace_month') {
    workingItems = workingItems.filter(
      (it) => it.total_tahunan > 0 || hasAnyLockedMonth(it.id)
    );
  }

  return {
    nextItems: workingItems.sort((a, b) => a.kode_anggaran.localeCompare(b.kode_anggaran)),
    addedCount,
    updatedItemCount: updatedExistingIds.size,
    skippedLockedCount: skippedLockedKeys.size,
    importedRowCount,
    monthsTouched,
    totalImportedNominal,
  };
}
