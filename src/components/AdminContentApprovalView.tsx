import React, { useState, useEffect, useCallback } from 'react';
import { Language, LocalizedString } from '../types/clinical';
import { getAuthHeaders } from '../utils/supabaseClient';
import { ClipboardCheck, RefreshCw, AlertCircle, Info } from 'lucide-react';
import { sound } from '../utils/audio';

interface ContentSummaryData {
  formalApprovalRecordPresent: boolean;
  note: string;
  counts: {
    pepSteps: number;
    ppeDonningSteps: number;
    ppeDoffingSteps: number;
    wasteItems: number;
  };
  pepSteps: Array<{
    key: string;
    step: number;
    title: LocalizedString;
    instruction: LocalizedString;
    warningNote: LocalizedString;
    status: string;
  }>;
  ppeSteps: Array<{
    key: string;
    id: string;
    phase: string;
    order: number;
    name: LocalizedString;
    tip: LocalizedString;
    status: string;
  }>;
  wasteItems: Array<{
    key: string;
    id: string;
    name: LocalizedString;
    correctBin: string;
    explanation: LocalizedString;
    status: string;
  }>;
}

interface AdminContentApprovalViewProps {
  lang: Language;
  onUnauthorized?: () => void;
}

export const AdminContentApprovalView: React.FC<AdminContentApprovalViewProps> = ({ lang, onUnauthorized }) => {
  const [data, setData] = useState<ContentSummaryData | null>(null);
  const [activeTab, setActiveTab] = useState<'pep' | 'ppe' | 'bmw'>('pep');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadContent = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/content-summary', { headers, cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized?.();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || (lang === 'en' ? 'Failed to load clinical content summary.' : 'மருத்துவ பாடப்பொருளை ஏற்ற முடியவில்லை.'));
      }
      setData(json.data);
    } catch (err: any) {
      setError(err?.message || (lang === 'en' ? 'Unable to load content review summary.' : 'ஆய்வு சுருக்கத்தை ஏற்ற முடியவில்லை.'));
    } finally {
      setLoading(false);
    }
  }, [lang, onUnauthorized]);

  useEffect(() => {
    loadContent();
  }, [loadContent]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-rose-700">
            {lang === 'en' ? 'Clinical Content Review (Read-Only)' : 'பாடப்பொருள் ஆய்வு (பார்வை மட்டும்)'}
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-rose-700" />
            <span>{lang === 'en' ? 'PEP, PPE & BMW Faculty Review Checklist' : 'PEP, PPE & BMW ஆசிரியர் ஆய்வு பட்டியல்'}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'en'
              ? 'Read-only inspection of current clinical guide items awaiting formal faculty verification.'
              : 'அதிகாரப்பூர்வ ஆசிரியர் சரிபார்ப்பிற்காக காத்திருக்கும் மருத்துவ வழிகாட்டி உருப்படிகள்.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            loadContent();
          }}
          disabled={loading}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{lang === 'en' ? 'Refresh' : 'புதுப்பி'}</span>
        </button>
      </div>

      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <span>
          {lang === 'en'
            ? 'Read-only inspection: formal approval persistence is not enabled yet. Every item below is honestly marked "Pending Faculty Review".'
            : 'பார்வை மட்டும்: அதிகாரப்பூர்வ ஒப்புதல் சேமிப்பு இன்னும் இயக்கப்படவில்லை. கீழே உள்ள அனைத்து உருப்படிகளும் "ஆசிரியர் ஆய்விற்காக காத்திருக்கிறது" எனக் குறிக்கப்பட்டுள்ளன.'}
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
          {lang === 'en' ? 'Loading content checklist...' : 'பாடப்பொருள் பட்டியல் ஏற்றப்படுகிறது...'}
        </div>
      ) : data ? (
        <>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('pep')}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                activeTab === 'pep'
                  ? 'bg-rose-700 text-white border-rose-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              PEP Algorithm ({data.counts.pepSteps})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ppe')}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                activeTab === 'ppe'
                  ? 'bg-indigo-700 text-white border-indigo-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              PPE Steps ({data.counts.ppeDonningSteps + data.counts.ppeDoffingSteps})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bmw')}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                activeTab === 'bmw'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              BMW Waste Items ({data.counts.wasteItems})
            </button>
          </div>

          <div className="space-y-3">
            {activeTab === 'pep' &&
              data.pepSteps.map(item => (
                <div key={item.key} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900">
                      {lang === 'en' ? `Step ${item.step}` : `படி ${item.step}`}: {item.title[lang]}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                      {lang === 'en' ? 'Pending Faculty Review' : 'ஆசிரியர் ஆய்விற்காக காத்திருக்கிறது'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{item.instruction[lang]}</p>
                  <p className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {item.warningNote[lang]}
                  </p>
                </div>
              ))}

            {activeTab === 'ppe' &&
              data.ppeSteps.map(item => (
                <div key={item.key} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[11px] font-bold uppercase">
                        {item.phase} #{item.order}
                      </span>
                      <h2 className="text-sm font-bold text-slate-900">{item.name[lang]}</h2>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                      {lang === 'en' ? 'Pending Faculty Review' : 'ஆசிரியர் ஆய்விற்காக காத்திருக்கிறது'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.tip[lang]}</p>
                </div>
              ))}

            {activeTab === 'bmw' &&
              data.wasteItems.map(item => (
                <div key={item.key} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-bold uppercase">
                        {item.correctBin} bin
                      </span>
                      <h2 className="text-sm font-bold text-slate-900">{item.name[lang]}</h2>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                      {lang === 'en' ? 'Pending Faculty Review' : 'ஆசிரியர் ஆய்விற்காக காத்திருக்கிறது'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.explanation[lang]}</p>
                </div>
              ))}
          </div>
        </>
      ) : null}
    </div>
  );
};
