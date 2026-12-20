import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  clearAccessToken,
  initAuth,
  signInWithGoogle as firebaseSignInWithGoogle,
  signOutAccount as firebaseSignOutAccount,
} from '../firebase';
import {
  CatalogChunkRecord,
  createRkasSpreadsheet,
  extractSpreadsheetId,
  getSpreadsheetUrl,
  KegiatanChunkRecord,
  loadAllFromSpreadsheet,
  MAX_IMPORT_ROWS,
  RaporSpreadsheetData,
  serializeBudgetItemRow,
  serializeCatalogChunks,
  serializeCustomRefRow,
  serializeHonorRow,
  serializeKegiatanChunks,
  serializeSchoolRow,
  serializeUlanganRow,
  SheetsApiError,
  TAB_NAMES,
  writeTabRows,
} from '../services/sheetsDb';
import {
  BackupPayload,
  BudgetItem,
  HonorEntry,
  HonorKelompok,
  RefKegiatan,
  RefRekeningBarang,
  SchoolProfile,
  UlanganEntry,
  UserProfile,
  UserRole,
} from '../types/rkas';
import { REF_KEGIATAN_LIST } from '../data/refKegiatan';
import { normalizeKodeKegiatan } from '../utils/importKegiatanExcel';
import { matchesAnalysisCategory } from '../utils/rkasAnalysis';
import {
  createDefaultSchoolProfile,
  createEmptyMonths,
  createStarterBudgetItems,
  recalcBudgetItem,
} from '../utils/rkasMath';

const MANUAL_KEGIATAN_CHUNK_ID = 'keg_manual_school';
const EMPTY_RAPOR: RaporSpreadsheetData = {
  meta: null,
  keseluruhan: [],
  prioritas: [],
  rkjpRows: [],
  rktRows: [],
};

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function getStoredSheetId(uid: string): string | null {
  try {
    return localStorage.getItem(`rkas_sheet_id_${uid}`) || null;
  } catch {
    return null;
  }
}

function setStoredSheetId(uid: string, sheetId: string | null): void {
  try {
    if (sheetId) {
      localStorage.setItem(`rkas_sheet_id_${uid}`, sheetId);
    } else {
      localStorage.removeItem(`rkas_sheet_id_${uid}`);
    }
  } catch {
    // Ignore storage errors
  }
}

