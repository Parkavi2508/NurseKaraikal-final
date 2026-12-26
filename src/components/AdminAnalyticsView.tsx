import React, { useState, useEffect, useCallback } from 'react';
import { Language } from '../types/clinical';
import { getAuthHeaders } from '../utils/supabaseClient';
import { BarChart3, RefreshCw, AlertCircle, TrendingUp } from 'lucide-react';
import { sound } from '../utils/audio';

interface AnalyticsData {
  totalAttempts: number;
  perModule: Array<{
    moduleId: string;
    title: string;
    attempts: number;
    passRate: number;
    avgAccuracy: number;
  }>;
  scoreDistribution: Record<string, number>;
  trends: Array<{
    date: string;
    attempts: number;
    passed: number;
  }>;
}

interface AdminAnalyticsViewProps {
  lang: Language;
  onUnauthorized?: () => void;
}

export const AdminAnalyticsView: React.FC<AdminAnalyticsViewProps> = ({ lang, onUnauthorized }) => {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/analytics', { headers, cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized?.();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || (lang === 'en' ? 'Failed to load cohort analytics.' : 'குழுப் பகுப்பாய்வை ஏற்ற முடியவில்லை.'));
      }
      setData(json.data);
    } catch (err: any) {
      setError(err?.message || (lang === 'en' ? 'Unable to load analytics.' : 'பகுப்பாய்வை ஏற்ற முடியவில்லை.'));
    } finally {
      setLoading(false);
    }
  }, [lang, onUnauthorized]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const buckets = data ? Object.entries(data.scoreDistribution) : [];
  const maxBucket = Math.max(1, ...buckets.map(([, v]) => Number(v) || 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
            {lang === 'en' ? 'Cohort Analytics' : 'குழுப் பகுப்பாய்வு'}
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-indigo-700" />
            <span>{lang === 'en' ? 'Performance & Score Distribution' : 'செயல்திறன் & மதிப்பெண் பகிர்வு'}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'en'
              ? 'Server-aggregated pass rates, accuracy averages, and daily activity across all modules.'
              : 'அனைத்து தொகுதிகளிலும் தேர்ச்சி விகிதம், சராசரி துல்லியம் மற்றும் தினசரி செயல்பாடு.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            loadAnalytics();
          }}
          disabled={loading}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{lang === 'en' ? 'Refresh' : 'புதுப்பி'}</span>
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
          {lang === 'en' ? 'Loading analytics...' : 'பகுப்பாய்வு ஏற்றப்படுகிறது...'}
        </div>
      ) : data ? (
        <>
          {/* Module Performance */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                {lang === 'en' ? 'Per-Module Accuracy & Pass Rate' : 'தொகுதி வாரியான துல்லியம் & தேர்ச்சி'}
              </h2>
              <span className="text-xs font-mono text-slate-500">
                {data.totalAttempts} {lang === 'en' ? 'total attempts' : 'முயற்சிகள்'}
              </span>
            </div>

            <div className="space-y-4">
              {data.perModule.map(mod => (
                <div key={mod.moduleId} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-800">{mod.title}</span>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-slate-600">
                      <span>
                        {mod.attempts} {lang === 'en' ? 'attempts' : 'முயற்சி'}
                      </span>
                      <span className="text-sky-800 font-bold">
                        {lang === 'en' ? 'Avg' : 'சராசரி'}: {mod.avgAccuracy}%
                      </span>
                      <span className="text-emerald-700 font-bold">
                        {lang === 'en' ? 'Pass' : 'தேர்ச்சி'}: {mod.passRate}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        mod.passRate >= 80 ? 'bg-emerald-600' : 'bg-sky-600'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, mod.avgAccuracy))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Score Distribution */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900">
              {lang === 'en' ? 'Score Distribution Bands' : 'மதிப்பெண் பகிர்வு'}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {buckets.map(([label, count]) => {
                const numericCount = Number(count) || 0;
                const heightPct = Math.round((numericCount / maxBucket) * 100);
                const colorClass = label === '80-100' ? 'bg-emerald-600' : label === '60-79' ? 'bg-sky-600' : label === '40-59' ? 'bg-amber-500' : 'bg-rose-500';
                return (
                  <div key={label} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-center">
                    <div className="h-24 flex items-end justify-center">
                      <div
                        className={`w-12 rounded-t-lg transition-all duration-500 ${colorClass}`}
                        style={{ height: `${numericCount > 0 ? Math.max(10, heightPct) : 4}%` }}
                      />
                    </div>
                    <div className="text-xl font-extrabold font-mono text-slate-900">{numericCount}</div>
                    <div className="text-xs font-semibold text-slate-600">{label}%</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Daily Trends */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-sky-700" />
              <h2 className="text-sm font-bold text-slate-900">
                {lang === 'en' ? 'Recent Daily Activity (Last 30 Active Days)' : 'சமீபத்திய தினசரி செயல்பாடு'}
              </h2>
            </div>
            {data.trends.length === 0 ? (
              <p className="text-xs text-slate-400">
                {lang === 'en' ? 'No assessment activity recorded yet.' : 'இதுவரை தேர்வு செயல்பாடு எதுவும் இல்லை.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-4 font-bold">{lang === 'en' ? 'Date' : 'தேதி'}</th>
                      <th className="py-2.5 px-4 font-bold">{lang === 'en' ? 'Attempts' : 'முயற்சிகள்'}</th>
                      <th className="py-2.5 px-4 font-bold">{lang === 'en' ? 'Passed' : 'தேர்ச்சி'}</th>
                      <th className="py-2.5 px-4 font-bold">{lang === 'en' ? 'Pass Rate' : 'தேர்ச்சி விகிதம்'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.trends.map(t => (
                      <tr key={t.date} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-slate-700">{t.date}</td>
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{t.attempts}</td>
                        <td className="py-2.5 px-4 font-mono font-bold text-emerald-700">{t.passed}</td>
                        <td className="py-2.5 px-4 font-mono text-sky-900">
                          {t.attempts > 0 ? Math.round((t.passed / t.attempts) * 100) : 0}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
};
