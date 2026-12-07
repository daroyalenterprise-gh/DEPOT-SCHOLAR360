import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { BarChartCard, GradeDistributionChart, TrendLineChart } from '../components/Charts';
import { StatMetricCard, TableSkeleton } from '../components/UiPrimitives';
import { formatOrdinal } from '../services/academicEngine';

export const AnalyticsPage: React.FC = () => {
  const { activeTermId, apiFetch } = useAuth();
  const [classes, setClasses] = useState<any[]>([]);
  const [classId, setClassId] = useState('ALL');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/classes')
      .then((res) => setClasses(res.classes || []))
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    if (!activeTermId) return;
    setLoading(true);
    const qs = new URLSearchParams({ termId: activeTermId });
    if (classId !== 'ALL') qs.set('classId', classId);
    apiFetch(`/api/analytics?${qs.toString()}`)
      .then((res) => setData(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [activeTermId, apiFetch, classId]);

  if (loading) return <TableSkeleton rows={8} cols={5} />;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Institutional Academic Intelligence — {data?.termName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Verified database metrics · Configurable pass benchmark {data?.passThreshold ?? 50}%
          </p>
        </div>

        <select
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatMetricCard
          label="Students in Scope"
          value={data?.scopedCount ?? 0}
          detail={`Total school population: ${data?.totalEnrolled ?? 0}`}
        />
        <StatMetricCard
          label="Overall Pass Rate"
          value={`${data?.overallPassRate ?? 0}%`}
          detail={`Scores ≥ ${data?.passThreshold ?? 50}%`}
        />
        <StatMetricCard
          label="Top Best Six Aggregate"
          value={data?.topBestSix?.[0]?.aggregateScore ?? 'N/A'}
          detail={data?.topBestSix?.[0]?.fullName || 'No eligible leader yet'}
        />
        <StatMetricCard
          label="Students Needing Support"
          value={(data?.supportNeeded || []).length}
          detail={`Mean score below ${data?.passThreshold ?? 50}%`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BarChartCard
          title="Subject Performance Comparison"
          subtitle="Mean score and pass rate by subject"
          data={(data?.subjectAnalysis || []).map((s: any) => ({
            label: s.name,
            value: s.averageScore,
            sublabel: `${s.passRate}% pass`,
          }))}
        />
        <BarChartCard
          title="Class Average Comparison"
          subtitle="Mean overall score across all active classes"
          data={(data?.classAverages || []).map((c: any) => ({
            label: c.className,
            value: c.averageScore,
          }))}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GradeDistributionChart
          title="Ghana 1–9 Grade Distribution"
          distribution={data?.gradeDistribution || []}
        />
        <TrendLineChart
          title="Term-to-Term Performance Trend"
          trends={data?.termTrends || []}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold mb-3">Best-Performing Students (Best Six)</h3>
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="text-left py-2">Rank</th>
                <th className="text-left py-2">Student</th>
                <th className="text-left py-2">Class</th>
                <th className="text-right py-2">Aggregate</th>
                <th className="text-right py-2">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(data?.topBestSix || []).map((t: any) => (
                <tr key={t.studentId}>
                  <td className="py-2 font-mono font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                    {formatOrdinal(t.schoolPosition)}
                  </td>
                  <td className="py-2 font-medium">{t.fullName}</td>
                  <td className="py-2">{t.className}</td>
                  <td className="py-2 text-right font-mono font-bold">{t.aggregateScore}</td>
                  <td className="py-2 text-right font-mono">{t.totalMarks.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold mb-3">
            Students Requiring Academic Support (Below {data?.passThreshold ?? 50}%)
          </h3>
          {(data?.supportNeeded || []).length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              All students in this scope meet or exceed the institutional pass threshold.
            </p>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2">Adm. No</th>
                  <th className="text-left py-2">Student</th>
                  <th className="text-left py-2">Class</th>
                  <th className="text-right py-2">Mean %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data?.supportNeeded || []).map((s: any) => (
                  <tr key={s.studentId}>
                    <td className="py-2 font-mono">{s.admissionNumber}</td>
                    <td className="py-2 font-medium">{s.fullName}</td>
                    <td className="py-2">{s.className}</td>
                    <td className="py-2 text-right font-mono font-bold text-rose-600">
                      {s.averageMark.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
