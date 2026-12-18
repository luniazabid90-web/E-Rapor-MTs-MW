export type GradeLevel = 7 | 8 | 9;

export type ClassFase = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export type Semester = 'Ganjil' | 'Genap';

export type ReportMode = 'STS' | 'SAS';

export type StsScoreFormula = 'sts_dan_sumatif' | 'sts_murni';

export type SubjectGroup = 'A' | 'B' | 'C';

export type Predicate = 'A' | 'B' | 'C' | 'D' | '-';

export type KokurikulerLevel = 'SB' | 'BSH' | 'MB' | 'PP';

export type ProfilLulusanDimensi =
  | 'Keimanan dan Ketakwaan kepada Tuhan YME'
  | 'Kewargaan'
  | 'Penalaran Kritis'
  | 'Kreativitas'
  | 'Kolaborasi'
  | 'Kemandirian'
  | 'Kesehatan'
  | 'Komunikasi';

export type PancaCintaValue =
  | 'Cinta Allah SWT dan Rasul-Nya'
  | 'Cinta Ilmu'
  | 'Cinta Lingkungan'
  | 'Cinta Diri dan Sesama Manusia'
  | 'Cinta Tanah Air';

export type Gender = 'L' | 'P';

export type PromotionDecision =
  | 'Belum Ditetapkan'
  | 'Naik ke Kelas VIII'
  | 'Naik ke Kelas IX'
  | 'Lulus'
  | 'Tinggal di Kelas VII'
  | 'Tinggal di Kelas VIII'
  | 'Tidak Lulus';

export interface ScoreWeights {
  sumatif: number;
  sts: number;
  sas: number;
}

export interface MadrasahProfile {
  namaMadrasah: string;
  nsm: string;
  npsn: string;
  alamat: string;
  kelurahan: string;
  kecamatan: string;
  kabupatenKota: string;
  provinsi: string;
  kodePos: string;
  telepon: string;
  email: string;
  website: string;
  kepalaMadrasah: string;
  nipKepala: string;
  tahunPelajaran: string;
  semester: Semester;
  jenisRapor: ReportMode;
  hitungNilaiSts: StsScoreFormula;
  tanggalRapor: string;
  tempatRapor: string;
  kurikulum: string;
  bobotNilai: ScoreWeights;
  logoKemenagDataUrl?: string;
  logoMadrasahDataUrl?: string;
}

export interface ClassRoom {
  id: string;
  name: string;
  level: GradeLevel;
  fase: ClassFase;
  waliKelas: string;
  nipWaliKelas: string;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  group: SubjectGroup; // A: PAI & Bahasa Arab, B: Umum & Pilihan KMA 1503/2025, C: Mulok & Tambahan Terpadu
  kktp: number;
  guruPengampu: string;
  jpPerMinggu: number;
  tujuanPembelajaran: string[];
  isTahfidz?: boolean;
  isPilihan?: boolean;
}

export interface Student {
  id: string;
  nis: string;
  nisn: string;
  nama: string;
  jenisKelamin: Gender;
  tempatLahir: string;
  tanggalLahir: string;
  agama: string;
  classId: string;
  namaAyah: string;
  namaIbu: string;
  alamat: string;
  teleponWali: string;
  updatedAt: string;
}

export interface GradeRecord {
  id: string;
  studentId: string;
  subjectId: string;
  semester: Semester;
  tahunPelajaran: string;
  sumatif1: number | null;
  sumatif2: number | null;
  sumatif3: number | null;
  sts: number | null;
  sas: number | null;
  nilaiAkhir: number | null;
  deskripsiManual: string;
  gunakanDeskripsiOtomatis: boolean;
  updatedAt: string;
}

export interface TahfidzRecord {
  id: string;
  studentId: string;
  semester: Semester;
  tahunPelajaran: string;
  targetJuz: string;
  capaianJuz: string;
  surahTerakhir: string;
  kelancaran: number | null;
  tajwid: number | null;
  makhraj: number | null;
  catatanPembimbing: string;
  updatedAt: string;
}

