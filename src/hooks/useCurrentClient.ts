import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

// Resolves the logged-in client's identity once, instead of every page
// hand-copying `getUser() → user_metadata.sa_id_number`. sa_id_number is
// trustworthy here because Layout.tsx re-verifies it against
// clients.auth_user_id on every app load (see clients_table_real_fix.sql)
// — this hook doesn't re-verify itself, it reads the same already-checked
// session value.
export function useCurrentClient() {
  const [user, setUser] = useState<User | null>(null);
  const [saId, setSaId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (cancelled) return;
      setUser(user);
      setSaId((user?.user_metadata?.sa_id_number as string | undefined) || null);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  return { user, saId, loading };
}
