import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, FileText, GraduationCap, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BarChartCard, GradeDistributionChart, TrendLineChart } from '../components/Charts';
import { StatMetricCard, TableSkeleton } from '../components/UiPrimitives';
import { formatOrdinal } from '../services/academicEngine';

export const DashboardPage: React.FC = () => {
  const { me, activeTermId, apiFetch } = useAuth();
  const [analytics, setAnalytics] = useState<any>(null);
  const [classes, setClasses] = useState<any[]>([]);
  const [studentResults, setStudentResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeTermId || !me) return;
    setLoading(true);
    Promise.all([
      apiFetch(`/api/analytics?termId=${encodeURIComponent(activeTermId)}`),
      apiFetch('/api/classes'),
      apiFetch(`/api/results?termId=${encodeURIComponent(activeTermId)}`),
    ])
      .then(([ana, cls, res]) => {
        setAnalytics(ana);
        setClasses(cls.classes || []);
        setStudentResults(res.results || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [activeTermId, apiFetch, me]);

  if (!me) return null;

  const role = me.effectiveRole;
  const activeTerm = me.academicTerms.find((t) => t.id === activeTermId);
  const activeYear = me.academicYears.find((y) => y.id === activeTerm?.academicYearId);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse"
            />
          ))}
        </div>
        <TableSkeleton rows={6} cols={5} />
      </div>
    );
  }

  // Student or Parent Executive Dashboard
  if (role === 'student' || role === 'parent') {
    return (
      <div className="space-y-6">
        <div className="bg-[#0B1F3A] text-white rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#D4AF37] font-medium">
              {role === 'parent' ? 'Parent & Guardian Portal' : 'Student Academic Portal'} ·{' '}
              {activeYear?.name} · {activeTerm?.name}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold mt-1">
              Welcome, {me.fullName}
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              {role === 'parent'
                ? 'Review verified linked children, published terminal reports, Best Six aggregates, and attendance.'
                : 'Access your published results, Best Six breakdown, class rankings, and A4 report cards.'}
            </p>
          </div>
          <Link
            to="/report-cards"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C89B3C] text-[#0B1F3A] font-semibold text-sm hover:bg-[#D4AF37] transition-colors shrink-0"
          >
            <FileText className="w-4 h-4" />
            <span>View Report Cards</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {studentResults.length === 0 ? (
            <div className="md:col-span-2 bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                No published results available for {activeTerm?.name} yet.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Results appear automatically once approved and published by the School Administration.
              </p>
            </div>
          ) : (
            studentResults.map((row) => (
              <div
                key={row.student.id}
                className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                      {row.student.fullName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {row.student.admissionNumber} · {row.student.className}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Published
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Best Six Agg.</p>
                    <p className="text-lg font-mono font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                      {row.bestSix?.isEligible ? row.bestSix.aggregateScore : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Class Pos (B6)</p>
                    <p className="text-lg font-mono font-bold text-slate-900 dark:text-white">
                      {formatOrdinal(row.ranking?.bestSixClassPosition)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Average</p>
                    <p className="text-lg font-mono font-bold text-slate-900 dark:text-white">
                      {row.result?.averageMark?.toFixed(1) ?? '0.0'}%
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <Link
                    to="/report-cards"
                    className="font-medium text-[#0B1F3A] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1"
                  >
                    <span>Open Full A4 Report</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to="/attendance"
                    className="font-medium text-slate-600 dark:text-slate-300 hover:underline"
                  >
                    View Attendance
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // Super Admin, School Admin, and Teacher Dashboard
  const isTeacher = role === 'teacher';
  const eligibleBestSixCount = studentResults.filter((r) => r.bestSix?.isEligible).length;

  return (
    <div className="space-y-6">
      {/* Executive Header Strip */}
      <div className="bg-[#0B1F3A] text-white rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D4AF37]">
            {me.schoolSettings?.schoolName} · {me.schoolSettings?.schoolLocation}
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-bold mt-1">
            {role === 'super_admin'
              ? 'Super Administrator Command Centre'
              : role === 'school_admin'
                ? 'School Administration & Academic Operations'
                : 'Teacher Assessment & Class Workspace'}
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            {activeYear?.name} · {activeTerm?.name} · Pass Threshold{' '}
            <span className="font-mono">{analytics?.passThreshold ?? 50}%</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/assessments"
            className="px-4 py-2 rounded-lg bg-[#C89B3C] text-[#0B1F3A] text-xs font-semibold hover:bg-[#D4AF37] transition-colors whitespace-nowrap"
          >
            Enter / Review Scores
          </Link>
          {!isTeacher && (
            <Link
              to="/best-six-rankings"
              className="px-4 py-2 rounded-lg bg-white/10 text-white text-xs font-semibold hover:bg-white/20 transition-colors whitespace-nowrap"
            >
              Best Six & Rankings
            </Link>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatMetricCard
          label="Active Enrolled Students"
          value={analytics?.totalEnrolled ?? 0}
          detail={`Across ${classes.filter((c) => !c.isArchived).length} active classes`}
        />
        <StatMetricCard
          label="Overall Term Pass Rate"
          value={`${analytics?.overallPassRate ?? 0}%`}
          detail={`Benchmark ≥ ${analytics?.passThreshold ?? 50}%`}
        />
        <StatMetricCard
          label="Best Six Eligible"
          value={eligibleBestSixCount}
          detail={`Out of ${studentResults.length} visible students`}
        />
        <StatMetricCard
          label="Term Status"
          value={activeTerm?.isLocked ? 'Locked' : 'Open'}
          detail={
            activeTerm?.nextTermReopeningDate
              ? `Next reopen: ${activeTerm.nextTermReopeningDate}`
              : 'Academic calendar active'
          }
        />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BarChartCard
          title="Subject Average Performance"
          subtitle={`Mean score per subject · ${activeTerm?.name ?? ''}`}
          data={(analytics?.subjectAnalysis ?? []).map((s: any) => ({
            label: `${s.name}${s.isCore ? ' (Core)' : ''}`,
            value: s.averageScore,
            sublabel: `${s.passRate}% pass`,
          }))}
        />

        <GradeDistributionChart
          title="Ghana JHS 1–9 Grade Distribution"
          distribution={analytics?.gradeDistribution ?? []}
        />
      </div>

      {/* Class Overview + Top Best Six Performers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Institutional Class Structure
            </h3>
            <Link
              to="/classes-subjects"
              className="text-xs font-medium text-[#0B1F3A] dark:text-[#D4AF37] hover:underline"
            >
              Manage Classes
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {classes.map((cls) => (
              <div key={cls.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{cls.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {cls.classTeacherName || 'Unassigned teacher'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white">
                    {cls.studentCount} / {cls.capacity}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Students</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Top Best Six Aggregate Leaders
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Lowest numerical aggregate across 4 Core + 2 Best Additional subjects
              </p>
            </div>
            <Link
              to="/best-six-rankings"
              className="text-xs font-medium text-[#0B1F3A] dark:text-[#D4AF37] hover:underline"
            >
              Full Rankings
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="text-left py-2 font-medium">Pos</th>
                  <th className="text-left py-2 font-medium">Student</th>
                  <th className="text-left py-2 font-medium">Class</th>
                  <th className="text-right py-2 font-medium">Aggregate</th>
                  <th className="text-right py-2 font-medium">Total Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(analytics?.topBestSix ?? []).map((row: any) => (
                  <tr key={row.studentId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 font-mono tabular-nums font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                      {formatOrdinal(row.schoolPosition)}
                    </td>
                    <td className="py-2.5">
                      <p className="font-medium text-slate-900 dark:text-white">{row.fullName}</p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {row.admissionNumber}
                      </p>
                    </td>
                    <td className="py-2.5 text-slate-600 dark:text-slate-300">{row.className}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                      {row.aggregateScore}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {row.totalMarks.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Term-to-Term Trend + Quick Access */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <TrendLineChart
            title="Academic Progression Across Terms"
            trends={analytics?.termTrends ?? []}
          />
        </div>
        <div className="lg:col-span-5 bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Academic Operations Shortcuts
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link
                to="/students"
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#C89B3C] transition-colors flex items-center gap-3"
              >
                <Users className="w-4 h-4 text-[#0B1F3A] dark:text-[#D4AF37]" />
                <span className="text-xs font-semibold">Student Register</span>
              </Link>
              <Link
                to="/classes-subjects"
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#C89B3C] transition-colors flex items-center gap-3"
              >
                <BookOpen className="w-4 h-4 text-[#0B1F3A] dark:text-[#D4AF37]" />
                <span className="text-xs font-semibold">Subjects & Staff</span>
              </Link>
              <Link
                to="/report-cards"
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#C89B3C] transition-colors flex items-center gap-3"
              >
                <FileText className="w-4 h-4 text-[#0B1F3A] dark:text-[#D4AF37]" />
                <span className="text-xs font-semibold">A4 Report Cards</span>
              </Link>
              <Link
                to="/export-centre"
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#C89B3C] transition-colors flex items-center gap-3"
              >
                <GraduationCap className="w-4 h-4 text-[#0B1F3A] dark:text-[#D4AF37]" />
                <span className="text-xs font-semibold">Export Centre</span>
              </Link>
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-4">
            All metrics reflect verified PostgreSQL records for Police Depot 1 JHS.
          </p>
        </div>
      </div>
    </div>
  );
};
