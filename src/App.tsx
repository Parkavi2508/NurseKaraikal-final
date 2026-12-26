import React, { useState, useEffect, useCallback } from 'react';
import { AuthUser, SafetyModule, SessionResult, Language } from './types/clinical';
import { CLINICAL_MODULES } from './data/clinicalData';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { ModuleList } from './components/ModuleList';
import { QuizSimulator } from './components/QuizSimulator';
import { ToolsSandbox } from './components/ToolsSandbox';
import { EmergencyPEPGuide } from './components/EmergencyPEPGuide';
import { Dashboard } from './components/Dashboard';
import { StudentPortalLayout } from './components/StudentPortalLayout';
import { StudentProfileView } from './components/StudentProfileView';
import { FeedbackSection } from './components/FeedbackSection';
import { AdminPortalLayout } from './components/AdminPortalLayout';
import { SupabaseAuthForm } from './components/SupabaseAuthForm';
import { CertificateModal } from './components/CertificateModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { sound } from './utils/audio';
import { getAccessToken, getAuthHeaders } from './utils/supabaseClient';
import { ShieldCheck, AlertCircle } from 'lucide-react';

function normalizePath(rawPath: string): string {
  if (!rawPath || rawPath === '/') return '/';
  const cleaned = rawPath.split('?')[0].split('#')[0].replace(/\/+$/, '');
  return cleaned || '/';
}

function getSafeQuizNextPath(search: string): string | null {
  try {
    const params = new URLSearchParams(search);
    const next = params.get('next');
    if (!next) return null;
    const match = next.match(/^\/student\/quiz\/([a-z0-9_-]+)$/i);
    if (!match) return null;
    const moduleExists = CLINICAL_MODULES.some(m => m.id === match[1]);
    return moduleExists ? `/student/quiz/${match[1]}` : null;
  } catch {
    return null;
  }
}

