import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { createSeedDatabase } from '../data/seedData';
import {
  buildLegerExportWorkbook,
  buildLegerTemplateWorkbook,
  buildSubjectGradeTemplateWorkbook,
  parseGradeImportBuffer,
} from './gradeExcel';
import { calculateClassLeger, makeGradeKey } from './raporLogic';

test('buildSubjectGradeTemplateWorkbook (STS) round-trips cleanly and preserves existing SAS scores', async () => {
  const db = createSeedDatabase();
  const cls = db.classes[0];
  const subj = db.subjects[0];
  const classStudents = db.students.filter((s) => s.classId === cls.id);

  // Ensure STS mode and set a known SAS score on the first student
  const profile = { ...db.profile, jenisRapor: 'STS' as const };
  const firstStudent = classStudents[0];
  const gradeKey = makeGradeKey(profile.tahunPelajaran, profile.semester, firstStudent.id, subj.id);
  const gradesWithSas = {
    ...db.grades,
    [gradeKey]: {
      ...db.grades[gradeKey],
      sts: 88,
      sas: 93,
    },
  };

  const xlsxBytes = await buildSubjectGradeTemplateWorkbook({
    className: cls.name,
    subject: subj,
    students: classStudents,
    grades: gradesWithSas,
    profile,
  });

  // Confirm valid ZIP/XLSX signature and 2 sheets
  assert.equal(xlsxBytes[0], 0x50);
  assert.equal(xlsxBytes[1], 0x4b);
  const wb = XLSX.read(xlsxBytes, { type: 'array' });
  assert.equal(wb.SheetNames.length, 2);

  // Confirm SAS column is NOT in STS template headers
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1 });
  const headerRow = (matrix[2] || []).map((c) => String(c));
  assert.ok(headerRow.includes('STS'));
  assert.equal(headerRow.includes('SAS'), false);

  // Round-trip parse back via parseGradeImportBuffer
  const parsed = parseGradeImportBuffer({
    buffer: xlsxBytes,
    classStudents,
    subjects: db.subjects,
    activeSubject: subj,
    existingGrades: gradesWithSas,
    tahunPelajaran: profile.tahunPelajaran,
    semester: profile.semester,
    weights: profile.bobotNilai,
    reportMode: 'STS',
  });

  assert.equal(parsed.detectedKind, 'subject');
  assert.equal(parsed.matchedStudents, classStudents.length);
  assert.equal(parsed.updatedGrades[gradeKey].sts, 88);
  // Existing SAS must remain preserved!
  assert.equal(parsed.updatedGrades[gradeKey].sas, 93);
});

test('buildLegerTemplateWorkbook generates all 18 subject columns and round-trips via parseGradeImportBuffer', async () => {
  const db = createSeedDatabase();
  const cls = db.classes[0];
  const classStudents = db.students.filter((s) => s.classId === cls.id);
  const profile = { ...db.profile, jenisRapor: 'STS' as const };

  const xlsxBytes = await buildLegerTemplateWorkbook({
    className: cls.name,
    waliKelas: cls.waliKelas,
    subjects: db.subjects,
    students: classStudents,
    grades: db.grades,
    profile,
  });

  const wb = XLSX.read(xlsxBytes, { type: 'array' });
  assert.equal(wb.SheetNames.length, 2);
  assert.equal(wb.SheetNames[1], 'Daftar Mapel & Petunjuk');

  const parsed = parseGradeImportBuffer({
    buffer: xlsxBytes,
    classStudents,
    subjects: db.subjects,
    existingGrades: {},
    tahunPelajaran: profile.tahunPelajaran,
    semester: profile.semester,
    weights: profile.bobotNilai,
    reportMode: 'STS',
  });

  assert.equal(parsed.detectedKind, 'leger');
  assert.equal(parsed.matchedStudents, classStudents.length);
  assert.equal(parsed.updatedCells, classStudents.length * db.subjects.length);
});

test('buildLegerExportWorkbook builds styled report workbook with summary average row', async () => {
  const db = createSeedDatabase();
  const cls = db.classes[0];
  const classStudents = db.students.filter((s) => s.classId === cls.id);
  const legerRows = calculateClassLeger(
    classStudents,
    db.subjects,
    db.grades,
    db.profile.tahunPelajaran,
    db.profile.semester,
    {
      mode: 'STS',
      weights: db.profile.bobotNilai,
      stsFormula: db.profile.hitungNilaiSts,
    }
  );

  const bytes = await buildLegerExportWorkbook({
    className: cls.name,
    waliKelas: cls.waliKelas,
    subjects: db.subjects,
    legerRows,
    profile: db.profile,
  });

  const wb = XLSX.read(bytes, { type: 'array' });
  assert.equal(wb.SheetNames.length, 1);
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1 });
  const lastRow = matrix[matrix.length - 1] || [];
  assert.equal(String(lastRow[0]), 'Rata-rata Kelas per Mapel');
});
