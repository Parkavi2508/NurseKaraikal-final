import React from 'react';
import { Language } from '../types/clinical';
import { Volume2, VolumeX, ShieldAlert, LogIn, LogOut, LayoutDashboard, ShieldCheck } from 'lucide-react';
import { sound } from '../utils/audio';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  isAuthenticated: boolean;
  isAdmin: boolean;
  authLoading: boolean;
  onSignOut: () => void;
  lang: Language;
  onToggleLang: (newLang: Language) => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  totalMarks?: number;
  progressPercent?: number;
}

export const Header: React.FC<HeaderProps> = ({
  currentPath,
  onNavigate,
  isAuthenticated,
  isAdmin,
  authLoading,
  onSignOut,
  lang,
  onToggleLang,
  audioEnabled,
  onToggleAudio,
  totalMarks = 0,
  progressPercent = 0,
}) => {
  const isHome = currentPath === '/';
  const isModules = currentPath === '/modules' || currentPath.startsWith('/practice/');
  const isTools = currentPath === '/tools';
  const isPep = currentPath === '/pep';
  const isFeedback = currentPath === '/feedback' || currentPath === '/student/feedback';
  const isStudentPortal =
    currentPath === '/student/dashboard' ||
    currentPath === '/student/history' ||
    currentPath === '/student/certificates' ||
    currentPath === '/student/profile' ||
    currentPath.startsWith('/student/quiz/');
  const isAdminRoute = currentPath === '/admin' || currentPath.startsWith('/admin/');
  const isLogin = currentPath === '/login';

  const handleNav = (path: string) => {
    sound.playClick();
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="text-left font-bold tracking-tight text-slate-900 text-lg hover:text-sky-800 transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-sky-900 text-white flex items-center justify-center font-bold text-sm tracking-tighter">
            NS
          </div>
          <span className="font-semibold text-slate-900">
            NurseSafe <span className="text-sky-700 font-normal">Karaikal</span>
          </span>
        </button>

        {/* Primary Nav Links */}
        <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => handleNav('/')}
            className={`whitespace-nowrap shrink-0 transition-colors py-1 cursor-pointer ${
              isHome
                ? 'text-sky-900 font-semibold border-b-2 border-sky-800'
                : 'hover:text-slate-900'
            }`}
          >
            {lang === 'en' ? 'Overview' : 'முகப்பு'}
          </button>
          <button
            type="button"
            onClick={() => handleNav('/modules')}
            className={`whitespace-nowrap shrink-0 transition-colors py-1 cursor-pointer ${
              isModules
                ? 'text-sky-900 font-semibold border-b-2 border-sky-800'
                : 'hover:text-slate-900'
            }`}
          >
            {lang === 'en' ? 'Safety Modules' : 'பயிற்சி தொகுதிகள்'}
          </button>
          <button
            type="button"
            onClick={() => handleNav('/tools')}
            className={`whitespace-nowrap shrink-0 transition-colors py-1 cursor-pointer ${
              isTools
                ? 'text-sky-900 font-semibold border-b-2 border-sky-800'
                : 'hover:text-slate-900'
            }`}
          >
            {lang === 'en' ? 'Simulators' : 'செயல்முறை கருவிகள்'}
          </button>
          <button
            type="button"
            onClick={() => handleNav('/pep')}
            className={`whitespace-nowrap shrink-0 transition-colors py-1 flex items-center gap-1.5 cursor-pointer ${
              isPep
                ? 'text-rose-700 font-semibold border-b-2 border-rose-600'
                : 'hover:text-rose-700 text-rose-900'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            {lang === 'en' ? 'PEP Guide' : 'அவசர PEP'}
          </button>
          <button
            type="button"
            onClick={() => handleNav('/feedback')}
            className={`whitespace-nowrap shrink-0 transition-colors py-1 cursor-pointer ${
              isFeedback
                ? 'text-sky-900 font-semibold border-b-2 border-sky-800'
                : 'hover:text-slate-900'
            }`}
          >
            {lang === 'en' ? 'Feedback' : 'கருத்து'}
          </button>

          {!authLoading && isAuthenticated && (
            <button
              type="button"
              onClick={() => handleNav('/student/dashboard')}
              className={`whitespace-nowrap shrink-0 transition-colors py-1 flex items-center gap-1.5 cursor-pointer ${
                isStudentPortal
                  ? 'text-sky-900 font-semibold border-b-2 border-sky-800'
                  : 'hover:text-slate-900'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              {lang === 'en' ? 'Student Portal' : 'மாணவர் தளம்'}
            </button>
          )}

          {/* Shown STRICTLY to server-verified administrators */}
          {!authLoading && isAuthenticated && isAdmin && (
            <button
              type="button"
              onClick={() => handleNav('/admin/dashboard')}
              className={`whitespace-nowrap shrink-0 transition-colors py-1 flex items-center gap-1.5 cursor-pointer ${
                isAdminRoute
                  ? 'text-amber-800 font-semibold border-b-2 border-amber-600'
                  : 'text-amber-700 hover:text-amber-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {lang === 'en' ? 'Admin Portal' : 'நிர்வாகி தளம்'}
            </button>
          )}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {!authLoading && isAuthenticated && (
            <button
              type="button"
              onClick={() => handleNav('/student/dashboard')}
              className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors cursor-pointer text-xs"
              title={lang === 'en' ? 'Open Student Dashboard' : 'மாணவர் தளத்தைத் திறக்க'}
            >
              <div className="flex items-center gap-1 font-mono font-bold text-sky-950">
                <span className="text-[11px] font-sans font-medium text-sky-700">
                  {lang === 'en' ? 'Marks:' : 'மதிப்பெண்:'}
                </span>
                <span>{totalMarks}</span>
              </div>
              <div className="hidden xl:flex items-center gap-1.5 pl-1.5 border-l border-sky-200">
                <div className="w-10 h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-600 rounded-full transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <span className="font-mono text-sky-800 text-[11px] font-bold">{progressPercent}%</span>
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleAudio}
            title={
              audioEnabled
                ? lang === 'en'
                  ? 'Mute clinical audio'
                  : 'ஒலியை அணை'
                : lang === 'en'
                ? 'Enable clinical audio'
                : 'ஒலியை இயக்கு'
            }
            className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label={lang === 'en' ? 'Toggle audio' : 'ஒலியை மாற்று'}
          >
            {audioEnabled ? <Volume2 className="w-4 h-4 text-sky-700" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>

          <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onToggleLang('en');
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onToggleLang('ta');
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                lang === 'ta' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              தமிழ்
            </button>
          </div>

          {!authLoading && isAuthenticated ? (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onSignOut();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{lang === 'en' ? 'Sign Out' : 'வெளியேறு'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('/login')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-xs cursor-pointer ${
                isLogin
                  ? 'bg-sky-800 text-white'
                  : 'bg-sky-900 hover:bg-sky-800 text-white'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'Sign In' : 'உள்நுழை'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile / Tablet nav subbar */}
      <div className="lg:hidden flex items-center justify-start sm:justify-center gap-3 px-3 py-2 bg-slate-50 border-t border-slate-200 text-xs overflow-x-auto">
        <button
          type="button"
          onClick={() => handleNav('/')}
          className={`px-2 py-1 whitespace-nowrap ${isHome ? 'font-bold text-sky-900' : 'text-slate-600'}`}
        >
          {lang === 'en' ? 'Home' : 'முகப்பு'}
        </button>
        <button
          type="button"
          onClick={() => handleNav('/modules')}
          className={`px-2 py-1 whitespace-nowrap ${isModules ? 'font-bold text-sky-900' : 'text-slate-600'}`}
        >
          {lang === 'en' ? 'Modules' : 'பயிற்சிகள்'}
        </button>
        <button
          type="button"
          onClick={() => handleNav('/tools')}
          className={`px-2 py-1 whitespace-nowrap ${isTools ? 'font-bold text-sky-900' : 'text-slate-600'}`}
        >
          {lang === 'en' ? 'Simulators' : 'கருவிகள்'}
        </button>
        <button
          type="button"
          onClick={() => handleNav('/pep')}
          className={`px-2 py-1 whitespace-nowrap ${isPep ? 'font-bold text-rose-700' : 'text-rose-800'}`}
        >
          {lang === 'en' ? 'PEP Guide' : 'அவசர PEP'}
        </button>
        <button
          type="button"
          onClick={() => handleNav('/feedback')}
          className={`px-2 py-1 whitespace-nowrap ${isFeedback ? 'font-bold text-sky-900' : 'text-slate-600'}`}
        >
          {lang === 'en' ? 'Feedback' : 'கருத்து'}
        </button>
        {!authLoading && isAuthenticated && (
          <button
            type="button"
            onClick={() => handleNav('/student/dashboard')}
            className={`px-2 py-1 whitespace-nowrap ${isStudentPortal ? 'font-bold text-sky-900' : 'text-slate-600'}`}
          >
            {lang === 'en' ? 'Student' : 'மாணவர்'}
          </button>
        )}
        {!authLoading && isAuthenticated && isAdmin && (
          <button
            type="button"
            onClick={() => handleNav('/admin/dashboard')}
            className={`px-2 py-1 whitespace-nowrap ${isAdminRoute ? 'font-bold text-amber-800' : 'text-amber-700'}`}
          >
            {lang === 'en' ? 'Admin' : 'நிர்வாகி'}
          </button>
        )}
      </div>
    </header>
  );
};
