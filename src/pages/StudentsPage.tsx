import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  History,
  Plus,
  Printer,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { EmptyState, TableSkeleton, useToast } from '../components/UiPrimitives';
import { downloadTabularPdf, parseSpreadsheetFile } from '../utils/exportUtils';

export const StudentsPage: React.FC = () => {
  const { me, apiFetch } = useAuth();
  const { notify } = useToast();
  const [students, setStudents] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('active');

  // Registration Modal
  const [showRegister, setShowRegister] = useState(false);
  const [form, setForm] = useState({
    admissionNumber: '',
    fullName: '',
    gender: 'Male',
    dateOfBirth: '',
    classId: '',
    guardianName: '',
    whatsappPhone: '',
    guardianEmail: '',
    residentialAddress: '',
  });
  const [submitting, setSubmitting] = useState(false);

  // Bulk Import Modal
  const [showImport, setShowImport] = useState(false);
  const [importPreview, setImportPreview] = useState<any>(null);
  const [duplicateStrategy, setDuplicateStrategy] = useState<'skip' | 'overwrite'>('skip');

  // Student Profile / History / Transfer Drawer
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [historyData, setHistoryData] = useState<any>(null);
  const [transferClassId, setTransferClassId] = useState('');
  const [transferReason, setTransferReason] = useState('');

  const canManage =
    me?.effectiveRole === 'super_admin' || me?.effectiveRole === 'school_admin';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, cRes] = await Promise.all([
        apiFetch('/api/students'),
        apiFetch('/api/classes'),
      ]);
      setStudents(sRes.students || []);
      const clsList = cRes.classes || [];
      setClasses(clsList);
      if (clsList.length > 0 && !form.classId) {
        setForm((f) => ({ ...f, classId: clsList[0].id }));
      }
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, form.classId, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/students', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      notify('success', `Student ${form.fullName} registered.`);
      setShowRegister(false);
      setForm({
        admissionNumber: '',
        fullName: '',
        gender: 'Male',
        dateOfBirth: '',
        classId: classes[0]?.id || '',
        guardianName: '',
        whatsappPhone: '',
        guardianEmail: '',
        residentialAddress: '',
      });
      loadData();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseSpreadsheetFile(file);
      const preview = await apiFetch('/api/students/bulk-import', {
        method: 'POST',
        body: JSON.stringify({ rows, mode: 'validate' }),
      });
      setImportPreview(preview);
    } catch (err: any) {
      notify('error', err.message || 'Could not parse spreadsheet.');
    }
  };

  const handleCommitImport = async () => {
    if (!importPreview?.rows) return;
    try {
      const res = await apiFetch('/api/students/bulk-import', {
        method: 'POST',
        body: JSON.stringify({
          rows: importPreview.rows,
          mode: 'commit',
          duplicateStrategy,
        }),
      });
      notify(
        'success',
        `Import complete: ${res.imported} added, ${res.updated} updated, ${res.skipped} skipped.`
      );
      setShowImport(false);
      setImportPreview(null);
      loadData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const openStudentProfile = async (stu: any) => {
    setSelectedStudent(stu);
    setTransferClassId(stu.classId);
    setTransferReason('');
    try {
      const hist = await apiFetch(`/api/students/${stu.id}/history`);
      setHistoryData(hist);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleTransfer = async () => {
    if (!selectedStudent || !transferClassId || transferClassId === selectedStudent.classId) return;
    try {
      await apiFetch(`/api/students/${selectedStudent.id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({ toClassId: transferClassId, reason: transferReason }),
      });
      notify('success', `${selectedStudent.fullName} transferred successfully.`);
      setSelectedStudent(null);
      loadData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleArchiveToggle = async (stu: any) => {
    const nextStatus = stu.status === 'archived' ? 'active' : 'archived';
    try {
      await apiFetch(`/api/students/${stu.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      notify('success', `Student record marked as ${nextStatus}.`);
      setSelectedStudent(null);
      loadData();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const filtered = students.filter((s) => {
    if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
    if (classFilter !== 'ALL' && s.classId !== classFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q) ||
        (s.guardianName || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handlePrintRegister = () => {
    downloadTabularPdf({
      title: 'Official Student Register',
      subtitle: `${classFilter === 'ALL' ? 'All Classes' : classes.find((c) => c.id === classFilter)?.name || ''} · ${filtered.length} Students`,
      headers: ['Adm. No', 'Full Name', 'Gender', 'Class', 'Guardian', 'WhatsApp Phone', 'Status'],
      rows: filtered.map((s) => [
        s.admissionNumber,
        s.fullName,
        s.gender,
        s.className,
        s.guardianName || '-',
        s.whatsappPhone || s.guardianPhone || '-',
        s.status,
      ]),
      filename: 'Police_Depot_1_JHS_Student_Register.pdf',
      landscape: true,
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, admission number, guardian..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
            />
          </div>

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

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2"
          >
            <option value="active">Active Students</option>
            <option value="archived">Archived</option>
            <option value="ALL">All Statuses</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrintRegister}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Register</span>
          </button>

          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setShowImport(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Bulk Import</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRegister(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A] hover:opacity-95 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Register Student</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={8} cols={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching students found"
          description="Adjust your search filter or register a new student into Police Depot 1 JHS."
          actionLabel={canManage ? 'Register Student' : undefined}
          onAction={canManage ? () => setShowRegister(true) : undefined}
        />
      ) : (
        <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Admission No</th>
                  <th className="text-left px-4 py-3 font-medium">Student Name</th>
                  <th className="text-left px-4 py-3 font-medium">Gender</th>
                  <th className="text-left px-4 py-3 font-medium">Class</th>
                  <th className="text-left px-4 py-3 font-medium">Parent / Guardian</th>
                  <th className="text-left px-4 py-3 font-medium">WhatsApp</th>
                  <th className="text-right px-4 py-3 font-medium">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((stu) => (
                  <tr key={stu.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                      {stu.admissionNumber}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {stu.fullName}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{stu.gender}</td>
                    <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200">
                      {stu.className}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {stu.guardianName || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {stu.whatsappPhone || stu.guardianPhone || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openStudentProfile(stu)}
                        className="text-xs font-semibold text-[#0B1F3A] dark:text-[#D4AF37] hover:underline"
                      >
                        View & History
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Individual Registration Modal */}
      {showRegister && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleRegister}
            className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Register New Student
              </h3>
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Admission Number *
                </label>
                <input
                  required
                  value={form.admissionNumber}
                  onChange={(e) => setForm({ ...form, admissionNumber: e.target.value })}
                  placeholder="PD1-25-099"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Class & Stream *
                </label>
                <select
                  required
                  value={form.classId}
                  onChange={(e) => setForm({ ...form, classId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="e.g. Kofi Mensah"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Gender *
                </label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Parent / Guardian Name
                </label>
                <input
                  value={form.guardianName}
                  onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  WhatsApp Telephone (Ghana)
                </label>
                <input
                  value={form.whatsappPhone}
                  onChange={(e) => setForm({ ...form, whatsappPhone: e.target.value })}
                  placeholder="+23324XXXXXXX or 024XXXXXXX"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Guardian Email
                </label>
                <input
                  type="email"
                  value={form.guardianEmail}
                  onChange={(e) => setForm({ ...form, guardianEmail: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Residential Address
                </label>
                <input
                  value={form.residentialAddress}
                  onChange={(e) => setForm({ ...form, residentialAddress: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-100 dark:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
              >
                {submitting ? 'Saving...' : 'Save Student'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Excel/CSV Import Modal */}
      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl max-w-3xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Bulk Student Import (Excel / CSV)
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowImport(false);
                  setImportPreview(null);
                }}
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              Include columns: <code className="font-mono">admissionNumber</code>,{' '}
              <code className="font-mono">fullName</code>, <code className="font-mono">gender</code>
              , <code className="font-mono">className</code> (e.g. JHS 1A),{' '}
              <code className="font-mono">guardianName</code>,{' '}
              <code className="font-mono">whatsappPhone</code>.
            </p>

            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportFile}
              className="block w-full text-sm text-slate-600 dark:text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#0B1F3A] file:text-white"
            />

            {importPreview && (
              <div className="space-y-4">
                <div className="grid grid-cols-4 gap-3 text-center text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <p className="text-slate-500">Total Rows</p>
                    <p className="font-mono text-base font-bold">{importPreview.summary.total}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                    <p className="text-emerald-700 dark:text-emerald-400">Valid New</p>
                    <p className="font-mono text-base font-bold">{importPreview.summary.validCount}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                    <p className="text-amber-700 dark:text-amber-400">Duplicates</p>
                    <p className="font-mono text-base font-bold">
                      {importPreview.summary.duplicateCount}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                    <p className="text-rose-700 dark:text-rose-400">Errors</p>
                    <p className="font-mono text-base font-bold">{importPreview.summary.errorCount}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <span className="font-medium">Duplicate Admission Numbers Policy:</span>
                  <select
                    value={duplicateStrategy}
                    onChange={(e) => setDuplicateStrategy(e.target.value as 'skip' | 'overwrite')}
                    className="border border-slate-200 dark:border-slate-700 rounded px-2 py-1 bg-white dark:bg-slate-900"
                  >
                    <option value="skip">Skip existing records</option>
                    <option value="overwrite">Update existing student details</option>
                  </select>
                </div>

                <div className="max-h-60 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900">
                      <tr>
                        <th className="text-left p-2">#</th>
                        <th className="text-left p-2">Adm. No</th>
                        <th className="text-left p-2">Name</th>
                        <th className="text-left p-2">Class</th>
                        <th className="text-left p-2">Status & Validation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {importPreview.rows.map((r: any) => (
                        <tr key={r.rowIndex}>
                          <td className="p-2 font-mono">{r.rowIndex}</td>
                          <td className="p-2 font-mono">{r.admissionNumber}</td>
                          <td className="p-2">{r.fullName}</td>
                          <td className="p-2">{r.className}</td>
                          <td className="p-2">
                            {r.status === 'valid' && (
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                Ready
                              </span>
                            )}
                            {r.status === 'duplicate' && (
                              <span className="text-amber-700 dark:text-amber-400 font-medium">
                                Duplicate admission number
                              </span>
                            )}
                            {r.status === 'error' && (
                              <span className="text-rose-700 dark:text-rose-400 font-medium">
                                {r.issues.join('; ')}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setImportPreview(null)}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={handleCommitImport}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
                  >
                    Confirm Import
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Student Profile, Transfer & Academic History Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono text-[#0B1F3A] dark:text-[#D4AF37]">
                  {selectedStudent.admissionNumber} · {selectedStudent.className}
                </p>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {selectedStudent.fullName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50 dark:bg-slate-900/60 p-4 rounded-lg border border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-slate-500">Gender</p>
                <p className="font-medium mt-0.5">{selectedStudent.gender}</p>
              </div>
              <div>
                <p className="text-slate-500">Date of Birth</p>
                <p className="font-mono mt-0.5">{selectedStudent.dateOfBirth || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500">Status</p>
                <p className="font-medium capitalize mt-0.5">{selectedStudent.status}</p>
              </div>
              <div>
                <p className="text-slate-500">Guardian</p>
                <p className="font-medium mt-0.5">{selectedStudent.guardianName || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500">WhatsApp Phone</p>
                <p className="font-mono mt-0.5">
                  {selectedStudent.whatsappPhone || selectedStudent.guardianPhone || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Address</p>
                <p className="font-medium mt-0.5 truncate">
                  {selectedStudent.residentialAddress || '—'}
                </p>
              </div>
            </div>

            {canManage && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
                <p className="text-xs font-semibold flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Class Transfer & Record Status</span>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={transferClassId}
                    onChange={(e) => setTransferClassId(e.target.value)}
                    className="text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-900"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    placeholder="Transfer note..."
                    className="text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-900 flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleTransfer}
                    disabled={transferClassId === selectedStudent.classId}
                    className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white disabled:opacity-40"
                  >
                    Transfer
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchiveToggle(selectedStudent)}
                    className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700"
                  >
                    {selectedStudent.status === 'archived' ? 'Restore' : 'Archive'}
                  </button>
                </div>
              </div>
            )}

            {/* Academic History */}
            <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
              <p className="text-xs font-semibold flex items-center gap-1.5 text-slate-800 dark:text-slate-200 mb-3">
                <History className="w-3.5 h-3.5" />
                <span>Historical Term Performance</span>
              </p>
              {historyData?.termResults?.length > 0 ? (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900">
                    <tr>
                      <th className="text-left p-2">Term</th>
                      <th className="text-right p-2">Total Marks</th>
                      <th className="text-right p-2">Average</th>
                      <th className="text-right p-2">Best Six Agg.</th>
                      <th className="text-right p-2">Class Pos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {historyData.termResults.map((tr: any) => {
                      const termObj = historyData.terms?.find((t: any) => t.id === tr.termId);
                      const b6 = historyData.bestSixResults?.find(
                        (b: any) => b.termId === tr.termId
                      );
                      const rk = historyData.rankings?.find((r: any) => r.termId === tr.termId);
                      return (
                        <tr key={tr.id}>
                          <td className="p-2 font-medium">{termObj?.name || 'Term'}</td>
                          <td className="p-2 text-right font-mono">{tr.totalMarks.toFixed(1)}</td>
                          <td className="p-2 text-right font-mono">{tr.averageMark.toFixed(1)}%</td>
                          <td className="p-2 text-right font-mono font-bold">
                            {b6?.isEligible ? b6.aggregateScore : 'N/A'}
                          </td>
                          <td className="p-2 text-right font-mono">
                            {rk?.bestSixClassPosition ?? '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <p className="text-xs text-slate-500">No historical term snapshots yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
