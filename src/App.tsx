import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  BookOpenCheck,
  Building2,
  FileDown,
  FolderSync,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Table2,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  ClassRoom,
  GradeRecord,
  KokurikulerAssessment,
  KokurikulerProgram,
  LocalSnapshot,
  MadrasahProfile,
  NavTab,
  RaporDatabase,
  ReportMode,
  ScoreWeights,
  Student,
  StudentSemesterReport,
  Subject,
  TahfidzRecord,
} from './types/rapor';
import { createSeedDatabase } from './data/seedData';
import { calculateFinalScore } from './utils/raporLogic';
import {
  deleteSnapshot,
  loadDatabase,
  loadSnapshots,
  saveDatabase,
  saveSnapshot,
  subscribeCrossTabSync,
} from './utils/storage';
import { useOnlineStatus } from './hooks/usePWA';
import { DashboardView } from './components/DashboardView';
import { StudentsView } from './components/StudentsView';
import { CurriculumView } from './components/CurriculumView';
import { GradesView } from './components/GradesView';
import { KokurikulerAndHomeroomView } from './components/KokurikulerAndHomeroomView';
import { LegerView } from './components/LegerView';
import { ReportPdfView } from './components/ReportPdfView';
import { LocalSyncView } from './components/LocalSyncView';
import { ProfileSettingsView } from './components/ProfileSettingsView';
import { PWAInstallButton } from './components/PWAInstallButton';

interface NavItem {
  id: NavTab;
  label: string;
  section: 'Utama' | 'Penilaian' | 'Laporan & Data';
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Beranda', section: 'Utama', icon: LayoutDashboard },
  { id: 'students', label: 'Data Siswa', section: 'Utama', icon: Users },
  { id: 'curriculum', label: 'Kurikulum & Mapel', section: 'Utama', icon: BookOpen },
  { id: 'grades', label: 'Input Nilai', section: 'Penilaian', icon: BookOpenCheck },
  { id: 'kokurikuler', label: 'Kokurikuler & Wali', section: 'Penilaian', icon: GraduationCap },
  { id: 'leger', label: 'Leger Kelas', section: 'Laporan & Data', icon: Table2 },
  { id: 'report_pdf', label: 'Cetak Rapor PDF', section: 'Laporan & Data', icon: FileDown },
  { id: 'sync', label: 'Sinkronisasi Lokal', section: 'Laporan & Data', icon: FolderSync },
  { id: 'profile', label: 'Profil Madrasah', section: 'Laporan & Data', icon: Building2 },
];

