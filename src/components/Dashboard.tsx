import React, { useState } from 'react';
import { SessionResult, Language, SafetyModule } from '../types/clinical';
import {
  Award,
  FileText,
  Sparkles,
  Target,
  ShieldCheck,
  ArrowRight,
  Database,
  Download,
  FileSpreadsheet,
  Table,
  RefreshCw
} from 'lucide-react';
import { sound } from '../utils/audio';
import { getAccessToken, getAuthHeaders } from '../utils/supabaseClient';

interface DashboardProps {
  sessions: SessionResult[];
  modules: SafetyModule[];
  lang: Language;
  onViewCertificate: (session: SessionResult) => void;
  onRefreshSessions: () => void;
  onStartModule?: (mod: SafetyModule) => void;
  viewMode?: 'overview' | 'history' | 'certificates';
}

export const Dashboard: React.FC<DashboardProps> = ({
  sessions,
  modules,
  lang,
  onViewCertificate,
  onRefreshSessions,
  onStartModule,
  viewMode = 'overview',
}) => {
  const [showBackendTable, setShowBackendTable] = useState(false);
  const [backendRecords, setBackendRecords] = useState<SessionResult[]>([]);
  const [isLoadingBackend, setIsLoadingBackend] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const fetchBackendRecords = async () => {
    setIsLoadingBackend(true);
    setBackendError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        setBackendRecords([]);
        setBackendError(
          lang === 'en'
            ? 'Please sign in via the Sign In page to inspect your persisted database records.'
            : 'தரவுத்தளப் பதிவுகளைப் பார்க்க உங்கள் கணக்கில் உள்நுழையவும்.'
        );
        return;
      }

      const headers = await getAuthHeaders();
      const res = await fetch('/api/sessions', { headers });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to load persisted records from database.');
      }
      setBackendRecords(Array.isArray(json.data) ? json.data : []);
      onRefreshSessions();
    } catch (err: any) {
      setBackendRecords([]);
      setBackendError(err?.message || 'Failed to load backend dataset.');
    } finally {
      setIsLoadingBackend(false);
    }
  };

  const handleToggleBackendViewer = () => {
    sound.playClick();
    if (!showBackendTable) {
      fetchBackendRecords();
    }
    setShowBackendTable(prev => !prev);
  };

  const handleDownloadExcel = async () => {
    setExportError(null);
    sound.playClick();
    try {
      const token = await getAccessToken();
      if (!token) {
        setExportError(
          lang === 'en'
            ? 'Sign in required: authentic Supabase account session is needed to download Excel records.'
            : 'எக்செல் பதிவிறக்க உள்நுழைவு அவசியம்.'
        );
        return;
      }

      const headers = await getAuthHeaders();
      const res = await fetch('/api/download/excel', { headers });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to download official Excel export.');
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nursesafe_karaikal_clinical_dataset.xlsx';
      a.click();
      window.URL.revokeObjectURL(url);
      sound.playSuccess();
    } catch (err: any) {
      setExportError(err?.message || 'Excel export failed.');
    }
  };

  const handleDownloadCSV = async () => {
    setExportError(null);
    sound.playClick();
    try {
      const token = await getAccessToken();
      if (!token) {
        setExportError(
          lang === 'en'
            ? 'Sign in required: authentic Supabase account session is needed to download CSV records.'
            : 'சிஎஸ்வி பதிவிறக்க உள்நுழைவு அவசியம்.'
        );
        return;
      }

      const headers = await getAuthHeaders();
      const res = await fetch('/api/download/csv', { headers });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to download official CSV export.');
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'clinical_sessions_dataset.csv';
      a.click();
      window.URL.revokeObjectURL(url);
      sound.playSuccess();
    } catch (err: any) {
      setExportError(err?.message || 'CSV export failed.');
    }
  };

  const catalogModuleMap = new Map(modules.map(m => [m.id, m.questions.length]));
  const totalCatalogQuestions = modules.reduce((acc, m) => acc + m.questions.length, 0);

  // Unique modules completed and unique question coverage (strictly <= 45)
  const completedModuleIds = new Set(
    sessions.map(s => s.moduleId).filter(id => catalogModuleMap.has(id))
  );
  const completedModulesCount = completedModuleIds.size;
  const uniqueCoveredQuestions = Math.min(
    totalCatalogQuestions,
    Array.from(completedModuleIds).reduce((acc, id) => acc + (catalogModuleMap.get(id) || 0), 0)
  );
  const coveragePercent =
    totalCatalogQuestions > 0
      ? Math.min(100, Math.round((uniqueCoveredQuestions / totalCatalogQuestions) * 100))
      : 0;

  // Persisted attempts, marks scored, accuracy, and points
  const totalAttempts = sessions.length;
  const totalAttemptedQuestions = sessions.reduce((acc, s) => acc + s.totalQuestions, 0);
  const totalMarksScored = sessions.reduce((acc, s) => acc + s.score, 0);
  const totalPoints = sessions.reduce((acc, s) => acc + (s.points || s.score * 10), 0);
  const overallAccuracy =
    totalAttemptedQuestions > 0 ? Math.round((totalMarksScored / totalAttemptedQuestions) * 100) : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
            <span className="text-xs font-bold uppercase tracking-wider text-sky-800">
              {lang === 'en' ? 'Personal Learning Track' : 'சுய முன்னேற்றப் பதிவேடு'}
            </span>
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900 mt-0.5">
            {viewMode === 'history'
              ? lang === 'en'
                ? 'My Quiz History & Records'
                : 'என் தேர்வு வரலாறு & பதிவுகள்'
              : viewMode === 'certificates'
              ? lang === 'en'
                ? 'My Earned Safety Certificates'
                : 'என் பாதுகாப்பு சான்றிதழ்கள்'
              : lang === 'en'
              ? 'My Marks & Competency Progress'
              : 'என் மதிப்பெண்கள் & தேர்ச்சி நிலை'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'en'
              ? 'Your personal, verified assessment records stored securely under your account.'
              : 'உங்கள் கணக்கில் பாதுகாப்பாக சேமிக்கப்பட்டுள்ள தனிப்பட்ட, சரிபார்க்கப்பட்ட மதிப்பீட்டுப் பதிவுகள்.'}
          </p>
        </div>

        <div className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl shadow-xs">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span>{lang === 'en' ? 'Personal Records (Read-Only)' : 'தனிப்பட்ட பதிவுகள் (பார்வை மட்டும்)'}</span>
        </div>
      </div>

      {/* Persisted Curriculum Coverage Progress Bar */}
      {viewMode === 'overview' && (
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-800">
              {lang === 'en' ? 'Persisted Curriculum Coverage' : 'சேமிக்கப்பட்ட பாடத்திட்ட முன்னேற்றம்'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-mono font-bold text-xs">
              {uniqueCoveredQuestions} / {totalCatalogQuestions} {lang === 'en' ? 'unique questions' : 'தனிப்பட்ட வினாக்கள்'}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">
              {lang === 'en' ? 'Marks:' : 'மதிப்பெண்:'}{' '}
              <strong className="text-sky-950 font-mono text-sm">{totalMarksScored}</strong> / {totalAttemptedQuestions}
            </span>
            <span className="font-mono font-extrabold text-sky-900 text-base">{coveragePercent}%</span>
          </div>
        </div>

        <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden border border-slate-200/60">
          <div
            className="h-full bg-gradient-to-r from-sky-600 via-sky-500 to-indigo-600 rounded-full transition-all duration-500"
            style={{ width: `${coveragePercent}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>{lang === 'en' ? 'Initial Point: 0%' : 'தொடக்க நிலை: 0%'}</span>
          <span>
            {totalAttempts === 0
              ? (lang === 'en' ? 'Ready to begin – start any module to earn marks' : 'பயிற்சியைத் தொடங்கி மதிப்பெண்களைப் பெறுங்கள்')
              : `${completedModulesCount}/${modules.length} ${lang === 'en' ? 'modules' : 'பிரிவுகள்'} · ${lang === 'en' ? 'Accuracy:' : 'துல்லியம்:'} ${overallAccuracy}%`}
          </span>
          <span>{lang === 'en' ? `Goal: ${totalCatalogQuestions} Questions (100%)` : `இலக்கு: ${totalCatalogQuestions} வினாக்கள்`}</span>
        </div>
      </div>
      )}

      {/* 4 Clean Metric Cards */}
      {viewMode !== 'certificates' && (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 block mb-1">
            {lang === 'en' ? 'Completed Modules' : 'முடித்த பிரிவுகள்'}
          </span>
          <span className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900">
            {completedModulesCount}
            <span className="text-slate-400 text-sm font-normal"> / {modules.length}</span>
          </span>
          <span className="text-[11px] text-slate-400 block mt-0.5">
            {totalAttempts}{' '}
            {totalAttempts === 1
              ? lang === 'en'
                ? 'saved attempt'
                : 'சேமித்த முயற்சி'
              : lang === 'en'
              ? 'saved attempts'
              : 'சேமித்த முயற்சிகள்'}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 block mb-1">
            {lang === 'en' ? 'Marks Scored' : 'பெற்ற மதிப்பெண்'}
          </span>
          <span className="text-2xl sm:text-3xl font-extrabold font-mono text-sky-900">
            {totalMarksScored}
            <span className="text-slate-400 text-sm font-normal"> / {totalAttemptedQuestions > 0 ? totalAttemptedQuestions : totalCatalogQuestions}</span>
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 block mb-1">
            {lang === 'en' ? 'Overall Accuracy' : 'சராசரி சதவீதம்'}
          </span>
          <span className={`text-2xl sm:text-3xl font-extrabold font-mono ${overallAccuracy >= 80 ? 'text-emerald-700' : 'text-slate-900'}`}>
            {overallAccuracy}%
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 block mb-1">
            {lang === 'en' ? 'Points Earned' : 'மொத்த புள்ளிகள்'}
          </span>
          <div className="flex items-center justify-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span className="text-2xl sm:text-3xl font-extrabold font-mono text-amber-950">
              {totalPoints}
            </span>
          </div>
        </div>
      </div>
      )}

      {/* Backend Real-Time Dataset & Export Hub */}
      {viewMode !== 'certificates' && (
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-sky-950 text-white rounded-2xl p-5 sm:p-6 shadow-md space-y-4 border border-slate-700">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sky-400 text-xs font-bold uppercase tracking-wider">
              <Database className="w-4 h-4" />
              <span>{lang === 'en' ? 'Authenticated Clinical Dataset' : 'அங்கீகரிக்கப்பட்ட மருத்துவ தரவுத்தொகுப்பு'}</span>
            </div>
            <h3 className="text-lg font-bold text-white">
              {lang === 'en' ? 'Verified Session Records & Real-Time Export' : 'சரிபார்க்கப்பட்ட பதிவுகள் & பதிவிறக்கம்'}
            </h3>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              {lang === 'en'
                ? 'Inspect and export your own verified assessment records as Excel (.xlsx) or CSV (.csv).'
                : 'உங்கள் சரிபார்க்கப்பட்ட மதிப்பெண் பதிவுகளை எக்செல் (.xlsx) அல்லது சிஎஸ்வி (.csv) வடிவில் பதிவிறக்கலாம்.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:self-center shrink-0">
            <button
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-xs cursor-pointer active:scale-95"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{lang === 'en' ? 'Download Excel (.xlsx)' : 'எக்செல் பதிவிறக்கு (.xlsx)'}</span>
            </button>

            <button
              onClick={handleDownloadCSV}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors border border-slate-700 cursor-pointer active:scale-95"
            >
              <Download className="w-4 h-4" />
              <span>{lang === 'en' ? 'Download CSV (.csv)' : 'சிஎஸ்வி பதிவிறக்கு (.csv)'}</span>
            </button>

            <button
              onClick={handleToggleBackendViewer}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-semibold text-xs bg-sky-600 hover:bg-sky-500 text-white transition-colors cursor-pointer"
            >
              <Table className="w-3.5 h-3.5" />
              <span>{showBackendTable ? (lang === 'en' ? 'Close Table' : 'அட்டவணையை மூடு') : (lang === 'en' ? 'Inspect Table' : 'அட்டவணையைத் திற')}</span>
            </button>
          </div>
        </div>

        {exportError && (
          <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-700/80 text-rose-200 text-xs font-medium">
            {exportError}
          </div>
        )}

        {/* In-app Table Inspector */}
        {showBackendTable && (
          <div className="pt-4 border-t border-slate-700 space-y-3 animate-in fade-in duration-200">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400 font-mono">
                {lang === 'en' ? 'Live Backend Records:' : 'பின்னணி பதிவுகள்:'}{' '}
                <strong className="text-white">{backendRecords.length}</strong>
              </span>
              <button
                onClick={fetchBackendRecords}
                disabled={isLoadingBackend}
                className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingBackend ? 'animate-spin' : ''}`} />
                <span>{lang === 'en' ? 'Refresh' : 'புதுப்பி'}</span>
              </button>
            </div>

            {backendError && (
              <div className="p-3 rounded-xl bg-amber-950/70 border border-amber-700/80 text-amber-200 text-xs font-medium">
                {backendError}
              </div>
            )}

            <div className="overflow-x-auto max-h-72 rounded-xl border border-slate-700 bg-slate-950/60">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800/80 text-slate-300 sticky top-0 border-b border-slate-700">
                  <tr>
                    <th className="p-2.5 font-semibold">Session ID</th>
                    <th className="p-2.5 font-semibold">Date & Time</th>
                    <th className="p-2.5 font-semibold">Learner Name</th>
                    <th className="p-2.5 font-semibold">Age</th>
                    <th className="p-2.5 font-semibold">Module</th>
                    <th className="p-2.5 font-semibold">Marks</th>
                    <th className="p-2.5 font-semibold">Accuracy</th>
                    <th className="p-2.5 font-semibold">Points</th>
                    <th className="p-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {backendRecords.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-6 text-slate-400">
                        {isLoadingBackend
                          ? (lang === 'en' ? 'Loading backend records...' : 'ஏற்றப்படுகிறது...')
                          : (lang === 'en' ? 'No records stored in backend yet. Complete any module to record data.' : 'பதிவுகள் எதுவும் இல்லை.')}
                      </td>
                    </tr>
                  ) : (
                    backendRecords.map((r, i) => (
                      <tr key={r.id || i} className="hover:bg-slate-800/50 transition-colors">
                        <td className="p-2.5 font-mono text-[11px] text-slate-400">{r.id}</td>
                        <td className="p-2.5 text-slate-300">{new Date(r.timestamp).toLocaleDateString()}</td>
                        <td className="p-2.5 font-semibold text-white">{r.studentName}</td>
                        <td className="p-2.5 text-slate-300">{r.age !== undefined ? r.age : 'N/A'}</td>
                        <td className="p-2.5 text-sky-300 font-medium">{r.moduleTitle}</td>
                        <td className="p-2.5 font-mono font-bold text-white">{r.score} / {r.totalQuestions}</td>
                        <td className="p-2.5 font-mono font-bold text-emerald-400">{r.percentage}%</td>
                        <td className="p-2.5 font-mono text-amber-300">{r.points || r.score * 10}</td>
                        <td className="p-2.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            r.passed ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-amber-950 text-amber-400 border border-amber-800'
                          }`}>
                            {r.passed ? 'PASS' : 'RETRY'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Topic Mastery Breakdown */}
      {viewMode === 'overview' && (
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-sky-700" />
            <h3 className="text-sm font-bold text-slate-900">
              {lang === 'en' ? 'Module Mastery Breakdown' : 'பிரிவுவாரியான தேர்ச்சி'}
            </h3>
          </div>
          <span className="text-xs text-slate-500 font-medium">
            {modules.length} {lang === 'en' ? 'Modules' : 'பிரிவுகள்'} · {totalCatalogQuestions} {lang === 'en' ? 'Questions' : 'வினாக்கள்'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {modules.map(mod => {
            const modSessions = sessions
              .filter(s => s.moduleId === mod.id)
              .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
            const latestAttempt = modSessions[0] || null;
            const attemptCount = modSessions.length;
            const pct = latestAttempt ? latestAttempt.percentage : null;

            return (
              <div key={mod.id} className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
                <div className="flex items-start justify-between gap-2 text-xs">
                  <div>
                    <h4 className="text-slate-900 font-bold text-sm">{mod.title[lang]}</h4>
                    <span className="text-slate-500 text-[11px]">{mod.subtitle[lang]}</span>
                  </div>
                  <span className="font-mono font-bold text-sky-950 shrink-0 text-sm">
                    {pct !== null ? `${pct}%` : '0%'}
                  </span>
                </div>

                <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      (pct || 0) >= 80 ? 'bg-emerald-600' : 'bg-sky-600'
                    }`}
                    style={{ width: `${pct || 0}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  <span>
                    {latestAttempt
                      ? `${latestAttempt.score}/${latestAttempt.totalQuestions} ${lang === 'en' ? 'marks (latest)' : 'மதிப்பெண் (சமீபத்திய)'} · ${attemptCount} ${
                          attemptCount === 1
                            ? lang === 'en'
                              ? 'attempt'
                              : 'முயற்சி'
                            : lang === 'en'
                            ? 'attempts'
                            : 'முயற்சிகள்'
                        }`
                      : `${mod.questions.length} ${lang === 'en' ? 'questions available' : 'வினாக்கள் உள்ளன'}`}
                  </span>
                  {onStartModule && (
                    <button
                      onClick={() => {
                        sound.playClick();
                        onStartModule(mod);
                      }}
                      className="text-sky-700 hover:text-sky-900 font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{pct !== null ? (lang === 'en' ? 'Retake' : 'மீண்டும் செய்') : (lang === 'en' ? 'Start' : 'தொடங்கு')}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* Completed Certifications & Attempt History */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">
              {lang === 'en' ? 'Safety Certifications Earned' : 'பெற்ற சான்றிதழ்கள்'}
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            {sessions.filter(s => s.passed).length} {lang === 'en' ? 'unlocked' : 'பெறப்பட்டது'}
          </span>
        </div>

        {sessions.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400 space-y-2 border border-dashed border-slate-200 rounded-xl">
            <ShieldCheck className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="max-w-md mx-auto">
              {lang === 'en'
                ? 'Your session started at 0. Answer module questions with 80% or higher to unlock official competency certificates.'
                : 'உங்கள் பயிற்சி 0-ல் தொடங்கியது. 80% அல்லது அதற்கு மேல் மதிப்பெண் பெற்று சான்றிதழ்களைத் திறக்கவும்.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {(viewMode === 'certificates' ? sessions.filter(s => s.passed) : sessions).length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 space-y-2 border border-dashed border-slate-200 rounded-xl">
                <Award className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="max-w-md mx-auto">
                  {lang === 'en'
                    ? 'No passed certificates yet. Score 80% or higher on any graded module to earn your certificate.'
                    : 'இன்னும் சான்றிதழ்கள் இல்லை. 80% அல்லது அதற்கு மேல் மதிப்பெண் பெற்று சான்றிதழைப் பெறுங்கள்.'}
                </p>
              </div>
            ) : (
            (viewMode === 'certificates' ? sessions.filter(s => s.passed) : sessions).map(s => (
              <div
                key={s.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">{s.moduleTitle}</span>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      s.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {s.passed ? (lang === 'en' ? 'PASSED' : 'தேர்ச்சி') : (lang === 'en' ? 'RETRY' : 'மீண்டும் செய்')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 font-medium">
                    <span>
                      {lang === 'en' ? 'Learner:' : 'பெயர்:'} <strong>{s.studentName}</strong>
                      {s.age !== undefined && <span> ({s.age} yrs)</span>}
                    </span>
                    <span>·</span>
                    <span className="font-mono text-sky-950 font-bold">
                      {s.score} / {s.totalQuestions} ({s.percentage}%)
                    </span>
                    <span>·</span>
                    <span>{new Date(s.timestamp).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {s.passed && (
                    <button
                      onClick={() => {
                        sound.playClick();
                        onViewCertificate(s);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-xs cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{lang === 'en' ? 'View Certificate' : 'சான்றிதழ்'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
