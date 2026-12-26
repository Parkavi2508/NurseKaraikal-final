import React, { useState, useEffect, useCallback } from 'react';
import { Language, LocalizedString } from '../types/clinical';
import { getAuthHeaders } from '../utils/supabaseClient';
import { HelpCircle, RefreshCw, AlertCircle, AlertTriangle, Info } from 'lucide-react';
import { sound } from '../utils/audio';

interface ModuleQuestionSummary {
  moduleId: string;
  title: LocalizedString;
  rawCount: number;
  uniqueCount: number;
  duplicateCount: number;
  duplicateGroups: string[][];
  formalApprovalStatus: string;
  sampleIds: string[];
}

interface QuestionBankData {
  totalModules: number;
  totalRaw: number;
  totalUnique: number;
  totalDuplicates: number;
  formalApprovalRecordPresent: boolean;
  modules: ModuleQuestionSummary[];
}

interface AdminQuestionsViewProps {
  lang: Language;
  onUnauthorized?: () => void;
}

export const AdminQuestionsView: React.FC<AdminQuestionsViewProps> = ({ lang, onUnauthorized }) => {
  const [data, setData] = useState<QuestionBankData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/questions', { headers, cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized?.();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || (lang === 'en' ? 'Failed to load question bank summary.' : 'வினா வங்கி சுருக்கத்தை ஏற்ற முடியவில்லை.'));
      }
      setData(json.data);
    } catch (err: any) {
      setError(err?.message || (lang === 'en' ? 'Unable to load question bank.' : 'வினா வங்கியை ஏற்ற முடியவில்லை.'));
    } finally {
      setLoading(false);
    }
  }, [lang, onUnauthorized]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
            {lang === 'en' ? 'Question Bank Audit (Read-Only)' : 'வினா வங்கி ஆய்வு (பார்வை மட்டும்)'}
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
            <HelpCircle className="w-6 h-6 text-amber-600" />
            <span>{lang === 'en' ? 'Question Bank Quality & Duplicates' : 'வினா வங்கி தரம் & நகல்கள்'}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'en'
              ? 'Read-only inspection of source question counts and repeated stems per module.'
              : 'ஒவ்வொரு தொகுதியிலும் உள்ள மூல வினாக்கள் மற்றும் நகல் வினாக்களின் பார்வை மட்டும்.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            loadQuestions();
          }}
          disabled={loading}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{lang === 'en' ? 'Refresh' : 'புதுப்பி'}</span>
        </button>
      </div>

      {/* Read-only transparency notice */}
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <span>
          {lang === 'en'
            ? 'No formal database approval records exist yet. All items are honestly labeled as unreviewed pending faculty sign-off, and no questions are modified or deleted here.'
            : 'இன்னும் அதிகாரப்பூர்வ தரவுத்தள ஒப்புதல் பதிவுகள் இல்லை. அனைத்து வினாக்களும் ஆசிரியர் ஆய்விற்காக காத்திருப்பவை எனக் காட்டப்படுகின்றன; இங்கு எதுவும் மாற்றப்படவோ நீக்கப்படவோ இல்லை.'}
        </span>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="bg-white p-14 rounded-2xl border border-slate-200 text-center text-sm text-slate-500">
          {lang === 'en' ? 'Loading question bank summary...' : 'வினா வங்கி ஏற்றப்படுகிறது...'}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">{lang === 'en' ? 'Modules' : 'தொகுதிகள்'}</div>
              <div className="text-2xl font-extrabold font-mono text-slate-900 mt-1">{data.totalModules}</div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">{lang === 'en' ? 'Raw Entries' : 'மொத்த பதிவுகள்'}</div>
              <div className="text-2xl font-extrabold font-mono text-slate-900 mt-1">{data.totalRaw}</div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">{lang === 'en' ? 'Unique Questions' : 'தனித்துவ வினாக்கள்'}</div>
              <div className="text-2xl font-extrabold font-mono text-emerald-700 mt-1">{data.totalUnique}</div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">{lang === 'en' ? 'Duplicate Entries' : 'நகல் பதிவுகள்'}</div>
              <div className="text-2xl font-extrabold font-mono text-amber-700 mt-1">{data.totalDuplicates}</div>
            </div>
          </div>

          <div className="space-y-4">
            {data.modules.map(mod => (
              <div key={mod.moduleId} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">{mod.title[lang]}</h2>
                    <span className="font-mono text-[11px] text-slate-400">{mod.moduleId}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                      {lang === 'en' ? 'Raw' : 'மொத்தம்'}: {mod.rawCount}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {lang === 'en' ? 'Unique' : 'தனித்துவம்'}: {mod.uniqueCount}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-lg border ${
                        mod.duplicateCount > 0
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {lang === 'en' ? 'Duplicates' : 'நகல்கள்'}: {mod.duplicateCount}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200">
                      {lang === 'en' ? 'Unreviewed' : 'ஆய்வு செய்யப்படாதது'}
                    </span>
                  </div>
                </div>

                {mod.duplicateGroups.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/80 space-y-2 text-xs">
                    <div className="font-bold text-amber-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                      <span>
                        {lang === 'en'
                          ? `${mod.duplicateGroups.length} Repeated Question Stem Group(s)`
                          : `${mod.duplicateGroups.length} மீண்டும் இடம்பெற்ற வினா குழுக்கள்`}
                      </span>
                    </div>
                    <div className="space-y-1 font-mono text-[11px] text-slate-700">
                      {mod.duplicateGroups.map((grp, idx) => (
                        <div key={idx} className="bg-white/80 px-2.5 py-1.5 rounded border border-amber-100">
                          {grp.join(', ')}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
};
