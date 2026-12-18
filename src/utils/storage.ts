import type { LocalSnapshot, RaporDatabase } from '../types/rapor';
import {
  createSeedDatabase,
  DEFAULT_KOKURIKULER_PROGRAMS,
  DEFAULT_SUBJECTS_KMA1503,
} from '../data/seedData';
import { makeGradeKey, makeStudentSemesterKey } from './raporLogic';

const DB_NAME = 'erapor_mts_terpadu_offline';
const DB_VERSION = 1;
const STORE_MAIN = 'database';
const STORE_SNAPSHOTS = 'snapshots';
const MAIN_KEY = 'active_db';
const LS_FALLBACK_KEY = 'erapor_mts_terpadu_db_v1';
const LS_SNAPSHOTS_KEY = 'erapor_mts_terpadu_snapshots_v1';
const CHANNEL_NAME = 'erapor-mts-local-sync';

function hasIndexedDB(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MAIN)) {
        db.createObjectStore(STORE_MAIN);
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Migrates older schemaVersion 1/2/3 databases seamlessly to schemaVersion 4
 * (KMA 1503/2025 without KKA + dual Mode Rapor STS & SAS)
 * while preserving existing student data, logos, rombels, and grades.
 */
function migrateToLatestSchema(loaded: RaporDatabase): RaporDatabase {
  if (
    loaded.schemaVersion >= 4 &&
    Array.isArray(loaded.kokurikulerPrograms) &&
    loaded.profile.jenisRapor &&
    loaded.profile.hitungNilaiSts
  ) {
    return loaded;
  }

  let current = loaded;

  // Step 1: Migrate v1 -> v2 (KMA 1503/2025 + Mulok + Kokurikuler)
  if (!current.schemaVersion || current.schemaVersion < 2 || !Array.isArray(current.kokurikulerPrograms)) {
    const seed = createSeedDatabase();
    const nextGrades = { ...current.grades };

    for (const st of current.students) {
      for (const subj of DEFAULT_SUBJECTS_KMA1503) {
        const key = makeGradeKey(
          current.profile.tahunPelajaran,
          current.profile.semester,
          st.id,
          subj.id
        );
        if (!nextGrades[key] && seed.grades[key]) {
          nextGrades[key] = seed.grades[key];
        }
      }
    }

    const nextKokurikuler = { ...(current.kokurikulerAssessments || {}) };
    for (const st of current.students) {
      const semKey = makeStudentSemesterKey(
        current.profile.tahunPelajaran,
        current.profile.semester,
        st.id
      );
      if (!nextKokurikuler[semKey]) {
        nextKokurikuler[semKey] = seed.kokurikulerAssessments[semKey] || {
          id: semKey,
          studentId: st.id,
          semester: current.profile.semester,
          tahunPelajaran: current.profile.tahunPelajaran,
          programId: DEFAULT_KOKURIKULER_PROGRAMS[0].id,
          ratings: {
            'dim-1': 'BSH',
            'dim-2': 'BSH',
            'dim-3': 'BSH',
          },
          deskripsiCapaian: '',
          gunakanDeskripsiOtomatis: true,
          updatedAt: new Date().toISOString(),
        };
      }
    }

    current = {
      ...current,
      schemaVersion: 2,
      profile: {
        ...current.profile,
        kurikulum: seed.profile.kurikulum,
      },
      subjects: DEFAULT_SUBJECTS_KMA1503,
      grades: nextGrades,
      kokurikulerPrograms: DEFAULT_KOKURIKULER_PROGRAMS,
      kokurikulerAssessments: nextKokurikuler,
    };
  }

  // Step 2: Migrate v2 -> v3 (remove optional Koding & Kecerdasan Artifisial / mapel-kka)
  if (current.schemaVersion < 3) {
    const filteredSubjects = (current.subjects || DEFAULT_SUBJECTS_KMA1503).filter(
      (s) => s.id !== 'mapel-kka' && s.code.toUpperCase() !== 'KKA'
    );
    const filteredGrades: RaporDatabase['grades'] = {};
    for (const [k, rec] of Object.entries(current.grades || {})) {
      if (rec.subjectId !== 'mapel-kka') {
        filteredGrades[k] = rec;
      }
    }
    current = {
      ...current,
      schemaVersion: 3,
      subjects: filteredSubjects,
      grades: filteredGrades,
    };
  }

  // Step 3: Migrate v3 -> v4 (add dual STS & SAS report mode defaults)
  return {
    ...current,
    schemaVersion: 4,
    lastModified: new Date().toISOString(),
    profile: {
      ...current.profile,
      jenisRapor: current.profile.jenisRapor || 'STS',
      hitungNilaiSts: current.profile.hitungNilaiSts || 'sts_dan_sumatif',
    },
    syncHistory: [
      {
        id: `sync-migrate-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type: 'snapshot_create' as const,
        summary: 'Aktivasi dukungan dual Mode Rapor STS (Tengah Semester) & SAS (Akhir Semester)',
        deviceLabel: current.deviceId || 'LOKAL-MTS-01',
        itemsAffected: current.students.length,
      },
      ...(current.syncHistory || []),
    ].slice(0, 40),
  };
}

export async function loadDatabase(): Promise<RaporDatabase> {
  if (hasIndexedDB()) {
    try {
      const db = await openDB();
      const loaded = await new Promise<RaporDatabase | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_MAIN, 'readonly');
        const store = tx.objectStore(STORE_MAIN);
        const req = store.get(MAIN_KEY);
        req.onsuccess = () => resolve(req.result as RaporDatabase | undefined);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (loaded && loaded.profile && Array.isArray(loaded.students)) {
        const migrated = migrateToLatestSchema(loaded);
        if (migrated !== loaded) {
          await saveDatabase(migrated, false);
        }
        return migrated;
      }
    } catch {
      // Fallback to localStorage below
    }
  }

  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RaporDatabase;
      if (parsed && parsed.profile && Array.isArray(parsed.students)) {
        const migrated = migrateToLatestSchema(parsed);
        if (migrated !== parsed) {
          await saveDatabase(migrated, false);
        }
        return migrated;
      }
    }
  } catch {
    // Seed fresh database
  }

  const seed = createSeedDatabase();
  await saveDatabase(seed, false);
  return seed;
}

export async function saveDatabase(
  data: RaporDatabase,
  broadcast: boolean = true
): Promise<void> {
  try {
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota error on localStorage mirror if IndexedDB handles it
  }

  if (hasIndexedDB()) {
    try {
      const db = await openDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_MAIN, 'readwrite');
        tx.objectStore(STORE_MAIN).put(data, MAIN_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Already saved to localStorage
    }
  }

  if (broadcast && typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    try {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.postMessage({ type: 'db_updated', lastModified: data.lastModified });
      channel.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

export function subscribeCrossTabSync(onExternalUpdate: () => void): () => void {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) {
    return () => {};
  }
  const channel = new BroadcastChannel(CHANNEL_NAME);
  const handler = (event: MessageEvent) => {
    if (event.data?.type === 'db_updated') {
      onExternalUpdate();
    }
  };
  channel.addEventListener('message', handler);
  return () => {
    channel.removeEventListener('message', handler);
    channel.close();
  };
}

export async function loadSnapshots(): Promise<LocalSnapshot[]> {
  if (hasIndexedDB()) {
    try {
      const db = await openDB();
      const items = await new Promise<LocalSnapshot[]>((resolve, reject) => {
        const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
        const req = tx.objectStore(STORE_SNAPSHOTS).getAll();
        req.onsuccess = () => resolve((req.result as LocalSnapshot[]) || []);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch {
      // Fallback
    }
  }
  try {
    const raw = window.localStorage.getItem(LS_SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalSnapshot[];
    return parsed.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch {
    return [];
  }
}

export async function saveSnapshot(snapshot: LocalSnapshot): Promise<LocalSnapshot[]> {
  const existing = await loadSnapshots();
  const next = [snapshot, ...existing].slice(0, 12);

  if (hasIndexedDB()) {
    try {
      const db = await openDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
        const store = tx.objectStore(STORE_SNAPSHOTS);
        store.clear();
        for (const item of next) {
          store.put(item);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // fallback
    }
  }
  try {
    window.localStorage.setItem(LS_SNAPSHOTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export async function deleteSnapshot(snapshotId: string): Promise<LocalSnapshot[]> {
  const existing = await loadSnapshots();
  const next = existing.filter((s) => s.id !== snapshotId);

  if (hasIndexedDB()) {
    try {
      const db = await openDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
        tx.objectStore(STORE_SNAPSHOTS).delete(snapshotId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // fallback
    }
  }
  try {
    window.localStorage.setItem(LS_SNAPSHOTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function estimateStorageBytes(db: RaporDatabase): number {
  try {
    return new Blob([JSON.stringify(db)]).size;
  } catch {
    return JSON.stringify(db).length;
  }
}
