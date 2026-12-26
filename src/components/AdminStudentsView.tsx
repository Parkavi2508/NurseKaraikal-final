import React, { useState, useEffect, useCallback } from 'react';
import { Language } from '../types/clinical';
import { getAuthHeaders } from '../utils/supabaseClient';
import { Users, Search, RefreshCw, AlertCircle } from 'lucide-react';
import { sound } from '../utils/audio';

interface StudentRow {
  id: string;
  email: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
  sessionCount: number;
  avgScore: number | null;
  passedCount: number;
  lastSessionAt: string | null;
}

interface AdminStudentsViewProps {
  lang: Language;
  onUnauthorized?: () => void;
}

export const AdminStudentsView: React.FC<AdminStudentsViewProps> = ({ lang, onUnauthorized }) => {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/students', { headers, cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized?.();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || (lang === 'en' ? 'Failed to load learner roster.' : 'மாணவர் பட்டியலை ஏற்ற முடியவில்லை.'));
      }
      setStudents(Array.isArray(json.data) ? json.data : []);
    } catch (err: any) {
      setError(err?.message || (lang === 'en' ? 'Unable to load students.' : 'மாணவர்களை ஏற்ற முடியவில்லை.'));
      setStudents([]);
    } finally {
      setLoading(false);
    }
  }, [lang, onUnauthorized]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const filtered = students.filter(s => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (s.email || '').toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-sky-700">
            {lang === 'en' ? 'Student Management' : 'மாணவர் மேலாண்மை'}
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
            <Users className="w-6 h-6 text-sky-800" />
            <span>{lang === 'en' ? 'Registered Learner Roster' : 'பதிவு செய்யப்பட்ட மாணவர் பட்டியல்'}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'en'
              ? 'Read-only directory displaying safe account metadata and quiz activity aggregates.'
              : 'பாதுகாப்பான கணக்கு விவரங்கள் மற்றும் தேர்வு செயல்பாடு சுருக்கத்தின் பார்வை மட்டும்.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            sound.playClick();
            loadStudents();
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

      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={lang === 'en' ? 'Search by email or user ID...' : 'மின்னஞ்சல் அல்லது ID மூலம் தேடு...'}
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-sky-500 outline-none"
          />
        </div>
        <span className="text-xs font-semibold text-slate-600">
          {filtered.length} / {students.length} {lang === 'en' ? 'learners' : 'மாணவர்கள்'}
        </span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-14 text-center text-sm text-slate-500">
            {lang === 'en' ? 'Loading learner roster...' : 'மாணவர் பட்டியல் ஏற்றப்படுகிறது...'}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-14 text-center text-sm text-slate-400">
            {lang === 'en' ? 'No matching learners found.' : 'பொருந்தும் மாணவர்கள் இல்லை.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 font-bold">{lang === 'en' ? 'Email / ID' : 'மின்னஞ்சல் / ID'}</th>
                  <th className="py-3 px-4 font-bold">{lang === 'en' ? 'Registered' : 'பதிவு தேதி'}</th>
                  <th className="py-3 px-4 font-bold">{lang === 'en' ? 'Last Sign-In' : 'கடைசி உள்நுழைவு'}</th>
                  <th className="py-3 px-4 font-bold">{lang === 'en' ? 'Attempts' : 'முயற்சிகள்'}</th>
                  <th className="py-3 px-4 font-bold">{lang === 'en' ? 'Avg Score' : 'சராசரி'}</th>
                  <th className="py-3 px-4 font-bold">{lang === 'en' ? 'Passed' : 'தேர்ச்சி'}</th>
                  <th className="py-3 px-4 font-bold">{lang === 'en' ? 'Last Quiz' : 'கடைசி தேர்வு'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(s => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{s.email || '—'}</div>
                      <div className="font-mono text-[10px] text-slate-400">{s.id}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                      {s.createdAt ? new Date(s.createdAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                      {s.lastSignInAt ? new Date(s.lastSignInAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{s.sessionCount}</td>
                    <td className="py-3.5 px-4 font-mono font-bold text-sky-900">
                      {s.avgScore !== null ? `${s.avgScore}%` : '—'}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-emerald-700">{s.passedCount}</td>
                    <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                      {s.lastSessionAt ? new Date(s.lastSessionAt).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
