import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useEffect, useState } from 'react';
import P3Logo from './P3Logo';

const WA_HREF = `https://wa.me/${import.meta.env.VITE_WA_NUMBER||'27000000000'}?text=${encodeURIComponent('Hi, I need assistance with my policy.')}`;

// ── SVG icons ──────────────────────────────────────────────────────────
function HomeIcon({ active }: { active: boolean }) {
  const c = active ? '#059669' : '#8BA89D';
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <path d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1H5a1 1 0 01-1-1v-9.5z"
        stroke={c} strokeWidth={active ? 2 : 1.6} strokeLinejoin="round"
        fill={active ? 'rgba(5,150,105,0.12)' : 'none'} />
      <path d="M9 21V13h6v8" stroke={c} strokeWidth={active ? 2 : 1.6} strokeLinecap="round" />
    </svg>
  );
}

function BookIcon({ active }: { active: boolean }) {
  const c = active ? '#059669' : '#8BA89D';
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <rect x="3" y="4" width="18" height="17" rx="2"
        stroke={c} strokeWidth={active ? 2 : 1.6}
        fill={active ? 'rgba(5,150,105,0.10)' : 'none'} />
      <path d="M16 2v4M8 2v4M3 9h18" stroke={c} strokeWidth={active ? 2 : 1.6} strokeLinecap="round" />
      <path d="M8 13h4M8 17h6" stroke={c} strokeWidth={1.5} strokeLinecap="round" />
    </svg>
  );
}

function WellnessIcon({ active }: { active: boolean }) {
  const c = active ? '#059669' : '#8BA89D';
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <path d="M12 21C12 21 4 14.5 4 9a4 4 0 018 0 4 4 0 018 0c0 5.5-8 12-8 12z"
        stroke={c} strokeWidth={active ? 2 : 1.6} strokeLinejoin="round"
        fill={active ? 'rgba(5,150,105,0.12)' : 'none'} />
      <path d="M9 9h2l1 2 2-4 1 2h2" stroke={c} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function JourneyIcon({ active }: { active: boolean }) {
  const c = active ? '#059669' : '#8BA89D';
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <circle cx="5" cy="19" r="2" stroke={c} strokeWidth={active ? 2 : 1.6} fill={active ? 'rgba(5,150,105,0.15)' : 'none'} />
      <circle cx="19" cy="5" r="2" stroke={c} strokeWidth={active ? 2 : 1.6} fill={active ? 'rgba(5,150,105,0.15)' : 'none'} />
      <path d="M7 17c3-3 5-3 8-6" stroke={c} strokeWidth={active ? 2 : 1.6} strokeLinecap="round" />
      <circle cx="12" cy="12" r="1.5" fill={c} />
    </svg>
  );
}

function ProfileIcon({ active }: { active: boolean }) {
  const c = active ? '#059669' : '#8BA89D';
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="8" r="4" stroke={c} strokeWidth={active ? 2 : 1.6}
        fill={active ? 'rgba(5,150,105,0.12)' : 'none'} />
      <path d="M4 20c0-4 3.582-7 8-7s8 3 8 7" stroke={c} strokeWidth={active ? 2 : 1.6} strokeLinecap="round" />
    </svg>
  );
}

function WaIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="#25D366">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
      <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.556 4.122 1.528 5.855L.057 23.882a.5.5 0 0 0 .611.61l6.098-1.488A11.954 11.954 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.907 0-3.686-.523-5.204-1.433l-.374-.22-3.862.942.973-3.785-.243-.389A9.937 9.937 0 0 1 2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
    </svg>
  );
}

function ToolsIcon({ active }: { active: boolean }) {
  const c = active ? '#059669' : '#8BA89D';
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <rect x="3" y="3" width="7" height="7" rx="1.5" stroke={c} strokeWidth={active ? 2 : 1.6} fill={active ? 'rgba(5,150,105,0.10)' : 'none'} />
      <rect x="14" y="3" width="7" height="7" rx="1.5" stroke={c} strokeWidth={active ? 2 : 1.6} fill={active ? 'rgba(5,150,105,0.10)' : 'none'} />
      <rect x="3" y="14" width="7" height="7" rx="1.5" stroke={c} strokeWidth={active ? 2 : 1.6} fill={active ? 'rgba(5,150,105,0.10)' : 'none'} />
      <path d="M17.5 14v7M14 17.5h7" stroke={c} strokeWidth={active ? 2 : 1.6} strokeLinecap="round" />
    </svg>
  );
}

