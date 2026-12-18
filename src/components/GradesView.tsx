import React, { useMemo, useRef, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import type {
  ClassRoom,
  GradeRecord,
  MadrasahProfile,
  ReportMode,
  Student,
  Subject,
  TahfidzRecord,
} from '../types/rapor';
import {
  calculateEffectiveReportScore,
  calculateFinalScore,
  calculateTahfidzAverage,
  clampScore,
  generateCompetencyDescription,
  getEffectiveDescription,
  getPredicate,
  getPredicateLabel,
  isScorePassed,
  makeGradeKey,
  makeStudentSemesterKey,
  parseSubjectGradesCsv,
} from '../utils/raporLogic';

interface GradesViewProps {
  profile: MadrasahProfile;
  classes: ClassRoom[];
  subjects: Subject[];
  students: Student[];
  grades: Record<string, GradeRecord>;
  tahfidz: Record<string, TahfidzRecord>;
  selectedClassId: string;
  onSelectClassId: (classId: string) => void;
  onChangeReportMode: (mode: ReportMode) => void;
  onUpdateGrade: (grade: GradeRecord) => void;
  onBatchImportGrades: (grades: Record<string, GradeRecord>, summary: string, count: number) => void;
  onUpdateTahfidz: (record: TahfidzRecord) => void;
}

export const GradesView: React.FC<GradesViewProps> = ({
  profile,
  classes,
  subjects,
  students,
  grades,
  tahfidz,
  selectedClassId,
  onSelectClassId,
  onChangeReportMode,
  onUpdateGrade,
  onBatchImportGrades,
  onUpdateTahfidz,
}) => {
  const [mode, setMode] = useState<'academic' | 'tahfidz'>('academic');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id || '');
  const [expandedDescStudentId, setExpandedDescStudentId] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const reportMode: ReportMode = profile.jenisRapor || 'STS';
  const isStsMode = reportMode === 'STS';
  const visibleScoreFields = isStsMode
    ? (['sumatif1', 'sumatif2', 'sumatif3', 'sts'] as const)
    : (['sumatif1', 'sumatif2', 'sumatif3', 'sts', 'sas'] as const);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || subjects[0],
    [subjects, selectedSubjectId]
  );

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0],
    [classes, selectedClassId]
  );

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === activeClass?.id)
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    [students, activeClass]
  );

  const handleScoreChange = (
    student: Student,
    field: 'sumatif1' | 'sumatif2' | 'sumatif3' | 'sts' | 'sas',
    rawValue: string
  ) => {
    if (!activeSubject) return;
    const key = makeGradeKey(profile.tahunPelajaran, profile.semester, student.id, activeSubject.id);
    const existing = grades[key];
    const parsed = rawValue.trim() === '' ? null : clampScore(Number(rawValue));

    const nextComponents = {
      sumatif1: field === 'sumatif1' ? parsed : (existing?.sumatif1 ?? null),
      sumatif2: field === 'sumatif2' ? parsed : (existing?.sumatif2 ?? null),
      sumatif3: field === 'sumatif3' ? parsed : (existing?.sumatif3 ?? null),
      sts: field === 'sts' ? parsed : (existing?.sts ?? null),
      sas: field === 'sas' ? parsed : (existing?.sas ?? null),
    };

    const nilaiAkhir = calculateFinalScore(nextComponents, profile.bobotNilai);

    onUpdateGrade({
      id: key,
      studentId: student.id,
      subjectId: activeSubject.id,
      semester: profile.semester,
      tahunPelajaran: profile.tahunPelajaran,
      ...nextComponents,
      nilaiAkhir,
      deskripsiManual: existing?.deskripsiManual ?? '',
      gunakanDeskripsiOtomatis: existing?.gunakanDeskripsiOtomatis ?? true,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDescriptionChange = (
    student: Student,
    manualText: string,
    useAuto: boolean
  ) => {
    if (!activeSubject) return;
    const key = makeGradeKey(profile.tahunPelajaran, profile.semester, student.id, activeSubject.id);
    const existing = grades[key];
    onUpdateGrade({
      id: key,
      studentId: student.id,
      subjectId: activeSubject.id,
      semester: profile.semester,
      tahunPelajaran: profile.tahunPelajaran,
      sumatif1: existing?.sumatif1 ?? null,
      sumatif2: existing?.sumatif2 ?? null,
      sumatif3: existing?.sumatif3 ?? null,
      sts: existing?.sts ?? null,
      sas: existing?.sas ?? null,
      nilaiAkhir: existing?.nilaiAkhir ?? null,
      deskripsiManual: manualText,
      gunakanDeskripsiOtomatis: useAuto,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDownloadCsvTemplate = () => {
    if (!activeSubject || !activeClass) return;
    const header = 'NIS,Nama,Sumatif1,Sumatif2,Sumatif3,STS,SAS,DeskripsiManual';
    const rows = classStudents.map((st) => {
      const key = makeGradeKey(profile.tahunPelajaran, profile.semester, st.id, activeSubject.id);
      const rec = grades[key];
      return [
        st.nis,
        `"${st.nama}"`,
        rec?.sumatif1 ?? '',
        rec?.sumatif2 ?? '',
        rec?.sumatif3 ?? '',
        rec?.sts ?? '',
        rec?.sas ?? '',
        rec?.deskripsiManual ? `"${rec.deskripsiManual.replace(/"/g, '""')}"` : '',
      ].join(',');
    });
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Template_Nilai_${activeClass.name}_${activeSubject.code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeSubject || !activeClass) return;
    const text = await file.text();
    const res = parseSubjectGradesCsv(
      text,
      classStudents,
      activeSubject.id,
      profile.tahunPelajaran,
      profile.semester,
      profile.bobotNilai
    );
    if (res.matchedCount > 0) {
      onBatchImportGrades(
        res.updatedGrades,
        `Impor CSV nilai ${activeSubject.name} kelas ${activeClass.name}`,
        res.matchedCount
      );
      setImportNotice(
        `Berhasil mengimpor ${res.matchedCount} nilai siswa (${res.skippedLines} baris dilewati).`
      );
    } else {
      setImportNotice('Tidak ada NIS/NISN siswa pada kelas ini yang cocok di berkas CSV.');
    }
    e.target.value = '';
  };

  const handleTahfidzChange = (
    student: Student,
    patch: Partial<TahfidzRecord>
  ) => {
    const key = makeStudentSemesterKey(profile.tahunPelajaran, profile.semester, student.id);
    const existing = tahfidz[key];
    onUpdateTahfidz({
      id: key,
      studentId: student.id,
      semester: profile.semester,
      tahunPelajaran: profile.tahunPelajaran,
      targetJuz: existing?.targetJuz ?? 'Juz 30',
      capaianJuz: existing?.capaianJuz ?? '',
      surahTerakhir: existing?.surahTerakhir ?? '',
      kelancaran: existing?.kelancaran ?? null,
      tajwid: existing?.tajwid ?? null,
      makhraj: existing?.makhraj ?? null,
      catatanPembimbing: existing?.catatanPembimbing ?? '',
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const subjectStats = useMemo(() => {
    if (!activeSubject) return { avg: '-', tuntas: 0, total: 0 };
    let sum = 0;
    let count = 0;
    let tuntas = 0;
    for (const st of classStudents) {
      const key = makeGradeKey(profile.tahunPelajaran, profile.semester, st.id, activeSubject.id);
      const val = calculateEffectiveReportScore(
        grades[key],
        profile.bobotNilai,
        reportMode,
        profile.hitungNilaiSts
      );
      if (val !== null) {
        sum += val;
        count++;
        if (val >= activeSubject.kktp) tuntas++;
      }
    }
    return {
      avg: count > 0 ? (sum / count).toFixed(1) : '-',
      tuntas,
      total: classStudents.length,
    };
  }, [activeSubject, classStudents, grades, profile.tahunPelajaran, profile.semester, profile.bobotNilai, reportMode, profile.hitungNilaiSts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Input Nilai &amp; Capaian Kompetensi</h1>
          <p className="text-sm text-slate-500">
            Semester {profile.semester} ·{' '}
            {isStsMode
              ? profile.hitungNilaiSts === 'sts_murni'
                ? 'Mode STS (Nilai STS Murni — Kolom SAS disembunyikan)'
                : `Mode STS (Sumatif ${profile.bobotNilai.sumatif}% & STS ${profile.bobotNilai.sts}% — Tanpa SAS)`
              : `Mode SAS · Bobot: Sumatif ${profile.bobotNilai.sumatif}% · STS ${profile.bobotNilai.sts}% · SAS ${profile.bobotNilai.sas}%`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* STS / SAS Report Mode Toggle */}
          <div
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-950/10 p-1"
            role="group"
            aria-label="Mode Penilaian STS atau SAS"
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
              Mode STS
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
              Mode SAS
            </button>
          </div>

          {/* Academic / Tahfidz Switcher */}
          <div
            className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1"
            role="tablist"
            aria-label="Jenis Penilaian"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'academic'}
              onClick={() => setMode('academic')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'academic'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Nilai Mapel (A/B/C)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'tahfidz'}
              onClick={() => setMode('tahfidz')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'tahfidz'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Program Tahfidz Terpadu
            </button>
          </div>
        </div>
      </div>

      {/* Selector Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div>
              <label htmlFor="grade-class-select" className="block text-xs font-medium text-slate-600">
                Rombel / Kelas
              </label>
              <select
                id="grade-class-select"
                value={activeClass?.id || ''}
                onChange={(e) => onSelectClassId(e.target.value)}
                className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-emerald-700 focus:outline-none min-w-[160px]"
              >
                {classes.map((cls) => {
                  const count = students.filter((s) => s.classId === cls.id).length;
                  return (
                    <option key={cls.id} value={cls.id}>
                      Kelas {cls.name} ({count} siswa)
                    </option>
                  );
                })}
              </select>
            </div>

            {mode === 'academic' && activeSubject && (
              <div>
                <label
                  htmlFor="grade-subject-select"
                  className="block text-xs font-medium text-slate-600"
                >
                  Mata Pelajaran
                </label>
                <select
                  id="grade-subject-select"
                  value={activeSubject.id}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                  className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-emerald-700 focus:outline-none min-w-[260px]"
                >
                  <optgroup label="Kelompok A — PAI & Bahasa Arab">
                    {subjects
                      .filter((s) => s.group === 'A')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.code}] {s.name} (KKTP {s.kktp})
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="Kelompok B — Umum Merdeka">
                    {subjects
                      .filter((s) => s.group === 'B')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.code}] {s.name} (KKTP {s.kktp})
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="Kelompok C — Mulok & Terpadu">
                    {subjects
                      .filter((s) => s.group === 'C')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.code}] {s.name} (KKTP {s.kktp})
                        </option>
                      ))}
                  </optgroup>
                </select>
              </div>
            )}
          </div>

          {mode === 'academic' && activeSubject && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap">
                <span>KKTP <strong className="font-mono text-slate-900">{activeSubject.kktp}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Rata-rata <strong className="font-mono text-slate-900">{subjectStats.avg}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Tuntas <strong className="font-mono text-emerald-800">{subjectStats.tuntas}/{subjectStats.total}</strong></span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Unduh CSV
                </button>
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50/60 px-3 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100/70 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Impor CSV
                </button>
              </div>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={handleImportCsv}
              />
            </div>
          )}
        </div>

        {importNotice && (
          <div className="mt-3 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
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
      </div>

      {/* Mode 1: Academic Grade Sheet */}
      {mode === 'academic' && activeSubject && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3 w-10">No</th>
                  <th className="px-4 py-3 min-w-[200px]">Nama Peserta Didik</th>
                  <th className="px-2 py-3 text-center w-20">Sum. 1</th>
                  <th className="px-2 py-3 text-center w-20">Sum. 2</th>
                  <th className="px-2 py-3 text-center w-20">Sum. 3</th>
                  <th className="px-2 py-3 text-center w-20">STS</th>
                  {!isStsMode && <th className="px-2 py-3 text-center w-20">SAS</th>}
                  <th className="px-3 py-3 text-right w-24">
                    {isStsMode ? 'Nilai STS' : 'Akhir'}
                  </th>
                  <th className="px-3 py-3 w-36">Predikat &amp; Status</th>
                  <th className="px-4 py-3 text-right w-36">Deskripsi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {classStudents.map((student, idx) => {
                  const key = makeGradeKey(
                    profile.tahunPelajaran,
                    profile.semester,
                    student.id,
                    activeSubject.id
                  );
                  const rec = grades[key];
                  const score = calculateEffectiveReportScore(
                    rec,
                    profile.bobotNilai,
                    reportMode,
                    profile.hitungNilaiSts
                  );
                  const pred = getPredicate(score, activeSubject.kktp);
                  const passed = isScorePassed(score, activeSubject.kktp);
                  const isExpanded = expandedDescStudentId === student.id;
                  const effectiveDesc = getEffectiveDescription(
                    student.nama,
                    activeSubject,
                    rec,
                    score
                  );

                  return (
                    <React.Fragment key={student.id}>
                      <tr className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{student.nama}</p>
                          <p className="font-mono text-xs text-slate-400 tabular-nums">
                            NIS {student.nis}
                          </p>
                        </td>
                        {visibleScoreFields.map((field) => {
                          const labelMap = {
                            sumatif1: 'Sumatif 1',
                            sumatif2: 'Sumatif 2',
                            sumatif3: 'Sumatif 3',
                            sts: 'STS',
                            sas: 'SAS',
                          };
                          return (
                            <td key={field} className="px-1.5 py-2 text-center">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                aria-label={`${labelMap[field]} ${student.nama}`}
                                value={rec?.[field] ?? ''}
                                onChange={(e) =>
                                  handleScoreChange(student, field, e.target.value)
                                }
                                className="w-16 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-center font-mono text-sm tabular-nums text-slate-900 focus:border-emerald-700 focus:outline-none"
                                placeholder="-"
                              />
                            </td>
                          );
                        })}
                        <td className="px-3 py-3 text-right font-mono text-base font-bold tabular-nums text-slate-900">
                          {score !== null ? score : '-'}
                        </td>
                        <td className="px-3 py-3 text-xs">
                          {score === null ? (
                            <span className="text-slate-400">Belum dinilai</span>
                          ) : (
                            <div>
                              <span
                                className={`font-semibold ${
                                  passed ? 'text-emerald-800' : 'text-amber-700'
                                }`}
                              >
                                {pred} · {getPredicateLabel(pred)}
                              </span>
                              <p className="text-[11px] text-slate-500">
                                {passed ? 'Mencapai KKTP' : `Di bawah KKTP (${activeSubject.kktp})`}
                              </p>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDescStudentId(isExpanded ? null : student.id)
                            }
                            className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-emerald-700 hover:text-emerald-800 whitespace-nowrap cursor-pointer"
                          >
                            {isExpanded ? 'Tutup Deskripsi' : 'Capaian'}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={isStsMode ? 9 : 10} className="px-6 py-4">
                            <div className="space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-800">
                                  Deskripsi Capaian Kompetensi — {student.nama} ({activeSubject.name})
                                </span>
                                <div className="flex items-center gap-3">
                                  <span className="text-xs text-slate-500">
                                    Mode:{' '}
                                    <strong>
                                      {rec?.gunakanDeskripsiOtomatis !== false
                                        ? 'Otomatis dari TP & Nilai'
                                        : 'Suntingan Manual'}
                                    </strong>
                                  </span>
                                  {rec?.gunakanDeskripsiOtomatis === false && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDescriptionChange(student, '', true)
                                      }
                                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
                                    >
                                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                      Kembalikan Otomatis
                                    </button>
                                  )}
                                </div>
                              </div>
                              <textarea
                                rows={2}
                                aria-label={`Deskripsi capaian ${student.nama}`}
                                value={
                                  rec?.gunakanDeskripsiOtomatis === false
                                    ? rec.deskripsiManual
                                    : effectiveDesc
                                }
                                onChange={(e) =>
                                  handleDescriptionChange(student, e.target.value, false)
                                }
                                placeholder={
                                  generateCompetencyDescription(student.nama, activeSubject, score) ||
                                  'Isi nilai terlebih dahulu untuk menghasilkan deskripsi otomatis, atau ketik manual...'
                                }
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 leading-relaxed focus:border-emerald-700 focus:outline-none"
                              />
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mode 2: Tahfidz Al-Qur'an Terpadu */}
      {mode === 'tahfidz' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Penilaian Program Tahfidz Al-Qur&apos;an Terpadu — Kelas {activeClass?.name}
            </h2>
            <p className="text-xs text-slate-500">
              Mencatat progres hafalan juz, surah terakhir, penilaian kelancaran, tajwid, dan makharijul huruf.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3 min-w-[180px]">Peserta Didik</th>
                  <th className="px-3 py-3 min-w-[140px]">Capaian Juz</th>
                  <th className="px-3 py-3 min-w-[190px]">Surah Terakhir</th>
                  <th className="px-2 py-3 text-center w-20">Lancar</th>
                  <th className="px-2 py-3 text-center w-20">Tajwid</th>
                  <th className="px-2 py-3 text-center w-20">Makhraj</th>
                  <th className="px-3 py-3 text-right w-16">Rata</th>
                  <th className="px-4 py-3 min-w-[220px]">Catatan Pembimbing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {classStudents.map((student) => {
                  const key = makeStudentSemesterKey(
                    profile.tahunPelajaran,
                    profile.semester,
                    student.id
                  );
                  const rec = tahfidz[key];
                  const avg = rec ? calculateTahfidzAverage(rec) : null;

                  return (
                    <tr key={student.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{student.nama}</p>
                        <p className="text-xs text-slate-500">{rec?.targetJuz || 'Juz 30'}</p>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          aria-label={`Capaian juz ${student.nama}`}
                          value={rec?.capaianJuz || ''}
                          onChange={(e) =>
                            handleTahfidzChange(student, { capaianJuz: e.target.value })
                          }
                          className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                          placeholder="1 Juz (Juz 30)"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          aria-label={`Surah terakhir ${student.nama}`}
                          value={rec?.surahTerakhir || ''}
                          onChange={(e) =>
                            handleTahfidzChange(student, { surahTerakhir: e.target.value })
                          }
                          className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                          placeholder="QS. An-Naba 1-40"
                        />
                      </td>
                      {(['kelancaran', 'tajwid', 'makhraj'] as const).map((field) => (
                        <td key={field} className="px-1.5 py-2 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            aria-label={`${field} ${student.nama}`}
                            value={rec?.[field] ?? ''}
                            onChange={(e) =>
                              handleTahfidzChange(student, {
                                [field]:
                                  e.target.value.trim() === ''
                                    ? null
                                    : clampScore(Number(e.target.value)),
                              })
                            }
                            className="w-16 rounded-md border border-slate-200 px-2 py-1.5 text-center font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
                          />
                        </td>
                      ))}
                      <td className="px-3 py-3 text-right font-mono font-bold tabular-nums text-emerald-800">
                        {avg !== null ? avg : '-'}
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="text"
                          aria-label={`Catatan pembimbing ${student.nama}`}
                          value={rec?.catatanPembimbing || ''}
                          onChange={(e) =>
                            handleTahfidzChange(student, { catatanPembimbing: e.target.value })
                          }
                          className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                          placeholder="Catatan murajaah..."
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
