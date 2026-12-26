/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Language } from '../types/clinical';
import { Star, MessageSquare, Send, CheckCircle2, Lock, AlertCircle, RefreshCw } from 'lucide-react';
import confetti from 'canvas-confetti';
import { sound } from '../utils/audio';

interface FeedbackSectionProps {
  lang: Language;
}

const CATEGORIES_LIST = [
  { value: 'Overall Experience', ta: 'ஒட்டுமொத்த அனுபவம்' },
  { value: 'Learning Materials', ta: 'கற்றல் பொருட்கள்' },
  { value: 'Clinical Modules', ta: 'மருத்துவ தொகுதிகள்' },
  { value: 'Quiz and Assessments', ta: 'வினாடி வினா & மதிப்பீடு' },
  { value: 'Website Design', ta: 'இணையதள வடிவமைப்பு' },
  { value: 'Technical Issues', ta: 'தொழில்நுட்ப சிக்கல்கள்' },
];

export const FeedbackSection: React.FC<FeedbackSectionProps> = ({ lang }) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Overall Experience');
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [recommendation, setRecommendation] = useState<'Yes' | 'No' | 'Maybe'>('Yes');
  const [comments, setComments] = useState('');
  // Hidden honeypot field left empty by real users
  const [website, setWebsite] = useState('');
  const [formToken, setFormToken] = useState('');
  const [tokenLoading, setTokenLoading] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [submittedRefId, setSubmittedRefId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const fetchFormToken = useCallback(async () => {
    setTokenLoading(true);
    try {
      const res = await fetch('/api/feedback/form-token', { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && typeof json.token === 'string') {
        setFormToken(json.token);
      } else {
        setFormToken('');
      }
    } catch {
      setFormToken('');
    } finally {
      setTokenLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFormToken();
  }, [fetchFormToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmittedRefId(null);

    if (!comments.trim()) {
      setError(
        lang === 'en'
          ? 'Please enter your feedback comments before submitting.'
          : 'சமர்ப்பிக்கும் முன் உங்கள் கருத்துக்களை உள்ளிடவும்.'
      );
      return;
    }

    if (comments.trim().length > 2000) {
      setError(
        lang === 'en'
          ? 'Comments must be 2000 characters or fewer.'
          : 'கருத்துக்கள் 2000 எழுத்துக்களுக்கு மிகாமல் இருக்க வேண்டும்.'
      );
      return;
    }

    if (!formToken) {
      setError(
        lang === 'en'
          ? 'Security form token is missing. Please click Retry Form Token and try again.'
          : 'பாதுகாப்பு டோக்கன் இல்லை. தயவுசெய்து மீண்டும் முயற்சிக்கவும்.'
      );
      return;
    }

    setSubmitting(true);
    sound.playClick();

    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: name.trim(),
          category,
          rating,
          recommendation,
          comments: comments.trim(),
          formToken,
          website,
        }),
      });

      const json = await res.json().catch(() => ({}));

      if (!res.ok || !json.success) {
        if (res.status === 429) {
          throw new Error(
            json.error ||
              (lang === 'en'
                ? 'Too many feedback submissions recently. Please wait a few minutes and try again.'
                : 'அதிக முறை கருத்து சமர்ப்பிக்கப்பட்டுள்ளது. சில நிமிடங்கள் கழித்து மீண்டும் முயற்சிக்கவும்.')
          );
        }
        throw new Error(
          json.error ||
            (lang === 'en'
              ? 'Unable to save your feedback right now. Please try again.'
              : 'உங்கள் கருத்தை இப்போது சேமிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.')
        );
      }

      setSubmittedRefId(typeof json.id === 'string' ? json.id : 'submitted');
      sound.playSuccess();
      try {
        confetti({
          particleCount: 80,
          spread: 65,
          origin: { y: 0.6 },
        });
      } catch {
        // Non-fatal
      }

      setComments('');
      setName('');
      setRating(5);
      setRecommendation('Yes');
      setWebsite('');
      // Refresh form token for any future submission
      fetchFormToken();
    } catch (err: any) {
      sound.playCaution();
      setError(
        err?.message ||
          (lang === 'en'
            ? 'Failed to submit feedback. Please try again.'
            : 'கருத்து சமர்ப்பிப்பு தோல்வியடைந்தது.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-sky-900 via-sky-800 to-teal-900 text-white rounded-2xl p-7 sm:p-8 shadow-lg space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-sky-100 text-xs font-semibold border border-white/20">
          <MessageSquare className="w-3.5 h-3.5" />
          <span>{lang === 'en' ? 'Public Anonymous Feedback' : 'பொது அநாமதேய கருத்துப் படிவம்'}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          {lang === 'en' ? 'Share Your Learning Feedback' : 'உங்கள் கற்றல் கருத்தைப் பகிரவும்'}
        </h1>
        <p className="text-sky-100 text-sm leading-relaxed max-w-2xl">
          {lang === 'en'
            ? 'No login, email address, password, or registration is required. Your name is completely optional and defaults to "Anonymous".'
            : 'உள்நுழைவு, மின்னஞ்சல், கடவுச்சொல் அல்லது பதிவு தேவையில்லை. உங்கள் பெயர் விருப்பமானது மட்டுமே; காலியாக விட்டால் "Anonymous" எனப் பதிவு செய்யப்படும்.'}
        </p>
        <div className="inline-flex items-center gap-1.5 text-xs text-sky-200 pt-1">
          <Lock className="w-3.5 h-3.5" />
          <span>
            {lang === 'en'
              ? 'Submitted feedback is private and reviewed only by authorized faculty.'
              : 'சமர்ப்பிக்கப்பட்ட கருத்துக்கள் தனிப்பட்டவை மற்றும் அங்கீகரிக்கப்பட்ட ஆசிரியர்களால் மட்டுமே பார்க்கப்படும்.'}
          </span>
        </div>
      </div>

      {/* Confirmation Card */}
      {submittedRefId && (
        <div
          role="status"
          className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-sm">
                {lang === 'en'
                  ? 'Thank you! Your feedback has been submitted.'
                  : 'நன்றி! உங்கள் கருத்து வெற்றிகரமாக சமர்ப்பிக்கப்பட்டது.'}
              </div>
              <p className="text-xs text-emerald-800">
                {lang === 'en'
                  ? 'Authorized faculty will review your suggestion privately.'
                  : 'அங்கீகரிக்கப்பட்ட ஆசிரியர்கள் உங்கள் பரிந்துரையைத் தனிப்பட்ட முறையில் ஆய்வு செய்வார்கள்.'}
              </p>
              <div className="font-mono text-[11px] text-emerald-700 pt-1">
                {lang === 'en' ? 'Reference ID:' : 'குறிப்பு எண்:'}{' '}
                <span className="font-bold">{submittedRefId}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSubmittedRefId(null)}
            className="self-start sm:self-center px-3.5 py-2 rounded-xl bg-white border border-emerald-300 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
          >
            {lang === 'en' ? 'Submit Another' : 'மற்றொரு கருத்து'}
          </button>
        </div>
      )}

      {/* Feedback Form Card */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-md space-y-5">
        {error && (
          <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!tokenLoading && !formToken && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              {lang === 'en'
                ? 'Could not initialize the feedback form security token.'
                : 'படிவப் பாதுகாப்பு டோக்கனைத் தொடங்க முடியவில்லை.'}
            </span>
            <button
              type="button"
              onClick={fetchFormToken}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-300 font-semibold hover:bg-amber-100 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{lang === 'en' ? 'Retry' : 'மீண்டும்'}</span>
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Hidden honeypot input for anti-spam */}
          <div
            aria-hidden="true"
            style={{ position: 'absolute', left: '-10000px', top: 'auto', width: '1px', height: '1px', overflow: 'hidden' }}
          >
            <label htmlFor="feedback-website">Website</label>
            <input
              id="feedback-website"
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={e => setWebsite(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="feedback-name" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              {lang === 'en' ? 'Name (Optional)' : 'பெயர் (விருப்பமானது)'}
            </label>
            <input
              id="feedback-name"
              type="text"
              maxLength={100}
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder={lang === 'en' ? 'Leave blank to submit as Anonymous' : 'Anonymous ஆக சமர்ப்பிக்க காலியாக விடவும்'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none transition-all"
            />
          </div>

          <div>
            <label htmlFor="feedback-category" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              {lang === 'en' ? 'Feedback Category *' : 'கருத்து வகை *'}
            </label>
            <select
              id="feedback-category"
              value={category}
              onChange={e => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none transition-all bg-white"
              required
            >
              {CATEGORIES_LIST.map(cat => (
                <option key={cat.value} value={cat.value}>
                  {lang === 'en' ? cat.value : cat.ta}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              {lang === 'en' ? 'Star Rating (1–5) *' : 'நட்சத்திர மதிப்பீடு (1–5) *'} ({rating} / 5)
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map(star => (
                <button
                  type="button"
                  key={star}
                  aria-label={`${star} ${lang === 'en' ? 'stars' : 'நட்சத்திரம்'}`}
                  onClick={() => {
                    setRating(star);
                    sound.playClick();
                  }}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  className="p-1 transition-transform transform hover:scale-110 focus:outline-hidden cursor-pointer"
                >
                  <Star
                    className={`w-7 h-7 ${
                      (hoverRating || rating) >= star ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              {lang === 'en' ? 'Would you recommend this platform? *' : 'இந்த தளத்தை பரிந்துரைப்பீர்களா? *'}
            </label>
            <div className="grid grid-cols-3 gap-3">
              {(['Yes', 'No', 'Maybe'] as const).map(opt => (
                <button
                  type="button"
                  key={opt}
                  onClick={() => {
                    setRecommendation(opt);
                    sound.playClick();
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    recommendation === opt
                      ? 'bg-sky-900 text-white border-sky-900 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt === 'Yes'
                    ? lang === 'en'
                      ? 'Yes'
                      : 'ஆம்'
                    : opt === 'No'
                    ? lang === 'en'
                      ? 'No'
                      : 'இல்லை'
                    : lang === 'en'
                    ? 'Maybe'
                    : 'இருக்கலாம்'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="feedback-comments" className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                {lang === 'en' ? 'Comments & Suggestions *' : 'கருத்துக்கள் & பரிந்துரைகள் *'}
              </label>
              <span className="text-[11px] font-mono text-slate-400">{comments.length} / 2000</span>
            </div>
            <textarea
              id="feedback-comments"
              rows={4}
              maxLength={2000}
              value={comments}
              onChange={e => setComments(e.target.value)}
              placeholder={
                lang === 'en'
                  ? 'Share suggestions about the clinical modules, quizzes, tools, or translation...'
                  : 'தொகுதிகள், வினாடி வினாக்கள், கருவிகள் அல்லது மொழிபெயர்ப்பு குறித்த உங்கள் கருத்துக்களை எழுதவும்...'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none transition-all resize-none"
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting || tokenLoading || !formToken}
            className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-sky-900 hover:bg-sky-800 text-white font-bold text-sm shadow-md transition-all disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>
              {submitting
                ? lang === 'en'
                  ? 'Submitting Feedback...'
                  : 'கருத்து சமர்ப்பிக்கப்படுகிறது...'
                : lang === 'en'
                ? 'Submit Anonymous Feedback'
                : 'அநாமதேய கருத்தைச் சமர்ப்பி'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
