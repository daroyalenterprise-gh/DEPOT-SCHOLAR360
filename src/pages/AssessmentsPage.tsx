import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, History, RotateCcw, Save, Send, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TableSkeleton, useToast } from '../components/UiPrimitives';
import {
  calculateWeightedSubjectScore,
  evaluateGrade,
} from '../services/academicEngine';
import { parseSpreadsheetFile } from '../utils/exportUtils';

export const AssessmentsPage: React.FC = () => {
  const { me, activeTermId, apiFetch } = useAuth();
  const { notify } = useToast();

  const [classes, setClasses] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [components, setComponents] = useState<any[]>([]);
  const [boundaries, setBoundaries] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [scoreGrid, setScoreGrid] = useState<Record<string, Record<string, string>>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const isAdmin =
    me?.effectiveRole === 'super_admin' || me?.effectiveRole === 'school_admin';
  const activeTerm = me?.academicTerms.find((t) => t.id === activeTermId);

  const loadMetadata = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, sRes, stuRes, gRes] = await Promise.all([
        apiFetch('/api/classes'),
        apiFetch('/api/subjects'),
        apiFetch('/api/students'),
        apiFetch('/api/grading-config'),
      ]);
      const clsList = (cRes.classes || []).filter((c: any) => !c.isArchived);
      const subList = (sRes.subjects || []).filter((s: any) => s.isActive);
      setClasses(clsList);
      setSubjects(subList);
      setStudents(stuRes.students || []);
      setComponents((gRes.components || []).filter((c: any) => c.isActive));
      setBoundaries(gRes.boundaries || []);

      if (clsList.length > 0 && !selectedClassId) setSelectedClassId(clsList[0].id);
      if (subList.length > 0 && !selectedSubjectId) setSelectedSubjectId(subList[0].id);
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, notify, selectedClassId, selectedSubjectId]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  const loadScores = useCallback(async () => {
    if (!activeTermId || !selectedClassId || !selectedSubjectId) return;
    try {
      const res = await apiFetch(
        `/api/assessments?termId=${encodeURIComponent(activeTermId)}&classId=${encodeURIComponent(selectedClassId)}&subjectId=${encodeURIComponent(selectedSubjectId)}`
      );
      const rows = res.assessments || [];
      setAssessments(rows);

      const grid: Record<string, Record<string, string>> = {};
      for (const a of rows) {
        const map: Record<string, string> = {};
        for (const [k, v] of Object.entries(a.componentScores || {})) {
          map[k] = String(v);
        }
        grid[a.studentId] = map;
      }
      setScoreGrid(grid);
    } catch (err: any) {
      setAssessments([]);
      setScoreGrid({});
      notify('error', err.message);
    }
  }, [activeTermId, apiFetch, notify, selectedClassId, selectedSubjectId]);

  useEffect(() => {
    loadScores();
  }, [loadScores]);

  const classStudents = students.filter(
    (s) => s.classId === selectedClassId && s.status === 'active'
  );

  const handleScoreChange = (studentId: string, code: string, val: string) => {
    setScoreGrid((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [code]: val,
      },
    }));
  };

  const handleSave = async (submitAction: 'draft' | 'submit') => {
    if (!activeTermId || !selectedClassId || !selectedSubjectId) return;
    setSaving(true);
    try {
      const entries = classStudents
        .map((stu) => {
          const rawMap = scoreGrid[stu.id] || {};
          const numericMap: Record<string, number> = {};
          let hasAny = false;
          for (const comp of components) {
            const val = rawMap[comp.code];
            if (val !== undefined && val !== '') {
              hasAny = true;
              numericMap[comp.code] = Number(val);
            }
          }
          return hasAny ? { studentId: stu.id, componentScores: numericMap } : null;
        })
        .filter(Boolean);

      if (entries.length === 0) {
        notify('info', 'Enter at least one student score before saving.');
        setSaving(false);
        return;
      }

      const res = await apiFetch('/api/assessments/bulk-save', {
        method: 'POST',
        body: JSON.stringify({
          termId: activeTermId,
          classId: selectedClassId,
          subjectId: selectedSubjectId,
          entries,
          submitAction,
        }),
      });

      notify(
        'success',
        `${res.saved} assessment score(s) ${submitAction === 'submit' ? 'submitted for approval' : 'saved as draft'}.`
      );
      loadScores();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    try {
      await apiFetch('/api/assessments/approve', {
        method: 'POST',
        body: JSON.stringify({
          termId: activeTermId,
          classId: selectedClassId,
          subjectId: selectedSubjectId,
        }),
      });
      notify('success', 'Subject scores approved and Best Six / Rankings recalculated.');
      loadScores();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleReopen = async () => {
    try {
      await apiFetch('/api/assessments/reopen', {
        method: 'POST',
        body: JSON.stringify({
          termId: activeTermId,
          classId: selectedClassId,
          subjectId: selectedSubjectId,
          reason: 'Reopened by administrator for score correction',
        }),
      });
      notify('info', 'Scores reopened to Draft status for revision.');
      loadScores();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleExcelScoreImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseSpreadsheetFile(file);
      const admMap = new Map(
        classStudents.map((s) => [s.admissionNumber.toUpperCase(), s.id])
      );
      let matched = 0;
      const nextGrid = { ...scoreGrid };

      for (const r of rows) {
        const adm = String(r.admissionNumber || r.admission_number || '').trim().toUpperCase();
        const studentId = admMap.get(adm);
        if (!studentId) continue;
        const map: Record<string, string> = {};
        for (const c of components) {
          if (r[c.code] !== undefined && r[c.code] !== '') {
            map[c.code] = String(r[c.code]);
          }
        }
        nextGrid[studentId] = map;
        matched++;
      }
      setScoreGrid(nextGrid);
      notify('success', `Loaded scores for ${matched} matching student(s) from spreadsheet.`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const openHistory = async () => {
    try {
      const res = await apiFetch(`/api/assessments/history?termId=${encodeURIComponent(activeTermId)}`);
      setHistory(res.history || []);
      setShowHistory(true);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  if (loading) return <TableSkeleton rows={8} cols={6} />;

  return (
    <div className="space-y-5">
      {/* Control Bar */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="text-sm font-medium bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="text-sm font-medium bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.isCore ? 'Core' : 'Additional'})
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
            <Upload className="w-3.5 h-3.5" />
            <span>Import Excel Scores</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleExcelScoreImport}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={openHistory}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <History className="w-3.5 h-3.5" />
            <span>Audit History</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving || activeTerm?.isLocked}
            onClick={() => handleSave('draft')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            disabled={saving || activeTerm?.isLocked}
            onClick={() => handleSave('submit')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A] disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Submit Scores</span>
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={handleApprove}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Approve</span>
              </button>
              <button
                type="button"
                onClick={handleReopen}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-amber-500/50 text-amber-700 dark:text-amber-400"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reopen</span>
              </button>
            </>
          )}
        </div>
      </div>

      {activeTerm?.isLocked && (
        <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
          {activeTerm.name} is currently locked. Score editing is disabled until reopened by an Administrator in Academic Calendar.
        </div>
      )}

      {/* Score Entry Table */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Adm. No</th>
                <th className="text-left px-4 py-3 font-medium">Student Name</th>
                {components.map((c) => (
                  <th key={c.code} className="text-right px-4 py-3 font-medium">
                    {c.name} ({c.weightPercent}% · Max {c.maxMark})
                  </th>
                ))}
                <th className="text-right px-4 py-3 font-medium">Total (100%)</th>
                <th className="text-center px-4 py-3 font-medium">Grade</th>
                <th className="text-left px-4 py-3 font-medium">Remarks</th>
                <th className="text-left px-4 py-3 font-medium">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {classStudents.map((stu) => {
                const existing = assessments.find((a) => a.studentId === stu.id);
                const rawMap = scoreGrid[stu.id] || {};
                const compInputs = components.map((c) => ({
                  code: c.code,
                  name: c.name,
                  weightPercent: c.weightPercent,
                  maxMark: c.maxMark,
                  isActive: c.isActive,
                }));

                let previewTotal: number | null = null;
                let previewGrade: { gradeValue: number; remarks: string } | null = null;
                try {
                  const numericMap: Record<string, number> = {};
                  let ready = true;
                  for (const c of components) {
                    const v = rawMap[c.code];
                    if (v === undefined || v === '') {
                      ready = false;
                      break;
                    }
                    numericMap[c.code] = Number(v);
                  }
                  if (ready && components.length > 0) {
                    const calc = calculateWeightedSubjectScore(numericMap, compInputs);
                    previewTotal = calc.totalScore;
                    previewGrade = evaluateGrade(calc.totalScore, boundaries);
                  }
                } catch {
                  previewTotal = null;
                }

                const isLockedRow =
                  Boolean(activeTerm?.isLocked) ||
                  (!isAdmin &&
                    (existing?.status === 'approved' || existing?.status === 'published'));

                return (
                  <tr key={stu.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-400">
                      {stu.admissionNumber}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">
                      {stu.fullName}
                    </td>
                    {components.map((c) => (
                      <td key={c.code} className="px-4 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          max={c.maxMark}
                          step="0.5"
                          disabled={isLockedRow}
                          value={rawMap[c.code] ?? ''}
                          onChange={(e) => handleScoreChange(stu.id, c.code, e.target.value)}
                          className="w-20 text-right font-mono tabular-nums px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C89B3C] disabled:opacity-50"
                        />
                      </td>
                    ))}
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold">
                      {previewTotal !== null ? previewTotal.toFixed(1) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono tabular-nums font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                      {previewGrade ? previewGrade.gradeValue : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                      {previewGrade ? previewGrade.remarks : 'Pending'}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium capitalize text-slate-600 dark:text-slate-300">
                      {existing?.status || 'unentered'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit History Drawer */}
      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Score Modification Audit Trail</h3>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">No score edits recorded for this term.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {history.map((h) => (
                  <div key={h.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{h.reason}</p>
                      <p className="text-slate-500 font-mono">
                        {new Date(h.changedAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="font-mono text-right">
                      <span>{h.previousTotal ?? 'New'}</span> →{' '}
                      <span className="font-bold">{h.newTotal}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
