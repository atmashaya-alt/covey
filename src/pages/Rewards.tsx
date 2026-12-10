import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

type Partner = {
  id: string;
  business_name: string;
  category: string | null;
  suburb: string | null;
  postal_code: string | null;
  discount_description: string | null;
  discount_percentage: number | null;
};

export default function Rewards() {
  const navigate = useNavigate();
  const { saId, loading: clientLoading } = useCurrentClient();
  const [partners, setPartners] = useState<Partner[]>([]);
  const [myPostalCode, setMyPostalCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (clientLoading) return;
    if (!saId) { setLoading(false); return; }
    load();
  }, [saId, clientLoading]);

  async function load() {
    setLoading(true);
    const [clientRes, partnersRes] = await Promise.all([
      supabase.from('clients').select('postal_code').eq('sa_id_number', saId).maybeSingle(),
      supabase.from('smme_partners')
        .select('id,business_name,category,suburb,postal_code,discount_description,discount_percentage')
        .eq('status', 'APPROVED').eq('is_active', true),
    ]);
    const myCode = (clientRes.data as { postal_code: string | null } | null)?.postal_code ?? null;
    setMyPostalCode(myCode);

    const list = (partnersRes.data as Partner[]) || [];
    // Nearby partners first (same postal code), rest after — purely a
    // client-side sort convenience, no location is ever sent anywhere.
    list.sort((a, b) => {
      const aNear = myCode && a.postal_code === myCode ? 0 : 1;
      const bNear = myCode && b.postal_code === myCode ? 0 : 1;
      return aNear - bNear;
    });
    setPartners(list);
    setLoading(false);
  }

  if (loading) {
    return (
      <div className="px-4 pt-6 max-w-lg mx-auto space-y-3">
        {[1, 2, 3].map(i => <div key={i} className="h-24 card animate-pulse" />)}
      </div>
    );
  }

  return (
    <div className="px-4 py-6 max-w-lg mx-auto">
      <button onClick={() => navigate('/dashboard')} className="text-sm mb-4" style={{ color: 'var(--text-2)' }}>
        ← Back
      </button>

      <div className="mb-6">
        <h1 className="text-xl font-bold" style={{ color: 'var(--deep)' }}>Local Perks</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>
          Perks from local businesses partnering with Partridg3.
        </p>
      </div>

      {!myPostalCode && (
        <button
          onClick={() => navigate('/profile')}
          className="w-full text-left rounded-2xl px-4 py-3 mb-5"
          style={{ background: 'rgba(201,169,110,0.08)', border: '1px solid rgba(201,169,110,0.2)' }}>
          <span className="text-xs font-semibold" style={{ color: '#8A6D3B' }}>
            Add your postal code in Profile → Local Area to see perks near you first.
          </span>
        </button>
      )}

      {partners.length === 0 ? (
        <div className="card p-10 text-center">
          <div className="text-3xl mb-3">🤝</div>
          <div className="text-[#1A2E26] font-semibold text-sm">Coming soon</div>
          <div className="text-gray-400 text-xs mt-1">
            We're building partnerships with local businesses — check back soon for perks near you.
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {partners.map(p => (
            <div key={p.id} className="card p-4">
              <div className="flex items-start justify-between gap-3 mb-1">
                <div className="text-[#1A2E26] font-bold text-sm">{p.business_name}</div>
                {myPostalCode && p.postal_code === myPostalCode && (
                  <span className="text-[9px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full flex-shrink-0"
                    style={{ background: 'rgba(5,150,105,0.1)', color: '#059669' }}>
                    Near you
                  </span>
                )}
              </div>
              <div className="text-gray-400 text-xs mb-2">{p.category || 'Local business'}{p.suburb ? ` · ${p.suburb}` : ''}</div>
              <div className="text-sm font-semibold" style={{ color: '#059669' }}>
                {p.discount_description || (p.discount_percentage ? `${p.discount_percentage}% off for Partridg3 clients` : 'Ask about your Partridg3 perk')}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
