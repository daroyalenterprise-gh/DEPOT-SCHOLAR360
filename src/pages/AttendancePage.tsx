import React, { useCallback, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TableSkeleton, useToast } from '../components/UiPrimitives';

export const AttendancePage: React.FC = () => {
  const { me, activeTermId, apiFetch } = useAuth();
  const { notify } = useToast();

  const [classes, setClasses] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedDate, setSelectedDate] = useState('2026-03-20');
  const [dailyMap, setDailyMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const canMark =
    me?.effectiveRole === 'super_admin' ||
    me?.effectiveRole === 'school_admin' ||
    me?.effectiveRole === 'teacher';

  const loadData = useCallback(async () => {
    if (!activeTermId) return;
    setLoading(true);
    try {
      const [cRes, sRes, aRes] = await Promise.all([
        apiFetch('/api/classes'),
        apiFetch('/api/students'),
        apiFetch(`/api/attendance?termId=${encodeURIComponent(activeTermId)}`),
      ]);
      const cls = cRes.classes || [];
      setClasses(cls);
      setStudents(sRes.students || []);
      setRecords(aRes.records || []);
      if (cls.length > 0 && !selectedClassId) {
        setSelectedClassId(cls[0].id);
      }
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [activeTermId, apiFetch, notify, selectedClassId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const scopedStudents = students.filter((s) =>
    canMark ? s.classId === selectedClassId && s.status === 'active' : true
  );

  useEffect(() => {
    const map: Record<string, string> = {};
    for (const s of scopedStudents) {
      const rec = records.find(
        (r) => r.studentId === s.id && r.attendanceDate === selectedDate
      );
      map[s.id] = rec?.status || 'present';
    }
    setDailyMap(map);
  }, [records, selectedDate, selectedClassId, students.length]);

  const handleSaveAttendance = async () => {
    setSaving(true);
    try {
      const entries = scopedStudents.map((s) => ({
        studentId: s.id,
        status: dailyMap[s.id] || 'present',
      }));
      await apiFetch('/api/attendance/bulk', {
        method: 'POST',
        body: JSON.stringify({
          classId: selectedClassId,
          termId: activeTermId,
          attendanceDate: selectedDate,
          entries,
        }),
      });
      notify('success', `Attendance saved for ${selectedDate}.`);
      loadData();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <TableSkeleton rows={7} cols={6} />;

  return (
    <div className="space-y-6">
      {canMark && (
        <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 font-mono"
              />
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAttendance}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Daily Roll'}</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900 text-xs text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5">Adm. No</th>
                  <th className="text-left px-4 py-2.5">Student Name</th>
                  <th className="text-left px-4 py-2.5">Daily Status ({selectedDate})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {scopedStudents.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{s.admissionNumber}</td>
                    <td className="px-4 py-2.5 font-medium">{s.fullName}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {(['present', 'absent', 'late', 'excused'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setDailyMap({ ...dailyMap, [s.id]: st })}
                            className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                              dailyMap[s.id] === st
                                ? st === 'absent'
                                  ? 'bg-rose-600 text-white'
                                  : st === 'late'
                                    ? 'bg-amber-600 text-white'
                                    : st === 'excused'
                                      ? 'bg-slate-600 text-white'
                                      : 'bg-emerald-700 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Term Attendance Summary */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Term Attendance Summary & Percentages
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500">
              <tr>
                <th className="text-left px-3 py-2.5">Adm. No</th>
                <th className="text-left px-3 py-2.5">Student</th>
                <th className="text-left px-3 py-2.5">Class</th>
                <th className="text-right px-3 py-2.5">Present</th>
                <th className="text-right px-3 py-2.5">Late</th>
                <th className="text-right px-3 py-2.5">Absent</th>
                <th className="text-right px-3 py-2.5">Excused</th>
                <th className="text-right px-3 py-2.5">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {scopedStudents.map((s) => {
                const stuRecs = records.filter((r) => r.studentId === s.id);
                const present = stuRecs.filter((r) => r.status === 'present').length;
                const late = stuRecs.filter((r) => r.status === 'late').length;
                const absent = stuRecs.filter((r) => r.status === 'absent').length;
                const excused = stuRecs.filter((r) => r.status === 'excused').length;
                const pct =
                  stuRecs.length > 0
                    ? (((present + late) / stuRecs.length) * 100).toFixed(1)
                    : '0.0';
                return (
                  <tr key={s.id}>
                    <td className="px-3 py-2.5 font-mono">{s.admissionNumber}</td>
                    <td className="px-3 py-2.5 font-medium">{s.fullName}</td>
                    <td className="px-3 py-2.5">{s.className}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{present}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{late}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-rose-600">{absent}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{excused}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold">{pct}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
