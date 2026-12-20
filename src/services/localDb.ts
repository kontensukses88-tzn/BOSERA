import {
  BudgetItem,
  HonorEntry,
  RefRekeningBarang,
  SchoolProfile,
  UlanganEntry,
} from '../types/rkas';
import {
  CatalogChunkRecord,
  KegiatanChunkRecord,
  RaporSpreadsheetData,
} from './sheetsDb';

const DB_NAME = 'si_rkas_2027_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

export interface GasSyncConfig {
  webAppUrl: string;
  sheetTitle: string;
  sheetUrl: string;
  lastSyncedAt: string | null;
}

export interface LocalWorkspaceSnapshot {
  school: SchoolProfile | null;
  items: BudgetItem[];
  honorEntries: HonorEntry[];
  ulanganEntries: UlanganEntry[];
  customRefs: RefRekeningBarang[];
  catalogChunks: CatalogChunkRecord[];
  kegiatanChunks: KegiatanChunkRecord[];
  rapor: RaporSpreadsheetData;
  gasConfig: GasSyncConfig | null;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Gagal membuka database lokal browser.'));
    };
  });

  return dbPromise;
}

export async function dbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error || new Error(`Gagal membaca "${key}" dari penyimpanan lokal.`));
  });
}

export async function dbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error(`Gagal menyimpan "${key}" ke penyimpanan lokal.`));
  });
}

export async function dbDelete(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error(`Gagal menghapus "${key}" dari penyimpanan lokal.`));
  });
}

const EMPTY_RAPOR: RaporSpreadsheetData = {
  meta: null,
  keseluruhan: [],
  prioritas: [],
  rkjpRows: [],
  rktRows: [],
};

export async function loadWorkspaceFromLocalDb(): Promise<LocalWorkspaceSnapshot> {
  const [
    school,
    items,
    honorEntries,
    ulanganEntries,
    customRefs,
    catalogChunks,
    kegiatanChunks,
    rapor,
    gasConfig,
  ] = await Promise.all([
    dbGet<SchoolProfile>('school'),
    dbGet<BudgetItem[]>('items'),
    dbGet<HonorEntry[]>('honorEntries'),
    dbGet<UlanganEntry[]>('ulanganEntries'),
    dbGet<RefRekeningBarang[]>('customRefs'),
    dbGet<CatalogChunkRecord[]>('catalogChunks'),
    dbGet<KegiatanChunkRecord[]>('kegiatanChunks'),
    dbGet<RaporSpreadsheetData>('rapor'),
    dbGet<GasSyncConfig>('gasConfig'),
  ]);

  return {
    school,
    items: Array.isArray(items) ? items : [],
    honorEntries: Array.isArray(honorEntries) ? honorEntries : [],
    ulanganEntries: Array.isArray(ulanganEntries) ? ulanganEntries : [],
    customRefs: Array.isArray(customRefs) ? customRefs : [],
    catalogChunks: Array.isArray(catalogChunks) ? catalogChunks : [],
    kegiatanChunks: Array.isArray(kegiatanChunks) ? kegiatanChunks : [],
    rapor: rapor || EMPTY_RAPOR,
    gasConfig,
  };
}
