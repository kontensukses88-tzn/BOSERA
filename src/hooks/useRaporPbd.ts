import { useCallback, useEffect, useRef, useState } from 'react';
import { GoogleSessionUser } from '../services/googleAuth';
import {
  RaporSpreadsheetData,
  serializeRaporMetaRows,
  serializeRaporRows,
  writeTabRows,
} from '../services/sheetsDb';
import {
  BudgetItem,
  RaporPbdMeta,
  RaporRkjpRow,
  RaporRktRow,
  RaporRekomRow,
  RefKegiatan,
  RefRekeningBarang,
  SchoolProfile,
} from '../types/rkas';
import { MONTH_NAMES, createEmptyMonths, recalcBudgetItem } from '../utils/rkasMath';
import {
  matchRekomToKegiatanArkas,
  ParsedRaporPbdResult,
  pickDefaultBarangForRekom,
} from '../utils/raporPbdExcel';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export function useRaporPbd(params: {
  sessionUser: GoogleSessionUser | null;
  accessToken: string | null;
  spreadsheetId: string | null;
  school: SchoolProfile | null;
  items: BudgetItem[];
  kegiatanList: RefKegiatan[];
  catalogItems: RefRekeningBarang[];
  initialData: RaporSpreadsheetData;
  onReplaceBudgetItems: (nextList: BudgetItem[]) => Promise<void>;
  onError?: (err: unknown, fallbackMessage: string) => void;
}) {
  const {
    sessionUser,
    accessToken,
    spreadsheetId,
    school,
    items,
    kegiatanList,
    catalogItems,
    initialData,
    onReplaceBudgetItems,
    onError,
  } = params;

  const [meta, setMeta] = useState<RaporPbdMeta | null>(initialData.meta);
  const [keseluruhan, setKeseluruhan] = useState<RaporRekomRow[]>(initialData.keseluruhan);
  const [prioritas, setPrioritas] = useState<RaporRekomRow[]>(initialData.prioritas);
  const [rkjpRows, setRkjpRows] = useState<RaporRkjpRow[]>(initialData.rkjpRows);
  const [rktRows, setRktRows] = useState<RaporRktRow[]>(initialData.rktRows);
  const [saving, setSaving] = useState(false);

  const metaRef = useRef<RaporPbdMeta | null>(meta);
  const keseluruhanRef = useRef<RaporRekomRow[]>(keseluruhan);
  const prioritasRef = useRef<RaporRekomRow[]>(prioritas);
  const rkjpRef = useRef<RaporRkjpRow[]>(rkjpRows);
  const rktRef = useRef<RaporRktRow[]>(rktRows);
  const itemsRef = useRef<BudgetItem[]>(items);

  metaRef.current = meta;
  keseluruhanRef.current = keseluruhan;
  prioritasRef.current = prioritas;
  rkjpRef.current = rkjpRows;
  rktRef.current = rktRows;
  itemsRef.current = items;

  useEffect(() => {
    setMeta(initialData.meta);
    setKeseluruhan(initialData.keseluruhan);
    setPrioritas(initialData.prioritas);
    setRkjpRows(initialData.rkjpRows);
    setRktRows(initialData.rktRows);
  }, [initialData]);

  const persistRapor = useCallback(
    async (next: {
      meta: RaporPbdMeta | null;
      keseluruhan: RaporRekomRow[];
      prioritas: RaporRekomRow[];
      rkjpRows: RaporRkjpRow[];
      rktRows: RaporRktRow[];
    }) => {
      if (!accessToken || !spreadsheetId) return;
      await writeTabRows(
        accessToken,
        spreadsheetId,
        'RAPOR_META',
        serializeRaporMetaRows(next.meta)
      );
      await writeTabRows(
        accessToken,
        spreadsheetId,
        'RAPOR_ROWS',
        serializeRaporRows({
          keseluruhan: next.keseluruhan,
          prioritas: next.prioritas,
          rkjpRows: next.rkjpRows,
          rktRows: next.rktRows,
        })
      );
    },
    [accessToken, spreadsheetId]
  );

  const importRaporPbd = useCallback(
    async (parsed: ParsedRaporPbdResult) => {
      if (!accessToken || !spreadsheetId || !school) return;
      setSaving(true);
      try {
        const nextMeta: RaporPbdMeta = {
          ...parsed.meta,
          fileName: parsed.meta.fileName.trim().slice(0, 200) || 'Rapor_PBD.xlsx',
          tahunRapor: Math.min(2035, Math.max(2020, parsed.meta.tahunRapor || 2026)),
        };
        setMeta(nextMeta);
        setKeseluruhan(parsed.keseluruhan);
        setPrioritas(parsed.prioritas);
        setRkjpRows(parsed.rkjp);
        setRktRows(parsed.rkt);
        await persistRapor({
          meta: nextMeta,
          keseluruhan: parsed.keseluruhan,
          prioritas: parsed.prioritas,
          rkjpRows: parsed.rkjp,
          rktRows: parsed.rkt,
        });
      } catch (err) {
        onError?.(err, 'Gagal menyimpan data Rapor Pendidikan ke Google Sheets.');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [accessToken, spreadsheetId, school, persistRapor, onError]
  );

  const toggleRekomToRkas = useCallback(
    async (
      row: RaporRekomRow,
      nextChecked: boolean
    ): Promise<{ ok: boolean; message: string; budgetItemId?: string }> => {
      if (!sessionUser || !school || !accessToken || !spreadsheetId) {
        return { ok: false, message: 'Google Sheets belum terhubung.' };
      }
      if (school.status_pengesahan === 'disetujui') {
        return { ok: false, message: 'RKAS sudah disahkan final (terkunci).' };
      }

      setSaving(true);
      try {
        const isPrio = row.sheetType === 'prioritas';
        const targetList = isPrio ? prioritasRef.current : keseluruhanRef.current;
        const currentItems = itemsRef.current;
        const currentRkjp = rkjpRef.current;
        const currentRkt = rktRef.current;
        const budgetItemId = row.linkedBudgetItemId || sanitizeId(`pbd_${row.id}`);

        if (nextChecked) {
          const resolvedKeg =
            kegiatanList.find((k) => k.kode_kegiatan === row.kode_kegiatan_arkas) ||
            matchRekomToKegiatanArkas(
              `${row.kegiatan_arkas_text} ${row.kegiatan_benahi} ${row.identifikasi}`,
              kegiatanList
            ) ||
            kegiatanList[0];

          const resolvedBarang = pickDefaultBarangForRekom(
            `${row.kegiatan_arkas_text} ${row.kegiatan_benahi}`,
            catalogItems
          );

          const labelTag = isPrio ? '[PBD Prioritas]' : '[PBD Keseluruhan]';
          const uraianCustom = `${labelTag} ${row.identifikasi} — ${row.kegiatan_benahi}`.slice(0, 300);

          if (!currentItems.some((it) => it.id === budgetItemId) && resolvedKeg && resolvedBarang) {
            const newItem: BudgetItem = recalcBudgetItem({
              id: budgetItemId,
              schoolId: school.id,
              ownerUid: school.ownerUid || sessionUser.uid,
              kegiatan_id: (resolvedKeg.id || 'KEG_PBD').slice(0, 64),
              kode_program_snp: resolvedKeg.kode_program_snp.slice(0, 16),
              nama_snp: resolvedKeg.nama_snp.slice(0, 200),
              kode_komponen: resolvedKeg.kode_komponen.slice(0, 16),
              nama_komponen: resolvedKeg.nama_komponen.slice(0, 200),
              kode_kegiatan: resolvedKeg.kode_kegiatan.slice(0, 20),
              kode_penggunaan: resolvedKeg.kode_penggunaan.slice(0, 16),
              uraian_kegiatan: resolvedKeg.uraian_kegiatan.slice(0, 350),
              kode_rekening: resolvedBarang.kode_rekening.slice(0, 40),
              nama_rekening_induk: resolvedBarang.nama_rekening_induk.slice(0, 200),
              kode_anggaran: `${resolvedKeg.kode_kegiatan} - ${resolvedBarang.kode_rekening}`.slice(0, 80),
              barang_id: resolvedBarang.id_barang.slice(0, 64),
              kategori: resolvedBarang.kategori,
              nama_barang: (resolvedBarang.nama_barang || 'Rincian Belanja').slice(0, 300),
              uraian_custom: uraianCustom,
              satuan_default: resolvedBarang.satuan_default.slice(0, 60),
              harga_satuan: Math.max(0, Number(resolvedBarang.harga_satuan) || 0),
              sumber_dana: (school.sumber_dana || 'BOSP Reguler').slice(0, 80),
              months: createEmptyMonths(
                resolvedBarang.satuan_default.slice(0, 60),
                Math.max(0, Number(resolvedBarang.harga_satuan) || 0)
              ),
              total_tahap_1: 0,
              total_tahap_2: 0,
              total_tahunan: 0,
              catatan_revisi: '',
              status_revisi: 'none',
            });
            await onReplaceBudgetItems([...currentItems, newItem]);
          }

          const updatedTarget = targetList.map((r) =>
            r.id === row.id
              ? {
                  ...r,
                  checked: true,
                  kode_kegiatan_arkas: resolvedKeg?.kode_kegiatan || r.kode_kegiatan_arkas,
                  linkedBudgetItemId: budgetItemId,
                }
              : r
          );
          const nextKes = isPrio ? keseluruhanRef.current : updatedTarget;
          const nextPrio = isPrio ? updatedTarget : prioritasRef.current;

          const nextRkjp = currentRkjp.some((x) => x.sourceRekId === row.id)
            ? currentRkjp
            : [
                ...currentRkjp,
                {
                  id: sanitizeId(`rkjp_auto_${row.id}`),
                  no: currentRkjp.length + 1,
                  identifikasi: row.identifikasi,
                  akar_masalah: [row.akar_masalah_1, row.akar_masalah_2].filter(Boolean).join(' · '),
                  kegiatan_benahi: row.kegiatan_benahi,
                  implementasi_kegiatan: row.implementasi_kegiatan || row.kegiatan_arkas_text,
                  membutuhkan_biaya: row.membutuhkan_biaya,
                  sourceRekId: row.id,
                  sourceType: 'prioritas' as const,
                },
              ];

          const nextRkt =
            row.membutuhkan_biaya === 'Ya' && !currentRkt.some((x) => x.sourceRekId === row.id)
              ? [
                  ...currentRkt,
                  {
                    id: sanitizeId(`rkt_auto_${row.id}`),
                    no: currentRkt.length + 1,
                    kegiatan_benahi: row.kegiatan_benahi,
                    implementasi_kegiatan: row.implementasi_kegiatan,
                    kode_kegiatan: resolvedKeg?.kode_kegiatan || row.kode_kegiatan_arkas,
                    kegiatan_arkas: resolvedKeg?.uraian_kegiatan || row.kegiatan_arkas_text,
                    uraian_kegiatan_arkas: resolvedBarang?.nama_barang || 'Rincian Belanja Kegiatan',
                    bulan_dianggarkan: 'Januari–Desember',
                    jumlah: 0,
                    satuan: resolvedBarang?.satuan_default || 'Kegiatan',
                    harga_satuan: resolvedBarang?.harga_satuan || 0,
                    total: 0,
                    sourceRekId: row.id,
                    linkedBudgetItemId: budgetItemId,
                    sourceType: 'prioritas' as const,
                  },
                ]
              : currentRkt;

          setKeseluruhan(nextKes);
          setPrioritas(nextPrio);
          setRkjpRows(nextRkjp);
          setRktRows(nextRkt);
          await persistRapor({
            meta: metaRef.current,
            keseluruhan: nextKes,
            prioritas: nextPrio,
            rkjpRows: nextRkjp,
            rktRows: nextRkt,
          });

          return {
            ok: true,
            message: `Kegiatan "${row.kegiatan_benahi.slice(0, 60)}" berhasil masuk ke Kertas Kerja RKAS, RKJP, dan RKT.`,
            budgetItemId,
          };
        } else {
          if (currentItems.some((it) => it.id === budgetItemId)) {
            await onReplaceBudgetItems(currentItems.filter((it) => it.id !== budgetItemId));
          }

          const updatedTarget = targetList.map((r) => {
            if (r.id !== row.id) return r;
            const { linkedBudgetItemId: _omitted, ...rest } = r;
            void _omitted;
            return { ...rest, checked: false };
          });
          const nextKes = isPrio ? keseluruhanRef.current : updatedTarget;
          const nextPrio = isPrio ? updatedTarget : prioritasRef.current;

          const nextRkjp = currentRkjp
            .filter((x) => !(x.sourceRekId === row.id && x.sourceType === 'prioritas'))
            .map((x, idx) => ({ ...x, no: idx + 1 }));
          const nextRkt = currentRkt
            .filter((x) => !(x.sourceRekId === row.id && x.sourceType === 'prioritas'))
            .map((x, idx) => ({ ...x, no: idx + 1 }));

          setKeseluruhan(nextKes);
          setPrioritas(nextPrio);
          setRkjpRows(nextRkjp);
          setRktRows(nextRkt);
          await persistRapor({
            meta: metaRef.current,
            keseluruhan: nextKes,
            prioritas: nextPrio,
            rkjpRows: nextRkjp,
            rktRows: nextRkt,
          });

          return {
            ok: true,
            message: 'Kegiatan dilepas dari Kertas Kerja RKAS.',
          };
        }
      } catch (err) {
        onError?.(err, 'Gagal memperbarui keterkaitan Rapor Pendidikan di Google Sheets.');
        return { ok: false, message: 'Gagal memperbarui Google Sheets.' };
      } finally {
        setSaving(false);
      }
    },
    [
      sessionUser,
      school,
      accessToken,
      spreadsheetId,
      kegiatanList,
      catalogItems,
      onReplaceBudgetItems,
      persistRapor,
      onError,
    ]
  );

  const updateRekomMapping = useCallback(
    async (rowId: string, sheetType: 'keseluruhan' | 'prioritas', newKodeKegiatan: string) => {
      if (!accessToken || !spreadsheetId) return;
      const matched = kegiatanList.find((k) => k.kode_kegiatan === newKodeKegiatan);
      const updateList = (list: RaporRekomRow[]) =>
        list.map((r) =>
          r.id === rowId
            ? {
                ...r,
                kode_kegiatan_arkas: newKodeKegiatan,
                kegiatan_arkas_text: matched?.uraian_kegiatan || r.kegiatan_arkas_text,
              }
            : r
        );
      const nextKes =
        sheetType === 'keseluruhan' ? updateList(keseluruhanRef.current) : keseluruhanRef.current;
      const nextPrio =
        sheetType === 'prioritas' ? updateList(prioritasRef.current) : prioritasRef.current;

      setSaving(true);
      try {
        setKeseluruhan(nextKes);
        setPrioritas(nextPrio);
        await persistRapor({
          meta: metaRef.current,
          keseluruhan: nextKes,
          prioritas: nextPrio,
          rkjpRows: rkjpRef.current,
          rktRows: rktRef.current,
        });
      } catch (err) {
        onError?.(err, 'Gagal menyimpan pemetaan kegiatan ke Google Sheets.');
      } finally {
        setSaving(false);
      }
    },
    [accessToken, spreadsheetId, kegiatanList, persistRapor, onError]
  );

  const saveRkjpRows = useCallback(
    async (rows: RaporRkjpRow[]) => {
      if (!accessToken || !spreadsheetId) return;
      setSaving(true);
      try {
        const numbered = rows.map((r, idx) => ({ ...r, no: idx + 1 }));
        setRkjpRows(numbered);
        await persistRapor({
          meta: metaRef.current,
          keseluruhan: keseluruhanRef.current,
          prioritas: prioritasRef.current,
          rkjpRows: numbered,
          rktRows: rktRef.current,
        });
      } catch (err) {
        onError?.(err, 'Gagal menyimpan RKJP ke Google Sheets.');
      } finally {
        setSaving(false);
      }
    },
    [accessToken, spreadsheetId, persistRapor, onError]
  );

  const saveRktRows = useCallback(
    async (rows: RaporRktRow[]) => {
      if (!accessToken || !spreadsheetId) return;
      setSaving(true);
      try {
        const numbered = rows.map((r, idx) => ({
          ...r,
          no: idx + 1,
          total: Math.round((Number(r.jumlah) || 0) * (Number(r.harga_satuan) || 0)),
        }));
        setRktRows(numbered);
        await persistRapor({
          meta: metaRef.current,
          keseluruhan: keseluruhanRef.current,
          prioritas: prioritasRef.current,
          rkjpRows: rkjpRef.current,
          rktRows: numbered,
        });
      } catch (err) {
        onError?.(err, 'Gagal menyimpan RKT ke Google Sheets.');
      } finally {
        setSaving(false);
      }
    },
    [accessToken, spreadsheetId, persistRapor, onError]
  );

  const syncRktFromRkas = useCallback(async (): Promise<number> => {
    if (!school) return 0;
    const activeMonthsText = (item: BudgetItem): string => {
      const active: string[] = [];
      for (let m = 1; m <= 12; m++) {
        const mo = item.months[String(m)];
        if (mo && (mo.jumlah_rp > 0 || mo.vol_1 > 0)) {
          active.push(MONTH_NAMES[m - 1].slice(0, 3));
        }
      }
      return active.length > 0 ? active.join(', ') : 'Belum dijadwalkan';
    };

    const effectiveTotalVol = (item: BudgetItem): number => {
      let tot = 0;
      for (let m = 1; m <= 12; m++) {
        const mo = item.months[String(m)];
        if (!mo) continue;
        const vols = [mo.vol_1, mo.vol_2, mo.vol_3].filter((v) => v > 0);
        if (vols.length > 0) tot += vols.reduce((a, b) => a * b, 1);
      }
      return tot;
    };

    const nextRows = [...rktRef.current];
    const usedBudgetIds = new Set<string>();
    let updatedCount = 0;

    for (let i = 0; i < nextRows.length; i++) {
      const row = nextRows[i];
      if (!row.linkedBudgetItemId) continue;
      const matchedItem = items.find((it) => it.id === row.linkedBudgetItemId);
      if (!matchedItem) continue;
      usedBudgetIds.add(matchedItem.id);
      nextRows[i] = {
        ...row,
        kode_kegiatan: matchedItem.kode_kegiatan,
        kegiatan_arkas: matchedItem.uraian_kegiatan,
        uraian_kegiatan_arkas: matchedItem.nama_barang,
        bulan_dianggarkan: activeMonthsText(matchedItem),
        jumlah: effectiveTotalVol(matchedItem),
        satuan: matchedItem.satuan_default,
        harga_satuan: matchedItem.harga_satuan,
        total: matchedItem.total_tahunan,
      };
      updatedCount++;
    }

    for (const it of items) {
      if (usedBudgetIds.has(it.id)) continue;
      const isPbd =
        it.id.startsWith('pbd_') ||
        (it.uraian_custom || '').toLowerCase().includes('[pbd');
      if (!isPbd) continue;
      nextRows.push({
        id: sanitizeId(`rkt_rkas_${it.id}`),
        no: nextRows.length + 1,
        kegiatan_benahi: it.uraian_custom || it.uraian_kegiatan,
        implementasi_kegiatan: `Tersinkron dari Kertas Kerja RKAS (${it.kode_anggaran})`,
        kode_kegiatan: it.kode_kegiatan,
        kegiatan_arkas: it.uraian_kegiatan,
        uraian_kegiatan_arkas: it.nama_barang,
        bulan_dianggarkan: activeMonthsText(it),
        jumlah: effectiveTotalVol(it),
        satuan: it.satuan_default,
        harga_satuan: it.harga_satuan,
        total: it.total_tahunan,
        linkedBudgetItemId: it.id,
        sourceType: 'rkas',
      });
      updatedCount++;
    }

    if (updatedCount > 0) {
      await saveRktRows(nextRows);
    }
    return updatedCount;
  }, [school, items, saveRktRows]);

  const clearRaporPbdData = useCallback(async () => {
    if (!accessToken || !spreadsheetId) return;
    setSaving(true);
    try {
      setMeta(null);
      setKeseluruhan([]);
      setPrioritas([]);
      setRkjpRows([]);
      setRktRows([]);
      await persistRapor({
        meta: null,
        keseluruhan: [],
        prioritas: [],
        rkjpRows: [],
        rktRows: [],
      });
    } catch (err) {
      onError?.(err, 'Gagal menghapus data Rapor Pendidikan dari Google Sheets.');
    } finally {
      setSaving(false);
    }
  }, [accessToken, spreadsheetId, persistRapor, onError]);

  return {
    meta,
    keseluruhan,
    prioritas,
    rkjpRows,
    rktRows,
    loading: false,
    saving,
    importRaporPbd,
    toggleRekomToRkas,
    updateRekomMapping,
    saveRkjpRows,
    saveRktRows,
    syncRktFromRkas,
    clearRaporPbdData,
  };
}
