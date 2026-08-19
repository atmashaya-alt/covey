import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

const COMPLAINT_TYPES = [
  { value: 'ADVISER_CONDUCT',  label: 'Adviser Conduct',       desc: 'Concerns about advice or service received' },
  { value: 'INSURER',          label: 'Insurer / Product',      desc: 'Dispute with an insurer or product outcome' },
  { value: 'FAIS_OMBUD',       label: 'FAIS Ombudsman',         desc: 'Formal complaint via the FAIS Ombud' },
  { value: 'ST_OMBUD',         label: 'Short-term Ombudsman',   desc: 'Short-term insurance dispute via the Ombud' },
  { value: 'LT_OMBUD',         label: 'Long-term Ombudsman',    desc: 'Life or disability insurance dispute' },
  { value: 'OTHER',            label: 'Other',                  desc: 'Any other concern or complaint' },
];

const OMBUD_INFO = [
  {
    name: 'FAIS Ombudsman',
    url:  'https://www.faisombud.co.za',
    tel:  '012 762 5000',
    desc: 'For complaints about financial advice and intermediary services.',
  },
  {
    name: 'Ombudsman for Short-term Insurance (OSTI)',
    url:  'https://www.osti.co.za',
    tel:  '011 726 8900',
    desc: 'For disputes relating to short-term (car, home, contents) insurance.',
  },
  {
    name: 'Long-term Insurance Ombudsman (OLTI)',
    url:  'https://www.ombud.co.za',
    tel:  '021 657 5000',
    desc: 'For life, disability, and health insurance disputes.',
  },
];

export default function Complaints() {
  const navigate = useNavigate();
  const { saId } = useCurrentClient();
  const [tab, setTab]     = useState<'lodge' | 'info'>('lodge');
  const [form, setForm]   = useState({ complaint_type: '', description: '' });
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone]   = useState(false);
  const [error, setError] = useState('');

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.complaint_type) { setError('Please select a complaint type.'); return; }
    if (!form.description.trim()) { setError('Please describe your complaint.'); return; }
    setError('');
    setSubmitting(true);

    const { error: dbErr } = await supabase.from('complaints').insert({
      sa_id_number:     saId,
      complaint_type:   form.complaint_type,
      description:      form.description,
      status:           'RECEIVED',
    });

    setSubmitting(false);
    if (dbErr) { setError('Could not submit. Please contact your adviser directly.'); return; }
    setDone(true);
  }

  if (done) {
    return (
      <div className="px-4 pt-6 max-w-lg mx-auto text-center">
        <div className="bg-amber-50 border border-amber-100 rounded-2xl p-8 mt-8">
          <div className="text-5xl mb-4">⚖️</div>
          <h2 className="text-xl font-bold text-[#1A2E26] mb-2">Complaint Received</h2>
          <p className="text-gray-500 text-sm leading-relaxed mb-6">
            We have recorded your complaint. Your adviser will contact you within <strong>48 hours</strong>.
            If you wish to escalate, use the Ombudsman contacts on this page.
          </p>
          <button
            onClick={() => navigate('/dashboard')}
            className="bg-[#1A2E26] text-white text-sm font-semibold px-6 py-3 rounded-xl hover:bg-[#0F1E19] transition-colors"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pt-6 pb-4 max-w-lg mx-auto">
      <button onClick={() => navigate('/dashboard')} className="text-gray-400 text-sm mb-5 flex items-center gap-1 hover:text-gray-600">
        ← Back
      </button>

      <div className="mb-5">
        <h1 className="text-xl font-bold text-[#1A2E26]">Complaints & Disputes</h1>
        <p className="text-gray-400 text-sm mt-1">We take every concern seriously. Lodge a complaint or access Ombudsman information.</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-5">
        {(['lodge', 'info'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-colors ${
              tab === t
                ? 'bg-[#1A2E26] text-white'
                : 'bg-gray-50 text-gray-400 hover:bg-gray-100'
            }`}
          >
            {t === 'lodge' ? 'Lodge Complaint' : 'Ombudsman Info'}
          </button>
        ))}
      </div>

      {tab === 'lodge' ? (
        <form onSubmit={submit} className="space-y-4">
          <div className="card p-4">
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Complaint Type *</label>
            <div className="space-y-2">
              {COMPLAINT_TYPES.map(ct => (
                <button
                  key={ct.value}
                  type="button"
                  onClick={() => set('complaint_type', ct.value)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors ${
                    form.complaint_type === ct.value
                      ? 'border-amber-400 bg-amber-50'
                      : 'border-gray-100 bg-gray-50 hover:border-gray-200'
                  }`}
                >
                  <div className={`text-xs font-semibold ${form.complaint_type === ct.value ? 'text-amber-700' : 'text-[#1A2E26]'}`}>
                    {ct.label}
                  </div>
                  <div className="text-[10px] text-gray-400 mt-0.5">{ct.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="card p-4">
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">
              Describe Your Complaint *
            </label>
            <textarea
              value={form.description}
              onChange={e => set('description', e.target.value)}
              rows={5}
              placeholder="Describe the issue clearly: what happened, when, who was involved, and what outcome you are seeking..."
              className="w-full text-sm text-[#1A2E26] placeholder-gray-300 border border-gray-100 rounded-xl px-3 py-2.5 resize-none focus:outline-none focus:border-amber-400"
            />
          </div>

          {error && (
            <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3 text-red-600 text-xs">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-[#1A2E26] text-white text-sm font-semibold py-3.5 rounded-xl hover:bg-[#0F1E19] transition-colors disabled:opacity-60"
          >
            {submitting ? 'Submitting…' : 'Submit Complaint'}
          </button>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4 mb-2">
            <div className="text-amber-700 text-xs leading-relaxed">
              <strong>Your rights:</strong> You have the right to escalate any unresolved complaint to the appropriate Ombudsman free of charge. These are independent bodies that hold financial service providers accountable.
            </div>
          </div>
          {OMBUD_INFO.map(o => (
            <div key={o.name} className="card p-4">
              <div className="text-sm font-bold text-[#1A2E26] mb-1">{o.name}</div>
              <div className="text-xs text-gray-400 mb-3 leading-snug">{o.desc}</div>
              <div className="flex gap-2">
                <a
                  href={`tel:${o.tel.replace(/\s/g,'')}`}
                  className="flex-1 text-center text-xs font-semibold py-2 bg-[#1A2E26] text-white rounded-xl hover:bg-[#0F1E19] transition-colors"
                >
                  📞 {o.tel}
                </a>
                <a
                  href={o.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 text-center text-xs font-semibold py-2 border border-gray-100 text-[#1A2E26] rounded-xl hover:bg-gray-50 transition-colors"
                >
                  🌐 Website
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
