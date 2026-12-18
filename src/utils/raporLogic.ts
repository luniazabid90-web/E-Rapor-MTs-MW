import type {
  GradeRecord,
  KokurikulerAssessment,
  KokurikulerLevel,
  KokurikulerProgram,
  LegerRow,
  Predicate,
  RaporDatabase,
  ReportMode,
  ScoreWeights,
  Semester,
  StsScoreFormula,
  Student,
  Subject,
  SyncDiffSummary,
  SyncMergeStrategy,
  SyncPackage,
  TahfidzRecord,
} from '../types/rapor';

export const KOKURIKULER_LEVEL_LABELS: Record<KokurikulerLevel, string> = {
  SB: 'Sangat Berkembang',
  BSH: 'Berkembang Sesuai Harapan',
  MB: 'Mulai Berkembang',
  PP: 'Perlu Pendampingan',
};

export function makeSemesterKey(tahunPelajaran: string, semester: Semester): string {
  return `${tahunPelajaran.replace(/\s+/g, '')}_${semester}`;
}

export function makeGradeKey(
  tahunPelajaran: string,
  semester: Semester,
  studentId: string,
  subjectId: string
): string {
  return `${makeSemesterKey(tahunPelajaran, semester)}::${studentId}::${subjectId}`;
}

export function makeStudentSemesterKey(
  tahunPelajaran: string,
  semester: Semester,
  studentId: string
): string {
  return `${makeSemesterKey(tahunPelajaran, semester)}::${studentId}`;
}

export function clampScore(value: number | null | undefined): number | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Menghitung Nilai Akhir (NA) Kurikulum Madrasah KMA 1503/2025 berdasarkan:
 * Rata-rata Sumatif Lingkup Materi (sumatif1..3), STS, dan SAS sesuai bobot aktif.
 */
export function calculateFinalScore(
  components: {
    sumatif1: number | null;
    sumatif2: number | null;
    sumatif3: number | null;
    sts: number | null;
    sas: number | null;
  },
  weights: ScoreWeights
): number | null {
  const sumatifValues = [components.sumatif1, components.sumatif2, components.sumatif3].filter(
    (v): v is number => v !== null && !Number.isNaN(v)
  );
  const avgSumatif =
    sumatifValues.length > 0
      ? sumatifValues.reduce((acc, v) => acc + v, 0) / sumatifValues.length
      : null;

  const activeParts: Array<{ value: number; weight: number }> = [];
  if (avgSumatif !== null && weights.sumatif > 0) {
    activeParts.push({ value: avgSumatif, weight: weights.sumatif });
  }
  if (components.sts !== null && !Number.isNaN(components.sts) && weights.sts > 0) {
    activeParts.push({ value: components.sts, weight: weights.sts });
  }
  if (components.sas !== null && !Number.isNaN(components.sas) && weights.sas > 0) {
    activeParts.push({ value: components.sas, weight: weights.sas });
  }

  if (activeParts.length === 0) return null;

  const totalWeight = activeParts.reduce((sum, p) => sum + p.weight, 0);
  if (totalWeight <= 0) return null;

  const weightedSum = activeParts.reduce((sum, p) => sum + p.value * p.weight, 0);
  return Math.round(weightedSum / totalWeight);
}

/**
 * Menghitung Nilai Rapor Tengah Semester (STS) tanpa melibatkan komponen SAS.
 * - 'sts_murni': menggunakan nilai STS secara langsung.
 * - 'sts_dan_sumatif': rata-rata tertimbang antara Sumatif Lingkup Materi dan nilai STS.
 */
