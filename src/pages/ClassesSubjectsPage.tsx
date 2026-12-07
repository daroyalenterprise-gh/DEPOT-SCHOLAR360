import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TableSkeleton, useToast } from '../components/UiPrimitives';

export const ClassesSubjectsPage: React.FC = () => {
  const { me, apiFetch } = useAuth();
  const { notify } = useToast();
  const [classes, setClasses] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // New class form
  const [newClass, setNewClass] = useState({ level: 'JHS 1', stream: 'C', capacity: 45 });
  // New subject form
  const [newSubj, setNewSubj] = useState({
    code: '',
    name: '',
    isCore: false,
    isBestSixEligible: true,
  });
  // New assignment
  const [assignForm, setAssignForm] = useState({
    teacherProfileId: '',
    classId: '',
    subjectId: '',
    isClassTeacher: false,
  });

  const canManage =
    me?.effectiveRole === 'super_admin' || me?.effectiveRole === 'school_admin';

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, sRes] = await Promise.all([apiFetch('/api/classes'), apiFetch('/api/subjects')]);
      const cls = cRes.classes || [];
      const subs = sRes.subjects || [];
      const tList = sRes.teachers || [];
      setClasses(cls);
      setSubjects(subs);
      setAssignments(sRes.teacherAssignments || []);
      setTeachers(tList);
      setAssignForm((prev) => ({
        teacherProfileId: prev.teacherProfileId || tList[0]?.id || '',
        classId: prev.classId || cls[0]?.id || '',
        subjectId: prev.subjectId || subs[0]?.id || '',
        isClassTeacher: prev.isClassTeacher,
      }));
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/classes', {
        method: 'POST',
        body: JSON.stringify(newClass),
      });
      notify('success', `Class ${newClass.level}${newClass.stream.toUpperCase()} created.`);
      loadAll();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleToggleClassArchive = async (cls: any) => {
    try {
      await apiFetch(`/api/classes/${cls.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isArchived: !cls.isArchived }),
      });
      notify('success', `${cls.name} ${cls.isArchived ? 'restored' : 'archived'}.`);
      loadAll();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/subjects', {
        method: 'POST',
        body: JSON.stringify(newSubj),
      });
      notify('success', `Subject ${newSubj.name} added.`);
      setNewSubj({ code: '', name: '', isCore: false, isBestSixEligible: true });
      loadAll();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleToggleSubjectFlag = async (subj: any, field: 'isCore' | 'isBestSixEligible' | 'isActive') => {
    try {
      await apiFetch(`/api/subjects/${subj.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: !subj[field] }),
      });
      notify('success', `Updated ${subj.name}.`);
      loadAll();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleAssignTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/teacher-assignments', {
        method: 'POST',
        body: JSON.stringify(assignForm),
      });
      notify('success', 'Teacher assignment saved.');
      loadAll();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDeleteAssignment = async (id: string) => {
    try {
      await apiFetch(`/api/teacher-assignments/${id}`, { method: 'DELETE' });
      notify('info', 'Assignment removed.');
      loadAll();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  if (loading) return <TableSkeleton rows={8} cols={5} />;

  return (
    <div className="space-y-6">
      {/* Section 1: Dynamic Classes & Streams */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Institutional Classes & Streams
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Preconfigured JHS 1–3 Streams A & B, with dynamic stream expansion and class teacher assignment.
            </p>
          </div>
          {canManage && (
            <form onSubmit={handleCreateClass} className="flex flex-wrap items-center gap-2">
              <select
                value={newClass.level}
                onChange={(e) => setNewClass({ ...newClass, level: e.target.value })}
                className="text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-slate-50 dark:bg-slate-900"
              >
                <option value="JHS 1">JHS 1</option>
                <option value="JHS 2">JHS 2</option>
                <option value="JHS 3">JHS 3</option>
              </select>
              <input
                required
                maxLength={2}
                value={newClass.stream}
                onChange={(e) => setNewClass({ ...newClass, stream: e.target.value })}
                placeholder="Stream (C)"
                className="w-20 text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-slate-50 dark:bg-slate-900 uppercase"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Stream</span>
              </button>
            </form>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {classes.map((cls) => (
            <div
              key={cls.id}
              className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex items-center justify-between"
            >
              <div>
                <p className="font-display font-bold text-sm text-slate-900 dark:text-white">
                  {cls.name} {cls.isArchived ? '· Archived' : ''}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {cls.studentCount} / {cls.capacity} students · {cls.classTeacherName || 'No class teacher'}
                </p>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => handleToggleClassArchive(cls)}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
                >
                  {cls.isArchived ? 'Restore' : 'Archive'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Section 2: Subjects Configuration */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Dynamic Subject Registry & Best Six Policy
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Deactivating a subject preserves all historical assessment records safely.
            </p>
          </div>
          {canManage && (
            <form onSubmit={handleCreateSubject} className="flex flex-wrap items-center gap-2">
              <input
                required
                value={newSubj.code}
                onChange={(e) => setNewSubj({ ...newSubj, code: e.target.value })}
                placeholder="Code (e.g. ICT)"
                className="w-24 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-slate-50 dark:bg-slate-900 uppercase"
              />
              <input
                required
                value={newSubj.name}
                onChange={(e) => setNewSubj({ ...newSubj, name: e.target.value })}
                placeholder="Subject Name"
                className="w-44 text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-slate-50 dark:bg-slate-900"
              />
              <label className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={newSubj.isCore}
                  onChange={(e) => setNewSubj({ ...newSubj, isCore: e.target.checked })}
                />
                <span>Core</span>
              </label>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Subject</span>
              </button>
            </form>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="text-left px-3 py-2.5 font-medium">Code</th>
                <th className="text-left px-3 py-2.5 font-medium">Subject</th>
                <th className="text-left px-3 py-2.5 font-medium">Category</th>
                <th className="text-center px-3 py-2.5 font-medium">Core Subject</th>
                <th className="text-center px-3 py-2.5 font-medium">Best Six Eligible</th>
                <th className="text-center px-3 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {subjects.map((sub) => (
                <tr key={sub.id}>
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                    {sub.code}
                  </td>
                  <td className="px-3 py-2.5 font-medium">{sub.name}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{sub.category}</td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => handleToggleSubjectFlag(sub, 'isCore')}
                      className="text-xs font-medium underline disabled:no-underline"
                    >
                      {sub.isCore ? 'Yes (Mandatory Core)' : 'No'}
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => handleToggleSubjectFlag(sub, 'isBestSixEligible')}
                      className="text-xs font-medium underline disabled:no-underline"
                    >
                      {sub.isBestSixEligible ? 'Eligible' : 'Excluded'}
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => handleToggleSubjectFlag(sub, 'isActive')}
                      className={`text-xs font-semibold ${
                        sub.isActive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {sub.isActive ? 'Active' : 'Deactivated'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 3: Teacher-Class-Subject Assignments */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Teacher Subject Allocations
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Teachers can only enter scores for their explicitly assigned classes and subjects.
            </p>
          </div>
          {canManage && (
            <form onSubmit={handleAssignTeacher} className="flex flex-wrap items-center gap-2">
              <select
                value={assignForm.teacherProfileId}
                onChange={(e) => setAssignForm({ ...assignForm, teacherProfileId: e.target.value })}
                className="text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-slate-50 dark:bg-slate-900"
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName}
                  </option>
                ))}
              </select>
              <select
                value={assignForm.classId}
                onChange={(e) => setAssignForm({ ...assignForm, classId: e.target.value })}
                className="text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-slate-50 dark:bg-slate-900"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={assignForm.subjectId}
                onChange={(e) => setAssignForm({ ...assignForm, subjectId: e.target.value })}
                className="text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-slate-50 dark:bg-slate-900"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
              >
                Assign
              </button>
            </form>
          )}
        </div>

        <div className="max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900">
              <tr>
                <th className="text-left p-2.5">Teacher</th>
                <th className="text-left p-2.5">Class</th>
                <th className="text-left p-2.5">Subject</th>
                {canManage && <th className="text-right p-2.5">Remove</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {assignments.map((a) => {
                const cls = classes.find((c) => c.id === a.classId);
                const sub = subjects.find((s) => s.id === a.subjectId);
                return (
                  <tr key={a.id}>
                    <td className="p-2.5 font-medium">{a.teacherName}</td>
                    <td className="p-2.5">{cls?.name || '—'}</td>
                    <td className="p-2.5">{sub?.name || '—'}</td>
                    {canManage && (
                      <td className="p-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteAssignment(a.id)}
                          className="text-rose-600 hover:text-rose-700"
                          aria-label="Remove assignment"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    )}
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
