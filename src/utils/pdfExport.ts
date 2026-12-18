import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ClassRoom, RaporDatabase, ReportMode, Student } from '../types/rapor';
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
} from './raporLogic';

function getLastTableY(doc: jsPDF, fallback: number): number {
  const withTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return withTable.lastAutoTable?.finalY ?? fallback;
}

function drawLetterheadLogo(
  doc: jsPDF,
  dataUrl: string | undefined,
  boxX: number,
  boxY: number,
  boxSizeMm: number
): void {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return;
  try {
    const format = dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg') ? 'JPEG' : 'PNG';
    const props = doc.getImageProperties(dataUrl);
    const ratio = props.width && props.height ? props.width / props.height : 1;
    let drawW = boxSizeMm;
    let drawH = boxSizeMm;
    if (ratio > 1) {
      drawH = boxSizeMm / ratio;
    } else if (ratio < 1) {
      drawW = boxSizeMm * ratio;
    }
    const offsetX = boxX + (boxSizeMm - drawW) / 2;
    const offsetY = boxY + (boxSizeMm - drawH) / 2;
    doc.addImage(dataUrl, format, offsetX, offsetY, drawW, drawH);
  } catch {
    // Ignore malformed image data so PDF generation always succeeds
  }
}

function appendStudentRaporPages(
  doc: jsPDF,
  db: RaporDatabase,
  student: Student,
  classroom: ClassRoom,
  isFirstStudent: boolean
): void {
  if (!isFirstStudent) {
    doc.addPage('a4', 'portrait');
  }

  const {
    profile,
    subjects,
    grades,
    tahfidz,
    kokurikulerPrograms,
    kokurikulerAssessments,
    semesterReports,
  } = db;
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  let y = 14;

  // Official Madrasah Letterhead (Kop Madrasah) with optional Kemenag (left) & Madrasah (right) logos
  const hasAnyLogo = Boolean(profile.logoKemenagDataUrl || profile.logoMadrasahDataUrl);
  const logoBoxSize = 17.5;
  const headerTopY = 10.5;
  const textMaxWidth = hasAnyLogo ? pageWidth - marginX * 2 - 42 : pageWidth - marginX * 2;

  drawLetterheadLogo(doc, profile.logoKemenagDataUrl, marginX, headerTopY, logoBoxSize);
  drawLetterheadLogo(
    doc,
    profile.logoMadrasahDataUrl,
    pageWidth - marginX - logoBoxSize,
    headerTopY,
    logoBoxSize
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('KEMENTERIAN AGAMA REPUBLIK INDONESIA', pageWidth / 2, y, {
    align: 'center',
    maxWidth: textMaxWidth,
  });
  y += 5;

  doc.setFontSize(12.5);
  doc.setTextColor(13, 110, 78);
  doc.text(profile.namaMadrasah.toUpperCase(), pageWidth / 2, y, {
    align: 'center',
    maxWidth: textMaxWidth,
  });
  y += 4.5;

  const fullAddress = [profile.alamat, profile.kabupatenKota, profile.provinsi]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');
  const identityLine = [
    profile.nsm.trim() ? `NSM: ${profile.nsm.trim()}` : '',
    profile.npsn.trim() ? `NPSN: ${profile.npsn.trim()}` : '',
    fullAddress,
  ]
    .filter(Boolean)
    .join('  |  ');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(51, 65, 85);
  doc.text(identityLine, pageWidth / 2, y, { align: 'center', maxWidth: textMaxWidth });

  const contactLine = [
    profile.telepon.trim() && profile.telepon.trim() !== '-'
      ? `Telp. ${profile.telepon.trim()}`
      : '',
    profile.email.trim() && profile.email.trim() !== '-' ? `Email: ${profile.email.trim()}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');

  if (contactLine) {
    y += 4;
    doc.text(contactLine, pageWidth / 2, y, {
      align: 'center',
      maxWidth: textMaxWidth,
    });
  }
  y = Math.max(y + 3.5, headerTopY + logoBoxSize + 2);

  doc.setDrawColor(13, 110, 78);
  doc.setLineWidth(0.8);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setLineWidth(0.25);
  doc.line(marginX, y + 1.2, pageWidth - marginX, y + 1.2);
  y += 7;

  const reportMode: ReportMode = profile.jenisRapor || 'STS';
  const isStsMode = reportMode === 'STS';

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    isStsMode
      ? 'LAPORAN HASIL BELAJAR TENGAH SEMESTER (RAPOR STS)'
      : 'LAPORAN HASIL BELAJAR (RAPOR AKHIR SEMESTER / SAS)',
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(profile.kurikulum, pageWidth / 2, y, { align: 'center' });
  y += 6;

  // Student Identity Block
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const leftColX = marginX;
  const leftValX = marginX + 34;
  const rightColX = pageWidth / 2 + 6;
  const rightValX = rightColX + 34;

  const idRowsLeft: Array<[string, string]> = [
    ['Nama Peserta Didik', student.nama],
    ['NIS / NISN', `${student.nis} / ${student.nisn}`],
    ['Nama Madrasah', profile.namaMadrasah],
    ['Alamat Madrasah', `${profile.alamat}, ${profile.kabupatenKota}`],
    ['Wali Kelas', classroom.waliKelas],
  ];

  const idRowsRight: Array<[string, string]> = [
    ['Kelas / Rombel', `${classroom.name} (Kelas ${classroom.level})`],
    ['Fase', `Fase ${classroom.fase}`],
    ['Semester', profile.semester === 'Ganjil' ? '1 (Ganjil)' : '2 (Genap)'],
    ['Tahun Pelajaran', profile.tahunPelajaran],
    [
      'Jenis Penilaian',
      isStsMode ? 'Sumatif Tengah Semester (STS)' : 'Sumatif Akhir Semester (SAS)',
    ],
  ];

  idRowsLeft.forEach(([label, val], idx) => {
    const rowY = y + idx * 4.8;
    doc.setFont('helvetica', 'normal');
    doc.text(label, leftColX, rowY);
    doc.text(':', leftValX - 2.5, rowY);
    doc.setFont('helvetica', idx === 0 ? 'bold' : 'normal');
    doc.text(val, leftValX, rowY, { maxWidth: 62 });
  });

  idRowsRight.forEach(([label, val], idx) => {
    const rowY = y + idx * 4.8;
    doc.setFont('helvetica', 'normal');
    doc.text(label, rightColX, rowY);
    doc.text(':', rightValX - 2.5, rowY);
    doc.setFont('helvetica', idx === 0 || idx === 4 ? 'bold' : 'normal');
    doc.text(val, rightValX, rowY, { maxWidth: 58 });
  });

  y += idRowsLeft.length * 4.8 + 4;

  // Section A: Intrakurikuler
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    isStsMode
      ? 'A. CAPAIAN HASIL BELAJAR TENGAH SEMESTER (STS)'
      : 'A. CAPAIAN HASIL BELAJAR INTRAKURIKULER (SAS)',
    marginX,
    y
  );
  y += 2.5;

  const groupMeta: Array<{ key: 'A' | 'B' | 'C'; title: string }> = [
    { key: 'A', title: 'Kelompok A — Pendidikan Agama Islam & Bahasa Arab' },
    { key: 'B', title: 'Kelompok B — Mata Pelajaran Umum (KMA 1503/2025)' },
    {
      key: 'C',
      title: 'Kelompok C — Muatan Lokal & Tambahan Terpadu (Prakarya, Bahasa Jawa, Aswaja, Tahfidz)',
    },
  ];

  const tableBody: Array<
    Array<string | { content: string; colSpan?: number; styles?: Record<string, unknown> }>
  > = [];
  let rowNum = 1;

  for (const grp of groupMeta) {
    const grpSubjects = subjects.filter((s) => s.group === grp.key);
    if (grpSubjects.length === 0) continue;

    tableBody.push([
      {
        content: grp.title,
        colSpan: 5,
        styles: {
          fillColor: [240, 253, 244],
          textColor: [13, 110, 78],
          fontStyle: 'bold',
          fontSize: 7.8,
        },
      },
    ]);

    for (const subj of grpSubjects) {
      const gKey = makeGradeKey(profile.tahunPelajaran, profile.semester, student.id, subj.id);
      const record = grades[gKey];
      const score = calculateEffectiveReportScore(
        record,
        profile.bobotNilai,
        reportMode,
        profile.hitungNilaiSts
      );
      const pred = getPredicate(score, subj.kktp);
      const desc =
        getEffectiveDescription(student.nama, subj, record, score) || 'Belum ada catatan capaian.';
      tableBody.push([
        String(rowNum++),
        subj.name,
        score !== null ? String(score) : '-',
        pred,
        desc,
      ]);
    }
  }

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [
      [
        'No',
        'Mata Pelajaran',
        isStsMode ? 'Nilai STS' : 'Nilai',
        'Pred.',
        'Capaian Kompetensi (Pembelajaran Mendalam)',
      ],
    ],
    body: tableBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.3,
      cellPadding: 1.9,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      valign: 'top',
    },
    headStyles: {
      fillColor: [13, 110, 78],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 44, fontStyle: 'bold' },
      2: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 'auto' },
    },
  });

  y = getLastTableY(doc, y + 40) + 6;
  const semKey = makeStudentSemesterKey(profile.tahunPelajaran, profile.semester, student.id);

  if (y > 215) {
    doc.addPage('a4', 'portrait');
    y = 16;
  }

  // Section B: Tahfidz Al-Qur'an Terpadu
  const thf = tahfidz[semKey];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text("B. CAPAIAN PROGRAM TAMBAHAN TAHFIDZ AL-QUR'AN", marginX, y);
  y += 2.5;

  const avgThf = thf ? calculateTahfidzAverage(thf) : null;
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['Target Jenjang', 'Capaian Juz', 'Surah Terakhir', 'Rata-rata', 'Catatan Pembimbing']],
    body: [
      [
        thf?.targetJuz || '-',
        thf?.capaianJuz || '-',
        thf?.surahTerakhir || '-',
        avgThf !== null ? `${avgThf} (${getPredicate(avgThf, 78)})` : '-',
        thf?.catatanPembimbing || 'Belum diisi.',
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2.1, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [15, 36, 29], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 34 },
      1: { cellWidth: 26 },
      2: { cellWidth: 36 },
      3: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 'auto' },
    },
  });

  y = getLastTableY(doc, y + 20) + 6;
  if (y > 215) {
    doc.addPage('a4', 'portrait');
    y = 16;
  }

  const semReport = semesterReports[semKey];

  if (isStsMode) {
    // Section C (STS Mode): Compact Ketidakhadiran & Catatan Wali Kelas
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('C. KETIDAKHADIRAN & CATATAN WALI KELAS (TENGAH SEMESTER)', marginX, y);
    y += 2.5;

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [['Ketidakhadiran', 'Jumlah', 'Catatan Wali Kelas']],
      body: [
        [
          'Sakit',
          `${semReport?.sakit ?? 0} hari`,
          {
            content:
              semReport?.catatanWaliKelas ||
              'Terus tingkatkan semangat belajar, kedisiplinan ibadah, dan akhlak mulia menuju penilaian akhir semester.',
            rowSpan: 3,
          },
        ],
        ['Izin', `${semReport?.izin ?? 0} hari`],
        ['Tanpa Keterangan (Alfa)', `${semReport?.alfa ?? 0} hari`],
      ],
      theme: 'grid',
      styles: {
        fontSize: 7.6,
        cellPadding: 2.2,
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        valign: 'top',
      },
      headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 44 },
        1: { cellWidth: 22, halign: 'center' },
        2: { cellWidth: 'auto' },
      },
    });

    y = getLastTableY(doc, y + 20) + 4;
  } else {
    // Section C (SAS Mode): Kokurikuler (KMA 1503 Tahun 2025 — 8 Dimensi Profil Lulusan & Panca Cinta)
    const assessment = kokurikulerAssessments[semKey];
    const program =
      kokurikulerPrograms.find((p) => p.id === assessment?.programId) || kokurikulerPrograms[0];

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('C. KOKURIKULER — 8 DIMENSI PROFIL LULUSAN & PANCA CINTA (KMA 1503/2025)', marginX, y);
    y += 4.2;

    if (program) {
      const activeIndicators = program.indicators.filter((i) => i.aktifSemesterIni);
      const listToPrint =
        activeIndicators.length > 0 ? activeIndicators : program.indicators.slice(0, 3);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(`Kegiatan: ${program.judul}`, marginX, y);
      y += 2.5;

      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX },
        head: [['Dimensi Profil Lulusan', 'Nilai Panca Cinta (KBC)', 'Target Capaian', 'Perkembangan']],
        body: listToPrint.map((ind) => {
          const rating = assessment?.ratings?.[ind.id] || 'BSH';
          return [
            ind.dimensi,
            ind.pancaCinta,
            ind.targetCapaian,
            `${KOKURIKULER_LEVEL_LABELS[rating]} (${rating})`,
          ];
        }),
        theme: 'grid',
        styles: { fontSize: 7.3, cellPadding: 2, lineColor: [203, 213, 225], lineWidth: 0.2 },
        headStyles: { fillColor: [13, 110, 78], textColor: [255, 255, 255], fontStyle: 'bold' },
        columnStyles: {
          0: { cellWidth: 38, fontStyle: 'bold' },
          1: { cellWidth: 34 },
          2: { cellWidth: 'auto' },
          3: { cellWidth: 36, fontStyle: 'bold' },
        },
      });
      y = getLastTableY(doc, y + 28) + 3;

      const kokuDesc = getEffectiveKokurikulerDescription(student.nama, program, assessment);
      if (kokuDesc) {
        autoTable(doc, {
          startY: y,
          margin: { left: marginX, right: marginX },
          body: [[`Deskripsi Capaian Kokurikuler: ${kokuDesc}`]],
          theme: 'grid',
          styles: {
            fontSize: 7.6,
            fontStyle: 'italic',
            cellPadding: 2.5,
            fillColor: [248, 250, 252],
            lineColor: [203, 213, 225],
            lineWidth: 0.2,
            textColor: [30, 41, 59],
          },
        });
        y = getLastTableY(doc, y + 12) + 5;
      }
    }

    if (y > 205) {
      doc.addPage('a4', 'portrait');
      y = 16;
    }

    // Section D: Ekstrakurikuler & Ketidakhadiran
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('D. EKSTRAKURIKULER, PRESTASI & KETIDAKHADIRAN', marginX, y);
    y += 2.5;

    const ekskulRows =
      semReport && semReport.ekstrakurikuler.length > 0
        ? semReport.ekstrakurikuler.map((e, i) => [String(i + 1), e.nama, e.predikat, e.keterangan])
        : [['1', '-', '-', 'Belum ada data ekstrakurikuler.']];

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [['No', 'Kegiatan Ekstrakurikuler', 'Predikat', 'Keterangan']],
      body: ekskulRows,
      theme: 'grid',
      styles: { fontSize: 7.4, cellPadding: 2, lineColor: [203, 213, 225], lineWidth: 0.2 },
      headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 46, fontStyle: 'bold' },
        2: { cellWidth: 26, halign: 'center' },
        3: { cellWidth: 'auto' },
      },
    });

    y = getLastTableY(doc, y + 18) + 4;

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [['Ketidakhadiran', 'Jumlah Hari', 'Catatan Prestasi / Penghargaan']],
      body: [
        [
          'Sakit',
          `${semReport?.sakit ?? 0} hari`,
          semReport && semReport.prestasi.length > 0
            ? semReport.prestasi.map((p) => `${p.jenis}: ${p.keterangan}`).join('; ')
            : 'Tidak ada catatan prestasi khusus pada semester ini.',
        ],
        ['Izin', `${semReport?.izin ?? 0} hari`, ''],
        ['Tanpa Keterangan (Alfa)', `${semReport?.alfa ?? 0} hari`, ''],
      ],
      theme: 'grid',
      styles: { fontSize: 7.4, cellPadding: 2, lineColor: [203, 213, 225], lineWidth: 0.2 },
      headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 48 },
        1: { cellWidth: 26, halign: 'center' },
        2: { cellWidth: 'auto' },
      },
    });

    y = getLastTableY(doc, y + 20) + 5;

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [['Catatan Wali Kelas']],
      body: [
        [
          semReport?.catatanWaliKelas ||
            'Terus tingkatkan semangat belajar, kedisiplinan ibadah, dan akhlak mulia.',
        ],
      ],
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 3, lineColor: [203, 213, 225], lineWidth: 0.2 },
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    });

    y = getLastTableY(doc, y + 18) + 4;

    if (
      profile.semester === 'Genap' ||
      (semReport?.keputusan && semReport.keputusan !== 'Belum Ditetapkan')
    ) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(`Keputusan Akhir Tahun: ${semReport?.keputusan || 'Belum Ditetapkan'}`, marginX, y + 2);
      y += 7;
    }
  }

  if (y > 238) {
    doc.addPage('a4', 'portrait');
    y = 20;
  } else {
    y += 6;
  }

  // Signatures Block
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);

  const dateLine = [
    profile.tempatRapor.trim() || profile.kabupatenKota.trim(),
    formatIndonesianDate(profile.tanggalRapor),
  ]
    .filter(Boolean)
    .join(', ');
  doc.text('Mengetahui,', marginX + 10, y);
  doc.text('Orang Tua / Wali,', marginX + 10, y + 4.5);

  doc.text(dateLine, pageWidth - marginX - 56, y);
  doc.text('Wali Kelas,', pageWidth - marginX - 56, y + 4.5);

  y += 22;
  doc.setFont('helvetica', 'bold');
  doc.text(`( ${student.namaAyah || '....................................'} )`, marginX + 10, y);

  doc.text(classroom.waliKelas, pageWidth - marginX - 56, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(`NIP. ${classroom.nipWaliKelas}`, pageWidth - marginX - 56, y + 4);

  y += 12;
  doc.setFontSize(8.5);
  doc.text('Mengetahui,', pageWidth / 2, y, { align: 'center' });
  doc.text('Kepala Madrasah,', pageWidth / 2, y + 4.5, { align: 'center' });
  y += 20;
  doc.setFont('helvetica', 'bold');
  doc.text(profile.kepalaMadrasah, pageWidth / 2, y, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(`NIP. ${profile.nipKepala}`, pageWidth / 2, y + 4, { align: 'center' });
}

export function exportStudentRaporPdf(db: RaporDatabase, student: Student): string {
  const classroom = db.classes.find((c) => c.id === student.classId) || db.classes[0];
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  appendStudentRaporPages(doc, db, student, classroom, true);

  const mode: ReportMode = db.profile.jenisRapor || 'STS';
  const safeName = student.nama.replace(/[^a-zA-Z0-9]+/g, '_');
  const filename = `Rapor_${mode}_${classroom.name}_${safeName}_${db.profile.semester}.pdf`;
  doc.save(filename);
  return filename;
}

export function exportClassRaporPdf(db: RaporDatabase, classId: string): string {
  const classroom = db.classes.find((c) => c.id === classId) || db.classes[0];
  const classStudents = db.students
    .filter((s) => s.classId === classroom.id)
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  classStudents.forEach((student, idx) => {
    appendStudentRaporPages(doc, db, student, classroom, idx === 0);
  });

  const mode: ReportMode = db.profile.jenisRapor || 'STS';
  const filename = `Rapor_${mode}_Kolektif_${classroom.name}_${db.profile.semester}_${db.profile.tahunPelajaran.replace('/', '-')}.pdf`;
  doc.save(filename);
  return filename;
}