function CommunityIcon({ active }: { active: boolean }) {
  const c = active ? '#059669' : '#8BA89D';
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <circle cx="9" cy="8" r="3" stroke={c} strokeWidth={active ? 2 : 1.6}
        fill={active ? 'rgba(5,150,105,0.12)' : 'none'} />
      <circle cx="17" cy="9" r="2.4" stroke={c} strokeWidth={active ? 1.8 : 1.4}
        fill={active ? 'rgba(5,150,105,0.08)' : 'none'} />
      <path d="M3 20c0-3.5 2.686-6 6-6s6 2.5 6 6" stroke={c} strokeWidth={active ? 2 : 1.6} strokeLinecap="round" />
      <path d="M15.5 14.3c2.5.3 4.5 2.4 4.5 5.7" stroke={c} strokeWidth={active ? 1.8 : 1.4} strokeLinecap="round" />
    </svg>
  );
}

function BellIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"
        stroke={active ? '#059669' : '#8BA89D'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
        fill={active ? 'rgba(5,150,105,0.1)' : 'none'}/>
      <path d="M13.73 21a2 2 0 01-3.46 0"
        stroke={active ? '#059669' : '#8BA89D'} strokeWidth="1.8" strokeLinecap="round"/>
    </svg>
  );
}

const NAV = [
  { to: '/dashboard',  label: 'Home',      Icon: HomeIcon      },
  { to: '/status',     label: 'Journey',   Icon: JourneyIcon   },
  { to: '/wellness',   label: 'My Plan',   Icon: WellnessIcon  },
  { to: '/community',  label: 'Community', Icon: CommunityIcon },
  { to: '/tools',      label: 'Tools',     Icon: ToolsIcon     },
  { to: '/profile',    label: 'Profile',   Icon: ProfileIcon   },
];

