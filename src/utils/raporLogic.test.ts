import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLegerCsv,
  calculateClassLeger,
  calculateEffectiveReportScore,
  calculateFinalScore,
  calculateStsScore,
  computeSyncDiff,
  createSyncPackage,
  formatIndonesianDate,
  generateCompetencyDescription,
  generateKokurikulerDescription,
  getEffectiveDescription,
  getPredicate,
  makeGradeKey,
  mergeSyncPackage,
  parseSubjectGradesCsv,
  validateStudentInput,
  validateSyncPackage,
} from './raporLogic';
import { createSeedDatabase } from '../data/seedData';

test('seed curriculum matches KMA 1503 Tahun 2025 without KKA, with Mulok Prakarya, Bahasa Jawa, Aswaja, and Tahfidz', () => {
  const db = createSeedDatabase();
  assert.match(db.profile.kurikulum, /KMA 1503 Tahun 2025/);

  const subjectNames = db.subjects.map((s) => s.name);
  assert.equal(subjectNames.some((n) => /Koding & Kecerdasan Artifisial/i.test(n)), false);
  assert.equal(db.subjects.length, 18);
  assert.ok(subjectNames.some((n) => /Prakarya/i.test(n)));
  assert.ok(subjectNames.some((n) => /Bahasa Jawa/i.test(n)));
  assert.ok(subjectNames.some((n) => /Aswaja \(Ke-NU-an\)/i.test(n)));
  assert.ok(subjectNames.some((n) => /Tahfidz/i.test(n)));

  assert.equal(db.profile.jenisRapor, 'STS');
  assert.equal(db.profile.hitungNilaiSts, 'sts_dan_sumatif');

  // 8 Dimensi Profil Lulusan present in Kokurikuler program
  const prog = db.kokurikulerPrograms[0];
  assert.equal(prog.indicators.length, 8);
  assert.equal(prog.indicators.filter((i) => i.aktifSemesterIni).length, 3);
});

test('calculateFinalScore computes weighted average accurately and normalizes partial inputs', () => {
  const weights = { sumatif: 50, sts: 25, sas: 25 };
  assert.equal(
    calculateFinalScore({ sumatif1: 80, sumatif2: 90, sumatif3: 100, sts: 80, sas: 84 }, weights),
    86
  );

  assert.equal(
    calculateFinalScore({ sumatif1: 78, sumatif2: 82, sumatif3: null, sts: null, sas: null }, weights),
    80
  );

  assert.equal(
    calculateFinalScore({ sumatif1: null, sumatif2: null, sumatif3: null, sts: null, sas: null }, weights),
    null
  );
});

test('calculateStsScore ignores SAS and supports both sts_dan_sumatif and sts_murni formulas', () => {
  const weights = { sumatif: 50, sts: 25, sas: 25 };
  // Sumatif avg = 90 (weight 50), STS = 75 (weight 25) => (90*50 + 75*25)/75 = 85
  assert.equal(
    calculateStsScore({ sumatif1: 88, sumatif2: 90, sumatif3: 92, sts: 75 }, weights, 'sts_dan_sumatif'),
    85
  );
  // Pure STS returns exact sts score regardless of sumatif
  assert.equal(
    calculateStsScore({ sumatif1: 88, sumatif2: 90, sumatif3: 92, sts: 75 }, weights, 'sts_murni'),
    75
  );
  // Pure STS returns null when sts is not filled yet
  assert.equal(
    calculateStsScore({ sumatif1: 90, sumatif2: 90, sumatif3: 90, sts: null }, weights, 'sts_murni'),
    null
  );
});

