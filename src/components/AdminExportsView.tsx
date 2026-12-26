import React, { useState } from 'react';
import { Language } from '../types/clinical';
import { getAuthHeaders } from '../utils/supabaseClient';
import { Download, FileSpreadsheet, FileText, FileJson, AlertCircle, CheckCircle2 } from 'lucide-react';
import { sound } from '../utils/audio';

interface AdminExportsViewProps {
  lang: Language;
  onUnauthorized?: () => void;
}

export const AdminExportsView: React.FC<AdminExportsViewProps> = ({ lang, onUnauthorized }) => {
  const [downloading, setDownloading] = useState<'excel' | 'csv' | 'json' | null>(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleExport = async (format: 'excel' | 'csv' | 'json', filename: string) => {
    setError('');
    setSuccessMsg('');
    setDownloading(format);
    sound.playClick();
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/exports/${format}`, { headers, cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized?.();
        return;
      }
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || (lang === 'en' ? 'Export failed.' : 'பதிவிறக்கம் தோல்வியடைந்தது.'));
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      sound.playSuccess();
      setSuccessMsg(
        lang === 'en'
          ? `Downloaded ${filename}. Export action has been logged for audit review.`
          : `${filename} பதிவிறக்கப்பட்டது. இந்த நடவடிக்கை தணிக்கைப் பதிவில் சேர்க்கப்பட்டுள்ளது.`
      );
    } catch (err: any) {
      sound.playCaution();
      setError(err?.message || (lang === 'en' ? 'Failed to export dataset.' : 'தரவுத்தொகுப்பைப் பதிவிறக்க முடியவில்லை.'));
    } finally {
      setDownloading(null);
    }
  };

  const exportsList: Array<{
    format: 'excel' | 'csv' | 'json';
    filename: string;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    btnClass: string;
  }> = [
    {
      format: 'excel',
      filename: 'nursesafe_cohort_export.xlsx',
      title: lang === 'en' ? 'Cohort Excel Workbook (.xlsx)' : 'குழு எக்செல் கோப்பு (.xlsx)',
      desc:
        lang === 'en'
          ? 'Complete clinical sessions sheet plus anonymous student feedback sheet with formula-injection protection.'
          : 'அனைத்து தேர்வு அமர்வுகள் மற்றும் அநாமதேய மாணவர் கருத்துக்கள் பாதுகாப்பாக அடங்கிய எக்செல் கோப்பு.',
      icon: FileSpreadsheet,
      btnClass: 'bg-emerald-600 hover:bg-emerald-500 text-white',
    },
    {
      format: 'csv',
      filename: 'nursesafe_cohort_sessions.csv',
      title: lang === 'en' ? 'Cohort Sessions CSV (.csv)' : 'குழு அமர்வுகள் CSV (.csv)',
      desc:
        lang === 'en'
          ? 'Flat UTF-8 spreadsheet of all recorded quiz attempts with formula-injection neutralization.'
          : 'அனைத்து தேர்வு முயற்சிகளும் அடங்கிய பாதுகாப்பான UTF-8 CSV கோப்பு.',
      icon: FileText,
      btnClass: 'bg-sky-800 hover:bg-sky-700 text-white',
    },
    {
      format: 'json',
      filename: 'nursesafe_cohort_export.json',
      title: lang === 'en' ? 'Structured JSON Archive (.json)' : 'கட்டமைக்கப்பட்ட JSON காப்பகம் (.json)',
      desc:
        lang === 'en'
          ? 'Timestamped archive containing sessions and feedback records for external institutional analysis.'
          : 'பிற நிறுவன ஆய்வுகளுக்கான நேரமுத்திரை கொண்ட அமர்வுகள் மற்றும் கருத்துப் பதிவுகள்.',
      icon: FileJson,
      btnClass: 'bg-slate-900 hover:bg-slate-800 text-white',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
          {lang === 'en' ? 'Reports & Exports' : 'அறிக்கைகள் & பதிவிறக்கம்'}
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
          <Download className="w-6 h-6 text-emerald-700" />
          <span>{lang === 'en' ? 'Authorized Cohort Exports' : 'அங்கீகரிக்கப்பட்ட குழு பதிவிறக்கங்கள்'}</span>
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {lang === 'en'
            ? 'Exports require server-verified admin authentication and are logged in the admin audit trail.'
            : 'பதிவிறக்கங்களுக்கு சேவையக சரிபார்க்கப்பட்ட நிர்வாகி அனுமதி தேவை மற்றும் தணிக்கைப் பதிவில் சேர்க்கப்படும்.'}
        </p>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div role="status" className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {exportsList.map(item => {
          const Icon = item.icon;
          const isBusy = downloading === item.format;
          return (
            <div key={item.format} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="text-sm font-bold text-slate-900">{item.title}</h2>
                <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
              <button
                type="button"
                disabled={downloading !== null}
                onClick={() => handleExport(item.format, item.filename)}
                className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${item.btnClass}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {isBusy
                    ? lang === 'en'
                      ? 'Preparing...'
                      : 'தயாராகிறது...'
                    : lang === 'en'
                    ? `Download ${item.format.toUpperCase()}`
                    : `${item.format.toUpperCase()} பதிவிறக்கு`}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
