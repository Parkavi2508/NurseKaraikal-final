import React, { useState } from 'react';
import { Language } from '../types/clinical';
import { getAccessToken, getAuthHeaders } from '../utils/supabaseClient';
import { sound } from '../utils/audio';

interface FooterProps {
  lang: Language;
  onOpenDashboard?: () => void;
  onOpenFeedback?: () => void;
}

export const Footer: React.FC<FooterProps> = ({ lang, onOpenDashboard, onOpenFeedback }) => {
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<'excel' | 'csv' | null>(null);

  const handleAuthenticatedDownload = async (format: 'excel' | 'csv') => {
    setDownloadNotice(null);
    sound.playClick();

    const token = await getAccessToken();
    if (!token) {
      setDownloadNotice(
        lang === 'en'
          ? 'Please sign in first (via Sign In) to download your verified dataset.'
          : 'உங்கள் சரிபார்க்கப்பட்ட தரவுத்தொகுப்பைப் பதிவிறக்க முதலில் உள்நுழையவும்.'
      );
      return;
    }

    setDownloading(format);
    try {
      const headers = await getAuthHeaders();
      const endpoint = format === 'excel' ? '/api/download/excel' : '/api/download/csv';
      const filename =
        format === 'excel' ? 'nursesafe_karaikal_clinical_dataset.xlsx' : 'clinical_sessions_dataset.csv';

      const res = await fetch(endpoint, { headers });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || (lang === 'en' ? 'Download failed.' : 'பதிவிறக்கம் தோல்வியடைந்தது.'));
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      sound.playSuccess();
    } catch (err: any) {
      sound.playCaution();
      setDownloadNotice(
        err?.message || (lang === 'en' ? 'Unable to download dataset right now.' : 'தரவுத்தொகுப்பை இப்போது பதிவிறக்க முடியவில்லை.')
      );
    } finally {
      setDownloading(null);
    }
  };

  return (
    <footer className="bg-white border-t border-slate-200 mt-16 py-6 text-center text-xs text-slate-500 no-print">
      <div className="max-w-4xl mx-auto px-4 space-y-2">
        <p className="font-medium text-slate-700">
          NurseSafe Karaikal · Clinical Safety Lab
        </p>

        {/* Quick Links & Authenticated Personal Dataset Actions */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-[11px] font-medium text-slate-600">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              if (onOpenDashboard) onOpenDashboard();
            }}
            className="text-sky-700 hover:text-sky-800 hover:underline font-bold cursor-pointer"
          >
            {lang === 'en' ? 'My Records & Export' : 'என் பதிவுகள்'}
          </button>
          <span>·</span>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              if (onOpenFeedback) onOpenFeedback();
            }}
            className="text-sky-700 hover:text-sky-800 hover:underline font-semibold cursor-pointer"
          >
            {lang === 'en' ? 'Anonymous Feedback' : 'அநாமதேய கருத்து'}
          </button>
          <span>·</span>
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => handleAuthenticatedDownload('excel')}
            className="text-emerald-700 hover:text-emerald-800 hover:underline flex items-center gap-1 font-semibold cursor-pointer disabled:opacity-50"
          >
            <span>
              ⬇{' '}
              {downloading === 'excel'
                ? lang === 'en'
                  ? 'Preparing...'
                  : 'தயாராகிறது...'
                : lang === 'en'
                ? 'My Excel (.xlsx)'
                : 'எக்செல் பதிவிறக்கு'}
            </span>
          </button>
          <span>·</span>
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => handleAuthenticatedDownload('csv')}
            className="text-sky-700 hover:text-sky-800 hover:underline flex items-center gap-1 font-semibold cursor-pointer disabled:opacity-50"
          >
            <span>
              ⬇{' '}
              {downloading === 'csv'
                ? lang === 'en'
                  ? 'Preparing...'
                  : 'தயாராகிறது...'
                : lang === 'en'
                ? 'My CSV (.csv)'
                : 'சிஎஸ்வி பதிவிறக்கு'}
            </span>
          </button>
        </div>

        {downloadNotice && (
          <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 inline-block">
            {downloadNotice}
          </p>
        )}

        <p className="text-[11px] text-slate-400 pt-1">
          {lang === 'en'
            ? 'Educational prototype for nursing students. Follow institutional protocols and faculty guidance in real clinical practice.'
            : 'செவிலிய மாணவர்களுக்கான பயிற்சிக் கருவி. உண்மையான மருத்துவப் பணியில் உங்கள் மருத்துவமனை நெறிமுறைகளைப் பின்பற்றுங்கள்.'}
        </p>
      </div>
    </footer>
  );
};
