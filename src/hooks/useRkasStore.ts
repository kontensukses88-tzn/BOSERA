import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  dbDelete,
  dbGet,
  dbSet,
  GasSyncConfig,
  loadWorkspaceFromLocalDb,
} from '../services/localDb';
import {
  buildRealizedItemLocks,
  EMPTY_REALISASI_STATE,
  RealisasiLockedSnapshot,
  RealisasiStoreState,
  RealisasiTransaction,
  RealizedItemLockInfo,
} from '../types/realisasi';
import {
  CatalogChunkRecord,
  KegiatanChunkRecord,
  MAX_IMPORT_ROWS,
  RaporSpreadsheetData,
  serializeBudgetItemRow,
  serializeCatalogChunks,
  serializeCustomRefRow,
  serializeHonorRow,
  serializeKegiatanChunks,
  serializeRaporMetaRows,
  serializeRaporRows,
  serializeRealisasiDanaRows,
  serializeRealisasiMetaRows,
  serializeRealisasiTxRows,
  serializeRealisasiVendorRows,
  serializeSchoolRow,
  serializeUlanganRow,
  SheetTabKey,
} from '../services/sheetsDb';
import {
  pingGasEndpoint,
  pullAllFromGas,
  pushAllTabsToGas,
} from '../services/sheetsGas';
import {
  BackupPayload,
  BudgetItem,
  HonorEntry,
  HonorKelompok,
  RefKegiatan,
  RefRekeningBarang,
  SchoolProfile,
  UlanganEntry,
  UserRole,
} from '../types/rkas';
import { REF_KEGIATAN_LIST } from '../data/refKegiatan';
import {
  repairBudgetItemCodes,
  repairHonorEntryStrings,
  repairRefKegiatanCodes,
  repairSchoolProfileStrings,
} from '../utils/codeRepair';
import { normalizeKodeKegiatan } from '../utils/importKegiatanExcel';
import { matchesAnalysisCategory } from '../utils/rkasAnalysis';
import {
  createDefaultSchoolProfile,
  createEmptyMonths,
  createStarterBudgetItems,
  recalcBudgetItem,
} from '../utils/rkasMath';

const DEFAULT_OWNER_UID = 'local_school';
const DEFAULT_SCHOOL_ID = 'school_sdn2_padasuka_2027';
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

type LocalStoreKey =
  | 'school'
  | 'items'
  | 'honorEntries'
  | 'ulanganEntries'
  | 'customRefs'
  | 'catalogChunks'
  | 'kegiatanChunks'
  | 'rapor';

