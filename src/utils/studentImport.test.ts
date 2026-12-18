import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { createSeedDatabase } from '../data/seedData.ts';
import {
  applyStudentImport,
  buildStudentTemplateWorkbook,
  normalizeImportDate,
  parseStudentImportBuffer,
  STUDENT_TEMPLATE_HEADERS,
} from './studentImport.ts';

test('buildStudentTemplateWorkbook generates styled multi-sheet .xlsx with separate cells matching app student fields', async () => {
  const db = createSeedDatabase();
  const xlsxBytes = await buildStudentTemplateWorkbook('VII-A');

  // Inspect raw workbook structure directly
  const wb = XLSX.read(xlsxBytes, { type: 'array' });
  assert.deepEqual(wb.SheetNames, ['Data Siswa VII-A', 'Petunjuk Pengisian']);

  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets['Data Siswa VII-A'], { header: 1 });
  // Row 3 (index 2) must contain all 12 separate header cells matching STUDENT_TEMPLATE_HEADERS
  assert.deepEqual(rows[2], [...STUDENT_TEMPLATE_HEADERS]);

  // Verify parser skips rows 1-2 banners AND ignores the 38 empty numbered template rows
  const preview = parseStudentImportBuffer(xlsxBytes, 'cls-7a', db.students);
  assert.equal(preview.fileError, undefined);
  assert.equal(preview.rows.length, 2);
  assert.equal(preview.validNewCount, 2);
  assert.equal(preview.errorCount, 0);
  assert.equal(preview.rows[0].data.classId, 'cls-7a');
  assert.equal(preview.rows[0].data.nisn, '0138800101');
  assert.equal(preview.rows[0].data.namaAyah, 'H. Ahmad Fathoni');
  assert.equal(preview.rows[0].data.teleponWali, '081234567801');
  assert.equal(preview.rows[1].data.jenisKelamin, 'P');
});

test('parseStudentImportBuffer parses both comma and Indonesian semicolon CSVs and restores leading zero on 9-digit NISN', () => {
  const db = createSeedDatabase();
  const semiCsv = [
    'NIS;NISN;Nama Lengkap;L/P;Tempat Lahir;Tanggal Lahir;Nama Ayah / Wali;Alamat Domisili',
    '262708201;123456789;Budi Santoso;Laki-laki;Kudus;15/07/2012;H. Slamet;Jl. Sunan Kudus 8',
    '262708202;0123456790;Siti Fatimah;Perempuan;Pati;2012-11-03;M. Hasan;Jl. Pemuda 4',
  ].join('\n');

  const bytes = new TextEncoder().encode(semiCsv);
  const preview = parseStudentImportBuffer(bytes, 'cls-8a', db.students);

  assert.equal(preview.fileError, undefined);
  assert.equal(preview.validNewCount, 2);
  assert.equal(preview.rows[0].data.nisn, '0123456789');
  assert.equal(preview.rows[0].data.tanggalLahir, '2012-07-15');
  assert.equal(preview.rows[0].data.jenisKelamin, 'L');
  assert.equal(preview.rows[1].data.jenisKelamin, 'P');
  assert.equal(preview.rows[1].data.classId, 'cls-8a');
});

test('parseStudentImportBuffer flags duplicates inside file and detects update match against existing students', () => {
  const db = createSeedDatabase();
  const existing = db.students[0];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['NIS', 'NISN', 'Nama Lengkap', 'L/P', 'Tempat Lahir', 'Tanggal Lahir'],
    [existing.nis, existing.nisn, `${existing.nama} Updated`, 'L', 'Semarang', 41000],
    ['262709901', '0119999901', 'Siswa Baru Valid', 'P', 'Solo', '2011-03-10'],
    ['262709901', '0119999901', 'Duplikat Dalam File', 'P', 'Solo', '2011-03-10'],
    ['', '123', '', 'L', '', ''],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Kelas IX');
  const bytes = new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer);

  const preview = parseStudentImportBuffer(bytes, 'cls-9a', db.students);

  assert.equal(preview.updateMatchCount, 1);
  assert.equal(preview.validNewCount, 1);
  assert.equal(preview.errorCount, 2);
  assert.equal(preview.rows[0].status, 'update');
  assert.equal(preview.rows[0].existingStudentId, existing.id);
  assert.equal(preview.rows[0].data.tanggalLahir, '2012-04-01');

  const skippedResult = applyStudentImport(db.students, preview.rows, 'skip');
  assert.equal(skippedResult.addedCount, 1);
  assert.equal(skippedResult.updatedCount, 0);
  assert.equal(skippedResult.skippedCount, 3);
  assert.equal(skippedResult.nextStudents.length, db.students.length + 1);

  const updatedResult = applyStudentImport(db.students, preview.rows, 'update');
  assert.equal(updatedResult.addedCount, 1);
  assert.equal(updatedResult.updatedCount, 1);
  assert.equal(updatedResult.skippedCount, 2);
  assert.equal(
    updatedResult.nextStudents.find((s) => s.id === existing.id)?.nama,
    `${existing.nama} Updated`
  );
});

test('normalizeImportDate handles Indonesian DD/MM/YYYY, ISO YYYY-MM-DD, and Excel serials', () => {
  assert.equal(normalizeImportDate('21/08/2013'), '2013-08-21');
  assert.equal(normalizeImportDate('2013-08-21'), '2013-08-21');
  assert.equal(normalizeImportDate(41000), '2012-04-01');
});
