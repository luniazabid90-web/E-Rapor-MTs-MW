import React, { useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import type {
  ClassRoom,
  GradeRecord,
  MadrasahProfile,
  ReportMode,
  Student,
  Subject,
} from '../types/rapor';
import { calculateClassLeger } from '../utils/raporLogic';
import {
  downloadLegerExportXlsx,
  downloadLegerTemplateXlsx,
  parseGradeImportBuffer,
} from '../utils/gradeExcel';

interface LegerViewProps {
  profile: MadrasahProfile;
  classes: ClassRoom[];
  subjects: Subject[];
  students: Student[];
  grades: Record<string, GradeRecord>;
  selectedClassId: string;
  onSelectClassId: (classId: string) => void;
  onChangeReportMode: (mode: ReportMode) => void;
  onBatchImportGrades: (grades: Record<string, GradeRecord>, summary: string, count: number) => void;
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
  onBatchImportGrades,
  onOpenReport,
}) => {
  const reportMode: ReportMode = profile.jenisRapor || 'STS';
  const [busyAction, setBusyAction] = useState<'template' | 'export' | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const legerImportRef = useRef<HTMLInputElement>(null);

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

  const handleDownloadTemplate = async () => {
    if (!activeClass) return;
    setBusyAction('template');
    try {
      await downloadLegerTemplateXlsx({
        className: activeClass.name,
        waliKelas: activeClass.waliKelas,
        subjects,
        students: classStudents,
        grades,
        profile,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportExcel = async () => {
    if (!activeClass) return;
    setBusyAction('export');
    try {
      await downloadLegerExportXlsx({
        className: activeClass.name,
        waliKelas: activeClass.waliKelas,
        subjects,
        legerRows,
        profile,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportLeger = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeClass) return;
    const buffer = await file.arrayBuffer();
    const res = parseGradeImportBuffer({
      buffer,
      classStudents,
      subjects,
      existingGrades: grades,
      tahunPelajaran: profile.tahunPelajaran,
      semester: profile.semester,
      weights: profile.bobotNilai,
      reportMode,
      preferredKind: 'leger',
    });

    if (res.error) {
      setImportNotice(res.error);
      return;
    }

    if (res.updatedCells > 0) {
      const summary = `Impor Leger ${reportMode} Kelas ${activeClass.name} (${res.matchedStudents} siswa, ${res.updatedCells} nilai)`;
      onBatchImportGrades(res.updatedGrades, summary, res.updatedCells);
      setImportNotice(
        `Berhasil mengimpor ${res.updatedCells} nilai untuk ${res.matchedStudents} siswa Kelas ${activeClass.name} (Mode ${reportMode}).`
      );
    } else {
      setImportNotice(`Tidak ada nilai siswa Kelas ${activeClass.name} yang cocok pada berkas leger.`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Leger Nilai Kelas ({reportMode === 'STS' ? 'Tengah Semester / STS' : 'Akhir Semester / SAS'})
          </h1>
          <p className="text-sm text-slate-500">
            Rekapitulasi nilai seluruh mata pelajaran, jumlah, rata-rata, dan peringkat otomatis untuk mode {reportMode}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleDownloadTemplate()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-700/40 bg-emerald-50/70 px-3.5 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100/70 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            {busyAction === 'template' ? 'Menyiapkan...' : 'Template Leger (.xlsx)'}
          </button>
          <button
            type="button"
            onClick={() => legerImportRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Impor Leger (.xlsx)
          </button>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleExportExcel()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {busyAction === 'export' ? 'Menyiapkan...' : `Ekspor Leger ${reportMode} (.xlsx)`}
          </button>
          <input
            ref={legerImportRef}
            type="file"
            accept=".xlsx,.xls,.csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-label="Impor berkas Excel leger nilai kelas"
            className="hidden"
            onChange={(e) => void handleImportLeger(e)}
          />
        </div>
      </div>

      {importNotice && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
          <span>{importNotice}</span>
          <button
            type="button"
            onClick={() => setImportNotice(null)}
            className="font-medium underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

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