export function calculateStsScore(
  components: {
    sumatif1: number | null;
    sumatif2: number | null;
    sumatif3: number | null;
    sts: number | null;
  },
  weights: ScoreWeights,
  stsFormula: StsScoreFormula = 'sts_dan_sumatif'
): number | null {
  if (stsFormula === 'sts_murni') {
    return components.sts !== null && !Number.isNaN(components.sts)
      ? Math.round(components.sts)
      : null;
  }

  const sumatifValues = [components.sumatif1, components.sumatif2, components.sumatif3].filter(
    (v): v is number => v !== null && !Number.isNaN(v)
  );
  const avgSumatif =
    sumatifValues.length > 0
      ? sumatifValues.reduce((acc, v) => acc + v, 0) / sumatifValues.length
      : null;

  const activeParts: Array<{ value: number; weight: number }> = [];
  if (avgSumatif !== null && weights.sumatif > 0) {
    activeParts.push({ value: avgSumatif, weight: weights.sumatif });
  }
  if (components.sts !== null && !Number.isNaN(components.sts) && weights.sts > 0) {
    activeParts.push({ value: components.sts, weight: weights.sts });
  }

  if (activeParts.length === 0) return null;

  const totalWeight = activeParts.reduce((sum, p) => sum + p.weight, 0);
  if (totalWeight <= 0) return null;

  const weightedSum = activeParts.reduce((sum, p) => sum + p.value * p.weight, 0);
  return Math.round(weightedSum / totalWeight);
}

/**
 * Mengambil nilai efektif rapor sesuai mode aktif (STS atau SAS).
 */
export function calculateEffectiveReportScore(
  record: GradeRecord | undefined,
  weights: ScoreWeights,
  mode: ReportMode = 'SAS',
  stsFormula: StsScoreFormula = 'sts_dan_sumatif'
): number | null {
  if (!record) return null;
  if (mode === 'STS') {
    return calculateStsScore(record, weights, stsFormula);
  }
  return record.nilaiAkhir ?? calculateFinalScore(record, weights);
}

