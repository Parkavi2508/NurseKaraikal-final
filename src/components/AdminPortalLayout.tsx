import React from 'react';
import { Language } from '../types/clinical';
import {
  LayoutDashboard,
  Users,
  BarChart3,
  HelpCircle,
  ClipboardCheck,
  MessageSquare,
  Download,
  ScrollText,
  LogOut,
  ShieldCheck,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';
import { sound } from '../utils/audio';
import { AdminDashboard } from './AdminDashboard';
import { AdminStudentsView } from './AdminStudentsView';
import { AdminAnalyticsView } from './AdminAnalyticsView';
import { AdminQuestionsView } from './AdminQuestionsView';
import { AdminContentApprovalView } from './AdminContentApprovalView';
import { AdminFeedbackDashboard } from './AdminFeedbackDashboard';
import { AdminExportsView } from './AdminExportsView';
import { AdminAuditLogsView } from './AdminAuditLogsView';

interface AdminPortalLayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onSignOut: () => void;
  onUnauthorized: () => void;
  userEmail: string | null;
  lang: Language;
}

export const AdminPortalLayout: React.FC<AdminPortalLayoutProps> = ({
  currentPath,
  onNavigate,
  onSignOut,
  onUnauthorized,
  userEmail,
  lang,
}) => {
  const navItems = [
    { path: '/admin/dashboard', label: lang === 'en' ? 'Dashboard' : 'டாஷ்போர்டு', icon: LayoutDashboard },
    { path: '/admin/students', label: lang === 'en' ? 'Students' : 'மாணவர்கள்', icon: Users },
    { path: '/admin/analytics', label: lang === 'en' ? 'Analytics' : 'பகுப்பாய்வு', icon: BarChart3 },
    { path: '/admin/questions', label: lang === 'en' ? 'Question Bank' : 'வினா வங்கி', icon: HelpCircle },
    { path: '/admin/content-approval', label: lang === 'en' ? 'Content Review' : 'பாடப்பொருள் ஆய்வு', icon: ClipboardCheck },
    { path: '/admin/feedback', label: lang === 'en' ? 'Feedback' : 'கருத்துக்கள்', icon: MessageSquare },
    { path: '/admin/exports', label: lang === 'en' ? 'Reports & Exports' : 'அறிக்கைகள்', icon: Download },
    { path: '/admin/audit-logs', label: lang === 'en' ? 'Audit Logs' : 'தணிக்கைப் பதிவு', icon: ScrollText },
  ];

  const renderView = () => {
    switch (currentPath) {
      case '/admin':
      case '/admin/dashboard':
        return <AdminDashboard lang={lang} onNavigate={onNavigate} onUnauthorized={onUnauthorized} />;
      case '/admin/students':
        return <AdminStudentsView lang={lang} onUnauthorized={onUnauthorized} />;
      case '/admin/analytics':
        return <AdminAnalyticsView lang={lang} onUnauthorized={onUnauthorized} />;
      case '/admin/questions':
        return <AdminQuestionsView lang={lang} onUnauthorized={onUnauthorized} />;
      case '/admin/content-approval':
        return <AdminContentApprovalView lang={lang} onUnauthorized={onUnauthorized} />;
      case '/admin/feedback':
        return (
          <AdminFeedbackDashboard
            lang={lang}
            onBackToApp={() => onNavigate('/admin/dashboard')}
            onUnauthorized={onUnauthorized}
          />
        );
      case '/admin/exports':
        return <AdminExportsView lang={lang} onUnauthorized={onUnauthorized} />;
      case '/admin/audit-logs':
        return <AdminAuditLogsView lang={lang} onUnauthorized={onUnauthorized} />;
      default:
        return (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-amber-600 mx-auto" />
            <h1 className="text-xl font-extrabold text-slate-900">
              {lang === 'en' ? 'Admin Page Not Found' : 'நிர்வாகப் பக்கம் கிடைக்கவில்லை'}
            </h1>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {lang === 'en'
                ? 'The requested administrator route does not exist.'
                : 'நீங்கள் கோரிய நிர்வாகப் பக்கம் இல்லை.'}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/admin/dashboard')}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              {lang === 'en' ? 'Return to Admin Dashboard' : 'நிர்வாகி டாஷ்போர்டுக்குத் திரும்பு'}
            </button>
          </div>
        );
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Admin Sidebar */}
        <aside className="lg:col-span-3 bg-slate-900 text-slate-100 rounded-2xl shadow-lg p-4 space-y-4 lg:sticky lg:top-20">
          <div className="px-3 pt-1 pb-3 border-b border-slate-700/80">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'Admin Portal' : 'நிர்வாகி தளம்'}</span>
            </div>
            <p className="text-xs font-semibold text-white truncate mt-1">
              {userEmail || (lang === 'en' ? 'Verified Administrator' : 'சரிபார்க்கப்பட்ட நிர்வாகி')}
            </p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map(item => {
              const Icon = item.icon;
              const active =
                currentPath === item.path ||
                (item.path === '/admin/dashboard' && currentPath === '/admin');

              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onNavigate(item.path);
                  }}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer text-left ${
                    active
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-3 border-t border-slate-700/80 space-y-1 hidden lg:block">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onNavigate('/');
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>{lang === 'en' ? 'Public Learning Lab' : 'பொது கற்றல் தளம்'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onSignOut();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-950/60 hover:text-rose-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>{lang === 'en' ? 'Sign Out' : 'வெளியேறு'}</span>
            </button>
          </div>
        </aside>

        {/* Active Admin View */}
        <section className="lg:col-span-9 min-w-0">{renderView()}</section>
      </div>
    </div>
  );
};
