import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileDown, Files, Printer } from 'lucide-react';
import type { RaporDatabase, ReportMode } from '../types/rapor';
import {
  calculateEffectiveReportScore,
  calculateTahfidzAverage,
  formatIndonesianDate,
  getEffectiveDescription,
  getEffectiveKokurikulerDescription,
  getPredicate,
  KOKURIKULER_LEVEL_LABELS,
  makeGradeKey,
  makeStudentSemesterKey,
} from '../utils/raporLogic';
import { exportClassRaporPdf, exportStudentRaporPdf } from '../utils/pdfExport';

interface ReportPdfViewProps {
  db: RaporDatabase;
  selectedClassId: string;
  selectedStudentId: string;
  onSelectClassId: (classId: string) => void;
  onSelectStudentId: (studentId: string) => void;
  onChangeReportMode: (mode: ReportMode) => void;
  onNotify: (msg: string) => void;
}

export const ReportPdfView: React.FC<ReportPdfViewProps> = ({
  db,
  selectedClassId,
  selectedStudentId,
  onSelectClassId,
  onSelectStudentId,
  onChangeReportMode,
  onNotify,
}) => {
  const {
    profile,
    classes,
    subjects,
    students,
    grades,
    tahfidz,
    kokurikulerPrograms,
    kokurikulerAssessments,
    semesterReports,
  } = db;
  const [exporting, setExporting] = useState<'single' | 'class' | null>(null);
  const reportMode: ReportMode = profile.jenisRapor || 'STS';
  const isStsMode = reportMode === 'STS';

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

  const activeStudent = useMemo(
    () => classStudents.find((s) => s.id === selectedStudentId) || classStudents[0] || null,
    [classStudents, selectedStudentId]
  );

  const activeIdx = activeStudent
    ? classStudents.findIndex((s) => s.id === activeStudent.id)
    : -1;

  const semKey = activeStudent
    ? makeStudentSemesterKey(profile.tahunPelajaran, profile.semester, activeStudent.id)
    : '';
  const thf = semKey ? tahfidz[semKey] : undefined;
  const thfAvg = thf ? calculateTahfidzAverage(thf) : null;
  const kokuAssessment = semKey ? kokurikulerAssessments[semKey] : undefined;
  const kokuProgram =
    kokurikulerPrograms.find((p) => p.id === kokuAssessment?.programId) || kokurikulerPrograms[0];
  const activeKokuIndicators = useMemo(() => {
    if (!kokuProgram) return [];
    const active = kokuProgram.indicators.filter((i) => i.aktifSemesterIni);
    return active.length > 0 ? active : kokuProgram.indicators.slice(0, 3);
  }, [kokuProgram]);
  const semReport = semKey ? semesterReports[semKey] : undefined;

  const handleExportSinglePdf = () => {
    if (!activeStudent) return;
    setExporting('single');
    try {
      const filename = exportStudentRaporPdf(db, activeStudent);
      onNotify(`Berhasil mengunduh PDF: ${filename}`);
    } finally {
      setExporting(null);
    }
  };

  const handleExportClassPdf = () => {
    if (!activeClass || classStudents.length === 0) return;
    setExporting('class');
    try {
      const filename = exportClassRaporPdf(db, activeClass.id);
      onNotify(`Berhasil mengunduh PDF kolektif (${classStudents.length} siswa): ${filename}`);
    } finally {
      setExporting(null);
    }
  };

  const groupMeta: Array<{ key: 'A' | 'B' | 'C'; title: string }> = [
    { key: 'A', title: 'Kelompok A — Pendidikan Agama Islam & Bahasa Arab' },
    { key: 'B', title: 'Kelompok B — Mata Pelajaran Umum (KMA 1503/2025)' },
    {
      key: 'C',
      title: 'Kelompok C — Muatan Lokal & Tambahan Terpadu (Prakarya, Bahasa Jawa, Aswaja, Tahfidz)',
    },
  ];

  let subjectCounter = 1;

  return (
    <div className="space-y-6">
      {/* Control Toolbar (hidden when printing) */}
      <div className="no-print space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 max-w-xl">
            <h1 className="text-xl font-bold text-slate-900">
              Cetak &amp; Unduh Rapor {reportMode} PDF (A4)
            </h1>
            <p className="text-sm text-slate-500">
              {isStsMode
                ? 'Format ringkas Rapor Sumatif Tengah Semester (STS) KMA 1503/2025 — siap unduh PDF offline atau cetak A4.'
                : 'Format lengkap Rapor Sumatif Akhir Semester (SAS) KMA 1503/2025 dengan Kokurikuler 8 Dimensi & Panca Cinta.'}
            </p>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!activeStudent || exporting !== null}
              onClick={handleExportSinglePdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              {exporting === 'single' ? 'Menyusun PDF...' : `Unduh PDF ${reportMode}`}
            </button>
            <button
              type="button"
              disabled={!activeClass || classStudents.length === 0 || exporting !== null}
              onClick={handleExportClassPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Files className="h-3.5 w-3.5" aria-hidden="true" />
              {exporting === 'class'
                ? 'Menyusun Kolektif...'
                : `PDF ${reportMode} 1 Kelas (${classStudents.length})`}
            </button>
            <button
              type="button"
              disabled={!activeStudent}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Cetak A4
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3.5">
            <div
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-950/10 p-1 self-start"
              role="group"
              aria-label="Pilih Jenis Rapor STS atau SAS"
            >
              <button
                type="button"
                aria-pressed={isStsMode}
                onClick={() => onChangeReportMode('STS')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isStsMode
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Rapor STS (Tengah Semester)
              </button>
              <button
                type="button"
                aria-pressed={!isStsMode}
                onClick={() => onChangeReportMode('SAS')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !isStsMode
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Rapor SAS (Akhir Semester)
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {isStsMode
                ? profile.hitungNilaiSts === 'sts_murni'
                  ? 'Rumus STS aktif: Nilai STS Murni'
                  : `Rumus STS aktif: Gabungan Sumatif (${profile.bobotNilai.sumatif}%) & STS (${profile.bobotNilai.sts}%)`
                : `Rumus SAS aktif: Sumatif ${profile.bobotNilai.sumatif}% · STS ${profile.bobotNilai.sts}% · SAS ${profile.bobotNilai.sas}%`}
            </p>
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div>
                <label htmlFor="pdf-class-select" className="block text-xs font-medium text-slate-600">
                  Rombel / Kelas
                </label>
                <select
                  id="pdf-class-select"
                  value={activeClass?.id || ''}
                  onChange={(e) => {
                    onSelectClassId(e.target.value);
                    onSelectStudentId('');
                  }}
                  className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-emerald-700 focus:outline-none"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      Kelas {cls.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pdf-student-select" className="block text-xs font-medium text-slate-600">
                  Peserta Didik
                </label>
                <select
                  id="pdf-student-select"
                  value={activeStudent?.id || ''}
                  onChange={(e) => onSelectStudentId(e.target.value)}
                  className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium min-w-[260px] focus:border-emerald-700 focus:outline-none"
                >
                  {classStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.nama} (NIS {st.nis})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={activeIdx <= 0}
                onClick={() => activeIdx > 0 && onSelectStudentId(classStudents[activeIdx - 1].id)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Sebelumnya
              </button>
              <span className="font-mono text-xs text-slate-500 tabular-nums px-1">
                {activeIdx >= 0 ? `${activeIdx + 1}/${classStudents.length}` : '0/0'}
              </span>
              <button
                type="button"
                disabled={activeIdx < 0 || activeIdx >= classStudents.length - 1}
                onClick={() =>
                  activeIdx < classStudents.length - 1 &&
                  onSelectStudentId(classStudents[activeIdx + 1].id)
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Printable Official A4 Sheet */}
      {!activeStudent || !activeClass ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Pilih kelas dan peserta didik untuk melihat pratinjau rapor A4.
        </div>
      ) : (
        <article
          data-testid="rapor-a4-preview"
          className="rapor-sheet mx-auto max-w-[820px] rounded-xl border border-slate-300 bg-white p-6 sm:p-10 text-slate-900 shadow-xs"
        >
          {/* Official Kop Madrasah */}
          <header className="flex items-center gap-3 sm:gap-4 border-b-[3px] border-double border-emerald-900 pb-4">
            {/* Left Logo: Kemenag (or default emblem if neither logo is uploaded) */}
            <div className="flex h-14 w-14 sm:h-[72px] sm:w-[72px] shrink-0 items-center justify-center">
              {profile.logoKemenagDataUrl ? (
                <img
                  src={profile.logoKemenagDataUrl}
                  alt="Logo Kementerian Agama"
                  className="max-h-full max-w-full object-contain"
                />
              ) : !profile.logoMadrasahDataUrl ? (
                <div className="hidden sm:flex h-16 w-16 items-center justify-center rounded-lg border border-emerald-800/30 bg-emerald-50">
                  <svg viewBox="0 0 64 64" className="h-12 w-12" aria-hidden="true">
                    <g transform="translate(32 32)">
                      <rect
                        x="-18"
                        y="-18"
                        width="36"
                        height="36"
                        rx="3"
                        fill="none"
                        stroke="#0D6E4E"
                        strokeWidth="2.8"
                      />
                      <rect
                        x="-18"
                        y="-18"
                        width="36"
                        height="36"
                        rx="3"
                        transform="rotate(45)"
                        fill="none"
                        stroke="#0D6E4E"
                        strokeWidth="2.8"
                      />
                      <path
                        d="M-11 6 C-6 2 -2 3 0 7 C2 3 6 2 11 6 L11 -6 C6 -10 2 -9 0 -5 C-2 -9 -6 -10 -11 -6 Z"
                        fill="#0D6E4E"
                      />
                    </g>
                  </svg>
                </div>
              ) : null}
            </div>

            <div className="flex-1 text-center min-w-0">
              <p className="text-[11px] font-semibold tracking-wider text-slate-700">
                KEMENTERIAN AGAMA REPUBLIK INDONESIA
              </p>
              <h2 className="mt-0.5 text-lg font-extrabold tracking-tight text-emerald-900 sm:text-xl">
                {profile.namaMadrasah.toUpperCase()}
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-600">
                {[
                  profile.nsm.trim() ? `NSM: ${profile.nsm.trim()}` : '',
                  profile.npsn.trim() ? `NPSN: ${profile.npsn.trim()}` : '',
                  [profile.alamat, profile.kabupatenKota, profile.provinsi]
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .join(', '),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {(() => {
                const contactParts = [
                  profile.telepon.trim() && profile.telepon.trim() !== '-'
                    ? `Telp. ${profile.telepon.trim()}`
                    : '',
                  profile.email.trim() && profile.email.trim() !== '-'
                    ? `Email: ${profile.email.trim()}`
                    : '',
                ].filter(Boolean);
                return contactParts.length > 0 ? (
                  <p className="text-[11px] text-slate-500">{contactParts.join(' · ')}</p>
                ) : null;
              })()}
            </div>

            {/* Right Logo: Lembaga Madrasah (keeps text balanced even if empty) */}
            <div className="flex h-14 w-14 sm:h-[72px] sm:w-[72px] shrink-0 items-center justify-center">
              {profile.logoMadrasahDataUrl ? (
                <img
                  src={profile.logoMadrasahDataUrl}
                  alt="Logo Lembaga Madrasah"
                  className="max-h-full max-w-full object-contain"
                />
              ) : null}
            </div>
          </header>

          {/* Report Card Title */}
          <div className="mt-5 text-center">
            <h3 className="text-sm font-bold tracking-wide text-slate-900">
              {isStsMode
                ? 'LAPORAN HASIL BELAJAR TENGAH SEMESTER (RAPOR STS)'
                : 'LAPORAN HASIL BELAJAR (RAPOR AKHIR SEMESTER / SAS)'}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">{profile.kurikulum}</p>
          </div>

          {/* Student Identity Grid */}
          <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-1.5 text-xs sm:grid-cols-2 border-y border-slate-200 py-3.5">
            <div className="grid grid-cols-[120px_10px_1fr] gap-y-1">
              <span className="text-slate-600">Nama Peserta Didik</span>
              <span>:</span>
              <span className="font-bold text-slate-900">{activeStudent.nama}</span>

              <span className="text-slate-600">NIS / NISN</span>
              <span>:</span>
              <span className="font-mono tabular-nums">
                {activeStudent.nis} / {activeStudent.nisn}
              </span>

              <span className="text-slate-600">Nama Madrasah</span>
              <span>:</span>
              <span>{profile.namaMadrasah}</span>

              <span className="text-slate-600">Alamat</span>
              <span>:</span>
              <span>{profile.alamat}</span>

              <span className="text-slate-600">Wali Kelas</span>
              <span>:</span>
              <span>{activeClass.waliKelas}</span>
            </div>

            <div className="grid grid-cols-[115px_10px_1fr] gap-y-1">
              <span className="text-slate-600">Kelas / Rombel</span>
              <span>:</span>
              <span className="font-semibold">
                {activeClass.name} (Kelas {activeClass.level})
              </span>

              <span className="text-slate-600">Fase</span>
              <span>:</span>
              <span>Fase {activeClass.fase}</span>

              <span className="text-slate-600">Semester</span>
              <span>:</span>
              <span>{profile.semester === 'Ganjil' ? '1 (Ganjil)' : '2 (Genap)'}</span>

              <span className="text-slate-600">Tahun Pelajaran</span>
              <span>:</span>
              <span className="font-mono tabular-nums">{profile.tahunPelajaran}</span>

              <span className="text-slate-600">Jenis Penilaian</span>
              <span>:</span>
              <span className="font-semibold text-emerald-900">
                {isStsMode
                  ? 'Sumatif Tengah Semester (STS)'
                  : 'Sumatif Akhir Semester (SAS)'}
              </span>
            </div>
          </div>

          {/* Section A: Intrakurikuler */}
          <section className="mt-5">
            <h4 className="text-xs font-bold text-slate-900 mb-2">
              {isStsMode
                ? 'A. CAPAIAN HASIL BELAJAR TENGAH SEMESTER (STS)'
                : 'A. CAPAIAN HASIL BELAJAR INTRAKURIKULER (SAS)'}
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-emerald-900 text-white">
                    <th className="border border-slate-300 px-2 py-2 text-center w-9">No</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left w-48">
                      Mata Pelajaran
                    </th>
                    <th className="border border-slate-300 px-2 py-2 text-center w-16">
                      {isStsMode ? 'Nilai STS' : 'Nilai'}
                    </th>
                    <th className="border border-slate-300 px-2 py-2 text-center w-14">Pred.</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">
                      Capaian Kompetensi (Pembelajaran Mendalam)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {groupMeta.map((grp) => {
                    const grpSubjects = subjects.filter((s) => s.group === grp.key);
                    if (grpSubjects.length === 0) return null;
                    return (
                      <React.Fragment key={grp.key}>
                        <tr className="bg-emerald-50/80">
                          <td
                            colSpan={5}
                            className="border border-slate-300 px-2.5 py-1.5 font-semibold text-emerald-950"
                          >
                            {grp.title}
                          </td>
                        </tr>
                        {grpSubjects.map((subj) => {
                          const gKey = makeGradeKey(
                            profile.tahunPelajaran,
                            profile.semester,
                            activeStudent.id,
                            subj.id
                          );
                          const rec = grades[gKey];
                          const score = calculateEffectiveReportScore(
                            rec,
                            profile.bobotNilai,
                            reportMode,
                            profile.hitungNilaiSts
                          );
                          const pred = getPredicate(score, subj.kktp);
                          const desc =
                            getEffectiveDescription(activeStudent.nama, subj, rec, score) ||
                            'Belum ada catatan capaian.';
                          return (
                            <tr key={subj.id}>
                              <td className="border border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums align-top">
                                {subjectCounter++}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-1.5 font-medium align-top">
                                {subj.name}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 text-center font-mono font-bold tabular-nums align-top">
                                {score !== null ? score : '-'}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 text-center font-mono font-semibold align-top">
                                {pred}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-1.5 leading-relaxed text-slate-700 align-top">
                                {desc}
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section B: Tahfidz Al-Qur'an */}
          <section className="mt-5 avoid-break">
            <h4 className="text-xs font-bold text-slate-900 mb-2">
              B. CAPAIAN PROGRAM TAMBAHAN TAHFIDZ AL-QUR&apos;AN
            </h4>
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-800 text-white">
                  <th className="border border-slate-300 px-2.5 py-1.5 text-left">Target Jenjang</th>
                  <th className="border border-slate-300 px-2.5 py-1.5 text-left">Capaian Juz</th>
                  <th className="border border-slate-300 px-2.5 py-1.5 text-left">Surah Terakhir</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-20">Nilai</th>
                  <th className="border border-slate-300 px-2.5 py-1.5 text-left">Catatan Pembimbing</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-2 align-top">
                    {thf?.targetJuz || '-'}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2 align-top font-medium">
                    {thf?.capaianJuz || '-'}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2 align-top">
                    {thf?.surahTerakhir || '-'}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-mono font-bold tabular-nums align-top">
                    {thfAvg !== null ? `${thfAvg} (${getPredicate(thfAvg, 78)})` : '-'}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2 align-top text-slate-700">
                    {thf?.catatanPembimbing || '-'}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {isStsMode ? (
            /* Section C (STS Mode): Ketidakhadiran & Catatan Wali Kelas Ringkas */
            <section className="mt-5 avoid-break">
              <h4 className="text-xs font-bold text-slate-900 mb-2">
                C. KETIDAKHADIRAN &amp; CATATAN WALI KELAS (TENGAH SEMESTER)
              </h4>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
                <div className="sm:col-span-2">
                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-300 px-2.5 py-1.5 text-left">
                          Ketidakhadiran
                        </th>
                        <th className="border border-slate-300 px-2.5 py-1.5 text-right w-20">
                          Jumlah
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 px-2.5 py-1.5">Sakit</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums">
                          {semReport?.sakit ?? 0} hari
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 px-2.5 py-1.5">Izin</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums">
                          {semReport?.izin ?? 0} hari
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          Tanpa Keterangan (Alfa)
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums">
                          {semReport?.alfa ?? 0} hari
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="sm:col-span-3 border border-slate-300 p-3 text-xs flex flex-col">
                  <p className="font-bold text-slate-900 mb-1">Catatan Wali Kelas:</p>
                  <p className="leading-relaxed text-slate-700">
                    {semReport?.catatanWaliKelas ||
                      'Terus tingkatkan semangat belajar, kedisiplinan ibadah, dan akhlak mulia menuju penilaian akhir semester.'}
                  </p>
                </div>
              </div>
            </section>
          ) : (
            <>
              {/* Section C (SAS Mode): Kokurikuler (KMA 1503/2025) */}
              {kokuProgram && (
                <section className="mt-5 avoid-break">
                  <h4 className="text-xs font-bold text-slate-900">
                    C. KOKURIKULER — 8 DIMENSI PROFIL LULUSAN &amp; PANCA CINTA (KMA 1503/2025)
                  </h4>
                  <p className="text-[11px] text-slate-600 mt-0.5 mb-2">
                    Kegiatan: <strong>{kokuProgram.judul}</strong>
                  </p>
                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <thead>
                      <tr className="bg-emerald-900 text-white">
                        <th className="border border-slate-300 px-2.5 py-1.5 text-left w-40">
                          Dimensi Profil Lulusan
                        </th>
                        <th className="border border-slate-300 px-2.5 py-1.5 text-left w-36">
                          Nilai Panca Cinta (KBC)
                        </th>
                        <th className="border border-slate-300 px-2.5 py-1.5 text-left">Target Capaian</th>
                        <th className="border border-slate-300 px-2.5 py-1.5 text-left w-36">
                          Perkembangan
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeKokuIndicators.map((ind) => {
                        const code = kokuAssessment?.ratings?.[ind.id] || 'BSH';
                        return (
                          <tr key={ind.id}>
                            <td className="border border-slate-300 px-2.5 py-1.5 align-top font-medium">
                              {ind.dimensi}
                            </td>
                            <td className="border border-slate-300 px-2.5 py-1.5 align-top">
                              {ind.pancaCinta}
                            </td>
                            <td className="border border-slate-300 px-2.5 py-1.5 align-top text-slate-700">
                              {ind.targetCapaian}
                            </td>
                            <td className="border border-slate-300 px-2.5 py-1.5 align-top font-semibold text-emerald-900">
                              {KOKURIKULER_LEVEL_LABELS[code]} ({code})
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="mt-2 border border-slate-300 bg-slate-50/70 p-2.5 text-[11px] italic text-slate-700 leading-relaxed">
                    <strong>Deskripsi Capaian Kokurikuler:</strong>{' '}
                    {getEffectiveKokurikulerDescription(activeStudent.nama, kokuProgram, kokuAssessment)}
                  </div>
                </section>
              )}

              {/* Section D: Ekstrakurikuler, Prestasi, Absensi */}
              <section className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 avoid-break">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 mb-2">D. EKSTRAKURIKULER</h4>
                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-300 px-2 py-1.5 text-left">Kegiatan</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-center w-24">Predikat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {semReport && semReport.ekstrakurikuler.length > 0 ? (
                        semReport.ekstrakurikuler.map((e) => (
                          <tr key={e.id}>
                            <td className="border border-slate-300 px-2 py-1.5">
                              <span className="font-medium">{e.nama}</span>
                              <p className="text-[11px] text-slate-600">{e.keterangan}</p>
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 text-center font-medium">
                              {e.predikat}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={2} className="border border-slate-300 px-2 py-2 text-slate-500">
                            Belum ada data ekstrakurikuler.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-900 mb-2">E. KETIDAKHADIRAN &amp; PRESTASI</h4>
                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 px-2.5 py-1.5">Sakit</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums">
                          {semReport?.sakit ?? 0} hari
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 px-2.5 py-1.5">Izin</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums">
                          {semReport?.izin ?? 0} hari
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          Tanpa Keterangan (Alfa)
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums">
                          {semReport?.alfa ?? 0} hari
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={2} className="border border-slate-300 px-2.5 py-2">
                          <span className="font-semibold block mb-0.5">Prestasi:</span>
                          {semReport && semReport.prestasi.length > 0 ? (
                            <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
                              {semReport.prestasi.map((p) => (
                                <li key={p.id}>
                                  <strong>{p.jenis}</strong>: {p.keterangan}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-[11px] text-slate-500">
                              Belum ada catatan prestasi khusus.
                            </span>
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Section F: Catatan Wali Kelas & Keputusan */}
              <section className="mt-5 avoid-break space-y-3">
                <div className="border border-slate-300 p-3 text-xs">
                  <p className="font-bold text-slate-900 mb-1">F. CATATAN WALI KELAS</p>
                  <p className="leading-relaxed text-slate-700">
                    {semReport?.catatanWaliKelas ||
                      'Terus tingkatkan semangat belajar, kedisiplinan ibadah, dan akhlak mulia.'}
                  </p>
                </div>

                {(profile.semester === 'Genap' ||
                  (semReport?.keputusan && semReport.keputusan !== 'Belum Ditetapkan')) && (
                  <div className="border border-emerald-800/40 bg-emerald-50/50 p-3 text-xs">
                    <p className="font-bold text-slate-900">
                      KEPUTUSAN AKHIR TAHUN:{' '}
                      <span className="text-emerald-900">{semReport?.keputusan}</span>
                    </p>
                  </div>
                )}
              </section>
            </>
          )}

          {/* Official Signature Block */}
          <footer className="mt-8 avoid-break text-xs">
            <div className="grid grid-cols-2 gap-8">
              <div className="text-center">
                <p>Mengetahui,</p>
                <p>Orang Tua / Wali,</p>
                <div className="h-16" />
                <p className="font-semibold underline underline-offset-4">
                  {activeStudent.namaAyah || '....................................'}
                </p>
              </div>
              <div className="text-center">
                <p>
                  {[
                    profile.tempatRapor.trim() || profile.kabupatenKota.trim(),
                    formatIndonesianDate(profile.tanggalRapor),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <p>Wali Kelas {activeClass.name},</p>
                <div className="h-16" />
                <p className="font-semibold underline underline-offset-4">
                  {activeClass.waliKelas}
                </p>
                <p className="font-mono text-[11px] text-slate-600 tabular-nums">
                  NIP. {activeClass.nipWaliKelas}
                </p>
              </div>
            </div>

            <div className="mt-6 text-center">
              <p>Mengetahui,</p>
              <p>Kepala Madrasah,</p>
              <div className="h-16" />
              <p className="font-bold underline underline-offset-4">{profile.kepalaMadrasah}</p>
              <p className="font-mono text-[11px] text-slate-600 tabular-nums">
                NIP. {profile.nipKepala}
              </p>
            </div>
          </footer>
        </article>
      )}
    </div>
  );
};
