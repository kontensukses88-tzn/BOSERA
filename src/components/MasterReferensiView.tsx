import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { KOMPONEN_BOSP_LIST, SNP_LIST } from '../data/refKegiatan';
import {
  filterDefaultCatalog,
  IndexedCatalogItem,
  searchCatalog,
} from '../data/refRekeningBarang';
import { CatalogPrefs, RefKegiatan, RefRekeningBarang, UserRole } from '../types/rkas';
import {
  CategoryImportMode,
  ColumnMapping,
  ParsedSheetData,
  autoDetectColumnMapping,
  buildCatalogItemsFromRows,
  downloadCatalogTemplateExcel,
  parseSpreadsheetFile,
} from '../utils/importCatalogExcel';
import {
  KegiatanColumnMapping,
  KegiatanImportMode,
  autoDetectKegiatanMapping,
  buildKegiatanFromRows,
  downloadKegiatanTemplateExcel,
  normalizeKodeKegiatan,
} from '../utils/importKegiatanExcel';
import { formatRupiah } from '../utils/rkasMath';

const ALL_SNP_OPTIONS = [
  { kode: '01.', nama: 'Pengembangan Kompetensi Lulusan' },
  ...SNP_LIST,
];

interface UploadedFileGroup {
  key: string;
  fileName: string;
  kategori: 'BARJAS' | 'MODAL' | 'CAMPURAN';
  itemCount: number;
  chunkIds: string[];
}

interface UploadedKegiatanGroup {
  key: string;
  fileName: string;
  mode: 'MERGE' | 'REPLACE_ALL';
  itemCount: number;
  chunkIds: string[];
}

export type ClearCatalogTarget =
  | 'BARJAS'
  | 'MODAL'
  | 'UPLOADED_ONLY'
  | 'ALL'
  | 'RESTORE_DEFAULTS';

interface MasterReferensiViewProps {
  role: UserRole;
  catalogPrefs?: CatalogPrefs;
  customRefs: RefRekeningBarang[];
  allSchoolRefs: RefRekeningBarang[];
  uploadedFileGroups: UploadedFileGroup[];
  kegiatanList: RefKegiatan[];
  uploadedKegiatanGroups: UploadedKegiatanGroup[];
  onAddCustomRef: (ref: Omit<RefRekeningBarang, 'id' | 'isCustom'>) => Promise<void>;
  onDeleteCustomRef: (refId: string) => Promise<void>;
  onImportExcelCatalog: (
    items: Omit<RefRekeningBarang, 'id' | 'isCustom'>[],
    options: {
      fileName: string;
      kategoriTag: 'BARJAS' | 'MODAL' | 'CAMPURAN';
      replaceExisting: boolean;
    }
  ) => Promise<void>;
  onDeleteUploadedBatch: (chunkIds: string[]) => Promise<void>;
  onDeleteCatalogItem: (item: RefRekeningBarang) => Promise<void>;
  onClearCatalog: (target: ClearCatalogTarget) => Promise<void>;
  onImportKegiatanExcel: (
    items: Omit<RefKegiatan, 'id'>[],
    options: {
      fileName: string;
      mode: KegiatanImportMode;
      replacePreviousUploads: boolean;
    }
  ) => Promise<void>;
  onSaveManualKegiatan: (
    input: Omit<RefKegiatan, 'id' | 'isCustom' | 'sourceType'>,
    editingItemId?: string
  ) => Promise<void>;
  onDeleteManualKegiatan: (kegiatanId: string) => Promise<void>;
  onDeleteKegiatanBatch: (chunkIds: string[]) => Promise<void>;
  onClearUploadedKegiatan: () => Promise<void>;
}

