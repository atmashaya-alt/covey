import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useEngagementTracker } from '../hooks/useEngagementTracker';
import { useCurrentClient } from '../hooks/useCurrentClient';
import ReferEmployer from '../components/ReferEmployer';

const WA = `https://wa.me/${import.meta.env.VITE_WA_NUMBER || '27718810266'}?text=${encodeURIComponent('Hi, I\'d like to review my corporate group benefits.')}`;

const BENEFITS = [
  {
    id: 'group_life',
    icon: '🛡️',
    color: '#059669',
    name: 'Group Life Cover',
    tagline: 'Death benefit through your employer — but it follows the job, not you',
    what: 'A lump-sum death benefit provided by your employer as part of your total remuneration package. It is underwritten at group level and does not require individual medical underwriting — making it easier to qualify for than a personal policy.',
    typical: 'Most South African employers provide 2–4× annual pensionable salary. On a R600,000 salary, that is R1.2m–R2.4m.',
    gap: 'A financial needs analysis typically shows that a household with a bond, two children in school, and a dependant spouse needs 10–15× annual income in life cover. Group cover rarely closes that gap on its own.',
    portability: 'When you resign, are retrenched, or retire, group life cover terminates immediately. You lose the cover on your last working day. If your health has changed since you joined, re-applying for personal cover may be subject to exclusions or loadings.',
    note: 'Tip: Group life cover is a benefit of employment, not a substitute for personal life cover. Your adviser uses your group benefits statement to calculate exactly how much additional personal cover you need.',
  },
  {
    id: 'group_disability',
    icon: '♿',
    color: '#2563EB',
    name: 'Group Disability (Capital)',
    tagline: 'A lump sum if you are permanently disabled — but check the definition carefully',
    what: 'A lump-sum benefit payable on permanent and total disability, provided through your employer\'s group scheme. Like group life, it is underwritten at group level without individual medical underwriting.',
    typical: 'Most schemes provide 2–4× annual pensionable salary on permanent disability — the same multiple as group life cover.',
    gap: 'A disability lump sum needs to replace 30+ years of future earnings, clear debt, fund home modifications, and potentially fund long-term care. The group benefit rarely covers this in full. Personal disability cover bridges the difference.',
    portability: 'Terminates when employment ends. If you become disabled after resigning and before finding new employment — or before setting up personal cover — you have no disability lump-sum protection.',
    note: 'Tip: Check whether your group scheme uses an own-occupation or any-occupation disability definition. Own-occupation is far broader protection and pays if you cannot perform your specific job — not just any job.',
  },
  {
    id: 'group_income',
    icon: '💊',
    color: '#0891B2',
    name: 'Group Income Protection',
    tagline: 'Monthly income replacement when illness or injury stops you working',
    what: 'A monthly income benefit payable when you are unable to work due to illness or injury, provided through your employer\'s group scheme. Typically activated after a waiting period aligned to your employer\'s sick leave policy.',
    typical: 'Most group income protection schemes pay 75% of pensionable salary for a maximum of 24 months. Some schemes extend to age 65 — check your benefits statement.',
    gap: 'If your group scheme pays for 24 months only, a condition that keeps you off work for 3–5 years leaves you without income after month 24. Personal income protection — especially with a permanent disability rider — fills this gap.',
    portability: 'Terminates immediately when employment ends. Any period of disability that begins after your resignation is not covered by the group scheme.',
    note: 'Tip: Ask your HR department for the exact benefit period on your scheme. A 24-month limit is a significant gap for serious conditions like spinal injuries, cancer treatment, or severe burnout.',
  },
  {
    id: 'retirement_fund',
    icon: '🏦',
    color: '#7C3AED',
    name: 'Provident / Pension Fund',
    tagline: 'Your retirement savings — understand what you have and what happens when you leave',
    what: 'A retirement savings vehicle that you and your employer contribute to monthly. A pension fund pays a maximum of one-third as a lump sum at retirement; a provident fund paid the full balance as a lump sum (though post-2021 rules apply for new members). The balance earns investment returns over your working life.',
    typical: 'Total contributions (employer + employee) typically range from 10%–27.5% of pensionable salary depending on the scheme. On a R600,000 salary at 15% total contribution, that is R90,000 per year going into your retirement fund.',
    gap: 'Most South Africans retire with far less than they need. The 75% replacement income rule (needing 75% of final salary for 20–30 years in retirement) requires a fund value of approximately 17× your annual salary at retirement. Most members fall significantly short.',
    portability: 'When you resign, you can: (1) transfer to your new employer\'s fund, (2) transfer to a preservation fund (recommended — keeps the money invested and tax-efficient), or (3) withdraw cash (not recommended — you pay tax on the full amount and permanently lose those retirement savings and their compound growth).',
    note: 'Tip: Never cash out a provident or pension fund when you resign. A preservation fund transfer takes one phone call to your adviser and costs nothing. Cashing out at age 35 on a R300,000 balance could cost R1.8m at retirement in lost growth.',
  },
  {
    id: 'medical_aid',
    icon: '❤️',
    color: '#DC2626',
    name: 'Medical Aid / Medical Scheme',
    tagline: 'Employer-sponsored medical scheme — know your plan and what it covers',
    what: 'Membership of a registered medical scheme, where your employer pays a portion (sometimes all) of the monthly contribution. Medical aid provides in-hospital cover, day-to-day benefits, and chronic medicine benefits depending on your plan option.',
    typical: 'Employer subsidies vary widely — from a fixed monthly contribution (e.g. R2,000/month) to full contribution coverage. The plan option (hospital plan vs. comprehensive plan) determines what is and is not covered.',
    gap: 'Most medical aid plans do not cover all healthcare costs. Gap cover (a short-term insurance product) covers the difference between what your medical aid pays and what doctors charge in private hospitals. Many employed South Africans are exposed to significant co-payments without gap cover.',
    portability: 'Medical aid membership can continue after resignation under the Continuation Option — but at the full contribution (no employer subsidy). Budget for this gap between jobs. Pre-existing conditions may be subject to waiting periods if you join a new scheme.',
    note: 'Tip: Review your plan option annually. Being on a plan that is either over- or under-specified for your household costs you money. Your adviser and a medical aid specialist can recommend the right option for your life stage.',
  },
  {
    id: 'group_funeral',
    icon: '🕊️',
    color: '#D97706',
    name: 'Group Funeral Cover',
    tagline: 'Employer funeral benefit — fast cash, but check who it covers',
    what: 'A funeral benefit provided as part of the employer\'s group scheme. Pays a lump sum within 24–48 hours of death to help with immediate funeral costs for the member and often for nominated family members.',
    typical: 'Group funeral benefits typically provide R10,000–R30,000 for the employee and R5,000–R15,000 per nominated family member, depending on the scheme rules.',
    gap: 'Funerals in South Africa cost R15,000–R80,000 depending on the service, location, and cultural requirements. If your group funeral benefit does not cover the full cost — and does not cover extended family (parents, siblings, in-laws) — you carry the shortfall personally.',
    portability: 'Terminates on the last day of employment. Personal funeral cover is inexpensive and provides continuous protection regardless of employment status.',
    note: 'Tip: Check your benefits statement for exactly who is covered under your group funeral benefit and at what amount. Gaps in family member cover are common — and are easily closed with a top-up personal funeral policy.',
  },
  {
    id: 'eap',
    icon: '🧠',
    color: '#0D9488',
    name: 'Employee Assistance Programme (EAP)',
    tagline: 'Confidential support for mental health, legal, and financial stress',
    what: 'A confidential support service provided by your employer at no direct cost to you. EAPs typically offer telephonic or face-to-face sessions with psychologists, social workers, legal advisers, and financial counsellors.',
    typical: 'Most EAPs provide 3–6 free counselling sessions per issue per year, legal advice (contracts, labour matters, family law), and basic financial counselling (budgeting, debt guidance). Access is by calling a 24/7 helpline.',
    gap: 'EAPs are not a substitute for ongoing therapy, specialist legal services, or comprehensive financial advice. They are a first-response resource — valuable for acute stress, but not a long-term mental health or financial planning solution.',
    portability: 'Terminates when employment ends. Many people do not know their EAP number until they are already in crisis — your benefits statement should contain the access details.',
    note: 'Tip: Save your EAP helpline number in your phone now, before you need it. EAPs are consistently underutilised — most employees never use a benefit they have already paid for through their remuneration package.',
  },
];

