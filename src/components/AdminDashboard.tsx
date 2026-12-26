import React, { useState, useEffect, useCallback } from 'react';
import { AdminOverviewData, Language } from '../types/clinical';
import { getAuthHeaders } from '../utils/supabaseClient';
import {
  Users,
  BarChart3,
  MessageSquare,
  HelpCircle,
  ClipboardCheck,
  Download,
  ScrollText,
  RefreshCw,
  AlertCircle,
  ArrowRight,
  Award,
  Activity,
} from 'lucide-react';
import { sound } from '../utils/audio';

interface AdminDashboardProps {
  lang: Language;
  onNavigate: (path: string) => void;
  onUnauthorized?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ lang, onNavigate, onUnauthorized }) => {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/overview', { headers, cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized?.();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || (lang === 'en' ? 'Failed to load overview metrics.' : 'சுருக்க விவரங்களை ஏற்ற முடியவில்லை.'));
      }
      setData(json.data);
    } catch (err: any) {
      setError(err?.message || (lang === 'en' ? 'Unable to load admin overview.' : 'நிர்வாகி சுருக்கத்தை ஏற்ற முடியவில்லை.'));
    } finally {
      setLoading(false);
    }
  }, [lang, onUnauthorized]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const quickLinks = [
    {
      path: '/admin/students',
      title: lang === 'en' ? 'Students' : 'மாணவர்கள்',
      desc: lang === 'en' ? 'Safe learner roster and attempt summary' : 'மாணவர் பட்டியல் மற்றும் முயற்சி சுருக்கம்',
      icon: Users,
      accent: 'text-sky-700 bg-sky-50',
    },
    {
      path: '/admin/analytics',
      title: lang === 'en' ? 'Cohort Analytics' : 'குழுப் பகுப்பாய்வு',
      desc: lang === 'en' ? 'Module pass rates, score bands, and trends' : 'தேர்ச்சி விகிதம் மற்றும் மதிப்பெண் விவரம்',
      icon: BarChart3,
      accent: 'text-indigo-700 bg-indigo-50',
    },
    {
      path: '/admin/questions',
      title: lang === 'en' ? 'Question Bank' : 'வினா வங்கி',
      desc: lang === 'en' ? 'Unique vs duplicate question audit (read-only)' : 'தனித்துவம் மற்றும் நகல் வினாக்கள் ஆய்வு',
      icon: HelpCircle,
      accent: 'text-amber-700 bg-amber-50',
    },
    {
      path: '/admin/content-approval',
      title: lang === 'en' ? 'Content Review' : 'பாடப்பொருள் ஆய்வு',
      desc: lang === 'en' ? 'PEP, PPE & BMW faculty review checklist' : 'PEP, PPE & BMW ஆசிரியர் ஆய்வு பட்டியல்',
      icon: ClipboardCheck,
      accent: 'text-rose-700 bg-rose-50',
    },
    {
      path: '/admin/feedback',
      title: lang === 'en' ? 'Feedback Management' : 'கருத்து நிர்வாகம்',
      desc: lang === 'en' ? 'Review anonymous submissions and mark status' : 'அநாமதேய கருத்துக்களை ஆய்வு செய்யவும்',
      icon: MessageSquare,
      accent: 'text-teal-700 bg-teal-50',
    },
    {
      path: '/admin/exports',
      title: lang === 'en' ? 'Reports & Exports' : 'அறிக்கைகள் & பதிவிறக்கம்',
      desc: lang === 'en' ? 'Download cohort Excel, CSV, or JSON' : 'குழு தரவுகளை Excel, CSV, JSON வடிவில் பதிவிறக்கு',
      icon: Download,
      accent: 'text-emerald-700 bg-emerald-50',
    },
    {
      path: '/admin/audit-logs',
      title: lang === 'en' ? 'Audit Logs' : 'தணிக்கைப் பதிவுகள்',
      desc: lang === 'en' ? 'Inspect privileged admin action trail' : 'நிர்வாக நடவடிக்கைகளின் பதிவுகளைப் பார்க்க',
      icon: ScrollText,
      accent: 'text-slate-700 bg-slate-100',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
            {lang === 'en' ? 'Administrator Overview' : 'நிர்வாகி சுருக்கம்'}
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5">
            {lang === 'en' ? 'NurseSafe Karaikal Admin Dashboard' : 'நர்செஃப் காரைக்கால் நிர்வாகி டாஷ்போர்டு'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'en'
              ? 'Server-verified cohort metrics, curriculum quality status, and moderation queues.'
              : 'சேவையகத்தால் சரிபார்க்கப்பட்ட குழு அளவுகோல்கள், பாடத்திட்ட நிலை மற்றும் கருத்து வரிசை.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            loadOverview();
          }}
          disabled={loading}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{lang === 'en' ? 'Refresh Metrics' : 'புதுப்பி'}</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="bg-white p-14 rounded-2xl border border-slate-200 text-center text-sm text-slate-500">
          {lang === 'en' ? 'Loading overview metrics...' : 'சுருக்க அளவுகோல்கள் ஏற்றப்படுகின்றன...'}
        </div>
      ) : data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Activity className="w-4 h-4 text-sky-600" />
              <span>{lang === 'en' ? 'Total Quiz Attempts' : 'மொத்த தேர்வு முயற்சிகள்'}</span>
            </div>
            <div className="text-3xl font-extrabold font-mono text-slate-900">{data.totalSessions}</div>
            <div className="text-[11px] text-slate-500">
              {data.distinctLearners} {lang === 'en' ? 'distinct learners' : 'மாணவர்கள்'}
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Award className="w-4 h-4 text-emerald-600" />
              <span>{lang === 'en' ? 'Cohort Pass Rate' : 'தேர்ச்சி விகிதம்'}</span>
            </div>
            <div className="text-3xl font-extrabold font-mono text-emerald-700">{data.passRate}%</div>
            <div className="text-[11px] text-slate-500">
              {lang === 'en' ? 'Avg score:' : 'சராசரி:'} {data.avgScore}% ({data.passedSessions}{' '}
              {lang === 'en' ? 'passed' : 'தேர்ச்சி'})
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <MessageSquare className="w-4 h-4 text-amber-600" />
              <span>{lang === 'en' ? 'Pending Feedback' : 'நிலுவை கருத்துக்கள்'}</span>
            </div>
            <div className="text-3xl font-extrabold font-mono text-amber-700">{data.pendingFeedback}</div>
            <div className="text-[11px] text-slate-500">
              {data.totalFeedback} {lang === 'en' ? 'total' : 'மொத்தம்'} · {data.reviewedFeedback}{' '}
              {lang === 'en' ? 'reviewed' : 'ஆய்வு செய்யப்பட்டது'}
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <HelpCircle className="w-4 h-4 text-indigo-600" />
              <span>{lang === 'en' ? 'Unique Questions' : 'தனித்துவ வினாக்கள்'}</span>
            </div>
            <div className="text-3xl font-extrabold font-mono text-indigo-900">
              {data.questionCounts.unique}
              <span className="text-sm font-normal text-slate-400"> / {data.questionCounts.raw}</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {data.questionCounts.duplicates} {lang === 'en' ? 'duplicates' : 'நகல்கள்'} · {data.auditLogCount}{' '}
              {lang === 'en' ? 'audit logs' : 'தணிக்கை பதிவுகள்'}
            </div>
          </div>
        </div>
      ) : null}

      {/* Quick Navigation Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {quickLinks.map(link => {
          const Icon = link.icon;
          return (
            <button
              key={link.path}
              type="button"
              onClick={() => {
                sound.playClick();
                onNavigate(link.path);
              }}
              className="group bg-white p-5 rounded-2xl border border-slate-200 hover:border-sky-300 shadow-xs text-left transition-all cursor-pointer flex flex-col justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${link.accent}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 group-hover:text-sky-900">{link.title}</h2>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{link.desc}</p>
                </div>
              </div>
              <div className="flex items-center justify-end text-xs font-semibold text-sky-700 gap-1">
                <span>{lang === 'en' ? 'Open' : 'திறக்க'}</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
