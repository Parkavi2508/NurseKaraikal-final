import React from 'react';
import { AuthUser, Language, SessionResult } from '../types/clinical';
import { User, Mail, Award, CheckCircle2, BarChart3, Clock, ShieldCheck } from 'lucide-react';

interface StudentProfileViewProps {
  user: AuthUser;
  sessions: SessionResult[];
  lang: Language;
}

export const StudentProfileView: React.FC<StudentProfileViewProps> = ({ user, sessions, lang }) => {
  const totalSessions = sessions.length;
  const passedCount = sessions.filter(s => s.passed).length;
  const avgScore =
    totalSessions > 0
      ? Math.round(sessions.reduce((acc, s) => acc + (s.percentage || 0), 0) / totalSessions)
      : 0;
  const totalMarks = sessions.reduce((acc, s) => acc + (s.score || 0), 0);
  const totalQuestions = sessions.reduce((acc, s) => acc + (s.totalQuestions || 0), 0);
  const latestSession = sessions.length > 0 ? sessions[0] : null;
  const earliestSession = sessions.length > 0 ? sessions[sessions.length - 1] : null;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
          <span className="text-xs font-bold uppercase tracking-wider text-sky-800">
            {lang === 'en' ? 'Student Account' : 'மாணவர் கணக்கு'}
          </span>
        </div>
        <h2 className="text-2xl font-extrabold text-slate-900 mt-0.5">
          {lang === 'en' ? 'My Profile & Learning Summary' : 'என் சுயவிவரம் & கற்றல் சுருக்கம்'}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {lang === 'en'
            ? 'Read-only view of your authenticated learner identity and cumulative performance.'
            : 'உங்கள் சரிபார்க்கப்பட்ட மாணவர் கணக்கு மற்றும் மொத்த செயல்திறனின் பார்வை மட்டும்.'}
        </p>
      </div>

      {/* Identity Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center gap-5">
        <div className="w-16 h-16 rounded-2xl bg-sky-900 text-white flex items-center justify-center shrink-0 shadow-sm">
          <User className="w-8 h-8" />
        </div>
        <div className="space-y-1.5 flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-extrabold text-slate-900 truncate">
              {user.email || (lang === 'en' ? 'Authenticated Student' : 'அங்கீகரிக்கப்பட்ட மாணவர்')}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
              <ShieldCheck className="w-3 h-3" />
              {lang === 'en' ? 'Student Account' : 'மாணவர் கணக்கு'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-slate-400" />
              <span>{user.email || '—'}</span>
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              ID: {user.id}
            </span>
          </div>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <CheckCircle2 className="w-4 h-4 text-sky-600" />
            <span>{lang === 'en' ? 'Attempts Saved' : 'சேமித்த முயற்சிகள்'}</span>
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900">{totalSessions}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <BarChart3 className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'en' ? 'Average Score' : 'சராசரி மதிப்பெண்'}</span>
          </div>
          <div className="text-2xl font-extrabold font-mono text-emerald-700">{avgScore}%</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Award className="w-4 h-4 text-amber-600" />
            <span>{lang === 'en' ? 'Certificates' : 'சான்றிதழ்கள்'}</span>
          </div>
          <div className="text-2xl font-extrabold font-mono text-amber-700">{passedCount}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Clock className="w-4 h-4 text-indigo-600" />
            <span>{lang === 'en' ? 'Total Marks' : 'மொத்த மதிப்பெண்'}</span>
          </div>
          <div className="text-2xl font-extrabold font-mono text-indigo-900">
            {totalMarks}
            <span className="text-xs font-normal text-slate-400"> / {totalQuestions}</span>
          </div>
        </div>
      </div>

      {/* Activity Timestamps */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
        <h3 className="text-sm font-bold text-slate-900">
          {lang === 'en' ? 'Assessment Timeline' : 'மதிப்பீட்டுக் காலவரிசை'}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-slate-500 block mb-1">
              {lang === 'en' ? 'First Saved Assessment' : 'முதல் சேமித்த மதிப்பீடு'}
            </span>
            <span className="font-semibold text-slate-900">
              {earliestSession ? new Date(earliestSession.timestamp).toLocaleString() : '—'}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-slate-500 block mb-1">
              {lang === 'en' ? 'Most Recent Activity' : 'சமீபத்திய செயல்பாடு'}
            </span>
            <span className="font-semibold text-slate-900">
              {latestSession ? new Date(latestSession.timestamp).toLocaleString() : '—'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