export default function GroupBenefits() {
  const navigate = useNavigate();
  const { trackExpand } = useEngagementTracker('group_benefits');
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const { loading: clientLoading } = useCurrentClient();

  useEffect(() => {
    if (!clientLoading) setLoading(false);
  }, [clientLoading]);

  if (loading) return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
    </div>
  );

  return (
    <div className="px-4 py-6 max-w-lg mx-auto">

      {/* Back */}
      <button onClick={() => navigate('/life')} className="flex items-center gap-1.5 text-xs mb-5 transition-colors" style={{ color: 'var(--text-2)' }}>
        ← Life Insurance
      </button>

      {/* Header */}
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl"
          style={{ background: 'rgba(124,58,237,0.10)', border: '1px solid rgba(124,58,237,0.18)' }}>🏢</div>
        <div>
          <h1 className="text-xl font-bold leading-tight" style={{ color: 'var(--deep)' }}>Group Benefits</h1>
          <p className="text-[11px]" style={{ color: 'var(--text-2)' }}>Corporate benefits · 7 benefit types</p>
        </div>
      </div>
      <p className="text-sm mb-5 leading-relaxed" style={{ color: 'var(--text-2)' }}>
        Your employer provides a benefits package as part of your total remuneration. Most employees do not know exactly what they have — or what they would lose if they resigned tomorrow. This page breaks down each component.
      </p>

      {/* Portability warning banner */}
      <div className="mb-5 p-4 rounded-2xl flex gap-3"
        style={{ background: 'rgba(220,38,38,0.06)', border: '1.5px solid rgba(220,38,38,0.2)' }}>
        <span className="text-xl flex-shrink-0">⚠️</span>
        <div>
          <div className="text-sm font-bold mb-0.5" style={{ color: '#B91C1C' }}>Group cover follows the job — not you</div>
          <p className="text-xs leading-relaxed" style={{ color: '#7F1D1D' }}>
            Every benefit below terminates on your last working day. Resignation, retrenchment, or retirement removes all group cover simultaneously. Personal cover bridges the gap — and can't be taken away by an employer.
          </p>
        </div>
      </div>

      {/* Benefits statements — uploaded from Documents, not here */}
      <button
        onClick={() => navigate('/documents')}
        className="w-full mb-5 p-4 rounded-2xl text-left flex items-center gap-3 transition-all"
        style={{ background: 'rgba(124,58,237,0.04)', border: '1.5px solid rgba(124,58,237,0.18)' }}
      >
        <div className="w-9 h-9 rounded-xl flex items-center justify-center text-xl flex-shrink-0"
          style={{ background: 'rgba(124,58,237,0.12)' }}>📄</div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold" style={{ color: 'var(--deep)' }}>Benefits Statements</div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-2)' }}>Upload your annual benefits statement in Documents</div>
        </div>
        <span className="text-sm flex-shrink-0" style={{ color: '#7C3AED' }}>→</span>
      </button>

      {/* Benefit cards */}
      <div className="space-y-3">
        {BENEFITS.map(b => {
          const isOpen = expanded === b.id;
          return (
            <div key={b.id} className="rounded-2xl overflow-hidden transition-all"
              style={{ border: `1px solid ${b.color}18`, background: `${b.color}04` }}>

              {/* Header */}
              <button className="w-full text-left px-4 py-4" onClick={() => { if (!isOpen) trackExpand(b.id); setExpanded(isOpen ? null : b.id); }}>
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center text-base flex-shrink-0 mt-0.5"
                    style={{ background: `${b.color}15`, border: `1px solid ${b.color}20` }}>
                    {b.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold leading-tight" style={{ color: 'var(--deep)' }}>{b.name}</div>
                        <div className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-2)' }}>{b.tagline}</div>
                      </div>
                      <span className="text-[10px] flex-shrink-0 mt-0.5" style={{ color: 'var(--text-2)', opacity: 0.5 }}>
                        {isOpen ? '▲' : '▼'}
                      </span>
                    </div>
                  </div>
                </div>
              </button>

              {/* Expanded */}
              {isOpen && (
                <div className="px-4 pb-4 space-y-3 border-t" style={{ borderColor: `${b.color}15` }}>
                  <div className="pt-3 space-y-3">

                    {/* What it is */}
                    <div className="p-3 rounded-xl" style={{ background: `${b.color}08` }}>
                      <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: b.color }}>What it is</div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--deep)' }}>{b.what}</p>
                    </div>

                    {/* What's typical */}
                    <div className="p-3 rounded-xl" style={{ background: 'rgba(13,44,26,0.03)', border: '1px solid rgba(13,44,26,0.06)' }}>
                      <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--text-2)' }}>What employers typically provide</div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--deep)' }}>{b.typical}</p>
                    </div>

                    {/* The gap */}
                    <div className="p-3 rounded-xl" style={{ background: 'rgba(220,38,38,0.05)', border: '1px solid rgba(220,38,38,0.12)' }}>
                      <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: '#DC2626' }}>The gap</div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--deep)' }}>{b.gap}</p>
                    </div>

                    {/* Portability */}
                    <div className="p-3 rounded-xl" style={{ background: 'rgba(220,38,38,0.04)', border: '1px solid rgba(220,38,38,0.10)' }}>
                      <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: '#B91C1C' }}>What happens when you leave</div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--deep)' }}>{b.portability}</p>
                    </div>

                    {/* Adviser tip */}
                    <div className="p-3 rounded-xl flex gap-2" style={{ background: 'rgba(201,169,110,0.07)', border: '1px solid rgba(201,169,110,0.2)' }}>
                      <span className="text-sm flex-shrink-0">💡</span>
                      <p className="text-[11px] leading-relaxed" style={{ color: '#92672A' }}>{b.note}</p>
                    </div>
                  </div>

                  <a href={WA} target="_blank" rel="noreferrer"
                    className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-semibold text-white"
                    style={{ background: b.color }}>
                    Discuss my {b.name} →
                  </a>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Refer my employer */}
      <ReferEmployer />

      {/* Bottom CTA */}
      <div className="mt-6 p-4 rounded-2xl" style={{ background: 'rgba(124,58,237,0.05)', border: '1.5px solid rgba(124,58,237,0.18)' }}>
        <p className="text-sm font-bold mb-1" style={{ color: 'var(--deep)' }}>Get a full group benefits review</p>
        <p className="text-xs mb-4 leading-relaxed" style={{ color: 'var(--text-2)' }}>
          Upload your benefits statement above, then book a session with your Partridg3 adviser. They will map your exact group cover against your household's needs, calculate every gap, and show you exactly what personal cover is required to be fully protected — whether you stay in your job or not.
        </p>
        <a href={WA} target="_blank" rel="noreferrer"
          className="flex items-center justify-center gap-2 w-full py-3.5 rounded-xl text-sm font-semibold text-white"
          style={{ background: '#7C3AED' }}>
          Book a group benefits review →
        </a>
      </div>

      <p className="mt-4 text-[10px] text-center leading-relaxed px-2" style={{ color: 'rgba(13,44,26,0.3)' }}>
        This page is for educational purposes only and does not constitute financial advice. All Partridg3 advisers are independently licensed under the FAIS Act (No. 37 of 2002).
      </p>
    </div>
  );
}