export default function App() {
  const [db, setDb] = useState<RaporDatabase | null>(null);
  const [snapshots, setSnapshots] = useState<LocalSnapshot[]>([]);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedClassId, setSelectedClassId] = useState<string>('cls-7a');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const isOnline = useOnlineStatus();

  const notify = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    let active = true;
    Promise.all([loadDatabase(), loadSnapshots()]).then(([loadedDb, loadedSnaps]) => {
      if (!active) return;
      setDb(loadedDb);
      setSnapshots(loadedSnaps);
      if (loadedDb.classes.length > 0) {
        setSelectedClassId(loadedDb.classes[0].id);
      }
    });

    const unsubscribe = subscribeCrossTabSync(() => {
      loadDatabase().then((fresh) => {
        if (active) setDb(fresh);
      });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const commitDb = useCallback((updater: (prev: RaporDatabase) => RaporDatabase) => {
    setDb((prev) => {
      if (!prev) return prev;
      const next = {
        ...updater(prev),
        lastModified: new Date().toISOString(),
      };
      void saveDatabase(next, true);
      return next;
    });
  }, []);

  // Student CRUD
  const handleAddStudent = (payload: Omit<Student, 'id' | 'updatedAt'>) => {
    commitDb((prev) => ({
      ...prev,
      students: [
        ...prev.students,
        {
          ...payload,
          id: `std-${Date.now()}`,
          updatedAt: new Date().toISOString(),
        },
      ],
    }));
    notify(`Peserta didik ${payload.nama} berhasil ditambahkan.`);
  };

  const handleUpdateStudent = (id: string, payload: Omit<Student, 'id' | 'updatedAt'>) => {
    commitDb((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === id ? { ...payload, id, updatedAt: new Date().toISOString() } : s
      ),
    }));
    notify(`Data ${payload.nama} berhasil diperbarui.`);
  };

  const handleDeleteStudent = (id: string) => {
    commitDb((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== id),
    }));
    notify('Data peserta didik telah dihapus dari penyimpanan lokal.');
  };

  const handleBatchImportStudents = (
    nextStudents: Student[],
    summary: string,
    affectedCount: number
  ) => {
    commitDb((prev) => ({
      ...prev,
      students: nextStudents,
      syncHistory: [
        {
          id: `sync-${Date.now()}`,
          timestamp: new Date().toISOString(),
          type: 'csv_import' as const,
          summary,
          deviceLabel: prev.deviceId,
          itemsAffected: affectedCount,
        },
        ...prev.syncHistory,
      ].slice(0, 40),
    }));
    notify(summary);
  };

  // Curriculum & Weights
  const handleUpdateWeights = (weights: ScoreWeights) => {
    commitDb((prev) => {
      const recalculated: Record<string, GradeRecord> = {};
      for (const [k, rec] of Object.entries(prev.grades)) {
        recalculated[k] = {
          ...rec,
          nilaiAkhir: calculateFinalScore(rec, weights),
        };
      }
      return {
        ...prev,
        profile: { ...prev.profile, bobotNilai: weights },
        grades: recalculated,
      };
    });
  };

  const handleAddSubject = (payload: Omit<Subject, 'id'>) => {
    commitDb((prev) => ({
      ...prev,
      subjects: [...prev.subjects, { ...payload, id: `mapel-${Date.now()}` }],
    }));
    notify(`Mata pelajaran ${payload.name} berhasil ditambahkan.`);
  };

  const handleUpdateSubject = (id: string, payload: Omit<Subject, 'id'>) => {
    commitDb((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === id ? { ...s, ...payload } : s)),
    }));
    notify(`Mata pelajaran ${payload.name} berhasil diperbarui.`);
  };

  const handleDeleteSubject = (id: string) => {
    commitDb((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== id),
    }));
    notify('Mata pelajaran dihapus dari struktur kurikulum.');
  };

  // Grades & Tahfidz
  const handleUpdateGrade = (grade: GradeRecord) => {
    commitDb((prev) => ({
      ...prev,
      grades: { ...prev.grades, [grade.id]: grade },
    }));
  };

  const handleBatchImportGrades = (
    incomingGrades: Record<string, GradeRecord>,
    summary: string,
    count: number
  ) => {
    commitDb((prev) => ({
      ...prev,
      grades: { ...prev.grades, ...incomingGrades },
      syncHistory: [
        {
          id: `sync-${Date.now()}`,
          timestamp: new Date().toISOString(),
          type: 'csv_import' as const,
          summary,
          deviceLabel: prev.deviceId,
          itemsAffected: count,
        },
        ...prev.syncHistory,
      ].slice(0, 40),
    }));
    notify(summary);
  };

  const handleUpdateTahfidz = (record: TahfidzRecord) => {
    commitDb((prev) => ({
      ...prev,
      tahfidz: { ...prev.tahfidz, [record.id]: record },
    }));
  };

  // Kokurikuler (KMA 1503/2025) & Semester Reports
  const handleUpdateKokurikulerProgram = (program: KokurikulerProgram) => {
    commitDb((prev) => ({
      ...prev,
      kokurikulerPrograms: prev.kokurikulerPrograms.map((p) =>
        p.id === program.id ? program : p
      ),
    }));
  };

  const handleUpdateKokurikuler = (assessment: KokurikulerAssessment) => {
    commitDb((prev) => ({
      ...prev,
      kokurikulerAssessments: { ...prev.kokurikulerAssessments, [assessment.id]: assessment },
    }));
  };

  const handleUpdateSemesterReport = (report: StudentSemesterReport) => {
    commitDb((prev) => ({
      ...prev,
      semesterReports: { ...prev.semesterReports, [report.id]: report },
    }));
  };

  // Profile & Classes
  const handleSaveProfile = (profile: MadrasahProfile) => {
    commitDb((prev) => ({ ...prev, profile }));
    notify('Profil madrasah dan pengaturan semester berhasil disimpan.');
  };

  const handleChangeReportMode = (mode: ReportMode) => {
    commitDb((prev) => ({
      ...prev,
      profile: { ...prev.profile, jenisRapor: mode },
    }));
    notify(
      mode === 'STS'
        ? 'Mode aktif diubah ke Rapor STS (Sumatif Tengah Semester).'
        : 'Mode aktif diubah ke Rapor SAS (Sumatif Akhir Semester).'
    );
  };

  const handleUpdateClass = (updated: ClassRoom) => {
    commitDb((prev) => ({
      ...prev,
      classes: prev.classes.map((c) => (c.id === updated.id ? updated : c)),
    }));
    notify(`Pengaturan rombel Kelas ${updated.name} berhasil diperbarui.`);
  };

  const handleAddClass = (payload: Omit<ClassRoom, 'id'>) => {
    commitDb((prev) => ({
      ...prev,
      classes: [...prev.classes, { ...payload, id: `cls-${Date.now()}` }],
    }));
    notify(`Rombel ${payload.name} berhasil ditambahkan.`);
  };

  const handleDeleteClass = (classId: string, reassignToClassId?: string) => {
    if (!db) return;
    const target = db.classes.find((c) => c.id === classId);
    if (!target || db.classes.length <= 1) return;

    const remainingClasses = db.classes.filter((c) => c.id !== classId);
    const fallbackClassId =
      reassignToClassId && remainingClasses.some((c) => c.id === reassignToClassId)
        ? reassignToClassId
        : remainingClasses[0].id;
    const fallbackClass = remainingClasses.find((c) => c.id === fallbackClassId);
    const movedCount = db.students.filter((s) => s.classId === classId).length;

    commitDb((prev) => ({
      ...prev,
      classes: prev.classes.filter((c) => c.id !== classId),
      students: prev.students.map((s) =>
        s.classId === classId
          ? { ...s, classId: fallbackClassId, updatedAt: new Date().toISOString() }
          : s
      ),
    }));

    if (selectedClassId === classId) {
      setSelectedClassId(fallbackClassId);
    }

    if (movedCount > 0 && fallbackClass) {
      notify(
        `Rombel Kelas ${target.name} dihapus dan ${movedCount} siswa dipindahkan ke Kelas ${fallbackClass.name}.`
      );
    } else {
      notify(`Rombel Kelas ${target.name} berhasil dihapus.`);
    }
  };

  const handleResetDemoData = () => {
    const fresh = createSeedDatabase();
    setDb(fresh);
    void saveDatabase(fresh, true);
    setSelectedClassId(fresh.classes[0].id);
    notify('Basis data lokal telah dikembalikan ke contoh awal MTs Terpadu.');
  };

  // Local Sync & Snapshots
  const handleApplySyncedDb = (nextDb: RaporDatabase, notice: string) => {
    setDb(nextDb);
    void saveDatabase(nextDb, true);
    notify(notice);
  };

  const handleLogExport = (
    type: 'export_full' | 'export_partial',
    summary: string,
    count: number
  ) => {
    commitDb((prev) => ({
      ...prev,
      syncHistory: [
        {
          id: `sync-${Date.now()}`,
          timestamp: new Date().toISOString(),
          type,
          summary,
          deviceLabel: prev.deviceId,
          itemsAffected: count,
        },
        ...prev.syncHistory,
      ].slice(0, 40),
    }));
    notify(summary);
  };

  const handleCreateSnapshot = async (label: string) => {
    if (!db) return;
    const snap: LocalSnapshot = {
      id: `snap-${Date.now()}`,
      label,
      createdAt: new Date().toISOString(),
      studentCount: db.students.length,
      gradeCount: Object.keys(db.grades).length,
      data: db,
    };
    const nextList = await saveSnapshot(snap);
    setSnapshots(nextList);
    commitDb((prev) => ({
      ...prev,
      syncHistory: [
        {
          id: `sync-${Date.now()}`,
          timestamp: snap.createdAt,
          type: 'snapshot_create' as const,
          summary: `Membuat titik pulih lokal: ${label}`,
          deviceLabel: prev.deviceId,
          itemsAffected: snap.studentCount + snap.gradeCount,
        },
        ...prev.syncHistory,
      ].slice(0, 40),
    }));
    notify(`Titik pulih "${label}" berhasil disimpan di perangkat.`);
  };

  const handleRestoreSnapshot = async (snapshot: LocalSnapshot) => {
    const restored: RaporDatabase = {
      ...snapshot.data,
      lastModified: new Date().toISOString(),
      syncHistory: [
        {
          id: `sync-${Date.now()}`,
          timestamp: new Date().toISOString(),
          type: 'snapshot_restore' as const,
          summary: `Memulihkan titik pulih lokal: ${snapshot.label}`,
          deviceLabel: db?.deviceId || 'LOKAL-MTS-01',
          itemsAffected: snapshot.studentCount + snapshot.gradeCount,
        },
        ...(db?.syncHistory || []),
      ].slice(0, 40),
    };
    setDb(restored);
    await saveDatabase(restored, true);
    notify(`Data berhasil dipulihkan ke titik pulih "${snapshot.label}".`);
  };

  const handleDeleteSnapshot = async (snapshotId: string) => {
    const nextList = await deleteSnapshot(snapshotId);
    setSnapshots(nextList);
    notify('Titik pulih lokal dihapus.');
  };

  const handleQuickOpenReport = (studentId: string) => {
    if (!db) return;
    const st = db.students.find((s) => s.id === studentId);
    if (st) {
      setSelectedClassId(st.classId);
      setSelectedStudentId(st.id);
    }
    setActiveTab('report_pdf');
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  if (!db) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Memuat basis data lokal e-Rapor MTs...
      </div>
    );
  }

  const navSections: Array<'Utama' | 'Penilaian' | 'Laporan & Data'> = [
    'Utama',
    'Penilaian',
    'Laporan & Data',
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-[#0F241D] text-slate-100">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between gap-3 border-b border-emerald-900/60 px-5 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white overflow-hidden p-1">
            {db.profile.logoMadrasahDataUrl ? (
              <img
                src={db.profile.logoMadrasahDataUrl}
                alt="Logo Madrasah"
                className="h-full w-full object-contain rounded-xs bg-white/95 p-0.5"
              />
            ) : (
              <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden="true">
                <g transform="translate(16 16)">
                  <rect
                    x="-9"
                    y="-9"
                    width="18"
                    height="18"
                    rx="2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                  <rect
                    x="-9"
                    y="-9"
                    width="18"
                    height="18"
                    rx="2"
                    transform="rotate(45)"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                </g>
              </svg>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold tracking-tight text-white">
              e-Rapor MTs
            </p>
            <p className="truncate text-[11px] text-emerald-200/80">
              {db.profile.tahunPelajaran} · Smt {db.profile.semester} · {db.profile.jenisRapor}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Tutup navigasi"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-md p-1 text-emerald-200 hover:bg-emerald-900/60 lg:hidden cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Menu Utama" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navSections.map((sec) => (
          <div key={sec}>
            <p className="px-3 pb-1.5 text-[11px] font-medium text-emerald-300/70">{sec}</p>
            <div className="space-y-0.5">
              {NAV_ITEMS.filter((item) => item.section === sec).map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-emerald-800 text-white'
                        : 'text-emerald-100/80 hover:bg-emerald-900/60 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer Install & Quick Semester Toggle */}
      <div className="border-t border-emerald-900/60 p-4 space-y-2.5">
        <PWAInstallButton />
        <div className="text-[11px] text-emerald-200/75 leading-relaxed">
          <p className="font-medium text-emerald-100 truncate">{db.profile.namaMadrasah}</p>
          <p>Penyimpanan Lokal · Siap Offline</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">{renderSidebarContent()}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Top Header Bar (Clean SaaS Breadcrumb + Single Primary CTA) */}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Buka menu navigasi"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap">
                e-Rapor MTs
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">{activeNavMeta.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                Mode Offline
              </span>
            )}
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'report_pdf' ? 'sync' : 'report_pdf')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeTab === 'report_pdf' ? (
                <>
                  <FolderSync className="h-3.5 w-3.5" aria-hidden="true" />
                  Sinkronisasi Lokal
                </>
              ) : (
                <>
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Cetak Rapor PDF
                </>
              )}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              db={db}
              onNavigate={setActiveTab}
              onChangeReportMode={handleChangeReportMode}
              onQuickOpenGrades={(classId) => {
                setSelectedClassId(classId);
                setActiveTab('grades');
              }}
              onQuickOpenReport={handleQuickOpenReport}
            />
          )}

          {activeTab === 'students' && (
            <StudentsView
              classes={db.classes}
              students={db.students}
              onAddStudent={handleAddStudent}
              onUpdateStudent={handleUpdateStudent}
              onDeleteStudent={handleDeleteStudent}
              onBatchImportStudents={handleBatchImportStudents}
              onOpenReport={handleQuickOpenReport}
            />
          )}

          {activeTab === 'curriculum' && (
            <CurriculumView
              subjects={db.subjects}
              weights={db.profile.bobotNilai}
              onUpdateWeights={handleUpdateWeights}
              onAddSubject={handleAddSubject}
              onUpdateSubject={handleUpdateSubject}
              onDeleteSubject={handleDeleteSubject}
            />
          )}

          {activeTab === 'grades' && (
            <GradesView
              profile={db.profile}
              classes={db.classes}
              subjects={db.subjects}
              students={db.students}
              grades={db.grades}
              tahfidz={db.tahfidz}
              selectedClassId={selectedClassId}
              onSelectClassId={setSelectedClassId}
              onChangeReportMode={handleChangeReportMode}
              onUpdateGrade={handleUpdateGrade}
              onBatchImportGrades={handleBatchImportGrades}
              onUpdateTahfidz={handleUpdateTahfidz}
            />
          )}

          {activeTab === 'kokurikuler' && (
            <KokurikulerAndHomeroomView
              profile={db.profile}
              classes={db.classes}
              students={db.students}
              kokurikulerPrograms={db.kokurikulerPrograms}
              kokurikulerAssessments={db.kokurikulerAssessments}
              semesterReports={db.semesterReports}
              selectedClassId={selectedClassId}
              onSelectClassId={setSelectedClassId}
              onUpdateProgram={handleUpdateKokurikulerProgram}
              onUpdateKokurikuler={handleUpdateKokurikuler}
              onUpdateSemesterReport={handleUpdateSemesterReport}
            />
          )}

          {activeTab === 'leger' && (
            <LegerView
              profile={db.profile}
              classes={db.classes}
              subjects={db.subjects}
              students={db.students}
              grades={db.grades}
              selectedClassId={selectedClassId}
              onSelectClassId={setSelectedClassId}
              onChangeReportMode={handleChangeReportMode}
              onBatchImportGrades={handleBatchImportGrades}
              onOpenReport={handleQuickOpenReport}
            />
          )}

          {activeTab === 'report_pdf' && (
            <ReportPdfView
              db={db}
              selectedClassId={selectedClassId}
              selectedStudentId={selectedStudentId}
              onSelectClassId={setSelectedClassId}
              onSelectStudentId={setSelectedStudentId}
              onChangeReportMode={handleChangeReportMode}
              onNotify={notify}
            />
          )}

          {activeTab === 'sync' && (
            <LocalSyncView
              db={db}
              snapshots={snapshots}
              onApplySyncedDatabase={handleApplySyncedDb}
              onLogExport={handleLogExport}
              onUpdateDeviceId={(deviceId) => {
                commitDb((prev) => ({ ...prev, deviceId }));
                notify(`Label perangkat diperbarui menjadi ${deviceId}.`);
              }}
              onCreateSnapshot={handleCreateSnapshot}
              onRestoreSnapshot={handleRestoreSnapshot}
              onDeleteSnapshot={handleDeleteSnapshot}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileSettingsView
              profile={db.profile}
              classes={db.classes}
              students={db.students}
              onSaveProfile={handleSaveProfile}
              onUpdateClass={handleUpdateClass}
              onAddClass={handleAddClass}
              onDeleteClass={handleDeleteClass}
              onResetDemoData={handleResetDemoData}
            />
          )}
        </main>
      </div>

      {/* Non-intrusive Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 flex items-center justify-between gap-3 rounded-lg border border-emerald-800 bg-[#0F241D] px-4 py-3 text-xs font-medium text-white shadow-lg"
        >
          <span>{toastMessage}</span>
          <button
            type="button"
            aria-label="Tutup notifikasi"
            onClick={() => setToastMessage(null)}
            className="rounded p-0.5 text-emerald-200 hover:bg-emerald-900/70 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
