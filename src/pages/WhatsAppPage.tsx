import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TableSkeleton, useToast } from '../components/UiPrimitives';
import { normalizeGhanaPhone } from '../services/academicEngine';

export const WhatsAppPage: React.FC = () => {
  const { activeTermId, apiFetch } = useAuth();
  const { notify } = useToast();

  const [status, setStatus] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [classFilter, setClassFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeTermId) return;
    setLoading(true);
    try {
      const [stRes, stuRes, clsRes, logRes] = await Promise.all([
        apiFetch('/api/whatsapp/status'),
        apiFetch('/api/students'),
        apiFetch('/api/classes'),
        apiFetch(`/api/whatsapp/logs?termId=${encodeURIComponent(activeTermId)}`),
      ]);
      setStatus(stRes);
      setStudents(stuRes.students || []);
      setClasses(clsRes.classes || []);
      setLogs(logRes.logs || []);
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [activeTermId, apiFetch, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const visibleStudents = students.filter(
    (s) => s.status === 'active' && (classFilter === 'ALL' || s.classId === classFilter)
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllVisible = () => {
    if (selectedIds.length === visibleStudents.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleStudents.map((s) => s.id));
    }
  };

  const handleSend = async () => {
    if (selectedIds.length === 0) {
      notify('info', 'Select at least one student to dispatch.');
      return;
    }
    setSending(true);
    try {
      const res = await apiFetch('/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          studentIds: selectedIds,
          termId: activeTermId,
        }),
      });
      const deliveredCount = (res.results || []).filter(
        (r: any) => r.status === 'sent' || r.status === 'delivered'
      ).length;
      const notConfiguredCount = (res.results || []).filter(
        (r: any) => r.status === 'not_configured'
      ).length;

      if (notConfiguredCount > 0) {
        notify(
          'info',
          `Logged ${notConfiguredCount} message(s) as Not Configured because Meta WhatsApp Cloud API credentials are not set on the server.`
        );
      } else {
        notify(
          'success',
          `Dispatch processed: ${deliveredCount} sent, ${res.errors?.length || 0} skipped.`
        );
      }
      setSelectedIds([]);
      loadData();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setSending(false);
    }
  };

  const handleRetry = async (logId: string) => {
    try {
      await apiFetch(`/api/whatsapp/retry/${logId}`, { method: 'POST' });
      notify('info', 'Retry attempt recorded.');
      loadData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  if (loading) return <TableSkeleton rows={7} cols={5} />;

  return (
    <div className="space-y-6">
      {/* Integration Status Panel */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {status?.configured ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Meta WhatsApp Business Cloud API — {status?.statusLabel || 'Not configured'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {status?.configured
                ? `Connected (Phone ID: ${status.phoneNumberIdPreview}, Template: ${status.templateName}, API ${status.apiVersion}).`
                : 'Server secrets WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID are required in environment configuration to transmit live WhatsApp messages. Failed or unconfigured dispatches are never marked as delivered.'}
            </p>
          </div>
        </div>
      </div>

      {/* Recipient Selection */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setSelectedIds([]);
              }}
              className="text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2"
            >
              <option value="ALL">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={selectAllVisible}
              className="text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              {selectedIds.length === visibleStudents.length && visibleStudents.length > 0
                ? 'Clear Selection'
                : `Select All (${visibleStudents.length})`}
            </button>
          </div>

          <button
            type="button"
            disabled={sending || selectedIds.length === 0}
            onClick={handleSend}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A] disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send Report Cards ({selectedIds.length})</span>
          </button>
        </div>

        <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900">
              <tr>
                <th className="p-2.5 w-10 text-center">Select</th>
                <th className="p-2.5 text-left">Student</th>
                <th className="p-2.5 text-left">Class</th>
                <th className="p-2.5 text-left">Parent WhatsApp</th>
                <th className="p-2.5 text-left">GH Format Check</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleStudents.map((s) => {
                const phone = s.whatsappPhone || s.guardianPhone;
                const check = normalizeGhanaPhone(phone);
                return (
                  <tr key={s.id}>
                    <td className="p-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(s.id)}
                        onChange={() => toggleSelect(s.id)}
                      />
                    </td>
                    <td className="p-2.5 font-medium">{s.fullName}</td>
                    <td className="p-2.5">{s.className}</td>
                    <td className="p-2.5 font-mono">{phone || 'Missing'}</td>
                    <td className="p-2.5">
                      {check.valid ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Valid ({check.formatted})
                        </span>
                      ) : (
                        <span className="text-rose-600">Invalid</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delivery Logs */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          WhatsApp Delivery Audit Log
        </h3>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500">No WhatsApp dispatches logged for this term yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900">
                <tr>
                  <th className="text-left p-2.5">Student</th>
                  <th className="text-left p-2.5">Phone</th>
                  <th className="text-left p-2.5">Status</th>
                  <th className="text-left p-2.5">Details</th>
                  <th className="text-left p-2.5">Timestamp</th>
                  <th className="text-right p-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="p-2.5 font-medium">{l.studentName}</td>
                    <td className="p-2.5 font-mono">{l.parentPhone}</td>
                    <td className="p-2.5 font-semibold uppercase">{l.status}</td>
                    <td className="p-2.5 text-slate-500 max-w-xs truncate">
                      {l.providerMessageId || l.errorMessage || '—'}
                    </td>
                    <td className="p-2.5 font-mono">
                      {new Date(l.sentAt).toLocaleString()}
                    </td>
                    <td className="p-2.5 text-right">
                      {(l.status === 'failed' || l.status === 'not_configured') && (
                        <button
                          type="button"
                          onClick={() => handleRetry(l.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1F3A] dark:text-[#D4AF37] hover:underline"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