export function useRkasStore() {
  const [activeRoleView, setActiveRoleView] = useState<UserRole>('bendahara');
  const [storageError, setStorageError] = useState<string | null>(null);
  const [gasConfig, setGasConfig] = useState<GasSyncConfig | null>(null);

  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [items, setItems] = useState<BudgetItem[]>([]);
  const [honorEntries, setHonorEntries] = useState<HonorEntry[]>([]);
  const [ulanganEntries, setUlanganEntries] = useState<UlanganEntry[]>([]);
  const [customRefs, setCustomRefs] = useState<RefRekeningBarang[]>([]);
  const [catalogChunks, setCatalogChunks] = useState<CatalogChunkRecord[]>([]);
  const [kegiatanChunks, setKegiatanChunks] = useState<KegiatanChunkRecord[]>([]);
  const [raporInitialData, setRaporInitialData] = useState<RaporSpreadsheetData>(EMPTY_RAPOR);

  const [loadingData, setLoadingData] = useState(true);
  const [lockedSnapshot, setLockedSnapshot] = useState<RealisasiLockedSnapshot | null>(null);
  const [realizedItemLocks, setRealizedItemLocks] = useState<Record<string, RealizedItemLockInfo>>({});
  const [realisasiSyncVersion, setRealisasiSyncVersion] = useState(0);
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const latestSchoolRef = useRef<SchoolProfile | null>(null);
  const latestItemsRef = useRef<BudgetItem[]>([]);
  const latestHonorRef = useRef<HonorEntry[]>([]);
  const latestUlanganRef = useRef<UlanganEntry[]>([]);
  const latestCustomRefsRef = useRef<RefRekeningBarang[]>([]);
  const latestCatalogChunksRef = useRef<CatalogChunkRecord[]>([]);
  const latestKegiatanChunksRef = useRef<KegiatanChunkRecord[]>([]);
  const latestRaporRef = useRef<RaporSpreadsheetData>(EMPTY_RAPOR);
  const latestGasConfigRef = useRef<GasSyncConfig | null>(null);
  const latestRealizedLocksRef = useRef<Record<string, RealizedItemLockInfo>>({});

  const dirtyKeysRef = useRef<Set<LocalStoreKey>>(new Set());
  const debounceTimersRef = useRef<Map<LocalStoreKey, ReturnType<typeof setTimeout>>>(new Map());

  latestSchoolRef.current = school;
  latestItemsRef.current = items;
  latestHonorRef.current = honorEntries;
  latestUlanganRef.current = ulanganEntries;
  latestCustomRefsRef.current = customRefs;
  latestCatalogChunksRef.current = catalogChunks;
  latestKegiatanChunksRef.current = kegiatanChunks;
  latestRaporRef.current = raporInitialData;
  latestGasConfigRef.current = gasConfig;
  latestRealizedLocksRef.current = realizedItemLocks;

  const syncRealizedItemLocks = useCallback((transactions: RealisasiTransaction[]) => {
    const nextLocks = buildRealizedItemLocks(transactions);
    latestRealizedLocksRef.current = nextLocks;
    setRealizedItemLocks(nextLocks);
  }, []);

  const clearAllTimers = useCallback(() => {
    for (const t of debounceTimersRef.current.values()) clearTimeout(t);
    debounceTimersRef.current.clear();
  }, []);

  const handleStorageError = useCallback((err: unknown, fallbackMessage: string): string => {
    const msg = err instanceof Error ? err.message : fallbackMessage;
    setStorageError(msg);
    return msg;
  }, []);

  const flushKey = useCallback(
    async (key: LocalStoreKey): Promise<void> => {
      const prevTimer = debounceTimersRef.current.get(key);
      if (prevTimer) {
        clearTimeout(prevTimer);
        debounceTimersRef.current.delete(key);
      }

      let value: unknown;
      if (key === 'school') value = latestSchoolRef.current;
      else if (key === 'items') value = latestItemsRef.current;
      else if (key === 'honorEntries') value = latestHonorRef.current;
      else if (key === 'ulanganEntries') value = latestUlanganRef.current;
      else if (key === 'customRefs') value = latestCustomRefsRef.current;
      else if (key === 'catalogChunks') value = latestCatalogChunksRef.current;
      else if (key === 'kegiatanChunks') value = latestKegiatanChunksRef.current;
      else value = latestRaporRef.current;

      setSavingState('saving');
      try {
        await dbSet(key, value);
        dirtyKeysRef.current.delete(key);
        setHasUnsavedChanges(dirtyKeysRef.current.size > 0);
        setLastSavedAt(new Date());
        setSavingState('saved');
        setStorageError(null);
      } catch (err) {
        setSavingState('error');
        const msg = handleStorageError(err, `Gagal menyimpan data "${key}".`);
        throw new Error(msg);
      }
    },
    [handleStorageError]
  );

  const scheduleKeyFlush = useCallback(
    (key: LocalStoreKey, delayMs = 500) => {
      dirtyKeysRef.current.add(key);
      setHasUnsavedChanges(true);
      const prev = debounceTimersRef.current.get(key);
      if (prev) clearTimeout(prev);
      const timer = setTimeout(() => {
        debounceTimersRef.current.delete(key);
        flushKey(key).catch((err) => {
          console.error(`Auto-save failed for ${key}:`, err);
        });
      }, delayMs);
      debounceTimersRef.current.set(key, timer);
    },
    [flushKey]
  );

  // Load workspace immediately from IndexedDB on mount (zero login gate, zero Firebase)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingData(true);
      try {
        const snap = await loadWorkspaceFromLocalDb();
        if (cancelled) return;

        let activeSchool = snap.school;
        let activeItems = snap.items;
        let activeHonor = snap.honorEntries;
        let activeKegiatanChunks = snap.kegiatanChunks;

        if (!activeSchool) {
          activeSchool = createDefaultSchoolProfile(DEFAULT_OWNER_UID, DEFAULT_SCHOOL_ID);
          activeItems = createStarterBudgetItems(DEFAULT_OWNER_UID, DEFAULT_SCHOOL_ID);
          await dbSet('school', activeSchool);
          await dbSet('items', activeItems);
        } else {
          // Auto-heal any legacy records whose ARKAS codes were corrupted into ISO dates by Google Sheets
          const repairSaves: Promise<void>[] = [];

          const schoolRep = repairSchoolProfileStrings(activeSchool);
          if (schoolRep.changed) {
            activeSchool = schoolRep.school;
            repairSaves.push(dbSet('school', activeSchool));
          }

          let itemsChanged = false;
          const healedItems = activeItems.map((it) => {
            const rep = repairBudgetItemCodes(it);
            if (rep.changed) itemsChanged = true;
            return rep.item;
          });
          if (itemsChanged) {
            activeItems = healedItems;
            repairSaves.push(dbSet('items', activeItems));
          }

          let honorChanged = false;
          const healedHonor = activeHonor.map((e) => {
            const rep = repairHonorEntryStrings(e);
            if (rep.changed) honorChanged = true;
            return rep.entry;
          });
          if (honorChanged) {
            activeHonor = healedHonor;
            repairSaves.push(dbSet('honorEntries', activeHonor));
          }

          let kegChanged = false;
          const healedKegiatanChunks = activeKegiatanChunks.map((ch) => {
            let chunkDirty = false;
            const healedList = ch.items.map((k) => {
              const rep = repairRefKegiatanCodes(k);
              if (rep.changed) chunkDirty = true;
              return rep.keg;
            });
            if (!chunkDirty) return ch;
            kegChanged = true;
            return { ...ch, items: healedList };
          });
          if (kegChanged) {
            activeKegiatanChunks = healedKegiatanChunks;
            repairSaves.push(dbSet('kegiatanChunks', activeKegiatanChunks));
          }

          if (repairSaves.length > 0) {
            await Promise.all(repairSaves);
          }
        }

        latestSchoolRef.current = activeSchool;
        latestItemsRef.current = activeItems;
        latestHonorRef.current = activeHonor;
        latestUlanganRef.current = snap.ulanganEntries;
        latestCustomRefsRef.current = snap.customRefs;
        latestCatalogChunksRef.current = snap.catalogChunks;
        latestKegiatanChunksRef.current = activeKegiatanChunks;
        latestRaporRef.current = snap.rapor;
        latestGasConfigRef.current = snap.gasConfig;

        setSchool(activeSchool);
        setItems(activeItems);
        setHonorEntries(activeHonor);
        setUlanganEntries(snap.ulanganEntries);
        setCustomRefs(snap.customRefs);
        setCatalogChunks(snap.catalogChunks);
        setKegiatanChunks(activeKegiatanChunks);
        setRaporInitialData(snap.rapor);
        setGasConfig(snap.gasConfig);

        const [savedSnap, savedRealisasi] = await Promise.all([
          dbGet<RealisasiLockedSnapshot>('rkasLockedSnapshot'),
          dbGet<RealisasiStoreState>('realisasiData'),
        ]);
        const initialLocks = buildRealizedItemLocks(savedRealisasi?.transactions);
        latestRealizedLocksRef.current = initialLocks;
        setRealizedItemLocks(initialLocks);

        if (savedSnap && Array.isArray(savedSnap.items)) {
          setLockedSnapshot(savedSnap);
        } else if (activeSchool.status_pengesahan === 'disetujui') {
          const sources = activeSchool.sumber_dana_list || [];
          const pT1 =
            sources.length > 0
              ? sources.reduce((a, b) => a + (Number(b.pagu_tahap_1) || 0), 0)
              : Number(activeSchool.pagu_tahap_1) || 0;
          const pT2 =
            sources.length > 0
              ? sources.reduce((a, b) => a + (Number(b.pagu_tahap_2) || 0), 0)
              : Number(activeSchool.pagu_tahap_2) || 0;
          const autoSnap: RealisasiLockedSnapshot = {
            lockedAt: activeSchool.tgl_pengesahan || new Date().toISOString().slice(0, 10),
            tahunAnggaran: activeSchool.tahun_anggaran,
            totalPagu: pT1 + pT2,
            paguT1: pT1,
            paguT2: pT2,
            items: JSON.parse(JSON.stringify(activeItems)),
          };
          setLockedSnapshot(autoSnap);
          await dbSet('rkasLockedSnapshot', autoSnap);
        }

        setStorageError(null);
        setSavingState('saved');
      } catch (err) {
        if (cancelled) return;
        const fallbackSchool = createDefaultSchoolProfile(DEFAULT_OWNER_UID, DEFAULT_SCHOOL_ID);
        const fallbackItems = createStarterBudgetItems(DEFAULT_OWNER_UID, DEFAULT_SCHOOL_ID);
        latestSchoolRef.current = fallbackSchool;
        latestItemsRef.current = fallbackItems;
        setSchool(fallbackSchool);
        setItems(fallbackItems);
        handleStorageError(
          err,
          'Penyimpanan lokal browser (IndexedDB) tidak dapat dibuka. Aplikasi berjalan di memori sementara.'
        );
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    })();

    return () => {
      cancelled = true;
      clearAllTimers();
    };
  }, [clearAllTimers, handleStorageError]);

  const buildSerializedTabsAsync = useCallback(async (): Promise<
    Record<SheetTabKey, Array<Array<string | number>>>
  > => {
    const currentSchool = latestSchoolRef.current;
    const sId = currentSchool?.id || DEFAULT_SCHOOL_ID;
    const oUid = currentSchool?.ownerUid || DEFAULT_OWNER_UID;
    const rapor = latestRaporRef.current;

    const [savedRealisasi, savedSnap] = await Promise.all([
      dbGet<RealisasiStoreState>('realisasiData').catch(() => undefined),
      dbGet<RealisasiLockedSnapshot>('rkasLockedSnapshot').catch(() => undefined),
    ]);
    const realisasi: RealisasiStoreState = savedRealisasi || EMPTY_REALISASI_STATE;
    const snap: RealisasiLockedSnapshot | null = savedSnap || lockedSnapshot || null;

    return {
      SCHOOL: currentSchool ? [serializeSchoolRow(currentSchool)] : [],
      BUDGET_ITEMS: latestItemsRef.current.map(serializeBudgetItemRow),
      HONOR: latestHonorRef.current.map(serializeHonorRow),
      ULANGAN: latestUlanganRef.current.map(serializeUlanganRow),
      CUSTOM_REFS: latestCustomRefsRef.current.map((r) => serializeCustomRefRow(r, sId, oUid)),
      CATALOG_ITEMS: serializeCatalogChunks(latestCatalogChunksRef.current),
      KEGIATAN_ITEMS: serializeKegiatanChunks(latestKegiatanChunksRef.current),
      RAPOR_META: serializeRaporMetaRows(rapor.meta),
      RAPOR_ROWS: serializeRaporRows({
        keseluruhan: rapor.keseluruhan,
        prioritas: rapor.prioritas,
        rkjpRows: rapor.rkjpRows,
        rktRows: rapor.rktRows,
      }),
      REALISASI_TX: serializeRealisasiTxRows(realisasi.transactions || []),
      REALISASI_VENDOR: serializeRealisasiVendorRows(realisasi.vendors || []),
      REALISASI_DANA: serializeRealisasiDanaRows(realisasi.penerimaanDana || []),
      REALISASI_META: serializeRealisasiMetaRows(realisasi, snap),
    };
  }, [lockedSnapshot]);

  const markGasSyncedNow = useCallback(async () => {
    const cfg = latestGasConfigRef.current;
    if (!cfg) return;
    const updatedCfg: GasSyncConfig = {
      ...cfg,
      lastSyncedAt: new Date().toISOString(),
    };
    latestGasConfigRef.current = updatedCfg;
    setGasConfig(updatedCfg);
    await dbSet('gasConfig', updatedCfg).catch(() => {});
    setSavingState('saved');
    setLastSavedAt(new Date());
  }, []);

  const connectGasSheet = useCallback(
    async (rawUrl: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await pingGasEndpoint(rawUrl);
        const cfg: GasSyncConfig = {
          webAppUrl: res.normalizedUrl,
          sheetTitle: res.title,
          sheetUrl: res.url,
          lastSyncedAt: latestGasConfigRef.current?.lastSyncedAt || null,
        };
        latestGasConfigRef.current = cfg;
        setGasConfig(cfg);
        await dbSet('gasConfig', cfg);
        return {
          ok: true,
          message: `Berhasil terhubung ke Google Sheets "${res.title}" tanpa login.`,
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error ? err.message : 'Gagal menghubungi URL Google Apps Script.',
        };
      }
    },
    []
  );

  const disconnectGasSheet = useCallback(async () => {
    latestGasConfigRef.current = null;
    setGasConfig(null);
    try {
      await dbDelete('gasConfig');
    } catch {
      // Ignore delete errors
    }
  }, []);

  const pushAllToGasSheet = useCallback(
    async (
      onProgress?: (tabName: string, current: number, total: number) => void
    ): Promise<{ ok: boolean; message: string }> => {
      const cfg = latestGasConfigRef.current;
      if (!cfg?.webAppUrl) {
        return { ok: false, message: 'URL Google Apps Script belum dihubungkan.' };
      }
      setSavingState('saving');
      try {
        const tabsPayload = await buildSerializedTabsAsync();
        const pushRes = await pushAllTabsToGas(cfg.webAppUrl, tabsPayload, onProgress);
        const updatedCfg: GasSyncConfig = {
          ...cfg,
          lastSyncedAt: new Date().toISOString(),
        };
        latestGasConfigRef.current = updatedCfg;
        setGasConfig(updatedCfg);
        await dbSet('gasConfig', updatedCfg);
        setSavingState('saved');
        setLastSavedAt(new Date());
        if (pushRes.skippedRealisasiTabs) {
          return {
            ok: true,
            message: `9 tab utama berhasil dikirim ke "${cfg.sheetTitle}". Untuk ikut menyimpan 4 tab Realisasi Anggaran, perbarui Kode Apps Script ke versi v3 lalu Deploy versi baru.`,
          };
        }
        return {
          ok: true,
          message: `Seluruh 13 tab (termasuk 4 tab Realisasi Anggaran) berhasil dikirim ke Google Sheets "${cfg.sheetTitle}".`,
        };
      } catch (err) {
        setSavingState('error');
        return {
          ok: false,
          message:
            err instanceof Error ? err.message : 'Gagal mengirim data ke Google Sheets.',
        };
      }
    },
    [buildSerializedTabsAsync]
  );

  const pullAllFromGasSheet = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const cfg = latestGasConfigRef.current;
    if (!cfg?.webAppUrl) {
      return { ok: false, message: 'URL Google Apps Script belum dihubungkan.' };
    }
    setLoadingData(true);
    try {
      const data = await pullAllFromGas(cfg.webAppUrl);
      const nextSchool =
        data.school || createDefaultSchoolProfile(DEFAULT_OWNER_UID, DEFAULT_SCHOOL_ID);

      latestSchoolRef.current = nextSchool;
      latestItemsRef.current = data.items;
      latestHonorRef.current = data.honorEntries;
      latestUlanganRef.current = data.ulanganEntries;
      latestCustomRefsRef.current = data.customRefs;
      latestCatalogChunksRef.current = data.catalogChunks;
      latestKegiatanChunksRef.current = data.kegiatanChunks;
      latestRaporRef.current = data.rapor;

      setSchool(nextSchool);
      setItems(data.items);
      setHonorEntries(data.honorEntries);
      setUlanganEntries(data.ulanganEntries);
      setCustomRefs(data.customRefs);
      setCatalogChunks(data.catalogChunks);
      setKegiatanChunks(data.kegiatanChunks);
      setRaporInitialData(data.rapor);

      const dbWrites: Promise<unknown>[] = [
        dbSet('school', nextSchool),
        dbSet('items', data.items),
        dbSet('honorEntries', data.honorEntries),
        dbSet('ulanganEntries', data.ulanganEntries),
        dbSet('customRefs', data.customRefs),
        dbSet('catalogChunks', data.catalogChunks),
        dbSet('kegiatanChunks', data.kegiatanChunks),
        dbSet('rapor', data.rapor),
      ];
      if (data.hasRealisasiTabs && data.realisasi) {
        dbWrites.push(dbSet('realisasiData', data.realisasi));
        const pulledLocks = buildRealizedItemLocks(data.realisasi.transactions);
        latestRealizedLocksRef.current = pulledLocks;
        setRealizedItemLocks(pulledLocks);
        if (data.lockedSnapshot) {
          setLockedSnapshot(data.lockedSnapshot);
          dbWrites.push(dbSet('rkasLockedSnapshot', data.lockedSnapshot));
        }
        setRealisasiSyncVersion((v) => v + 1);
      }
      await Promise.all(dbWrites);

      const updatedCfg: GasSyncConfig = {
        ...cfg,
        sheetTitle: data.title || cfg.sheetTitle,
        sheetUrl: data.sheetUrl || cfg.sheetUrl,
        lastSyncedAt: new Date().toISOString(),
      };
      latestGasConfigRef.current = updatedCfg;
      setGasConfig(updatedCfg);
      await dbSet('gasConfig', updatedCfg);

      dirtyKeysRef.current.clear();
      setHasUnsavedChanges(false);
      setSavingState('saved');
      setLastSavedAt(new Date());
      setStorageError(null);

      return {
        ok: true,
        message: `Berhasil menarik ${data.items.length} rincian anggaran dari Google Sheets "${updatedCfg.sheetTitle}".`,
      };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error ? err.message : 'Gagal menarik data dari Google Sheets.',
      };
    } finally {
      setLoadingData(false);
    }
  }, []);

  const persistRaporData = useCallback(
    async (next: RaporSpreadsheetData) => {
      latestRaporRef.current = next;
      setRaporInitialData(next);
      await flushKey('rapor');
    },
    [flushKey]
  );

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
      await flushKey('school');
    },
    [flushKey]
  );

  const saveAllNow = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    clearAllTimers();
    setSavingState('saving');
    try {
      await Promise.all([
        flushKey('school'),
        flushKey('items'),
        flushKey('honorEntries'),
        flushKey('ulanganEntries'),
        flushKey('customRefs'),
        flushKey('catalogChunks'),
        flushKey('kegiatanChunks'),
        flushKey('rapor'),
      ]);

      if (latestGasConfigRef.current?.webAppUrl) {
        const pushRes = await pushAllToGasSheet();
        if (!pushRes.ok) {
          return {
            ok: false,
            message: `Tersimpan di browser, namun gagal sinkron ke Google Sheets: ${pushRes.message}`,
          };
        }
        return {
          ok: true,
          message: `Tersimpan lokal & tersinkron ke Google Sheets (${latestItemsRef.current.length} rincian).`,
        };
      }

      return {
        ok: true,
        message: `Data tersimpan otomatis di penyimpanan lokal browser (${latestItemsRef.current.length} rincian anggaran).`,
      };
    } catch (err) {
      setSavingState('error');
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal menyimpan data.',
      };
    }
  }, [clearAllTimers, flushKey, pushAllToGasSheet]);

  const setBudgetItemsDirectly = useCallback(
    async (nextList: BudgetItem[]) => {
      const sorted = [...nextList].sort((a, b) =>
        a.kode_anggaran.localeCompare(b.kode_anggaran)
      );
      latestItemsRef.current = sorted;
      setItems(sorted);
      await flushKey('items');
    },
    [flushKey]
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
      if (!currentSchool || currentSchool.status_pengesahan === 'disetujui') return;
      const itemId = sanitizeId(`item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
      const harga =
        overrideHarga !== undefined && overrideHarga >= 0 ? overrideHarga : barang.harga_satuan;

      const newItem: BudgetItem = recalcBudgetItem({
        id: itemId,
        schoolId: currentSchool.id,
        ownerUid: currentSchool.ownerUid || DEFAULT_OWNER_UID,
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
    [setBudgetItemsDirectly]
  );

  const addBudgetItemsBatch = useCallback(
    async (
      kegiatan: RefKegiatan,
      entries: Array<{
        barang: RefRekeningBarang;
        uraianCustom: string;
        overrideHarga?: number;
      }>,
      sumberDana: string
    ) => {
      const currentSchool = latestSchoolRef.current;
      if (
        !currentSchool ||
        entries.length === 0 ||
        currentSchool.status_pengesahan === 'disetujui'
      )
        return;
      const now = Date.now();
      const newItems: BudgetItem[] = entries.map((entry, idx) => {
        const { barang, uraianCustom, overrideHarga } = entry;
        const itemId = sanitizeId(
          `item_${now}_${idx}_${Math.random().toString(36).slice(2, 7)}`
        );
        const harga =
          overrideHarga !== undefined && overrideHarga >= 0
            ? overrideHarga
            : barang.harga_satuan;

        return recalcBudgetItem({
          id: itemId,
          schoolId: currentSchool.id,
          ownerUid: currentSchool.ownerUid || DEFAULT_OWNER_UID,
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
          uraian_custom: (uraianCustom || '').slice(0, 300),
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
      });

      await setBudgetItemsDirectly([...latestItemsRef.current, ...newItems]);
    },
    [setBudgetItemsDirectly]
  );

  const updateBudgetItem = useCallback(
    (itemId: string, updater: (prev: BudgetItem) => BudgetItem, immediate = false) => {
      if (latestSchoolRef.current?.status_pengesahan === 'disetujui') return;
      const currentList = latestItemsRef.current;
      const target = currentList.find((it) => it.id === itemId);
      if (!target) return;

      const candidate = recalcBudgetItem(updater(target));
      const lock = latestRealizedLocksRef.current[itemId];
      let toSave = candidate;

      if (lock && lock.months.length > 0) {
        const nextMonths = { ...candidate.months };
        for (const m of lock.months) {
          const mKey = String(m);
          if (target.months[mKey]) {
            nextMonths[mKey] = { ...target.months[mKey] };
          }
        }
        toSave = recalcBudgetItem({
          ...candidate,
          satuan_default: target.satuan_default,
          harga_satuan: target.harga_satuan,
          months: nextMonths,
        });
      }

      const nextList = currentList.map((it) => (it.id === itemId ? toSave : it));
      latestItemsRef.current = nextList;
      setItems(nextList);

      if (immediate) {
        flushKey('items').catch((err) => console.error(err));
      } else {
        scheduleKeyFlush('items', 500);
      }
    },
    [flushKey, scheduleKeyFlush]
  );

  const deleteBudgetItem = useCallback(
    async (itemId: string) => {
      if (latestSchoolRef.current?.status_pengesahan === 'disetujui') return;
      if (latestRealizedLocksRef.current[itemId]) return;
      const nextList = latestItemsRef.current.filter((it) => it.id !== itemId);
      await setBudgetItemsDirectly(nextList);
    },
    [setBudgetItemsDirectly]
  );

  const resetWorksheet = useCallback(
    async (mode: 'RESET_VOLUMES' | 'CLEAR_ALL' | 'RESTORE_TEMPLATE') => {
      const currentSchool = latestSchoolRef.current;
      if (!currentSchool || currentSchool.status_pengesahan === 'disetujui') return;
      const locks = latestRealizedLocksRef.current;

      const zeroUnrealizedMonthsOnly = (it: BudgetItem): BudgetItem => {
        const lockedMonths = new Set(locks[it.id]?.months || []);
        const empty = createEmptyMonths(it.satuan_default, it.harga_satuan);
        for (const m of lockedMonths) {
          const mKey = String(m);
          if (it.months[mKey]) empty[mKey] = { ...it.months[mKey] };
        }
        return recalcBudgetItem({ ...it, months: empty });
      };

      if (mode === 'RESET_VOLUMES') {
        const nextList = latestItemsRef.current.map((it) =>
          locks[it.id]?.months?.length ? zeroUnrealizedMonthsOnly(it) : recalcBudgetItem({
            ...it,
            months: createEmptyMonths(it.satuan_default, it.harga_satuan),
          })
        );
        await setBudgetItemsDirectly(nextList);
      } else if (mode === 'CLEAR_ALL') {
        const preservedLocked = latestItemsRef.current
          .filter((it) => Boolean(locks[it.id]?.months?.length))
          .map(zeroUnrealizedMonthsOnly);
        await setBudgetItemsDirectly(preservedLocked);
      } else {
        if (Object.values(locks).some((l) => l.months.length > 0)) return;
        const starterItems = createStarterBudgetItems(
          currentSchool.ownerUid || DEFAULT_OWNER_UID,
          currentSchool.id
        );
        await setBudgetItemsDirectly(starterItems);
      }
    },
    [setBudgetItemsDirectly]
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
      if (!currentSchool || requests.length === 0) return 0;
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
            ownerUid: currentSchool.ownerUid || DEFAULT_OWNER_UID,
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
    [setBudgetItemsDirectly]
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
      if (latestRealizedLocksRef.current[itemId]) return;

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
      const locks = latestRealizedLocksRef.current;
      const nextList = latestItemsRef.current.map((it) => {
        if (it.kode_kegiatan !== sourceKodeKegiatan) return it;
        if (locks[it.id]) return it;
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
      await flushKey('customRefs');
    },
    [flushKey]
  );

  const deleteCustomRef = useCallback(
    async (refId: string) => {
      const nextList = latestCustomRefsRef.current.filter((r) => r.id !== refId);
      latestCustomRefsRef.current = nextList;
      setCustomRefs(nextList);
      await flushKey('customRefs');
    },
    [flushKey]
  );

  const addHonorEntry = useCallback(
    async (
      kelompok: HonorKelompok,
      initial?: Partial<Pick<HonorEntry, 'nama' | 'nuptk' | 'jabatan' | 'honor_per_bulan'>>
    ) => {
      const currentSchool = latestSchoolRef.current;
      if (!currentSchool) return;
      const entryId = sanitizeId(`hnr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const honorBulan = Math.max(0, Math.round(Number(initial?.honor_per_bulan) || 0));
      const newEntry: HonorEntry = {
        id: entryId,
        schoolId: currentSchool.id,
        ownerUid: currentSchool.ownerUid || DEFAULT_OWNER_UID,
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
      await flushKey('honorEntries');
    },
    [flushKey]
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
        flushKey('honorEntries').catch((err) => console.error(err));
      } else {
        scheduleKeyFlush('honorEntries', 500);
      }
    },
    [flushKey, scheduleKeyFlush]
  );

  const deleteHonorEntry = useCallback(
    async (entryId: string) => {
      const nextList = latestHonorRef.current.filter((e) => e.id !== entryId);
      latestHonorRef.current = nextList;
      setHonorEntries(nextList);
      await flushKey('honorEntries');
    },
    [flushKey]
  );

  const syncHonorToWorksheet = useCallback(
    async (options: {
      replaceExistingHonor: boolean;
      sumberDana?: string;
    }): Promise<{ syncedCount: number; skippedCount: number; totalAnnual: number }> => {
      const currentSchool = latestSchoolRef.current;
      if (!currentSchool) {
        return { syncedCount: 0, skippedCount: 0, totalAnnual: 0 };
      }
      await flushKey('honorEntries');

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

      const sumberDana = (options.sumberDana || currentSchool.sumber_dana || 'BOSP Reguler').slice(0, 80);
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
          ownerUid: currentSchool.ownerUid || DEFAULT_OWNER_UID,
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
    [flushKey, kegiatanChunks.length, mergedKegiatanList, setBudgetItemsDirectly]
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
      if (!currentSchool) return;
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
        ownerUid: currentSchool.ownerUid || DEFAULT_OWNER_UID,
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
      await flushKey('ulanganEntries');
    },
    [flushKey]
  );

  const addUlanganTemplateKelas1To6 = useCallback(async () => {
    const currentSchool = latestSchoolRef.current;
    if (!currentSchool) return;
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
        ownerUid: currentSchool.ownerUid || DEFAULT_OWNER_UID,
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
    await flushKey('ulanganEntries');
  }, [flushKey]);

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
        flushKey('ulanganEntries').catch((err) => console.error(err));
      } else {
        scheduleKeyFlush('ulanganEntries', 500);
      }
    },
    [flushKey, scheduleKeyFlush]
  );

  const deleteUlanganEntry = useCallback(
    async (entryId: string) => {
      const nextList = latestUlanganRef.current.filter((e) => e.id !== entryId);
      latestUlanganRef.current = nextList;
      setUlanganEntries(nextList);
      await flushKey('ulanganEntries');
    },
    [flushKey]
  );

  const syncUlanganToWorksheet = useCallback(
    async (options: {
      replaceExistingUlangan: boolean;
      sumberDana?: string;
    }): Promise<{ syncedCount: number; skippedCount: number; totalAnnual: number }> => {
      const currentSchool = latestSchoolRef.current;
      if (!currentSchool) {
        return { syncedCount: 0, skippedCount: 0, totalAnnual: 0 };
      }
      await flushKey('ulanganEntries');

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
      const sumberDana = (options.sumberDana || currentSchool.sumber_dana || 'BOSP Reguler').slice(0, 80);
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
          ownerUid: currentSchool.ownerUid || DEFAULT_OWNER_UID,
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
    [flushKey, kegiatanChunks.length, mergedKegiatanList, setBudgetItemsDirectly]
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
      if (!latestSchoolRef.current || parsedItems.length === 0) return;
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
        await flushKey('catalogChunks');
      } catch (err) {
        latestCatalogChunksRef.current = prevChunks;
        setCatalogChunks(prevChunks);
        throw err;
      }
    },
    [flushKey]
  );

  const deleteUploadedBatch = useCallback(
    async (chunkIds: string[]) => {
      const idSet = new Set(chunkIds);
      const nextChunks = latestCatalogChunksRef.current.filter((c) => !idSet.has(c.id));
      latestCatalogChunksRef.current = nextChunks;
      setCatalogChunks(nextChunks);
      await flushKey('catalogChunks');
    },
    [flushKey]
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
        await flushKey('catalogChunks');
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
    [deleteCustomRef, flushKey, updateSchoolProfile]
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
        await flushKey('catalogChunks');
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
        await flushKey('catalogChunks');
      }

      if (target !== 'UPLOADED_ONLY') {
        const remainingCustom =
          target === 'ALL'
            ? []
            : latestCustomRefsRef.current.filter((r) => r.kategori !== target);
        latestCustomRefsRef.current = remainingCustom;
        setCustomRefs(remainingCustom);
        await flushKey('customRefs');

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
    [flushKey, updateSchoolProfile]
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
      if (!latestSchoolRef.current || parsedItems.length === 0) return;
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
        await flushKey('kegiatanChunks');
      } catch (err) {
        latestKegiatanChunksRef.current = prevChunks;
        setKegiatanChunks(prevChunks);
        throw err;
      }
    },
    [flushKey]
  );

  const addOrUpdateManualKegiatan = useCallback(
    async (
      input: Omit<RefKegiatan, 'id' | 'isCustom' | 'sourceType'>,
      editingItemId?: string
    ) => {
      if (!latestSchoolRef.current) return;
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
      await flushKey('kegiatanChunks');
    },
    [flushKey]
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
      await flushKey('kegiatanChunks');
    },
    [flushKey]
  );

  const deleteKegiatanBatch = useCallback(
    async (chunkIds: string[]) => {
      const idSet = new Set(chunkIds);
      const nextChunks = latestKegiatanChunksRef.current.filter((c) => !idSet.has(c.id));
      latestKegiatanChunksRef.current = nextChunks;
      setKegiatanChunks(nextChunks);
      await flushKey('kegiatanChunks');
    },
    [flushKey]
  );

  const clearUploadedKegiatan = useCallback(async () => {
    const nextChunks = latestKegiatanChunksRef.current.filter(
      (c) => c.id === MANUAL_KEGIATAN_CHUNK_ID
    );
    latestKegiatanChunksRef.current = nextChunks;
    setKegiatanChunks(nextChunks);
    await flushKey('kegiatanChunks');
  }, [flushKey]);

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
      if (!currentSchool) {
        return { ok: false, message: 'Data sekolah belum siap.' };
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
          ownerUid: currentSchool.ownerUid || DEFAULT_OWNER_UID,
        };
        const nextItems = parsed.items.map((raw) =>
          recalcBudgetItem({
            ...raw,
            id: sanitizeId(raw.id || `item_${Math.random().toString(36).slice(2, 9)}`),
            schoolId: currentSchool.id,
            ownerUid: currentSchool.ownerUid || DEFAULT_OWNER_UID,
          })
        );
        latestSchoolRef.current = nextSchool;
        latestItemsRef.current = nextItems;
        setSchool(nextSchool);
        setItems(nextItems);
        await flushKey('school');
        await flushKey('items');

        if (Array.isArray(parsed.honorEntries)) {
          const nextHonor = parsed.honorEntries.map((h) => ({
            ...h,
            schoolId: currentSchool.id,
            ownerUid: currentSchool.ownerUid || DEFAULT_OWNER_UID,
          }));
          latestHonorRef.current = nextHonor;
          setHonorEntries(nextHonor);
          await flushKey('honorEntries');
        }
        if (Array.isArray(parsed.ulanganEntries)) {
          const nextUlangan = parsed.ulanganEntries.map((u) => ({
            ...u,
            schoolId: currentSchool.id,
            ownerUid: currentSchool.ownerUid || DEFAULT_OWNER_UID,
          }));
          latestUlanganRef.current = nextUlangan;
          setUlanganEntries(nextUlangan);
          await flushKey('ulanganEntries');
        }
        return {
          ok: true,
          message: `Berhasil memulihkan ${nextItems.length} rincian anggaran dari cadangan JSON.`,
        };
      } catch (err) {
        setSavingState('error');
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Gagal memulihkan cadangan JSON.',
        };
      }
    },
    [flushKey]
  );

  const lockBudget = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const currentSchool = latestSchoolRef.current;
    if (!currentSchool) return { ok: false, message: 'Profil sekolah belum siap.' };
    clearAllTimers();
    await flushKey('items');

    const currentItems = latestItemsRef.current;
    const sources = currentSchool.sumber_dana_list || [];
    const paguT1 =
      sources.length > 0
        ? sources.reduce((a, b) => a + (Number(b.pagu_tahap_1) || 0), 0)
        : Number(currentSchool.pagu_tahap_1) || 0;
    const paguT2 =
      sources.length > 0
        ? sources.reduce((a, b) => a + (Number(b.pagu_tahap_2) || 0), 0)
        : Number(currentSchool.pagu_tahap_2) || 0;
    const totalPagu = paguT1 + paguT2;

    const belanjaT1 = currentItems.reduce((a, b) => a + (Number(b.total_tahap_1) || 0), 0);
    const belanjaT2 = currentItems.reduce((a, b) => a + (Number(b.total_tahap_2) || 0), 0);
    const sisaT1 = paguT1 - belanjaT1;
    const sisaT2 = paguT2 - belanjaT2;
    const sisaTotal = totalPagu - (belanjaT1 + belanjaT2);

    if (totalPagu <= 0) {
      return { ok: false, message: 'Total pagu harus lebih dari Rp 0 sebelum dikunci.' };
    }
    if (sisaTotal !== 0 || sisaT1 < 0 || sisaT2 < 0) {
      return {
        ok: false,
        message: 'Anggaran hanya dapat dikunci jika selisih total Rp 0 dan tidak melebihi pagu Tahap 1 maupun Tahap 2.',
      };
    }

    const today = new Date().toISOString().slice(0, 10);
    const snap: RealisasiLockedSnapshot = {
      lockedAt: today,
      tahunAnggaran: currentSchool.tahun_anggaran,
      totalPagu,
      paguT1,
      paguT2,
      items: JSON.parse(JSON.stringify(currentItems)),
    };

    const nextSchool: SchoolProfile = {
      ...currentSchool,
      status_pengesahan: 'disetujui',
      tgl_pengesahan: today,
    };

    latestSchoolRef.current = nextSchool;
    setSchool(nextSchool);
    setLockedSnapshot(snap);
    await dbSet('school', nextSchool);
    await dbSet('rkasLockedSnapshot', snap);
    setLastSavedAt(new Date());
    setSavingState('saved');
    return {
      ok: true,
      message: 'Anggaran RKAS berhasil dikunci dan siap digunakan pada menu Realisasi Anggaran.',
    };
  }, [clearAllTimers, flushKey]);

  const unlockBudget = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const currentSchool = latestSchoolRef.current;
    if (!currentSchool) return { ok: false, message: 'Profil sekolah belum siap.' };
    const nextSchool: SchoolProfile = {
      ...currentSchool,
      status_pengesahan: 'draft',
    };
    latestSchoolRef.current = nextSchool;
    setSchool(nextSchool);
    await dbSet('school', nextSchool);
    setLastSavedAt(new Date());
    setSavingState('saved');
    const lockedMonthTotal = latestItemsRef.current.reduce(
      (sum, it) => sum + (latestRealizedLocksRef.current[it.id]?.months?.length || 0),
      0
    );
    return {
      ok: true,
      message:
        lockedMonthTotal > 0
          ? `Kunci anggaran dibuka. ${lockedMonthTotal} volume bulan yang sudah masuk Riwayat Transaksi tetap terkunci otomatis (bulan lainnya tetap bisa diubah).`
          : 'Kunci anggaran dibuka. Kertas Kerja RKAS kini dapat diedit kembali.',
    };
  }, []);

  return {
    activeRoleView,
    setActiveRoleView,
    storageError,
    gasConfig,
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
    lockedSnapshot,
    realizedItemLocks,
    syncRealizedItemLocks,
    realisasiSyncVersion,
    loadingData,
    savingState,
    hasUnsavedChanges,
    lastSavedAt,
    connectGasSheet,
    disconnectGasSheet,
    pushAllToGasSheet,
    pullAllFromGasSheet,
    markGasSyncedNow,
    persistRaporData,
    updateSchoolProfile,
    saveAllNow,
    setBudgetItemsDirectly,
    addBudgetItem,
    addBudgetItemsBatch,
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
    lockBudget,
    unlockBudget,
    handleStorageError,
  };
}
