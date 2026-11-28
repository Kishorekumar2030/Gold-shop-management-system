import type { Session } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Dashboard } from './components/Dashboard';
import { LoginScreen } from './components/LoginScreen';
import { ToastContainer } from './components/ToastContainer';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type { ToastMessage } from './types/ledger';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setSession(null);
      setAuthChecking(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
      })
      .finally(() => {
        if (mounted) setAuthChecking(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070B14]">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
          <span>Verifying secure session...</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <LoginScreen
          onSuccess={() =>
            pushToast({
              type: 'success',
              title: 'Signed in securely',
              description: 'Welcome to Radhe Radhe Gold and Jewellery.',
            })
          }
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <Dashboard
        session={session}
        onNotify={pushToast}
        onLoggedOut={() => {
          setSession(null);
          pushToast({
            type: 'info',
            title: 'Signed out',
            description: 'Your admin session has been closed.',
          });
        }}
      />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
