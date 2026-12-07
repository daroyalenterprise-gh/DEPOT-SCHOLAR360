import React, { useEffect, useState } from 'react';
import { ShieldCheck, GraduationCap, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface PublicSchool {
  schoolName: string;
  schoolLocation: string;
  motto: string;
  logoDataUrl: string | null;
}

export const LoginView: React.FC = () => {
  const { loginWithGoogle, authError, darkMode, toggleDarkMode } = useAuth();
  const [school, setSchool] = useState<PublicSchool>({
    schoolName: 'POLICE DEPOT 1 JHS',
    schoolLocation: 'Accra–Tesano, Greater Accra, Ghana',
    motto: 'Discipline, Knowledge & Excellence',
    logoDataUrl: null,
  });
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    fetch('/api/public/school')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.schoolName) setSchool(data);
      })
      .catch(() => {});
  }, []);

  const handleSignIn = async () => {
    setSigningIn(true);
    await loginWithGoogle();
    setSigningIn(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#091322] text-slate-900 dark:text-slate-100">
      <header className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1B2E]">
        <div className="flex items-center gap-3">
          {school.logoDataUrl ? (
            <img
              src={school.logoDataUrl}
              alt={`${school.schoolName} official logo`}
              className="w-9 h-9 object-contain rounded-md"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-9 h-9 rounded-md bg-[#0B1F3A] text-[#D4AF37] font-display font-bold text-sm flex items-center justify-center border border-[#C89B3C]/40">
              PD1
            </div>
          )}
          <span className="font-display font-bold text-base tracking-tight text-[#0B1F3A] dark:text-white whitespace-nowrap">
            DEPOT SCHOLAR360
          </span>
        </div>

        <button
          type="button"
          onClick={toggleDarkMode}
          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          aria-label="Toggle color theme"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          {/* Left Institutional Identity */}
          <div className="lg:col-span-7 bg-[#0B1F3A] text-white p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-4 mb-6">
                {school.logoDataUrl ? (
                  <img
                    src={school.logoDataUrl}
                    alt={`${school.schoolName} official crest`}
                    className="w-16 h-16 object-contain rounded-lg bg-white p-1"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-lg bg-[#142F54] border border-[#C89B3C]/50 flex items-center justify-center">
                    <GraduationCap className="w-7 h-7 text-[#D4AF37]" />
                  </div>
                )}
                <div>
                  <p className="text-xs font-medium text-[#D4AF37] tracking-wide">
                    {school.schoolLocation}
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                    {school.schoolName}
                  </h1>
                </div>
              </div>

              <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-100 leading-snug text-balance">
                Smart Assessment. Accurate Results. Better Education.
              </h2>
              <p className="text-sm text-slate-300 mt-3 leading-relaxed max-w-xl">
                Official school academic management, Ghana JHS 1–9 grading, Best Six intelligence,
                dual ranking engine, A4 report card generation, attendance, and parent communication
                portal.
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-slate-300">
              <div>
                <p className="font-semibold text-white">Best Six Intelligence</p>
                <p className="mt-0.5 text-slate-400">4 Core + Best 2 Electives with tie policy</p>
              </div>
              <div>
                <p className="font-semibold text-white">Dual Ranking Engine</p>
                <p className="mt-0.5 text-slate-400">Separate Aggregate & Total Score ranks</p>
              </div>
              <div>
                <p className="font-semibold text-white">Act 843 Governance</p>
                <p className="mt-0.5 text-slate-400">Role-based access & full audit logs</p>
              </div>
            </div>
          </div>

          {/* Right Sign-In Card */}
          <div className="lg:col-span-5 p-8 sm:p-10 flex flex-col justify-center">
            <div className="flex items-center gap-2 text-xs font-medium text-[#0B1F3A] dark:text-[#D4AF37] mb-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Authorized Institutional Access</span>
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Sign in to DEPOT SCHOLAR360
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5">
              Access your Super Administrator, School Administrator, Teacher, Student, or Parent
              portal with your verified Google account.
            </p>

            {authError && (
              <div className="mt-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              className="mt-6 w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-[#0B1F3A] hover:bg-[#14335C] dark:bg-[#C89B3C] dark:hover:bg-[#D4AF37] text-white dark:text-[#0B1F3A] font-semibold text-sm transition-colors disabled:opacity-60"
            >
              <span>{signingIn ? 'Verifying session...' : 'Continue with Google'}</span>
            </button>

            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
              <p className="font-medium text-slate-700 dark:text-slate-300">
                Protected Role Portals
              </p>
              <p>
                Super Admin · School Admin · Subject & Class Teachers · Students · Verified
                Parents/Guardians
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1B2E] text-center text-xs text-slate-500 dark:text-slate-400">
        Prepared by Amponsah Dennis, MIT | D.A ROYAL XPRESS | Learn • Build • Innovate.
      </footer>
    </div>
  );
};
