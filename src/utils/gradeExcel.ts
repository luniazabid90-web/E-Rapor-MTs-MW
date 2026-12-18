import * as XLSX from 'xlsx';
import writeXlsxFile, { type Row, type Sheet } from 'write-excel-file/universal-single-thread';
import type {
  GradeRecord,
  LegerRow,
  MadrasahProfile,
  ReportMode,
  Student,
  Subject,
} from '../types/rapor';
import {
  calculateEffectiveReportScore,
  calculateFinalScore,
  clampScore,
  makeGradeKey,
} from './raporLogic';

const BORDER = { borderStyle: 'thin' as const, borderColor: '#CBD5E1' };
const HEADER_BORDER = { borderStyle: 'thin' as const, borderColor: '#064E3B' };

function sanitizeFilenamePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9-]+/g, '_').replace(/^_+|_+$/g, '') || 'data';
}

function normalizeKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\uFEFF]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  return String(value).trim();
}

function normalizeNisn(raw: unknown): string {
  const digits = cellToString(raw).replace(/\D/g, '');
  if (digits.length === 9) return `0${digits}`;
  return digits;
}

function parseOptionalScore(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    return clampScore(raw);
  }
  const cleaned = String(raw).trim().replace(',', '.');
  if (!cleaned || cleaned === '-') return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return clampScore(num);
}

