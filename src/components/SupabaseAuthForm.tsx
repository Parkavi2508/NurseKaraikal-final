import React, { useState } from 'react';
import { ShieldCheck, LogIn, UserPlus, AlertCircle, Info } from 'lucide-react';
import { AuthUser, Language } from '../types/clinical';
import { supabaseClient, isSupabaseAuthConfigured } from '../utils/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { sound } from '../utils/audio';

interface SupabaseAuthFormProps {
  lang: Language;
  onAuthenticated: (user: AuthUser) => void;
  onCancel?: () => void;
  redirectNotice?: string | null;
}

export const SupabaseAuthForm: React.FC<SupabaseAuthFormProps> = ({
  lang,
  onAuthenticated,
  onCancel,
  redirectNotice,
}) => {
  const { refreshAuth } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (!supabaseClient || !isSupabaseAuthConfigured) {
      setError(
        lang === 'en'
          ? 'Sign-in service is not configured yet. Please contact your institution administrator.'
          : 'உள்நுழைவு சேவை இன்னும் கட்டமைக்கப்படவில்லை. நிறுவன நிர்வாகியைத் தொடர்பு கொள்ளவும்.'
      );
      return;
    }

    setLoading(true);
    sound.playClick();

    try {
      let accessToken: string | undefined;

      if (isSignUp) {
        const { data, error: signUpErr } = await supabaseClient.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpErr) throw signUpErr;

        if (!data.session) {
          setInfo(
            lang === 'en'
              ? 'Account created. Please check your email to confirm your student account before signing in.'
              : 'கணக்கு உருவாக்கப்பட்டது. உள்நுழைய உங்கள் மின்னஞ்சலைச் சரிபார்க்கவும்.'
          );
          setIsSignUp(false);
          return;
        }
        accessToken = data.session.access_token;
      } else {
        const { data, error: signInErr } = await supabaseClient.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        if (!data.session?.access_token) {
          throw new Error(
            lang === 'en'
              ? 'Authentication did not return an active session.'
              : 'அங்கீகாரம் செயலில் உள்ள அமர்வை வழங்கவில்லை.'
          );
        }
        accessToken = data.session.access_token;
      }

      const verifiedUser = await refreshAuth(accessToken);
      if (!verifiedUser) {
        await supabaseClient.auth.signOut().catch(() => undefined);
        throw new Error(
          lang === 'en'
            ? 'Unable to verify your account with the server. Please try again in a moment.'
            : 'சேவையகத்துடன் உங்கள் கணக்கைச் சரிபார்க்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
        );
      }

      sound.playSuccess();
      onAuthenticated(verifiedUser);
    } catch (err: any) {
      sound.playCaution();
      setError(
        err?.message ||
          (lang === 'en' ? 'Authentication failed. Please check your credentials.' : 'உள்நுழைவு தோல்வியடைந்தது.')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto bg-white p-8 rounded-2xl border border-slate-200 shadow-xl space-y-6">
      <div className="text-center space-y-2">
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto shadow-inner bg-sky-50 text-sky-700">
          <ShieldCheck className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">
          {isSignUp
            ? lang === 'en'
              ? 'Create Student Account'
              : 'மாணவர் கணக்கு பதிவு'
            : lang === 'en'
            ? 'Sign In to NurseSafe Karaikal'
            : 'நர்செஃப் காரைக்கால் உள்நுழைவு'}
        </h1>
        <p className="text-xs text-slate-500">
          {isSignUp
            ? lang === 'en'
              ? 'Register with your email to save graded quiz scores, track progress, and earn certificates.'
              : 'மதிப்பெண்களைச் சேமிக்கவும், முன்னேற்றத்தைக் கண்காணிக்கவும், சான்றிதழ்களைப் பெறவும் பதிவு செய்யவும்.'
            : lang === 'en'
            ? 'One secure sign-in for learners and authorized faculty. You will be routed to your portal automatically.'
            : 'மாணவர்கள் மற்றும் அங்கீகரிக்கப்பட்ட ஆசிரியர்களுக்கான பாதுகாப்பான உள்நுழைவு. உங்கள் தளம் தானாகத் திறக்கப்படும்.'}
        </p>
      </div>

      {redirectNotice && (
        <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs flex items-start gap-2">
          <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
          <span>{redirectNotice}</span>
        </div>
      )}

      {!isSupabaseAuthConfigured && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            {lang === 'en'
              ? 'Authentication requires Supabase client configuration in your environment.'
              : 'உள்நுழைவுக்கு சூழலில் Supabase அமைப்புகள் தேவை.'}
          </span>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
          {error}
        </div>
      )}

      {info && (
        <div role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          {info}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="auth-email" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
            {lang === 'en' ? 'Email Address' : 'மின்னஞ்சல்'}
          </label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="name@institution.edu"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
            required
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
            {lang === 'en' ? 'Password' : 'கடவுச்சொல்'}
          </label>
          <input
            id="auth-password"
            type="password"
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
            required
            minLength={6}
          />
        </div>

        <button
          type="submit"
          disabled={loading || !isSupabaseAuthConfigured}
          className="w-full py-3 px-6 rounded-xl text-white font-bold text-sm shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 bg-sky-900 hover:bg-sky-800"
        >
          {isSignUp ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
          <span>
            {loading
              ? lang === 'en'
                ? 'Verifying...'
                : 'சரிபார்க்கப்படுகிறது...'
              : isSignUp
              ? lang === 'en'
                ? 'Create Student Account'
                : 'மாணவர் கணக்கை உருவாக்கு'
              : lang === 'en'
              ? 'Sign In'
              : 'உள்நுழை'}
          </span>
        </button>
      </form>

      <div className="text-center text-xs text-slate-600">
        <button
          type="button"
          onClick={() => {
            setIsSignUp(prev => !prev);
            setError('');
            setInfo('');
          }}
          className="text-sky-800 hover:text-sky-900 font-semibold cursor-pointer"
        >
          {isSignUp
            ? lang === 'en'
              ? 'Already have an account? Sign In'
              : 'ஏற்கனவே கணக்கு உள்ளதா? உள்நுழையவும்'
            : lang === 'en'
            ? 'New student? Register an account'
            : 'புதிய மாணவரா? பதிவு செய்யவும்'}
        </button>
      </div>

      {onCancel && (
        <div className="pt-3 border-t border-slate-100 text-center">
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            {lang === 'en' ? 'Return to NurseSafe Karaikal' : 'முகப்புக்குத் திரும்பு'}
          </button>
        </div>
      )}
    </div>
  );
};
