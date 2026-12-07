import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileDown, Printer, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { EmptyState, TableSkeleton, useToast } from '../components/UiPrimitives';
import { formatOrdinal } from '../services/academicEngine';
import {
  downloadBulkClassReportPdf,
  downloadStudentReportPdf,
  ReportCardPayload,
} from '../utils/exportUtils';

export const ReportCardsPage: React.FC = () => {
  const { me, activeTermId, apiFetch } = useAuth();
  const { notify } = useToast();

  const [cards, setCards] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [classFilter, setClassFilter] = useState('ALL');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [loading, setLoading] = useState(true);

  const [evalForm, setEvalForm] = useState({
    conduct: '',
    punctuality: '',
    classParticipation: '',
    teacherRemarks: '',
    headteacherRemarks: '',
  });

  const canEditRemarks =
    me?.effectiveRole === 'super_admin' ||
    me?.effectiveRole === 'school_admin' ||
    me?.effectiveRole === 'teacher';

  const loadReports = useCallback(async () => {
    if (!activeTermId) return;
    setLoading(true);
    try {
      const [repRes, clsRes] = await Promise.all([
        apiFetch(`/api/report-cards?termId=${encodeURIComponent(activeTermId)}`),
        apiFetch('/api/classes'),
      ]);
      const list = repRes.reportCards || [];
      setCards(list);
      setClasses(clsRes.classes || []);
      if (list.length > 0) {
        setSelectedStudentId((prev) =>
          list.some((c: any) => c.studentId === prev) ? prev : list[0].studentId
        );
      }
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [activeTermId, apiFetch, notify]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const filteredCards = cards.filter((c) =>
    classFilter === 'ALL' ? true : c.classId === classFilter
  );

  const activeCard =
    filteredCards.find((c) => c.studentId === selectedStudentId) ?? filteredCards[0] ?? null;

  useEffect(() => {
    if (activeCard?.payloadJson?.evaluation) {
      setEvalForm({
        conduct: activeCard.payloadJson.evaluation.conduct || '',
        punctuality: activeCard.payloadJson.evaluation.punctuality || '',
        classParticipation: activeCard.payloadJson.evaluation.classParticipation || '',
        teacherRemarks: activeCard.payloadJson.evaluation.teacherRemarks || '',
        headteacherRemarks: activeCard.payloadJson.evaluation.headteacherRemarks || '',
      });
    }
  }, [activeCard]);

  const handleSaveRemarks = async () => {
    if (!activeCard) return;
    try {
      await apiFetch(`/api/results/${activeCard.studentId}/evaluation`, {
        method: 'PATCH',
        body: JSON.stringify({ termId: activeTermId, ...evalForm }),
      });
      // Re-publish snapshot if already published so PDF reflects updated remarks
      await apiFetch('/api/results/publish', {
        method: 'POST',
        body: JSON.stringify({ termId: activeTermId, classId: activeCard.classId }),
      });
      notify('success', 'Evaluation remarks saved and report card refreshed.');
      loadReports();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  if (loading) return <TableSkeleton rows={8} cols={5} />;

  if (cards.length === 0) {
    return (
      <EmptyState
        title="No published report cards for this term"
        description="Approve assessment scores and publish the term snapshot from Best Six & Rankings to generate official A4 report cards."
      />
    );
  }

  const payload: ReportCardPayload | null = activeCard?.payloadJson ?? null;
  const settings = me?.schoolSettings;

  return (
    <div className="space-y-5">
      {/* Control Toolbar */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-3">
          {me?.effectiveRole !== 'student' && me?.effectiveRole !== 'parent' && (
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2"
            >
              <option value="ALL">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={activeCard?.studentId || ''}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 min-w-[240px]"
          >
            {filteredCards.map((c) => (
              <option key={c.studentId} value={c.studentId}>
                {c.payloadJson.admissionNumber} — {c.payloadJson.studentName} (
                {c.payloadJson.className})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {payload && settings && (
            <button
              type="button"
              onClick={() => downloadStudentReportPdf(payload, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download A4 PDF</span>
            </button>
          )}

          {canEditRemarks && settings && filteredCards.length > 0 && (
            <button
              type="button"
              onClick={() =>
                downloadBulkClassReportPdf(
                  filteredCards.map((c) => c.payloadJson),
                  settings,
                  `Police_Depot_1_JHS_Bulk_Reports.pdf`
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Bulk Class PDF ({filteredCards.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Live A4 Report Card Sheet */}
      {payload && settings && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white text-slate-900 border border-slate-200 rounded-xl overflow-hidden shadow-sm">
            {/* Institutional Header */}
            <div className="bg-[#0B1F3A] text-white px-6 py-5 border-b-4 border-[#C89B3C] flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {settings.logoDataUrl ? (
                  <img
                    src={settings.logoDataUrl}
                    alt={settings.schoolName}
                    className="w-14 h-14 object-contain bg-white rounded p-1"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-14 h-14 rounded bg-[#15345E] border border-[#C89B3C]/60 flex items-center justify-center font-display font-bold text-[#D4AF37]">
                    PD1
                  </div>
                )}
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold tracking-wide">
                    {settings.schoolName}
                  </h2>
                  <p className="text-xs text-slate-300">{settings.schoolLocation}</p>
                  <p className="text-xs text-[#D4AF37] font-semibold mt-1">
                    TERMINAL ACADEMIC REPORT · {payload.academicYear} · {payload.termName.toUpperCase()}
                  </p>
                </div>
              </div>
            </div>

            {/* Student Bio Strip */}
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <p className="text-slate-500">Student Name</p>
                  <p className="font-semibold text-slate-900 text-sm">{payload.studentName}</p>
                </div>
                <div>
                  <p className="text-slate-500">Admission Number</p>
                  <p className="font-mono font-semibold text-slate-900">
                    {payload.admissionNumber}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Class & Stream</p>
                  <p className="font-semibold text-slate-900">{payload.className}</p>
                </div>
                <div>
                  <p className="text-slate-500">Gender</p>
                  <p className="font-medium text-slate-800">{payload.gender}</p>
                </div>
                <div>
                  <p className="text-slate-500">Next Term Reopening</p>
                  <p className="font-mono text-slate-800">
                    {payload.nextTermReopeningDate || 'To be announced'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Attendance</p>
                  <p className="font-mono text-slate-800">
                    {payload.attendance
                      ? `${payload.attendance.daysPresent} Present / ${payload.attendance.daysAbsent} Absent`
                      : 'Recorded'}
                  </p>
                </div>
              </div>

              {/* Subject Grades Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-[#0B1F3A] text-white">
                    <tr>
                      <th className="text-left px-3 py-2.5 font-semibold">Subject</th>
                      <th className="text-right px-3 py-2.5 font-semibold">C.A (30%)</th>
                      <th className="text-right px-3 py-2.5 font-semibold">Exam (70%)</th>
                      <th className="text-right px-3 py-2.5 font-semibold">Total</th>
                      <th className="text-center px-3 py-2.5 font-semibold">Grade</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {payload.subjects.map((sub) => (
                      <tr key={sub.subjectCode}>
                        <td className="px-3 py-2 font-medium">
                          {sub.subjectName}
                          {sub.isCore ? ' (Core)' : ''}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {sub.weightedCa.toFixed(1)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {sub.weightedExam.toFixed(1)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-bold">
                          {sub.totalScore.toFixed(1)}
                        </td>
                        <td className="px-3 py-2 text-center font-mono tabular-nums font-bold text-[#0B1F3A]">
                          {sub.gradeValue}
                        </td>
                        <td className="px-3 py-2">{sub.remarks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Dual Ranking & Best Six Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <p className="text-slate-500">Total Marks</p>
                  <p className="font-mono text-base font-bold text-slate-900">
                    {payload.totalMarks.toFixed(1)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Mean Average</p>
                  <p className="font-mono text-base font-bold text-slate-900">
                    {payload.averageMark.toFixed(1)}%
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Best Six Aggregate</p>
                  <p className="font-mono text-base font-bold text-[#0B1F3A]">
                    {payload.bestSix?.isEligible ? payload.bestSix.aggregateScore : 'Ineligible'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Class Positions</p>
                  <p className="font-mono font-semibold text-slate-900">
                    B6: {formatOrdinal(payload.ranking?.bestSixClassPosition)} · Tot:{' '}
                    {formatOrdinal(payload.ranking?.totalScoreClassPosition)}
                  </p>
                </div>
              </div>

              {payload.bestSix?.isEligible && (
                <div className="text-xs text-slate-700 bg-amber-50/60 border border-amber-200 rounded-lg p-3">
                  <span className="font-semibold">Selected Best Six Subjects: </span>
                  {[
                    ...payload.bestSix.coreSubjects.map((c) => `${c.subjectName} (${c.gradeValue})`),
                    ...payload.bestSix.bestAdditional.map(
                      (a) => `${a.subjectName} (${a.gradeValue})`
                    ),
                  ].join(' · ')}
                </div>
              )}

              {/* Remarks & Signatures */}
              <div className="border border-slate-200 rounded-lg p-4 text-xs space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <p>
                    <span className="font-semibold">Conduct:</span> {payload.evaluation.conduct}
                  </p>
                  <p>
                    <span className="font-semibold">Punctuality:</span>{' '}
                    {payload.evaluation.punctuality}
                  </p>
                  <p>
                    <span className="font-semibold">Participation:</span>{' '}
                    {payload.evaluation.classParticipation}
                  </p>
                </div>
                <p>
                  <span className="font-semibold">Class Teacher&apos;s Remarks:</span>{' '}
                  {payload.evaluation.teacherRemarks}
                </p>
                <p>
                  <span className="font-semibold">Headteacher&apos;s Remarks:</span>{' '}
                  {payload.evaluation.headteacherRemarks}
                </p>
                <div className="grid grid-cols-3 gap-4 pt-6 text-center text-[11px] text-slate-500">
                  <div className="border-t border-slate-300 pt-1">Class Teacher Signature</div>
                  <div className="border-t border-slate-300 pt-1">
                    Headteacher ({settings.headteacherName})
                  </div>
                  <div className="border border-dashed border-slate-300 py-2">
                    Official School Stamp
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel: Evaluation & Remarks Editor (Teachers / Admins) */}
          {canEditRemarks && (
            <div className="lg:col-span-4 bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit no-print">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Evaluation & Remarks Editor
              </h3>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Conduct
                  </label>
                  <input
                    value={evalForm.conduct}
                    onChange={(e) => setEvalForm({ ...evalForm, conduct: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Punctuality
                  </label>
                  <input
                    value={evalForm.punctuality}
                    onChange={(e) => setEvalForm({ ...evalForm, punctuality: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Class Participation
                  </label>
                  <input
                    value={evalForm.classParticipation}
                    onChange={(e) =>
                      setEvalForm({ ...evalForm, classParticipation: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Class Teacher&apos;s Remarks
                  </label>
                  <textarea
                    rows={3}
                    value={evalForm.teacherRemarks}
                    onChange={(e) => setEvalForm({ ...evalForm, teacherRemarks: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                {(me?.effectiveRole === 'super_admin' || me?.effectiveRole === 'school_admin') && (
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Headteacher&apos;s Remarks
                    </label>
                    <textarea
                      rows={3}
                      value={evalForm.headteacherRemarks}
                      onChange={(e) =>
                        setEvalForm({ ...evalForm, headteacherRemarks: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleSaveRemarks}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A] font-semibold"
                >
                  <Save className="w-4 h-4" />
                  <span>Save & Refresh Report Card</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