function triggerXlsxDownload(bytes: Uint8Array, filename: string): string {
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

/**
 * Generates a cleanly styled multi-sheet Excel (.xlsx) template for single-subject grade input.
 * Adapts columns automatically to active ReportMode (STS hides SAS; SAS includes SAS).
 */
export async function buildSubjectGradeTemplateWorkbook(params: {
  className: string;
  subject: Subject;
  students: Student[];
  grades: Record<string, GradeRecord>;
  profile: MadrasahProfile;
}): Promise<Uint8Array> {
  const { className, subject, students, grades, profile } = params;
  const reportMode: ReportMode = profile.jenisRapor || 'STS';
  const isStsMode = reportMode === 'STS';

  const headers = isStsMode
    ? ['No', 'NIS', 'NISN', 'Nama Lengkap', 'Sumatif 1', 'Sumatif 2', 'Sumatif 3', 'STS', 'Deskripsi Manual']
    : ['No', 'NIS', 'NISN', 'Nama Lengkap', 'Sumatif 1', 'Sumatif 2', 'Sumatif 3', 'STS', 'SAS', 'Deskripsi Manual'];

  const colCount = headers.length;
  const sortedStudents = [...students].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

  const titleRow: Row = [
    {
      value: `TEMPLATE INPUT NILAI ${reportMode} — [${subject.code}] ${subject.name.toUpperCase()} — KELAS ${className.toUpperCase()}`,
      type: String,
      columnSpan: colCount,
      fontWeight: 'bold',
      fontSize: 11.5,
      textColor: '#FFFFFF',
      backgroundColor: '#0F241D',
      align: 'left',
      alignVertical: 'center',
      height: 28,
      indent: 1,
    },
    ...Array(colCount - 1).fill(null),
  ];

  const subtitleRow: Row = [
    {
      value: `${profile.namaMadrasah} · Semester ${profile.semester} TA ${profile.tahunPelajaran} · KKTP ${subject.kktp} · Isi angka 0–100 tiap sel, jangan ubah NIS/NISN, simpan .xlsx lalu unggah di menu Input Nilai.`,
      type: String,
      columnSpan: colCount,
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
    ...Array(colCount - 1).fill(null),
  ];

  const headerRow: Row = headers.map((label, idx) => ({
    value: label,
    type: String,
    fontWeight: 'bold',
    fontSize: 10,
    textColor: '#FFFFFF',
    backgroundColor: '#0D6E4E',
    align: idx === 0 || idx >= 4 && idx < colCount - 1 ? 'center' : 'left',
    alignVertical: 'center',
    height: 26,
    wrap: true,
    ...HEADER_BORDER,
  }));

  const studentRows: Row[] = sortedStudents.map((st, idx) => {
    const key = makeGradeKey(profile.tahunPelajaran, profile.semester, st.id, subject.id);
    const rec = grades[key];
    const bg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';

    const scoreCell = (val: number | null | undefined) =>
      val !== null && val !== undefined
        ? {
            value: val,
            type: Number,
            align: 'center' as const,
            alignVertical: 'center' as const,
            backgroundColor: bg,
            textColor: '#0F172A',
            height: 21,
            ...BORDER,
          }
        : {
            value: '',
            type: String,
            align: 'center' as const,
            alignVertical: 'center' as const,
            backgroundColor: bg,
            height: 21,
            ...BORDER,
          };

    const row: Row = [
      {
        value: idx + 1,
        type: Number,
        align: 'center',
        alignVertical: 'center',
        textColor: '#64748B',
        backgroundColor: bg,
        height: 21,
        ...BORDER,
      },
      {
        value: st.nis,
        type: String,
        format: '@',
        align: 'left',
        alignVertical: 'center',
        backgroundColor: '#F1F5F9',
        textColor: '#334155',
        height: 21,
        ...BORDER,
      },
      {
        value: st.nisn,
        type: String,
        format: '@',
        align: 'left',
        alignVertical: 'center',
        backgroundColor: '#F1F5F9',
        textColor: '#475569',
        height: 21,
        ...BORDER,
      },
      {
        value: st.nama,
        type: String,
        align: 'left',
        alignVertical: 'center',
        backgroundColor: '#F1F5F9',
        textColor: '#0F172A',
        fontWeight: 'bold',
        height: 21,
        ...BORDER,
      },
      scoreCell(rec?.sumatif1),
      scoreCell(rec?.sumatif2),
      scoreCell(rec?.sumatif3),
      scoreCell(rec?.sts),
    ];

    if (!isStsMode) {
      row.push(scoreCell(rec?.sas));
    }

    row.push({
      value: rec?.deskripsiManual || '',
      type: String,
      align: 'left',
      alignVertical: 'center',
      backgroundColor: bg,
      wrap: true,
      height: 21,
      ...BORDER,
    });

    return row;
  });

  const columns = isStsMode
    ? [
        { width: 6 },
        { width: 15 },
        { width: 15 },
        { width: 30 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 38 },
      ]
    : [
        { width: 6 },
        { width: 15 },
        { width: 15 },
        { width: 30 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 38 },
      ];

  const dataSheet: Sheet<ArrayBuffer> = {
    sheet: `Nilai ${subject.code} ${className}`.slice(0, 31),
    stickyRowsCount: 3,
    columns,
    data: [titleRow, subtitleRow, headerRow, ...studentRows],
  };

  const guideHeaders: Row = ['Kolom', 'Keterangan & Aturan Pengisian'].map((h) => ({
    value: h,
    type: String,
    fontWeight: 'bold',
    textColor: '#FFFFFF',
    backgroundColor: '#0D6E4E',
    alignVertical: 'center',
    height: 24,
    ...HEADER_BORDER,
  }));

  const modeGuideRows: Array<[string, string]> = isStsMode
    ? [
        [
          'Mode Aktif: STS',
          profile.hitungNilaiSts === 'sts_murni'
            ? 'Nilai rapor STS menggunakan Nilai STS murni. Kolom SAS disembunyikan dan data SAS lama tetap aman.'
            : `Nilai rapor STS dihitung dari Sumatif (${profile.bobotNilai.sumatif}%) & STS (${profile.bobotNilai.sts}%). Data SAS lama tetap aman.`,
        ],
      ]
    : [
        ['SAS', 'Nilai Sumatif Akhir Semester (angka 0–100).'],
        [
          'Mode Aktif: SAS',
          `Nilai akhir dihitung otomatis dengan bobot Sumatif ${profile.bobotNilai.sumatif}%, STS ${profile.bobotNilai.sts}%, dan SAS ${profile.bobotNilai.sas}%.`,
        ],
      ];

  const guideEntries: Array<[string, string]> = [
    ['NIS / NISN / Nama Lengkap', 'Sudah terisi otomatis sesuai rombel. Jangan mengubah NIS/NISN agar pencocokan data akurat.'],
    ['Sumatif 1, 2, 3', 'Nilai asesmen formatif/sumatif lingkup materi (angka 0–100). Boleh dikosongkan bila belum ada.'],
    ['STS', 'Nilai Sumatif Tengah Semester (angka 0–100).'],
    ...modeGuideRows,
    ['Deskripsi Manual', 'Opsional. Kosongkan jika ingin menggunakan deskripsi capaian kompetensi otomatis dari aplikasi.'],
  ];

  const guideRows: Row[] = guideEntries.map(([k, v], idx) => {
    const bg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    return [
      { value: k, type: String, fontWeight: 'bold', backgroundColor: bg, ...BORDER },
      { value: v, type: String, wrap: true, backgroundColor: bg, ...BORDER },
    ];
  });

  const guideSheet: Sheet<ArrayBuffer> = {
    sheet: 'Petunjuk Pengisian',
    stickyRowsCount: 1,
    columns: [{ width: 26 }, { width: 72 }],
    data: [guideHeaders, ...guideRows],
  };

  const arrayBuffer = await writeXlsxFile([dataSheet, guideSheet], {
    fontFamily: 'Calibri',
    fontSize: 10,
  }).toArrayBuffer();

  return new Uint8Array(arrayBuffer);
}

export async function downloadSubjectGradeTemplateXlsx(params: {
  className: string;
  subject: Subject;
  students: Student[];
  grades: Record<string, GradeRecord>;
  profile: MadrasahProfile;
}): Promise<string> {
  const bytes = await buildSubjectGradeTemplateWorkbook(params);
  const reportMode: ReportMode = params.profile.jenisRapor || 'STS';
  const filename = `Template_Nilai_${reportMode}_Kelas_${sanitizeFilenamePart(params.className)}_${sanitizeFilenamePart(params.subject.code)}.xlsx`;
  return triggerXlsxDownload(bytes, filename);
}

/**
 * Generates a styled multi-subject Leger Input Template (.xlsx) for a whole class.
 * Teachers/Wali Kelas can fill scores for all subjects in one clean Excel sheet and import it back.
 */
export async function buildLegerTemplateWorkbook(params: {
  className: string;
  waliKelas: string;
  subjects: Subject[];
  students: Student[];
  grades: Record<string, GradeRecord>;
  profile: MadrasahProfile;
}): Promise<Uint8Array> {
  const { className, waliKelas, subjects, students, grades, profile } = params;
  const reportMode: ReportMode = profile.jenisRapor || 'STS';
  const sortedStudents = [...students].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

  const fixedHeaders = ['No', 'NIS', 'NISN', 'Nama Lengkap'];
  const subjectHeaders = subjects.map((s) => `${s.code}\n${s.name}`);
  const allHeaders = [...fixedHeaders, ...subjectHeaders];
  const colCount = allHeaders.length;

  const titleRow: Row = [
    {
      value: `TEMPLATE LEGER & INPUT NILAI ${reportMode} — KELAS ${className.toUpperCase()} (${profile.namaMadrasah.toUpperCase()})`,
      type: String,
      columnSpan: colCount,
      fontWeight: 'bold',
      fontSize: 11.5,
      textColor: '#FFFFFF',
      backgroundColor: '#0F241D',
      align: 'left',
      alignVertical: 'center',
      height: 28,
      indent: 1,
    },
    ...Array(colCount - 1).fill(null),
  ];

  const subtitleRow: Row = [
    {
      value: `Wali Kelas: ${waliKelas} · Semester ${profile.semester} TA ${profile.tahunPelajaran} · Isi nilai 0–100 pada tiap kolom mapel (Mode ${reportMode}), simpan .xlsx lalu unggah di menu Input Nilai atau Leger Kelas.`,
      type: String,
      columnSpan: colCount,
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
    ...Array(colCount - 1).fill(null),
  ];

  const headerRow: Row = allHeaders.map((label, idx) => ({
    value: label,
    type: String,
    fontWeight: 'bold',
    fontSize: idx >= 4 ? 9 : 10,
    textColor: '#FFFFFF',
    backgroundColor: idx >= 4 ? '#0F766E' : '#0D6E4E',
    align: idx === 0 || idx >= 4 ? 'center' : 'left',
    alignVertical: 'center',
    height: 36,
    wrap: true,
    ...HEADER_BORDER,
  }));

  const studentRows: Row[] = sortedStudents.map((st, idx) => {
    const bg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    const row: Row = [
      {
        value: idx + 1,
        type: Number,
        align: 'center',
        alignVertical: 'center',
        textColor: '#64748B',
        backgroundColor: bg,
        height: 21,
        ...BORDER,
      },
      {
        value: st.nis,
        type: String,
        format: '@',
        align: 'left',
        alignVertical: 'center',
        backgroundColor: '#F1F5F9',
        textColor: '#334155',
        height: 21,
        ...BORDER,
      },
      {
        value: st.nisn,
        type: String,
        format: '@',
        align: 'left',
        alignVertical: 'center',
        backgroundColor: '#F1F5F9',
        textColor: '#475569',
        height: 21,
        ...BORDER,
      },
      {
        value: st.nama,
        type: String,
        align: 'left',
        alignVertical: 'center',
        backgroundColor: '#F1F5F9',
        textColor: '#0F172A',
        fontWeight: 'bold',
        height: 21,
        ...BORDER,
      },
    ];

    for (const subj of subjects) {
      const key = makeGradeKey(profile.tahunPelajaran, profile.semester, st.id, subj.id);
      const rec = grades[key];
      const currentVal =
        reportMode === 'STS'
          ? rec?.sts ?? calculateEffectiveReportScore(rec, profile.bobotNilai, 'STS', profile.hitungNilaiSts)
          : rec?.sas ?? calculateEffectiveReportScore(rec, profile.bobotNilai, 'SAS', profile.hitungNilaiSts);

      if (currentVal !== null && currentVal !== undefined) {
        row.push({
          value: currentVal,
          type: Number,
          align: 'center',
          alignVertical: 'center',
          backgroundColor: bg,
          textColor: '#0F172A',
          height: 21,
          ...BORDER,
        });
      } else {
        row.push({
          value: '',
          type: String,
          align: 'center',
          alignVertical: 'center',
          backgroundColor: bg,
          height: 21,
          ...BORDER,
        });
      }
    }

    return row;
  });

  const dataSheet: Sheet<ArrayBuffer> = {
    sheet: `Template Leger ${className}`.slice(0, 31),
    stickyRowsCount: 3,
    stickyColumnsCount: 4,
    columns: [
      { width: 6 },
      { width: 14 },
      { width: 14 },
      { width: 28 },
      ...subjects.map(() => ({ width: 13 })),
    ],
    data: [titleRow, subtitleRow, headerRow, ...studentRows],
  };

  // Sheet 2: Daftar Kode Mapel & Petunjuk
  const refHeader: Row = ['Kode', 'Nama Mata Pelajaran', 'Kelompok', 'KKTP', 'Keterangan'].map(
    (h, idx) => ({
      value: h,
      type: String,
      fontWeight: 'bold',
      textColor: '#FFFFFF',
      backgroundColor: '#0D6E4E',
      align: idx === 0 || idx === 2 || idx === 3 ? 'center' : 'left',
      alignVertical: 'center',
      height: 24,
      ...HEADER_BORDER,
    })
  );

  const refRows: Row[] = subjects.map((subj, idx) => {
    const bg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    return [
      {
        value: subj.code,
        type: String,
        fontWeight: 'bold',
        align: 'center',
        backgroundColor: bg,
        ...BORDER,
      },
      { value: subj.name, type: String, backgroundColor: bg, ...BORDER },
      {
        value: `Kelompok ${subj.group}`,
        type: String,
        align: 'center',
        backgroundColor: bg,
        ...BORDER,
      },
      {
        value: subj.kktp,
        type: Number,
        align: 'center',
        backgroundColor: bg,
        ...BORDER,
      },
      {
        value:
          reportMode === 'STS'
            ? 'Nilai yang diisikan masuk ke komponen nilai STS siswa.'
            : 'Nilai yang diisikan masuk ke komponen nilai SAS siswa.',
        type: String,
        backgroundColor: bg,
        ...BORDER,
      },
    ];
  });

  const refSheet: Sheet<ArrayBuffer> = {
    sheet: 'Daftar Mapel & Petunjuk',
    stickyRowsCount: 1,
    columns: [{ width: 10 }, { width: 36 }, { width: 14 }, { width: 10 }, { width: 46 }],
    data: [refHeader, ...refRows],
  };

  const arrayBuffer = await writeXlsxFile([dataSheet, refSheet], {
    fontFamily: 'Calibri',
    fontSize: 10,
  }).toArrayBuffer();

  return new Uint8Array(arrayBuffer);
}

export async function downloadLegerTemplateXlsx(params: {
  className: string;
  waliKelas: string;
  subjects: Subject[];
  students: Student[];
  grades: Record<string, GradeRecord>;
  profile: MadrasahProfile;
}): Promise<string> {
  const bytes = await buildLegerTemplateWorkbook(params);
  const reportMode: ReportMode = params.profile.jenisRapor || 'STS';
  const filename = `Template_Leger_${reportMode}_Kelas_${sanitizeFilenamePart(params.className)}.xlsx`;
  return triggerXlsxDownload(bytes, filename);
}

/**
 * Generates a presentation-ready Leger Excel (.xlsx) report with rankings, totals,
 * averages, KKTP highlighting, and class averages per subject.
 */
export async function buildLegerExportWorkbook(params: {
  className: string;
  waliKelas: string;
  subjects: Subject[];
  legerRows: LegerRow[];
  profile: MadrasahProfile;
}): Promise<Uint8Array> {
  const { className, waliKelas, subjects, legerRows, profile } = params;
  const reportMode: ReportMode = profile.jenisRapor || 'STS';
  const headers = [
    'Rank',
    'NIS',
    'Nama Peserta Didik',
    ...subjects.map((s) => s.code),
    'Jumlah',
    'Rata-rata',
    'Tuntas',
  ];
  const colCount = headers.length;

  const titleRow: Row = [
    {
      value: `LEGER NILAI ${reportMode} — KELAS ${className.toUpperCase()} — ${profile.namaMadrasah.toUpperCase()}`,
      type: String,
      columnSpan: colCount,
      fontWeight: 'bold',
      fontSize: 11.5,
      textColor: '#FFFFFF',
      backgroundColor: '#0F241D',
      align: 'left',
      alignVertical: 'center',
      height: 28,
      indent: 1,
    },
    ...Array(colCount - 1).fill(null),
  ];

  const subtitleRow: Row = [
    {
      value: `Semester ${profile.semester} · Tahun Pelajaran ${profile.tahunPelajaran} · Wali Kelas: ${waliKelas} · Jumlah Peserta Didik: ${legerRows.length}`,
      type: String,
      columnSpan: colCount,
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
    ...Array(colCount - 1).fill(null),
  ];

  const headerRow: Row = headers.map((label, idx) => ({
    value: label,
    type: String,
    fontWeight: 'bold',
    fontSize: 9.5,
    textColor: '#FFFFFF',
    backgroundColor: '#0D6E4E',
    align: idx === 1 || idx === 2 ? 'left' : 'center',
    alignVertical: 'center',
    height: 26,
    ...HEADER_BORDER,
  }));

  const bodyRows: Row[] = legerRows.map((row, idx) => {
    const bg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    return [
      {
        value: row.rank,
        type: Number,
        fontWeight: 'bold',
        align: 'center',
        alignVertical: 'center',
        backgroundColor: bg,
        height: 21,
        ...BORDER,
      },
      {
        value: row.student.nis,
        type: String,
        format: '@',
        align: 'left',
        alignVertical: 'center',
        backgroundColor: bg,
        height: 21,
        ...BORDER,
      },
      {
        value: row.student.nama,
        type: String,
        fontWeight: 'bold',
        align: 'left',
        alignVertical: 'center',
        backgroundColor: bg,
        height: 21,
        ...BORDER,
      },
      ...subjects.map((subj) => {
        const val = row.scoresBySubject[subj.id];
        if (val === null || val === undefined) {
          return {
            value: '-',
            type: String,
            align: 'center' as const,
            alignVertical: 'center' as const,
            textColor: '#94A3B8',
            backgroundColor: bg,
            height: 21,
            ...BORDER,
          };
        }
        const below = val < subj.kktp;
        return {
          value: val,
          type: Number,
          align: 'center' as const,
          alignVertical: 'center' as const,
          fontWeight: below ? ('bold' as const) : undefined,
          textColor: below ? '#B45309' : '#0F172A',
          backgroundColor: below ? '#FFFBEB' : bg,
          height: 21,
          ...BORDER,
        };
      }),
      {
        value: row.totalScore,
        type: Number,
        fontWeight: 'bold',
        align: 'right',
        alignVertical: 'center',
        backgroundColor: bg,
        height: 21,
        ...BORDER,
      },
      {
        value: Number(row.averageScore.toFixed(2)),
        type: Number,
        format: '0.00',
        fontWeight: 'bold',
        textColor: '#065F46',
        align: 'right',
        alignVertical: 'center',
        backgroundColor: bg,
        height: 21,
        ...BORDER,
      },
      {
        value: `${row.passedCount}/${subjects.length}`,
        type: String,
        align: 'center',
        alignVertical: 'center',
        backgroundColor: bg,
        height: 21,
        ...BORDER,
      },
    ];
  });

  // Footer row: class average per subject
  const avgRow: Row = [
    {
      value: 'Rata-rata Kelas per Mapel',
      type: String,
      columnSpan: 3,
      fontWeight: 'bold',
      align: 'left',
      alignVertical: 'center',
      backgroundColor: '#F1F5F9',
      height: 23,
      ...BORDER,
    },
    null,
    null,
    ...subjects.map((subj) => {
      let sum = 0;
      let count = 0;
      for (const r of legerRows) {
        const val = r.scoresBySubject[subj.id];
        if (val !== null && val !== undefined) {
          sum += val;
          count++;
        }
      }
      if (count === 0) {
        return {
          value: '-',
          type: String,
          align: 'center' as const,
          alignVertical: 'center' as const,
          backgroundColor: '#F1F5F9',
          height: 23,
          ...BORDER,
        };
      }
      return {
        value: Number((sum / count).toFixed(1)),
        type: Number,
        format: '0.0',
        fontWeight: 'bold' as const,
        align: 'center' as const,
        alignVertical: 'center' as const,
        backgroundColor: '#F1F5F9',
        height: 23,
        ...BORDER,
      };
    }),
    {
      value: '',
      type: String,
      columnSpan: 3,
      backgroundColor: '#F1F5F9',
      height: 23,
      ...BORDER,
    },
    null,
    null,
  ];

  const legerSheet: Sheet<ArrayBuffer> = {
    sheet: `Leger ${reportMode} ${className}`.slice(0, 31),
    stickyRowsCount: 3,
    stickyColumnsCount: 3,
    columns: [
      { width: 7 },
      { width: 14 },
      { width: 28 },
      ...subjects.map(() => ({ width: 8 })),
      { width: 10 },
      { width: 11 },
      { width: 10 },
    ],
    data: [titleRow, subtitleRow, headerRow, ...bodyRows, avgRow],
  };

  const arrayBuffer = await writeXlsxFile([legerSheet], {
    fontFamily: 'Calibri',
    fontSize: 10,
  }).toArrayBuffer();

  return new Uint8Array(arrayBuffer);
}

export async function downloadLegerExportXlsx(params: {
  className: string;
  waliKelas: string;
  subjects: Subject[];
  legerRows: LegerRow[];
  profile: MadrasahProfile;
}): Promise<string> {
  const bytes = await buildLegerExportWorkbook(params);
  const reportMode: ReportMode = params.profile.jenisRapor || 'STS';
  const filename = `Leger_${reportMode}_Kelas_${sanitizeFilenamePart(params.className)}_${sanitizeFilenamePart(params.profile.semester)}_${sanitizeFilenamePart(params.profile.tahunPelajaran)}.xlsx`;
  return triggerXlsxDownload(bytes, filename);
}

export interface GradeImportResult {
  detectedKind: 'subject' | 'leger' | 'unknown';
  updatedGrades: Record<string, GradeRecord>;
  matchedStudents: number;
  updatedCells: number;
  skippedRows: number;
  error?: string;
}

function readMatrixFromBuffer(buffer: ArrayBuffer | Uint8Array): unknown[][] {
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
  if (!sheetName) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
    header: 1,
    defval: '',
    blankrows: false,
  });
}

function matchSubjectFromHeader(rawHeader: string, subjects: Subject[]): Subject | null {
  const trimmed = rawHeader.trim();
  if (!trimmed) return null;

  // Check first line / bracketed code e.g. "QH\nAl-Qur'an Hadis" or "[QH] Al-Qur'an Hadis" or "QH"
  const firstLine = trimmed.split(/\r?\n/)[0].trim();
  const bracketMatch = /^\[([a-z0-9]+)\]/i.exec(firstLine);
  const tokenPrefix = firstLine.split(/[\s\-:]+/)[0].trim();
  const normalizedFull = normalizeKey(trimmed);
  const normalizedFirst = normalizeKey(firstLine);
  const normalizedPrefix = normalizeKey(bracketMatch ? bracketMatch[1] : tokenPrefix);

  for (const subj of subjects) {
    const codeNorm = normalizeKey(subj.code);
    const nameNorm = normalizeKey(subj.name);
    if (
      normalizedFirst === codeNorm ||
      normalizedPrefix === codeNorm ||
      normalizedFull === nameNorm ||
      (codeNorm.length >= 2 && normalizedFull.startsWith(codeNorm + nameNorm.slice(0, 4)))
    ) {
      return subj;
    }
  }
  return null;
}

function findStudentInClass(
  classStudents: Student[],
  nisRaw: string,
  nisnRaw: string,
  namaRaw: string
): Student | undefined {
  const nisLower = nisRaw.trim().toLowerCase();
  const nisn = normalizeNisn(nisnRaw);
  const namaLower = namaRaw.trim().toLowerCase();

  if (nisLower) {
    const byNis = classStudents.find((s) => s.nis.trim().toLowerCase() === nisLower);
    if (byNis) return byNis;
  }
  if (nisn) {
    const byNisn = classStudents.find((s) => s.nisn.trim() === nisn);
    if (byNisn) return byNisn;
  }
  if (namaLower) {
    const byName = classStudents.find((s) => s.nama.trim().toLowerCase() === namaLower);
    if (byName) return byName;
  }
  return undefined;
}

/**
 * Smartly parses uploaded .xlsx, .xls, or .csv grade files.
 * Automatically handles BOTH:
 * 1) Single-Subject Templates (Sumatif 1-3, STS, SAS, Deskripsi Manual)
 * 2) Multi-Subject Leger Templates (all subjects in one class sheet)
 */
export function parseGradeImportBuffer(params: {
  buffer: ArrayBuffer | Uint8Array;
  classStudents: Student[];
  subjects: Subject[];
  activeSubject?: Subject;
  existingGrades: Record<string, GradeRecord>;
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap';
  weights: MadrasahProfile['bobotNilai'];
  reportMode: ReportMode;
  preferredKind?: 'auto' | 'subject' | 'leger';
}): GradeImportResult {
  const {
    buffer,
    classStudents,
    subjects,
    activeSubject,
    existingGrades,
    tahunPelajaran,
    semester,
    weights,
    reportMode,
    preferredKind = 'auto',
  } = params;

  try {
    const matrix = readMatrixFromBuffer(buffer);
    if (matrix.length < 2) {
      return {
        detectedKind: 'unknown',
        updatedGrades: {},
        matchedStudents: 0,
        updatedCells: 0,
        skippedRows: 0,
        error: 'Berkas kosong atau hanya berisi header tanpa data nilai.',
      };
    }

    // Locate header row within first 8 rows
    let headerIdx = -1;
    let detectedKind: 'subject' | 'leger' | 'unknown' = 'unknown';

    const idAliases = ['nis', 'nisn', 'nama', 'namalengkap', 'namapesertadidik'];
    const subjectScoreAliases = [
      'sumatif1',
      'sum1',
      'sumatif2',
      'sum2',
      'sumatif3',
      'sum3',
      'sts',
      'sas',
    ];

    for (let i = 0; i < Math.min(matrix.length, 8); i++) {
      const rowStrings = (matrix[i] || []).map((c) => cellToString(c));
      const normCells = rowStrings.map((s) => normalizeKey(s));
      const hasIdentity = normCells.some((k) => idAliases.includes(k));
      if (!hasIdentity) continue;

      const hasSubjectCols = normCells.some((k) => subjectScoreAliases.includes(k));
      const matchedSubjectCols = rowStrings
        .map((s) => matchSubjectFromHeader(s, subjects))
        .filter((s): s is Subject => Boolean(s));

      if (preferredKind === 'leger' && matchedSubjectCols.length >= 1) {
        headerIdx = i;
        detectedKind = 'leger';
        break;
      }
      if (preferredKind === 'subject' && hasSubjectCols) {
        headerIdx = i;
        detectedKind = 'subject';
        break;
      }
      if (matchedSubjectCols.length >= 2) {
        headerIdx = i;
        detectedKind = 'leger';
        break;
      }
      if (hasSubjectCols) {
        headerIdx = i;
        detectedKind = 'subject';
        break;
      }
    }

    if (headerIdx < 0 || detectedKind === 'unknown') {
      return {
        detectedKind: 'unknown',
        updatedGrades: {},
        matchedStudents: 0,
        updatedCells: 0,
        skippedRows: 0,
        error:
          'Format header berkas tidak dikenali. Gunakan tombol Unduh Template Nilai atau Template Leger (.xlsx) agar struktur kolom sesuai.',
      };
    }

    const headerStrings = (matrix[headerIdx] || []).map((c) => cellToString(c));
    const normHeaders = headerStrings.map((s) => normalizeKey(s));

    const nisIdx = normHeaders.findIndex((k) => ['nis', 'noinduk', 'nomorinduk'].includes(k));
    const nisnIdx = normHeaders.findIndex((k) => ['nisn'].includes(k));
    const namaIdx = normHeaders.findIndex((k) =>
      ['nama', 'namalengkap', 'namapesertadidik', 'namasiswa'].includes(k)
    );

    const updatedGrades: Record<string, GradeRecord> = {};
    const matchedStudentIds = new Set<string>();
    let updatedCells = 0;
    let skippedRows = 0;
    const now = new Date().toISOString();

    if (detectedKind === 'subject') {
      if (!activeSubject) {
        return {
          detectedKind: 'subject',
          updatedGrades: {},
          matchedStudents: 0,
          updatedCells: 0,
          skippedRows: 0,
          error: 'Pilih mata pelajaran terlebih dahulu untuk mengimpor template nilai per mapel.',
        };
      }

      const s1Idx = normHeaders.findIndex((k) => ['sumatif1', 'sum1', 's1'].includes(k));
      const s2Idx = normHeaders.findIndex((k) => ['sumatif2', 'sum2', 's2'].includes(k));
      const s3Idx = normHeaders.findIndex((k) => ['sumatif3', 'sum3', 's3'].includes(k));
      const stsIdx = normHeaders.findIndex((k) => ['sts', 'pts', 'nilaists'].includes(k));
      const sasIdx = normHeaders.findIndex((k) => ['sas', 'pas', 'nilaisas'].includes(k));
      const descIdx = normHeaders.findIndex((k) =>
        ['deskripsimanual', 'deskripsi', 'capaian'].includes(k)
      );

      for (let r = headerIdx + 1; r < matrix.length; r++) {
        const row = matrix[r] || [];
        const nis = nisIdx >= 0 ? cellToString(row[nisIdx]) : '';
        const nisn = nisnIdx >= 0 ? cellToString(row[nisnIdx]) : '';
        const nama = namaIdx >= 0 ? cellToString(row[namaIdx]) : '';
        if (!nis && !nisn && !nama) continue;

        const student = findStudentInClass(classStudents, nis, nisn, nama);
        if (!student) {
          skippedRows += 1;
          continue;
        }

        const key = makeGradeKey(tahunPelajaran, semester, student.id, activeSubject.id);
        const existing = existingGrades[key];

        const sumatif1 = s1Idx >= 0 ? parseOptionalScore(row[s1Idx]) : (existing?.sumatif1 ?? null);
        const sumatif2 = s2Idx >= 0 ? parseOptionalScore(row[s2Idx]) : (existing?.sumatif2 ?? null);
        const sumatif3 = s3Idx >= 0 ? parseOptionalScore(row[s3Idx]) : (existing?.sumatif3 ?? null);
        const sts = stsIdx >= 0 ? parseOptionalScore(row[stsIdx]) : (existing?.sts ?? null);
        const sas = sasIdx >= 0 ? parseOptionalScore(row[sasIdx]) : (existing?.sas ?? null);
        const deskripsiManual =
          descIdx >= 0 ? cellToString(row[descIdx]) : (existing?.deskripsiManual ?? '');

        const nilaiAkhir = calculateFinalScore(
          { sumatif1, sumatif2, sumatif3, sts, sas },
          weights
        );

        updatedGrades[key] = {
          id: key,
          studentId: student.id,
          subjectId: activeSubject.id,
          semester,
          tahunPelajaran,
          sumatif1,
          sumatif2,
          sumatif3,
          sts,
          sas,
          nilaiAkhir,
          deskripsiManual,
          gunakanDeskripsiOtomatis: deskripsiManual.length === 0,
          updatedAt: now,
        };
        matchedStudentIds.add(student.id);
        updatedCells += 1;
      }
    } else {
      // Leger multi-subject import
      const colSubjectMap: Array<{ colIdx: number; subject: Subject }> = [];
      headerStrings.forEach((rawH, colIdx) => {
        if (colIdx === nisIdx || colIdx === nisnIdx || colIdx === namaIdx) return;
        const matched = matchSubjectFromHeader(rawH, subjects);
        if (matched && !colSubjectMap.some((m) => m.subject.id === matched.id)) {
          colSubjectMap.push({ colIdx, subject: matched });
        }
      });

      for (let r = headerIdx + 1; r < matrix.length; r++) {
        const row = matrix[r] || [];
        const nis = nisIdx >= 0 ? cellToString(row[nisIdx]) : '';
        const nisn = nisnIdx >= 0 ? cellToString(row[nisnIdx]) : '';
        const nama = namaIdx >= 0 ? cellToString(row[namaIdx]) : '';
        if (!nis && !nisn && !nama) continue;

        const student = findStudentInClass(classStudents, nis, nisn, nama);
        if (!student) {
          skippedRows += 1;
          continue;
        }

        let studentHadScore = false;
        for (const { colIdx, subject } of colSubjectMap) {
          const parsedScore = parseOptionalScore(row[colIdx]);
          if (parsedScore === null) continue;

          const key = makeGradeKey(tahunPelajaran, semester, student.id, subject.id);
          const existing = existingGrades[key];

          const nextComponents =
            reportMode === 'STS'
              ? {
                  sumatif1: existing?.sumatif1 ?? null,
                  sumatif2: existing?.sumatif2 ?? null,
                  sumatif3: existing?.sumatif3 ?? null,
                  sts: parsedScore,
                  sas: existing?.sas ?? null,
                }
              : {
                  sumatif1: existing?.sumatif1 ?? null,
                  sumatif2: existing?.sumatif2 ?? null,
                  sumatif3: existing?.sumatif3 ?? null,
                  sts: existing?.sts ?? null,
                  sas: parsedScore,
                };

          const nilaiAkhir = calculateFinalScore(nextComponents, weights);

          updatedGrades[key] = {
            id: key,
            studentId: student.id,
            subjectId: subject.id,
            semester,
            tahunPelajaran,
            ...nextComponents,
            nilaiAkhir,
            deskripsiManual: existing?.deskripsiManual ?? '',
            gunakanDeskripsiOtomatis: existing?.gunakanDeskripsiOtomatis ?? true,
            updatedAt: now,
          };
          updatedCells += 1;
          studentHadScore = true;
        }

        if (studentHadScore) {
          matchedStudentIds.add(student.id);
        }
      }
    }

    return {
      detectedKind,
      updatedGrades,
      matchedStudents: matchedStudentIds.size,
      updatedCells,
      skippedRows,
    };
  } catch {
    return {
      detectedKind: 'unknown',
      updatedGrades: {},
      matchedStudents: 0,
      updatedCells: 0,
      skippedRows: 0,
      error: 'Gagal membaca berkas. Pastikan berkas berformat Excel (.xlsx / .xls) atau CSV yang valid.',
    };
  }
}
