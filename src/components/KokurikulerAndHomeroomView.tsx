import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import type {
  ClassRoom,
  ExtracurricularEntry,
  KokurikulerAssessment,
  KokurikulerLevel,
  KokurikulerProgram,
  MadrasahProfile,
  PromotionDecision,
  Student,
  StudentSemesterReport,
} from '../types/rapor';
import {
  generateKokurikulerDescription,
  getEffectiveKokurikulerDescription,
  KOKURIKULER_LEVEL_LABELS,
  makeStudentSemesterKey,
} from '../utils/raporLogic';

interface KokurikulerAndHomeroomViewProps {
  profile: MadrasahProfile;
  classes: ClassRoom[];
  students: Student[];
  kokurikulerPrograms: KokurikulerProgram[];
  kokurikulerAssessments: Record<string, KokurikulerAssessment>;
  semesterReports: Record<string, StudentSemesterReport>;
  selectedClassId: string;
  onSelectClassId: (classId: string) => void;
  onUpdateProgram: (program: KokurikulerProgram) => void;
  onUpdateKokurikuler: (assessment: KokurikulerAssessment) => void;
  onUpdateSemesterReport: (report: StudentSemesterReport) => void;
}

const LEVELS: KokurikulerLevel[] = ['PP', 'MB', 'BSH', 'SB'];

