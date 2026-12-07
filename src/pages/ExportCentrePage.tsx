import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/UiPrimitives';
import { formatOrdinal } from '../services/academicEngine';
import {
  downloadBulkClassReportPdf,
  downloadCsvFile,
  downloadExcelWorkbook,
  downloadStudentReportPdf,
  downloadTabularPdf,
} from '../utils/exportUtils';

type ReportType =
  | 'individual_report'
  | 'class_report'
  | 'best_six_ranking'
  | 'total_score_ranking'
  | 'subject_analysis'
  | 'student_register'
  | 'attendance_summary'
  | 'school_summary';

export const ExportCentrePage: React.FC = () => {
  const { me, activeTermId, apiFetch } = useAuth();
  const { notify } = useToast();

  const [reportType, setReportType] = useState<ReportType>('best_six_ranking');
  const [classId, setClassId] = useState('ALL');
  const [studentId, setStudentId] = useState('');
  const [classes, setClasses] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [reportCards, setReportCards] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [attendance, setAttendance] = useState<any[]>([]);

  useEffect(() => {
    if (!activeTermId) return;
    Promise.all([
      apiFetch('/api/classes'),
      apiFetch('/api/students'),
      apiFetch(`/api/results?termId=${encodeURIComponent(activeTermId)}`),
      apiFetch(`/api/report-cards?termId=${encodeURIComponent(activeTermId)}`),
      apiFetch(`/api/analytics?termId=${encodeURIComponent(activeTermId)}`),
      apiFetch(`/api/attendance?termId=${encodeURIComponent(activeTermId)}`),
    ])
      .then(([cRes, sRes, rRes, rcRes, aRes, attRes]) => {
        setClasses(cRes.classes || []);
        const stus = sRes.students || [];
        setStudents(stus);
        if (stus.length > 0 && !studentId) setStudentId(stus[0].id);
        setResults(rRes.results || []);
        setReportCards(rcRes.reportCards || []);
        setAnalytics(aRes);
        setAttendance(attRes.records || []);
      })
      .catch(() => {});
  }, [activeTermId, apiFetch, studentId]);

  const activeTerm = me?.academicTerms.find((t) => t.id === activeTermId);
  const activeClass = classes.find((c) => c.id === classId);
  const scopeLabel = activeClass ? activeClass.name : 'All Classes';

  const scopedResults = results.filter((r) =>
    classId === 'ALL' ? true : r.student.classId === classId
  );
  const scopedStudents = students.filter((s) =>
    classId === 'ALL' ? true : s.classId === classId
  );

  const buildTableDataset = (): {
    title: string;
    headers: string[];
    rows: (string | number)[][];
    filenameBase: string;
  } => {
    switch (reportType) {
      case 'best_six_ranking': {
        const sorted = [...scopedResults].sort(
          (a, b) =>
            (a.bestSix?.aggregateScore ?? 999) - (b.bestSix?.aggregateScore ?? 999)
        );
        return {
          title: 'Best Six Aggregate Ranking',
          headers: [
            'Class Pos',
            'School Pos',
            'Adm. No',
            'Student Name',
            'Class',
            'Best Six Aggregate',
            'Total Marks',
          ],
          rows: sorted.map((r) => [
            formatOrdinal(r.ranking?.bestSixClassPosition),
            formatOrdinal(r.ranking?.bestSixSchoolPosition),
            r.student.admissionNumber,
            r.student.fullName,
            r.student.className,
            r.bestSix?.isEligible ? r.bestSix.aggregateScore : 'Ineligible',
            Number((r.result?.totalMarks ?? 0).toFixed(1)),
          ]),
          filenameBase: `Best_Six_Ranking_${scopeLabel.replace(/\s+/g, '_')}`,
        };
      }
      case 'total_score_ranking': {
        const sorted = [...scopedResults].sort(
          (a, b) => (b.result?.totalMarks ?? 0) - (a.result?.totalMarks ?? 0)
        );
        return {
          title: 'Total Score Ranking',
          headers: [
            'Class Pos',
            'School Pos',
            'Adm. No',
            'Student Name',
            'Class',
            'Total Marks',
            'Average (%)',
          ],
          rows: sorted.map((r) => [
            formatOrdinal(r.ranking?.totalScoreClassPosition),
            formatOrdinal(r.ranking?.totalScoreSchoolPosition),
            r.student.admissionNumber,
            r.student.fullName,
            r.student.className,
            Number((r.result?.totalMarks ?? 0).toFixed(1)),
            Number((r.result?.averageMark ?? 0).toFixed(1)),
          ]),
          filenameBase: `Total_Score_Ranking_${scopeLabel.replace(/\s+/g, '_')}`,
        };
      }
      case 'subject_analysis': {
        const list = analytics?.subjectAnalysis || [];
        return {
          title: 'Subject Performance Analysis',
          headers: ['Code', 'Subject', 'Category', 'Entries', 'Average Score', 'Pass Rate (%)'],
          rows: list.map((s: any) => [
            s.code,
            s.name,
            s.isCore ? 'CORE' : 'ADDITIONAL',
            s.entries,
            s.averageScore,
            s.passRate,
          ]),
          filenameBase: 'Subject_Analysis',
        };
      }
      case 'student_register': {
        return {
          title: 'Student Enrollment Register',
          headers: ['Adm. No', 'Full Name', 'Gender', 'Class', 'Guardian', 'WhatsApp', 'Status'],
          rows: scopedStudents.map((s) => [
            s.admissionNumber,
            s.fullName,
            s.gender,
            s.className,
            s.guardianName || '',
            s.whatsappPhone || s.guardianPhone || '',
            s.status,
          ]),
          filenameBase: `Student_Register_${scopeLabel.replace(/\s+/g, '_')}`,
        };
      }
      case 'attendance_summary': {
        return {
          title: 'Term Attendance Summary',
          headers: ['Adm. No', 'Student Name', 'Class', 'Present', 'Absent', 'Late', 'Attendance %'],
          rows: scopedStudents.map((s) => {
            const recs = attendance.filter((a) => a.studentId === s.id);
            const present = recs.filter((a) => a.status === 'present').length;
            const absent = recs.filter((a) => a.status === 'absent').length;
            const late = recs.filter((a) => a.status === 'late').length;
            const pct =
              recs.length > 0 ? Number((((present + late) / recs.length) * 100).toFixed(1)) : 0;
            return [s.admissionNumber, s.fullName, s.className, present, absent, late, pct];
          }),
          filenameBase: `Attendance_Summary_${scopeLabel.replace(/\s+/g, '_')}`,
        };
      }
      default: {
        const clsAverages = analytics?.classAverages || [];
        return {
          title: 'School-Wide Academic Summary',
          headers: ['Class', 'Class Average (%)', 'Enrolled Students'],
          rows: clsAverages.map((c: any) => {
            const pop = (analytics?.populationByClass || []).find(
              (p: any) => p.classId === c.classId
            );
            return [c.className, c.averageScore, pop?.total ?? 0];
          }),
          filenameBase: 'School_Wide_Academic_Summary',
        };
      }
    }
  };

  const handleExport = (format: 'pdf' | 'xlsx' | 'csv' | 'print') => {
    if (!me?.schoolSettings) return;

    if (reportType === 'individual_report') {
      const card = reportCards.find((c) => c.studentId === studentId);
      if (!card) {
        notify('error', 'No published report card found for the selected student.');
        return;
      }
      if (format === 'pdf') {
        downloadStudentReportPdf(card.payloadJson, me.schoolSettings);
        notify('success', 'Individual A4 PDF downloaded.');
        return;
      }
      if (format === 'print') {
        window.print();
        return;
      }
      const rows = (card.payloadJson.subjects || []).map((s: any) => [
        s.subjectName,
        s.weightedCa,
        s.weightedExam,
        s.totalScore,
        s.gradeValue,
        s.remarks,
      ]);
      const headers = ['Subject', 'CA (30%)', 'Exam (70%)', 'Total', 'Grade', 'Remarks'];
      if (format === 'xlsx') {
        downloadExcelWorkbook({
          sheetName: card.payloadJson.admissionNumber,
          headers,
          rows,
          filename: `${card.payloadJson.admissionNumber}_Report.xlsx`,
        });
      } else {
        downloadCsvFile(headers, rows, `${card.payloadJson.admissionNumber}_Report.csv`);
      }
      return;
    }

    if (reportType === 'class_report') {
      const scopedCards = reportCards.filter((c) =>
        classId === 'ALL' ? true : c.classId === classId
      );
      if (scopedCards.length === 0) {
        notify('error', 'No published class reports found.');
        return;
      }
      if (format === 'pdf') {
        downloadBulkClassReportPdf(
          scopedCards.map((c) => c.payloadJson),
          me.schoolSettings,
          `Class_Reports_${scopeLabel.replace(/\s+/g, '_')}.pdf`
        );
        notify('success', `Exported ${scopedCards.length} report cards to PDF.`);
        return;
      }
    }

    const ds = buildTableDataset();
    if (format === 'pdf') {
      downloadTabularPdf({
        title: ds.title,
        subtitle: `${activeTerm?.name || ''} · ${scopeLabel}`,
        headers: ds.headers,
        rows: ds.rows,
        filename: `${ds.filenameBase}.pdf`,
        landscape: ds.headers.length > 5,
      });
      notify('success', 'PDF export downloaded.');
    } else if (format === 'xlsx') {
      downloadExcelWorkbook({
        sheetName: ds.title,
        headers: ds.headers,
        rows: ds.rows,
        filename: `${ds.filenameBase}.xlsx`,
      });
      notify('success', 'Excel workbook (.xlsx) downloaded.');
    } else if (format === 'csv') {
      downloadCsvFile(ds.headers, ds.rows, `${ds.filenameBase}.csv`);
      notify('success', 'CSV file downloaded.');
    } else {
      window.print();
    }
  };

  const previewDataset =
    reportType !== 'individual_report' && reportType !== 'class_report'
      ? buildTableDataset()
      : null;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Export & Printing Centre
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Generate official PDF, formatted Excel (.xlsx), CSV exports, and direct printouts directly from verified database snapshots.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Report Type
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            >
              <option value="individual_report">1. Individual Student Report Card</option>
              <option value="class_report">2. Complete Class Report Cards (Bulk)</option>
              <option value="best_six_ranking">3. Best Six Ranking Sheet</option>
              <option value="total_score_ranking">4. Total-Score Ranking Sheet</option>
              <option value="subject_analysis">5. Subject Analysis</option>
              <option value="student_register">6. Student Register</option>
              <option value="attendance_summary">7. Attendance Summary</option>
              <option value="school_summary">8. School-Wide Academic Summary</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Class Scope
            </label>
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            >
              <option value="ALL">All School Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {reportType === 'individual_report' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Student
              </label>
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                {scopedStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.admissionNumber} — {s.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
          >
            <FileText className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>Export Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('print')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Printer className="w-4 h-4" />
            <span>Direct Print</span>
          </button>
        </div>
      </div>

      {/* Live Tabular Preview */}
      {previewDataset && (
        <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold">{previewDataset.title} — Live Preview</h3>
            <span className="text-xs font-mono text-slate-500">
              {previewDataset.rows.length} rows
            </span>
          </div>
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900 sticky top-0">
                <tr>
                  {previewDataset.headers.map((h) => (
                    <th key={h} className="text-left px-4 py-2.5 font-semibold text-slate-600 dark:text-slate-300">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {previewDataset.rows.map((r, idx) => (
                  <tr key={idx}>
                    {r.map((cell, cIdx) => (
                      <td key={cIdx} className="px-4 py-2 font-mono tabular-nums">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
