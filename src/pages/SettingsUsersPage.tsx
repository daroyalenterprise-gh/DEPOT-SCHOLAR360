import React, { useCallback, useEffect, useState } from 'react';
import { Link2, Save, Shield, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TableSkeleton, useToast } from '../components/UiPrimitives';

export const SettingsUsersPage: React.FC = () => {
  const { me, apiFetch, refreshMe } = useAuth();
  const { notify } = useToast();

  const [tab, setTab] = useState<'school' | 'grading' | 'users' | 'audit'>('school');
  const [settings, setSettings] = useState<any>(null);
  const [scale, setScale] = useState<any>(null);
  const [boundaries, setBoundaries] = useState<any[]>([]);
  const [components, setComponents] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [parents, setParents] = useState<any[]>([]);
  const [parentLinks, setParentLinks] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [newUser, setNewUser] = useState({
    fullName: '',
    email: '',
    phone: '',
    role: 'teacher',
  });
  const [linkForm, setLinkForm] = useState({
    parentId: '',
    studentId: '',
    relationship: 'Parent/Guardian',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [setRes, gradRes, usrRes, audRes] = await Promise.all([
        apiFetch('/api/settings'),
        apiFetch('/api/grading-config'),
        apiFetch('/api/users'),
        apiFetch('/api/audit-logs'),
      ]);
      setSettings(setRes.settings);
      setScale(gradRes.scale);
      setBoundaries(gradRes.boundaries || []);
      setComponents(gradRes.components || []);
      setUsers(usrRes.users || []);
      const pList = usrRes.parents || [];
      const sList = usrRes.students || [];
      setParents(pList);
      setParentLinks(usrRes.parentLinks || []);
      setStudents(sList);
      setAuditLogs(audRes.logs || []);
      setLinkForm((prev) => ({
        parentId: prev.parentId || pList[0]?.id || '',
        studentId: prev.studentId || sList[0]?.id || '',
        relationship: prev.relationship,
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

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      notify('error', 'Upload a PNG, JPEG, or WebP school logo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSettings({ ...settings, logoDataUrl: reader.result });
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      });
      await refreshMe();
      notify('success', 'Institutional settings saved.');
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleSaveGrading = async () => {
    try {
      await apiFetch('/api/grading-config/boundaries', {
        method: 'PUT',
        body: JSON.stringify({
          scaleId: scale.id,
          boundaries,
          passMarkThreshold: scale.passMarkThreshold,
          tieBreakingPolicy: scale.tieBreakingPolicy,
        }),
      });
      await apiFetch('/api/grading-config/components', {
        method: 'PUT',
        body: JSON.stringify({ components }),
      });
      notify('success', 'Grading boundaries and assessment weights updated.');
      loadAll();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      notify('success', `User account ${newUser.email} created.`);
      setNewUser({ fullName: '', email: '', phone: '', role: 'teacher' });
      loadAll();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleUserStatus = async (u: any) => {
    const next = u.status === 'suspended' ? 'active' : 'suspended';
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      notify('info', `${u.fullName} marked as ${next}.`);
      loadAll();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleLinkParent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/parent-links', {
        method: 'POST',
        body: JSON.stringify(linkForm),
      });
      notify('success', 'Parent linked to student.');
      loadAll();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleUnlink = async (id: string) => {
    try {
      await apiFetch(`/api/parent-links/${id}`, { method: 'DELETE' });
      notify('info', 'Parent-student link removed.');
      loadAll();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  if (loading) return <TableSkeleton rows={7} cols={5} />;

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg w-fit">
        {[
          { id: 'school', label: 'School & Branding' },
          { id: 'grading', label: 'Grading & Weights' },
          { id: 'users', label: 'Users, Roles & Parents' },
          { id: 'audit', label: 'Security Audit Logs' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as any)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
              tab === item.id
                ? 'bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: School Settings & Official Logo Upload */}
      {tab === 'school' && settings && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-4">
              {settings.logoDataUrl ? (
                <img
                  src={settings.logoDataUrl}
                  alt="Official School Logo"
                  className="w-16 h-16 object-contain rounded-lg border border-slate-200 p-1 bg-white"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-16 h-16 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400">
                  No Logo
                </div>
              )}
              <div>
                <h3 className="font-display text-sm font-bold">Official School Logo</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Upload Police Depot 1 JHS official crest (PNG/JPEG/WebP). Never fabricated.
                </p>
                <label className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Logo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                School Name
              </label>
              <input
                value={settings.schoolName}
                onChange={(e) => setSettings({ ...settings, schoolName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Location
              </label>
              <input
                value={settings.schoolLocation}
                onChange={(e) => setSettings({ ...settings, schoolLocation: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Headteacher Name
              </label>
              <input
                value={settings.headteacherName}
                onChange={(e) => setSettings({ ...settings, headteacherName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Pass Mark Threshold (%)
              </label>
              <input
                type="number"
                value={settings.passMarkThreshold}
                onChange={(e) =>
                  setSettings({ ...settings, passMarkThreshold: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Report Card Template
              </label>
              <select
                value={settings.reportTemplate}
                onChange={(e) => setSettings({ ...settings, reportTemplate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="classic_royal">Classic Royal Navy & Gold</option>
                <option value="modern_institutional">Modern Institutional Clean</option>
              </select>
            </div>
            <div className="flex items-center gap-5 pt-5 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={settings.showSchoolWideRank}
                  onChange={(e) =>
                    setSettings({ ...settings, showSchoolWideRank: e.target.checked })
                  }
                />
                <span>Show School-Wide Position on Report Cards</span>
              </label>
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
          >
            <Save className="w-4 h-4" />
            <span>Save Institutional Settings</span>
          </button>
        </form>
      )}

      {/* Tab 2: Grading Boundaries & Assessment Weightings */}
      {tab === 'grading' && scale && (
        <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div>
            <h3 className="font-display text-base font-bold">
              Assessment Components & Weighting (Must total 100%)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
              {components.map((c, idx) => (
                <div
                  key={c.code}
                  className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs"
                >
                  <div className="col-span-3 font-semibold">{c.name}</div>
                  <div>
                    <span className="text-slate-500">Code</span>
                    <input
                      value={c.code}
                      onChange={(e) => {
                        const copy = [...components];
                        copy[idx] = { ...c, code: e.target.value };
                        setComponents(copy);
                      }}
                      className="w-full mt-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
                    />
                  </div>
                  <div>
                    <span className="text-slate-500">Weight (%)</span>
                    <input
                      type="number"
                      value={c.weightPercent}
                      onChange={(e) => {
                        const copy = [...components];
                        copy[idx] = { ...c, weightPercent: Number(e.target.value) };
                        setComponents(copy);
                      }}
                      className="w-full mt-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
                    />
                  </div>
                  <div>
                    <span className="text-slate-500">Max Mark</span>
                    <input
                      type="number"
                      value={c.maxMark}
                      onChange={(e) => {
                        const copy = [...components];
                        copy[idx] = { ...c, maxMark: Number(e.target.value) };
                        setComponents(copy);
                      }}
                      className="w-full mt-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h3 className="font-display text-base font-bold">
                Configurable Ghana Grading Table (1–9)
              </h3>
              <select
                value={scale.tieBreakingPolicy}
                onChange={(e) => setScale({ ...scale, tieBreakingPolicy: e.target.value })}
                className="text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 bg-slate-50 dark:bg-slate-900"
              >
                <option value="competition_lowest_aggregate">
                  Tie Policy: Competition Ranking (1, 1, 3)
                </option>
                <option value="aggregate_then_total_score">
                  Tie Policy: Aggregate then Highest Total Score
                </option>
              </select>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900">
                  <tr>
                    <th className="p-2.5 text-left">Grade</th>
                    <th className="p-2.5 text-left">Min Mark</th>
                    <th className="p-2.5 text-left">Max Mark</th>
                    <th className="p-2.5 text-left">Description</th>
                    <th className="p-2.5 text-left">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {boundaries.map((b, idx) => (
                    <tr key={b.gradeValue}>
                      <td className="p-2 font-mono font-bold">Grade {b.gradeValue}</td>
                      <td className="p-2">
                        <input
                          type="number"
                          value={b.minMark}
                          onChange={(e) => {
                            const copy = [...boundaries];
                            copy[idx] = { ...b, minMark: Number(e.target.value) };
                            setBoundaries(copy);
                          }}
                          className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          value={b.maxMark}
                          onChange={(e) => {
                            const copy = [...boundaries];
                            copy[idx] = { ...b, maxMark: Number(e.target.value) };
                            setBoundaries(copy);
                          }}
                          className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          value={b.description}
                          onChange={(e) => {
                            const copy = [...boundaries];
                            copy[idx] = { ...b, description: e.target.value };
                            setBoundaries(copy);
                          }}
                          className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          value={b.remarks}
                          onChange={(e) => {
                            const copy = [...boundaries];
                            copy[idx] = { ...b, remarks: e.target.value };
                            setBoundaries(copy);
                          }}
                          className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveGrading}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
          >
            <Save className="w-4 h-4" />
            <span>Save Grading & Assessment Policy</span>
          </button>
        </div>
      )}

      {/* Tab 3: Users, Roles & Verified Parent-Student Links */}
      {tab === 'users' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold">Create Authorized User Account</h3>
            <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
              <input
                required
                placeholder="Full Name"
                value={newUser.fullName}
                onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              <input
                required
                type="email"
                placeholder="Google Email"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              <input
                placeholder="Phone (+233...)"
                value={newUser.phone}
                onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
              />
              <select
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="teacher">Teacher</option>
                <option value="school_admin">School Administrator</option>
                <option value="parent">Parent / Guardian</option>
                <option value="student">Student</option>
                {me?.effectiveRole === 'super_admin' && (
                  <option value="super_admin">Super Administrator</option>
                )}
              </select>
              <button
                type="submit"
                className="px-4 py-2 font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
              >
                Provision Account
              </button>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900">
                  <tr>
                    <th className="text-left p-2.5">Name</th>
                    <th className="text-left p-2.5">Email</th>
                    <th className="text-left p-2.5">Role</th>
                    <th className="text-left p-2.5">Status</th>
                    <th className="text-right p-2.5">Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="p-2.5 font-medium">{u.fullName}</td>
                      <td className="p-2.5 font-mono">{u.email}</td>
                      <td className="p-2.5 uppercase font-semibold">{(u.roles || []).join(', ')}</td>
                      <td className="p-2.5 capitalize">{u.status}</td>
                      <td className="p-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleUserStatus(u)}
                          className="font-semibold text-[#0B1F3A] dark:text-[#D4AF37] hover:underline"
                        >
                          {u.status === 'suspended' ? 'Activate' : 'Suspend'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Parent-Student Link Verification */}
          <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#C89B3C]" />
              <span>Verified Parent–Student Relationships</span>
            </h3>
            <form onSubmit={handleLinkParent} className="flex flex-wrap items-center gap-3 text-xs">
              <select
                value={linkForm.parentId}
                onChange={(e) => setLinkForm({ ...linkForm, parentId: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                {parents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.email})
                  </option>
                ))}
              </select>
              <select
                value={linkForm.studentId}
                onChange={(e) => setLinkForm({ ...linkForm, studentId: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.admissionNumber} — {s.fullName}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-4 py-2 font-semibold rounded-lg bg-[#0B1F3A] text-white dark:bg-[#C89B3C] dark:text-[#0B1F3A]"
              >
                Verify & Link
              </button>
            </form>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {parentLinks.map((lnk) => {
                const par = parents.find((p) => p.id === lnk.parentId);
                const stu = students.find((s) => s.id === lnk.studentId);
                return (
                  <div key={lnk.id} className="py-2 flex items-center justify-between">
                    <span>
                      <strong>{par?.fullName}</strong> → {stu?.fullName} ({stu?.admissionNumber})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUnlink(lnk.id)}
                      className="text-rose-600 hover:text-rose-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Audit Logs */}
      {tab === 'audit' && (
        <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-base font-bold flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#C89B3C]" />
            <span>System & Academic Audit Trail</span>
          </h3>
          <div className="overflow-x-auto max-h-[520px]">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900">
                <tr>
                  <th className="text-left p-2.5">Timestamp</th>
                  <th className="text-left p-2.5">Actor</th>
                  <th className="text-left p-2.5">Role</th>
                  <th className="text-left p-2.5">Action</th>
                  <th className="text-left p-2.5">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="p-2.5 font-mono">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="p-2.5">{log.actorEmail || 'System'}</td>
                    <td className="p-2.5 uppercase">{log.actorRole || '—'}</td>
                    <td className="p-2.5 font-semibold">{log.action}</td>
                    <td className="p-2.5 font-mono text-slate-500">{log.entityType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