export const KokurikulerAndHomeroomView: React.FC<KokurikulerAndHomeroomViewProps> = ({
  profile,
  classes,
  students,
  kokurikulerPrograms,
  kokurikulerAssessments,
  semesterReports,
  selectedClassId,
  onSelectClassId,
  onUpdateProgram,
  onUpdateKokurikuler,
  onUpdateSemesterReport,
}) => {
  const [subTab, setSubTab] = useState<'kokurikuler' | 'homeroom'>('kokurikuler');
  const [showDimensionPicker, setShowDimensionPicker] = useState(false);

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

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const activeStudent = useMemo(() => {
    const found = classStudents.find((s) => s.id === selectedStudentId);
    return found || classStudents[0] || null;
  }, [classStudents, selectedStudentId]);

  const activeIdx = activeStudent
    ? classStudents.findIndex((s) => s.id === activeStudent.id)
    : -1;

  const program = kokurikulerPrograms[0];
  const activeIndicators = useMemo(
    () => (program ? program.indicators.filter((i) => i.aktifSemesterIni) : []),
    [program]
  );

  const semKey = activeStudent
    ? makeStudentSemesterKey(profile.tahunPelajaran, profile.semester, activeStudent.id)
    : '';

  const currentAssessment: KokurikulerAssessment | null = activeStudent
    ? kokurikulerAssessments[semKey] || {
        id: semKey,
        studentId: activeStudent.id,
        semester: profile.semester,
        tahunPelajaran: profile.tahunPelajaran,
        programId: program?.id || 'koku-2026-1',
        ratings: {},
        deskripsiCapaian: '',
        gunakanDeskripsiOtomatis: true,
        updatedAt: new Date().toISOString(),
      }
    : null;

  const currentReport: StudentSemesterReport | null = activeStudent
    ? semesterReports[semKey] || {
        id: semKey,
        studentId: activeStudent.id,
        semester: profile.semester,
        tahunPelajaran: profile.tahunPelajaran,
        sakit: 0,
        izin: 0,
        alfa: 0,
        ekstrakurikuler: [],
        prestasi: [],
        catatanWaliKelas: '',
        tanggapanOrangTua: '',
        keputusan: 'Belum Ditetapkan',
        updatedAt: new Date().toISOString(),
      }
    : null;

  const [newEkskulNama, setNewEkskulNama] = useState('');
  const [newEkskulPredikat, setNewEkskulPredikat] =
    useState<ExtracurricularEntry['predikat']>('Baik');
  const [newEkskulKet, setNewEkskulKet] = useState('');

  const [newPrestasiJenis, setNewPrestasiJenis] = useState('Akademik / KSM');
  const [newPrestasiKet, setNewPrestasiKet] = useState('');

  const updateReport = (patch: Partial<StudentSemesterReport>) => {
    if (!currentReport) return;
    onUpdateSemesterReport({
      ...currentReport,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleDimension = (indicatorId: string) => {
    if (!program) return;
    const activeCount = program.indicators.filter((i) => i.aktifSemesterIni).length;
    const target = program.indicators.find((i) => i.id === indicatorId);
    if (!target) return;
    // Keep at least 1 active dimension
    if (target.aktifSemesterIni && activeCount <= 1) return;

    onUpdateProgram({
      ...program,
      indicators: program.indicators.map((ind) =>
        ind.id === indicatorId ? { ...ind, aktifSemesterIni: !ind.aktifSemesterIni } : ind
      ),
    });
  };

  const handleAddEkskul = () => {
    if (!currentReport || !newEkskulNama.trim()) return;
    updateReport({
      ekstrakurikuler: [
        ...currentReport.ekstrakurikuler,
        {
          id: `eks-${Date.now()}`,
          nama: newEkskulNama.trim(),
          predikat: newEkskulPredikat,
          keterangan:
            newEkskulKet.trim() ||
            `Mengikuti kegiatan ${newEkskulNama.trim()} dengan predikat ${newEkskulPredikat.toLowerCase()}.`,
        },
      ],
    });
    setNewEkskulNama('');
    setNewEkskulKet('');
  };

  const handleAddPrestasi = () => {
    if (!currentReport || !newPrestasiKet.trim()) return;
    updateReport({
      prestasi: [
        ...currentReport.prestasi,
        {
          id: `prs-${Date.now()}`,
          jenis: newPrestasiJenis.trim() || 'Akademik',
          keterangan: newPrestasiKet.trim(),
        },
      ],
    });
    setNewPrestasiKet('');
  };

  const decisionOptions: PromotionDecision[] =
    activeClass?.level === 9
      ? ['Belum Ditetapkan', 'Lulus', 'Tidak Lulus']
      : activeClass?.level === 8
      ? ['Belum Ditetapkan', 'Naik ke Kelas IX', 'Tinggal di Kelas VIII']
      : ['Belum Ditetapkan', 'Naik ke Kelas VIII', 'Tinggal di Kelas VII'];

  const effectiveKokuDesc =
    activeStudent && program && currentAssessment
      ? getEffectiveKokurikulerDescription(activeStudent.nama, program, currentAssessment)
      : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Kokurikuler (KMA 1503/2025) &amp; Wali Kelas
          </h1>
          <p className="text-sm text-slate-500">
            Penilaian Kokurikuler berbasis 8 Dimensi Profil Lulusan &amp; Panca Cinta (KBC), ekstrakurikuler, kehadiran, dan catatan wali kelas.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          role="tablist"
          aria-label="Bagian Wali Kelas"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'kokurikuler'}
            onClick={() => setSubTab('kokurikuler')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'kokurikuler'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kokurikuler &amp; Panca Cinta
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'homeroom'}
            onClick={() => setSubTab('homeroom')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'homeroom'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ekskul, Absensi &amp; Catatan
          </button>
        </div>
      </div>

      {/* Student Selector Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div>
            <label htmlFor="koku-class-select" className="block text-xs font-medium text-slate-600">
              Rombel / Kelas
            </label>
            <select
              id="koku-class-select"
              value={activeClass?.id || ''}
              onChange={(e) => {
                onSelectClassId(e.target.value);
                setSelectedStudentId('');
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
            <label htmlFor="koku-student-select" className="block text-xs font-medium text-slate-600">
              Peserta Didik
            </label>
            <select
              id="koku-student-select"
              value={activeStudent?.id || ''}
              onChange={(e) => setSelectedStudentId(e.target.value)}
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
            onClick={() => activeIdx > 0 && setSelectedStudentId(classStudents[activeIdx - 1].id)}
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
              setSelectedStudentId(classStudents[activeIdx + 1].id)
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            Berikutnya
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {!activeStudent ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Belum ada peserta didik pada rombel ini.
        </div>
      ) : subTab === 'kokurikuler' && program && currentAssessment ? (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-200 pb-4">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-emerald-800">{program.tema}</p>
                <h2 className="mt-1 text-lg font-bold text-slate-900">{program.judul}</h2>
                <p className="mt-1 text-sm text-slate-600">{program.deskripsi}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowDimensionPicker((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                {showDimensionPicker
                  ? 'Selesai Pilih Dimensi'
                  : `Atur Fokus Dimensi (${activeIndicators.length}/8)`}
              </button>
            </div>

            {showDimensionPicker && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-emerald-950">
                    Pilih 2–3 Fokus Dimensi Profil Lulusan (dari 8 Dimensi KMA 1503/2025)
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Sesuai panduan rapor KMA 1503/2025, cukup pilih 2–3 dimensi utama yang menjadi fokus kegiatan kokurikuler semester ini.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {program.indicators.map((ind) => (
                    <label
                      key={ind.id}
                      className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs cursor-pointer transition-colors ${
                        ind.aktifSemesterIni
                          ? 'border-emerald-700 bg-white text-slate-900'
                          : 'border-slate-200 bg-slate-50/70 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={ind.aktifSemesterIni}
                        onChange={() => handleToggleDimension(ind.id)}
                        className="mt-0.5 accent-emerald-800"
                      />
                      <span>
                        <strong className="block font-medium">{ind.dimensi}</strong>
                        <span className="text-[11px] text-emerald-800">{ind.pancaCinta}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Active Dimension Ratings */}
            <div className="space-y-4">
              {activeIndicators.map((ind) => {
                const selectedRating = currentAssessment.ratings[ind.id] || 'BSH';
                return (
                  <div
                    key={ind.id}
                    className="flex flex-col gap-3 border-b border-slate-100 pb-4 last:border-b-0 last:pb-0 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="space-y-1 max-w-2xl">
                      <p className="text-xs font-medium text-slate-500">
                        Dimensi: <span className="text-slate-800">{ind.dimensi}</span> · Panca Cinta:{' '}
                        <span className="text-emerald-800">{ind.pancaCinta}</span>
                      </p>
                      <p className="text-sm font-medium text-slate-900">{ind.targetCapaian}</p>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 shrink-0">
                      {LEVELS.map((code) => (
                        <button
                          key={code}
                          type="button"
                          title={KOKURIKULER_LEVEL_LABELS[code]}
                          aria-label={`${ind.dimensi}: ${KOKURIKULER_LEVEL_LABELS[code]}`}
                          onClick={() =>
                            onUpdateKokurikuler({
                              ...currentAssessment,
                              ratings: { ...currentAssessment.ratings, [ind.id]: code },
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          className={`rounded-md px-3 py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                            selectedRating === code
                              ? 'bg-emerald-800 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {code}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Qualitative Narrative Description */}
            <div className="border-t border-slate-200 pt-4 space-y-2.5">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                <span><strong>PP</strong>: Perlu Pendampingan</span>
                <span><strong>MB</strong>: Mulai Berkembang</span>
                <span><strong>BSH</strong>: Berkembang Sesuai Harapan</span>
                <span><strong>SB</strong>: Sangat Berkembang</span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label htmlFor="koku-desc" className="text-xs font-semibold text-slate-700">
                  Deskripsi Capaian Kokurikuler (Tercetak di Rapor) — {activeStudent.nama}
                </label>
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-slate-500">
                    Mode:{' '}
                    <strong>
                      {currentAssessment.gunakanDeskripsiOtomatis
                        ? 'Otomatis (8 Dimensi & Panca Cinta)'
                        : 'Suntingan Manual'}
                    </strong>
                  </span>
                  {!currentAssessment.gunakanDeskripsiOtomatis && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateKokurikuler({
                          ...currentAssessment,
                          deskripsiCapaian: '',
                          gunakanDeskripsiOtomatis: true,
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      className="inline-flex items-center gap-1 font-medium text-emerald-800 hover:underline cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Kembalikan Otomatis
                    </button>
                  )}
                </div>
              </div>
              <textarea
                id="koku-desc"
                rows={3}
                value={
                  currentAssessment.gunakanDeskripsiOtomatis
                    ? effectiveKokuDesc
                    : currentAssessment.deskripsiCapaian
                }
                onChange={(e) =>
                  onUpdateKokurikuler({
                    ...currentAssessment,
                    deskripsiCapaian: e.target.value,
                    gunakanDeskripsiOtomatis: false,
                    updatedAt: new Date().toISOString(),
                  })
                }
                placeholder={generateKokurikulerDescription(
                  activeStudent.nama,
                  program,
                  currentAssessment.ratings
                )}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 leading-relaxed focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </section>
        </div>
      ) : currentReport ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {/* Attendance & Notes */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-900">
              Ketidakhadiran &amp; Catatan Wali Kelas
            </h2>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label htmlFor="att-sakit" className="block text-xs font-medium text-slate-700">
                  Sakit (Hari)
                </label>
                <input
                  id="att-sakit"
                  type="number"
                  min={0}
                  max={100}
                  value={currentReport.sakit}
                  onChange={(e) => updateReport({ sakit: Math.max(0, Number(e.target.value) || 0) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="att-izin" className="block text-xs font-medium text-slate-700">
                  Izin (Hari)
                </label>
                <input
                  id="att-izin"
                  type="number"
                  min={0}
                  max={100}
                  value={currentReport.izin}
                  onChange={(e) => updateReport({ izin: Math.max(0, Number(e.target.value) || 0) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="att-alfa" className="block text-xs font-medium text-slate-700">
                  Tanpa Ket. / Alfa
                </label>
                <input
                  id="att-alfa"
                  type="number"
                  min={0}
                  max={100}
                  value={currentReport.alfa}
                  onChange={(e) => updateReport({ alfa: Math.max(0, Number(e.target.value) || 0) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="wali-note" className="block text-xs font-medium text-slate-700">
                Catatan Wali Kelas
              </label>
              <textarea
                id="wali-note"
                rows={4}
                value={currentReport.catatanWaliKelas}
                onChange={(e) => updateReport({ catatanWaliKelas: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-emerald-700 focus:outline-none"
                placeholder="Tuliskan apresiasi dan saran pembinaan untuk peserta didik..."
              />
            </div>

            <div>
              <label htmlFor="promo-decision" className="block text-xs font-medium text-slate-700">
                Keputusan Kenaikan Kelas / Kelulusan (Khusus Semester Genap)
              </label>
              <select
                id="promo-decision"
                value={currentReport.keputusan}
                onChange={(e) =>
                  updateReport({ keputusan: e.target.value as PromotionDecision })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              >
                {decisionOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Extracurriculars & Achievements */}
          <div className="space-y-6">
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Kegiatan Ekstrakurikuler</h2>
              <div className="divide-y divide-slate-100">
                {currentReport.ekstrakurikuler.length === 0 ? (
                  <p className="py-2 text-xs text-slate-500">Belum ada ekstrakurikuler tercatat.</p>
                ) : (
                  currentReport.ekstrakurikuler.map((eks) => (
                    <div
                      key={eks.id}
                      className="flex items-start justify-between gap-3 py-2.5"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          {eks.nama} ·{' '}
                          <span className="text-emerald-800">{eks.predikat}</span>
                        </p>
                        <p className="text-xs text-slate-600">{eks.keterangan}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Hapus ekskul ${eks.nama}`}
                        onClick={() =>
                          updateReport({
                            ekstrakurikuler: currentReport.ekstrakurikuler.filter(
                              (e) => e.id !== eks.id
                            ),
                          })
                        }
                        className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 border-t border-slate-200 pt-3 sm:grid-cols-3">
                <input
                  type="text"
                  aria-label="Nama kegiatan ekstrakurikuler"
                  value={newEkskulNama}
                  onChange={(e) => setNewEkskulNama(e.target.value)}
                  placeholder="Nama Ekskul (mis. Hadroh)"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none sm:col-span-2"
                />
                <select
                  aria-label="Predikat ekstrakurikuler"
                  value={newEkskulPredikat}
                  onChange={(e) =>
                    setNewEkskulPredikat(e.target.value as ExtracurricularEntry['predikat'])
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                >
                  <option value="Sangat Baik">Sangat Baik</option>
                  <option value="Baik">Baik</option>
                  <option value="Cukup">Cukup</option>
                  <option value="Kurang">Kurang</option>
                </select>
                <input
                  type="text"
                  aria-label="Keterangan ekstrakurikuler"
                  value={newEkskulKet}
                  onChange={(e) => setNewEkskulKet(e.target.value)}
                  placeholder="Keterangan singkat partisipasi..."
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none sm:col-span-2"
                />
                <button
                  type="button"
                  onClick={handleAddEkskul}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Tambah
                </button>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Prestasi &amp; Penghargaan</h2>
              <div className="divide-y divide-slate-100">
                {currentReport.prestasi.length === 0 ? (
                  <p className="py-2 text-xs text-slate-500">Belum ada prestasi tercatat.</p>
                ) : (
                  currentReport.prestasi.map((prs) => (
                    <div
                      key={prs.id}
                      className="flex items-start justify-between gap-3 py-2.5"
                    >
                      <div>
                        <p className="text-xs font-semibold text-emerald-800">{prs.jenis}</p>
                        <p className="text-sm text-slate-800">{prs.keterangan}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Hapus prestasi ${prs.keterangan}`}
                        onClick={() =>
                          updateReport({
                            prestasi: currentReport.prestasi.filter((p) => p.id !== prs.id),
                          })
                        }
                        className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 border-t border-slate-200 pt-3 sm:grid-cols-3">
                <input
                  type="text"
                  aria-label="Jenis prestasi"
                  value={newPrestasiJenis}
                  onChange={(e) => setNewPrestasiJenis(e.target.value)}
                  placeholder="Jenis (KSM / Tahfidz / Seni)"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                />
                <input
                  type="text"
                  aria-label="Keterangan prestasi"
                  value={newPrestasiKet}
                  onChange={(e) => setNewPrestasiKet(e.target.value)}
                  placeholder="Keterangan kejuaraan..."
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddPrestasi}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Tambah
                </button>
              </div>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
};
