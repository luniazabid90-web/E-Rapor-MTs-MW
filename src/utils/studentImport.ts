import * as XLSX from 'xlsx';
import writeXlsxFile, { type Row, type Sheet } from 'write-excel-file/universal-single-thread';
import type { Gender, Student } from '../types/rapor';

export const STUDENT_TEMPLATE_HEADERS = [
  'No',
  'NIS',
  'NISN',
  'Nama Lengkap',
  'L/P',
  'Tempat Lahir',
  'Tanggal Lahir',
  'Agama',
  'Nama Ayah / Wali',
  'Nama Ibu',
  'Nomor Telepon Wali',
  'Alamat Domisili',
] as const;

export interface ParsedStudentRow {
  rowNumber: number;
  status: 'new' | 'update' | 'error';
  existingStudentId?: string;
  errors: string[];
  data: Omit<Student, 'id' | 'updatedAt'>;
}

export interface StudentImportPreviewResult {
  sheetName: string;
  rows: ParsedStudentRow[];
  validNewCount: number;
  updateMatchCount: number;
  errorCount: number;
  fileError?: string;
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\uFEFF]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? String(value) : String(value);
  }
  return String(value).trim();
}

function normalizeNisn(raw: unknown): string {
  const digits = cellToString(raw).replace(/\D/g, '');
  if (digits.length === 9) {
    return `0${digits}`;
  }
  return digits;
}