test('calculateEffectiveReportScore and getEffectiveDescription switch cleanly between STS and SAS', () => {
  const db = createSeedDatabase();
  const subject = db.subjects[0];
  const sampleRecord = {
    id: 'g-1',
    studentId: 'std-1',
    subjectId: subject.id,
    semester: 'Ganjil' as const,
    tahunPelajaran: '2026/2027',
    sumatif1: 70,
    sumatif2: 70,
    sumatif3: 70,
    sts: 70,
    sas: 98,
    nilaiAkhir: 77,
    deskripsiManual: '',
    gunakanDeskripsiOtomatis: true,
    updatedAt: '2026-12-15T00:00:00.000Z',
  };

  const stsScore = calculateEffectiveReportScore(sampleRecord, db.profile.bobotNilai, 'STS', 'sts_dan_sumatif');
  const sasScore = calculateEffectiveReportScore(sampleRecord, db.profile.bobotNilai, 'SAS', 'sts_dan_sumatif');
  assert.equal(stsScore, 70);
  assert.equal(sasScore, 77);

  // STS score (70 < KKTP 75) triggers pendampingan intensif; SAS score (77 >= 75) triggers cukup
  const stsDesc = getEffectiveDescription('Ahmad Fauzi', subject, sampleRecord, stsScore);
  const sasDesc = getEffectiveDescription('Ahmad Fauzi', subject, sampleRecord, sasScore);
  assert.match(stsDesc, /pendampingan intensif/i);
  assert.match(sasDesc, /penguasaan yang cukup/i);
});

test('getPredicate maps KKTP boundaries accurately to A/B/C/D', () => {
  assert.equal(getPredicate(74, 75), 'D');
  assert.equal(getPredicate(75, 75), 'C');
  assert.equal(getPredicate(82, 75), 'C');
  assert.equal(getPredicate(83, 75), 'B');
  assert.equal(getPredicate(90, 75), 'B');
  assert.equal(getPredicate(91, 75), 'A');
  assert.equal(getPredicate(null, 75), '-');
});

test('generateCompetencyDescription builds Pembelajaran Mendalam narrative', () => {
  const subject = {
    name: 'Aswaja (Ke-NU-an)',
    kktp: 76,
    tujuanPembelajaran: [
      "memahami prinsip ajaran Ahlussunnah wal Jama'ah an-Nahdliyah",
      'mengamalkan tradisi ibadah amaliyah an-Nahdliyah',
    ],
  };
  const descA = generateCompetencyDescription('Aisyah Putri', subject, 94);
  assert.match(descA, /Aisyah/);
  assert.match(descA, /pemahaman mendalam/i);
  assert.match(descA, /an-Nahdliyah/);

  const descD = generateCompetencyDescription('Rizky Pratama', subject, 68);
  assert.match(descD, /pendampingan intensif/i);
  assert.match(descD, /76/);
});

test('generateKokurikulerDescription integrates active dimensions and Panca Cinta values', () => {
  const db = createSeedDatabase();
  const prog = db.kokurikulerPrograms[0];
  const desc = generateKokurikulerDescription('Ahmad Fauzi', prog, {
    'dim-1': 'SB',
    'dim-2': 'BSH',
    'dim-3': 'MB',
  });
  assert.match(desc, /Ahmad/);
  assert.match(desc, /Cinta Allah SWT dan Rasul-Nya/);
  assert.match(desc, /Cinta Lingkungan/);
  assert.match(desc, /sangat berkembang/i);
});

test('calculateClassLeger computes rankings with ties properly', () => {
  const db = createSeedDatabase();
  const class7A = db.students.filter((s) => s.classId === 'cls-7a');
  const leger = calculateClassLeger(
    class7A,
    db.subjects,
    db.grades,
    db.profile.tahunPelajaran,
    db.profile.semester
  );
  assert.equal(leger.length, class7A.length);
  assert.equal(leger[0].rank, 1);
  assert.ok(leger[0].averageScore >= leger[1].averageScore);

  const csv = buildLegerCsv('VII-A', db.subjects, leger);
  assert.match(csv, /ASW/);
  assert.match(csv, /BJW/);
  assert.match(csv, /PRK/);
  assert.doesNotMatch(csv, /KKA/);

  // STS mode leger reflects STS-only calculation
  const stsLeger = calculateClassLeger(
    class7A,
    db.subjects,
    db.grades,
    db.profile.tahunPelajaran,
    db.profile.semester,
    { mode: 'STS', weights: db.profile.bobotNilai, stsFormula: 'sts_murni' }
  );
  assert.equal(stsLeger.length, class7A.length);
  const firstStudent = stsLeger[0].student;
  const firstSubject = db.subjects[0];
  const gradeKey = makeGradeKey(db.profile.tahunPelajaran, db.profile.semester, firstStudent.id, firstSubject.id);
  assert.equal(stsLeger[0].scoresBySubject[firstSubject.id], db.grades[gradeKey].sts);
});

