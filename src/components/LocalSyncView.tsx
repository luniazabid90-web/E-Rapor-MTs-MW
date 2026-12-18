import React, { useRef, useState } from 'react';
import {
  ArchiveRestore,
  BookmarkPlus,
  Download,
  HardDrive,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  LocalSnapshot,
  RaporDatabase,
  SyncDiffSummary,
  SyncMergeStrategy,
  SyncPackage,
} from '../types/rapor';
import {
  computeSyncDiff,
  createSyncPackage,
  mergeSyncPackage,
  validateSyncPackage,
} from '../utils/raporLogic';
import { estimateStorageBytes } from '../utils/storage';

interface LocalSyncViewProps {
  db: RaporDatabase;
  snapshots: LocalSnapshot[];
  onApplySyncedDatabase: (nextDb: RaporDatabase, notice: string) => void;
  onLogExport: (type: 'export_full' | 'export_partial', summary: string, count: number) => void;
  onUpdateDeviceId: (deviceId: string) => void;
  onCreateSnapshot: (label: string) => Promise<void>;
  onRestoreSnapshot: (snapshot: LocalSnapshot) => Promise<void>;
  onDeleteSnapshot: (snapshotId: string) => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const LocalSyncView: React.FC<LocalSyncViewProps> = ({
  db,
  snapshots,
  onApplySyncedDatabase,
  onLogExport,
  onUpdateDeviceId,
  onCreateSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
}) => {
  const [partialClassId, setPartialClassId] = useState(db.classes[0]?.id || '');
  const [partialSubjectId, setPartialSubjectId] = useState(db.subjects[0]?.id || '');
  const [deviceDraft, setDeviceDraft] = useState(db.deviceId);
  const [snapshotLabel, setSnapshotLabel] = useState('');

  // Incoming Sync Preview State
  const [incomingPkg, setIncomingPkg] = useState<SyncPackage | null>(null);
  const [incomingDiff, setIncomingDiff] = useState<SyncDiffSummary | null>(null);
  const [mergeStrategy, setMergeStrategy] = useState<SyncMergeStrategy>('smart_newest');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const storageBytes = estimateStorageBytes(db);

  const triggerDownload = (pkg: SyncPackage, filename: string) => {
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportFull = () => {
    const pkg = createSyncPackage(db, 'full');
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(pkg, `Backup_Penuh_eRapor_MTs_${dateStamp}.json`);
    onLogExport(
      'export_full',
      `Ekspor cadangan penuh (${db.students.length} siswa, ${Object.keys(db.grades).length} nilai)`,
      db.students.length + Object.keys(db.grades).length
    );
  };

  const handleExportPartial = () => {
    const cls = db.classes.find((c) => c.id === partialClassId);
    const subj = db.subjects.find((s) => s.id === partialSubjectId);
    if (!cls || !subj) return;
    const pkg = createSyncPackage(db, 'partial_class_subject', {
      classId: cls.id,
      subjectId: subj.id,
    });
    const gradeCount = Object.keys(pkg.payload.grades || {}).length;
    triggerDownload(pkg, `Paket_Guru_${cls.name}_${subj.code}.json`);
    onLogExport(
      'export_partial',
      `Ekspor paket Guru Mapel ${subj.name} kelas ${cls.name} (${gradeCount} nilai)`,
      gradeCount
    );
  };

  const handleSelectImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setIncomingPkg(null);
    setIncomingDiff(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validation = validateSyncPackage(parsed);
      if (!validation.valid || !validation.pkg) {
        setImportError(validation.error || 'Berkas sinkronisasi tidak valid.');
        return;
      }
      const diff = computeSyncDiff(db, validation.pkg);
      setIncomingPkg(validation.pkg);
      setIncomingDiff(diff);
      setMergeStrategy(validation.pkg.scope === 'full' ? 'smart_newest' : 'smart_newest');
    } catch {
      setImportError('Gagal membaca berkas JSON. Pastikan memilih berkas hasil ekspor e-Rapor MTs.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCommitMerge = () => {
    if (!incomingPkg) return;
    const { nextDb, itemsApplied } = mergeSyncPackage(db, incomingPkg, mergeStrategy);
    onApplySyncedDatabase(
      nextDb,
      `Sinkronisasi lokal berhasil diterapkan (${itemsApplied} perubahan data).`
    );
    setIncomingPkg(null);
    setIncomingDiff(null);
  };

  const handleCreateSnapshotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const label =
      snapshotLabel.trim() ||
      `Titik Pulih ${new Date().toLocaleDateString('id-ID')} ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
    await onCreateSnapshot(label);
    setSnapshotLabel('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Sinkronisasi &amp; Cadangan Data Lokal (Offline)
        </h1>
        <p className="text-sm text-slate-500">
          Gabungkan nilai dari laptop guru mapel ke wali kelas/operator melalui berkas JSON terverifikasi checksum, atau buat titik pulih lokal.
        </p>
      </div>

      {/* Local Storage Summary & Device Identity */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-4 lg:items-center">
          <div className="flex items-start gap-3">
            <HardDrive className="h-5 w-5 text-emerald-800 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-slate-500">Penyimpanan Perangkat</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {formatBytes(storageBytes)}
              </p>
              <p className="text-xs text-slate-500">IndexedDB + Mirror Lokal</p>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500">Total Entri Tersimpan</p>
            <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
              {db.students.length} siswa · {Object.keys(db.grades).length} nilai
            </p>
            <p className="text-xs text-slate-500">
              Terakhir diubah {formatTimestamp(db.lastModified)}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500">Sinkronisasi Antar-Tab</p>
            <p className="mt-0.5 text-sm font-semibold text-emerald-800">Aktif (BroadcastChannel)</p>
            <p className="text-xs text-slate-500">Perubahan otomatis sinkron antar-tab</p>
          </div>

          <div>
            <label htmlFor="device-id-input" className="block text-xs font-medium text-slate-600">
              Label Perangkat Lokal
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                id="device-id-input"
                type="text"
                value={deviceDraft}
                onChange={(e) => setDeviceDraft(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs focus:border-emerald-700 focus:outline-none"
                placeholder="LOKAL-MTS-01"
              />
              <button
                type="button"
                onClick={() => onUpdateDeviceId(deviceDraft.trim() || 'LOKAL-MTS-01')}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Export & Import Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Export Panel */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">1. Ekspor Paket Sinkronisasi</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh berkas terverifikasi checksum untuk dipindahkan via flashdisk atau jaringan lokal.
            </p>
          </div>

          {/* Full Backup */}
          <div className="border-t border-slate-200 pt-5 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Cadangan Penuh Madrasah (Operator / Wali Kelas)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Mencakup profil madrasah, kurikulum KMA 1503/2025, seluruh siswa kelas VII–IX, semua nilai mapel &amp; mulok, Tahfidz, Kokurikuler, absensi, dan catatan wali kelas.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportFull}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-900 transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Unduh Backup Penuh (.JSON)
            </button>
          </div>

          {/* Partial Teacher Export */}
          <div className="border-t border-slate-200 pt-5 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Paket Nilai Guru Mapel (Parsial per Kelas &amp; Mapel)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Untuk guru mata pelajaran yang menyerahkan nilai satu kelas ke wali kelas atau operator rapor.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="sync-class" className="block text-xs font-medium text-slate-600">
                  Pilih Kelas
                </label>
                <select
                  id="sync-class"
                  value={partialClassId}
                  onChange={(e) => setPartialClassId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-emerald-700 focus:outline-none"
                >
                  {db.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Kelas {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sync-subject" className="block text-xs font-medium text-slate-600">
                  Pilih Mata Pelajaran
                </label>
                <select
                  id="sync-subject"
                  value={partialSubjectId}
                  onChange={(e) => setPartialSubjectId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-emerald-700 focus:outline-none"
                >
                  {db.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.code}] {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={handleExportPartial}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Unduh Paket Guru Mapel (.JSON)
            </button>
          </div>
        </section>

        {/* Import & Smart Merge Panel */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              2. Impor &amp; Gabung Sinkronisasi Lokal
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unggah berkas .JSON dari perangkat lain untuk meninjau perubahan dan menggabungkan data secara aman.
            </p>
          </div>

          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">
              Pilih berkas paket sinkronisasi e-Rapor MTs (.json)
            </p>
            <p className="text-xs text-slate-500">
              Checksum dan struktur berkas diverifikasi otomatis sebelum data diubah.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Pilih Berkas JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleSelectImportFile}
            />
          </div>

          {importError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              {importError}
            </div>
          )}

          {incomingPkg && incomingDiff && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/70 pb-3">
                <div>
                  <p className="text-xs font-semibold text-emerald-950">
                    Pratinjau Paket Terverifikasi ({incomingPkg.checksum})
                  </p>
                  <p className="text-xs text-slate-600">
                    Sumber: {incomingPkg.sourceDevice} · {incomingPkg.madrasahName} ·{' '}
                    {formatTimestamp(incomingPkg.exportedAt)}
                  </p>
                </div>
                <span className="text-xs font-medium text-emerald-800">
                  {incomingPkg.scope === 'full' ? 'Paket Penuh' : 'Paket Guru Mapel'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-slate-500">Siswa Baru / Ubah</span>
                  <p className="font-mono font-semibold text-slate-900 tabular-nums">
                    +{incomingDiff.newStudents} / ~{incomingDiff.updatedStudents}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Nilai Baru / Ubah</span>
                  <p className="font-mono font-semibold text-slate-900 tabular-nums">
                    +{incomingDiff.newGrades} / ~{incomingDiff.updatedGrades}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Konflik Waktu</span>
                  <p
                    className={`font-mono font-semibold tabular-nums ${
                      incomingDiff.conflictingGrades > 0 ? 'text-amber-700' : 'text-emerald-800'
                    }`}
                  >
                    {incomingDiff.conflictingGrades} entri
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="merge-strategy"
                  className="block text-xs font-medium text-slate-700"
                >
                  Strategi Penggabungan
                </label>
                <select
                  id="merge-strategy"
                  value={mergeStrategy}
                  onChange={(e) => setMergeStrategy(e.target.value as SyncMergeStrategy)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
                >
                  <option value="smart_newest">
                    Gabung Cerdas — Pertahankan data dengan waktu simpan terbaru (Direkomendasikan)
                  </option>
                  <option value="prefer_incoming">
                    Timpa Nilai — Utamakan semua nilai &amp; data dari berkas impor
                  </option>
                  {incomingPkg.scope === 'full' && (
                    <option value="replace_all">
                      Pulihkan Penuh — Ganti seluruh basis data lokal dengan berkas ini
                    </option>
                  )}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIncomingPkg(null);
                    setIncomingDiff(null);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batalkan
                </button>
                <button
                  type="button"
                  onClick={handleCommitMerge}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-900 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Terapkan Sinkronisasi
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Snapshots & Sync History Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Local Restore Points */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Titik Pulih Lokal (Snapshot Perangkat)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Simpan cadangan cepat di IndexedDB sebelum melakukan perubahan massal atau impor data.
            </p>
          </div>

          <form onSubmit={handleCreateSnapshotSubmit} className="flex gap-2">
            <input
              type="text"
              aria-label="Label titik pulih lokal"
              value={snapshotLabel}
              onChange={(e) => setSnapshotLabel(e.target.value)}
              placeholder="Contoh: Sebelum finalisasi nilai SAS Ganjil"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Buat Titik Pulih
            </button>
          </form>

          <div className="divide-y divide-slate-100 border-t border-slate-200">
            {snapshots.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                Belum ada titik pulih tersimpan di perangkat ini.
              </p>
            ) : (
              snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{snap.label}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatTimestamp(snap.createdAt)} · {snap.studentCount} siswa · {snap.gradeCount} nilai
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestoreSnapshot(snap)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:border-emerald-700 cursor-pointer"
                    >
                      <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                      Pulihkan
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus titik pulih ${snap.label}`}
                      onClick={() => onDeleteSnapshot(snap.id)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Sync History Log */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Riwayat Sinkronisasi Lokal</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Catatan aktivitas ekspor, impor, penggabungan, dan pemulihan data lokal.
            </p>
          </div>
          <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
            {db.syncHistory.map((item) => (
              <div key={item.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-900">{item.summary}</span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                    {formatTimestamp(item.timestamp)}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Perangkat: {item.deviceLabel} · {item.itemsAffected} item terpengaruh
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