function normalizeGender(raw: unknown): Gender {
  const cleaned = cellToString(raw).toLowerCase();
  if (
    cleaned === 'p' ||
    cleaned.startsWith('perempuan') ||
    cleaned.startsWith('wanita') ||
    cleaned === 'f' ||
    cleaned === 'female'
  ) {
    return 'P';
  }
  return 'L';
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function normalizeImportDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') {
    return '2013-01-01';
  }

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getFullYear()}-${pad2(raw.getMonth() + 1)}-${pad2(raw.getDate())}`;
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 10000 && raw < 80000) {
    const utcMs = Date.UTC(1899, 11, 30) + Math.floor(raw) * 86400000;
    const dt = new Date(utcMs);
    if (!Number.isNaN(dt.getTime())) {
      return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
    }
  }

  const str = cellToString(raw);
  if (!str) return '2013-01-01';

  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(str);
  if (isoMatch) {
    return `${isoMatch[1]}-${pad2(Number(isoMatch[2]))}-${pad2(Number(isoMatch[3]))}`;
  }

  const idMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(str);
  if (idMatch) {
    return `${idMatch[3]}-${pad2(Number(idMatch[2]))}-${pad2(Number(idMatch[1]))}`;
  }

  return '2013-01-01';
}

const HEADER_ALIASES: Record<keyof Omit<Student, 'id' | 'updatedAt' | 'classId'>, string[]> = {
  nis: ['nis', 'noinduk', 'nomorinduk', 'nomorinduksiswa', 'nislocal', 'nism'],
  nisn: ['nisn', 'nomorinduksiswanasional', 'nisn10digit'],
  nama: [
    'nama',
    'namalengkap',
    'namalengkappesertadidik',
    'namasiswa',
    'namapesertadidik',
    'pesertadidik',
    'siswalengkap',
  ],
  jenisKelamin: ['lp', 'jk', 'jeniskelamin', 'jeniskelaminlp', 'kelamin', 'gender'],
  tempatLahir: ['tempatlahir', 'tmplahir', 'kotalahir', 'tempat'],
  tanggalLahir: ['tanggallahir', 'tanggallahiryyyymmdd', 'tgllahir', 'lahir', 'dob'],
  agama: ['agama', 'religion'],
  namaAyah: [
    'namaayah',
    'ayah',
    'namaayahwali',
    'ayahwali',
    'orangtua',
    'namaorangtua',
    'wali',
    'namawali',
  ],
  namaIbu: ['namaibu', 'ibu'],
  teleponWali: [
    'nomorteleponwali',
    'noteleponwali',
    'teleponwali',
    'notelp',
    'telepon',
    'nohp',
    'hp',
    'nowa',
    'wa',
    'nomorhp',
    'nomortelepon',
  ],
  alamat: ['alamat', 'alamatdomisili', 'domisili', 'alamatlengkap'],
};

function findColumnValue(rowMap: Record<string, unknown>, field: keyof typeof HEADER_ALIASES): unknown {
  const aliases = HEADER_ALIASES[field];
  for (const alias of aliases) {
    if (alias in rowMap && rowMap[alias] !== undefined && rowMap[alias] !== '') {
      return rowMap[alias];
    }
  }
  return '';
}

function isRowEmptyIgnoringNoColumn(rowMap: Record<string, unknown>): boolean {
  const fields = Object.keys(HEADER_ALIASES) as Array<keyof typeof HEADER_ALIASES>;
  return fields.every((field) => cellToString(findColumnValue(rowMap, field)) === '');
}

export function parseStudentImportBuffer(
  buffer: ArrayBuffer | Uint8Array,
  targetClassId: string,
  existingStudents: Student[]
): StudentImportPreviewResult {
  try {
    const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const isZipXlsx = data.length >= 2 && data[0] === 0x50 && data[1] === 0x4b;
    const isOleXls =
      data.length >= 4 &&
      data[0] === 0xd0 &&
      data[1] === 0xcf &&
      data[2] === 0x11 &&
      data[3] === 0xe0;

    let workbook: XLSX.WorkBook;
    if (isZipXlsx || isOleXls) {
      workbook = XLSX.read(data, { type: 'array', cellDates: false });
    } else {
      const text = new TextDecoder('utf-8').decode(data);
      const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
      const semicolonCount = (firstLine.match(/;/g) || []).length;
      const commaCount = (firstLine.match(/,/g) || []).length;
      workbook = XLSX.read(text, {
        type: 'string',
        raw: true,
        FS: semicolonCount > commaCount ? ';' : ',',
      });
    }

    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      return {
        sheetName: '',
        rows: [],
        validNewCount: 0,
        updateMatchCount: 0,
        errorCount: 0,
        fileError: 'Berkas tidak memiliki sheet data yang dapat dibaca.',
      };
    }

    const sheet = workbook.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });

    if (matrix.length < 2) {
      return {
        sheetName,
        rows: [],
        validNewCount: 0,
        updateMatchCount: 0,
        errorCount: 0,
        fileError: 'Berkas kosong atau hanya berisi baris header tanpa data siswa.',
      };
    }

    // Locate the header row (scans first 8 rows so styled title banners on rows 1-2 are skipped cleanly)
    let headerIdx = -1;
    for (let i = 0; i < Math.min(matrix.length, 8); i++) {
      const normalizedCells = (matrix[i] || []).map((c) => normalizeHeaderKey(cellToString(c)));
      const hasNama = normalizedCells.some((k) => HEADER_ALIASES.nama.includes(k));
      const hasNis = normalizedCells.some(
        (k) => HEADER_ALIASES.nis.includes(k) || HEADER_ALIASES.nisn.includes(k)
      );
      if (hasNama && hasNis) {
        headerIdx = i;
        break;
      }
    }

    if (headerIdx < 0) {
      return {
        sheetName,
        rows: [],
        validNewCount: 0,
        updateMatchCount: 0,
        errorCount: 0,
        fileError:
          'Header kolom tidak dikenali. Gunakan tombol Unduh Template Excel (.xlsx) agar struktur kolom sesuai dengan aplikasi.',
      };
    }

    const rawHeaders = (matrix[headerIdx] || []).map((h) => normalizeHeaderKey(cellToString(h)));
    const seenNisInFile = new Set<string>();
    const seenNisnInFile = new Set<string>();
    const rows: ParsedStudentRow[] = [];

    for (let i = headerIdx + 1; i < matrix.length; i++) {
      const rawRow = matrix[i] || [];
      const rowMap: Record<string, unknown> = {};
      rawHeaders.forEach((hKey, colIdx) => {
        if (hKey && !(hKey in rowMap)) {
          rowMap[hKey] = rawRow[colIdx];
        }
      });

      if (isRowEmptyIgnoringNoColumn(rowMap)) continue;

      const nis = cellToString(findColumnValue(rowMap, 'nis'));
      const nisn = normalizeNisn(findColumnValue(rowMap, 'nisn'));
      const nama = cellToString(findColumnValue(rowMap, 'nama'));
      const jenisKelamin = normalizeGender(findColumnValue(rowMap, 'jenisKelamin'));
      const tempatLahir = cellToString(findColumnValue(rowMap, 'tempatLahir')) || '-';
      const tanggalLahir = normalizeImportDate(findColumnValue(rowMap, 'tanggalLahir'));
      const agama = cellToString(findColumnValue(rowMap, 'agama')) || 'Islam';
      const namaAyah = cellToString(findColumnValue(rowMap, 'namaAyah'));
      const namaIbu = cellToString(findColumnValue(rowMap, 'namaIbu'));
      const teleponWali = cellToString(findColumnValue(rowMap, 'teleponWali'));
      const alamat = cellToString(findColumnValue(rowMap, 'alamat'));

      const rowErrors: string[] = [];
      if (!nama) rowErrors.push('Nama Lengkap kosong');
      if (!nis) rowErrors.push('NIS kosong');
      if (!/^\d{10}$/.test(nisn)) rowErrors.push('NISN harus 10 digit angka');

      if (nis) {
        const nisKey = nis.toLowerCase();
        if (seenNisInFile.has(nisKey)) {
          rowErrors.push(`NIS ${nis} duplikat di dalam berkas`);
        } else {
          seenNisInFile.add(nisKey);
        }
      }

      if (/^\d{10}$/.test(nisn)) {
        if (seenNisnInFile.has(nisn)) {
          rowErrors.push(`NISN ${nisn} duplikat di dalam berkas`);
        } else {
          seenNisnInFile.add(nisn);
        }
      }

      const matchedExisting = existingStudents.find(
        (s) =>
          (nisn && s.nisn === nisn) ||
          (nis && s.nis.toLowerCase() === nis.toLowerCase())
      );

      let status: ParsedStudentRow['status'] = 'new';
      if (rowErrors.length > 0) {
        status = 'error';
      } else if (matchedExisting) {
        status = 'update';
      }

      rows.push({
        rowNumber: i + 1,
        status,
        existingStudentId: matchedExisting?.id,
        errors: rowErrors,
        data: {
          nis,
          nisn,
          nama,
          jenisKelamin,
          tempatLahir,
          tanggalLahir,
          agama,
          classId: targetClassId,
          namaAyah,
          namaIbu,
          alamat,
          teleponWali,
        },
      });
    }

    return {
      sheetName,
      rows,
      validNewCount: rows.filter((r) => r.status === 'new').length,
      updateMatchCount: rows.filter((r) => r.status === 'update').length,
      errorCount: rows.filter((r) => r.status === 'error').length,
    };
  } catch {
    return {
      sheetName: '',
      rows: [],
      validNewCount: 0,
      updateMatchCount: 0,
      errorCount: 0,
      fileError: 'Gagal membaca berkas. Pastikan format berkas adalah Excel (.xlsx / .xls) atau CSV yang valid.',
    };
  }
}

export function applyStudentImport(
  existingStudents: Student[],
  parsedRows: ParsedStudentRow[],
  duplicateMode: 'skip' | 'update'
): {
  nextStudents: Student[];
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
} {
  const now = new Date().toISOString();
  const nextStudents = [...existingStudents];
  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  parsedRows.forEach((row, index) => {
    if (row.status === 'error') {
      skippedCount += 1;
      return;
    }

    if (row.status === 'update' && row.existingStudentId) {
      if (duplicateMode === 'skip') {
        skippedCount += 1;
        return;
      }
      const existingIdx = nextStudents.findIndex((s) => s.id === row.existingStudentId);
      if (existingIdx >= 0) {
        nextStudents[existingIdx] = {
          ...nextStudents[existingIdx],
          ...row.data,
          id: nextStudents[existingIdx].id,
          updatedAt: now,
        };
        updatedCount += 1;
        return;
      }
    }

    nextStudents.push({
      ...row.data,
      id: `std-imp-${Date.now()}-${index}`,
      updatedAt: now,
    });
    addedCount += 1;
  });

  return { nextStudents, addedCount, updatedCount, skippedCount };
}

function getTemplateSampleRows(className: string): Array<Array<string | number>> {
  const safeSuffix = className.replace(/[^0-9]/g, '') || '7';
  return [
    [
      1,
      `26270${safeSuffix}101`,
      '0138800101',
      'Muhammad Faiz Al-Hafidz',
      'L',
      'Semarang',
      '2013-05-14',
      'Islam',
      'H. Ahmad Fathoni',
      'Hj. Siti Aminah',
      '081234567801',
      'Jl. Pandanaran No. 12, Semarang',
    ],
    [
      2,
      `26270${safeSuffix}102`,
      '0138800102',
      'Aisyah Nur Rahmawati',
      'P',
      'Demak',
      '2013-08-22',
      'Islam',
      'M. Ridwan',
      'Nur Hidayah',
      '081234567802',
      'Jl. Sultan Fatah No. 45, Demak',
    ],
  ];
}

/**
 * Generates a cleanly formatted multi-sheet Excel (.xlsx) workbook where every field
 * occupies its own styled cell with explicit column widths, borders, emerald header bar,
 * text formatting (@) for NIS/NISN/phone/date so leading zeros are never lost,
 * 40 ready-to-fill bordered rows, and a Petunjuk Pengisian sheet.
 */
export async function buildStudentTemplateWorkbook(className: string): Promise<Uint8Array> {
  const BORDER = { borderStyle: 'thin' as const, borderColor: '#CBD5E1' };
  const HEADER_BORDER = { borderStyle: 'thin' as const, borderColor: '#064E3B' };

  const titleRow: Row = [
    {
      value: `TEMPLATE DATA PESERTA DIDIK — KELAS ${className.toUpperCase()} (e-RAPOR MTs TERPADU)`,
      type: String,
      columnSpan: STUDENT_TEMPLATE_HEADERS.length,
      fontWeight: 'bold',
      fontSize: 12,
      textColor: '#FFFFFF',
      backgroundColor: '#0F241D',
      align: 'left',
      alignVertical: 'center',
      height: 28,
      indent: 1,
    },
    ...Array(STUDENT_TEMPLATE_HEADERS.length - 1).fill(null),
  ];

  const subtitleRow: Row = [
    {
      value:
        'Isi data siswa mulai baris ke-4 (setiap kolom terpisah rapi per sel). Ganti/hapus 2 baris contoh, simpan tetap berformat .xlsx, lalu impor di menu Data Siswa.',
      type: String,
      columnSpan: STUDENT_TEMPLATE_HEADERS.length,
      fontStyle: 'italic',
      fontSize: 9.5,
      textColor: '#065F46',
      backgroundColor: '#ECFDF5',
      align: 'left',
      alignVertical: 'center',
      height: 22,
      indent: 1,
      bottomBorderStyle: 'thin',
      bottomBorderColor: '#A7F3D0',
    },
    ...Array(STUDENT_TEMPLATE_HEADERS.length - 1).fill(null),
  ];

  const headerRow: Row = STUDENT_TEMPLATE_HEADERS.map((label, idx) => ({
    value: label,
    type: String,
    fontWeight: 'bold',
    fontSize: 10,
    textColor: '#FFFFFF',
    backgroundColor: '#0D6E4E',
    align: idx === 0 || idx === 4 || idx === 6 ? 'center' : 'left',
    alignVertical: 'center',
    height: 26,
    wrap: true,
    ...HEADER_BORDER,
  }));

  const sampleRows: Row[] = getTemplateSampleRows(className).map((values) =>
    values.map((val, colIdx) => {
      const isTextCodeCol = colIdx === 1 || colIdx === 2 || colIdx === 6 || colIdx === 10;
      const isCentered = colIdx === 0 || colIdx === 4 || colIdx === 6;
      if (colIdx === 0 && typeof val === 'number') {
        return {
          value: val,
          type: Number,
          align: 'center',
          alignVertical: 'center',
          backgroundColor: '#FFFBEB',
          textColor: '#1E293B',
          height: 21,
          ...BORDER,
        };
      }
      return {
        value: String(val),
        type: String,
        format: isTextCodeCol ? '@' : undefined,
        align: isCentered ? 'center' : 'left',
        alignVertical: 'center',
        backgroundColor: '#FFFBEB',
        textColor: '#1E293B',
        height: 21,
        ...BORDER,
      };
    })
  );

  // 38 ready-to-fill blank rows with neat cell borders and text format '@' on NIS/NISN/Tanggal/HP
  const emptyInputRows: Row[] = Array.from({ length: 38 }, (_, i) => {
    const rowNo = i + 3;
    const bg = i % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    return STUDENT_TEMPLATE_HEADERS.map((_, colIdx) => {
      const isTextCodeCol = colIdx === 1 || colIdx === 2 || colIdx === 6 || colIdx === 10;
      if (colIdx === 0) {
        return {
          value: rowNo,
          type: Number,
          align: 'center',
          alignVertical: 'center',
          textColor: '#94A3B8',
          backgroundColor: bg,
          height: 20,
          ...BORDER,
        };
      }
      return {
        value: '',
        type: String,
        format: isTextCodeCol ? '@' : undefined,
        align: colIdx === 4 || colIdx === 6 ? 'center' : 'left',
        alignVertical: 'center',
        backgroundColor: bg,
        height: 20,
        ...BORDER,
      };
    });
  });

  const dataSheet: Sheet<ArrayBuffer> = {
    sheet: `Data Siswa ${className}`.slice(0, 31),
    stickyRowsCount: 3,
    columns: [
      { width: 6 },  // No
      { width: 15 }, // NIS
      { width: 15 }, // NISN
      { width: 30 }, // Nama Lengkap
      { width: 8 },  // L/P
      { width: 18 }, // Tempat Lahir
      { width: 16 }, // Tanggal Lahir
      { width: 12 }, // Agama
      { width: 24 }, // Nama Ayah / Wali
      { width: 24 }, // Nama Ibu
      { width: 19 }, // Nomor Telepon Wali
      { width: 34 }, // Alamat Domisili
    ],
    data: [titleRow, subtitleRow, headerRow, ...sampleRows, ...emptyInputRows],
  };

  const guideHeaders: Row = [
    'Kolom',
    'Status',
    'Format / Aturan Pengisian',
    'Contoh Isian',
  ].map((h) => ({
    value: h,
    type: String,
    fontWeight: 'bold',
    textColor: '#FFFFFF',
    backgroundColor: '#0D6E4E',
    alignVertical: 'center',
    height: 24,
    ...HEADER_BORDER,
  }));

  const guideEntries: Array<[string, string, string, string]> = [
    ['No', 'Opsional', 'Nomor urut peserta didik (otomatis diabaikan saat impor).', '1'],
    ['NIS', 'Wajib', 'Nomor Induk Siswa madrasah (unik per siswa, format teks).', '262707101'],
    ['NISN', 'Wajib', 'Tepat 10 digit angka (nol di depan tetap aman karena sel berformat teks).', '0138800101'],
    ['Nama Lengkap', 'Wajib', 'Nama lengkap peserta didik sesuai ijazah/akta.', 'Muhammad Faiz Al-Hafidz'],
    ['L/P', 'Wajib', 'Isi L untuk Laki-laki atau P untuk Perempuan.', 'L'],
    ['Tempat Lahir', 'Wajib', 'Nama kota/kabupaten tempat lahir.', 'Semarang'],
    ['Tanggal Lahir', 'Wajib', 'Format YYYY-MM-DD atau DD/MM/YYYY.', '2013-05-14'],
    ['Agama', 'Opsional', 'Jika dikosongkan otomatis terisi Islam.', 'Islam'],
    ['Nama Ayah / Wali', 'Opsional', 'Dicetak pada kolom tanda tangan Orang Tua/Wali rapor.', 'H. Ahmad Fathoni'],
    ['Nama Ibu', 'Opsional', 'Nama ibu kandung peserta didik.', 'Hj. Siti Aminah'],
    ['Nomor Telepon Wali', 'Opsional', 'Nomor HP/WA aktif wali murid (format teks).', '081234567801'],
    ['Alamat Domisili', 'Opsional', 'Alamat lengkap tempat tinggal peserta didik.', 'Jl. Pandanaran No. 12, Semarang'],
  ];

  const guideRows: Row[] = guideEntries.map(([col, status, rule, example], idx) => {
    const bg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    return [
      { value: col, type: String, fontWeight: 'bold', backgroundColor: bg, ...BORDER },
      {
        value: status,
        type: String,
        align: 'center',
        fontWeight: status === 'Wajib' ? 'bold' : undefined,
        textColor: status === 'Wajib' ? '#065F46' : '#475569',
        backgroundColor: bg,
        ...BORDER,
      },
      { value: rule, type: String, wrap: true, backgroundColor: bg, ...BORDER },
      { value: example, type: String, format: '@', backgroundColor: bg, ...BORDER },
    ];
  });

  const guideSheet: Sheet<ArrayBuffer> = {
    sheet: 'Petunjuk Pengisian',
    stickyRowsCount: 1,
    columns: [{ width: 22 }, { width: 12 }, { width: 52 }, { width: 32 }],
    data: [guideHeaders, ...guideRows],
  };

  const arrayBuffer = await writeXlsxFile([dataSheet, guideSheet], {
    fontFamily: 'Calibri',
    fontSize: 10,
  }).toArrayBuffer();

  return new Uint8Array(arrayBuffer);
}

export async function downloadStudentTemplateXlsx(className: string): Promise<string> {
  const bytes = await buildStudentTemplateWorkbook(className);
  const filename = `Template_Siswa_Kelas_${className.replace(/[^a-zA-Z0-9-]/g, '_')}.xlsx`;
  const blob = new Blob([bytes.slice().buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return filename;
}
