import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Settings,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AppRole, useAuth } from '../context/AuthContext';

interface NavItem {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  roles: AppRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['super_admin', 'school_admin', 'teacher', 'student', 'parent'],
  },
  {
    to: '/students',
    label: 'Students',
    icon: Users,
    roles: ['super_admin', 'school_admin', 'teacher'],
  },
  {
    to: '/classes-subjects',
    label: 'Classes & Subjects',
    icon: BookOpen,
    roles: ['super_admin', 'school_admin', 'teacher'],
  },
  {
    to: '/assessments',
    label: 'Scores & Grading',
    icon: ClipboardCheck,
    roles: ['super_admin', 'school_admin', 'teacher'],
  },
  {
    to: '/best-six-rankings',
    label: 'Best Six & Rankings',
    icon: Award,
    roles: ['super_admin', 'school_admin', 'teacher'],
  },
  {
    to: '/report-cards',
    label: 'Report Cards',
    icon: FileText,
    roles: ['super_admin', 'school_admin', 'teacher', 'student', 'parent'],
  },
  {
    to: '/export-centre',
    label: 'Export Centre',
    icon: FileSpreadsheet,
    roles: ['super_admin', 'school_admin', 'teacher'],
  },
  {
    to: '/whatsapp',
    label: 'WhatsApp Delivery',
    icon: MessageSquare,
    roles: ['super_admin', 'school_admin'],
  },
  {
    to: '/attendance',
    label: 'Attendance',
    icon: UserCheck,
    roles: ['super_admin', 'school_admin', 'teacher', 'student', 'parent'],
  },
  {
    to: '/analytics',
    label: 'Analytics',
    icon: BarChart3,
    roles: ['super_admin', 'school_admin', 'teacher'],
  },
  {
    to: '/calendar',
    label: 'Academic Calendar',
    icon: Calendar,
    roles: ['super_admin', 'school_admin'],
  },
  {
    to: '/settings',
    label: 'Admin & Users',
    icon: Settings,
    roles: ['super_admin', 'school_admin'],
  },
  {
    to: '/about',
    label: 'About System',
    icon: Info,
    roles: ['super_admin', 'school_admin', 'teacher', 'student', 'parent'],
  },
];

const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: 'Super Administrator',
  school_admin: 'School Administrator',
  teacher: 'Teacher',
  student: 'Student',
  parent: 'Parent / Guardian',
};

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    me,
    activeTermId,
    setActiveTermId,
    darkMode,
    toggleDarkMode,
    previewRole,
    setPreviewRole,
    logout,
  } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  if (!me) return null;

  const isSuperAdmin = me.roles.includes('super_admin');
  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(me.effectiveRole));
  const currentPage =
    visibleNav.find((n) => n.to === location.pathname)?.label ?? 'DEPOT SCHOLAR360';

  const settings = me.schoolSettings;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1F3A] text-slate-200 select-none">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between px-4 h-16 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {settings?.logoDataUrl ? (
            <img
              src={settings.logoDataUrl}
              alt={settings.schoolName}
              className="w-8 h-8 object-contain rounded bg-white p-0.5 shrink-0"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-8 h-8 rounded bg-[#15345E] border border-[#C89B3C]/50 flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4 text-[#D4AF37]" />
            </div>
          )}
          {!collapsed && (
            <div className="min-w-0">
              <p className="font-display font-bold text-sm text-white truncate">
                DEPOT SCHOLAR360
              </p>
              <p className="text-[11px] text-[#D4AF37] truncate">{settings?.schoolName}</p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex p-1.5 rounded hover:bg-white/10 text-slate-300"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded hover:bg-white/10 text-slate-300"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#C89B3C] text-[#0B1F3A] font-semibold'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`
              }
              title={collapsed ? item.label : undefined}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Account Footer */}
      <div className="p-3 border-t border-white/10 shrink-0">
        {!collapsed && (
          <div className="mb-2.5 px-1">
            <p className="text-xs font-semibold text-white truncate">{me.fullName}</p>
            <p className="text-[11px] text-slate-400 truncate">
              {ROLE_LABELS[me.effectiveRole]}
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#091322] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 no-print ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white dark:bg-[#0E1B2E] border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {settings?.schoolName} · {me.academicYears.find((y) => y.isCurrent)?.name ?? 'Session'}
              </p>
              <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {currentPage}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Active Term Selector */}
            {me.academicTerms.length > 0 && (
              <select
                value={activeTermId}
                onChange={(e) => setActiveTermId(e.target.value)}
                aria-label="Select Academic Term"
                className="text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
              >
                {me.academicTerms.map((t) => {
                  const yr = me.academicYears.find((y) => y.id === t.academicYearId);
                  return (
                    <option key={t.id} value={t.id}>
                      {yr ? `${yr.name} — ` : ''}
                      {t.name}
                      {t.isLocked ? ' (Locked)' : ''}
                    </option>
                  );
                })}
              </select>
            )}

            {/* Super Admin Role Switcher for inspecting all 5 role dashboards */}
            {isSuperAdmin && (
              <select
                value={previewRole || 'super_admin'}
                onChange={(e) => {
                  const val = e.target.value as AppRole;
                  setPreviewRole(val === 'super_admin' ? null : val);
                }}
                aria-label="Switch Role Portal View"
                className="hidden sm:block text-xs font-medium bg-[#0B1F3A] text-white dark:bg-[#17335C] border border-[#C89B3C]/50 rounded-lg px-2.5 py-2 focus:outline-none"
              >
                <option value="super_admin">Portal: Super Admin</option>
                <option value="school_admin">Portal: School Admin</option>
                <option value="teacher">Portal: Teacher</option>
                <option value="student">Portal: Student</option>
                <option value="parent">Portal: Parent</option>
              </select>
            )}

            <button
              type="button"
              onClick={toggleDarkMode}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>

        <footer className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1B2E] text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2 no-print">
          <span>Prepared by Amponsah Dennis, MIT | D.A ROYAL XPRESS | Learn • Build • Innovate.</span>
          <span>POLICE DEPOT 1 JHS · Accra–Tesano, Ghana</span>
        </footer>
      </div>
    </div>
  );
};
