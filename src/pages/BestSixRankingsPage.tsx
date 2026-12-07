import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Eye, RefreshCw, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ConfirmDialog, TableSkeleton, useToast } from '../components/UiPrimitives';
import { formatOrdinal } from '../services/academicEngine';

export const BestSixRankingsPage: React.FC = () => {
  const { me, activeTermId, apiFetch } = useAuth();
  const { notify } = useToast();

  const [results, setResults] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [classFilter, setClassFilter] = useState('ALL');
  const [rankingTab, setRankingTab] = useState<'best_six' | 'total_score'>('best_six');
  const [inspectRow, setInspectRow] = useState<any>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const isAdmin =
    me?.effectiveRole === 'super_admin' || me?.effectiveRole === 'school_admin';

  const loadData = useCallback(async () => {
    if (!activeTermId) return;
    setLoading(true);
    try {
      const [rRes, cRes] = await Promise.all([
        apiFetch(`/api/results?termId=${encodeURIComponent(activeTermId)}`),
        apiFetch('/api/classes'),
      ]);
      setResults(rRes.results || []);
      setClasses(cRes.classes || []);
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [activeTermId, apiFetch, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRecalculate = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/results/recalculate', {
        method: 'POST',
        body: JSON.stringify({ termId: activeTermId }),
      });
      notify(
        'success',
        `Recalculated Best Six & Dual Rankings for ${res.studentsProcessed} students.`
      );
      loadData();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleApproveAndPublish = async () => {
    setConfirmPublish(false);
    setBusy(true);
    try {
      await apiFetch('/api/assessments/approve', {
        method: 'POST',
        body: JSON.stringify({
          termId: activeTermId,
          classId: classFilter === 'ALL' ? undefined : classFilter,
        }),
      });
      const pub = await apiFetch('/api/results/publish', {
        method: 'POST',
        body: JSON.stringify({
          termId: activeTermId,
          classId: classFilter === 'ALL' ? undefined : classFilter,
        }),
      });
      notify('success', `Approved and published ${pub.publishedCount} official report cards.`);
      loadData();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setBusy(false);
    }
  };

  const scoped = results.filter((r) =>
    classFilter === 'ALL' ? true : r.student.classId === classFilter
  );

  const sortedRows = [...scoped].sort((a, b) => {
    if (rankingTab === 'best_six') {
      const aggA = a.bestSix?.isEligible ? a.bestSix.aggregateScore : 999;
      const aggB = b.bestSix?.isEligible ? b.bestSix.aggregateScore : 999;
      if (aggA !== aggB) return aggA - aggB;
      return (b.result?.totalMarks ?? 0) - (a.result?.totalMarks ?? 0);
    }
    return (b.result?.totalMarks ?? 0) - (a.result?.totalMarks ?? 0);
  });

  if (loading) return <TableSkeleton rows={8} cols={7} />;

  return (
    <div className="space-y-5">
      {/* Toolbar & Mode Switch */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
            <button
              type="button"
              onClick={() => setRankingTab('best_six')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                rankingTab === 'best_six'
                  ? 'bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Best Six Aggregate Ranking
            </button>
            <button
              type="button"
              onClick={() => setRankingTab('total_score')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                rankingTab === 'total_score'
                  ? 'bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Total Score Ranking
            </button>
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2"
          >
            <option value="ALL">All School Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleRecalculate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Recalculate Snapshot</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmPublish(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Approve & Publish Reports</span>
            </button>
          </div>
        )}
      </div>

      {/* Explanatory Banner */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#C89B3C] shrink-0" />
          <span>
            {rankingTab === 'best_six'
              ? 'Best Six Ranking ranks eligible students by lowest numerical aggregate (4 Core + 2 Best Additional Subjects). Competition ranking (1, 1, 3) applies on ties.'
              : 'Total Score Ranking sums all valid subject marks per student and ranks highest total first.'}
          </span>
        </div>
        <span className="font-mono text-slate-500">{scoped.length} students in view</span>
      </div>

      {/* Ranking Table */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Class Pos</th>
                <th className="text-left px-4 py-3 font-medium">School Pos</th>
                <th className="text-left px-4 py-3 font-medium">Student</th>
                <th className="text-left px-4 py-3 font-medium">Class</th>
                <th className="text-right px-4 py-3 font-medium">Best Six Agg.</th>
                <th className="text-right px-4 py-3 font-medium">Total Marks</th>
                <th className="text-right px-4 py-3 font-medium">Average</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Breakdown</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedRows.map((row) => {
                const classPos =
                  rankingTab === 'best_six'
                    ? row.ranking?.bestSixClassPosition
                    : row.ranking?.totalScoreClassPosition;
                const schoolPos =
                  rankingTab === 'best_six'
                    ? row.ranking?.bestSixSchoolPosition
                    : row.ranking?.totalScoreSchoolPosition;

                return (
                  <tr
                    key={row.student.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3 font-mono tabular-nums font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                      {formatOrdinal(classPos)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatOrdinal(schoolPos)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">
                        {row.student.fullName}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {row.student.admissionNumber}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {row.student.className}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">
                      {row.bestSix?.isEligible ? (
                        row.bestSix.aggregateScore
                      ) : (
                        <span className="text-rose-600 text-xs font-sans">Ineligible</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {(row.result?.totalMarks ?? 0).toFixed(1)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {(row.result?.averageMark ?? 0).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-xs capitalize">
                      <span
                        className={
                          row.result?.status === 'published'
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {row.result?.status || 'pending'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setInspectRow(row)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1F3A] dark:text-[#D4AF37] hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect 6</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Best Six Breakdown Inspector Modal */}
      {inspectRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono text-[#0B1F3A] dark:text-[#D4AF37]">
                  {inspectRow.student.admissionNumber} · {inspectRow.student.className}
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Best Six Intelligence Breakdown — {inspectRow.student.fullName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="text-xs font-semibold text-slate-500"
              >
                Close
              </button>
            </div>

            {!inspectRow.bestSix?.isEligible ? (
              <div className="p-4 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                <p className="font-semibold">Best Six Aggregate Not Awarded</p>
                <p className="mt-1">{inspectRow.bestSix?.ineligibleReason}</p>
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-[#0B1F3A] text-white flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#D4AF37]">Official Best Six Aggregate</p>
                  <p className="text-2xl font-mono font-bold mt-0.5">
                    Aggregate {inspectRow.bestSix.aggregateScore}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p>
                    Best Six Class Rank:{' '}
                    <span className="font-mono font-bold">
                      {formatOrdinal(inspectRow.ranking?.bestSixClassPosition)}
                    </span>
                  </p>
                  <p className="mt-1">
                    Total Score Class Rank:{' '}
                    <span className="font-mono font-bold">
                      {formatOrdinal(inspectRow.ranking?.totalScoreClassPosition)}
                    </span>
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-4 text-xs">
              <div>
                <h4 className="font-semibold text-slate-900 dark:text-white mb-2">
                  Selected Core Subjects (Mandatory 4)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(inspectRow.bestSix?.coreSubjectsJson || []).map((s: any) => (
                    <div
                      key={s.subjectId}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                    >
                      <span className="font-medium flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        {s.subjectName}
                      </span>
                      <span className="font-mono font-bold">
                        {s.totalScore.toFixed(1)}% · G{s.gradeValue}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 dark:text-white mb-2">
                  Selected Best 2 Additional Subjects
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(inspectRow.bestSix?.bestAdditionalJson || []).map((s: any) => (
                    <div
                      key={s.subjectId}
                      className="p-2.5 rounded-lg border border-[#C89B3C]/50 bg-[#C89B3C]/5 flex items-center justify-between"
                    >
                      <span className="font-medium">{s.subjectName}</span>
                      <span className="font-mono font-bold">
                        {s.totalScore.toFixed(1)}% · G{s.gradeValue}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 dark:text-white mb-2">
                  Excluded Additional Subjects
                </h4>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {(inspectRow.bestSix?.excludedSubjectsJson || []).map((s: any) => (
                    <div
                      key={s.subjectId}
                      className="px-3 py-2 flex items-center justify-between text-slate-500"
                    >
                      <span>
                        {s.subjectName} ({s.reason})
                      </span>
                      <span className="font-mono">
                        {s.totalScore.toFixed(1)}% · G{s.gradeValue}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmPublish}
        title="Approve & Publish Official Report Cards?"
        description="This approves all submitted scores in scope, computes the locked Best Six & Dual Ranking snapshot, and publishes A4 report cards to the Student and Parent portals."
        confirmLabel="Approve & Publish"
        onConfirm={handleApproveAndPublish}
        onCancel={() => setConfirmPublish(false)}
      />
    </div>
  );
};
