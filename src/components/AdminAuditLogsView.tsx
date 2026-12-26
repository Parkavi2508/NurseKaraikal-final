import React, { useState, useEffect, useCallback } from 'react';
import { Language } from '../types/clinical';
import { getAuthHeaders } from '../utils/supabaseClient';
import { ScrollText, RefreshCw, AlertCircle } from 'lucide-react';
import { sound } from '../utils/audio';

interface AuditLogEntry {
  id: string;
  admin_id: string | null;
  action: string;
  target_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

interface AdminAuditLogsViewProps {
  lang: Language;
  onUnauthorized?: () => void;
}

export const AdminAuditLogsView: React.FC<AdminAuditLogsViewProps> = ({ lang, onUnauthorized }) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/audit-logs', { headers, cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized?.();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || (lang === 'en' ? 'Failed to load audit logs.' : 'தணிக்கைப் பதிவுகளை ஏற்ற முடியவில்லை.'));
      }
      setLogs(Array.isArray(json.data) ? json.data : []);
    } catch (err: any) {
      setError(err?.message || (lang === 'en' ? 'Unable to load audit logs.' : 'தணிக்கைப் பதிவுகளை ஏற்ற முடியவில்லை.'));
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [lang, onUnauthorized]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            {lang === 'en' ? 'Security & Compliance' : 'பாதுகாப்பு & இணக்கம்'}
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
            <ScrollText className="w-6 h-6 text-slate-800" />
            <span>{lang === 'en' ? 'Admin Audit Logs (Read-Only)' : 'நிர்வாகி தணிக்கைப் பதிவுகள் (பார்வை மட்டும்)'}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'en'
              ? 'Latest 200 privileged administrative events recorded by the server.'
              : 'சேவையகத்தால் பதிவு செய்யப்பட்ட சமீபத்திய 200 நிர்வாக நடவடிக்கைகள்.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            sound.playClick();
            loadLogs();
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

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-14 text-center text-sm text-slate-500">
            {lang === 'en' ? 'Loading audit logs...' : 'தணிக்கைப் பதிவுகள் ஏற்றப்படுகின்றன...'}
          </div>
        ) : logs.length === 0 ? (
          <div className="p-14 text-center text-sm text-slate-400">
            {lang === 'en' ? 'No audit log entries recorded yet.' : 'தணிக்கைப் பதிவுகள் எதுவும் இல்லை.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 font-bold">{lang === 'en' ? 'Timestamp' : 'நேரம்'}</th>
                  <th className="py-3 px-4 font-bold">{lang === 'en' ? 'Admin ID' : 'நிர்வாகி ID'}</th>
                  <th className="py-3 px-4 font-bold">{lang === 'en' ? 'Action' : 'நடவடிக்கை'}</th>
                  <th className="py-3 px-4 font-bold">{lang === 'en' ? 'Target' : 'இலக்கு'}</th>
                  <th className="py-3 px-4 font-bold">{lang === 'en' ? 'Details' : 'விவரங்கள்'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {log.admin_id || '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono font-bold text-[11px]">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-sky-900 whitespace-nowrap">
                      {log.target_id || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600 max-w-xs truncate">
                      {log.details ? JSON.stringify(log.details) : '—'}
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
