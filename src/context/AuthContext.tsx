import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';

export type AppRole = 'super_admin' | 'school_admin' | 'teacher' | 'student' | 'parent';

export interface AcademicYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  status: string;
}

export interface AcademicTerm {
  id: string;
  academicYearId: string;
  name: string;
  termNumber: number;
  openingDate: string | null;
  closingDate: string | null;
  examStartDate: string | null;
  examEndDate: string | null;
  scoreSubmissionDeadline: string | null;
  resultApprovalDeadline: string | null;
  publicationDate: string | null;
  nextTermReopeningDate: string | null;
  isCurrent: boolean;
  isLocked: boolean;
}

export interface SchoolSettings {
  id: string;
  schoolName: string;
  schoolLocation: string;
  motto: string;
  phone: string | null;
  email: string | null;
  logoDataUrl: string | null;
  headteacherName: string;
  reportTemplate: string;
  showBestSixOnReport: boolean;
  showSchoolWideRank: boolean;
  passMarkThreshold: number;
}

export interface MePayload {
  profileId: string;
  email: string;
  fullName: string;
  roles: AppRole[];
  effectiveRole: AppRole;
  isPreviewMode: boolean;
  status: string;
  teacherAssignments: Array<{
    id: string;
    classId: string;
    subjectId: string;
    isClassTeacher: boolean;
  }>;
  schoolSettings: SchoolSettings;
  academicYears: AcademicYear[];
  academicTerms: AcademicTerm[];
}

interface AuthContextValue {
  firebaseUser: User | null;
  me: MePayload | null;
  loading: boolean;
  authError: string | null;
  previewRole: AppRole | null;
  setPreviewRole: (role: AppRole | null) => void;
  activeTermId: string;
  setActiveTermId: (termId: string) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  apiFetch: <T = any>(url: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [me, setMe] = useState<MePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [previewRole, setPreviewRole] = useState<AppRole | null>(null);
  const [activeTermId, setActiveTermId] = useState<string>('');
  const [darkMode, setDarkMode] = useState<boolean>(false);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      return next;
    });
  }, []);

  const fetchWithToken = useCallback(
    async <T = any>(
      url: string,
      token: string,
      roleOverride: AppRole | null,
      options: RequestInit = {}
    ): Promise<T> => {
      const headers = new Headers(options.headers || {});
      headers.set('Authorization', `Bearer ${token}`);
      if (roleOverride) {
        headers.set('X-Preview-Role', roleOverride);
      }
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    []
  );

  const loadMe = useCallback(
    async (user: User, roleOverride: AppRole | null, recordLogin = false) => {
      const token = await user.getIdToken();
      setIdToken(token);
      const data = await fetchWithToken<MePayload>('/api/auth/me', token, roleOverride);
      setMe(data);
      setActiveTermId((prev) => {
        if (prev && data.academicTerms.some((t) => t.id === prev)) return prev;
        const current = data.academicTerms.find((t) => t.isCurrent) ?? data.academicTerms[0];
        return current?.id ?? '';
      });
      if (recordLogin) {
        fetchWithToken('/api/auth/login-audit', token, roleOverride, { method: 'POST' }).catch(
          () => {}
        );
      }
    },
    [fetchWithToken]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setIdToken(null);
        setMe(null);
        setLoading(false);
        return;
      }
      try {
        setAuthError(null);
        await loadMe(user, previewRole, false);
      } catch (err: any) {
        setAuthError(err.message || 'Unable to verify school account.');
        setMe(null);
      } finally {
        setLoading(false);
      }
    });
    return () => unsub();
  }, [loadMe, previewRole]);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      await loadMe(cred.user, null, true);
    } catch (err: any) {
      setAuthError(err.message || 'Sign-in cancelled or failed.');
    }
  }, [loadMe]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setMe(null);
    setIdToken(null);
    setPreviewRole(null);
  }, []);

  const refreshMe = useCallback(async () => {
    if (!firebaseUser) return;
    await loadMe(firebaseUser, previewRole, false);
  }, [firebaseUser, loadMe, previewRole]);

  const apiFetch = useCallback(
    async <T = any>(url: string, options: RequestInit = {}): Promise<T> => {
      if (!firebaseUser) {
        throw new Error('Authentication required.');
      }
      const freshToken = await firebaseUser.getIdToken();
      if (freshToken !== idToken) {
        setIdToken(freshToken);
      }
      return fetchWithToken<T>(url, freshToken, previewRole, options);
    },
    [fetchWithToken, firebaseUser, idToken, previewRole]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        me,
        loading,
        authError,
        previewRole,
        setPreviewRole,
        activeTermId,
        setActiveTermId,
        darkMode,
        toggleDarkMode,
        loginWithGoogle,
        logout,
        refreshMe,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
