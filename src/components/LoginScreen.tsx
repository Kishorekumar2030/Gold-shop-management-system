import { AlertTriangle, BookOpen, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { SetupGuideModal } from './SetupGuideModal';

interface LoginScreenProps {
  onSuccess: () => void;
}

export function LoginScreen({ onSuccess }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!isSupabaseConfigured || !supabase) {
      setError('Supabase credentials are not configured yet. Open the Setup & SQL Guide below.');
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your admin email and password.');
      return;
    }

    setLoading(true);
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (authError) {
        setError(authError.message);
        return;
      }

      if (!data.session) {
        setError('Authentication failed. No active session returned.');
        return;
      }

      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#070B14] text-slate-100 lg:flex-row">
      {/* Left Luxury Bullion Vault Panel */}
      <div className="relative flex min-h-[260px] flex-col justify-between overflow-hidden border-b border-slate-800/80 bg-[#0A101D] px-8 py-9 lg:min-h-screen lg:w-[48%] lg:border-r lg:border-b-0 lg:px-14 lg:py-14">
        {!imgFailed ? (
          <img
            src="/src/assets/images/radhe_gold_vault_1795877728208.jpg"
            alt="24k fine gold bullion bars and handcrafted gold bangles on dark slate"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-70"
          />
        ) : (
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#121A2E] via-[#070B14] to-[#1A1408]" />
        )}

        {/* Measured Contrast Scrim */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070B14] via-[#070B14]/70 to-[#070B14]/45" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-400/35 bg-[#070B14]/80 text-amber-300 backdrop-blur-xs">
            <Lock className="h-4.5 w-4.5" />
          </div>
          <span className="font-brand text-2xl font-bold tracking-wide text-amber-200">
            Radhe Radhe Gold and Jewellery
          </span>
        </div>

        <div className="relative z-10 mt-12 max-w-md lg:mt-auto">
          <p className="text-xs font-medium tracking-wider text-amber-300/95">
            Private Jewellery &amp; Bullion Registry
          </p>
          <h1 className="mt-2.5 font-display text-3xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-4xl">
            Gold &amp; Customer Ledger
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            Secure administrative vault for CNIC customer lookup, gold items, rupee principals, interest tracking, and live weight balances.
          </p>

          <div className="mt-8 border-t border-slate-700/60 pt-5 text-xs text-slate-300/90">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>Encrypted Admin Session</span>
              <span aria-hidden="true">·</span>
              <span>Grams &amp; Tola Precision</span>
              <span aria-hidden="true">·</span>
              <span>Row Level Security</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Obsidian Sign-In Panel */}
      <div className="flex flex-1 flex-col items-center justify-center bg-[#070B14] px-6 py-12 sm:px-12">
        <div className="w-full max-w-md">
          <div className="rounded-xl border border-slate-800/90 bg-[#0D1422] p-7 shadow-2xl sm:p-9">
            <div className="border-b border-slate-800 pb-5">
              <h2 className="font-display text-xl font-semibold text-white">
                Admin Vault Sign In
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Authenticate with your owner credentials to open customer ledgers.
              </p>
            </div>

            {!isSupabaseConfigured && (
              <div className="mt-5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <div>
                    <p className="font-semibold text-amber-200">Supabase Setup Required</p>
                    <p className="mt-1 leading-relaxed text-amber-100/85">
                      Configure <code className="font-mono text-amber-200">VITE_SUPABASE_URL</code> and{' '}
                      <code className="font-mono text-amber-200">VITE_SUPABASE_ANON_KEY</code> and run the SQL schema before signing in.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-medium tracking-[0.01em] text-slate-300"
                >
                  Admin Email Address
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@radheradhegold.com"
                  className="mt-1.5 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium tracking-[0.01em] text-slate-300"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="block w-full rounded-lg border border-slate-700/80 bg-[#070B14] py-2.5 pr-10 pl-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-amber-300"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-b from-[#F3D37A] to-[#C8962E] px-4 py-2.5 text-sm font-semibold text-[#070B14] shadow-sm transition-all duration-150 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying Credentials...
                  </>
                ) : (
                  'Sign In to Ledger'
                )}
              </button>
            </form>

            <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-4">
              <span className="text-xs text-slate-400">Database setup</span>
              <button
                type="button"
                onClick={() => setShowSetupGuide(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 transition-colors hover:text-amber-200 hover:underline whitespace-nowrap shrink-0"
              >
                <BookOpen className="h-3.5 w-3.5" />
                View SQL &amp; Key Setup Guide
              </button>
            </div>
          </div>
        </div>
      </div>

      <SetupGuideModal
        open={showSetupGuide}
        onClose={() => setShowSetupGuide(false)}
      />
    </div>
  );
}