const AppContent: React.FC = () => {
  const {
    user,
    isAuthenticated,
    isAdmin,
    isPasswordRecovery,
    recoveryLinkError,
    loading: authLoading,
    refreshAuth,
    clearPasswordRecovery,
    clearRecoveryLinkError,
    signOut,
  } = useAuth();
  const modules: SafetyModule[] = CLINICAL_MODULES;

  const [currentPath, setCurrentPath] = useState<string>(() => normalizePath(window.location.pathname));
  const [currentSearch, setCurrentSearch] = useState<string>(() => window.location.search);

  const [sessions, setSessions] = useState<SessionResult[]>([]);

  const [certificateSession, setCertificateSession] = useState<SessionResult | null>(null);
  const [lang, setLang] = useState<Language>('en');
  const [audioEnabled, setAudioEnabled] = useState(true);

  const navigate = useCallback((rawTarget: string, options?: { replace?: boolean }) => {
    const qIndex = rawTarget.indexOf('?');
    const pathPart = qIndex >= 0 ? rawTarget.slice(0, qIndex) : rawTarget;
    const searchPart = qIndex >= 0 ? rawTarget.slice(qIndex) : '';
    const normPath = normalizePath(pathPart);
    const fullUrl = `${normPath}${searchPart}`;

    if (options?.replace) {
      window.history.replaceState({}, '', fullUrl);
    } else if (`${window.location.pathname}${window.location.search}` !== fullUrl) {
      window.history.pushState({}, '', fullUrl);
    }

    setCurrentPath(normPath);
    setCurrentSearch(searchPart);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Browser back/forward support
  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(normalizePath(window.location.pathname));
      setCurrentSearch(window.location.search);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Fetch owner-scoped student sessions whenever authenticated state changes
  const fetchSessions = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        setSessions([]);
        return;
      }
      const headers = await getAuthHeaders();
      const res = await fetch('/api/sessions', { headers, cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && Array.isArray(data.data)) {
        setSessions(data.data);
      } else if (res.status === 401 || res.status === 403) {
        setSessions([]);
      }
    } catch {
      // Leave sessions empty on transient error
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchSessions();
    } else {
      setSessions([]);
      setCertificateSession(null);
    }
  }, [isAuthenticated, user?.id, fetchSessions]);

  // Route classification
  const isAdminRoute = currentPath === '/admin' || currentPath.startsWith('/admin/');
  const isStudentProtectedRoute =
    currentPath === '/student/dashboard' ||
    currentPath === '/student/history' ||
    currentPath === '/student/certificates' ||
    currentPath === '/student/profile' ||
    currentPath.startsWith('/student/quiz/');
  const isResetPasswordRoute = currentPath === '/reset-password';
  const isFeedbackRoute = currentPath === '/feedback' || currentPath === '/student/feedback';
  const practiceMatch = currentPath.match(/^\/practice\/([a-z0-9_-]+)$/i);
  const studentQuizMatch = currentPath.match(/^\/student\/quiz\/([a-z0-9_-]+)$/i);

  // Enforce strict redirects after auth finishes resolving
  useEffect(() => {
    if (authLoading) return;

    // Preserve active authenticated recovery sessions until password update succeeds,
    // without trapping unauthenticated users from browsing public pages.
    if (isPasswordRecovery && isAuthenticated) {
      if (currentPath !== '/reset-password' && currentPath !== '/login') {
        navigate('/reset-password', { replace: true });
      }
      return;
    }

    if (isAdminRoute) {
      if (!isAuthenticated) {
        navigate('/login', { replace: true });
      } else if (!isAdmin) {
        navigate('/student/dashboard', { replace: true });
      }
      return;
    }

    if (isStudentProtectedRoute && !isAuthenticated) {
      const nextParam = studentQuizMatch ? `?next=${encodeURIComponent(currentPath)}` : '';
      navigate(`/login${nextParam}`, { replace: true });
      return;
    }

    if ((currentPath === '/login' || (isResetPasswordRoute && !recoveryLinkError)) && isAuthenticated) {
      if (isAdmin) {
        navigate('/admin/dashboard', { replace: true });
      } else {
        const nextQuiz = getSafeQuizNextPath(currentSearch);
        navigate(nextQuiz || '/student/dashboard', { replace: true });
      }
    }
  }, [authLoading, isPasswordRecovery, recoveryLinkError, isAdminRoute, isStudentProtectedRoute, isResetPasswordRoute, isAuthenticated, isAdmin, currentPath, currentSearch, navigate, studentQuizMatch]);

  // Persisted-only Header metrics (unique question coverage capped at 45; Marks preserves persisted marks meaning)
  const catalogModuleMap = new Map(modules.map(m => [m.id, m.questions.length]));
  const totalCatalogQuestions = modules.reduce((acc, m) => acc + m.questions.length, 0);
  const completedModuleIds = new Set(
    sessions.map(s => s.moduleId).filter(id => catalogModuleMap.has(id))
  );
  const uniqueCoveredQuestions = Math.min(
    totalCatalogQuestions,
    Array.from(completedModuleIds).reduce((acc, id) => acc + (catalogModuleMap.get(id) || 0), 0)
  );
  const totalMarks = sessions.reduce((acc, s) => acc + s.score, 0);
  const progressPercent =
    totalCatalogQuestions > 0
      ? Math.min(100, Math.round((uniqueCoveredQuestions / totalCatalogQuestions) * 100))
      : 0;

  const handleSessionCompleted = (newSession: SessionResult) => {
    setSessions(prev => [newSession, ...prev.filter(s => s.id !== newSession.id)]);
  };

  const handleSignOut = async () => {
    try {
      localStorage.removeItem('nursesafe_user_name');
      localStorage.removeItem('nursesafe_user_age');
    } catch {
      // Ignore storage errors
    }
    setCertificateSession(null);
    await signOut();
    setSessions([]);
    navigate('/');
  };

  const handleAdminUnauthorized = useCallback(async () => {
    const refreshed = await refreshAuth();
    if (!refreshed) {
      navigate('/login', { replace: true });
    } else if (!refreshed.isAdmin) {
      navigate('/student/dashboard', { replace: true });
    }
  }, [refreshAuth, navigate]);

  const handleAuthenticated = (verifiedUser: AuthUser) => {
    if (verifiedUser.isAdmin) {
      navigate('/admin/dashboard', { replace: true });
      return;
    }
    const nextQuiz = getSafeQuizNextPath(currentSearch);
    navigate(nextQuiz || '/student/dashboard', { replace: true });
  };

  const handleToggleAudio = () => {
    const nextState = !audioEnabled;
    setAudioEnabled(nextState);
    sound.enabled = nextState;
    if (nextState) {
      sound.playSuccess();
    }
  };

  const handleStartPracticeModule = (mod: SafetyModule) => {
    sound.playClick();
    navigate(`/practice/${mod.id}`);
  };

  const handleStartGradedModule = (mod: SafetyModule) => {
    sound.playClick();
    if (isAuthenticated) {
      navigate(`/student/quiz/${mod.id}`);
    } else {
      navigate(`/login?next=${encodeURIComponent(`/student/quiz/${mod.id}`)}`);
    }
  };

  const renderVerifyingState = () => (
    <div className="max-w-md mx-auto px-4 py-24 text-center space-y-3">
      <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center mx-auto animate-pulse">
        <ShieldCheck className="w-6 h-6" />
      </div>
      <p className="text-sm font-medium text-slate-600">
        {lang === 'en' ? 'Verifying session permissions...' : 'அமர்வு அனுமதிகள் சரிபார்க்கப்படுகின்றன...'}
      </p>
    </div>
  );

  const renderMainContent = () => {
    // 1. STRICT ADMIN PORTAL GUARD — zero admin markup ever rendered unless server-verified admin
    if (isAdminRoute) {
      if (authLoading || !isAuthenticated || !isAdmin) {
        return renderVerifyingState();
      }
      return (
        <AdminPortalLayout
          currentPath={currentPath}
          onNavigate={path => navigate(path)}
          onSignOut={handleSignOut}
          onUnauthorized={handleAdminUnauthorized}
          userEmail={user?.email || null}
          lang={lang}
        />
      );
    }

    // 2. Public home
    if (currentPath === '/') {
      return (
        <div className="space-y-12 sm:space-y-16">
          <HeroSection
            lang={lang}
            moduleCount={modules.length}
            totalQuestions={totalCatalogQuestions}
            onExploreModules={() => navigate('/modules')}
            onLaunchSimulators={() => navigate('/tools')}
            onOpenPEP={() => navigate('/pep')}
          />

          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <ModuleList
              modules={modules}
              lang={lang}
              isAuthenticated={isAuthenticated}
              onStartModule={handleStartPracticeModule}
              onStartGradedModule={handleStartGradedModule}
            />
          </div>
        </div>
      );
    }

    // 3. Public modules catalogue
    if (currentPath === '/modules') {
      return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <ModuleList
            modules={modules}
            lang={lang}
            isAuthenticated={isAuthenticated}
            onStartModule={handleStartPracticeModule}
            onStartGradedModule={handleStartGradedModule}
          />
        </div>
      );
    }

    // 4. Public practice quiz (no login, never saves scores/history/certificates)
    if (practiceMatch) {
      const mod = modules.find(m => m.id === practiceMatch[1]);
      if (!mod) {
        return (
          <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-amber-600 mx-auto" />
            <h1 className="text-xl font-extrabold text-slate-900">
              {lang === 'en' ? 'Module Not Found' : 'பயிற்சி தொகுதி கிடைக்கவில்லை'}
            </h1>
            <button
              type="button"
              onClick={() => navigate('/modules')}
              className="px-4 py-2 rounded-xl bg-sky-900 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
            >
              {lang === 'en' ? 'Browse All Modules' : 'அனைத்து தொகுதிகளையும் காண்க'}
            </button>
          </div>
        );
      }
      return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
          <QuizSimulator
            key={`practice-${mod.id}`}
            module={mod}
            lang={lang}
            practiceMode={true}
            practiceCtaLabel={
              isAuthenticated
                ? lang === 'en'
                  ? 'Take graded quiz to save score & earn certificate'
                  : 'மதிப்பெண் & சான்றிதழுக்காக மதிப்பிடப்பட்ட தேர்வெழுதுக'
                : undefined
            }
            onSignInToSave={() =>
              navigate(
                isAuthenticated
                  ? `/student/quiz/${mod.id}`
                  : `/login?next=${encodeURIComponent(`/student/quiz/${mod.id}`)}`
              )
            }
            onExit={() => navigate('/modules')}
            onSessionCompleted={handleSessionCompleted}
            onViewCertificate={sess => setCertificateSession(sess)}
          />
        </div>
      );
    }

    // 5. Public tools & PEP guide
    if (currentPath === '/tools') {
      return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <ToolsSandbox lang={lang} />
        </div>
      );
    }

    if (currentPath === '/pep') {
      return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <EmergencyPEPGuide lang={lang} />
        </div>
      );
    }

    // 6. PUBLIC anonymous feedback — BOTH /feedback and /student/feedback require NO login!
    if (isFeedbackRoute) {
      return (
        <div className="py-6">
          <FeedbackSection lang={lang} />
        </div>
      );
    }

    const handleCancelAuthFlow = async () => {
      clearRecoveryLinkError();
      if (isAuthenticated && isPasswordRecovery) {
        setCertificateSession(null);
        await signOut();
      } else {
        clearPasswordRecovery();
      }
      navigate('/');
    };

    // 7. Password reset / recovery route
    if (isResetPasswordRoute) {
      if (authLoading || (isAuthenticated && !isPasswordRecovery && !recoveryLinkError)) {
        return renderVerifyingState();
      }
      return (
        <div className="max-w-xl mx-auto px-4 py-12 sm:py-16">
          <SupabaseAuthForm
            lang={lang}
            initialMode="reset"
            onAuthenticated={handleAuthenticated}
            onCancel={handleCancelAuthFlow}
          />
        </div>
      );
    }

    // 8. Unified login page
    if (currentPath === '/login') {
      if (authLoading || (isAuthenticated && !isPasswordRecovery)) {
        return renderVerifyingState();
      }
      const nextQuiz = getSafeQuizNextPath(currentSearch);
      const redirectNotice = nextQuiz
        ? lang === 'en'
          ? 'Sign in with your student account to take the graded quiz, save your verified score, and earn a certificate.'
          : 'மதிப்பிடப்பட்ட தேர்வெழுத, மதிப்பெண்ணைச் சேமிக்க, சான்றிதழ் பெற உங்கள் மாணவர் கணக்கில் உள்நுழையவும்.'
        : null;

      return (
        <div className="max-w-xl mx-auto px-4 py-12 sm:py-16">
          <SupabaseAuthForm
            lang={lang}
            initialMode={isPasswordRecovery ? 'reset' : 'signin'}
            redirectNotice={redirectNotice}
            onAuthenticated={handleAuthenticated}
            onCancel={handleCancelAuthFlow}
          />
        </div>
      );
    }

    // 8. Protected Student Portal routes
    if (isStudentProtectedRoute) {
      if (authLoading || !isAuthenticated || !user) {
        return renderVerifyingState();
      }

      if (studentQuizMatch) {
        const mod = modules.find(m => m.id === studentQuizMatch[1]);
        if (!mod) {
          return (
            <StudentPortalLayout
              currentPath={currentPath}
              onNavigate={path => navigate(path)}
              onSignOut={handleSignOut}
              userEmail={user.email}
              lang={lang}
            >
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4">
                <AlertCircle className="w-10 h-10 text-amber-600 mx-auto" />
                <h1 className="text-xl font-extrabold text-slate-900">
                  {lang === 'en' ? 'Module Not Found' : 'பயிற்சி தொகுதி கிடைக்கவில்லை'}
                </h1>
                <button
                  type="button"
                  onClick={() => navigate('/modules')}
                  className="px-4 py-2 rounded-xl bg-sky-900 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
                >
                  {lang === 'en' ? 'Back to Modules' : 'தொகுதிகளுக்குத் திரும்பு'}
                </button>
              </div>
            </StudentPortalLayout>
          );
        }
        return (
          <StudentPortalLayout
            currentPath={currentPath}
            onNavigate={path => navigate(path)}
            onSignOut={handleSignOut}
            userEmail={user.email}
            lang={lang}
          >
            <QuizSimulator
              key={`graded-${mod.id}`}
              module={mod}
              lang={lang}
              practiceMode={false}
              authenticatedEmail={user.email}
              onRefreshSessions={fetchSessions}
              onExit={() => navigate('/student/dashboard')}
              onSessionCompleted={handleSessionCompleted}
              onViewCertificate={sess => setCertificateSession(sess)}
            />
          </StudentPortalLayout>
        );
      }

      if (currentPath === '/student/profile') {
        return (
          <StudentPortalLayout
            currentPath={currentPath}
            onNavigate={path => navigate(path)}
            onSignOut={handleSignOut}
            userEmail={user.email}
            lang={lang}
          >
            <StudentProfileView user={user} sessions={sessions} lang={lang} />
          </StudentPortalLayout>
        );
      }

      const viewMode =
        currentPath === '/student/history'
          ? 'history'
          : currentPath === '/student/certificates'
          ? 'certificates'
          : 'overview';

      return (
        <StudentPortalLayout
          currentPath={currentPath}
          onNavigate={path => navigate(path)}
          onSignOut={handleSignOut}
          userEmail={user.email}
          lang={lang}
        >
          <Dashboard
            sessions={sessions}
            modules={modules}
            lang={lang}
            viewMode={viewMode}
            onViewCertificate={sess => setCertificateSession(sess)}
            onRefreshSessions={fetchSessions}
            onStartModule={handleStartGradedModule}
          />
        </StudentPortalLayout>
      );
    }

    // 9. Public bilingual 404
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
          <AlertCircle className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900">
          {lang === 'en' ? 'Page Not Found' : 'பக்கம் கிடைக்கவில்லை'}
        </h1>
        <p className="text-xs text-slate-500 leading-relaxed">
          {lang === 'en'
            ? 'The page you are looking for does not exist or may have moved.'
            : 'நீங்கள் தேடும் பக்கம் இல்லை அல்லது மாற்றப்பட்டிருக்கலாம்.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 rounded-xl bg-sky-900 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
        >
          {lang === 'en' ? 'Return Home' : 'முகப்புக்குத் திரும்பு'}
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 selection:bg-sky-200">
      <Header
        currentPath={currentPath}
        onNavigate={path => navigate(path)}
        isAuthenticated={isAuthenticated}
        isAdmin={isAdmin}
        authLoading={authLoading}
        onSignOut={handleSignOut}
        lang={lang}
        onToggleLang={newLang => setLang(newLang)}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        totalMarks={totalMarks}
        progressPercent={progressPercent}
      />

      <main className="flex-1 pb-12">{renderMainContent()}</main>

      <CertificateModal
        session={certificateSession}
        lang={lang}
        onClose={() => setCertificateSession(null)}
      />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