export default function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [pendingConsents,   setPendingConsents]   = useState(0);
  const [inboxUnread,       setInboxUnread]       = useState(0);
  const [pendingSignatures, setPendingSignatures] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [disclosuresOpen, setDisclosuresOpen] = useState(false);

  useEffect(() => {
    verifyAndLoad();
  }, []);

  // Re-verifies the logged-in user's SA ID against clients.auth_user_id
  // (the real, server-checked link — resolved the same way the database's
  // own get_client_sa_id() helper does) on every app load, rather than
  // trusting user_metadata.sa_id_number blindly — a signed-in user can
  // rewrite their own metadata via supabase.auth.updateUser() at any time,
  // so every page that scopes data by that field is only as safe as this
  // check.
  async function verifyAndLoad() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: clientRow } = await supabase
      .from('clients')
      .select('sa_id_number')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    let saId = clientRow?.sa_id_number as string | undefined;

    if (!saId) {
      // No verified link yet — self-heal by attempting to link whatever
      // sa_id_number is on the account (covers the email-confirmation-
      // pending path, where Login.tsx couldn't call the RPC at signup time).
      const pendingSaId = user.user_metadata?.sa_id_number;
      if (pendingSaId) {
        const { error: linkError } = await supabase.rpc('link_client_portal_account', { p_sa_id: pendingSaId });
        if (!linkError) {
          saId = pendingSaId;
        }
      }
    }

    if (!saId) {
      await supabase.auth.signOut();
      navigate('/login');
      return;
    }

    // Metadata drifted from the verified claim (e.g. tampered via devtools
    // after registration) — force re-verification rather than trusting it.
    if (user.user_metadata?.sa_id_number !== saId) {
      await supabase.auth.updateUser({ data: { sa_id_number: saId } });
    }

    supabase.from('consent_requests').select('id',{count:'exact',head:true}).eq('status','PENDING').eq('client_sa_id', saId)
      .then(({count}) => setPendingConsents(count||0));
    // Was querying conversation_log (a WhatsApp-bot audit log with no
    // read/recipient_id concept, unrelated to the client-facing inbox) —
    // Inbox.tsx's own two real data sources are debicheck_consents and
    // client_notifications, so this now counts unread client_notifications
    // to match what Inbox.tsx actually shows.
    supabase.from('client_notifications').select('id',{count:'exact',head:true}).is('read_at',null).eq('client_sa_id',saId)
      .then(({count}) => setInboxUnread(count||0));
    supabase.from('debicheck_consents').select('id',{count:'exact',head:true}).eq('sa_id_number', saId).eq('status','PENDING')
      .then(({count}) => setInboxUnread(n => n + (count||0)));
    supabase.from('signature_requests').select('id',{count:'exact',head:true}).eq('sa_id_number', saId).eq('status','PENDING')
      .then(({count}) => setPendingSignatures(count||0));
  }

  useEffect(() => {
    const el = document.querySelector('main');
    if (!el) return;
    const fn = () => setScrolled(el.scrollTop > 8);
    el.addEventListener('scroll', fn);
    return () => el.removeEventListener('scroll', fn);
  }, []);

  async function signOut() { await supabase.auth.signOut(); navigate('/login'); }

  const totalBadge = (pendingSignatures + pendingConsents + inboxUnread);

  return (
    <div className="min-h-screen flex flex-col" style={{background:'transparent'}}>

      {/* ── Top bar ───────────────────────────────────────────── */}
      <header
        className="px-4 flex items-center justify-between sticky top-0 z-20 transition-all duration-300"
        style={{
          height: 60,
          background: scrolled ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.78)',
          backdropFilter: 'blur(24px) saturate(200%)',
          WebkitBackdropFilter: 'blur(24px) saturate(200%)',
          borderBottom: scrolled ? '1px solid rgba(13,31,25,0.07)' : '1px solid transparent',
          boxShadow: scrolled
            ? '0 12px 28px rgba(13,31,25,0.10), 0 3px 0 rgba(13,31,25,0.05)'
            : '0 8px 20px rgba(13,31,25,0.06), 0 3px 0 rgba(13,31,25,0.03)',
        }}
      >
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div
            className="flex items-center justify-center rounded-2xl"
            style={{
              width: 44, height: 44, padding: 5,
              background: 'linear-gradient(155deg, rgba(255,255,255,0.95), rgba(255,255,255,0.72))',
              boxShadow: '0 6px 16px rgba(13,44,26,0.14), 0 2px 0 rgba(13,44,26,0.10), 0 1px 0 rgba(255,255,255,0.9) inset',
              border: '1px solid rgba(255,255,255,0.8)',
            }}
          >
            <P3Logo size={30} />
          </div>
          <div>
            <div className="font-bold text-[13px] tracking-tight leading-none" style={{color:'var(--deep)'}}>
              PARTRIDG<span style={{color:'#C9A96E'}}>3</span>
            </div>
            <div className="text-[8px] leading-tight mt-1 font-semibold uppercase text-center" style={{color:'#059669', letterSpacing:'0.02em'}}>
              <div>Wealth <span style={{color:'#C9A96E'}}>&middot;</span> Legacy</div>
              <div>Community</div>
            </div>
          </div>
        </div>

        {/* Action icons */}
        <div className="flex items-center gap-3 flex-shrink-0">
          <NavLink to="/inbox" className="relative">
            {({ isActive }) => (
              <>
                <BellIcon active={isActive} />
                {totalBadge > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 text-white text-[8px] font-bold rounded-full flex items-center justify-center"
                    style={{background:'#059669'}}>
                    {totalBadge > 9 ? '9+' : totalBadge}
                  </span>
                )}
              </>
            )}
          </NavLink>
          <button onClick={signOut}
            className="text-[11px] font-medium transition-colors px-2.5 py-1 rounded-lg flex-shrink-0 whitespace-nowrap"
            style={{color:'var(--text-2)', background:'rgba(13,31,25,0.05)'}}>
            Sign out
          </button>
        </div>
      </header>

      {/* Page content */}
      <main className="flex-1 pb-28">
        <Outlet />
        <div className="mx-4 mb-2 rounded-2xl px-5 py-3" style={{background:'rgba(13,31,25,0.04)', border:'1px solid rgba(13,31,25,0.07)'}}>
          {/* FSP status — always visible, not gated behind the toggle below */}
          <p className="text-[9px] leading-relaxed font-semibold mb-2" style={{color:'rgba(13,31,25,0.50)'}}>
            Partridg3 (Pty) Ltd is a technology platform and is <span style={{textDecoration:'underline'}}>not</span> a Financial Services Provider (FSP). Partridg3 does not provide financial advice — every adviser on this platform is independently licensed under the FAIS Act and regulated by the FSCA.
          </p>
          <button
            type="button"
            onClick={() => setDisclosuresOpen(o => !o)}
            className="w-full flex items-center justify-between gap-3 py-1"
            aria-expanded={disclosuresOpen}
          >
            <span className="text-[9px] leading-relaxed font-semibold text-left" style={{color:'rgba(13,31,25,0.50)'}}>
              Full legal &amp; compliance disclosures
            </span>
            <svg
              width="12" height="12" viewBox="0 0 24 24" fill="none"
              style={{ flexShrink: 0, transition: 'transform 0.15s', transform: disclosuresOpen ? 'rotate(180deg)' : 'none' }}
            >
              <path d="M6 9l6 6 6-6" stroke="rgba(13,31,25,0.40)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {disclosuresOpen && (
            <div className="space-y-2.5 pt-2">
              {/* Adviser disclaimer + network access */}
              <p className="text-[9px] leading-relaxed" style={{color:'rgba(13,31,25,0.35)'}}>
                All financial advisers on the Partridg3 platform are independently licensed FSPs regulated by the Financial Sector Conduct Authority (FSCA). Through this platform, your adviser has access to a wider professional network — including specialist advisers and industry experts — so that your financial planning draws on the best available knowledge in the industry, not just one adviser's view. Any financial advice you receive is provided solely by your licensed adviser in their personal professional capacity, and not by Partridg3.
              </p>
              {/* Information disclaimer */}
              <p className="text-[9px] leading-relaxed" style={{color:'rgba(13,31,25,0.35)'}}>
                Information, wellness scores, gap analyses, and financial needs analyses displayed on this platform are for general educational and illustrative purposes only. They do not constitute financial advice as defined in the FAIS Act and should not be relied upon as such. All tools and calculators produce estimates based on the information provided and do not reflect your actual or guaranteed financial position.
              </p>
              {/* Human-led planning + AI disclosure */}
              <p className="text-[9px] leading-relaxed" style={{color:'rgba(13,31,25,0.35)'}}>
                All financial planning on this platform is human-led. Artificial intelligence assists with communication, scheduling, and administrative tasks only — it does not plan, recommend, or make decisions on your behalf. Every recommendation and financial plan you receive has been reviewed and is owned by your licensed adviser, not by any automated system.
              </p>
              {/* POPIA + links */}
              <p className="text-[9px] leading-relaxed" style={{color:'rgba(13,31,25,0.35)'}}>
                By using this platform, you consent to being contacted by a licensed adviser in accordance with the Protection of Personal Information Act, No. 4 of 2013 (POPIA).{' '}
                <span style={{color:'var(--emerald)', textDecoration:'underline', cursor:'pointer'}}>Privacy Policy</span>
                {' · '}
                <span style={{color:'var(--emerald)', textDecoration:'underline', cursor:'pointer'}}>AI Policy</span>
              </p>
              {/* FSCA reference */}
              <p className="text-[9px]" style={{color:'rgba(13,31,25,0.22)'}}>
                FSCA · FAIS Act 37 of 2002 · POPIA Act 4 of 2013 · TCF Framework · v{new Date().getFullYear()}
              </p>
            </div>
          )}
        </div>
      </main>

      {/* ── Bottom nav ────────────────────────────────────────── */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-20"
        style={{
          background: 'rgba(255,255,255,0.94)',
          backdropFilter: 'blur(28px) saturate(200%)',
          WebkitBackdropFilter: 'blur(28px) saturate(200%)',
          borderTop: '1px solid rgba(13,31,25,0.07)',
          boxShadow: '0 -12px 28px rgba(13,31,25,0.09), 0 -1px 0 rgba(255,255,255,0.9) inset',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        <div className="flex items-stretch">
          {NAV.map(({ to, label, Icon }) => (
            <NavLink
              key={to} to={to}
              className="flex-1 flex flex-col items-center justify-center gap-1 relative"
              style={{paddingTop: 10, paddingBottom: 10}}
            >
              {({ isActive }) => (
                <>
                  <span
                    className="flex items-center justify-center rounded-2xl transition-all duration-200"
                    style={{
                      width: 40, height: 32,
                      transform: isActive ? 'translateY(-9px)' : 'translateY(0)',
                      background: isActive
                        ? 'linear-gradient(155deg, rgba(255,255,255,0.98), rgba(255,255,255,0.85))'
                        : 'transparent',
                      boxShadow: isActive
                        ? '0 8px 16px rgba(5,150,105,0.22), 0 2px 0 rgba(5,150,105,0.30), 0 1px 0 rgba(255,255,255,0.95) inset'
                        : 'none',
                      border: isActive ? '1px solid rgba(5,150,105,0.18)' : '1px solid transparent',
                    }}
                  >
                    <Icon active={isActive} />
                  </span>
                  <span className="text-[10px] font-semibold leading-none relative z-10 transition-all duration-200"
                    style={{color: isActive ? '#059669' : '#8BA89D', transform: isActive ? 'translateY(-6px)' : 'translateY(0)'}}>
                    {label}
                  </span>
                </>
              )}
            </NavLink>
          ))}

        </div>
      </nav>
    </div>
  );
}
