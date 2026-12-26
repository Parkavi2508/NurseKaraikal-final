import React, { useState, useEffect } from 'react';
import { ShieldCheck, LogIn, UserPlus, AlertCircle, Info, KeyRound, Mail, Eye, EyeOff } from 'lucide-react';
import { AuthUser, Language } from '../types/clinical';
import { supabaseClient, isSupabaseAuthConfigured, getAccessToken } from '../utils/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { sound } from '../utils/audio';

type AuthFormMode = 'signin' | 'signup' | 'forgot' | 'reset';

interface SupabaseAuthFormProps {
  lang: Language;
  onAuthenticated: (user: AuthUser) => void;
  onCancel?: () => void;
  redirectNotice?: string | null;
  initialMode?: AuthFormMode;
}

export const SupabaseAuthForm: React.FC<SupabaseAuthFormProps> = ({
  lang,
  onAuthenticated,
  onCancel,
  redirectNotice,
  initialMode = 'signin',
}) => {
  const {
    refreshAuth,
    isPasswordRecovery,
    recoveryLinkError,
    clearPasswordRecovery,
    clearRecoveryLinkError,
    signOut,
    loading: authLoading,
  } = useAuth();
  const [mode, setMode] = useState<AuthFormMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [recoveryMissing, setRecoveryMissing] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  useEffect(() => {
    if (isPasswordRecovery && !recoveryLinkError) {
      setMode('reset');
      setRecoveryMissing(false);
      setError('');
    }
  }, [isPasswordRecovery, recoveryLinkError]);

  useEffect(() => {
    if (initialMode === 'reset') {
      setMode('reset');
    }
  }, [initialMode]);

  useEffect(() => {
    if (mode !== 'reset') {
      setRecoveryMissing(false);
      return;
    }

    if (recoveryLinkError) {
      setRecoveryMissing(true);
      return;
    }

    if (!supabaseClient || authLoading) {
      return;
    }

    let cancelled = false;
    (async () => {
      const token = await getAccessToken();
      if (!cancelled && !token) {
        setRecoveryMissing(true);
      } else if (!cancelled && token) {
        setRecoveryMissing(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mode, isPasswordRecovery, recoveryLinkError, authLoading]);

  const switchMode = (nextMode: AuthFormMode) => {
    setMode(nextMode);
    setError('');
    setInfo('');
    setRecoveryMissing(false);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (nextMode === 'signin') {
      clearRecoveryLinkError();
    }
  };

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
      if (mode === 'forgot') {
        const trimmedEmail = email.trim();
        if (!trimmedEmail) {
          throw new Error(
            lang === 'en'
              ? 'Please enter your registered email address.'
              : 'உங்கள் பதிவு செய்யப்பட்ட மின்னஞ்சலை உள்ளிடவும்.'
          );
        }
        const redirectTo = 'https://nursekaraikal-final.vercel.app/reset-password';
        const { error: resetErr } = await supabaseClient.auth.resetPasswordForEmail(trimmedEmail, {
          redirectTo,
        });
        if (resetErr) throw resetErr;

        sound.playSuccess();
        setInfo(
          lang === 'en'
            ? 'If an account matches this email, a password reset link has been sent. Please check your inbox and open the link to set a new password.'
            : 'இந்த மின்னஞ்சலுக்குக் கணக்கு இருந்தால், கடவுச்சொல் மீட்டமைப்பு இணைப்பு அனுப்பப்பட்டுள்ளது. புதிய கடவுச்சொல்லை அமைக்க உங்கள் மின்னஞ்சலைச் சரிபார்க்கவும்.'
        );
        return;
      }

      if (mode === 'reset') {
        if (recoveryLinkError) {
          setRecoveryMissing(true);
          throw new Error(
            lang === 'en'
              ? 'This password recovery link is invalid or has expired. Please request a new reset link.'
              : 'இந்த கடவுச்சொல் மீட்டமைப்பு இணைப்பு செல்லாதது அல்லது காலாவதியாகிவிட்டது. புதிய இணைப்பைக் கோரவும்.'
          );
        }

        if (password.length < 6) {
          throw new Error(
            lang === 'en'
              ? 'New password must be at least 6 characters long.'
              : 'புதிய கடவுச்சொல் குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும்.'
          );
        }
        if (password !== confirmPassword) {
          throw new Error(
            lang === 'en'
              ? 'Passwords do not match. Please re-enter carefully.'
              : 'கடவுச்சொற்கள் பொருந்தவில்லை. மீண்டும் சரியாக உள்ளிடவும்.'
          );
        }

        const activeToken = await getAccessToken();
        if (!activeToken) {
          setRecoveryMissing(true);
          throw new Error(
            lang === 'en'
              ? 'Your password recovery link is missing or has expired. Please request a new reset link.'
              : 'உங்கள் கடவுச்சொல் மீட்டமைப்பு இணைப்பு காணப்படவில்லை அல்லது காலாவதியாகிவிட்டது. புதிய இணைப்பைக் கோரவும்.'
          );
        }

        const { error: updateErr } = await supabaseClient.auth.updateUser({
          password,
        });
        if (updateErr) {
          const msg = String(updateErr.message || '').toLowerCase();
          if (msg.includes('expired') || msg.includes('session') || msg.includes('invalid')) {
            setRecoveryMissing(true);
          }
          throw updateErr;
        }

        // Only clear recovery state after password update succeeds
        clearPasswordRecovery();
        clearRecoveryLinkError();

        const updatedToken = await getAccessToken();
        const verifiedUser = updatedToken ? await refreshAuth(updatedToken) : null;
        sound.playSuccess();

        if (verifiedUser) {
          onAuthenticated(verifiedUser);
        } else {
          switchMode('signin');
          setInfo(
            lang === 'en'
              ? 'Password updated successfully. Please sign in with your new password.'
              : 'கடவுச்சொல் வெற்றிகரமாக புதுப்பிக்கப்பட்டது. புதிய கடவுச்சொல்லுடன் உள்நுழையவும்.'
          );
        }
        return;
      }

      let accessToken: string | undefined;

      if (mode === 'signup') {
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
          setMode('signin');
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

  const titleText =
    mode === 'signup'
      ? lang === 'en'
        ? 'Create Student Account'
        : 'மாணவர் கணக்கு பதிவு'
      : mode === 'forgot'
      ? lang === 'en'
        ? 'Reset Your Password'
        : 'கடவுச்சொல்லை மீட்டமைக்கவும்'
      : mode === 'reset'
      ? lang === 'en'
        ? 'Set New Password'
        : 'புதிய கடவுச்சொல்லை அமைக்கவும்'
      : lang === 'en'
      ? 'Sign In to NurseSafe Karaikal'
      : 'நர்செஃப் காரைக்கால் உள்நுழைவு';

  const subtitleText =
    mode === 'signup'
      ? lang === 'en'
        ? 'Register with your email to save graded quiz scores, track progress, and earn certificates.'
        : 'மதிப்பெண்களைச் சேமிக்கவும், முன்னேற்றத்தைக் கண்காணிக்கவும், சான்றிதழ்களைப் பெறவும் பதிவு செய்யவும்.'
      : mode === 'forgot'
      ? lang === 'en'
        ? 'Enter your registered email address and we will send you a secure password recovery link.'
        : 'உங்கள் பதிவு செய்யப்பட்ட மின்னஞ்சலை உள்ளிடவும்; பாதுகாப்பான மீட்டமைப்பு இணைப்பை அனுப்புவோம்.'
      : mode === 'reset'
      ? lang === 'en'
        ? 'Choose a strong new password (minimum 6 characters) to complete account recovery.'
        : 'கணக்கு மீட்டமைப்பை முடிக்க குறைந்தது 6 எழுத்துகள் கொண்ட புதிய கடவுச்சொல்லை உள்ளிடவும்.'
      : lang === 'en'
      ? 'One secure sign-in for learners and authorized faculty. You will be routed to your portal automatically.'
      : 'மாணவர்கள் மற்றும் அங்கீகரிக்கப்பட்ட ஆசிரியர்களுக்கான பாதுகாப்பான உள்நுழைவு. உங்கள் தளம் தானாகத் திறக்கப்படும்.';

  return (
    <div className="max-w-md mx-auto bg-white p-8 rounded-2xl border border-slate-200 shadow-xl space-y-6">
      <div className="text-center space-y-2">
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto shadow-inner bg-sky-50 text-sky-700">
          {mode === 'forgot' || mode === 'reset' ? <KeyRound className="w-7 h-7" /> : <ShieldCheck className="w-7 h-7" />}
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">{titleText}</h1>
        <p className="text-xs text-slate-500">{subtitleText}</p>
      </div>

      {redirectNotice && mode === 'signin' && (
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

      {mode === 'reset' && recoveryMissing && (
        <div role="alert" className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2.5">
          <div className="flex items-start gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              {lang === 'en'
                ? 'This password recovery link is invalid or has expired. Request a fresh link to reset your password.'
                : 'இந்த கடவுச்சொல் மீட்டமைப்பு இணைப்பு செல்லாதது அல்லது காலாவதியாகிவிட்டது. புதிய இணைப்பைக் கோரவும்.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => switchMode('forgot')}
            className="w-full py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer transition-colors"
          >
            {lang === 'en' ? 'Request New Reset Link' : 'புதிய மீட்டமைப்பு இணைப்பைக் கோரு'}
          </button>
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
        {mode !== 'reset' && (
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
        )}

        {(mode === 'signin' || mode === 'signup' || mode === 'reset') && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="auth-password" className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                {mode === 'reset'
                  ? lang === 'en'
                    ? 'New Password'
                    : 'புதிய கடவுச்சொல்'
                  : lang === 'en'
                  ? 'Password'
                  : 'கடவுச்சொல்'}
              </label>
              {mode === 'signin' && (
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-xs font-semibold text-sky-800 hover:text-sky-900 cursor-pointer"
                >
                  {lang === 'en' ? 'Forgot Password?' : 'கடவுச்சொல் மறந்துவிட்டதா?'}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-4 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
                required
                minLength={6}
              />
              <button
                type="button"
                onClick={() => setShowPassword(prev => !prev)}
                aria-label={
                  showPassword
                    ? lang === 'en'
                      ? 'Hide password'
                      : 'கடவுச்சொல்லை மறை'
                    : lang === 'en'
                    ? 'Show password'
                    : 'கடவுச்சொல்லைக் காட்டு'
                }
                title={
                  showPassword
                    ? lang === 'en'
                      ? 'Hide password'
                      : 'கடவுச்சொல்லை மறை'
                    : lang === 'en'
                    ? 'Show password'
                    : 'கடவுச்சொல்லைக் காட்டு'
                }
                className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {mode === 'reset' && (
          <div>
            <label htmlFor="auth-confirm-password" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              {lang === 'en' ? 'Confirm New Password' : 'புதிய கடவுச்சொல்லை உறுதிப்படுத்தவும்'}
            </label>
            <div className="relative">
              <input
                id="auth-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-4 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
                required
                minLength={6}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(prev => !prev)}
                aria-label={
                  showConfirmPassword
                    ? lang === 'en'
                      ? 'Hide confirm password'
                      : 'உறுதிப்படுத்தல் கடவுச்சொல்லை மறை'
                    : lang === 'en'
                    ? 'Show confirm password'
                    : 'உறுதிப்படுத்தல் கடவுச்சொல்லைக் காட்டு'
                }
                title={
                  showConfirmPassword
                    ? lang === 'en'
                      ? 'Hide password'
                      : 'கடவுச்சொல்லை மறை'
                    : lang === 'en'
                    ? 'Show password'
                    : 'கடவுச்சொல்லைக் காட்டு'
                }
                className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !isSupabaseAuthConfigured || (mode === 'reset' && recoveryMissing)}
          className="w-full py-3 px-6 rounded-xl text-white font-bold text-sm shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 bg-sky-900 hover:bg-sky-800"
        >
          {mode === 'signup' ? (
            <UserPlus className="w-4 h-4" />
          ) : mode === 'forgot' ? (
            <Mail className="w-4 h-4" />
          ) : mode === 'reset' ? (
            <KeyRound className="w-4 h-4" />
          ) : (
            <LogIn className="w-4 h-4" />
          )}
          <span>
            {loading
              ? lang === 'en'
                ? 'Processing...'
                : 'செயல்படுத்தப்படுகிறது...'
              : mode === 'signup'
              ? lang === 'en'
                ? 'Create Student Account'
                : 'மாணவர் கணக்கை உருவாக்கு'
              : mode === 'forgot'
              ? lang === 'en'
                ? 'Send Reset Link'
                : 'மீட்டமைப்பு இணைப்பை அனுப்பு'
              : mode === 'reset'
              ? lang === 'en'
                ? 'Update Password'
                : 'கடவுச்சொல்லைப் புதுப்பி'
              : lang === 'en'
              ? 'Sign In'
              : 'உள்நுழை'}
          </span>
        </button>
      </form>

      <div className="text-center text-xs text-slate-600 space-y-2">
        {(mode === 'signin' || mode === 'signup') && (
          <button
            type="button"
            onClick={() => switchMode(mode === 'signup' ? 'signin' : 'signup')}
            className="text-sky-800 hover:text-sky-900 font-semibold cursor-pointer"
          >
            {mode === 'signup'
              ? lang === 'en'
                ? 'Already have an account? Sign In'
                : 'ஏற்கனவே கணக்கு உள்ளதா? உள்நுழையவும்'
              : lang === 'en'
              ? 'New student? Register an account'
              : 'புதிய மாணவரா? பதிவு செய்யவும்'}
          </button>
        )}

        {(mode === 'forgot' || mode === 'reset') && (
          <button
            type="button"
            onClick={async () => {
              if (mode === 'reset' && isPasswordRecovery) {
                await signOut();
              } else {
                clearPasswordRecovery();
                clearRecoveryLinkError();
              }
              switchMode('signin');
            }}
            className="text-sky-800 hover:text-sky-900 font-semibold cursor-pointer"
          >
            {lang === 'en' ? 'Back to Sign In' : 'உள்நுழைவுப் பக்கத்திற்குத் திரும்பு'}
          </button>
        )}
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