export interface KokurikulerIndicator {
  id: string;
  dimensi: ProfilLulusanDimensi;
  pancaCinta: PancaCintaValue;
  targetCapaian: string;
  aktifSemesterIni: boolean;
}

export interface KokurikulerProgram {
  id: string;
  judul: string;
  tema: string;
  deskripsi: string;
  indicators: KokurikulerIndicator[];
}

export interface KokurikulerAssessment {
  id: string;
  studentId: string;
  semester: Semester;
  tahunPelajaran: string;
  programId: string;
  ratings: Record<string, KokurikulerLevel>;
  deskripsiCapaian: string;
  gunakanDeskripsiOtomatis: boolean;
  updatedAt: string;
}

export interface ExtracurricularEntry {
  id: string;
  nama: string;
  predikat: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Kurang';
  keterangan: string;
}

export interface AchievementEntry {
  id: string;
  jenis: string;
  keterangan: string;
}

export interface StudentSemesterReport {
  id: string;
  studentId: string;
  semester: Semester;
  tahunPelajaran: string;
  sakit: number;
  izin: number;
  alfa: number;
  ekstrakurikuler: ExtracurricularEntry[];
  prestasi: AchievementEntry[];
  catatanWaliKelas: string;
  tanggapanOrangTua: string;
  keputusan: PromotionDecision;
  updatedAt: string;
}

export interface SyncHistoryItem {
  id: string;
  timestamp: string;
  type:
    | 'export_full'
    | 'export_partial'
    | 'import_merge'
    | 'import_overwrite'
    | 'snapshot_create'
    | 'snapshot_restore'
    | 'csv_import';
  summary: string;
  deviceLabel: string;
  itemsAffected: number;
}

export interface LocalSnapshot {
  id: string;
  label: string;
  createdAt: string;
  studentCount: number;
  gradeCount: number;
  data: RaporDatabase;
}

export interface RaporDatabase {
  schemaVersion: number;
  lastModified: string;
  deviceId: string;
  profile: MadrasahProfile;
  classes: ClassRoom[];
  subjects: Subject[];
  students: Student[];
  grades: Record<string, GradeRecord>;
  tahfidz: Record<string, TahfidzRecord>;
  kokurikulerPrograms: KokurikulerProgram[];
  kokurikulerAssessments: Record<string, KokurikulerAssessment>;
  semesterReports: Record<string, StudentSemesterReport>;
  syncHistory: SyncHistoryItem[];
}

export interface SyncPackage {
  format: 'erapor-mts-sync';
  schemaVersion: number;
  scope: 'full' | 'partial_class_subject';
  exportedAt: string;
  sourceDevice: string;
  madrasahName: string;
  scopeMeta?: {
    classId?: string;
    className?: string;
    subjectId?: string;
    subjectName?: string;
  };
  checksum: string;
  payload: Partial<RaporDatabase> & {
    students?: Student[];
    grades?: Record<string, GradeRecord>;
    tahfidz?: Record<string, TahfidzRecord>;
    kokurikulerAssessments?: Record<string, KokurikulerAssessment>;
    semesterReports?: Record<string, StudentSemesterReport>;
  };
}

export interface SyncDiffSummary {
  newStudents: number;
  updatedStudents: number;
  newGrades: number;
  updatedGrades: number;
  conflictingGrades: number;
  newReports: number;
  updatedReports: number;
  newTahfidz: number;
  updatedTahfidz: number;
  newKokurikuler: number;
  updatedKokurikuler: number;
  totalIncomingChanges: number;
}

export type SyncMergeStrategy = 'smart_newest' | 'prefer_incoming' | 'replace_all';

export interface LegerRow {
  student: Student;
  scoresBySubject: Record<string, number | null>;
  totalScore: number;
  averageScore: number;
  gradedCount: number;
  passedCount: number;
  rank: number;
}

export type NavTab =
  | 'dashboard'
  | 'students'
  | 'curriculum'
  | 'grades'
  | 'kokurikuler'
  | 'leger'
  | 'report_pdf'
  | 'sync'
  | 'profile';
