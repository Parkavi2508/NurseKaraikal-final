import React from 'react';
import { Language } from '../types/clinical';
import {
  LayoutDashboard,
  BookOpen,
  History,
  Award,
  User,
  MessageSquare,
  LogOut,
} from 'lucide-react';
import { sound } from '../utils/audio';

interface StudentPortalLayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onSignOut: () => void;
  userEmail: string | null;
  lang: Language;
  children: React.ReactNode;
}

export const StudentPortalLayout: React.FC<StudentPortalLayoutProps> = ({
  currentPath,
  onNavigate,
  onSignOut,
  userEmail,
  lang,
  children,
}) => {
  const navItems = [
    {
      path: '/student/dashboard',
      label: lang === 'en' ? 'Dashboard' : 'டாஷ்போர்டு',
      icon: LayoutDashboard,
    },
    {
      path: '/modules',
      label: lang === 'en' ? 'Learning Modules' : 'பயிற்சி தொகுதிகள்',
      icon: BookOpen,
    },
    {
      path: '/student/history',
      label: lang === 'en' ? 'Quiz History' : 'தேர்வு வரலாறு',
      icon: History,
    },
    {
      path: '/student/certificates',
      label: lang === 'en' ? 'Certificates' : 'சான்றிதழ்கள்',
      icon: Award,
    },
    {
      path: '/student/profile',
      label: lang === 'en' ? 'Profile' : 'சுயவிவரம்',
      icon: User,
    },
    {
      path: '/student/feedback',
      label: lang === 'en' ? 'Anonymous Feedback' : 'அநாமதேய கருத்து',
      icon: MessageSquare,
    },
  ];

  const handleNav = (path: string) => {
    sound.playClick();
    onNavigate(path);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Student Sidebar */}
        <aside className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-4 lg:sticky lg:top-20">
          <div className="px-3 pt-1 pb-3 border-b border-slate-100">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
              {lang === 'en' ? 'Student Portal' : 'மாணவர் தளம்'}
            </span>
            <p className="text-xs font-semibold text-slate-900 truncate mt-0.5">
              {userEmail || (lang === 'en' ? 'Learner Account' : 'மாணவர் கணக்கு')}
            </p>
          </div>

          <nav className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map(item => {
              const Icon = item.icon;
              const active =
                currentPath === item.path ||
                (item.path === '/student/dashboard' && currentPath.startsWith('/student/quiz/'));

              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer text-left ${
                    active
                      ? 'bg-sky-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-3 border-t border-slate-100 hidden lg:block">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onSignOut();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>{lang === 'en' ? 'Sign Out' : 'வெளியேறு'}</span>
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <section className="lg:col-span-9 min-w-0">{children}</section>
      </div>
    </div>
  );
};