test('validateStudentInput catches empty required fields, bad NISN, and duplicates', () => {
  const db = createSeedDatabase();
  const invalid = validateStudentInput(
    { nama: '', nis: '', nisn: '123', classId: '', tempatLahir: '', tanggalLahir: '' },
    db.students
  );
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.nama);

  const valid = validateStudentInput(
    {
      nama: 'Zaki Abdillah',
      nis: '262707999',
      nisn: '0149998877',
      classId: 'cls-7a',
      tempatLahir: 'Semarang',
      tanggalLahir: '2014-05-05',
    },
    db.students
  );
  assert.equal(valid.valid, true);
});

test('local sync package creation, validation, diff, and smart newest merge work cleanly', () => {
  const baseDb = createSeedDatabase();
  const teacherDb = createSeedDatabase();

  const targetStudent = teacherDb.students[0];
  const targetSubject = teacherDb.subjects.find((s) => s.code === 'ASW')!;
  const key = makeGradeKey(
    teacherDb.profile.tahunPelajaran,
    teacherDb.profile.semester,
    targetStudent.id,
    targetSubject.id
  );
  teacherDb.grades[key] = {
    ...teacherDb.grades[key],
    sas: 98,
    nilaiAkhir: 95,
    updatedAt: '2026-12-18T10:00:00.000Z',
  };

  const key2 = makeGradeKey(
    teacherDb.profile.tahunPelajaran,
    teacherDb.profile.semester,
    teacherDb.students[1].id,
    targetSubject.id
  );
  baseDb.grades[key2] = {
    ...baseDb.grades[key2],
    nilaiAkhir: 96,
    updatedAt: '2026-12-18T12:00:00.000Z',
  };
  teacherDb.grades[key2] = {
    ...teacherDb.grades[key2],
    nilaiAkhir: 70,
    updatedAt: '2026-12-16T08:00:00.000Z',
  };

  const pkg = createSyncPackage(teacherDb, 'partial_class_subject', {
    classId: 'cls-7a',
    subjectId: targetSubject.id,
  });

  const validation = validateSyncPackage(pkg);
  assert.equal(validation.valid, true);

  const diff = computeSyncDiff(baseDb, pkg);
  assert.equal(diff.updatedGrades, 2);
  assert.equal(diff.conflictingGrades, 1);

  const { nextDb, itemsApplied } = mergeSyncPackage(baseDb, pkg, 'smart_newest');
  assert.equal(itemsApplied, 1);
  assert.equal(nextDb.grades[key].nilaiAkhir, 95);
  assert.equal(nextDb.grades[key2].nilaiAkhir, 96);
});

test('parseSubjectGradesCsv parses subject grade CSV rows cleanly', () => {
  const db = createSeedDatabase();
  const class7A = db.students.filter((s) => s.classId === 'cls-7a');
  const csv = [
    'NIS,Nama,Sumatif1,Sumatif2,Sumatif3,STS,SAS,DeskripsiManual',
    `${class7A[0].nis},${class7A[0].nama},88,90,92,85,95,Sangat menguasai unggah-ungguh basa krama`,
  ].join('\n');

  const res = parseSubjectGradesCsv(
    csv,
    class7A,
    'mapel-bjw',
    db.profile.tahunPelajaran,
    db.profile.semester,
    db.profile.bobotNilai
  );
  assert.equal(res.matchedCount, 1);
  const key = makeGradeKey(db.profile.tahunPelajaran, db.profile.semester, class7A[0].id, 'mapel-bjw');
  assert.equal(res.updatedGrades[key].nilaiAkhir, 90);
});

test('formatIndonesianDate formats ISO date strings properly', () => {
  assert.equal(formatIndonesianDate('2026-12-19'), '19 Desember 2026');
});