export function calculateTahfidzAverage(
  record: Pick<TahfidzRecord, 'kelancaran' | 'tajwid' | 'makhraj'>
): number | null {
  const vals = [record.kelancaran, record.tajwid, record.makhraj].filter(
    (v): v is number => v !== null && !Number.isNaN(v)
  );
  if (vals.length === 0) return null;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

export function getPredicate(score: number | null, kktp: number): Predicate {
  if (score === null || Number.isNaN(score)) return '-';
  if (score < kktp) return 'D';
  const interval = Math.max(1, Math.floor((100 - kktp) / 3));
  if (score >= kktp + interval * 2) return 'A';
  if (score >= kktp + interval) return 'B';
  return 'C';
}

export function isScorePassed(score: number | null, kktp: number): boolean {
  return score !== null && !Number.isNaN(score) && score >= kktp;
}

export function getPredicateLabel(predicate: Predicate): string {
  switch (predicate) {
    case 'A':
      return 'Sangat Baik';
    case 'B':
      return 'Baik';
    case 'C':
      return 'Cukup';
    case 'D':
      return 'Perlu Pendampingan';
    default:
      return 'Belum Dinilai';
  }
}

/**
 * Menghasilkan Deskripsi Capaian Kompetensi otomatis berbasis Pembelajaran Mendalam (Deep Learning)
 * sesuai KMA 1503 Tahun 2025 dari nilai akhir, KKTP, dan Tujuan Pembelajaran (TP).
 */
export function generateCompetencyDescription(
  studentName: string,
  subject: Pick<Subject, 'name' | 'kktp' | 'tujuanPembelajaran'>,
  score: number | null
): string {
  if (score === null || Number.isNaN(score)) {
    return '';
  }

  const firstName = studentName.trim().split(/\s+/)[0] || 'Peserta didik';
  const tps = subject.tujuanPembelajaran.filter((tp) => tp.trim().length > 0);
  const primaryTp = tps[0] || `kompetensi inti mata pelajaran ${subject.name}`;
  const secondaryTp = tps[1] || tps[0] || `penerapan konsep ${subject.name}`;
  const predicate = getPredicate(score, subject.kktp);

  if (predicate === 'A') {
    return `${firstName} menunjukkan pemahaman mendalam yang sangat baik dalam ${primaryTp}, serta mampu ${secondaryTp} secara kritis, mandiri, dan bermakna.`;
  }
  if (predicate === 'B') {
    return `${firstName} menunjukkan pemahaman yang baik dalam ${primaryTp}. Masih perlu penguatan lebih lanjut dalam ${secondaryTp} agar penerapan konsep makin optimal.`;
  }
  if (predicate === 'C') {
    return `${firstName} menunjukkan penguasaan yang cukup dalam ${primaryTp}, namun masih memerlukan latihan terarah dan refleksi dalam ${secondaryTp}.`;
  }
  return `${firstName} memerlukan pendampingan intensif dan penguatan konsep dasar dalam ${primaryTp} serta ${secondaryTp} untuk mencapai ketercapaian (${subject.kktp}).`;
}

export function getEffectiveDescription(
  studentName: string,
  subject: Subject,
  grade: GradeRecord | undefined,
  scoreOverride?: number | null
): string {
  if (!grade) return '';
  if (!grade.gunakanDeskripsiOtomatis && grade.deskripsiManual.trim().length > 0) {
    return grade.deskripsiManual.trim();
  }
  const effectiveScore = scoreOverride !== undefined ? scoreOverride : grade.nilaiAkhir;
  return generateCompetencyDescription(studentName, subject, effectiveScore);
}

/**
 * Menghasilkan deskripsi naratif Kokurikuler KMA 1503/2025 berdasarkan 2–3 dimensi fokus
 * Profil Lulusan dan nilai Panca Cinta (Kurikulum Berbasis Cinta).
 */
export function generateKokurikulerDescription(
  studentName: string,
  program: KokurikulerProgram,
  ratings: Record<string, KokurikulerLevel>
): string {
  const firstName = studentName.trim().split(/\s+/)[0] || 'Peserta didik';
  const activeIndicators = program.indicators.filter((ind) => ind.aktifSemesterIni);
  const targetList = activeIndicators.length > 0 ? activeIndicators : program.indicators.slice(0, 3);

  if (targetList.length === 0) return '';

  const strongItems = targetList.filter((ind) => {
    const r = ratings[ind.id] || 'BSH';
    return r === 'SB' || r === 'BSH';
  });
  const developingItems = targetList.filter((ind) => {
    const r = ratings[ind.id] || 'BSH';
    return r === 'MB' || r === 'PP';
  });

  const parts: string[] = [];
  if (strongItems.length > 0) {
    const dimText = strongItems.map((i) => `${i.dimensi} (${i.pancaCinta})`).join(', ');
    const highest = strongItems.some((i) => ratings[i.id] === 'SB')
      ? 'sangat berkembang'
      : 'berkembang sesuai harapan';
    parts.push(
      `Dalam kegiatan kokurikuler "${program.judul}", ${firstName} menunjukkan capaian yang ${highest} pada dimensi ${dimText}.`
    );
  }
  if (developingItems.length > 0) {
    const devText = developingItems.map((i) => `${i.dimensi} (${i.pancaCinta})`).join(', ');
    parts.push(
      `Ananda terus didorong melalui pembiasaan dan refleksi untuk menguatkan dimensi ${devText}.`
    );
  }

  return parts.join(' ');
}

export function getEffectiveKokurikulerDescription(
  studentName: string,
  program: KokurikulerProgram | undefined,
  assessment: KokurikulerAssessment | undefined
): string {
  if (!program) return '';
  if (
    assessment &&
    !assessment.gunakanDeskripsiOtomatis &&
    assessment.deskripsiCapaian.trim().length > 0
  ) {
    return assessment.deskripsiCapaian.trim();
  }
  return generateKokurikulerDescription(studentName, program, assessment?.ratings || {});
}

export interface ReportScoreOptions {
  mode?: ReportMode;
  weights?: ScoreWeights;
  stsFormula?: StsScoreFormula;
}

export function calculateClassLeger(
  students: Student[],
  subjects: Subject[],
  grades: Record<string, GradeRecord>,
  tahunPelajaran: string,
  semester: Semester,
  options?: ReportScoreOptions
): LegerRow[] {
  const mode: ReportMode = options?.mode || 'SAS';
  const weights: ScoreWeights = options?.weights || { sumatif: 50, sts: 25, sas: 25 };
  const stsFormula: StsScoreFormula = options?.stsFormula || 'sts_dan_sumatif';

  const rows: LegerRow[] = students.map((student) => {
    const scoresBySubject: Record<string, number | null> = {};
    let totalScore = 0;
    let gradedCount = 0;
    let passedCount = 0;

    for (const subject of subjects) {
      const key = makeGradeKey(tahunPelajaran, semester, student.id, subject.id);
      const record = grades[key];
      const score =
        mode === 'STS'
          ? calculateEffectiveReportScore(record, weights, 'STS', stsFormula)
          : record?.nilaiAkhir ?? null;
      scoresBySubject[subject.id] = score;
      if (score !== null) {
        totalScore += score;
        gradedCount += 1;
        if (score >= subject.kktp) {
          passedCount += 1;
        }
      }
    }

    const averageScore = gradedCount > 0 ? Number((totalScore / gradedCount).toFixed(2)) : 0;

    return {
      student,
      scoresBySubject,
      totalScore,
      averageScore,
      gradedCount,
      passedCount,
      rank: 0,
    };
  });

  const sorted = [...rows].sort((a, b) => {
    if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return a.student.nama.localeCompare(b.student.nama, 'id');
  });

  let currentRank = 1;
  sorted.forEach((row, index) => {
    if (index > 0) {
      const prev = sorted[index - 1];
      if (row.averageScore !== prev.averageScore || row.totalScore !== prev.totalScore) {
        currentRank = index + 1;
      }
    }
    row.rank = row.gradedCount > 0 ? currentRank : sorted.length;
  });

  return sorted;
}

export function calculateClassCompletion(
  students: Student[],
  subjects: Subject[],
  grades: Record<string, GradeRecord>,
  tahunPelajaran: string,
  semester: Semester,
  options?: ReportScoreOptions
): { filled: number; total: number; percent: number; belowKktp: number } {
  const total = students.length * subjects.length;
  if (total === 0) return { filled: 0, total: 0, percent: 0, belowKktp: 0 };

  const mode: ReportMode = options?.mode || 'SAS';
  const weights: ScoreWeights = options?.weights || { sumatif: 50, sts: 25, sas: 25 };
  const stsFormula: StsScoreFormula = options?.stsFormula || 'sts_dan_sumatif';

  let filled = 0;
  let belowKktp = 0;

  for (const st of students) {
    for (const subj of subjects) {
      const key = makeGradeKey(tahunPelajaran, semester, st.id, subj.id);
      const record = grades[key];
      const score =
        mode === 'STS'
          ? calculateEffectiveReportScore(record, weights, 'STS', stsFormula)
          : record?.nilaiAkhir ?? null;
      if (score !== null) {
        filled += 1;
        if (score < subj.kktp) {
          belowKktp += 1;
        }
      }
    }
  }

  return {
    filled,
    total,
    percent: Math.round((filled / total) * 100),
    belowKktp,
  };
}

export interface StudentValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateStudentInput(
  input: {
    nama: string;
    nis: string;
    nisn: string;
    classId: string;
    tempatLahir: string;
    tanggalLahir: string;
  },
  existingStudents: Student[],
  editingId?: string
): StudentValidationResult {
  const errors: Record<string, string> = {};

  if (!input.nama.trim() || input.nama.trim().length < 3) {
    errors.nama = 'Nama lengkap wajib diisi minimal 3 karakter.';
  }
  if (!input.nis.trim()) {
    errors.nis = 'NIS wajib diisi.';
  } else if (
    existingStudents.some(
      (s) => s.id !== editingId && s.nis.trim().toLowerCase() === input.nis.trim().toLowerCase()
    )
  ) {
    errors.nis = 'NIS sudah terdaftar pada siswa lain.';
  }

  if (!input.nisn.trim()) {
    errors.nisn = 'NISN wajib diisi.';
  } else if (!/^\d{10}$/.test(input.nisn.trim())) {
    errors.nisn = 'NISN harus terdiri dari 10 digit angka.';
  } else if (
    existingStudents.some((s) => s.id !== editingId && s.nisn.trim() === input.nisn.trim())
  ) {
    errors.nisn = 'NISN sudah terdaftar pada siswa lain.';
  }

  if (!input.classId) {
    errors.classId = 'Pilih rombel / kelas terlebih dahulu.';
  }
  if (!input.tempatLahir.trim()) {
    errors.tempatLahir = 'Tempat lahir wajib diisi.';
  }
  if (!input.tanggalLahir.trim()) {
    errors.tanggalLahir = 'Tanggal lahir wajib diisi.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function computeChecksum(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `MTS-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

export function createSyncPackage(
  db: RaporDatabase,
  scope: 'full' | 'partial_class_subject',
  options?: { classId?: string; subjectId?: string }
): SyncPackage {
  const exportedAt = new Date().toISOString();

  if (scope === 'partial_class_subject' && options?.classId && options?.subjectId) {
    const targetClass = db.classes.find((c) => c.id === options.classId);
    const targetSubject = db.subjects.find((s) => s.id === options.subjectId);
    const classStudents = db.students.filter((s) => s.classId === options.classId);
    const studentIds = new Set(classStudents.map((s) => s.id));
    const filteredGrades: Record<string, GradeRecord> = {};

    for (const [key, grade] of Object.entries(db.grades)) {
      if (studentIds.has(grade.studentId) && grade.subjectId === options.subjectId) {
        filteredGrades[key] = grade;
      }
    }

    const payload = {
      students: classStudents,
      grades: filteredGrades,
    };

    return {
      format: 'erapor-mts-sync',
      schemaVersion: db.schemaVersion,
      scope: 'partial_class_subject',
      exportedAt,
      sourceDevice: db.deviceId,
      madrasahName: db.profile.namaMadrasah,
      scopeMeta: {
        classId: options.classId,
        className: targetClass?.name || options.classId,
        subjectId: options.subjectId,
        subjectName: targetSubject?.name || options.subjectId,
      },
      checksum: computeChecksum(JSON.stringify(payload)),
      payload,
    };
  }

  const payload: RaporDatabase = {
    ...db,
  };

  return {
    format: 'erapor-mts-sync',
    schemaVersion: db.schemaVersion,
    scope: 'full',
    exportedAt,
    sourceDevice: db.deviceId,
    madrasahName: db.profile.namaMadrasah,
    checksum: computeChecksum(JSON.stringify(payload)),
    payload,
  };
}

export function validateSyncPackage(raw: unknown): {
  valid: boolean;
  error?: string;
  pkg?: SyncPackage;
} {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Berkas bukan format JSON objek yang valid.' };
  }
  const obj = raw as Partial<SyncPackage>;
  if (obj.format !== 'erapor-mts-sync' || !obj.payload || typeof obj.payload !== 'object') {
    return {
      valid: false,
      error: 'Format berkas tidak dikenali sebagai paket sinkronisasi e-Rapor MTs.',
    };
  }
  const expectedChecksum = computeChecksum(JSON.stringify(obj.payload));
  if (obj.checksum && obj.checksum !== expectedChecksum) {
    return {
      valid: false,
      error: 'Checksum berkas tidak cocok. Berkas kemungkinan rusak atau telah diubah manual.',
    };
  }
  return { valid: true, pkg: obj as SyncPackage };
}

export function computeSyncDiff(currentDb: RaporDatabase, pkg: SyncPackage): SyncDiffSummary {
  const existingStudentMap = new Map(currentDb.students.map((s) => [s.id, s]));
  let newStudents = 0;
  let updatedStudents = 0;
  for (const st of pkg.payload.students || []) {
    const existing = existingStudentMap.get(st.id);
    if (!existing) {
      newStudents++;
    } else if (JSON.stringify(existing) !== JSON.stringify(st)) {
      updatedStudents++;
    }
  }

  let newGrades = 0;
  let updatedGrades = 0;
  let conflictingGrades = 0;
  for (const [key, incoming] of Object.entries(pkg.payload.grades || {})) {
    const existing = currentDb.grades[key];
    if (!existing) {
      newGrades++;
    } else if (
      existing.nilaiAkhir !== incoming.nilaiAkhir ||
      existing.sumatif1 !== incoming.sumatif1 ||
      existing.sumatif2 !== incoming.sumatif2 ||
      existing.sumatif3 !== incoming.sumatif3 ||
      existing.sts !== incoming.sts ||
      existing.sas !== incoming.sas ||
      existing.deskripsiManual !== incoming.deskripsiManual
    ) {
      updatedGrades++;
      if (new Date(existing.updatedAt).getTime() > new Date(incoming.updatedAt).getTime()) {
        conflictingGrades++;
      }
    }
  }

  let newTahfidz = 0;
  let updatedTahfidz = 0;
  for (const [key, incoming] of Object.entries(pkg.payload.tahfidz || {})) {
    const existing = currentDb.tahfidz[key];
    if (!existing) newTahfidz++;
    else if (JSON.stringify(existing) !== JSON.stringify(incoming)) updatedTahfidz++;
  }

  let newKokurikuler = 0;
  let updatedKokurikuler = 0;
  for (const [key, incoming] of Object.entries(pkg.payload.kokurikulerAssessments || {})) {
    const existing = currentDb.kokurikulerAssessments[key];
    if (!existing) newKokurikuler++;
    else if (JSON.stringify(existing) !== JSON.stringify(incoming)) updatedKokurikuler++;
  }

  let newReports = 0;
  let updatedReports = 0;
  for (const [key, incoming] of Object.entries(pkg.payload.semesterReports || {})) {
    const existing = currentDb.semesterReports[key];
    if (!existing) newReports++;
    else if (JSON.stringify(existing) !== JSON.stringify(incoming)) updatedReports++;
  }

  const totalIncomingChanges =
    newStudents +
    updatedStudents +
    newGrades +
    updatedGrades +
    newTahfidz +
    updatedTahfidz +
    newKokurikuler +
    updatedKokurikuler +
    newReports +
    updatedReports;

  return {
    newStudents,
    updatedStudents,
    newGrades,
    updatedGrades,
    conflictingGrades,
    newReports,
    updatedReports,
    newTahfidz,
    updatedTahfidz,
    newKokurikuler,
    updatedKokurikuler,
    totalIncomingChanges,
  };
}

function shouldTakeIncoming(
  existingUpdatedAt: string | undefined,
  incomingUpdatedAt: string | undefined,
  strategy: SyncMergeStrategy
): boolean {
  if (strategy === 'prefer_incoming' || strategy === 'replace_all') return true;
  if (!existingUpdatedAt) return true;
  if (!incomingUpdatedAt) return false;
  return new Date(incomingUpdatedAt).getTime() >= new Date(existingUpdatedAt).getTime();
}

export function mergeSyncPackage(
  currentDb: RaporDatabase,
  pkg: SyncPackage,
  strategy: SyncMergeStrategy
): { nextDb: RaporDatabase; itemsApplied: number } {
  const now = new Date().toISOString();

  if (
    strategy === 'replace_all' &&
    pkg.scope === 'full' &&
    pkg.payload.profile &&
    pkg.payload.classes &&
    pkg.payload.subjects
  ) {
    const full = pkg.payload as RaporDatabase;
    const itemsApplied =
      (full.students?.length || 0) + Object.keys(full.grades || {}).length;
    return {
      nextDb: {
        ...full,
        profile: {
          ...full.profile,
          jenisRapor: full.profile.jenisRapor || 'STS',
          hitungNilaiSts: full.profile.hitungNilaiSts || 'sts_dan_sumatif',
        },
        kokurikulerPrograms: full.kokurikulerPrograms || currentDb.kokurikulerPrograms,
        kokurikulerAssessments: full.kokurikulerAssessments || currentDb.kokurikulerAssessments,
        deviceId: currentDb.deviceId,
        lastModified: now,
        syncHistory: [
          {
            id: `sync-${Date.now()}`,
            timestamp: now,
            type: 'import_overwrite' as const,
            summary: `Pemulihan penuh dari ${pkg.sourceDevice} (${pkg.madrasahName})`,
            deviceLabel: pkg.sourceDevice,
            itemsAffected: itemsApplied,
          },
          ...(currentDb.syncHistory || []),
        ].slice(0, 40),
      },
      itemsApplied,
    };
  }

  let itemsApplied = 0;

  const studentMap = new Map(currentDb.students.map((s) => [s.id, s]));
  for (const incoming of pkg.payload.students || []) {
    const existing = studentMap.get(incoming.id);
    if (!existing || shouldTakeIncoming(existing.updatedAt, incoming.updatedAt, strategy)) {
      if (!existing || JSON.stringify(existing) !== JSON.stringify(incoming)) {
        studentMap.set(incoming.id, incoming);
        itemsApplied++;
      }
    }
  }

  const nextGrades = { ...currentDb.grades };
  for (const [key, incoming] of Object.entries(pkg.payload.grades || {})) {
    const existing = nextGrades[key];
    if (!existing || shouldTakeIncoming(existing.updatedAt, incoming.updatedAt, strategy)) {
      if (!existing || JSON.stringify(existing) !== JSON.stringify(incoming)) {
        nextGrades[key] = incoming;
        itemsApplied++;
      }
    }
  }

  const nextTahfidz = { ...currentDb.tahfidz };
  for (const [key, incoming] of Object.entries(pkg.payload.tahfidz || {})) {
    const existing = nextTahfidz[key];
    if (!existing || shouldTakeIncoming(existing.updatedAt, incoming.updatedAt, strategy)) {
      if (!existing || JSON.stringify(existing) !== JSON.stringify(incoming)) {
        nextTahfidz[key] = incoming;
        itemsApplied++;
      }
    }
  }

  const nextKokurikuler = { ...currentDb.kokurikulerAssessments };
  for (const [key, incoming] of Object.entries(pkg.payload.kokurikulerAssessments || {})) {
    const existing = nextKokurikuler[key];
    if (!existing || shouldTakeIncoming(existing.updatedAt, incoming.updatedAt, strategy)) {
      if (!existing || JSON.stringify(existing) !== JSON.stringify(incoming)) {
        nextKokurikuler[key] = incoming;
        itemsApplied++;
      }
    }
  }

  const nextReports = { ...currentDb.semesterReports };
  for (const [key, incoming] of Object.entries(pkg.payload.semesterReports || {})) {
    const existing = nextReports[key];
    if (!existing || shouldTakeIncoming(existing.updatedAt, incoming.updatedAt, strategy)) {
      if (!existing || JSON.stringify(existing) !== JSON.stringify(incoming)) {
        nextReports[key] = incoming;
        itemsApplied++;
      }
    }
  }

  const scopeDesc =
    pkg.scope === 'partial_class_subject' && pkg.scopeMeta
      ? `Paket Mapel ${pkg.scopeMeta.subjectName} (${pkg.scopeMeta.className})`
      : `Paket Lengkap (${pkg.madrasahName})`;

  const nextDb: RaporDatabase = {
    ...currentDb,
    lastModified: now,
    students: Array.from(studentMap.values()),
    grades: nextGrades,
    tahfidz: nextTahfidz,
    kokurikulerAssessments: nextKokurikuler,
    semesterReports: nextReports,
    syncHistory: [
      {
        id: `sync-${Date.now()}`,
        timestamp: now,
        type: (strategy === 'prefer_incoming' ? 'import_overwrite' : 'import_merge') as
          | 'import_overwrite'
          | 'import_merge',
        summary: `Sinkronisasi ${scopeDesc} (${strategy === 'smart_newest' ? 'Gabung Terbaru' : 'Timpa Nilai'})`,
        deviceLabel: pkg.sourceDevice,
        itemsAffected: itemsApplied,
      },
      ...currentDb.syncHistory,
    ].slice(0, 40),
  };

  return { nextDb, itemsApplied };
}

export function buildLegerCsv(
  className: string,
  subjects: Subject[],
  rows: LegerRow[]
): string {
  const escape = (val: string | number) => {
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    'Peringkat',
    'NIS',
    'NISN',
    'Nama Siswa',
    'Kelas',
    ...subjects.map((s) => s.code),
    'Jumlah',
    'Rata-rata',
    'Tuntas',
  ];

  const lines = [headers.map(escape).join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.rank,
        row.student.nis,
        row.student.nisn,
        row.student.nama,
        className,
        ...subjects.map((s) => row.scoresBySubject[s.id] ?? ''),
        row.totalScore,
        row.averageScore.toFixed(2),
        `${row.passedCount}/${subjects.length}`,
      ]
        .map(escape)
        .join(',')
    );
  }
  return lines.join('\n');
}

