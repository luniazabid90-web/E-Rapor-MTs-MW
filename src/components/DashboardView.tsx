import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  FileDown,
  FolderSync,
  GraduationCap,
  Users,
} from 'lucide-react';
import type { NavTab, RaporDatabase, ReportMode } from '../types/rapor';
import {
  calculateClassCompletion,
  calculateClassLeger,
  calculateEffectiveReportScore,
  formatIndonesianDate,
  makeGradeKey,
} from '../utils/raporLogic';

interface DashboardViewProps {
  db: RaporDatabase;
  onNavigate: (tab: NavTab) => void;
  onChangeReportMode: (mode: ReportMode) => void;
  onQuickOpenGrades: (classId: string) => void;
  onQuickOpenReport: (studentId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  db,
  onNavigate,
  onChangeReportMode,
  onQuickOpenGrades,
  onQuickOpenReport,
}) => {
  const { profile, classes, subjects, students, grades } = db;
  const activeMode = profile.jenisRapor || 'STS';
  const scoreOptions = useMemo(
    () => ({
      mode: activeMode,
      weights: profile.bobotNilai,
      stsFormula: profile.hitungNilaiSts || 'sts_dan_sumatif',
    }),
    [activeMode, profile.bobotNilai, profile.hitungNilaiSts]
  );

  const overallStats = useMemo(() => {
    const completion = calculateClassCompletion(
      students,
      subjects,
      grades,
      profile.tahunPelajaran,
      profile.semester,
      scoreOptions
    );

    let totalScore = 0;
    let gradedCount = 0;
    for (const st of students) {
      for (const subj of subjects) {
        const key = makeGradeKey(profile.tahunPelajaran, profile.semester, st.id, subj.id);
        const val = calculateEffectiveReportScore(
          grades[key],
          profile.bobotNilai,
          activeMode,
          profile.hitungNilaiSts
        );
        if (val !== null && val !== undefined) {
          totalScore += val;
          gradedCount += 1;
        }
      }
    }

    const avgAll = gradedCount > 0 ? (totalScore / gradedCount).toFixed(1) : '0.0';
    return { ...completion, avgAll };
  }, [students, subjects, grades, profile.tahunPelajaran, profile.semester, profile.bobotNilai, activeMode, profile.hitungNilaiSts, scoreOptions]);

  const classSummaries = useMemo(() => {
    return classes.map((cls) => {
      const clsStudents = students.filter((s) => s.classId === cls.id);
      const comp = calculateClassCompletion(
        clsStudents,
        subjects,
        grades,
        profile.tahunPelajaran,
        profile.semester,
        scoreOptions
      );
      const leger = calculateClassLeger(
        clsStudents,
        subjects,
        grades,
        profile.tahunPelajaran,
        profile.semester,
        scoreOptions
      );
      const classAvg =
        leger.length > 0
          ? (leger.reduce((sum, r) => sum + r.averageScore, 0) / leger.length).toFixed(1)
          : '0.0';

      return {
        cls,
        studentCount: clsStudents.length,
        ...comp,
        classAvg,
        topStudent: leger[0] || null,
      };
    });
  }, [classes, students, subjects, grades, profile.tahunPelajaran, profile.semester, scoreOptions]);

  const studentsNeedingAttention = useMemo(() => {
    const list: Array<{
      studentId: string;
      studentName: string;
      className: string;
      belowCount: number;
      missingCount: number;
    }> = [];

    for (const st of students) {
      let belowCount = 0;
      let missingCount = 0;
      for (const subj of subjects) {
        const key = makeGradeKey(profile.tahunPelajaran, profile.semester, st.id, subj.id);
        const val = calculateEffectiveReportScore(
          grades[key],
          profile.bobotNilai,
          activeMode,
          profile.hitungNilaiSts
        );
        if (val === null) {
          missingCount++;
        } else if (val < subj.kktp) {
          belowCount++;
        }
      }
      if (belowCount > 0 || missingCount > 0) {
        const cls = classes.find((c) => c.id === st.classId);
        list.push({
          studentId: st.id,
          studentName: st.nama,
          className: cls?.name || '-',
          belowCount,
          missingCount,
        });
      }
    }
    return list.sort((a, b) => b.belowCount + b.missingCount - (a.belowCount + a.missingCount));
  }, [students, subjects, grades, classes, profile.tahunPelajaran, profile.semester, profile.bobotNilai, activeMode, profile.hitungNilaiSts]);

  return (
    <div className="space-y-8">
      {/* Institutional Banner / Hero Anchor */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>NSM {profile.nsm}</span>
              <span aria-hidden="true">·</span>
              <span>Tahun Pelajaran {profile.tahunPelajaran}</span>
              <span aria-hidden="true">·</span>
              <span>Semester {profile.semester}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-emerald-800">
                Mode Rapor {activeMode === 'STS' ? 'STS (Tengah Semester)' : 'SAS (Akhir Semester)'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Tanggal Rapor {formatIndonesianDate(profile.tanggalRapor)}</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
              {profile.namaMadrasah}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {profile.kurikulum}. Mendukung cetak Rapor Tengah Semester (STS) maupun Rapor Akhir
              Semester (SAS) secara offline di perangkat.
            </p>
          </div>
          <div className="flex flex-col items-start gap-3 sm:items-end shrink-0">
            <div
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
              role="group"
              aria-label="Pilih Mode Rapor Aktif"
            >
              <button
                type="button"
                aria-pressed={activeMode === 'STS'}
                onClick={() => onChangeReportMode('STS')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeMode === 'STS'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mode STS
              </button>
              <button
                type="button"
                aria-pressed={activeMode === 'SAS'}
                onClick={() => onChangeReportMode('SAS')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeMode === 'SAS'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mode SAS
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('grades')}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
                Input Nilai {activeMode}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('report_pdf')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileDown className="h-4 w-4" aria-hidden="true" />
                Cetak Rapor {activeMode}
              </button>
            </div>
          </div>
        </div>

        {/* 4-Column KPI Strip inside full-width bottom band */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-200 pt-6 lg:grid-cols-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Peserta Didik</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {students.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {classes.length} rombel aktif (Kelas VII–IX)
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Struktur Kurikulum</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {subjects.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Mapel Kelompok A, B &amp; Terpadu
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Kelengkapan Nilai ({activeMode})</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-emerald-800 tabular-nums">
              {overallStats.percent}%
            </p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {overallStats.filled} dari {overallStats.total} nilai terisi
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Rata-rata Madrasah ({activeMode})</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {overallStats.avgAll}
            </p>
            <p className="mt-0.5 text-xs text-amber-700 tabular-nums">
              {overallStats.belowKktp} nilai di bawah KKTP
            </p>
          </div>
        </div>
      </section>

      {/* Main Content Split: Class Readiness Table + Attention / Quick Actions */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Progress Per Rombel */}
        <section className="xl:col-span-2 rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Progres Pengisian Rapor {activeMode} per Rombel
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pemantauan kelas VII, VIII, dan IX untuk Semester {profile.semester} ({activeMode})
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('leger')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 hover:text-emerald-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat Leger Kelas
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Rombel &amp; Wali Kelas</th>
                  <th className="px-4 py-3 text-right">Siswa</th>
                  <th className="px-4 py-3">Progres Nilai</th>
                  <th className="px-4 py-3 text-right">Rata-rata</th>
                  <th className="px-6 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {classSummaries.map((item) => (
                  <tr key={item.cls.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-slate-900">
                        Kelas {item.cls.name}
                      </p>
                      <p className="text-xs text-slate-500">{item.cls.waliKelas}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                      {item.studentCount}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-700 transition-all"
                            style={{ width: `${item.percent}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-medium text-slate-700 tabular-nums">
                          {item.percent}%
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        {item.filled}/{item.total} nilai · {item.belowKktp} perlu bimbingan
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {item.classAvg}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onQuickOpenGrades(item.cls.id)}
                        className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-emerald-700 hover:text-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Input Nilai
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Attention Queue & Offline Sync Quick Card */}
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Siswa Perlu Tindak Lanjut
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Nilai di bawah KKTP atau belum lengkap
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {studentsNeedingAttention.length === 0 ? (
                <div className="px-5 py-6 text-center text-sm text-slate-500">
                  Seluruh peserta didik telah memenuhi KKTP dan kelengkapan nilai.
                </div>
              ) : (
                studentsNeedingAttention.slice(0, 5).map((item) => (
                  <div
                    key={item.studentId}
                    className="flex items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {item.studentName}
                      </p>
                      <p className="text-xs text-slate-500">
                        Kelas {item.className}
                        {item.belowCount > 0 ? ` · ${item.belowCount} mapel < KKTP` : ''}
                        {item.missingCount > 0 ? ` · ${item.missingCount} belum dinilai` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuickOpenReport(item.studentId)}
                      className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Pratinjau
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Alur Kerja Guru &amp; Wali Kelas</h2>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-left text-sm hover:border-emerald-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 font-medium text-slate-800">
                  <Users className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                  Kelola Data Siswa Kelas VII–IX
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('kokurikuler')}
                className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-left text-sm hover:border-emerald-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 font-medium text-slate-800">
                  <GraduationCap className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                  Kokurikuler (Panca Cinta) &amp; Wali Kelas
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('sync')}
                className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-left text-sm hover:border-emerald-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 font-medium text-slate-800">
                  <FolderSync className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                  Sinkronisasi &amp; Backup Data Lokal
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