export const MasterReferensiView: React.FC<MasterReferensiViewProps> = ({
  role,
  catalogPrefs,
  customRefs,
  allSchoolRefs,
  uploadedFileGroups,
  kegiatanList,
  uploadedKegiatanGroups,
  onAddCustomRef,
  onDeleteCustomRef,
  onImportExcelCatalog,
  onDeleteUploadedBatch,
  onDeleteCatalogItem,
  onClearCatalog,
  onImportKegiatanExcel,
  onSaveManualKegiatan,
  onDeleteManualKegiatan,
  onDeleteKegiatanBatch,
  onClearUploadedKegiatan,
}) => {
  const [activeTab, setActiveTab] = useState<'katalog' | 'upload' | 'kegiatan' | 'custom'>('katalog');
  const [snpFilter, setSnpFilter] = useState('ALL');
  const [kegSourceFilter, setKegSourceFilter] = useState<'ALL' | 'MANUAL' | 'EXCEL' | 'DEFAULT'>('ALL');
  const [kegQuery, setKegQuery] = useState('');

  const [katFilter, setKatFilter] = useState<'ALL' | 'BARJAS' | 'MODAL'>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'SCHOOL' | 'DEFAULT'>('ALL');
  const [catQuery, setCatQuery] = useState('');

  // Excel upload state (Barjas & Modal)
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [parsedSheets, setParsedSheets] = useState<ParsedSheetData[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping>({
    kategori: -1,
    id_barang: -1,
    kode_rekening: -1,
    nama_rekening_induk: -1,
    nama_barang: -1,
    satuan_default: -1,
    harga_satuan: -1,
  });
  const [catImportMode, setCatImportMode] = useState<CategoryImportMode>('AUTO');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const [importingExcel, setImportingExcel] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Excel upload state (Referensi Kegiatan)
  const kegExcelInputRef = useRef<HTMLInputElement | null>(null);
  const [kegFileName, setKegFileName] = useState('');
  const [kegParsedSheets, setKegParsedSheets] = useState<ParsedSheetData[]>([]);
  const [kegActiveSheetIdx, setKegActiveSheetIdx] = useState(0);
  const [kegMapping, setKegMapping] = useState<KegiatanColumnMapping>({
    kode_program_snp: -1,
    nama_snp: -1,
    kode_komponen: -1,
    nama_komponen: -1,
    kode_kegiatan: -1,
    kode_penggunaan: -1,
    uraian_kegiatan: -1,
  });
  const [kegImportMode, setKegImportMode] = useState<KegiatanImportMode>('MERGE');
  const [kegReplacePrev, setKegReplacePrev] = useState(false);
  const [parsingKegFile, setParsingKegFile] = useState(false);
  const [importingKegExcel, setImportingKegExcel] = useState(false);
  const [kegNotice, setKegNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmRestoreKeg, setConfirmRestoreKeg] = useState(false);

  // Manual Tambah / Edit Kegiatan modal state
  const [kegModalOpen, setKegModalOpen] = useState(false);
  const [editingKeg, setEditingKeg] = useState<RefKegiatan | null>(null);
  const [formSnpKode, setFormSnpKode] = useState('03.');
  const [formCustomSnpKode, setFormCustomSnpKode] = useState('');
  const [formCustomSnpNama, setFormCustomSnpNama] = useState('');
  const [formKomponenKode, setFormKomponenKode] = useState('03');
  const [formCustomKompKode, setFormCustomKompKode] = useState('');
  const [formCustomKompNama, setFormCustomKompNama] = useState('');
  const [formKodeKegiatan, setFormKodeKegiatan] = useState('');
  const [formKodeManuallyEdited, setFormKodeManuallyEdited] = useState(false);
  const [formUraianKegiatan, setFormUraianKegiatan] = useState('');
  const [savingManualKeg, setSavingManualKeg] = useState(false);
  const [kegModalError, setKegModalError] = useState<string | null>(null);
  const [confirmDeleteKegId, setConfirmDeleteKegId] = useState<string | null>(null);
  const [deletingKeg, setDeletingKeg] = useState(false);

  // Manual single-item form state
  const [refType, setRefType] = useState<'BARJAS' | 'MODAL'>('BARJAS');
  const [kodeRekening, setKodeRekening] = useState('5.1.02.01.01.0024');
  const [namaRekening, setNamaRekening] = useState(
    'Belanja Alat/Bahan untuk Kegiatan Kantor-Alat Tulis Kantor'
  );
  const [namaBarang, setNamaBarang] = useState('');
  const [satuan, setSatuan] = useState('Unit');
  const [harga, setHarga] = useState<number>(0);
  const [saving, setSaving] = useState(false);

  // Delete catalog UI states
  const [deleteMenuOpen, setDeleteMenuOpen] = useState(false);
  const [confirmClearTarget, setConfirmClearTarget] = useState<ClearCatalogTarget | null>(null);
  const [confirmRowDeleteId, setConfirmRowDeleteId] = useState<string | null>(null);
  const [deletingCatalog, setDeletingCatalog] = useState(false);
  const [catalogNotice, setCatalogNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const manualKegiatanCount = useMemo(
    () => kegiatanList.filter((k) => k.sourceType === 'manual').length,
    [kegiatanList]
  );

  const excelKegiatanCount = useMemo(
    () => kegiatanList.filter((k) => k.isCustom && k.sourceType !== 'manual').length,
    [kegiatanList]
  );

  const customKegiatanCount = manualKegiatanCount + excelKegiatanCount;

  const kegSnpOptions = useMemo(() => {
    const map = new Map<string, string>(ALL_SNP_OPTIONS.map((s) => [s.kode, s.nama]));
    for (const k of kegiatanList) {
      if (k.kode_program_snp && !map.has(k.kode_program_snp)) {
        map.set(k.kode_program_snp, k.nama_snp || 'Standar Nasional Pendidikan');
      }
    }
    return Array.from(map.entries())
      .map(([kode, nama]) => ({ kode, nama }))
      .sort((a, b) => a.kode.localeCompare(b.kode));
  }, [kegiatanList]);

  const filteredKegiatan = useMemo(() => {
    const q = kegQuery.trim().toLowerCase();
    return kegiatanList.filter((k) => {
      const isManual = k.sourceType === 'manual';
      const isExcel = Boolean(k.isCustom && !isManual);
      if (kegSourceFilter === 'MANUAL' && !isManual) return false;
      if (kegSourceFilter === 'EXCEL' && !isExcel) return false;
      if (kegSourceFilter === 'DEFAULT' && (isManual || isExcel)) return false;
      if (snpFilter !== 'ALL' && k.kode_program_snp !== snpFilter) return false;
      if (!q) return true;
      return (
        k.kode_kegiatan.toLowerCase().includes(q) ||
        k.uraian_kegiatan.toLowerCase().includes(q) ||
        k.nama_komponen.toLowerCase().includes(q) ||
        k.kode_komponen.toLowerCase().includes(q)
      );
    });
  }, [kegiatanList, kegSourceFilter, snpFilter, kegQuery]);

  const activeDefaultCatalog = useMemo(() => {
    return filterDefaultCatalog(catalogPrefs);
  }, [catalogPrefs]);

  const schoolIndexed = useMemo<IndexedCatalogItem[]>(() => {
    return allSchoolRefs.map((c) => ({
      ...c,
      _search: `${c.id_barang} ${c.kode_rekening} ${c.nama_rekening_induk} ${c.nama_barang} ${c.kategori}`.toLowerCase(),
    }));
  }, [allSchoolRefs]);

  const combinedCatalog = useMemo<IndexedCatalogItem[]>(() => {
    if (sourceFilter === 'SCHOOL') return schoolIndexed;
    if (sourceFilter === 'DEFAULT') return activeDefaultCatalog;
    if (schoolIndexed.length === 0) return activeDefaultCatalog;
    return [...schoolIndexed, ...activeDefaultCatalog];
  }, [sourceFilter, schoolIndexed, activeDefaultCatalog]);

  const catalogResults = useMemo(() => {
    return searchCatalog(catQuery, combinedCatalog, katFilter, 120);
  }, [catQuery, combinedCatalog, katFilter]);

  const currentSheet = parsedSheets[activeSheetIdx] || null;

  const previewParsed = useMemo(() => {
    if (!currentSheet) return { items: [], skipped: 0 };
    return buildCatalogItemsFromRows(
      currentSheet.rows,
      mapping,
      catImportMode,
      currentSheet.sheetName
    );
  }, [currentSheet, mapping, catImportMode]);

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsingFile(true);
    setUploadNotice(null);
    try {
      const sheets = await parseSpreadsheetFile(file);
      if (sheets.length === 0) {
        setUploadNotice({
          type: 'err',
          text: 'Berkas Excel kosong atau tidak memiliki baris data yang terbaca.',
        });
        setParsedSheets([]);
        return;
      }
      setSelectedFileName(file.name);
      setParsedSheets(sheets);
      setActiveSheetIdx(0);
      setMapping(autoDetectColumnMapping(sheets[0].headers));
      setCatImportMode('AUTO');
    } catch (err) {
      setUploadNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membaca berkas Excel (.xlsx).',
      });
    } finally {
      setParsingFile(false);
      if (excelInputRef.current) excelInputRef.current.value = '';
    }
  };

  const handleChangeSheet = (idx: number) => {
    setActiveSheetIdx(idx);
    const sh = parsedSheets[idx];
    if (sh) {
      setMapping(autoDetectColumnMapping(sh.headers));
    }
  };

  const handleCommitExcelImport = async () => {
    if (previewParsed.items.length === 0) return;
    setImportingExcel(true);
    setUploadNotice(null);
    try {
      const hasBarjas = previewParsed.items.some((i) => i.kategori === 'BARJAS');
      const hasModal = previewParsed.items.some((i) => i.kategori === 'MODAL');
      const tag: 'BARJAS' | 'MODAL' | 'CAMPURAN' =
        hasBarjas && hasModal ? 'CAMPURAN' : hasModal ? 'MODAL' : 'BARJAS';

      await onImportExcelCatalog(previewParsed.items, {
        fileName: `${selectedFileName}${parsedSheets.length > 1 ? ` (${currentSheet?.sheetName})` : ''}`,
        kategoriTag: tag,
        replaceExisting,
      });

      setUploadNotice({
        type: 'ok',
        text: `Berhasil mengimpor ${previewParsed.items.length.toLocaleString('id-ID')} item (${tag}) ke Master Referensi.`,
      });
      setParsedSheets([]);
      setSelectedFileName('');
    } catch (err) {
      setUploadNotice({
        type: 'err',
        text:
          err instanceof Error
            ? `Gagal menyimpan impor Excel: ${err.message}`
            : 'Gagal menyimpan impor Excel ke database.',
      });
    } finally {
      setImportingExcel(false);
    }
  };

  const handleImportAllSheets = async () => {
    if (parsedSheets.length <= 1) return;
    setImportingExcel(true);
    setUploadNotice(null);
    try {
      let totalImported = 0;
      for (const sh of parsedSheets) {
        const autoMap = autoDetectColumnMapping(sh.headers);
        const built = buildCatalogItemsFromRows(sh.rows, autoMap, 'AUTO', sh.sheetName);
        if (built.items.length === 0) continue;
        const hasBarjas = built.items.some((i) => i.kategori === 'BARJAS');
        const hasModal = built.items.some((i) => i.kategori === 'MODAL');
        const tag: 'BARJAS' | 'MODAL' | 'CAMPURAN' =
          hasBarjas && hasModal ? 'CAMPURAN' : hasModal ? 'MODAL' : 'BARJAS';

        await onImportExcelCatalog(built.items, {
          fileName: `${selectedFileName} (${sh.sheetName})`,
          kategoriTag: tag,
          replaceExisting: false,
        });
        totalImported += built.items.length;
      }

      setUploadNotice({
        type: 'ok',
        text: `Berhasil mengimpor ${totalImported.toLocaleString('id-ID')} item dari ${parsedSheets.length} sheet ke Master Referensi.`,
      });
      setParsedSheets([]);
      setSelectedFileName('');
    } catch (err) {
      setUploadNotice({
        type: 'err',
        text:
          err instanceof Error
            ? `Gagal menyimpan impor Excel semua sheet: ${err.message}`
            : 'Gagal menyimpan impor Excel semua sheet ke database.',
      });
    } finally {
      setImportingExcel(false);
    }
  };

  const currentKegSheet = kegParsedSheets[kegActiveSheetIdx] || null;

  const kegPreviewParsed = useMemo(() => {
    if (!currentKegSheet) return { items: [], skipped: 0, duplicatesMerged: 0 };
    return buildKegiatanFromRows(currentKegSheet.rows, kegMapping);
  }, [currentKegSheet, kegMapping]);

  const handleKegExcelSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsingKegFile(true);
    setKegNotice(null);
    try {
      const sheets = await parseSpreadsheetFile(file, ['kegiatan', 'snp', 'komponen', 'penggunaan']);
      if (sheets.length === 0) {
        setKegNotice({
          type: 'err',
          text: 'Berkas Excel kosong atau tidak memiliki baris kegiatan yang terbaca.',
        });
        setKegParsedSheets([]);
        return;
      }
      setKegFileName(file.name);
      setKegParsedSheets(sheets);
      setKegActiveSheetIdx(0);
      setKegMapping(autoDetectKegiatanMapping(sheets[0].headers));
      setKegImportMode('MERGE');
      setKegReplacePrev(false);
    } catch (err) {
      setKegNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membaca berkas Excel (.xlsx).',
      });
    } finally {
      setParsingKegFile(false);
      if (kegExcelInputRef.current) kegExcelInputRef.current.value = '';
    }
  };

  const handleChangeKegSheet = (idx: number) => {
    setKegActiveSheetIdx(idx);
    const sh = kegParsedSheets[idx];
    if (sh) {
      setKegMapping(autoDetectKegiatanMapping(sh.headers));
    }
  };

  const handleCommitKegiatanImport = async () => {
    if (kegPreviewParsed.items.length === 0) return;
    setImportingKegExcel(true);
    setKegNotice(null);
    try {
      await onImportKegiatanExcel(kegPreviewParsed.items, {
        fileName: `${kegFileName}${kegParsedSheets.length > 1 ? ` (${currentKegSheet?.sheetName})` : ''}`,
        mode: kegImportMode,
        replacePreviousUploads: kegReplacePrev,
      });
      setKegNotice({
        type: 'ok',
        text: `Berhasil memperbarui ${kegPreviewParsed.items.length.toLocaleString('id-ID')} referensi kegiatan ke Google Sheets.`,
      });
      setKegParsedSheets([]);
      setKegFileName('');
    } finally {
      setImportingKegExcel(false);
    }
  };

  const suggestNextKodeForPrefix = (snpKode: string, kompTwoDigit: string): string => {
    const snpNum = snpKode.replace(/\D/g, '').padStart(2, '0').slice(-2) || '03';
    const kompNum = kompTwoDigit.replace(/\D/g, '').padStart(2, '0').slice(-2) || '05';
    const prefix = `${snpNum}.${kompNum}.`;
    let maxSeq = 0;
    for (const k of kegiatanList) {
      const norm = normalizeKodeKegiatan(k.kode_kegiatan);
      if (!norm.startsWith(prefix)) continue;
      const parts = norm.replace(/\.+$/, '').split('.');
      if (parts.length >= 3) {
        const seq = parseInt(parts[2], 10);
        if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
      }
    }
    return `${prefix}${String(maxSeq + 1).padStart(2, '0')}.`;
  };

  const openAddKegiatanModal = () => {
    const initialSnp = snpFilter !== 'ALL' ? snpFilter : '03.';
    const initialKomp = '03';
    setEditingKeg(null);
    setFormSnpKode(initialSnp);
    setFormCustomSnpKode('');
    setFormCustomSnpNama('');
    setFormKomponenKode(initialKomp);
    setFormCustomKompKode('');
    setFormCustomKompNama('');
    setFormKodeKegiatan(suggestNextKodeForPrefix(initialSnp, initialKomp));
    setFormKodeManuallyEdited(false);
    setFormUraianKegiatan('');
    setKegModalError(null);
    setKegModalOpen(true);
  };

  const openEditKegiatanModal = (k: RefKegiatan) => {
    setEditingKeg(k);
    const snpExists = kegSnpOptions.some((s) => s.kode === k.kode_program_snp);
    if (snpExists) {
      setFormSnpKode(k.kode_program_snp);
      setFormCustomSnpKode('');
      setFormCustomSnpNama('');
    } else {
      setFormSnpKode('CUSTOM');
      setFormCustomSnpKode(k.kode_program_snp);
      setFormCustomSnpNama(k.nama_snp);
    }

    const kompDigit = (k.kode_penggunaan || '').replace(/\D/g, '').padStart(2, '0').slice(-2);
    const kompExists = KOMPONEN_BOSP_LIST.some((c) => c.kode === kompDigit);
    if (kompExists) {
      setFormKomponenKode(kompDigit);
      setFormCustomKompKode('');
      setFormCustomKompNama('');
    } else {
      setFormKomponenKode('CUSTOM');
      setFormCustomKompKode(kompDigit || k.kode_penggunaan);
      setFormCustomKompNama(k.nama_komponen);
    }

    setFormKodeKegiatan(k.kode_kegiatan);
    setFormKodeManuallyEdited(true);
    setFormUraianKegiatan(k.uraian_kegiatan);
    setKegModalError(null);
    setKegModalOpen(true);
  };

  const resolvedModalSnp = useMemo(() => {
    if (formSnpKode === 'CUSTOM') {
      const digits = formCustomSnpKode.replace(/\D/g, '').slice(0, 2);
      const kode = digits ? `${digits.padStart(2, '0')}.` : '03.';
      return {
        kode,
        nama: formCustomSnpNama.trim() || 'Standar Nasional Pendidikan',
      };
    }
    const found = kegSnpOptions.find((s) => s.kode === formSnpKode);
    return {
      kode: found?.kode || formSnpKode || '03.',
      nama: found?.nama || 'Standar Nasional Pendidikan',
    };
  }, [formSnpKode, formCustomSnpKode, formCustomSnpNama, kegSnpOptions]);

  const resolvedModalKomp = useMemo(() => {
    const snpTwo = resolvedModalSnp.kode.replace(/\D/g, '').padStart(2, '0').slice(-2) || '03';
    if (formKomponenKode === 'CUSTOM') {
      const digits = formCustomKompKode.replace(/\D/g, '').slice(0, 2);
      const guna = digits ? digits.padStart(2, '0') : '05';
      return {
        kodeKomponen: `${snpTwo}.${guna}.`,
        kodePenggunaan: guna,
        nama: formCustomKompNama.trim() || 'Pelaksanaan Kegiatan Sekolah',
      };
    }
    const found = KOMPONEN_BOSP_LIST.find((c) => c.kode === formKomponenKode);
    const guna = found?.kode || formKomponenKode || '03';
    return {
      kodeKomponen: `${snpTwo}.${guna}.`,
      kodePenggunaan: guna,
      nama: found?.nama || 'Pelaksanaan Kegiatan Sekolah',
    };
  }, [formKomponenKode, formCustomKompKode, formCustomKompNama, resolvedModalSnp.kode]);

  const existingDuplicateMatch = useMemo(() => {
    const norm = normalizeKodeKegiatan(formKodeKegiatan).toLowerCase();
    if (!norm) return null;
    const matched = kegiatanList.find(
      (k) => normalizeKodeKegiatan(k.kode_kegiatan).toLowerCase() === norm
    );
    if (!matched) return null;
    if (editingKeg && normalizeKodeKegiatan(editingKeg.kode_kegiatan).toLowerCase() === norm) {
      return null;
    }
    return matched;
  }, [formKodeKegiatan, kegiatanList, editingKeg]);

  const handleSubmitManualKegiatan = async (e: React.FormEvent) => {
    e.preventDefault();
    setKegModalError(null);
    const cleanKode = normalizeKodeKegiatan(formKodeKegiatan).slice(0, 20);
    const cleanUraian = formUraianKegiatan.trim();

    if (!cleanKode) {
      setKegModalError('Kode kegiatan wajib diisi (contoh: 03.03.22.).');
      return;
    }
    if (!cleanUraian) {
      setKegModalError('Uraian kegiatan wajib diisi.');
      return;
    }
    if (formSnpKode === 'CUSTOM' && !formCustomSnpNama.trim()) {
      setKegModalError('Nama Standar Nasional (SNP) wajib diisi jika memilih SNP kustom.');
      return;
    }
    if (formKomponenKode === 'CUSTOM' && !formCustomKompNama.trim()) {
      setKegModalError('Nama Komponen BOSP wajib diisi jika memilih komponen kustom.');
      return;
    }

    setSavingManualKeg(true);
    try {
      await onSaveManualKegiatan(
        {
          kode_program_snp: resolvedModalSnp.kode,
          nama_snp: resolvedModalSnp.nama,
          kode_komponen: resolvedModalKomp.kodeKomponen,
          nama_komponen: resolvedModalKomp.nama,
          kode_kegiatan: cleanKode,
          kode_penggunaan: resolvedModalKomp.kodePenggunaan,
          uraian_kegiatan: cleanUraian,
        },
        editingKeg?.sourceType === 'manual' ? editingKeg.id : undefined
      );
      setKegModalOpen(false);
      setActiveTab('kegiatan');
      setKegNotice({
        type: 'ok',
        text: editingKeg
          ? `Referensi kegiatan ${cleanKode} berhasil diperbarui dan tersimpan ke Google Sheets.`
          : `Kegiatan baru "${cleanKode} ${cleanUraian}" berhasil ditambahkan ke Master Referensi & Google Sheets.`,
      });
    } catch (err) {
      setKegModalError(
        err instanceof Error ? err.message : 'Gagal menyimpan kegiatan ke Google Sheets.'
      );
    } finally {
      setSavingManualKeg(false);
    }
  };

  const handleConfirmDeleteManualKegiatan = async (k: RefKegiatan) => {
    setDeletingKeg(true);
    setKegNotice(null);
    try {
      await onDeleteManualKegiatan(k.id);
      setConfirmDeleteKegId(null);
      setKegNotice({
        type: 'ok',
        text: `Kegiatan manual "${k.kode_kegiatan} ${k.uraian_kegiatan}" berhasil dihapus dari Master Referensi.`,
      });
    } finally {
      setDeletingKeg(false);
    }
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaBarang.trim() || !kodeRekening.trim()) return;
    setSaving(true);
    try {
      await onAddCustomRef({
        kategori: refType,
        id_barang: `CUSTOM-${Date.now().toString().slice(-6)}`,
        kode_rekening: kodeRekening.trim(),
        nama_rekening_induk: namaRekening.trim() || 'Rekening Belanja Sekolah',
        nama_barang: namaBarang.trim(),
        satuan_default: satuan.trim() || 'Unit',
        harga_satuan: Math.max(0, Number(harga) || 0),
      });
      setNamaBarang('');
      setHarga(0);
    } finally {
      setSaving(false);
    }
  };

  const schoolBarjasCount = allSchoolRefs.filter((r) => r.kategori === 'BARJAS').length;
  const schoolModalCount = allSchoolRefs.filter((r) => r.kategori === 'MODAL').length;
  const defaultBarjasCount = activeDefaultCatalog.filter((r) => r.kategori === 'BARJAS').length;
  const defaultModalCount = activeDefaultCatalog.filter((r) => r.kategori === 'MODAL').length;
  const totalBarjasCount = defaultBarjasCount + schoolBarjasCount;
  const totalModalCount = defaultModalCount + schoolModalCount;
  const totalCatalogCount = activeDefaultCatalog.length + allSchoolRefs.length;
  const uploadedExcelCount = uploadedFileGroups.reduce((a, b) => a + b.itemCount, 0);
  const hasHiddenDefaults = Boolean(
    catalogPrefs?.hide_default_barjas ||
      catalogPrefs?.hide_default_modal ||
      (catalogPrefs?.hidden_default_ids && catalogPrefs.hidden_default_ids.length > 0)
  );

  const handleConfirmSingleRowDelete = async (item: RefRekeningBarang) => {
    setDeletingCatalog(true);
    setCatalogNotice(null);
    try {
      await onDeleteCatalogItem(item);
      setConfirmRowDeleteId(null);
      setCatalogNotice({
        type: 'ok',
        text: `Item "${item.nama_barang}" berhasil dihapus dari katalog.`,
      });
    } finally {
      setDeletingCatalog(false);
    }
  };

  const handleConfirmBulkClear = async () => {
    if (!confirmClearTarget) return;
    setDeletingCatalog(true);
    setCatalogNotice(null);
    const target = confirmClearTarget;
    try {
      await onClearCatalog(target);
      setConfirmClearTarget(null);
      setDeleteMenuOpen(false);
      const labelMap: Record<ClearCatalogTarget, string> = {
        BARJAS: 'Seluruh katalog Barang & Jasa berhasil dihapus.',
        MODAL: 'Seluruh katalog Belanja Modal berhasil dihapus.',
        UPLOADED_ONLY: 'Seluruh item katalog unggahan Excel berhasil dihapus.',
        ALL: 'Seluruh katalog Barang/Jasa dan Modal berhasil dikosongkan.',
        RESTORE_DEFAULTS: 'Katalog bawaan ARKAS berhasil dipulihkan.',
      };
      setCatalogNotice({ type: 'ok', text: labelMap[target] });
    } finally {
      setDeletingCatalog(false);
    }
  };

  return (
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Master Referensi ARKAS 4 & Katalog Standar Harga
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {kegiatanList.length} Kegiatan ARKAS 4
            {customKegiatanCount > 0
              ? ` (${[
                  manualKegiatanCount > 0 ? `${manualKegiatanCount} Manual` : '',
                  excelKegiatanCount > 0 ? `${excelKegiatanCount} Excel` : '',
                ]
                  .filter(Boolean)
                  .join(', ')})`
              : ''}{' '}
            · {totalBarjasCount.toLocaleString('id-ID')} Barang & Jasa ·{' '}
            {totalModalCount.toLocaleString('id-ID')} Belanja Modal ·{' '}
            {allSchoolRefs.length.toLocaleString('id-ID')} Item Sekolah/Excel
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('katalog')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'katalog'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Katalog ({totalCatalogCount.toLocaleString('id-ID')})
          </button>
          {role === 'bendahara' && (
            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'upload'
                  ? 'bg-white text-blue-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Unggah Excel (Barjas & Modal)</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('kegiatan')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'kegiatan'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kegiatan ({kegiatanList.length})
          </button>
          {role === 'bendahara' && (
            <button
              type="button"
              onClick={() => setActiveTab('custom')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'custom'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Input Satuan ({customRefs.length})
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: KATALOG TERPADU */}
      {activeTab === 'katalog' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={catQuery}
                onChange={(e) => setCatQuery(e.target.value)}
                placeholder="Cari cepat item berdasarkan nama barang, ID barang, atau kode rekening..."
                className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                {([
                  { id: 'ALL', label: 'Semua Sumber' },
                  { id: 'SCHOOL', label: `Unggahan Excel (${allSchoolRefs.length})` },
                  { id: 'DEFAULT', label: 'Bawaan ARKAS' },
                ] as const).map((src) => (
                  <button
                    type="button"
                    key={src.id}
                    onClick={() => setSourceFilter(src.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      sourceFilter === src.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {src.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                {(['ALL', 'BARJAS', 'MODAL'] as const).map((k) => (
                  <button
                    type="button"
                    key={k}
                    onClick={() => setKatFilter(k)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      katFilter === k
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {k === 'ALL' ? 'Semua' : k === 'BARJAS' ? 'Barang & Jasa' : 'Belanja Modal'}
                  </button>
                ))}
              </div>

              {role === 'bendahara' && (
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setDeleteMenuOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Katalog</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>

                    {deleteMenuOpen && (
                      <div className="absolute right-0 mt-1.5 w-72 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1.5 text-xs">
                        <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-500 border-b border-slate-100">
                          Kelola & Hapus Katalog
                        </div>
                        <button
                          type="button"
                          disabled={totalBarjasCount === 0}
                          onClick={() => {
                            setDeleteMenuOpen(false);
                            setConfirmClearTarget('BARJAS');
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-red-50 text-slate-800 hover:text-red-800 disabled:opacity-40 flex items-center justify-between"
                        >
                          <span>Hapus Katalog Barang & Jasa</span>
                          <span className="font-mono-num text-[11px] text-slate-500">
                            {totalBarjasCount.toLocaleString('id-ID')}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={totalModalCount === 0}
                          onClick={() => {
                            setDeleteMenuOpen(false);
                            setConfirmClearTarget('MODAL');
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-red-50 text-slate-800 hover:text-red-800 disabled:opacity-40 flex items-center justify-between"
                        >
                          <span>Hapus Katalog Belanja Modal</span>
                          <span className="font-mono-num text-[11px] text-slate-500">
                            {totalModalCount.toLocaleString('id-ID')}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={uploadedExcelCount === 0}
                          onClick={() => {
                            setDeleteMenuOpen(false);
                            setConfirmClearTarget('UPLOADED_ONLY');
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-red-50 text-slate-800 hover:text-red-800 disabled:opacity-40 flex items-center justify-between"
                        >
                          <span>Hapus Item Unggahan Excel</span>
                          <span className="font-mono-num text-[11px] text-slate-500">
                            {uploadedExcelCount.toLocaleString('id-ID')}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={totalCatalogCount === 0}
                          onClick={() => {
                            setDeleteMenuOpen(false);
                            setConfirmClearTarget('ALL');
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-red-50 text-red-700 font-medium disabled:opacity-40 border-t border-slate-100 mt-1 pt-2 flex items-center justify-between"
                        >
                          <span>Kosongkan Seluruh Katalog</span>
                          <span className="font-mono-num text-[11px]">
                            {totalCatalogCount.toLocaleString('id-ID')}
                          </span>
                        </button>
                        {hasHiddenDefaults && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteMenuOpen(false);
                              setConfirmClearTarget('RESTORE_DEFAULTS');
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-blue-50 text-blue-900 font-medium border-t border-slate-100 mt-1 pt-2 flex items-center gap-1.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Pulihkan Katalog Bawaan ARKAS</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('upload')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Unggah Excel</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {catalogNotice && (
            <div
              className={`px-4 py-2.5 text-xs border-b flex items-center justify-between gap-3 ${
                catalogNotice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{catalogNotice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setCatalogNotice(null)}
                className="text-[11px] underline hover:no-underline"
              >
                Tutup
              </button>
            </div>
          )}

          {hasHiddenDefaults && (
            <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                Sebagian atau seluruh katalog bawaan ARKAS sedang dihapus/disembunyikan (
                {catalogPrefs?.hide_default_barjas ? 'Barjas disembunyikan' : ''}
                {catalogPrefs?.hide_default_barjas && catalogPrefs?.hide_default_modal ? ', ' : ''}
                {catalogPrefs?.hide_default_modal ? 'Modal disembunyikan' : ''}
                {!catalogPrefs?.hide_default_barjas &&
                !catalogPrefs?.hide_default_modal &&
                catalogPrefs?.hidden_default_ids?.length
                  ? `${catalogPrefs.hidden_default_ids.length} item disembunyikan`
                  : ''}
                ).
              </span>
              {role === 'bendahara' && (
                <button
                  type="button"
                  onClick={() => setConfirmClearTarget('RESTORE_DEFAULTS')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Pulihkan Katalog Bawaan</span>
                </button>
              )}
            </div>
          )}

          <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">ID Barang</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Kategori</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Kode Rekening</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Nama Barang / Spesifikasi</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Satuan</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Harga Standar (Rp)</th>
                  {role === 'bendahara' && (
                    <th className="px-4 py-2.5 text-center font-semibold w-28">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {catalogResults.map((item) => {
                  const isConfirming = confirmRowDeleteId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-mono-num text-slate-500">
                        {item.id_barang}
                        {item.isCustom && (
                          <span className="ml-1.5 text-[10px] font-sans font-medium text-blue-800">
                            · Sekolah
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-slate-600">
                        {item.kategori === 'MODAL' ? 'Modal' : 'Barjas'}
                      </td>
                      <td className="px-4 py-2 font-mono-num text-blue-900">{item.kode_rekening}</td>
                      <td className="px-4 py-2">
                        <div className="font-medium text-slate-900">{item.nama_barang}</div>
                        <div className="text-[11px] text-slate-500">{item.nama_rekening_induk}</div>
                      </td>
                      <td className="px-4 py-2 text-slate-700">{item.satuan_default}</td>
                      <td className="px-4 py-2 text-right font-mono-num font-medium text-slate-900">
                        {formatRupiah(item.harga_satuan)}
                      </td>
                      {role === 'bendahara' && (
                        <td className="px-4 py-2 text-center">
                          {isConfirming ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingCatalog}
                                onClick={() => handleConfirmSingleRowDelete(item)}
                                className="px-2 py-0.5 text-[11px] font-medium text-white bg-red-700 rounded hover:bg-red-800 disabled:opacity-50"
                              >
                                Ya
                              </button>
                              <button
                                type="button"
                                disabled={deletingCatalog}
                                onClick={() => setConfirmRowDeleteId(null)}
                                className="px-2 py-0.5 text-[11px] font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRowDeleteId(item.id)}
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                              title="Hapus item ini dari katalog"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
                {catalogResults.length === 0 && (
                  <tr>
                    <td
                      colSpan={role === 'bendahara' ? 7 : 6}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      {sourceFilter === 'SCHOOL' && allSchoolRefs.length === 0
                        ? 'Belum ada item unggahan Excel. Klik tab "Unggah Excel (Barjas & Modal)" untuk mengimpor katalog dari file .xlsx.'
                        : totalCatalogCount === 0
                        ? 'Katalog kosong. Anda dapat mengunggah katalog baru dari Excel atau memulihkan katalog bawaan ARKAS.'
                        : 'Tidak ada item yang cocok dengan pencarian Anda.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
            Menampilkan {catalogResults.length} hasil teratas. Ketik kata kunci lebih spesifik untuk menyaring seluruh katalog.
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Bulk Delete / Restore */}
      {confirmClearTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  confirmClearTarget === 'RESTORE_DEFAULTS'
                    ? 'bg-blue-50 text-blue-900'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {confirmClearTarget === 'RESTORE_DEFAULTS' ? (
                  <RotateCcw className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {confirmClearTarget === 'BARJAS' && 'Hapus Semua Katalog Barang & Jasa?'}
                  {confirmClearTarget === 'MODAL' && 'Hapus Semua Katalog Belanja Modal?'}
                  {confirmClearTarget === 'UPLOADED_ONLY' && 'Hapus Semua Item Unggahan Excel?'}
                  {confirmClearTarget === 'ALL' && 'Kosongkan Seluruh Katalog Barang/Jasa & Modal?'}
                  {confirmClearTarget === 'RESTORE_DEFAULTS' && 'Pulihkan Katalog Bawaan ARKAS?'}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {confirmClearTarget === 'BARJAS' &&
                    `Tindakan ini menghapus ${schoolBarjasCount.toLocaleString('id-ID')} item Barang & Jasa dari unggahan Excel/manual serta menyembunyikan ${defaultBarjasCount.toLocaleString('id-ID')} item Barjas bawaan ARKAS. Rincian yang sudah masuk di Kertas Kerja RKAS tetap aman.`}
                  {confirmClearTarget === 'MODAL' &&
                    `Tindakan ini menghapus ${schoolModalCount.toLocaleString('id-ID')} item Belanja Modal dari unggahan Excel/manual serta menyembunyikan ${defaultModalCount.toLocaleString('id-ID')} item Modal bawaan ARKAS. Rincian yang sudah masuk di Kertas Kerja RKAS tetap aman.`}
                  {confirmClearTarget === 'UPLOADED_ONLY' &&
                    `Seluruh ${uploadedExcelCount.toLocaleString('id-ID')} item hasil unggahan Excel akan dihapus permanen dari katalog sekolah.`}
                  {confirmClearTarget === 'ALL' &&
                    `Seluruh ${allSchoolRefs.length.toLocaleString('id-ID')} item unggahan Excel/manual akan dihapus dan katalog bawaan ARKAS disembunyikan sehingga Anda bisa memulai katalog bersih dari file Excel baru.`}
                  {confirmClearTarget === 'RESTORE_DEFAULTS' &&
                    'Seluruh 9.295 item standar harga bawaan ARKAS 4 (Barang/Jasa & Belanja Modal) akan ditampilkan kembali di katalog dan pemilihan item RKAS.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={deletingCatalog}
                onClick={() => setConfirmClearTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingCatalog}
                onClick={handleConfirmBulkClear}
                className={`px-4 py-2 text-xs font-medium text-white rounded-lg disabled:opacity-50 ${
                  confirmClearTarget === 'RESTORE_DEFAULTS'
                    ? 'bg-blue-900 hover:bg-blue-800'
                    : 'bg-red-700 hover:bg-red-800'
                }`}
              >
                {deletingCatalog
                  ? 'Memproses...'
                  : confirmClearTarget === 'RESTORE_DEFAULTS'
                  ? 'Ya, Pulihkan'
                  : 'Ya, Hapus Katalog'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: UNGGAH EXCEL BARJAS & MODAL */}
      {activeTab === 'upload' && role === 'bendahara' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Unggah Daftar Barang/Jasa & Belanja Modal dari File Excel
                </h3>
                <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
                  Unggah berkas <span className="font-mono-num">.xlsx</span> atau <span className="font-mono-num">.csv</span> berisi katalog Standar Satuan Harga (SSH) Barang/Jasa dan Belanja Modal. Sistem mendeteksi nama kolom secara otomatis dan langsung menghubungkannya ke pencarian pada Kertas Kerja RKAS.
                </p>
              </div>

              <button
                type="button"
                onClick={downloadCatalogTemplateExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Template Excel (.xlsx)</span>
              </button>
            </div>

            {uploadNotice && (
              <div
                className={`px-4 py-3 text-xs rounded-lg border flex items-center gap-2 ${
                  uploadNotice.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {uploadNotice.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                <span>{uploadNotice.text}</span>
              </div>
            )}

            {/* File Picker Area */}
            <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-900 shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    {selectedFileName
                      ? `Berkas dipilih: ${selectedFileName}`
                      : 'Pilih File Excel (.xlsx) atau CSV Daftar Barang/Jasa & Modal'}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Mendukung multi-sheet (misal Sheet Barang & Jasa dan Sheet Belanja Modal dalam satu file).
                  </div>
                </div>
              </div>

              <div>
                <input
                  ref={excelInputRef}
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={handleExcelFileSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={parsingFile}
                  onClick={() => excelInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  <span>{parsingFile ? 'Membaca Berkas...' : 'Pilih File Excel'}</span>
                </button>
              </div>
            </div>

            {/* Mapping & Preview Section */}
            {currentSheet && (
              <div className="space-y-4 pt-2 border-t border-slate-200">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Sheet Excel yang Dipilih ({parsedSheets.length} sheet ditemukan)
                    </label>
                    <select
                      value={activeSheetIdx}
                      onChange={(e) => handleChangeSheet(Number(e.target.value))}
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      {parsedSheets.map((s, idx) => (
                        <option key={s.sheetName} value={idx}>
                          {s.sheetName} ({s.rows.length} baris)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kategori Item pada Sheet Ini
                    </label>
                    <select
                      value={catImportMode}
                      onChange={(e) => setCatImportMode(e.target.value as CategoryImportMode)}
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="AUTO">Deteksi Otomatis (Kolom / Awalan 5.1 vs 5.2)</option>
                      <option value="BARJAS">Tetapkan Semua: Barang & Jasa (BARJAS)</option>
                      <option value="MODAL">Tetapkan Semua: Belanja Modal (MODAL)</option>
                    </select>
                  </div>

                  <div className="flex items-end pb-1">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={replaceExisting}
                        onChange={(e) => setReplaceExisting(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Gantikan unggahan Excel sebelumnya untuk kategori ini</span>
                    </label>
                  </div>
                </div>

                {/* Column Mapping Grid */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                  <div className="text-xs font-semibold text-slate-900">
                    Pemetaan Kolom Excel
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                    {([
                      { key: 'nama_barang', label: 'Nama Barang *' },
                      { key: 'kode_rekening', label: 'Kode Rekening' },
                      { key: 'satuan_default', label: 'Satuan' },
                      { key: 'harga_satuan', label: 'Harga Satuan' },
                      { key: 'id_barang', label: 'ID Barang' },
                      { key: 'nama_rekening_induk', label: 'Nama Rekening' },
                      { key: 'kategori', label: 'Kolom Kategori' },
                    ] as const).map((field) => (
                      <div key={field.key}>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          {field.label}
                        </label>
                        <select
                          value={mapping[field.key]}
                          onChange={(e) =>
                            setMapping({
                              ...mapping,
                              [field.key]: Number(e.target.value),
                            })
                          }
                          className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          <option value={-1}>— Abaikan —</option>
                          {currentSheet.headers.map((h, i) => (
                            <option key={i} value={i}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Preview Table */}
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">
                      Pratinjau Data Terbaca (10 baris pertama dari {previewParsed.items.length.toLocaleString('id-ID')} item valid)
                    </span>
                    {previewParsed.skipped > 0 && (
                      <span className="text-amber-700">
                        {previewParsed.skipped} baris kosong/tanpa nama barang dilewati
                      </span>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-left">Kategori</th>
                          <th className="px-3 py-2 text-left">ID Barang</th>
                          <th className="px-3 py-2 text-left">Kode Rekening</th>
                          <th className="px-3 py-2 text-left">Nama Barang / Spesifikasi</th>
                          <th className="px-3 py-2 text-left">Satuan</th>
                          <th className="px-3 py-2 text-right">Harga (Rp)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewParsed.items.slice(0, 10).map((it, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-1.5 font-medium text-slate-700">{it.kategori}</td>
                            <td className="px-3 py-1.5 font-mono-num text-slate-500">{it.id_barang}</td>
                            <td className="px-3 py-1.5 font-mono-num text-blue-900">{it.kode_rekening}</td>
                            <td className="px-3 py-1.5 text-slate-900">{it.nama_barang}</td>
                            <td className="px-3 py-1.5 text-slate-700">{it.satuan_default}</td>
                            <td className="px-3 py-1.5 text-right font-mono-num text-slate-900">
                              {formatRupiah(it.harga_satuan)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setParsedSheets([]);
                      setSelectedFileName('');
                    }}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Batalkan
                  </button>

                  {parsedSheets.length > 1 && (
                    <button
                      type="button"
                      disabled={importingExcel}
                      onClick={handleImportAllSheets}
                      className="px-4 py-2 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-50"
                    >
                      {importingExcel
                        ? 'Mengimpor Semua Sheet...'
                        : `Impor Semua ${parsedSheets.length} Sheet Sekaligus`}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={importingExcel || previewParsed.items.length === 0}
                    onClick={handleCommitExcelImport}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {importingExcel
                        ? 'Menyimpan ke Database...'
                        : `Impor ${previewParsed.items.length.toLocaleString('id-ID')} Item Sheet Ini`}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Uploaded Excel Batches History */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Daftar Berkas Excel Terunggah di Katalog Sekolah
              </h3>
              <span className="text-xs text-slate-500">
                Total {uploadedFileGroups.reduce((a, b) => a + b.itemCount, 0).toLocaleString('id-ID')} item aktif dari Excel
              </span>
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Nama Berkas / Sheet</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Kategori</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Jumlah Item</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {uploadedFileGroups.map((grp) => (
                  <tr key={grp.key} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{grp.fileName}</td>
                    <td className="px-4 py-2.5 text-slate-600">{grp.kategori}</td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900">
                      {grp.itemCount.toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => onDeleteUploadedBatch(grp.chunkIds)}
                        className="p-1.5 text-red-700 hover:bg-red-50 rounded"
                        title="Hapus daftar dari berkas ini"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {uploadedFileGroups.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      Belum ada berkas Excel yang diunggah. Gunakan area unggah di atas untuk memasukkan daftar Barang/Jasa dan Modal dari file Excel sekolah Anda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: KEGIATAN ARKAS 4 */}
      {activeTab === 'kegiatan' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
                <select
                  value={snpFilter}
                  onChange={(e) => setSnpFilter(e.target.value)}
                  className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
                >
                  <option value="ALL">Semua SNP ({kegSnpOptions.length} Standar)</option>
                  {kegSnpOptions.map((s) => (
                    <option key={s.kode} value={s.kode}>
                      {s.kode} {s.nama}
                    </option>
                  ))}
                </select>
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={kegQuery}
                    onChange={(e) => setKegQuery(e.target.value)}
                    placeholder="Cari kode kegiatan, komponen BOSP, atau uraian..."
                    className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(manualKegiatanCount > 0 || excelKegiatanCount > 0) && (
                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                    {([
                      { id: 'ALL', label: 'Semua', show: true },
                      { id: 'MANUAL', label: `Manual (${manualKegiatanCount})`, show: manualKegiatanCount > 0 },
                      { id: 'EXCEL', label: `Excel (${excelKegiatanCount})`, show: excelKegiatanCount > 0 },
                      { id: 'DEFAULT', label: 'Bawaan', show: true },
                    ] as const)
                      .filter((s) => s.show)
                      .map((src) => (
                        <button
                          type="button"
                          key={src.id}
                          onClick={() => setKegSourceFilter(src.id)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                            kegSourceFilter === src.id
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {src.label}
                        </button>
                      ))}
                  </div>
                )}

                {role === 'bendahara' && (
                  <>
                    <input
                      ref={kegExcelInputRef}
                      type="file"
                      accept=".xlsx,.csv"
                      onChange={handleKegExcelSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => downloadKegiatanTemplateExcel(kegiatanList)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh Template (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      disabled={parsingKegFile}
                      onClick={() => kegExcelInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{parsingKegFile ? 'Membaca Excel...' : 'Upload Excel Kegiatan'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={openAddKegiatanModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Kegiatan</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {kegNotice && (
              <div
                className={`px-4 py-2.5 text-xs border-b flex items-center justify-between gap-3 ${
                  kegNotice.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  {kegNotice.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  <span>{kegNotice.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setKegNotice(null)}
                  className="text-[11px] underline hover:no-underline shrink-0"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* Preview & Column Mapping Panel when Excel is selected */}
            {currentKegSheet && role === 'bendahara' && (
              <div className="p-5 bg-blue-50/40 border-b border-slate-200 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Pratinjau Pembaruan Kegiatan dari Excel: {kegFileName}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Periksa pemetaan kolom dan pilih cara pembaruan sebelum disimpan ke Google Sheets. Kolom SNP, Komponen, dan Kode Guna otomatis diturunkan dari Kode Kegiatan apabila tidak tersedia di Excel.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Sheet Excel ({kegParsedSheets.length} sheet)
                    </label>
                    <select
                      value={kegActiveSheetIdx}
                      onChange={(e) => handleChangeKegSheet(Number(e.target.value))}
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      {kegParsedSheets.map((s, idx) => (
                        <option key={s.sheetName} value={idx}>
                          {s.sheetName} ({s.rows.length} baris)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Mode Pembaruan Kegiatan
                    </label>
                    <select
                      value={kegImportMode}
                      onChange={(e) => setKegImportMode(e.target.value as KegiatanImportMode)}
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="MERGE">Perbarui &amp; Tambah ke Bawaan (Cocokkan Kode Kegiatan)</option>
                      <option value="REPLACE_ALL">Gantikan Seluruh Daftar Kegiatan Bawaan</option>
                    </select>
                  </div>

                  {kegImportMode === 'MERGE' && uploadedKegiatanGroups.length > 0 && (
                    <div className="flex items-end pb-2">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={kegReplacePrev}
                          onChange={(e) => setKegReplacePrev(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>Gantikan unggahan Excel kegiatan sebelumnya</span>
                      </label>
                    </div>
                  )}
                </div>

                {/* Column Mapping Grid */}
                <div className="p-3.5 bg-white border border-slate-200 rounded-lg space-y-2.5">
                  <div className="text-xs font-semibold text-slate-900">
                    Pemetaan Kolom Referensi Kegiatan
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                    {([
                      { key: 'kode_kegiatan', label: 'Kode Kegiatan *' },
                      { key: 'uraian_kegiatan', label: 'Uraian Kegiatan *' },
                      { key: 'kode_program_snp', label: 'Kode SNP' },
                      { key: 'nama_snp', label: 'Nama SNP' },
                      { key: 'kode_komponen', label: 'Kode Komponen' },
                      { key: 'nama_komponen', label: 'Nama Komponen' },
                      { key: 'kode_penggunaan', label: 'Kode Guna' },
                    ] as const).map((field) => (
                      <div key={field.key}>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          {field.label}
                        </label>
                        <select
                          value={kegMapping[field.key]}
                          onChange={(e) =>
                            setKegMapping({
                              ...kegMapping,
                              [field.key]: Number(e.target.value),
                            })
                          }
                          className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          <option value={-1}>
                            {field.key === 'kode_kegiatan' || field.key === 'uraian_kegiatan'
                              ? '— Wajib Dipilih —'
                              : '— Otomatis —'}
                          </option>
                          {currentKegSheet.headers.map((h, i) => (
                            <option key={i} value={i}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Preview Table */}
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">
                      Pratinjau 10 baris pertama dari {kegPreviewParsed.items.length.toLocaleString('id-ID')} kegiatan valid
                    </span>
                    <div className="flex items-center gap-3">
                      {kegPreviewParsed.duplicatesMerged > 0 && (
                        <span className="text-slate-600">
                          {kegPreviewParsed.duplicatesMerged} kode duplikat digabung
                        </span>
                      )}
                      {kegPreviewParsed.skipped > 0 && (
                        <span className="text-amber-700">
                          {kegPreviewParsed.skipped} baris tanpa kode/uraian dilewati
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-left">SNP</th>
                          <th className="px-3 py-2 text-left">Komponen</th>
                          <th className="px-3 py-2 text-left">Kode Kegiatan</th>
                          <th className="px-3 py-2 text-center">Kode Guna</th>
                          <th className="px-3 py-2 text-left">Uraian Kegiatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {kegPreviewParsed.items.slice(0, 10).map((it, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-1.5 font-mono-num text-slate-700">{it.kode_program_snp}</td>
                            <td className="px-3 py-1.5 text-slate-600">
                              <span className="font-mono-num text-slate-800 mr-1">{it.kode_komponen}</span>
                              {it.nama_komponen}
                            </td>
                            <td className="px-3 py-1.5 font-mono-num font-semibold text-blue-900">
                              {it.kode_kegiatan}
                            </td>
                            <td className="px-3 py-1.5 text-center font-mono-num text-slate-700">
                              {it.kode_penggunaan}
                            </td>
                            <td className="px-3 py-1.5 text-slate-900">{it.uraian_kegiatan}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setKegParsedSheets([]);
                      setKegFileName('');
                    }}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    Batalkan
                  </button>
                  <button
                    type="button"
                    disabled={importingKegExcel || kegPreviewParsed.items.length === 0}
                    onClick={handleCommitKegiatanImport}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {importingKegExcel
                        ? 'Menyimpan ke Google Sheets...'
                        : `Simpan & Perbarui ${kegPreviewParsed.items.length.toLocaleString('id-ID')} Kegiatan`}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Uploaded Excel Kegiatan History Strip */}
            {uploadedKegiatanGroups.length > 0 && (
              <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-3 text-slate-700">
                  <span className="font-semibold text-slate-900">Pembaruan Excel Aktif:</span>
                  {uploadedKegiatanGroups.map((grp) => (
                    <span
                      key={grp.key}
                      className="inline-flex items-center gap-2 px-2.5 py-1 bg-white border border-slate-200 rounded-md"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                      <span className="font-medium text-slate-900">{grp.fileName}</span>
                      <span className="font-mono-num text-slate-500">
                        ({grp.itemCount} · {grp.mode === 'REPLACE_ALL' ? 'Ganti Semua' : 'Gabung/Update'})
                      </span>
                      {role === 'bendahara' && (
                        <button
                          type="button"
                          onClick={() => onDeleteKegiatanBatch(grp.chunkIds)}
                          title="Hapus unggahan Excel kegiatan ini"
                          className="text-slate-400 hover:text-red-700 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>

                {role === 'bendahara' && (
                  <div className="flex items-center gap-2">
                    {confirmRestoreKeg ? (
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-[11px] text-red-700 font-medium">
                          Hapus semua pembaruan Excel &amp; pulihkan bawaan?
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await onClearUploadedKegiatan();
                            setConfirmRestoreKeg(false);
                            setKegSourceFilter('ALL');
                            setKegNotice({
                              type: 'ok',
                              text: 'Referensi kegiatan berhasil dipulihkan ke daftar bawaan ARKAS 4.',
                            });
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium text-white bg-red-700 rounded hover:bg-red-800 whitespace-nowrap"
                        >
                          Ya, Pulihkan
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRestoreKeg(false)}
                          className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRestoreKeg(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Pulihkan Bawaan</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">SNP</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Komponen (4 Digit)</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Kode Kegiatan</th>
                    <th className="px-4 py-2.5 text-center font-semibold">Kode Guna</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Uraian Kegiatan ARKAS 4</th>
                    {role === 'bendahara' && (
                      <th className="px-4 py-2.5 text-center font-semibold w-28">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredKegiatan.map((k) => {
                    const isManual = k.sourceType === 'manual';
                    const isExcel = Boolean(k.isCustom && !isManual);
                    const isConfirmingDel = confirmDeleteKegId === k.id;
                    return (
                      <tr key={`${k.id}_${k.kode_kegiatan}`} className="hover:bg-slate-50">
                        <td className="px-4 py-2 font-mono-num text-slate-700">{k.kode_program_snp}</td>
                        <td className="px-4 py-2 text-slate-600">
                          <span className="font-mono-num text-slate-800 mr-1.5">{k.kode_komponen}</span>
                          {k.nama_komponen}
                        </td>
                        <td className="px-4 py-2 font-mono-num font-semibold text-blue-900 whitespace-nowrap">
                          {k.kode_kegiatan}
                          {isManual && (
                            <span className="ml-1.5 text-[10px] font-sans font-medium text-blue-700">
                              · Manual
                            </span>
                          )}
                          {isExcel && (
                            <span className="ml-1.5 text-[10px] font-sans font-medium text-emerald-700">
                              · Excel
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-center font-mono-num text-slate-700">
                          {k.kode_penggunaan}
                        </td>
                        <td className="px-4 py-2 font-medium text-slate-900">{k.uraian_kegiatan}</td>
                        {role === 'bendahara' && (
                          <td className="px-4 py-2 text-center whitespace-nowrap">
                            {isConfirmingDel ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={deletingKeg}
                                  onClick={() => handleConfirmDeleteManualKegiatan(k)}
                                  className="px-2 py-0.5 text-[11px] font-medium text-white bg-red-700 rounded hover:bg-red-800 disabled:opacity-50"
                                >
                                  Ya
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingKeg}
                                  onClick={() => setConfirmDeleteKegId(null)}
                                  className="px-2 py-0.5 text-[11px] font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditKegiatanModal(k)}
                                  title="Ubah kegiatan ini"
                                  className="p-1.5 text-slate-400 hover:text-blue-900 hover:bg-blue-50 rounded transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {isManual && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKegId(k.id)}
                                    title="Hapus kegiatan manual ini"
                                    className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {filteredKegiatan.length === 0 && (
                    <tr>
                      <td
                        colSpan={role === 'bendahara' ? 6 : 5}
                        className="px-4 py-10 text-center text-slate-500 space-y-3"
                      >
                        <div>Tidak ada kegiatan yang cocok dengan filter atau pencarian Anda.</div>
                        {role === 'bendahara' && (
                          <button
                            type="button"
                            onClick={openAddKegiatanModal}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Tambah Kegiatan Baru</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Modal Tambah / Edit Kegiatan */}
          {kegModalOpen && role === 'bendahara' && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="modal-kegiatan-title"
            >
              <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full overflow-hidden shadow-xl">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                  <div>
                    <h3 id="modal-kegiatan-title" className="text-sm font-semibold text-slate-900">
                      {editingKeg ? 'Edit Referensi Kegiatan' : 'Tambah Referensi Kegiatan Baru'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Kegiatan baru langsung tersimpan ke Google Sheets dan tersedia saat menyusun Kertas Kerja RKAS.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setKegModalOpen(false)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                    title="Tutup"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSubmitManualKegiatan} className="p-6 space-y-4">
                  {kegModalError && (
                    <div className="px-3.5 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                      {kegModalError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Standar Nasional Pendidikan (SNP)
                      </label>
                      <select
                        value={formSnpKode}
                        onChange={(e) => {
                          const nextSnp = e.target.value;
                          setFormSnpKode(nextSnp);
                          if (!formKodeManuallyEdited && nextSnp !== 'CUSTOM') {
                            const komp =
                              formKomponenKode === 'CUSTOM'
                                ? formCustomKompKode || '05'
                                : formKomponenKode;
                            setFormKodeKegiatan(suggestNextKodeForPrefix(nextSnp, komp));
                          }
                        }}
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
                      >
                        {kegSnpOptions.map((s) => (
                          <option key={s.kode} value={s.kode}>
                            {s.kode} {s.nama}
                          </option>
                        ))}
                        <option value="CUSTOM">+ Kode SNP Kustom Lainnya...</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Komponen BOSP / Kode Penggunaan
                      </label>
                      <select
                        value={formKomponenKode}
                        onChange={(e) => {
                          const nextKomp = e.target.value;
                          setFormKomponenKode(nextKomp);
                          if (!formKodeManuallyEdited && nextKomp !== 'CUSTOM') {
                            const snp =
                              formSnpKode === 'CUSTOM' ? formCustomSnpKode || '03.' : formSnpKode;
                            setFormKodeKegiatan(suggestNextKodeForPrefix(snp, nextKomp));
                          }
                        }}
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
                      >
                        {KOMPONEN_BOSP_LIST.map((k) => (
                          <option key={k.kode} value={k.kode}>
                            {k.kode}. {k.nama}
                          </option>
                        ))}
                        <option value="CUSTOM">+ Komponen BOSP Kustom...</option>
                      </select>
                    </div>
                  </div>

                  {formSnpKode === 'CUSTOM' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Kode SNP (2 digit)
                        </label>
                        <input
                          type="text"
                          value={formCustomSnpKode}
                          onChange={(e) => {
                            setFormCustomSnpKode(e.target.value);
                            if (!formKodeManuallyEdited) {
                              const komp =
                                formKomponenKode === 'CUSTOM'
                                  ? formCustomKompKode || '05'
                                  : formKomponenKode;
                              setFormKodeKegiatan(suggestNextKodeForPrefix(e.target.value, komp));
                            }
                          }}
                          placeholder="09."
                          className="w-full h-8 px-2.5 text-xs font-mono-num bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Nama Standar Nasional (SNP) *
                        </label>
                        <input
                          type="text"
                          required
                          value={formCustomSnpNama}
                          onChange={(e) => setFormCustomSnpNama(e.target.value)}
                          placeholder="Misal: Pengembangan Program Inovasi Sekolah"
                          className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>
                  )}

                  {formKomponenKode === 'CUSTOM' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Kode Guna (2 digit)
                        </label>
                        <input
                          type="text"
                          value={formCustomKompKode}
                          onChange={(e) => {
                            setFormCustomKompKode(e.target.value);
                            if (!formKodeManuallyEdited) {
                              const snp =
                                formSnpKode === 'CUSTOM'
                                  ? formCustomSnpKode || '03.'
                                  : formSnpKode;
                              setFormKodeKegiatan(suggestNextKodeForPrefix(snp, e.target.value));
                            }
                          }}
                          placeholder="13"
                          className="w-full h-8 px-2.5 text-xs font-mono-num bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Nama Komponen BOSP *
                        </label>
                        <input
                          type="text"
                          required
                          value={formCustomKompNama}
                          onChange={(e) => setFormCustomKompNama(e.target.value)}
                          placeholder="Misal: Program Khusus Satuan Pendidikan"
                          className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-700">
                        Kode Kegiatan ARKAS *
                      </label>
                      {!editingKeg && formKodeManuallyEdited && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormKodeManuallyEdited(false);
                            setFormKodeKegiatan(
                              suggestNextKodeForPrefix(
                                resolvedModalSnp.kode,
                                resolvedModalKomp.kodePenggunaan
                              )
                            );
                          }}
                          className="text-[11px] text-blue-900 hover:underline"
                        >
                          Sarankan nomor urut otomatis
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      required
                      value={formKodeKegiatan}
                      onChange={(e) => {
                        setFormKodeManuallyEdited(true);
                        setFormKodeKegiatan(e.target.value);
                      }}
                      placeholder="Contoh: 03.03.22."
                      className="w-full h-9 px-3 text-xs font-mono-num font-semibold text-blue-900 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                    />
                    <div className="mt-1.5 text-[11px] text-slate-500">
                      Hirarki: <span className="font-mono-num text-slate-700">{resolvedModalSnp.kode}</span>{' '}
                      {resolvedModalSnp.nama} ·{' '}
                      <span className="font-mono-num text-slate-700">
                        {resolvedModalKomp.kodeKomponen}
                      </span>{' '}
                      {resolvedModalKomp.nama}
                    </div>
                  </div>

                  {existingDuplicateMatch && (
                    <div className="px-3.5 py-2.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg leading-relaxed">
                      Kode <span className="font-mono-num font-semibold">{existingDuplicateMatch.kode_kegiatan}</span> sudah terdaftar ({existingDuplicateMatch.uraian_kegiatan}). Menyimpan formulir ini akan memperbarui uraian kegiatan untuk kode tersebut.
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Uraian Kegiatan *
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={formUraianKegiatan}
                      onChange={(e) => setFormUraianKegiatan(e.target.value)}
                      placeholder="Misal: Penyelenggaraan Kegiatan Festival Literasi dan Numerasi Tingkat Sekolah"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900 resize-y"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      disabled={savingManualKeg}
                      onClick={() => setKegModalOpen(false)}
                      className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingManualKeg}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {savingManualKeg
                          ? 'Menyimpan...'
                          : editingKeg
                          ? 'Simpan Perubahan Kegiatan'
                          : 'Simpan Kegiatan ke Referensi'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: INPUT SATUAN MANUAL */}
      {activeTab === 'custom' && role === 'bendahara' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleAddCustom}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <h3 className="text-sm font-semibold text-slate-900">
              Tambah Item Standar Harga Baru (Satuan)
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kategori</label>
              <select
                value={refType}
                onChange={(e) => setRefType(e.target.value as 'BARJAS' | 'MODAL')}
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="BARJAS">Belanja Barang & Jasa (5.1)</option>
                <option value="MODAL">Belanja Modal (5.2)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kode Rekening</label>
              <input
                type="text"
                required
                value={kodeRekening}
                onChange={(e) => setKodeRekening(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono-num border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Rekening Induk</label>
              <input
                type="text"
                required
                value={namaRekening}
                onChange={(e) => setNamaRekening(e.target.value)}
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Barang / Jasa</label>
              <input
                type="text"
                required
                value={namaBarang}
                onChange={(e) => setNamaBarang(e.target.value)}
                placeholder="Misal: Kertas Sertifikat Linen A4"
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Satuan</label>
                <input
                  type="text"
                  required
                  value={satuan}
                  onChange={(e) => setSatuan(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Harga Standar (Rp)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={harga}
                  onChange={(e) => setHarga(Number(e.target.value) || 0)}
                  className="w-full h-9 px-3 text-xs font-mono-num border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan ke Katalog Sekolah'}</span>
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Daftar Item Input Manual
              </h3>
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Kode Rekening</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Nama Barang / Jasa</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Satuan</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Harga</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customRefs.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono-num text-blue-900">{c.kode_rekening}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{c.nama_barang}</td>
                    <td className="px-4 py-2.5 text-slate-700">{c.satuan_default}</td>
                    <td className="px-4 py-2.5 text-right font-mono-num">
                      {formatRupiah(c.harga_satuan)}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => onDeleteCustomRef(c.id)}
                        className="p-1.5 text-red-700 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {customRefs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Belum ada item input manual satuan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
