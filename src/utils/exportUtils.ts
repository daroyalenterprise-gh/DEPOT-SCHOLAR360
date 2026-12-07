import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { SchoolSettings } from '../context/AuthContext';
import { formatOrdinal } from '../services/academicEngine';

export interface ReportCardPayload {
  studentName: string;
  admissionNumber: string;
  gender: string;
  className: string;
  academicYear: string;
  termName: string;
  nextTermReopeningDate?: string | null;
  subjects: Array<{
    subjectCode: string;
    subjectName: string;
    isCore: boolean;
    weightedCa: number;
    weightedExam: number;
    totalScore: number;
    gradeValue: number;
    remarks: string;
  }>;
  totalMarks: number;
  averageMark: number;
  subjectsCompleted: number;
  bestSix: {
    isEligible: boolean;
    ineligibleReason?: string | null;
    coreSubjects: Array<{ subjectName: string; gradeValue: number; totalScore: number }>;
    bestAdditional: Array<{ subjectName: string; gradeValue: number; totalScore: number }>;
    excludedSubjects: Array<{ subjectName: string; gradeValue: number; reason?: string }>;
    aggregateScore: number | null;
  } | null;
  ranking: {
    bestSixClassPosition: number | null;
    bestSixSchoolPosition: number | null;
    totalScoreClassPosition: number | null;
    totalScoreSchoolPosition: number | null;
    classSize: number;
    schoolSize: number;
  } | null;
  attendance?: {
    totalDays: number;
    daysPresent: number;
    daysAbsent: number;
  };
  evaluation: {
    conduct: string;
    punctuality: string;
    classParticipation: string;
    teacherRemarks: string;
    headteacherRemarks: string;
  };
}

