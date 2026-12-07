import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Plus, Unlock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TableSkeleton, useToast } from '../components/UiPrimitives';

export const AcademicCalendarPage: React.FC = () => {
  const { apiFetch, refreshMe } = useAuth();
  const { notify } = useToast();

  const [years, setYears] = useState<any[]>([]);
  const [terms, setTerms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newYear, setNewYear] = useState({
    name: '2026/2027',
    startDate: '2026-09-07',
    endDate: '2027-07-23',
    setCurrent: false,
  });

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/academic/calendar');
      setYears(res.years || []);
      setTerms(res.terms || []);
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, notify]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/academic/years', {
        method: 'POST',
        body: JSON.stringify(newYear),
      });
      notify('success', `Academic year ${newYear.name} and 3 terms created.`);
      await refreshMe();
      loadCalendar();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleUpdateTerm = async (termId: string, patch: Record<string, any>) => {
    try {
      await apiFetch(`/api/academic/terms/${termId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      notify('success', 'Term calendar updated.');
      await refreshMe();
      loadCalendar();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  if (loading) return <TableSkeleton rows={6} cols={5} />;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Academic Years & Sessions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Create future academic sessions without overwriting historical results.
            </p>
          </div>
          <form onSubmit={handleCreateYear} className="flex flex-wrap items-center gap-2">
            <input
              required
              value={newYear.name}
              onChange={(e) => setNewYear({ ...newYear, name: e.target.value })}
              placeholder="2026/2027"
              className="w-28 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-slate-50 dark:bg-slate-900"
            />
            <input
              type="date"
              required
              value={newYear.startDate}
              onChange={(e) => setNewYear({ ...newYear, startDate: e.target.value })}
              className="text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-slate-50 dark:bg-slate-900"
            />
            <input
              type="date"
              required
              value={newYear.endDate}
              onChange={(e) => setNewYear({ ...newYear, endDate: e.target.value })}
              className="text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 bg-slate-50 dark:bg-slate-900"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Year</span>
            </button>
          </form>
        </div>

        <div className="space-y-4">
          {years.map((yr) => {
            const yrTerms = terms.filter((t) => t.academicYearId === yr.id);
            return (
              <div
                key={yr.id}
                className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm">
                    Academic Year {yr.name} ({yr.startDate} to {yr.endDate})
                  </h3>
                  {yr.isCurrent && (
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      Current Session
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  {yrTerms.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {t.name}
                        </span>
                        <span
                          className={
                            t.isLocked
                              ? 'text-rose-600 font-semibold'
                              : t.isCurrent
                                ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                : 'text-slate-500'
                          }
                        >
                          {t.isLocked ? 'Locked' : t.isCurrent ? 'Active Term' : 'Scheduled'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <span className="text-slate-500 block">Opening</span>
                          <input
                            type="date"
                            defaultValue={t.openingDate || ''}
                            onBlur={(e) =>
                              handleUpdateTerm(t.id, { openingDate: e.target.value })
                            }
                            className="w-full mt-0.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                          />
                        </div>
                        <div>
                          <span className="text-slate-500 block">Closing</span>
                          <input
                            type="date"
                            defaultValue={t.closingDate || ''}
                            onBlur={(e) =>
                              handleUpdateTerm(t.id, { closingDate: e.target.value })
                            }
                            className="w-full mt-0.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                          />
                        </div>
                        <div>
                          <span className="text-slate-500 block">Score Deadline</span>
                          <input
                            type="date"
                            defaultValue={t.scoreSubmissionDeadline || ''}
                            onBlur={(e) =>
                              handleUpdateTerm(t.id, { scoreSubmissionDeadline: e.target.value })
                            }
                            className="w-full mt-0.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                          />
                        </div>
                        <div>
                          <span className="text-slate-500 block">Next Reopening</span>
                          <input
                            type="date"
                            defaultValue={t.nextTermReopeningDate || ''}
                            onBlur={(e) =>
                              handleUpdateTerm(t.id, { nextTermReopeningDate: e.target.value })
                            }
                            className="w-full mt-0.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                        {!t.isCurrent && (
                          <button
                            type="button"
                            onClick={() => handleUpdateTerm(t.id, { isCurrent: true })}
                            className="font-semibold text-[#0B1F3A] dark:text-[#D4AF37] hover:underline"
                          >
                            Set Current Term
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleUpdateTerm(t.id, { isLocked: !t.isLocked })}
                          className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 hover:underline ml-auto"
                        >
                          {t.isLocked ? (
                            <>
                              <Unlock className="w-3 h-3" />
                              <span>Reopen Term</span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3" />
                              <span>Lock Term</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
