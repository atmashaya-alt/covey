import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

const SERVICES = [
  {
    icon: '📜',
    title: 'Estate Planning',
    desc: 'Wills, estate duty planning, executor appointment and liquidity strategies designed to honour your intentions.',
  },
  {
    icon: '🏛️',
    title: 'Trust Formation',
    desc: 'Discretionary, vesting and special trusts structured for asset protection, tax efficiency and generational continuity.',
  },
  {
    icon: '🔄',
    title: 'Wealth Transfer',
    desc: 'Multi-generational transfer strategies that preserve capital, minimise estate duty and keep wealth within the family.',
  },
  {
    icon: '💼',
    title: 'Business Assurance',
    desc: 'Buy-and-sell agreements, key person cover and succession frameworks for business owners and partners.',
  },
  {
    icon: '📊',
    title: 'Tax Structuring',
    desc: 'Estate duty reduction, capital gains tax planning, offshore considerations and trust tax compliance.',
  },
  {
    icon: '⚖️',
    title: 'Trustee & Executor Services',
    desc: 'Professional trustee and executor appointments, ensuring your estate is administered with independence and precision.',
  },
];

export default function Shield() {
  const { saId } = useCurrentClient();
  const [form, setForm]         = useState({ name: '', phone: '', message: '' });
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent]         = useState(false);
  const [error, setError]       = useState('');

  function set(f: string, v: string) {
    setForm(prev => ({ ...prev, [f]: v }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      setError('Please provide your name and phone number.');
      return;
    }
    setError('');
    setSubmitting(true);

    // Insert to shield_enquiries — Supabase webhook fires on INSERT → n8n → wealth@partridg3.co.za
    const { error: dbErr } = await supabase.from('shield_enquiries').insert({
      sa_id_number: saId || null,
      full_name:    form.name,
      phone:        form.phone,
      message:      form.message,
      status:       'RECEIVED',
    });

    setSubmitting(false);
    if (dbErr) {
      setError('Could not submit. Please email wealth@partridg3.co.za directly.');
      return;
    }
    setSent(true);
  }

  return (
    <div className="min-h-screen" style={{ background: '#0D1A14' }}>

      {/* Hero */}
      <div className="px-5 pt-10 pb-8 text-center">
        <div className="inline-flex items-center gap-2 mb-6 px-3 py-1.5 rounded-full border border-[#C9A96E]/30 bg-[#C9A96E]/10">
          <span className="text-[#C9A96E] text-xs font-semibold tracking-widest uppercase">Private Wealth</span>
        </div>

        <div className="flex justify-center mb-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#C9A96E] to-[#A07840] flex items-center justify-center shadow-lg">
            <span className="text-2xl">🛡️</span>
          </div>
        </div>

        <h1 className="text-white text-2xl font-bold leading-tight tracking-tight mb-3">
          Built for those who have<br />
          <span style={{ color: '#C9A96E' }}>more to protect.</span>
        </h1>

        <p className="text-white/60 text-sm leading-relaxed max-w-xs mx-auto">
          Partridg3 Shield connects business owners, trustees and high net worth families with senior financial planners and CFPs who specialise in estate structuring, wealth transfer and legacy design.
        </p>
      </div>

      {/* Divider */}
      <div className="mx-5 h-px bg-gradient-to-r from-transparent via-[#C9A96E]/30 to-transparent mb-8" />

      {/* Services */}
      <div className="px-5 mb-8">
        <div className="text-[10px] font-bold tracking-widest uppercase text-[#C9A96E]/70 mb-4 text-center">
          Areas of Expertise
        </div>
        <div className="space-y-3">
          {SERVICES.map(s => (
            <div key={s.title} className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-4 flex gap-3 items-start">
              <span className="text-xl flex-shrink-0 mt-0.5">{s.icon}</span>
              <div>
                <div className="text-white font-semibold text-sm mb-0.5">{s.title}</div>
                <div className="text-white/50 text-xs leading-relaxed">{s.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Divider */}
      <div className="mx-5 h-px bg-gradient-to-r from-transparent via-[#C9A96E]/30 to-transparent mb-8" />

      {/* Enquiry form */}
      <div className="px-5 pb-10">
        <div className="text-center mb-6">
          <div className="text-[10px] font-bold tracking-widest uppercase text-[#C9A96E]/70 mb-2">
            Request a Private Consultation
          </div>
          <p className="text-white/50 text-xs">
            A senior adviser or CFP will respond within 24 business hours.
          </p>
        </div>

        {sent ? (
          <div className="rounded-2xl border border-[#C9A96E]/30 bg-[#C9A96E]/10 p-6 text-center">
            <div className="text-3xl mb-3">✉️</div>
            <div className="text-white font-semibold mb-2">Enquiry Received</div>
            <div className="text-white/50 text-xs leading-relaxed">
              Your enquiry has been logged and forwarded to{' '}
              <span style={{ color: '#C9A96E' }}>wealth@partridg3.co.za</span>.
              A senior adviser will be in touch shortly.
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold tracking-widest uppercase text-white/40 mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                value={form.name}
                onChange={e => set('name', e.target.value)}
                placeholder="Your full name"
                className="w-full bg-white/[0.06] border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder-white/20 focus:outline-none focus:border-[#C9A96E]/50"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold tracking-widest uppercase text-white/40 mb-1.5">
                Contact Number *
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={e => set('phone', e.target.value)}
                placeholder="e.g. 082 000 0000"
                className="w-full bg-white/[0.06] border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder-white/20 focus:outline-none focus:border-[#C9A96E]/50"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold tracking-widest uppercase text-white/40 mb-1.5">
                What would you like to discuss?
              </label>
              <textarea
                value={form.message}
                onChange={e => set('message', e.target.value)}
                rows={4}
                placeholder="e.g. I would like to discuss setting up a trust for my business interests and estate planning for my family..."
                className="w-full bg-white/[0.06] border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder-white/20 focus:outline-none focus:border-[#C9A96E]/50 resize-none"
              />
            </div>

            {error && (
              <div className="text-red-400 text-xs px-1">{error}</div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 rounded-xl font-semibold text-sm transition-all disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #C9A96E, #A07840)', color: '#0D1A14' }}
            >
              {submitting ? 'Sending…' : 'Request Private Consultation'}
            </button>

            <div className="text-center text-white/30 text-[10px] pt-1">
              Your enquiry is sent directly to{' '}
              <span style={{ color: '#C9A96E' }}>wealth@partridg3.co.za</span>
            </div>
          </form>
        )}

        {/* Open Shield App CTA */}
        <div className="mt-6 pt-6 border-t border-white/[0.06] text-center">
          <div className="text-white/30 text-[10px] mb-3">Already have a Shield account?</div>
          <a
            href="https://shield.partridg3.co.za"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-white/20 text-white text-xs font-semibold hover:border-[#C9A96E]/40 transition-colors"
          >
            <span>🛡️</span> Open Shield App →
          </a>
        </div>
      </div>
    </div>
  );
}
