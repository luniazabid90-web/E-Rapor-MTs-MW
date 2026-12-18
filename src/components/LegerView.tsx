import React, { useMemo } from 'react';
import { Download } from 'lucide-react';
import type {
  ClassRoom,
  GradeRecord,
  MadrasahProfile,
  ReportMode,
  Student,
  Subject,
} from '../types/rapor';
import { buildLegerCsv, calculateClassLeger } from '../utils/raporLogic';

interface LegerViewProps {
  profile: MadrasahProfile;
  classes: ClassRoom[];
  subjects: Subject[];
  students: Student[];
  grades: Record<string, GradeRecord>;
  selectedClassId: string;
  onSelectClassId: (classId: string) => void;
  onChangeReportMode: (mode: ReportMode) => void;
  onOpenReport: (studentId: string) => void;
}

export const LegerView: React.FC<LegerViewProps> = ({
  profile,
  classes,
  subjects,
  students,
  grades,
  selectedClassId,
  onSelectClassId,
  onChangeReportMode,
  onOpenReport,
}) => {
  const reportMode: ReportMode = profile.jenisRapor || 'STS';

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0],
    [classes, selectedClassId]
  );

  const classStudents = useMemo(
    () => students.filter((s) => s.classId === activeClass?.id),
    [students, activeClass]
  );

  const legerRows = useMemo(
    () =>
      calculateClassLeger(
        classStudents,
        subjects,
        grades,
        profile.tahunPelajaran,
        profile.semester,
        {
          mode: reportMode,
          weights: profile.bobotNilai,
          stsFormula: profile.hitungNilaiSts,
        }
      ),
    [
      classStudents,
      subjects,
      grades,
      profile.tahunPelajaran,
      profile.semester,
      reportMode,
      profile.bobotNilai,
      profile.hitungNilaiSts,
    ]
  );

  const subjectAverages = useMemo(() => {
    const map: Record<string, string> = {};
    for (const subj of subjects) {
      let sum = 0;
      let count = 0;
      for (const row of legerRows) {
        const val = row.scoresBySubject[subj.id];
        if (val !== null && val !== undefined) {
          sum += val;
          count++;
        }
      }
      map[subj.id] = count > 0 ? (sum / count).toFixed(1) : '-';
    }
    return map;
  }, [subjects, legerRows]);

  const handleExportCsv = () => {
    if (!activeClass) return;
    const csv = buildLegerCsv(activeClass.name, subjects, legerRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Leger_${reportMode}_Kelas_${activeClass.name}_${profile.semester}_${profile.tahunPelajaran.replace('/', '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Leger Nilai Kelas ({reportMode === 'STS' ? 'Tengah Semester / STS' : 'Akhir Semester / SAS'})
          </h1>
          <p className="text-sm text-slate-500">
            Rekapitulasi nilai seluruh mata pelajaran, jumlah, rata-rata, dan peringkat otomatis untuk mode {reportMode}.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Ekspor Leger {reportMode} CSV
        </button>
      </div>

      {/* Class & Mode Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
            role="tablist"
            aria-label="Pilih Kelas Leger"
          >
            {classes.map((cls) => (
              <button
                key={cls.id}
                type="button"
                role="tab"
                aria-selected={activeClass?.id === cls.id}
                onClick={() => onSelectClassId(cls.id)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeClass?.id === cls.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Kelas {cls.name}
              </button>
            ))}
          </div>

          <div
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-950/10 p-1"
            role="group"
            aria-label="Mode Leger STS atau SAS"
          >
            <button
              type="button"
              aria-pressed={reportMode === 'STS'}
              onClick={() => onChangeReportMode('STS')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                reportMode === 'STS'
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Leger STS
            </button>
            <button
              type="button"
              aria-pressed={reportMode === 'SAS'}
              onClick={() => onChangeReportMode('SAS')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                reportMode === 'SAS'
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Leger SAS
            </button>
          </div>
        </div>
        {activeClass && (
          <div className="text-xs text-slate-600">
            Wali Kelas: <strong className="text-slate-900">{activeClass.waliKelas}</strong> ·{' '}
            <span className="font-mono tabular-nums">{legerRows.length} siswa</span>
          </div>
        )}
      </div>

      {/* Matrix Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="sticky left-0 z-10 bg-slate-50 px-3 py-3 text-center w-12">Rank</th>
                <th className="sticky left-12 z-10 bg-slate-50 px-4 py-3 min-w-[190px] border-r border-slate-200">
                  Nama Peserta Didik
                </th>
                {subjects.map((subj) => (
                  <th
                    key={subj.id}
                    title={`${subj.name} (KKTP ${subj.kktp})`}
                    className="px-2.5 py-3 text-center font-mono text-[11px] font-semibold text-slate-700"
                  >
                    {subj.code}
                  </th>
                ))}
                <th className="px-3 py-3 text-right font-semibold text-slate-700 border-l border-slate-200">
                  Jumlah
                </th>
                <th className="px-3 py-3 text-right font-semibold text-slate-700">Rata-rata</th>
                <th className="px-3 py-3 text-center font-semibold text-slate-700">Tuntas</th>
                <th className="px-4 py-3 text-right">Rapor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {legerRows.map((row) => (
                <tr key={row.student.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="sticky left-0 bg-white px-3 py-3 text-center font-mono font-bold text-slate-900 tabular-nums">
                    {row.rank}
                  </td>
                  <td className="sticky left-12 bg-white px-4 py-3 border-r border-slate-200">
                    <p className="font-medium text-slate-900 whitespace-nowrap">
                      {row.student.nama}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {row.student.nis}
                    </p>
                  </td>
                  {subjects.map((subj) => {
                    const val = row.scoresBySubject[subj.id];
                    const below = val !== null && val < subj.kktp;
                    return (
                      <td
                        key={subj.id}
                        className={`px-2.5 py-3 text-center font-mono tabular-nums ${
                          val === null
                            ? 'text-slate-300'
                            : below
                            ? 'font-semibold text-amber-700 bg-amber-50/60'
                            : 'text-slate-800'
                        }`}
                      >
                        {val !== null ? val : '-'}
                      </td>
                    );
                  })}
                  <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums border-l border-slate-200">
                    {row.totalScore}
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-bold text-emerald-800 tabular-nums">
                    {row.averageScore.toFixed(2)}
                  </td>
                  <td className="px-3 py-3 text-center font-mono text-slate-700 tabular-nums">
                    {row.passedCount}/{subjects.length}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenReport(row.student.id)}
                      className="font-medium text-emerald-800 hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Cetak
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-xs text-slate-700">
                <td colSpan={2} className="sticky left-0 bg-slate-50 px-4 py-3 border-r border-slate-200">
                  Rata-rata Kelas per Mapel
                </td>
                {subjects.map((subj) => (
                  <td
                    key={subj.id}
                    className="px-2.5 py-3 text-center font-mono tabular-nums text-slate-900"
                  >
                    {subjectAverages[subj.id]}
                  </td>
                ))}
                <td colSpan={4} className="px-4 py-3 text-right text-slate-500 font-normal">
                  Nilai berlatar kuning menandakan di bawah KKTP
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
