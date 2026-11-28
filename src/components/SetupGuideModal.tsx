import { Check, Copy, Database, KeyRound, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { SUPABASE_SCHEMA_SQL } from '../lib/setupSqlText';
import { isSupabaseConfigured } from '../lib/supabase';

interface SetupGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function SetupGuideModal({ open, onClose }: SetupGuideModalProps) {
  const [copiedSql, setCopiedSql] = useState(false);

  if (!open) return null;

  async function handleCopySql() {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-guide-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0D1422] text-slate-200 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#0A101D] px-6 py-4">
          <div>
            <h2 id="setup-guide-title" className="text-base font-semibold text-white">
              Supabase Setup &amp; Security Configuration
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Private admin ledger setup for Radhe Radhe Gold and Jewellery
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Close setup guide"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6 text-sm text-slate-300">
          {/* Step 1: Keys */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-white">
              <KeyRound className="h-4 w-4 text-amber-300" />
              <h3 className="font-semibold">
                1. SUPABASE_URL and SUPABASE_ANON_KEY
              </h3>
            </div>
            <p className="leading-relaxed text-slate-400">
              Set <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-amber-200">VITE_SUPABASE_URL</code> and{' '}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-amber-200">VITE_SUPABASE_ANON_KEY</code> in{' '}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-slate-200">.env</code> (or paste in{' '}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-slate-200">src/lib/supabase.ts</code>).
            </p>
            <div className="rounded-lg border border-slate-800 bg-[#070B14] px-4 py-3 font-mono text-xs text-slate-300">
              <div>
                Connection Status:{' '}
                <span className={isSupabaseConfigured ? 'font-semibold text-emerald-400' : 'font-semibold text-amber-300'}>
                  {isSupabaseConfigured ? 'Connected & Configured' : 'Awaiting SUPABASE_URL & SUPABASE_ANON_KEY'}
                </span>
              </div>
            </div>
          </section>

          {/* Step 2: Admin Account */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-white">
              <ShieldCheck className="h-4 w-4 text-amber-300" />
              <h3 className="font-semibold">
                2. Create Your Private Owner Login in Supabase Auth
              </h3>
            </div>
            <ol className="list-decimal space-y-1.5 pl-5 text-slate-400">
              <li>
                In Supabase Dashboard, open <strong className="text-slate-200">Authentication → Providers → Email</strong> and ensure Email login is enabled.
              </li>
              <li>
                Disable public sign-ups in <strong className="text-slate-200">Authentication → Sign In / Up</strong> so outsiders cannot create accounts.
              </li>
              <li>
                Go to <strong className="text-slate-200">Authentication → Users → Add User</strong> and enter your private Email &amp; Password.
              </li>
            </ol>
          </section>

          {/* Step 3: SQL Schema & RLS */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-white">
                <Database className="h-4 w-4 text-amber-300" />
                <h3 className="font-semibold">
                  3. Run SQL Query (Tables + Strict RLS Policies)
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#131C2E] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-amber-400/50 hover:text-amber-200 whitespace-nowrap shrink-0"
              >
                {copiedSql ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied SQL
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy SQL Script
                  </>
                )}
              </button>
            </div>
            <p className="text-slate-400">
              Paste this into <strong className="text-slate-200">Supabase Dashboard → SQL Editor → New query</strong> and click Run.
            </p>
            <pre className="max-h-72 overflow-auto rounded-lg border border-slate-800 bg-[#070B14] p-4 font-mono text-xs leading-relaxed text-slate-200">
              {SUPABASE_SCHEMA_SQL}
            </pre>
          </section>
        </div>

        <div className="flex items-center justify-end border-t border-slate-800 bg-[#0A101D] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-gradient-to-b from-[#F3D37A] to-[#C8962E] px-5 py-2 text-sm font-semibold text-[#070B14] transition-all hover:brightness-105 whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