function appendReportCardPage(
  doc: jsPDF,
  payload: ReportCardPayload,
  settings: SchoolSettings,
  isFirstPage: boolean
) {
  if (!isFirstPage) {
    doc.addPage('a4', 'portrait');
  }

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;

  // Navy Header Banner
  doc.setFillColor(11, 31, 58);
  doc.rect(margin, 10, pageWidth - margin * 2, 26, 'F');
  doc.setFillColor(200, 155, 60);
  doc.rect(margin, 36, pageWidth - margin * 2, 1.5, 'F');

  // Optional uploaded official logo
  if (settings.logoDataUrl) {
    try {
      const format = settings.logoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(settings.logoDataUrl, format, margin + 4, 13, 20, 20);
    } catch {
      // Fallback cleanly if image data cannot be embedded
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(settings.schoolName || 'POLICE DEPOT 1 JHS', pageWidth / 2, 19, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(settings.schoolLocation || 'Accra–Tesano, Greater Accra, Ghana', pageWidth / 2, 24.5, {
    align: 'center',
  });
  doc.setTextColor(232, 196, 114);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `TERMINAL ACADEMIC REPORT CARD · ${payload.academicYear} · ${payload.termName.toUpperCase()}`,
    pageWidth / 2,
    31.5,
    { align: 'center' }
  );

  // Student Information Box
  doc.setTextColor(15, 23, 42);
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, 41, pageWidth - margin * 2, 22, 'FD');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('Student Name:', margin + 3, 47);
  doc.setFont('helvetica', 'normal');
  doc.text(payload.studentName, margin + 30, 47);

  doc.setFont('helvetica', 'bold');
  doc.text('Admission No:', margin + 108, 47);
  doc.setFont('helvetica', 'normal');
  doc.text(payload.admissionNumber, margin + 135, 47);

  doc.setFont('helvetica', 'bold');
  doc.text('Class / Stream:', margin + 3, 53.5);
  doc.setFont('helvetica', 'normal');
  doc.text(payload.className, margin + 30, 53.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Gender:', margin + 108, 53.5);
  doc.setFont('helvetica', 'normal');
  doc.text(payload.gender, margin + 135, 53.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Next Reopening:', margin + 3, 60);
  doc.setFont('helvetica', 'normal');
  doc.text(payload.nextTermReopeningDate || 'To be announced', margin + 32, 60);

  doc.setFont('helvetica', 'bold');
  doc.text('Subjects:', margin + 108, 60);
  doc.setFont('helvetica', 'normal');
  doc.text(String(payload.subjectsCompleted), margin + 135, 60);

  // Academic Table
  const tableRows = payload.subjects.map((s) => [
    `${s.subjectName}${s.isCore ? ' (Core)' : ''}`,
    s.weightedCa.toFixed(1),
    s.weightedExam.toFixed(1),
    s.totalScore.toFixed(1),
    String(s.gradeValue),
    s.remarks,
  ]);

  autoTable(doc, {
    startY: 66,
    margin: { left: margin, right: margin },
    head: [['Subject', 'C.A (30%)', 'Exam (70%)', 'Total (100%)', 'Grade', 'Remarks']],
    body: tableRows,
    theme: 'grid',
    headStyles: {
      fillColor: [11, 31, 58],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [15, 23, 42],
      cellPadding: 2.3,
    },
    columnStyles: {
      0: { cellWidth: 64 },
      1: { halign: 'right', cellWidth: 20 },
      2: { halign: 'right', cellWidth: 22 },
      3: { halign: 'right', cellWidth: 24, fontStyle: 'bold' },
      4: { halign: 'center', cellWidth: 16, fontStyle: 'bold' },
      5: { cellWidth: 36 },
    },
  });

  const afterTableY = (doc as any).lastAutoTable.finalY + 5;

  // Performance Summary + Best Six Panel
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, afterTableY, pageWidth - margin * 2, 34, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(11, 31, 58);
  doc.text('PERFORMANCE SUMMARY & RANKING', margin + 3, afterTableY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);

  doc.text(`Total Marks: ${payload.totalMarks.toFixed(1)}`, margin + 3, afterTableY + 12.5);
  doc.text(`Average Score: ${payload.averageMark.toFixed(1)}%`, margin + 52, afterTableY + 12.5);
  doc.text(
    `Best Six Aggregate: ${
      payload.bestSix?.isEligible && payload.bestSix.aggregateScore !== null
        ? payload.bestSix.aggregateScore
        : 'Ineligible'
    }`,
    margin + 108,
    afterTableY + 12.5
  );

  doc.text(
    `Best Six Class Pos: ${formatOrdinal(payload.ranking?.bestSixClassPosition)} / ${payload.ranking?.classSize ?? '-'}`,
    margin + 3,
    afterTableY + 18.5
  );
  doc.text(
    `Total Score Class Pos: ${formatOrdinal(payload.ranking?.totalScoreClassPosition)} / ${payload.ranking?.classSize ?? '-'}`,
    margin + 66,
    afterTableY + 18.5
  );
  if (settings.showSchoolWideRank) {
    doc.text(
      `Best Six School Pos: ${formatOrdinal(payload.ranking?.bestSixSchoolPosition)} / ${payload.ranking?.schoolSize ?? '-'}`,
      margin + 130,
      afterTableY + 18.5
    );
  }

  const selectedNames = payload.bestSix?.isEligible
    ? [
        ...payload.bestSix.coreSubjects.map((c) => `${c.subjectName} (${c.gradeValue})`),
        ...payload.bestSix.bestAdditional.map((a) => `${a.subjectName} (${a.gradeValue})`),
      ].join(', ')
    : payload.bestSix?.ineligibleReason || 'Pending required core subjects';

  doc.setFont('helvetica', 'bold');
  doc.text('Best Six Selection:', margin + 3, afterTableY + 25);
  doc.setFont('helvetica', 'normal');
  const wrappedB6 = doc.splitTextToSize(selectedNames, pageWidth - margin * 2 - 38);
  doc.text(wrappedB6, margin + 35, afterTableY + 25);

  // General Evaluation & Attendance
  const evalY = afterTableY + 38;
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, evalY, pageWidth - margin * 2, 42, 'D');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(11, 31, 58);
  doc.text('ATTENDANCE & GENERAL EVALUATION', margin + 3, evalY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const att = payload.attendance;
  doc.text(
    `Attendance: ${att ? `${att.daysPresent} Present / ${att.daysAbsent} Absent (of ${att.totalDays} days)` : 'Recorded in school register'}`,
    margin + 3,
    evalY + 12.5
  );
  doc.text(`Conduct: ${payload.evaluation.conduct}`, margin + 3, evalY + 18.5);
  doc.text(`Punctuality: ${payload.evaluation.punctuality}`, margin + 96, evalY + 18.5);
  doc.text(`Participation: ${payload.evaluation.classParticipation}`, margin + 3, evalY + 24.5);

  const tRem = doc.splitTextToSize(
    `Class Teacher's Remarks: ${payload.evaluation.teacherRemarks}`,
    pageWidth - margin * 2 - 6
  );
  doc.text(tRem, margin + 3, evalY + 30.5);

  const hRem = doc.splitTextToSize(
    `Headteacher's Remarks: ${payload.evaluation.headteacherRemarks}`,
    pageWidth - margin * 2 - 6
  );
  doc.text(hRem, margin + 3, evalY + 37.5);

  // Approval & Stamp Footer
  const sigY = evalY + 50;
  doc.setDrawColor(148, 163, 184);
  doc.line(margin + 3, sigY + 10, margin + 58, sigY + 10);
  doc.text('Class Teacher Signature', margin + 3, sigY + 14.5);

  doc.line(margin + 68, sigY + 10, margin + 124, sigY + 10);
  doc.text(`Headteacher (${settings.headteacherName})`, margin + 68, sigY + 14.5);

  doc.rect(margin + 135, sigY - 2, 45, 20);
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('OFFICIAL SCHOOL STAMP', margin + 157.5, sigY + 9, { align: 'center' });
}

export function downloadStudentReportPdf(payload: ReportCardPayload, settings: SchoolSettings) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  appendReportCardPage(doc, payload, settings, true);
  doc.save(`${payload.admissionNumber}_${payload.studentName.replace(/\s+/g, '_')}_Report.pdf`);
}

export function downloadBulkClassReportPdf(
  reports: ReportCardPayload[],
  settings: SchoolSettings,
  filename: string
) {
  if (reports.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  reports.forEach((r, idx) => appendReportCardPage(doc, r, settings, idx === 0));
  doc.save(filename);
}

export function downloadTabularPdf(params: {
  title: string;
  subtitle: string;
  headers: string[];
  rows: (string | number)[][];
  filename: string;
  landscape?: boolean;
}) {
  const doc = new jsPDF({
    orientation: params.landscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(11, 31, 58);
  doc.rect(14, 10, pageWidth - 28, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('POLICE DEPOT 1 JHS — DEPOT SCHOLAR360', 18, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(232, 196, 114);
  doc.text(`${params.title} · ${params.subtitle}`, 18, 24.5);

  autoTable(doc, {
    startY: 34,
    margin: { left: 14, right: 14 },
    head: [params.headers],
    body: params.rows,
    theme: 'grid',
    headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [15, 23, 42] },
  });

  doc.save(params.filename);
}

export function downloadExcelWorkbook(params: {
  sheetName: string;
  headers: string[];
  rows: (string | number | null)[][];
  filename: string;
}) {
  const aoa = [
    ['POLICE DEPOT 1 JHS — Accra–Tesano, Ghana'],
    [`Generated by DEPOT SCHOLAR360 · ${new Date().toLocaleDateString()}`],
    [],
    params.headers,
    ...params.rows,
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = params.headers.map((h, i) => {
    const maxLen = Math.max(
      h.length,
      ...params.rows.map((r) => String(r[i] ?? '').length)
    );
    return { wch: Math.min(40, Math.max(12, maxLen + 3)) };
  });
  ws['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: 3, c: 0 },
      e: { r: 3 + params.rows.length, c: params.headers.length - 1 },
    }),
  };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, params.sheetName.slice(0, 31));
  XLSX.writeFile(wb, params.filename);
}

export function downloadCsvFile(
  headers: string[],
  rows: (string | number | null)[][],
  filename: string
) {
  const escape = (val: string | number | null) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function parseSpreadsheetFile(file: File): Promise<Record<string, any>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  return XLSX.utils.sheet_to_json<Record<string, any>>(firstSheet, { defval: '' });
}