export function parseSubjectGradesCsv(
  csvText: string,
  students: Student[],
  subjectId: string,
  tahunPelajaran: string,
  semester: Semester,
  weights: ScoreWeights
): { updatedGrades: Record<string, GradeRecord>; matchedCount: number; skippedLines: number } {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    return { updatedGrades: {}, matchedCount: 0, skippedLines: 0 };
  }

  const byNis = new Map(students.map((s) => [s.nis.trim(), s]));
  const byNisn = new Map(students.map((s) => [s.nisn.trim(), s]));
  const updatedGrades: Record<string, GradeRecord> = {};
  let matchedCount = 0;
  let skippedLines = 0;
  const now = new Date().toISOString();

  const parseNum = (raw: string | undefined): number | null => {
    if (!raw || raw.trim() === '') return null;
    const parsed = Number(raw.trim().replace(',', '.'));
    return Number.isFinite(parsed) ? clampScore(parsed) : null;
  };

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const nisOrNisn = cols[0] || '';
    const student = byNis.get(nisOrNisn) || byNisn.get(nisOrNisn);
    if (!student) {
      skippedLines++;
      continue;
    }

    const sumatif1 = parseNum(cols[2]);
    const sumatif2 = parseNum(cols[3]);
    const sumatif3 = parseNum(cols[4]);
    const sts = parseNum(cols[5]);
    const sas = parseNum(cols[6]);
    const nilaiAkhir = calculateFinalScore({ sumatif1, sumatif2, sumatif3, sts, sas }, weights);

    const key = makeGradeKey(tahunPelajaran, semester, student.id, subjectId);
    updatedGrades[key] = {
      id: key,
      studentId: student.id,
      subjectId,
      semester,
      tahunPelajaran,
      sumatif1,
      sumatif2,
      sumatif3,
      sts,
      sas,
      nilaiAkhir,
      deskripsiManual: cols[7] || '',
      gunakanDeskripsiOtomatis: !(cols[7] && cols[7].trim().length > 0),
      updatedAt: now,
    };
    matchedCount++;
  }

  return { updatedGrades, matchedCount, skippedLines };
}

export function formatIndonesianDate(isoDate: string): string {
  if (!isoDate) return '-';
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (Number.isNaN(year) || monthIdx < 0 || monthIdx > 11 || Number.isNaN(day)) {
    return isoDate;
  }
  return `${day} ${months[monthIdx]} ${year}`;
}
