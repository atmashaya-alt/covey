import { useEffect, useRef, useCallback } from 'react';
import { supabase } from '../lib/supabase';

type PageKey =
  | 'life' | 'health' | 'investment' | 'savings'
  | 'group_benefits' | 'estate' | 'wills' | 'wellness' | 'short_term';

export function useEngagementTracker(pageKey: PageKey) {
  const saIdRef  = useRef<string | null>(null);
  const firedRef = useRef(new Set<string>());

  const emit = useCallback((eventType: string, sectionKey?: string) => {
    const saId = saIdRef.current;
    if (!saId) return;
    void supabase.from('covey_engagement_events').insert({
      client_sa_id: saId,
      page_key:     pageKey,
      section_key:  sectionKey ?? null,
      event_type:   eventType,
    });
  }, [pageKey]);

  useEffect(() => {
    let alive = true;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!alive || !user) return;
      const id = user.user_metadata?.sa_id_number as string | null;
      if (!id) return;
      saIdRef.current = id;
      emit('view_enter');
    });

    function onScroll() {
      const scrolled = window.scrollY + window.innerHeight;
      const total    = document.documentElement.scrollHeight;
      if (total <= window.innerHeight) return;

      const pct = scrolled / total;
      if (pct >= 0.5 && !firedRef.current.has('mid')) {
        firedRef.current.add('mid');
        emit('scroll_mid');
      }
      if (pct >= 0.9 && !firedRef.current.has('bottom')) {
        firedRef.current.add('bottom');
        emit('scroll_bottom');
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      alive = false;
      window.removeEventListener('scroll', onScroll);
    };
  }, [emit]);

  function trackExpand(sectionKey: string) {
    const key = `expand:${sectionKey}`;
    if (firedRef.current.has(key)) return;
    firedRef.current.add(key);
    emit('section_expand', sectionKey);
  }

  return { trackExpand };
}