export function useRkasStore() {
  const [authReady, setAuthReady] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [activeRoleView, setActiveRoleView] = useState<UserRole>('bendahara');

  const [spreadsheetId, setSpreadsheetId] = useState<string | null>(null);
  const [spreadsheetTitle, setSpreadsheetTitle] = useState<string>('');
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [authExpired, setAuthExpired] = useState(false);

  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [items, setItems] = useState<BudgetItem[]>([]);
  const [honorEntries, setHonorEntries] = useState<HonorEntry[]>([]);
  const [ulanganEntries, setUlanganEntries] = useState<UlanganEntry[]>([]);
  const [customRefs, setCustomRefs] = useState<RefRekeningBarang[]>([]);
  const [catalogChunks, setCatalogChunks] = useState<CatalogChunkRecord[]>([]);
  const [kegiatanChunks, setKegiatanChunks] = useState<KegiatanChunkRecord[]>([]);
  const [raporInitialData, setRaporInitialData] = useState<RaporSpreadsheetData>(EMPTY_RAPOR);

  const [loadingData, setLoadingData] = useState(false);
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [schoolReadyState, setSchoolReadyState] = useState<
    'disconnected' | 'checking' | 'needs_setup' | 'ready'
  >('disconnected');

  const latestSchoolRef = useRef<SchoolProfile | null>(null);
  const latestItemsRef = useRef<BudgetItem[]>([]);
  const latestHonorRef = useRef<HonorEntry[]>([]);
  const latestUlanganRef = useRef<UlanganEntry[]>([]);
  const latestCustomRefsRef = useRef<RefRekeningBarang[]>([]);
  const latestCatalogChunksRef = useRef<CatalogChunkRecord[]>([]);
  const latestKegiatanChunksRef = useRef<KegiatanChunkRecord[]>([]);
  const latestTokenRef = useRef<string | null>(null);
  const latestSheetIdRef = useRef<string | null>(null);

  const dirtyTabsRef = useRef<Set<keyof typeof TAB_NAMES>>(new Set());
  const debounceTimersRef = useRef<Map<keyof typeof TAB_NAMES, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  latestSchoolRef.current = school;
  latestItemsRef.current = items;
  latestHonorRef.current = honorEntries;
  latestUlanganRef.current = ulanganEntries;
  latestCustomRefsRef.current = customRefs;
  latestCatalogChunksRef.current = catalogChunks;
  latestKegiatanChunksRef.current = kegiatanChunks;
  latestTokenRef.current = accessToken;
  latestSheetIdRef.current = spreadsheetId;

  const clearAllTimers = useCallback(() => {
    for (const t of debounceTimersRef.current.values()) clearTimeout(t);
    debounceTimersRef.current.clear();
  }, []);

  const resetAllData = useCallback(() => {
    clearAllTimers();
    dirtyTabsRef.current.clear();
    latestSchoolRef.current = null;
    latestItemsRef.current = [];
    latestHonorRef.current = [];
    latestUlanganRef.current = [];
    latestCustomRefsRef.current = [];
    latestCatalogChunksRef.current = [];
    latestKegiatanChunksRef.current = [];
    setHasUnsavedChanges(false);
    setLastSavedAt(null);
    setUserProfile(null);
    setSchool(null);
    setItems([]);
    setHonorEntries([]);
    setUlanganEntries([]);
    setCustomRefs([]);
    setCatalogChunks([]);
    setKegiatanChunks([]);
    setRaporInitialData(EMPTY_RAPOR);
    setSpreadsheetId(null);
    setSpreadsheetTitle('');
    setSheetError(null);
    setSchoolReadyState('disconnected');
  }, [clearAllTimers]);

  const handleSheetsError = useCallback((err: unknown, fallbackMessage: string): string => {
    if (err instanceof SheetsApiError && err.status === 401) {
      clearAccessToken();
      setAccessToken(null);
      setAuthExpired(true);
      setNeedsAuth(true);
      const msg = 'Sesi akses Google Sheets telah berakhir. Silakan masuk kembali dengan Google.';
      setSheetError(msg);
      return msg;
    }
    const msg = err instanceof Error ? err.message : fallbackMessage;
    setSheetError(msg);
    return msg;
  }, []);

  const flushTab = useCallback(
    async (tabKey: keyof typeof TAB_NAMES): Promise<void> => {
      const token = latestTokenRef.current;
      const sheetId = latestSheetIdRef.current;
      const currentSchool = latestSchoolRef.current;
      if (!token || !sheetId) return;

      const existingTimer = debounceTimersRef.current.get(tabKey);
      if (existingTimer) {
        clearTimeout(existingTimer);
        debounceTimersRef.current.delete(tabKey);
      }

      let rows: Array<Array<string | number>> = [];
      if (tabKey === 'SCHOOL') {
        rows = currentSchool ? [serializeSchoolRow(currentSchool)] : [];
      } else if (tabKey === 'BUDGET_ITEMS') {
        rows = latestItemsRef.current.map(serializeBudgetItemRow);
      } else if (tabKey === 'HONOR') {
        rows = latestHonorRef.current.map(serializeHonorRow);
      } else if (tabKey === 'ULANGAN') {
        rows = latestUlanganRef.current.map(serializeUlanganRow);
      } else if (tabKey === 'CUSTOM_REFS') {
        const sId = currentSchool?.id || '';
        const oUid = currentSchool?.ownerUid || '';
        rows = latestCustomRefsRef.current.map((r) => serializeCustomRefRow(r, sId, oUid));
      } else if (tabKey === 'CATALOG_ITEMS') {
        rows = serializeCatalogChunks(latestCatalogChunksRef.current);
      } else if (tabKey === 'KEGIATAN_ITEMS') {
        rows = serializeKegiatanChunks(latestKegiatanChunksRef.current);
      }

      setSavingState('saving');
      try {
        await writeTabRows(token, sheetId, tabKey, rows);
        dirtyTabsRef.current.delete(tabKey);
        setHasUnsavedChanges(dirtyTabsRef.current.size > 0);
        setLastSavedAt(new Date());
        setSavingState('saved');
        setSheetError(null);
      } catch (err) {
        setSavingState('error');
        const msg = handleSheetsError(err, `Gagal menyimpan tab ${TAB_NAMES[tabKey]}.`);
        throw new Error(msg);
      }
    },
    [handleSheetsError]
  );

  const scheduleTabFlush = useCallback(
    (tabKey: keyof typeof TAB_NAMES, delayMs = 1000) => {
      dirtyTabsRef.current.add(tabKey);
      setHasUnsavedChanges(true);
      const prev = debounceTimersRef.current.get(tabKey);
      if (prev) clearTimeout(prev);
      const timer = setTimeout(() => {
        debounceTimersRef.current.delete(tabKey);
        flushTab(tabKey).catch((err) => {
          console.error(`Auto-save failed for ${tabKey}:`, err);
        });
      }, delayMs);
      debounceTimersRef.current.set(tabKey, timer);
    },
    [flushTab]
  );

  const loadSpreadsheet = useCallback(
    async (user: User, token: string, targetSheetId: string): Promise<boolean> => {
      setLoadingData(true);
      setSheetError(null);
      setSchoolReadyState('checking');
      try {
        const data = await loadAllFromSpreadsheet(token, targetSheetId);
        setSpreadsheetId(targetSheetId);
        setSpreadsheetTitle(data.title);
        setStoredSheetId(user.uid, targetSheetId);

        const defaultSchoolId = data.school?.id || sanitizeId(`school_${user.uid}`);
        const profile: UserProfile = {
          uid: user.uid,
          email: user.email || 'user@sekolah.sch.id',
          displayName: user.displayName || 'Bendahara Sekolah',
          role: 'bendahara',
          nip: data.school?.nip_bendahara || '',
          schoolId: defaultSchoolId,
        };
        setUserProfile(profile);
        setActiveRoleView('bendahara');

        latestItemsRef.current = data.items;
        latestHonorRef.current = data.honorEntries;
        latestUlanganRef.current = data.ulanganEntries;
        latestCustomRefsRef.current = data.customRefs;
        latestCatalogChunksRef.current = data.catalogChunks;
        latestKegiatanChunksRef.current = data.kegiatanChunks;
        latestSchoolRef.current = data.school;

        setItems(data.items);
        setHonorEntries(data.honorEntries);
        setUlanganEntries(data.ulanganEntries);
        setCustomRefs(data.customRefs);
        setCatalogChunks(data.catalogChunks);
        setKegiatanChunks(data.kegiatanChunks);
        setRaporInitialData(data.rapor);
        setSchool(data.school);
        dirtyTabsRef.current.clear();
        setHasUnsavedChanges(false);

        if (!data.school) {
          setSchoolReadyState('needs_setup');
        } else {
          setSchoolReadyState('ready');
        }
        setLoadingData(false);
        return true;
      } catch (err) {
        setLoadingData(false);
        setSchoolReadyState('disconnected');
        handleSheetsError(
          err,
          'Gagal membaca Google Sheets. Pastikan tautan/ID benar dan Anda memiliki izin edit.'
        );
        return false;
      }
    },
    [handleSheetsError]
  );

  // Initialize Auth listener
  useEffect(() => {
    const unsub = initAuth(
      (signedInUser, token) => {
        setFirebaseUser(signedInUser);
        setAccessToken(token);
        setAuthExpired(false);
        setNeedsAuth(false);
        setAuthReady(true);
      },
      () => {
        setFirebaseUser(null);
        setAccessToken(null);
        setNeedsAuth(true);
        setAuthReady(true);
        resetAllData();
      }
    );
    return unsub;
  }, [resetAllData]);

  // Auto-load saved spreadsheet once signed in with a fresh token
  useEffect(() => {
    if (!authReady || !firebaseUser || !accessToken) return;
    if (spreadsheetId) return;
    const savedId = getStoredSheetId(firebaseUser.uid);
    if (savedId) {
      loadSpreadsheet(firebaseUser, accessToken, savedId);
    } else {
      setSchoolReadyState('disconnected');
    }
  }, [authReady, firebaseUser, accessToken, spreadsheetId, loadSpreadsheet]);

  const signInWithGoogle = useCallback(async () => {
    setSheetError(null);
    const result = await firebaseSignInWithGoogle();
    setFirebaseUser(result.user);
    setAccessToken(result.accessToken);
    setAuthExpired(false);
    setNeedsAuth(false);
    const savedId = getStoredSheetId(result.user.uid);
    if (savedId) {
      await loadSpreadsheet(result.user, result.accessToken, savedId);
    }
    return result;
  }, [loadSpreadsheet]);

  const signOutAccount = useCallback(async () => {
    clearAllTimers();
    await firebaseSignOutAccount();
    setFirebaseUser(null);
    setAccessToken(null);
    setNeedsAuth(true);
    setAuthExpired(false);
    resetAllData();
  }, [clearAllTimers, resetAllData]);

  const createNewSpreadsheet = useCallback(
    async (customTitle?: string): Promise<{ ok: boolean; message: string; spreadsheetId?: string }> => {
      if (!firebaseUser || !accessToken) {
        return { ok: false, message: 'Silakan masuk dengan Google terlebih dahulu.' };
      }
      setLoadingData(true);
      setSheetError(null);
      try {
        const title = (customTitle || 'Database SI-RKAS 2027').trim() || 'Database SI-RKAS 2027';
        const created = await createRkasSpreadsheet(accessToken, title);
        await loadSpreadsheet(firebaseUser, accessToken, created.spreadsheetId);
        return {
          ok: true,
          message: `Spreadsheet "${created.title}" berhasil dibuat dan terhubung.`,
          spreadsheetId: created.spreadsheetId,
        };
      } catch (err) {
        setLoadingData(false);
        const msg = handleSheetsError(err, 'Gagal membuat Google Sheets baru.');
        return { ok: false, message: msg };
      }
    },
    [firebaseUser, accessToken, loadSpreadsheet, handleSheetsError]
  );

  const connectExistingSpreadsheet = useCallback(
    async (rawUrlOrId: string): Promise<{ ok: boolean; message: string }> => {
      if (!firebaseUser || !accessToken) {
        return { ok: false, message: 'Silakan masuk dengan Google terlebih dahulu.' };
      }
      const extracted = extractSpreadsheetId(rawUrlOrId);
      if (!extracted) {
        const msg = 'URL atau ID Google Sheets tidak valid. Tempel tautan lengkap spreadsheet Anda.';
        setSheetError(msg);
        return { ok: false, message: msg };
      }
      const ok = await loadSpreadsheet(firebaseUser, accessToken, extracted);
      if (!ok) {
        return {
          ok: false,
          message: 'Tidak dapat membuka spreadsheet tersebut. Pastikan akses edit tersedia pada akun Google ini.',
        };
      }
      return { ok: true, message: 'Berhasil terhubung ke Google Sheets.' };
    },
    [firebaseUser, accessToken, loadSpreadsheet]
  );

  const disconnectSpreadsheet = useCallback(() => {
    if (firebaseUser) {
      setStoredSheetId(firebaseUser.uid, null);
    }
    clearAllTimers();
    dirtyTabsRef.current.clear();
    latestSchoolRef.current = null;
    latestItemsRef.current = [];
    latestHonorRef.current = [];
    latestUlanganRef.current = [];
    latestCustomRefsRef.current = [];
    latestCatalogChunksRef.current = [];
    latestKegiatanChunksRef.current = [];
    setHasUnsavedChanges(false);
    setSchool(null);
    setItems([]);
    setHonorEntries([]);
    setUlanganEntries([]);
    setCustomRefs([]);
    setCatalogChunks([]);
    setKegiatanChunks([]);
    setRaporInitialData(EMPTY_RAPOR);
    setSpreadsheetId(null);
    setSpreadsheetTitle('');
    setSheetError(null);
    setSchoolReadyState('disconnected');
  }, [firebaseUser, clearAllTimers]);

  const reloadFromSpreadsheet = useCallback(async (): Promise<boolean> => {
    if (!firebaseUser || !accessToken || !spreadsheetId) return false;
    return loadSpreadsheet(firebaseUser, accessToken, spreadsheetId);
  }, [firebaseUser, accessToken, spreadsheetId, loadSpreadsheet]);

  const mergedKegiatanList = useMemo<RefKegiatan[]>(() => {
    const isReplaceAll = kegiatanChunks.some(
      (c) => c.id !== MANUAL_KEGIATAN_CHUNK_ID && c.mode === 'REPLACE_ALL'
    );
    const byKode = new Map<string, RefKegiatan>();

    if (!isReplaceAll) {
      for (const defKeg of REF_KEGIATAN_LIST) {
        const key = normalizeKodeKegiatan(defKeg.kode_kegiatan).toLowerCase();
        byKode.set(key, {
          ...defKeg,
          sourceType: 'default',
        });
      }
    }

    const excelChunks = kegiatanChunks.filter((c) => c.id !== MANUAL_KEGIATAN_CHUNK_ID);
    const manualChunks = kegiatanChunks.filter((c) => c.id === MANUAL_KEGIATAN_CHUNK_ID);

    for (const chunk of [...excelChunks, ...manualChunks]) {
      const isManualChunk = chunk.id === MANUAL_KEGIATAN_CHUNK_ID;
      for (const item of chunk.items) {
        const key = normalizeKodeKegiatan(item.kode_kegiatan).toLowerCase();
        if (!key) continue;
        const existing = byKode.get(key);
        byKode.set(key, {
          ...item,
          id: isManualChunk ? item.id : existing?.id || item.id,
          isCustom: true,
          sourceType: isManualChunk ? 'manual' : 'excel',
        });
      }
    }

    return Array.from(byKode.values()).sort((a, b) =>
      a.kode_kegiatan.localeCompare(b.kode_kegiatan)
    );
  }, [kegiatanChunks]);

  const uploadedKegiatanGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        fileName: string;
        mode: 'MERGE' | 'REPLACE_ALL';
        itemCount: number;
        chunkIds: string[];
      }
    >();
    for (const ch of kegiatanChunks) {
      if (ch.id === MANUAL_KEGIATAN_CHUNK_ID) continue;
      const key = `${ch.fileName}__${ch.mode}`;
      const existing = map.get(key);
      if (existing) {
        existing.itemCount += ch.itemCount;
        existing.chunkIds.push(ch.id);
      } else {
        map.set(key, {
          key,
          fileName: ch.fileName,
          mode: ch.mode,
          itemCount: ch.itemCount,
          chunkIds: [ch.id],
        });
      }
    }
    return Array.from(map.values());
  }, [kegiatanChunks]);

  const allSchoolRefs = useMemo(() => {
    const chunkItems = catalogChunks.flatMap((c) => c.items);
    return [...customRefs, ...chunkItems];
  }, [customRefs, catalogChunks]);

  const uploadedFileGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        fileName: string;
        kategori: 'BARJAS' | 'MODAL' | 'CAMPURAN';
        itemCount: number;
        chunkIds: string[];
      }
    >();
    for (const ch of catalogChunks) {
      const key = `${ch.fileName}__${ch.kategori}`;
      const existing = map.get(key);
      if (existing) {
        existing.itemCount += ch.itemCount;
        existing.chunkIds.push(ch.id);
      } else {
        map.set(key, {
          key,
          fileName: ch.fileName,
          kategori: ch.kategori,
          itemCount: ch.itemCount,
          chunkIds: [ch.id],
        });
      }
    }
    return Array.from(map.values());
  }, [catalogChunks]);

  const initializeSchool = useCallback(
    async (withStarterItems: boolean) => {
      if (!firebaseUser || !accessToken || !spreadsheetId) return;
      const uid = firebaseUser.uid;
      const schoolId = sanitizeId(`school_${uid}`);
      const defaultSchool = createDefaultSchoolProfile(uid, schoolId);
      const starterItems = withStarterItems ? createStarterBudgetItems(uid, schoolId) : [];

      latestSchoolRef.current = defaultSchool;
      latestItemsRef.current = starterItems;
      setSchool(defaultSchool);
      setItems(starterItems);
      setUserProfile({
        uid,
        email: firebaseUser.email || 'user@sekolah.sch.id',
        displayName: firebaseUser.displayName || 'Bendahara Sekolah',
        role: 'bendahara',
        nip: defaultSchool.nip_bendahara,
        schoolId,
      });

      setSavingState('saving');
      try {
        await writeTabRows(accessToken, spreadsheetId, 'SCHOOL', [
          serializeSchoolRow(defaultSchool),
        ]);
        await writeTabRows(
          accessToken,
          spreadsheetId,
          'BUDGET_ITEMS',
          starterItems.map(serializeBudgetItemRow)
        );
        setSchoolReadyState('ready');
        setLastSavedAt(new Date());
        setSavingState('saved');
      } catch (err) {
        setSavingState('error');
        handleSheetsError(err, 'Gagal menginisialisasi data sekolah di Google Sheets.');
      }
    },
    [firebaseUser, accessToken, spreadsheetId, handleSheetsError]
  );

  const updateSchoolProfile = useCallback(
    async (updates: Partial<SchoolProfile>) => {
      const current = latestSchoolRef.current;
      if (!current) return;
      const next: SchoolProfile = {
        ...current,
        ...updates,
      };
      latestSchoolRef.current = next;
      setSchool(next);
      await flushTab('SCHOOL');
    },
    [flushTab]
  );

  const saveAllToSpreadsheet = useCallback(async (): Promise<{
    ok: boolean;
    savedItems: number;
    savedHonor: number;
    savedUlangan: number;
    message: string;
  }> => {
    if (!firebaseUser || !accessToken || !spreadsheetId || !latestSchoolRef.current) {
      return {
        ok: false,
        savedItems: 0,
        savedHonor: 0,
        savedUlangan: 0,
        message: 'Spreadsheet Google Sheets belum terhubung.',
      };
    }

    clearAllTimers();
    setSavingState('saving');
    try {
      await flushTab('SCHOOL');
      await flushTab('BUDGET_ITEMS');
      await flushTab('HONOR');
      await flushTab('ULANGAN');

      const itemsCount = latestItemsRef.current.length;
      const honorCount = latestHonorRef.current.length;
      const ulanganCount = latestUlanganRef.current.length;

      dirtyTabsRef.current.clear();
      setHasUnsavedChanges(false);
      setLastSavedAt(new Date());
      setSavingState('saved');

      return {
        ok: true,
        savedItems: itemsCount,
        savedHonor: honorCount,
        savedUlangan: ulanganCount,
        message: `Data berhasil disimpan ke Google Sheets (${itemsCount} rincian anggaran, ${honorCount} honor, ${ulanganCount} ulangan harian).`,
      };
    } catch (err) {
      setSavingState('error');
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan ke Google Sheets.';
      return {
        ok: false,
        savedItems: 0,
        savedHonor: 0,
        savedUlangan: 0,
        message: `Gagal menyimpan ke Google Sheets: ${msg}`,
      };
    }
  }, [firebaseUser, accessToken, spreadsheetId, clearAllTimers, flushTab]);

  const setBudgetItemsDirectly = useCallback(
    async (nextList: BudgetItem[]) => {
      const sorted = [...nextList].sort((a, b) =>
        a.kode_anggaran.localeCompare(b.kode_anggaran)
      );
      latestItemsRef.current = sorted;
      setItems(sorted);
      await flushTab('BUDGET_ITEMS');
    },
    [flushTab]
  );

  const addBudgetItem = useCallback(
    async (
      kegiatan: RefKegiatan,
      barang: RefRekeningBarang,
      uraianCustom: string,
      sumberDana: string,
      overrideHarga?: number
    ) => {
      const currentSchool = latestSchoolRef.current;
      if (!firebaseUser || !currentSchool) return;
      const itemId = sanitizeId(`item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
      const harga =
        overrideHarga !== undefined && overrideHarga >= 0 ? overrideHarga : barang.harga_satuan;

      const newItem: BudgetItem = recalcBudgetItem({
        id: itemId,
        schoolId: currentSchool.id,
        ownerUid: firebaseUser.uid,
        kegiatan_id: kegiatan.id.slice(0, 64),
        kode_program_snp: kegiatan.kode_program_snp.slice(0, 16),
        nama_snp: kegiatan.nama_snp.slice(0, 200),
        kode_komponen: kegiatan.kode_komponen.slice(0, 16),
        nama_komponen: kegiatan.nama_komponen.slice(0, 200),
        kode_kegiatan: kegiatan.kode_kegiatan.slice(0, 20),
        kode_penggunaan: kegiatan.kode_penggunaan.slice(0, 16),
        uraian_kegiatan: kegiatan.uraian_kegiatan.slice(0, 350),
        kode_rekening: barang.kode_rekening.slice(0, 40),
        nama_rekening_induk: barang.nama_rekening_induk.slice(0, 200),
        kode_anggaran: `${kegiatan.kode_kegiatan} - ${barang.kode_rekening}`.slice(0, 80),
        barang_id: barang.id_barang.slice(0, 64),
        kategori: barang.kategori,
        nama_barang: barang.nama_barang.slice(0, 300),
        uraian_custom: uraianCustom.slice(0, 300),
        satuan_default: barang.satuan_default.slice(0, 60),
        harga_satuan: harga,
        sumber_dana: (sumberDana || currentSchool.sumber_dana).slice(0, 80),
        months: createEmptyMonths(barang.satuan_default.slice(0, 60), harga),
        total_tahap_1: 0,
        total_tahap_2: 0,
        total_tahunan: 0,
        catatan_revisi: '',
        status_revisi: 'none',
      });

      await setBudgetItemsDirectly([...latestItemsRef.current, newItem]);
    },
    [firebaseUser, setBudgetItemsDirectly]
  );

  const updateBudgetItem = useCallback(
    (itemId: string, updater: (prev: BudgetItem) => BudgetItem, immediate = false) => {
      const currentList = latestItemsRef.current;
      const target = currentList.find((it) => it.id === itemId);
      if (!target) return;

      const toSave = recalcBudgetItem(updater(target));
      const nextList = currentList.map((it) => (it.id === itemId ? toSave : it));
      latestItemsRef.current = nextList;
      setItems(nextList);

      if (immediate) {
        flushTab('BUDGET_ITEMS').catch((err) => console.error(err));
      } else {
        scheduleTabFlush('BUDGET_ITEMS', 1000);
      }
    },
    [flushTab, scheduleTabFlush]
  );

  const deleteBudgetItem = useCallback(
    async (itemId: string) => {
      const nextList = latestItemsRef.current.filter((it) => it.id !== itemId);
      await setBudgetItemsDirectly(nextList);
    },
    [setBudgetItemsDirectly]
  );

  const resetWorksheet = useCallback(
    async (mode: 'RESET_VOLUMES' | 'CLEAR_ALL' | 'RESTORE_TEMPLATE') => {
      const currentSchool = latestSchoolRef.current;
      if (!firebaseUser || !currentSchool) return;

      if (mode === 'RESET_VOLUMES') {
        const nextList = latestItemsRef.current.map((it) =>
          recalcBudgetItem({
            ...it,
            months: createEmptyMonths(it.satuan_default, it.harga_satuan),
          })
        );
        await setBudgetItemsDirectly(nextList);
      } else if (mode === 'CLEAR_ALL') {
        await setBudgetItemsDirectly([]);
      } else {
        const starterItems = createStarterBudgetItems(firebaseUser.uid, currentSchool.id);
        await setBudgetItemsDirectly(starterItems);
      }
    },
    [firebaseUser, setBudgetItemsDirectly]
  );

  const updateItemRevision = useCallback(
    async (itemId: string, catatan: string, status: 'none' | 'perlu_revisi' | 'disetujui') => {
      const nextList = latestItemsRef.current.map((it) =>
        it.id === itemId
          ? {
              ...it,
              catatan_revisi: catatan.slice(0, 500),
              status_revisi: status,
            }
          : it
      );
      await setBudgetItemsDirectly(nextList);
    },
    [setBudgetItemsDirectly]
  );

  const duplicateBudgetItems = useCallback(
    async (
      requests: Array<{
        sourceItem?: BudgetItem;
        targetKegiatan: RefKegiatan;
        targetBarang?: RefRekeningBarang;
        overrideSatuan?: string;
        overrideHarga?: number;
        uraianCustom?: string;
        sumberDana?: string;
        copyVolumes: boolean;
      }>
    ): Promise<number> => {
      const currentSchool = latestSchoolRef.current;
      if (!firebaseUser || !currentSchool || requests.length === 0) return 0;
      if (currentSchool.status_pengesahan === 'disetujui') return 0;

      const stamp = Date.now();
      const createdItems: BudgetItem[] = [];

      requests.forEach((req, idx) => {
        const {
          sourceItem,
          targetKegiatan,
          targetBarang,
          overrideSatuan,
          overrideHarga,
          uraianCustom,
          sumberDana,
          copyVolumes,
        } = req;
        if (!sourceItem && !targetBarang) return;

        const newId = sanitizeId(
          `item_${stamp}_${idx}_${Math.random().toString(36).slice(2, 6)}`
        );
        const kodeRekening = (targetBarang?.kode_rekening || sourceItem?.kode_rekening || '').slice(0, 40);
        const namaRekeningInduk = (
          targetBarang?.nama_rekening_induk ||
          sourceItem?.nama_rekening_induk ||
          ''
        ).slice(0, 200);
        const barangId = (targetBarang?.id_barang || sourceItem?.barang_id || '').slice(0, 64);
        const kategori = targetBarang?.kategori || sourceItem?.kategori || 'BARJAS';
        const namaBarang = (targetBarang?.nama_barang || sourceItem?.nama_barang || '').slice(0, 300);
        const cleanSat = (
          overrideSatuan ||
          targetBarang?.satuan_default ||
          sourceItem?.satuan_default ||
          'Unit'
        ).slice(0, 60);
        const cleanHarga = Math.max(
          0,
          Math.round(
            overrideHarga !== undefined
              ? Number(overrideHarga) || 0
              : targetBarang
              ? Number(targetBarang.harga_satuan) || 0
              : Number(sourceItem?.harga_satuan) || 0
          )
        );
        const clonedMonths =
          copyVolumes && sourceItem
            ? Object.fromEntries(
                Object.entries(sourceItem.months || {}).map(([mKey, entry]) => [
                  mKey,
                  {
                    ...entry,
                    sat_1: cleanSat,
                    cost_rp: cleanHarga,
                    jumlah_rp: 0,
                  },
                ])
              )
            : createEmptyMonths(cleanSat, cleanHarga);

        createdItems.push(
          recalcBudgetItem({
            id: newId,
            schoolId: currentSchool.id,
            ownerUid: firebaseUser.uid,
            kegiatan_id: (targetKegiatan.id || 'KEG_CUSTOM').slice(0, 64),
            kode_program_snp: targetKegiatan.kode_program_snp.slice(0, 16),
            nama_snp: targetKegiatan.nama_snp.slice(0, 200),
            kode_komponen: targetKegiatan.kode_komponen.slice(0, 16),
            nama_komponen: targetKegiatan.nama_komponen.slice(0, 200),
            kode_kegiatan: targetKegiatan.kode_kegiatan.slice(0, 20),
            kode_penggunaan: targetKegiatan.kode_penggunaan.slice(0, 16),
            uraian_kegiatan: targetKegiatan.uraian_kegiatan.slice(0, 350),
            kode_rekening: kodeRekening,
            nama_rekening_induk: namaRekeningInduk,
            kode_anggaran: `${targetKegiatan.kode_kegiatan} - ${kodeRekening}`.slice(0, 80),
            barang_id: barangId,
            kategori,
            nama_barang: namaBarang,
            uraian_custom: (
              uraianCustom !== undefined ? uraianCustom : sourceItem?.uraian_custom || ''
            ).slice(0, 300),
            satuan_default: cleanSat,
            harga_satuan: cleanHarga,
            sumber_dana: (
              sumberDana ||
              sourceItem?.sumber_dana ||
              currentSchool.sumber_dana
            ).slice(0, 80),
            months: clonedMonths,
            total_tahap_1: 0,
            total_tahap_2: 0,
            total_tahunan: 0,
            catatan_revisi: '',
            status_revisi: 'none',
          })
        );
      });

      if (createdItems.length === 0) return 0;
      await setBudgetItemsDirectly([...latestItemsRef.current, ...createdItems]);
      return createdItems.length;
    },
    [firebaseUser, setBudgetItemsDirectly]
  );

  const editItemAndKegiatan = useCallback(
    async (
      itemId: string,
      params: {
        targetKegiatan: RefKegiatan;
        uraianCustom: string;
        satuanDefault: string;
        hargaSatuan: number;
        sumberDana: string;
        clearRevision?: boolean;
      }
    ) => {
      const currentSchool = latestSchoolRef.current;
      if (!currentSchool || currentSchool.status_pengesahan === 'disetujui') return;

      const target = latestItemsRef.current.find((it) => it.id === itemId);
      if (!target) return;

      const cleanSat =
        (params.satuanDefault || target.satuan_default || 'Unit').trim().slice(0, 60) || 'Unit';
      const cleanHarga = Math.max(0, Math.round(Number(params.hargaSatuan) || 0));
      const keg = params.targetKegiatan;

      const nextMonths = { ...target.months };
      for (let m = 1; m <= 12; m++) {
        const mKey = String(m);
        const prevEntry = nextMonths[mKey];
        nextMonths[mKey] = {
          bulan: m,
          vol_1: prevEntry?.vol_1 || 0,
          sat_1: cleanSat,
          vol_2: prevEntry?.vol_2 || 0,
          sat_2: prevEntry?.sat_2 || '',
          vol_3: prevEntry?.vol_3 || 0,
          sat_3: prevEntry?.sat_3 || '',
          cost_rp: cleanHarga,
          jumlah_rp: 0,
        };
      }

      const updatedItem = recalcBudgetItem({
        ...target,
        kegiatan_id: (keg.id || 'KEG_CUSTOM').slice(0, 64),
        kode_program_snp: keg.kode_program_snp.slice(0, 16),
        nama_snp: keg.nama_snp.slice(0, 200),
        kode_komponen: keg.kode_komponen.slice(0, 16),
        nama_komponen: keg.nama_komponen.slice(0, 200),
        kode_kegiatan: keg.kode_kegiatan.slice(0, 20),
        kode_penggunaan: keg.kode_penggunaan.slice(0, 16),
        uraian_kegiatan: keg.uraian_kegiatan.slice(0, 350),
        kode_anggaran: `${keg.kode_kegiatan} - ${target.kode_rekening}`.slice(0, 80),
        uraian_custom: (params.uraianCustom || '').slice(0, 300),
        satuan_default: cleanSat,
        harga_satuan: cleanHarga,
        sumber_dana: (params.sumberDana || target.sumber_dana || currentSchool.sumber_dana).slice(0, 80),
        months: nextMonths,
        status_revisi: params.clearRevision ? 'none' : target.status_revisi || 'none',
      });

      const nextList = latestItemsRef.current.map((it) => (it.id === itemId ? updatedItem : it));
      await setBudgetItemsDirectly(nextList);
    },
    [setBudgetItemsDirectly]
  );

  const reassignKegiatanGroup = useCallback(
    async (sourceKodeKegiatan: string, targetKegiatan: RefKegiatan): Promise<number> => {
      const currentSchool = latestSchoolRef.current;
      if (!currentSchool || currentSchool.status_pengesahan === 'disetujui') return 0;

      let count = 0;
      const nextList = latestItemsRef.current.map((it) => {
        if (it.kode_kegiatan !== sourceKodeKegiatan) return it;
        count += 1;
        return {
          ...it,
          kegiatan_id: (targetKegiatan.id || 'KEG_CUSTOM').slice(0, 64),
          kode_program_snp: targetKegiatan.kode_program_snp.slice(0, 16),
          nama_snp: targetKegiatan.nama_snp.slice(0, 200),
          kode_komponen: targetKegiatan.kode_komponen.slice(0, 16),
          nama_komponen: targetKegiatan.nama_komponen.slice(0, 200),
          kode_kegiatan: targetKegiatan.kode_kegiatan.slice(0, 20),
          kode_penggunaan: targetKegiatan.kode_penggunaan.slice(0, 16),
          uraian_kegiatan: targetKegiatan.uraian_kegiatan.slice(0, 350),
          kode_anggaran: `${targetKegiatan.kode_kegiatan} - ${it.kode_rekening}`.slice(0, 80),
        };
      });
      if (count === 0) return 0;
      await setBudgetItemsDirectly(nextList);
      return count;
    },
    [setBudgetItemsDirectly]
  );

  const addCustomRef = useCallback(
    async (ref: Omit<RefRekeningBarang, 'id' | 'isCustom'>) => {
      const currentSchool = latestSchoolRef.current;
      if (!firebaseUser || !currentSchool) return;
      const refId = sanitizeId(`ref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const next: RefRekeningBarang = {
        ...ref,
        id: refId,
        id_barang: ref.id_barang.slice(0, 64),
        kode_rekening: ref.kode_rekening.slice(0, 40),
        nama_rekening_induk: ref.nama_rekening_induk.slice(0, 200),
        nama_barang: ref.nama_barang.slice(0, 300),
        satuan_default: ref.satuan_default.slice(0, 60),
        harga_satuan: Math.max(0, Number(ref.harga_satuan) || 0),
        isCustom: true,
      };
      const nextList = [...latestCustomRefsRef.current, next];
      latestCustomRefsRef.current = nextList;
      setCustomRefs(nextList);
      await flushTab('CUSTOM_REFS');
    },
    [firebaseUser, flushTab]
  );

  const deleteCustomRef = useCallback(
    async (refId: string) => {
      const nextList = latestCustomRefsRef.current.filter((r) => r.id !== refId);
      latestCustomRefsRef.current = nextList;
      setCustomRefs(nextList);
      await flushTab('CUSTOM_REFS');
    },
    [flushTab]
  );

  const addHonorEntry = useCallback(
    async (
      kelompok: HonorKelompok,
      initial?: Partial<Pick<HonorEntry, 'nama' | 'nuptk' | 'jabatan' | 'honor_per_bulan'>>
    ) => {
      const currentSchool = latestSchoolRef.current;
      if (!firebaseUser || !currentSchool) return;
      const entryId = sanitizeId(`hnr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const honorBulan = Math.max(0, Math.round(Number(initial?.honor_per_bulan) || 0));
      const newEntry: HonorEntry = {
        id: entryId,
        schoolId: currentSchool.id,
        ownerUid: firebaseUser.uid,
        kelompok,
        nama: (initial?.nama || '').slice(0, 160),
        nuptk: (initial?.nuptk || '').slice(0, 40),
        jabatan: (initial?.jabatan || '').slice(0, 120),
        honor_per_bulan: honorBulan,
        honor_per_tahun: Math.round(honorBulan * 12),
      };
      const nextList = [...latestHonorRef.current, newEntry];
      latestHonorRef.current = nextList;
      setHonorEntries(nextList);
      await flushTab('HONOR');
    },
    [firebaseUser, flushTab]
  );

  const updateHonorEntry = useCallback(
    (
      entryId: string,
      patch: Partial<Pick<HonorEntry, 'kelompok' | 'nama' | 'nuptk' | 'jabatan' | 'honor_per_bulan'>>,
      immediate = false
    ) => {
      const nextList = latestHonorRef.current.map((target) => {
        if (target.id !== entryId) return target;
        const nextBulan =
          patch.honor_per_bulan !== undefined
            ? Math.max(0, Math.round(Number(patch.honor_per_bulan) || 0))
            : target.honor_per_bulan;
        return {
          ...target,
          ...patch,
          nama: (patch.nama !== undefined ? patch.nama : target.nama).slice(0, 160),
          nuptk: (patch.nuptk !== undefined ? patch.nuptk : target.nuptk).slice(0, 40),
          jabatan: (patch.jabatan !== undefined ? patch.jabatan : target.jabatan).slice(0, 120),
          honor_per_bulan: nextBulan,
          honor_per_tahun: Math.round(nextBulan * 12),
        };
      });
      latestHonorRef.current = nextList;
      setHonorEntries(nextList);
      if (immediate) {
        flushTab('HONOR').catch((err) => console.error(err));
      } else {
        scheduleTabFlush('HONOR', 1000);
      }
    },
    [flushTab, scheduleTabFlush]
  );

  const deleteHonorEntry = useCallback(
    async (entryId: string) => {
      const nextList = latestHonorRef.current.filter((e) => e.id !== entryId);
      latestHonorRef.current = nextList;
      setHonorEntries(nextList);
      await flushTab('HONOR');
    },
    [flushTab]
  );

  const syncHonorToWorksheet = useCallback(
    async (options: {
      replaceExistingHonor: boolean;
      sumberDana?: string;
    }): Promise<{ syncedCount: number; skippedCount: number; totalAnnual: number }> => {
      const currentSchool = latestSchoolRef.current;
      if (!firebaseUser || !currentSchool) {
        return { syncedCount: 0, skippedCount: 0, totalAnnual: 0 };
      }
      await flushTab('HONOR');

      const validEntries: HonorEntry[] = [];
      let skippedCount = 0;

      for (const entry of latestHonorRef.current) {
        const namaClean = entry.nama.trim();
        const nuptkClean = entry.nuptk.trim();
        const bulanAmount = Math.max(0, Math.round(Number(entry.honor_per_bulan) || 0));
        if (!namaClean && bulanAmount === 0 && !entry.jabatan.trim() && !nuptkClean) continue;
        if (!namaClean || bulanAmount <= 0) {
          skippedCount += 1;
          continue;
        }
        if (entry.kelompok === 'guru_nuptk' && !nuptkClean) {
          skippedCount += 1;
          continue;
        }
        validEntries.push({
          ...entry,
          nama: namaClean,
          nuptk: nuptkClean,
          jabatan: entry.jabatan.trim(),
          honor_per_bulan: bulanAmount,
          honor_per_tahun: bulanAmount * 12,
        });
      }

      const remainingItems = latestItemsRef.current.filter((it) => {
        if (it.id.startsWith('honor_')) return false;
        if (options.replaceExistingHonor && matchesAnalysisCategory(it, 'honor')) return false;
        return true;
      });

      const activeKegiatanPool =
        kegiatanChunks.length > 0 ? mergedKegiatanList : REF_KEGIATAN_LIST;
      const findKeg = (kode: string): RefKegiatan =>
        activeKegiatanPool.find((k) => k.kode_kegiatan === kode) ||
        activeKegiatanPool.find((k) => k.kode_kegiatan === '07.12.01.') ||
        activeKegiatanPool[0] ||
        REF_KEGIATAN_LIST[0];

      const sumberDana = (options.sumberDana || currentSchool.sumber_dana || 'BOSP REGULER').slice(0, 80);
      let totalAnnual = 0;
      const createdItems: BudgetItem[] = [];

      for (const entry of validEntries) {
        const jabLower = entry.jabatan.toLowerCase();
        let kegKode = '07.12.01.';
        let kodeRekening = '5.1.01.01.01.0001';
        let namaRekening = 'Belanja Gaji Pokok / Honorarium Guru Non-ASN';
        let namaBarang = entry.nama;
        let uraianCustom = entry.jabatan;

        if (entry.kelompok === 'guru_nuptk') {
          kegKode = '07.12.01.';
          kodeRekening = '5.1.01.01.01.0001';
          namaRekening = 'Belanja Gaji Pokok / Honorarium Guru Non-ASN';
          namaBarang = `Honor Guru Ber-NUPTK: ${entry.nama}`;
          uraianCustom = `NUPTK: ${entry.nuptk}${entry.jabatan ? ` · ${entry.jabatan}` : ''}`;
        } else if (entry.kelompok === 'tendik') {
          kegKode = /pustakawan|perpustakaan/.test(jabLower) ? '07.12.03.' : '07.12.02.';
          kodeRekening = '5.1.02.02.01.0013';
          namaRekening = 'Belanja Jasa Tenaga Pendidikan / Tenaga Administrasi';
          namaBarang = `Honor Tenaga Kependidikan: ${entry.nama}`;
          uraianCustom = entry.jabatan || 'Tenaga Kependidikan';
        } else if (entry.kelompok === 'penunjang') {
          kegKode = '07.12.04.';
          kodeRekening = '5.1.02.02.01.0013';
          namaRekening = 'Belanja Jasa Tenaga Pendidikan / Tenaga Administrasi';
          namaBarang = `Honor Tenaga Penunjang/Pelaksana: ${entry.nama}`;
          uraianCustom = entry.jabatan || 'Tenaga Penunjang/Pelaksana';
        } else if (entry.kelompok === 'p3k_pw') {
          kegKode = /tendik|administrasi|operator|tata usaha|penjaga|kebersihan|pustakawan|pelaksana/.test(
            jabLower
          )
            ? '07.12.02.'
            : '07.12.01.';
          kodeRekening = '5.1.01.01.01.0001';
          namaRekening = 'Belanja Gaji Pokok ASN P3K-PW (Non-Serdik)';
          namaBarang = `Gaji ASN P3K-PW (Non-Serdik): ${entry.nama}`;
          uraianCustom = entry.jabatan || 'ASN P3K-PW Guru/Tendik (non-serdik)';
        }

        const keg = findKeg(kegKode);
        const itemId = sanitizeId(`honor_${entry.id}`);
        const months = createEmptyMonths('Orang / Bulan', entry.honor_per_bulan);
        for (let m = 1; m <= 12; m++) {
          months[String(m)] = {
            bulan: m,
            vol_1: 1,
            sat_1: 'Orang / Bulan',
            vol_2: 0,
            sat_2: '',
            vol_3: 0,
            sat_3: '',
            cost_rp: entry.honor_per_bulan,
            jumlah_rp: entry.honor_per_bulan,
          };
        }

        const budgetItem = recalcBudgetItem({
          id: itemId,
          schoolId: currentSchool.id,
          ownerUid: firebaseUser.uid,
          kegiatan_id: keg.id.slice(0, 64),
          kode_program_snp: keg.kode_program_snp.slice(0, 16),
          nama_snp: keg.nama_snp.slice(0, 200),
          kode_komponen: keg.kode_komponen.slice(0, 16),
          nama_komponen: keg.nama_komponen.slice(0, 200),
          kode_kegiatan: keg.kode_kegiatan.slice(0, 20),
          kode_penggunaan: keg.kode_penggunaan.slice(0, 16),
          uraian_kegiatan: keg.uraian_kegiatan.slice(0, 350),
          kode_rekening: kodeRekening,
          nama_rekening_induk: namaRekening,
          kode_anggaran: `${keg.kode_kegiatan} - ${kodeRekening}`.slice(0, 80),
          barang_id: `HNR-${entry.id.slice(-12)}`.slice(0, 64),
          kategori: 'BARJAS',
          nama_barang: namaBarang.slice(0, 300),
          uraian_custom: uraianCustom.slice(0, 300),
          satuan_default: 'Orang / Bulan',
          harga_satuan: entry.honor_per_bulan,
          sumber_dana: sumberDana,
          months,
          total_tahap_1: 0,
          total_tahap_2: 0,
          total_tahunan: 0,
          catatan_revisi: '',
          status_revisi: 'none',
        });
        totalAnnual += budgetItem.total_tahunan;
        createdItems.push(budgetItem);
      }

      await setBudgetItemsDirectly([...remainingItems, ...createdItems]);
      return {
        syncedCount: validEntries.length,
        skippedCount,
        totalAnnual,
      };
    },
    [firebaseUser, flushTab, kegiatanChunks.length, mergedKegiatanList, setBudgetItemsDirectly]
  );

  const addUlanganEntry = useCallback(
    async (
      initial?: Partial<
        Pick<
          UlanganEntry,
          'kelas' | 'jumlah_siswa' | 'lembar' | 'jumlah_pelajaran' | 'harga' | 'bulan_aktif'
        >
      >
    ) => {
      const currentSchool = latestSchoolRef.current;
      if (!firebaseUser || !currentSchool) return;
      const entryId = sanitizeId(`uh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const jumlahSiswa = Math.max(0, Math.round(Number(initial?.jumlah_siswa) || 0));
      const lembar =
        initial?.lembar !== undefined ? Math.max(0, Math.round(Number(initial.lembar) || 0)) : 2;
      const jumlahPelajaran =
        initial?.jumlah_pelajaran !== undefined
          ? Math.max(0, Math.round(Number(initial.jumlah_pelajaran) || 0))
          : 8;
      const harga =
        initial?.harga !== undefined ? Math.max(0, Math.round(Number(initial.harga) || 0)) : 350;
      const bulanAktif = Array.isArray(initial?.bulan_aktif)
        ? Array.from(
            new Set(initial.bulan_aktif.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12))
          )
            .sort((a, b) => a - b)
            .slice(0, 12)
        : [3];
      const totalPerKegiatan = Math.round(jumlahSiswa * lembar * jumlahPelajaran * harga);
      const totalTahunan = Math.round(totalPerKegiatan * bulanAktif.length);
      const entry: UlanganEntry = {
        id: entryId,
        schoolId: currentSchool.id,
        ownerUid: firebaseUser.uid,
        kelas: (initial?.kelas || '').slice(0, 120),
        jumlah_siswa: jumlahSiswa,
        lembar,
        jumlah_pelajaran: jumlahPelajaran,
        harga,
        bulan_aktif: bulanAktif,
        total_per_kegiatan: totalPerKegiatan,
        total_tahunan: totalTahunan,
      };
      const nextList = [...latestUlanganRef.current, entry];
      latestUlanganRef.current = nextList;
      setUlanganEntries(nextList);
      await flushTab('ULANGAN');
    },
    [firebaseUser, flushTab]
  );

  const addUlanganTemplateKelas1To6 = useCallback(async () => {
    const currentSchool = latestSchoolRef.current;
    if (!firebaseUser || !currentSchool) return;
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'];
    const baseStamp = Date.now();
    const created: UlanganEntry[] = roman.map((label, idx) => {
      const entryId = sanitizeId(
        `uh_${baseStamp}_${idx}_${Math.random().toString(36).slice(2, 5)}`
      );
      const jumlahSiswa = 28;
      const lembar = 2;
      const jumlahPelajaran = 8;
      const harga = 350;
      const bulanAktif = [3];
      const totalPerKegiatan = jumlahSiswa * lembar * jumlahPelajaran * harga;
      return {
        id: entryId,
        schoolId: currentSchool.id,
        ownerUid: firebaseUser.uid,
        kelas: `Kelas ${label}`,
        jumlah_siswa: jumlahSiswa,
        lembar,
        jumlah_pelajaran: jumlahPelajaran,
        harga,
        bulan_aktif: bulanAktif,
        total_per_kegiatan: totalPerKegiatan,
        total_tahunan: totalPerKegiatan * bulanAktif.length,
      };
    });
    const nextList = [...latestUlanganRef.current, ...created];
    latestUlanganRef.current = nextList;
    setUlanganEntries(nextList);
    await flushTab('ULANGAN');
  }, [firebaseUser, flushTab]);

  const updateUlanganEntry = useCallback(
    (
      entryId: string,
      patch: Partial<
        Pick<
          UlanganEntry,
          'kelas' | 'jumlah_siswa' | 'lembar' | 'jumlah_pelajaran' | 'harga' | 'bulan_aktif'
        >
      >,
      immediate = false
    ) => {
      const nextList = latestUlanganRef.current.map((target) => {
        if (target.id !== entryId) return target;
        const jumlahSiswa =
          patch.jumlah_siswa !== undefined
            ? Math.max(0, Math.round(Number(patch.jumlah_siswa) || 0))
            : target.jumlah_siswa;
        const lembar =
          patch.lembar !== undefined
            ? Math.max(0, Math.round(Number(patch.lembar) || 0))
            : target.lembar;
        const jumlahPelajaran =
          patch.jumlah_pelajaran !== undefined
            ? Math.max(0, Math.round(Number(patch.jumlah_pelajaran) || 0))
            : target.jumlah_pelajaran;
        const harga =
          patch.harga !== undefined
            ? Math.max(0, Math.round(Number(patch.harga) || 0))
            : target.harga;
        const rawMonths = patch.bulan_aktif !== undefined ? patch.bulan_aktif : target.bulan_aktif;
        const bulanAktif = Array.from(
          new Set(rawMonths.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12))
        )
          .sort((a, b) => a - b)
          .slice(0, 12);
        const totalPerKegiatan = Math.round(jumlahSiswa * lembar * jumlahPelajaran * harga);
        return {
          ...target,
          kelas: (patch.kelas !== undefined ? patch.kelas : target.kelas).slice(0, 120),
          jumlah_siswa: jumlahSiswa,
          lembar,
          jumlah_pelajaran: jumlahPelajaran,
          harga,
          bulan_aktif: bulanAktif,
          total_per_kegiatan: totalPerKegiatan,
          total_tahunan: Math.round(totalPerKegiatan * bulanAktif.length),
        };
      });
      latestUlanganRef.current = nextList;
      setUlanganEntries(nextList);
      if (immediate) {
        flushTab('ULANGAN').catch((err) => console.error(err));
      } else {
        scheduleTabFlush('ULANGAN', 1000);
      }
    },
    [flushTab, scheduleTabFlush]
  );

  const deleteUlanganEntry = useCallback(
    async (entryId: string) => {
      const nextList = latestUlanganRef.current.filter((e) => e.id !== entryId);
      latestUlanganRef.current = nextList;
      setUlanganEntries(nextList);
      await flushTab('ULANGAN');
    },
    [flushTab]
  );

  const syncUlanganToWorksheet = useCallback(
    async (options: {
      replaceExistingUlangan: boolean;
      sumberDana?: string;
    }): Promise<{ syncedCount: number; skippedCount: number; totalAnnual: number }> => {
      const currentSchool = latestSchoolRef.current;
      if (!firebaseUser || !currentSchool) {
        return { syncedCount: 0, skippedCount: 0, totalAnnual: 0 };
      }
      await flushTab('ULANGAN');

      const validEntries: UlanganEntry[] = [];
      let skippedCount = 0;

      for (const entry of latestUlanganRef.current) {
        const kelasClean = entry.kelas.trim();
        const hasAnyInput =
          kelasClean.length > 0 || entry.jumlah_siswa > 0 || entry.total_per_kegiatan > 0;
        if (!hasAnyInput) continue;
        if (
          !kelasClean ||
          entry.jumlah_siswa <= 0 ||
          entry.lembar <= 0 ||
          entry.jumlah_pelajaran <= 0 ||
          entry.harga <= 0 ||
          entry.bulan_aktif.length === 0
        ) {
          skippedCount += 1;
          continue;
        }
        validEntries.push({ ...entry, kelas: kelasClean });
      }

      const remainingItems = latestItemsRef.current.filter((it) => {
        if (it.id.startsWith('uh_')) return false;
        if (options.replaceExistingUlangan && matchesAnalysisCategory(it, 'ulangan_harian')) {
          return false;
        }
        return true;
      });

      const activeKegiatanPool =
        kegiatanChunks.length > 0 ? mergedKegiatanList : REF_KEGIATAN_LIST;
      const keg: RefKegiatan =
        activeKegiatanPool.find((k) => k.kode_kegiatan === '08.04.08.') ||
        activeKegiatanPool.find((k) => k.kode_kegiatan === '08.04.02.') ||
        activeKegiatanPool[0] ||
        REF_KEGIATAN_LIST[0];

      const kodeRekening = '5.1.02.01.01.0026';
      const namaRekening = 'Belanja Alat/Bahan untuk Kegiatan Kantor-Bahan Cetak';
      const sumberDana = (options.sumberDana || currentSchool.sumber_dana || 'BOSP REGULER').slice(0, 80);
      let totalAnnual = 0;
      const createdItems: BudgetItem[] = [];

      for (const entry of validEntries) {
        const itemId = sanitizeId(`uh_${entry.id}`);
        const months = createEmptyMonths('Lembar', entry.harga);
        for (const m of entry.bulan_aktif) {
          if (m < 1 || m > 12) continue;
          months[String(m)] = {
            bulan: m,
            vol_1: entry.jumlah_siswa,
            sat_1: 'Lembar',
            vol_2: entry.lembar,
            sat_2: 'Lembar',
            vol_3: entry.jumlah_pelajaran,
            sat_3: 'Pelajaran',
            cost_rp: entry.harga,
            jumlah_rp: entry.total_per_kegiatan,
          };
        }
        const uraianRumus = `${entry.jumlah_siswa} siswa × ${entry.lembar} lbr × ${entry.jumlah_pelajaran} mapel`;
        const budgetItem = recalcBudgetItem({
          id: itemId,
          schoolId: currentSchool.id,
          ownerUid: firebaseUser.uid,
          kegiatan_id: keg.id.slice(0, 64),
          kode_program_snp: keg.kode_program_snp.slice(0, 16),
          nama_snp: keg.nama_snp.slice(0, 200),
          kode_komponen: keg.kode_komponen.slice(0, 16),
          nama_komponen: keg.nama_komponen.slice(0, 200),
          kode_kegiatan: keg.kode_kegiatan.slice(0, 20),
          kode_penggunaan: keg.kode_penggunaan.slice(0, 16),
          uraian_kegiatan: keg.uraian_kegiatan.slice(0, 350),
          kode_rekening: kodeRekening,
          nama_rekening_induk: namaRekening,
          kode_anggaran: `${keg.kode_kegiatan} - ${kodeRekening}`.slice(0, 80),
          barang_id: `UH-${entry.id.slice(-12)}`.slice(0, 64),
          kategori: 'BARJAS',
          nama_barang: `Penggandaan Soal Ulangan Harian (${entry.kelas})`.slice(0, 300),
          uraian_custom: uraianRumus.slice(0, 300),
          satuan_default: 'Lembar',
          harga_satuan: entry.harga,
          sumber_dana: sumberDana,
          months,
          total_tahap_1: 0,
          total_tahap_2: 0,
          total_tahunan: 0,
          catatan_revisi: '',
          status_revisi: 'none',
        });
        totalAnnual += budgetItem.total_tahunan;
        createdItems.push(budgetItem);
      }

      await setBudgetItemsDirectly([...remainingItems, ...createdItems]);
      return {
        syncedCount: validEntries.length,
        skippedCount,
        totalAnnual,
      };
    },
    [firebaseUser, flushTab, kegiatanChunks.length, mergedKegiatanList, setBudgetItemsDirectly]
  );

  const importCatalogFromExcel = useCallback(
    async (
      parsedItems: Omit<RefRekeningBarang, 'id' | 'isCustom'>[],
      options: {
        fileName: string;
        kategoriTag: 'BARJAS' | 'MODAL' | 'CAMPURAN';
        replaceExisting: boolean;
      }
    ) => {
      if (!firebaseUser || !latestSchoolRef.current || parsedItems.length === 0) return;
      const baseChunks = options.replaceExisting
        ? latestCatalogChunksRef.current.filter(
            (c) =>
              options.kategoriTag !== 'CAMPURAN' &&
              c.kategori !== options.kategoriTag &&
              c.kategori !== 'CAMPURAN'
          )
        : [...latestCatalogChunksRef.current];

      const chunkId = sanitizeId(`xls_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const newChunk: CatalogChunkRecord = {
        id: chunkId,
        kategori: options.kategoriTag,
        fileName: (options.fileName || 'Referensi.xlsx').slice(0, 200),
        chunkIndex: 0,
        totalChunks: 1,
        itemCount: parsedItems.length,
        items: parsedItems.map((it, idx) => ({
          id: `${chunkId}_${idx}`,
          kategori: it.kategori === 'MODAL' ? 'MODAL' : 'BARJAS',
          id_barang: String(it.id_barang || '').slice(0, 64),
          kode_rekening: String(it.kode_rekening || '').slice(0, 40),
          nama_rekening_induk: String(it.nama_rekening_induk || '').slice(0, 200),
          nama_barang: String(it.nama_barang || '').slice(0, 300),
          satuan_default: String(it.satuan_default || 'Unit').slice(0, 60),
          harga_satuan: Math.max(0, Math.round(Number(it.harga_satuan) || 0)),
          isCustom: true,
        })),
      };

      const prevChunks = latestCatalogChunksRef.current;
      const nextChunks = [...baseChunks, newChunk];
      const totalRows = nextChunks.reduce((sum, ch) => sum + ch.items.length, 0);
      if (totalRows > MAX_IMPORT_ROWS) {
        throw new Error(
          `Total baris katalog (${totalRows.toLocaleString('id-ID')}) melebihi batas maksimal ${MAX_IMPORT_ROWS.toLocaleString('id-ID')} baris. Gunakan opsi "Ganti data lama" atau kurangi baris file Excel.`
        );
      }
      latestCatalogChunksRef.current = nextChunks;
      setCatalogChunks(nextChunks);
      try {
        await flushTab('CATALOG_ITEMS');
      } catch (err) {
        latestCatalogChunksRef.current = prevChunks;
        setCatalogChunks(prevChunks);
        throw err;
      }
    },
    [firebaseUser, flushTab]
  );

  const deleteUploadedBatch = useCallback(
    async (chunkIds: string[]) => {
      const idSet = new Set(chunkIds);
      const nextChunks = latestCatalogChunksRef.current.filter((c) => !idSet.has(c.id));
      latestCatalogChunksRef.current = nextChunks;
      setCatalogChunks(nextChunks);
      await flushTab('CATALOG_ITEMS');
    },
    [flushTab]
  );

  const deleteCatalogItem = useCallback(
    async (item: RefRekeningBarang) => {
      const currentSchool = latestSchoolRef.current;
      if (!currentSchool) return;
      if (latestCustomRefsRef.current.some((r) => r.id === item.id)) {
        await deleteCustomRef(item.id);
        return;
      }
      const matchedChunk = latestCatalogChunksRef.current.find((ch) =>
        item.id.startsWith(`${ch.id}_`)
      );
      if (matchedChunk) {
        const nextChunks = latestCatalogChunksRef.current
          .map((ch) => {
            if (ch.id !== matchedChunk.id) return ch;
            const remaining = ch.items.filter((it) => it.id !== item.id);
            if (remaining.length === 0) return null;
            const hasBarjas = remaining.some((r) => r.kategori === 'BARJAS');
            const hasModal = remaining.some((r) => r.kategori === 'MODAL');
            return {
              ...ch,
              kategori: (hasBarjas && hasModal
                ? 'CAMPURAN'
                : hasModal
                ? 'MODAL'
                : 'BARJAS') as CatalogChunkRecord['kategori'],
              itemCount: remaining.length,
              items: remaining,
            };
          })
          .filter((x): x is CatalogChunkRecord => x !== null);
        latestCatalogChunksRef.current = nextChunks;
        setCatalogChunks(nextChunks);
        await flushTab('CATALOG_ITEMS');
        return;
      }
      const existingPrefs = currentSchool.catalog_prefs || {};
      const existingHidden = Array.isArray(existingPrefs.hidden_default_ids)
        ? existingPrefs.hidden_default_ids
        : [];
      if (existingHidden.includes(item.id)) return;
      await updateSchoolProfile({
        catalog_prefs: {
          hide_default_barjas: Boolean(existingPrefs.hide_default_barjas),
          hide_default_modal: Boolean(existingPrefs.hide_default_modal),
          hidden_default_ids: [...existingHidden, item.id].slice(-500),
        },
      });
    },
    [deleteCustomRef, flushTab, updateSchoolProfile]
  );

  const clearCatalogByCategory = useCallback(
    async (target: 'BARJAS' | 'MODAL' | 'UPLOADED_ONLY' | 'ALL' | 'RESTORE_DEFAULTS') => {
      const currentSchool = latestSchoolRef.current;
      if (!currentSchool) return;
      if (target === 'RESTORE_DEFAULTS') {
        await updateSchoolProfile({
          catalog_prefs: {
            hide_default_barjas: false,
            hide_default_modal: false,
            hidden_default_ids: [],
          },
        });
        return;
      }

      if (target === 'UPLOADED_ONLY' || target === 'ALL') {
        latestCatalogChunksRef.current = [];
        setCatalogChunks([]);
        await flushTab('CATALOG_ITEMS');
      } else {
        const nextChunks = latestCatalogChunksRef.current
          .map((ch) => {
            const remaining = ch.items.filter((it) => it.kategori !== target);
            if (remaining.length === 0) return null;
            const hasBarjas = remaining.some((r) => r.kategori === 'BARJAS');
            const hasModal = remaining.some((r) => r.kategori === 'MODAL');
            return {
              ...ch,
              kategori: (hasBarjas && hasModal
                ? 'CAMPURAN'
                : hasModal
                ? 'MODAL'
                : 'BARJAS') as CatalogChunkRecord['kategori'],
              itemCount: remaining.length,
              items: remaining,
            };
          })
          .filter((x): x is CatalogChunkRecord => x !== null);
        latestCatalogChunksRef.current = nextChunks;
        setCatalogChunks(nextChunks);
        await flushTab('CATALOG_ITEMS');
      }

      if (target !== 'UPLOADED_ONLY') {
        const remainingCustom =
          target === 'ALL'
            ? []
            : latestCustomRefsRef.current.filter((r) => r.kategori !== target);
        latestCustomRefsRef.current = remainingCustom;
        setCustomRefs(remainingCustom);
        await flushTab('CUSTOM_REFS');

        const prev = currentSchool.catalog_prefs || {};
        const prevHidden = Array.isArray(prev.hidden_default_ids) ? prev.hidden_default_ids : [];
        const nextHidden =
          target === 'ALL'
            ? []
            : prevHidden.filter((id) =>
                target === 'BARJAS' ? !id.startsWith('BRJ-') : !id.startsWith('MDL-')
              );
        await updateSchoolProfile({
          catalog_prefs: {
            hide_default_barjas:
              target === 'BARJAS' || target === 'ALL' ? true : Boolean(prev.hide_default_barjas),
            hide_default_modal:
              target === 'MODAL' || target === 'ALL' ? true : Boolean(prev.hide_default_modal),
            hidden_default_ids: nextHidden.slice(0, 500),
          },
        });
      }
    },
    [flushTab, updateSchoolProfile]
  );

  const importKegiatanFromExcel = useCallback(
    async (
      parsedItems: Omit<RefKegiatan, 'id'>[],
      options: {
        fileName: string;
        mode: 'MERGE' | 'REPLACE_ALL';
        replacePreviousUploads: boolean;
      }
    ) => {
      if (!firebaseUser || !latestSchoolRef.current || parsedItems.length === 0) return;
      const baseChunks =
        options.replacePreviousUploads || options.mode === 'REPLACE_ALL'
          ? latestKegiatanChunksRef.current.filter((c) => c.id === MANUAL_KEGIATAN_CHUNK_ID)
          : [...latestKegiatanChunksRef.current];

      const chunkId = sanitizeId(`keg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const newChunk: KegiatanChunkRecord = {
        id: chunkId,
        mode: options.mode,
        fileName: options.fileName.slice(0, 200),
        chunkIndex: 0,
        totalChunks: 1,
        itemCount: parsedItems.length,
        items: parsedItems.map((it, idx) => ({
          id: sanitizeId(`KEG_XLS_${Date.now()}_${idx}`).slice(0, 64),
          kode_program_snp: it.kode_program_snp.slice(0, 16),
          nama_snp: it.nama_snp.slice(0, 200),
          kode_komponen: it.kode_komponen.slice(0, 16),
          nama_komponen: it.nama_komponen.slice(0, 200),
          kode_kegiatan: it.kode_kegiatan.slice(0, 20),
          kode_penggunaan: it.kode_penggunaan.slice(0, 16),
          uraian_kegiatan: it.uraian_kegiatan.slice(0, 350),
          isCustom: true,
          sourceType: 'excel',
        })),
      };

      const prevChunks = latestKegiatanChunksRef.current;
      const nextChunks = [...baseChunks, newChunk];
      const totalRows = nextChunks.reduce((sum, ch) => sum + ch.items.length, 0);
      if (totalRows > MAX_IMPORT_ROWS) {
        throw new Error(
          `Total baris kegiatan (${totalRows.toLocaleString('id-ID')}) melebihi batas maksimal ${MAX_IMPORT_ROWS.toLocaleString('id-ID')} baris. Gunakan opsi "Ganti seluruh data" atau kurangi baris file Excel.`
        );
      }
      latestKegiatanChunksRef.current = nextChunks;
      setKegiatanChunks(nextChunks);
      try {
        await flushTab('KEGIATAN_ITEMS');
      } catch (err) {
        latestKegiatanChunksRef.current = prevChunks;
        setKegiatanChunks(prevChunks);
        throw err;
      }
    },
    [firebaseUser, flushTab]
  );

  const addOrUpdateManualKegiatan = useCallback(
    async (
      input: Omit<RefKegiatan, 'id' | 'isCustom' | 'sourceType'>,
      editingItemId?: string
    ) => {
      if (!firebaseUser || !latestSchoolRef.current) return;
      const cleanKode = normalizeKodeKegiatan(input.kode_kegiatan).slice(0, 20);
      const cleanUraian = input.uraian_kegiatan.trim().slice(0, 350);
      if (!cleanKode || !cleanUraian) return;

      const existingManualChunk = latestKegiatanChunksRef.current.find(
        (c) => c.id === MANUAL_KEGIATAN_CHUNK_ID
      );
      const existingItems = existingManualChunk ? existingManualChunk.items : [];
      const normalizedKey = cleanKode.toLowerCase();
      const matchedById = editingItemId
        ? existingItems.find((it) => it.id === editingItemId)
        : undefined;
      const matchedByKode = existingItems.find(
        (it) => normalizeKodeKegiatan(it.kode_kegiatan).toLowerCase() === normalizedKey
      );
      const resolvedId =
        matchedById?.id ||
        matchedByKode?.id ||
        sanitizeId(`KEG_MAN_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`).slice(0, 64);

      const nextEntry: RefKegiatan = {
        id: resolvedId,
        kode_program_snp: input.kode_program_snp.trim().slice(0, 16),
        nama_snp: input.nama_snp.trim().slice(0, 200),
        kode_komponen: input.kode_komponen.trim().slice(0, 16),
        nama_komponen: input.nama_komponen.trim().slice(0, 200),
        kode_kegiatan: cleanKode,
        kode_penggunaan: input.kode_penggunaan.trim().slice(0, 16),
        uraian_kegiatan: cleanUraian,
        isCustom: true,
        sourceType: 'manual',
      };

      const filtered = existingItems.filter(
        (it) =>
          it.id !== resolvedId &&
          normalizeKodeKegiatan(it.kode_kegiatan).toLowerCase() !== normalizedKey
      );
      const nextItems = [...filtered, nextEntry];

      const manualChunk: KegiatanChunkRecord = {
        id: MANUAL_KEGIATAN_CHUNK_ID,
        mode: 'MERGE',
        fileName: 'Input Manual Sekolah',
        chunkIndex: 0,
        totalChunks: 1,
        itemCount: nextItems.length,
        items: nextItems,
      };

      const otherChunks = latestKegiatanChunksRef.current.filter(
        (c) => c.id !== MANUAL_KEGIATAN_CHUNK_ID
      );
      const nextChunks = [...otherChunks, manualChunk];
      latestKegiatanChunksRef.current = nextChunks;
      setKegiatanChunks(nextChunks);
      await flushTab('KEGIATAN_ITEMS');
    },
    [firebaseUser, flushTab]
  );

  const deleteManualKegiatan = useCallback(
    async (kegiatanId: string) => {
      const nextChunks = latestKegiatanChunksRef.current
        .map((c) => {
          if (c.id !== MANUAL_KEGIATAN_CHUNK_ID) return c;
          const remaining = c.items.filter((it) => it.id !== kegiatanId);
          if (remaining.length === 0) return null;
          return { ...c, itemCount: remaining.length, items: remaining };
        })
        .filter((x): x is KegiatanChunkRecord => x !== null);
      latestKegiatanChunksRef.current = nextChunks;
      setKegiatanChunks(nextChunks);
      await flushTab('KEGIATAN_ITEMS');
    },
    [flushTab]
  );

  const deleteKegiatanBatch = useCallback(
    async (chunkIds: string[]) => {
      const idSet = new Set(chunkIds);
      const nextChunks = latestKegiatanChunksRef.current.filter((c) => !idSet.has(c.id));
      latestKegiatanChunksRef.current = nextChunks;
      setKegiatanChunks(nextChunks);
      await flushTab('KEGIATAN_ITEMS');
    },
    [flushTab]
  );

  const clearUploadedKegiatan = useCallback(async () => {
    const nextChunks = latestKegiatanChunksRef.current.filter(
      (c) => c.id === MANUAL_KEGIATAN_CHUNK_ID
    );
    latestKegiatanChunksRef.current = nextChunks;
    setKegiatanChunks(nextChunks);
    await flushTab('KEGIATAN_ITEMS');
  }, [flushTab]);

  const exportJsonBackup = useCallback(() => {
    const currentSchool = latestSchoolRef.current;
    if (!currentSchool) return;
    const payload: BackupPayload = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      school: currentSchool,
      items: latestItemsRef.current,
      customRefs: latestCustomRefsRef.current,
      honorEntries: latestHonorRef.current,
      ulanganEntries: latestUlanganRef.current,
      customKegiatan: latestKegiatanChunksRef.current.flatMap((c) => c.items),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Cadangan_RKAS_${currentSchool.tahun_anggaran}_${currentSchool.npsn}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  const restoreJsonBackup = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      const currentSchool = latestSchoolRef.current;
      if (!firebaseUser || !currentSchool) {
        return { ok: false, message: 'Sesi sekolah belum aktif.' };
      }
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as BackupPayload;
        if (!parsed.school || !Array.isArray(parsed.items)) {
          return { ok: false, message: 'Format berkas cadangan JSON tidak valid.' };
        }
        const nextSchool: SchoolProfile = {
          ...currentSchool,
          ...parsed.school,
          id: currentSchool.id,
          ownerUid: firebaseUser.uid,
        };
        const nextItems = parsed.items.map((raw) =>
          recalcBudgetItem({
            ...raw,
            id: sanitizeId(raw.id || `item_${Math.random().toString(36).slice(2, 9)}`),
            schoolId: currentSchool.id,
            ownerUid: firebaseUser.uid,
          })
        );
        latestSchoolRef.current = nextSchool;
        latestItemsRef.current = nextItems;
        setSchool(nextSchool);
        setItems(nextItems);
        await flushTab('SCHOOL');
        await flushTab('BUDGET_ITEMS');

        if (Array.isArray(parsed.honorEntries)) {
          const nextHonor = parsed.honorEntries.map((h) => ({
            ...h,
            schoolId: currentSchool.id,
            ownerUid: firebaseUser.uid,
          }));
          latestHonorRef.current = nextHonor;
          setHonorEntries(nextHonor);
          await flushTab('HONOR');
        }
        if (Array.isArray(parsed.ulanganEntries)) {
          const nextUlangan = parsed.ulanganEntries.map((u) => ({
            ...u,
            schoolId: currentSchool.id,
            ownerUid: firebaseUser.uid,
          }));
          latestUlanganRef.current = nextUlangan;
          setUlanganEntries(nextUlangan);
          await flushTab('ULANGAN');
        }
        return {
          ok: true,
          message: `Berhasil memulihkan ${nextItems.length} rincian anggaran ke Google Sheets.`,
        };
      } catch (err) {
        setSavingState('error');
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Gagal memulihkan cadangan ke Google Sheets.',
        };
      }
    },
    [firebaseUser, flushTab]
  );

  return {
    authReady,
    needsAuth,
    authExpired,
    firebaseUser,
    accessToken,
    userProfile,
    activeRoleView,
    setActiveRoleView,
    spreadsheetId,
    spreadsheetTitle,
    spreadsheetUrl: spreadsheetId ? getSpreadsheetUrl(spreadsheetId) : null,
    sheetError,
    schoolReadyState,
    needsSchoolSetup: schoolReadyState === 'needs_setup',
    needsSpreadsheetSetup: !spreadsheetId || schoolReadyState === 'disconnected',
    school,
    items,
    honorEntries,
    ulanganEntries,
    customRefs,
    allSchoolRefs,
    uploadedFileGroups,
    mergedKegiatanList,
    uploadedKegiatanGroups,
    raporInitialData,
    loadingData,
    savingState,
    hasUnsavedChanges,
    lastSavedAt,
    signInWithGoogle,
    signOutAccount,
    createNewSpreadsheet,
    connectExistingSpreadsheet,
    disconnectSpreadsheet,
    reloadFromSpreadsheet,
    initializeSchool,
    updateSchoolProfile,
    saveAllToSpreadsheet,
    setBudgetItemsDirectly,
    addBudgetItem,
    updateBudgetItem,
    deleteBudgetItem,
    resetWorksheet,
    updateItemRevision,
    duplicateBudgetItems,
    editItemAndKegiatan,
    reassignKegiatanGroup,
    addHonorEntry,
    updateHonorEntry,
    deleteHonorEntry,
    syncHonorToWorksheet,
    addUlanganEntry,
    addUlanganTemplateKelas1To6,
    updateUlanganEntry,
    deleteUlanganEntry,
    syncUlanganToWorksheet,
    addCustomRef,
    deleteCustomRef,
    importCatalogFromExcel,
    deleteUploadedBatch,
    deleteCatalogItem,
    clearCatalogByCategory,
    importKegiatanFromExcel,
    addOrUpdateManualKegiatan,
    deleteManualKegiatan,
    deleteKegiatanBatch,
    clearUploadedKegiatan,
    exportJsonBackup,
    restoreJsonBackup,
    handleSheetsError,
  };
}
