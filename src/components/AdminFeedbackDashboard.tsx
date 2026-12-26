/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Language } from '../types/clinical';
import { ShieldCheck, Star, Search, Download, Trash2, CheckCircle, ArrowLeft, RefreshCw, AlertCircle, AlertTriangle } from 'lucide-react';
import { sound } from '../utils/audio';
import { getAuthHeaders } from '../utils/supabaseClient';

interface AdminFeedbackDashboardProps {
  lang: Language;
  onBackToApp: () => void;
  onUnauthorized?: () => void;
}

export const AdminFeedbackDashboard: React.FC<AdminFeedbackDashboardProps> = ({
  lang,
  onBackToApp,
  onUnauthorized,
}) => {
  const [feedbackList, setFeedbackList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [auditWarning, setAuditWarning] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name?: string; category?: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (!deleteTarget) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingId) {
        setDeleteTarget(null);
        setDeleteError('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteTarget, deletingId]);

  const fetchAdminFeedback = useCallback(async () => {
    setLoading(true);
    setActionError('');
    setAuditWarning('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/feedback', { headers, cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized?.();
        return;
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || (lang === 'en' ? 'Failed to load feedback records from database.' : 'கருத்துப் பதிவுகளை ஏற்ற முடியவில்லை.'));
      }
      setFeedbackList(Array.isArray(json.data) ? json.data : []);
    } catch (err: any) {
      setActionError(err?.message || (lang === 'en' ? 'Unable to retrieve feedback records.' : 'கருத்துப் பதிவுகளைப் பெற முடியவில்லை.'));
      setFeedbackList([]);
    } finally {
      setLoading(false);
    }
  }, [lang, onUnauthorized]);

  useEffect(() => {
    fetchAdminFeedback();
  }, [fetchAdminFeedback]);

  const handleMarkReviewed = async (id: string) => {
    sound.playClick();
    setActionError('');
    setAuditWarning('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/feedback/${id}/review`, {
        method: 'PATCH',
        headers
      });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized?.();
        return;
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to mark feedback as reviewed.');
      }
      if (json.auditLogged === false && json.warning) {
        setAuditWarning(json.warning);
      }
      setFeedbackList(prev => prev.map(item => (item.id === id ? { ...item, status: 'Reviewed' } : item)));
    } catch (err: any) {
      sound.playCaution();
      setActionError(err?.message || 'Failed to update review status.');
    }
  };

  const requestDelete = (item: any) => {
    sound.playClick();
    setDeleteError('');
    setDeleteTarget({ id: item.id, name: item.name, category: item.category });
  };

  const cancelDelete = () => {
    if (deletingId) return;
    setDeleteTarget(null);
    setDeleteError('');
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deletingId) return;
    const id = deleteTarget.id;
    sound.playCaution();
    setDeletingId(id);
    setDeleteError('');
    setActionError('');
    setAuditWarning('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/feedback/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers
      });
      if (res.status === 401 || res.status === 403) {
        setDeleteTarget(null);
        onUnauthorized?.();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(
          json.error ||
            (lang === 'en' ? 'Failed to delete feedback record.' : 'கருத்துப் பதிவை நீக்க முடியவில்லை.')
        );
      }
      if (json.auditLogged === false && json.warning) {
        setAuditWarning(json.warning);
      }
      setFeedbackList(prev => prev.filter(item => item.id !== id));
      setDeleteTarget(null);
    } catch (err: any) {
      const msg =
        err?.message ||
        (lang === 'en' ? 'Failed to delete record.' : 'பதிவை நீக்க முடியவில்லை.');
      setDeleteError(msg);
      setActionError(msg);
    } finally {
      setDeletingId(null);
    }
  };

  const escapeCsvCell = (value: unknown) => {
    const str = String(value ?? '');
    const neutralized = /^[\t\r\n ]*[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };

  const handleExportCSV = () => {
    sound.playClick();
    const headers = 'Feedback_ID,Student_Name,Category,Rating,Recommendation,Status,Timestamp,Comments\n';
    const rows = feedbackList
      .map(f =>
        [
          escapeCsvCell(f.id),
          escapeCsvCell(f.name || ''),
          escapeCsvCell(f.category || ''),
          Number(f.rating) || 0,
          escapeCsvCell(f.recommendation || 'Yes'),
          escapeCsvCell(f.status || 'Pending'),
          escapeCsvCell(f.timestamp),
          escapeCsvCell(f.comments || '')
        ].join(',')
      )
      .join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'student_feedback_export.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const totalSubmissions = feedbackList.length;
  const avgRating =
    totalSubmissions > 0
      ? (feedbackList.reduce((acc, f) => acc + (f.rating || 0), 0) / totalSubmissions).toFixed(1)
      : '—';
  const positiveCount = feedbackList.filter(f => f.rating >= 4 || f.recommendation === 'Yes').length;
  const pendingCount = feedbackList.filter(f => (f.status || 'Pending') === 'Pending').length;

  const filteredList = feedbackList.filter(f => {
    const matchesSearch =
      (f.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (f.comments || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (f.category || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = categoryFilter === 'All' || f.category === categoryFilter;
    const matchesStatus = statusFilter === 'All' || (f.status || 'Pending') === statusFilter;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-sky-950 to-indigo-950 text-white rounded-2xl p-8 shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-semibold mb-3 border border-amber-500/30">
            <ShieldCheck className="w-3.5 h-3.5" />
            {lang === 'en' ? 'Authenticated Admin Route · /admin/feedback' : 'பாதுகாக்கப்பட்ட நிர்வாகி பக்கம்'}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {lang === 'en' ? 'Student Feedback Admin Dashboard' : 'மாணவர் கருத்து நிர்வாகி டாஷ்போர்டு'}
          </h1>
          <p className="text-slate-300 mt-1 text-sm">
            {lang === 'en'
              ? 'Server-verified administrator access to monitor ratings, review submissions, and audit changes.'
              : 'மதிப்பீடுகள் மற்றும் கருத்துக்களை நிர்வகிக்கும் பக்கம்.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={fetchAdminFeedback}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all border border-white/20 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {lang === 'en' ? 'Refresh Records' : 'புதுப்பிக்க'}
          </button>
          <button
            onClick={handleExportCSV}
            disabled={feedbackList.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md transition-all cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {lang === 'en' ? 'Export CSV' : 'CSV பதிவிறக்கம்'}
          </button>
          <button
            onClick={onBackToApp}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {lang === 'en' ? 'Overview' : 'சுருக்கம்'}
          </button>
        </div>
      </div>

      {auditWarning && (
        <div
          role="status"
          className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{auditWarning}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center font-bold text-lg">
            📊
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {lang === 'en' ? 'Total Submissions' : 'மொத்த பதிவுகள்'}
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{totalSubmissions}</div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold text-lg">
            ★
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {lang === 'en' ? 'Average Star Rating' : 'சராசரி மதிப்பீடு'}
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1 flex items-center gap-1">
              {avgRating} <span className="text-xs font-normal text-slate-500">/ 5.0</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-lg">
            👍
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {lang === 'en' ? 'Positive Feedback' : 'நேர்மறை கருத்துக்கள்'}
            </div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1">{positiveCount}</div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold text-lg">
            ⏳
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {lang === 'en' ? 'Pending Review' : 'நிலுவையில் உள்ளவை'}
            </div>
            <div className="text-2xl font-extrabold text-amber-800 mt-1">{pendingCount}</div>
          </div>
        </div>
      </div>

      {/* Search and Filters Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={lang === 'en' ? 'Search by student name or comments...' : 'மாணவர் பெயர் அல்லது கருத்துகளைத் தேடுங்கள்...'}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
          />
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <select
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium bg-white focus:ring-2 focus:ring-sky-500 outline-none"
          >
            <option value="All">All Categories</option>
            <option value="Overall Experience">Overall Experience</option>
            <option value="Learning Materials">Learning Materials</option>
            <option value="Clinical Modules">Clinical Modules</option>
            <option value="Quiz and Assessments">Quiz and Assessments</option>
            <option value="Website Design">Website Design</option>
            <option value="Technical Issues">Technical Issues</option>
          </select>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium bg-white focus:ring-2 focus:ring-sky-500 outline-none"
          >
            <option value="All">All Status</option>
            <option value="Pending">Pending</option>
            <option value="Reviewed">Reviewed</option>
          </select>
        </div>
      </div>

      {/* Feedback Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden">
        {loading ? (
          <div className="p-16 text-center text-slate-400 text-sm">
            {lang === 'en' ? 'Loading student feedback records...' : 'தரவுகள் ஏற்றப்படுகின்றன...'}
          </div>
        ) : filteredList.length === 0 ? (
          <div className="p-16 text-center text-slate-400 text-sm">
            <AlertCircle className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            {lang === 'en' ? 'No matching feedback records found.' : 'பதிவுகள் எதுவும் இல்லை.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                  <th className="py-3.5 px-4 font-bold">Student / ID</th>
                  <th className="py-3.5 px-4 font-bold">Category</th>
                  <th className="py-3.5 px-4 font-bold">Rating</th>
                  <th className="py-3.5 px-4 font-bold">Recommend</th>
                  <th className="py-3.5 px-4 font-bold">Comments</th>
                  <th className="py-3.5 px-4 font-bold">Date & Time</th>
                  <th className="py-3.5 px-4 font-bold">Status</th>
                  <th className="py-3.5 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredList.map(item => (
                  <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-4 px-4 font-bold text-slate-900 whitespace-nowrap">
                      {item.name}
                      <div className="font-mono text-[10px] text-slate-400 font-normal">ID: {item.id}</div>
                    </td>
                    <td className="py-4 px-4">
                      <span className="inline-block px-2.5 py-1 bg-sky-50 text-sky-800 rounded-md text-xs font-semibold">
                        {item.category}
                      </span>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1 text-amber-500 font-bold">
                        <span>{item.rating}</span>
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                      </div>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold ${
                          item.recommendation === 'Yes' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {item.recommendation || 'Yes'}
                      </span>
                    </td>
                    <td className="py-4 px-4 max-w-xs text-slate-700 text-xs">
                      <p className="line-clamp-2">"{item.comments}"</p>
                    </td>
                    <td className="py-4 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(item.timestamp).toLocaleString()}
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                          (item.status || 'Pending') === 'Reviewed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.status || 'Pending'}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-right whitespace-nowrap space-x-2">
                      {(item.status || 'Pending') === 'Pending' && (
                        <button
                          onClick={() => handleMarkReviewed(item.id)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-xs transition-all cursor-pointer inline-flex items-center gap-1"
                          title="Mark as Reviewed"
                        >
                          <CheckCircle className="w-3 h-3" />
                          Review
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={deletingId !== null}
                        onClick={() => requestDelete(item)}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold shadow-xs transition-all cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                        title={lang === 'en' ? 'Delete Feedback' : 'கருத்தை நீக்கு'}
                      >
                        <Trash2 className="w-3 h-3" />
                        {lang === 'en' ? 'Delete' : 'நீக்கு'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Accessible In-App Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={e => {
            if (e.target === e.currentTarget) cancelDelete();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-feedback-title"
            aria-describedby="delete-feedback-desc"
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h2 id="delete-feedback-title" className="text-base font-extrabold text-slate-900">
                  {lang === 'en' ? 'Delete Feedback Record?' : 'கருத்துப் பதிவை நீக்கவா?'}
                </h2>
                <p id="delete-feedback-desc" className="text-xs text-slate-600 leading-relaxed">
                  {lang === 'en'
                    ? 'This action permanently removes the selected feedback entry and records an audit event.'
                    : 'இந்த நடவடிக்கை தேர்ந்தெடுக்கப்பட்ட கருத்துப் பதிவை நிரந்தரமாக நீக்கி தணிக்கைப் பதிவில் சேர்க்கும்.'}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div className="font-semibold text-slate-900">{deleteTarget.name || 'Anonymous'}</div>
              {deleteTarget.category && <div className="text-slate-600">{deleteTarget.category}</div>}
              <div className="font-mono text-[11px] text-slate-500">ID: {deleteTarget.id}</div>
            </div>

            {deleteError && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingId !== null}
                onClick={cancelDelete}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {lang === 'en' ? 'Cancel' : 'ரத்து செய்'}
              </button>
              <button
                type="button"
                disabled={deletingId !== null}
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {deletingId
                    ? lang === 'en'
                      ? 'Deleting...'
                      : 'நீக்கப்படுகிறது...'
                    : lang === 'en'
                    ? 'Delete Feedback'
                    : 'கருத்தை நீக்கு'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
