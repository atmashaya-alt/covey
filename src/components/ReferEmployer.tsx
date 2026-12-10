import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

// "Refer my employer" — a Covey client tells their adviser about their employer
// so it lands in the Scrap3 /group-schemes pipeline as a client-sourced lead.

const PURPLE = '#7C3AED';

const field =
  'w-full px-3 py-2.5 rounded-xl text-sm border outline-none';
const fieldStyle = { background: 'rgba(13,44,26,0.02)', borderColor: 'rgba(13,44,26,0.12)', color: 'var(--deep)' } as const;

export default function ReferEmployer() {
  const { user, saId } = useCurrentClient();
  const [ready, setReady]           = useState(false);
  const [alreadyName, setAlready]   = useState<string | null>(null);
  const [name, setName]             = useState('');
  const [hrName, setHrName]         = useState('');
  const [hrEmail, setHrEmail]       = useState('');
  const [note, setNote]             = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone]             = useState(false);
  const [err, setErr]               = useState('');

  useEffect(() => {
    if (!saId) return;
    let cancelled = false;
    (async () => {
      const [{ data: mine }, { data: c }] = await Promise.all([
        supabase.from('employers').select('name').eq('referred_by_sa_id', saId).limit(1).maybeSingle(),
        supabase.from('clients').select('employer_name').eq('sa_id_number', saId).maybeSingle(),
      ]);
      if (cancelled) return;
      if (mine?.name) setAlready(mine.name as string);
      else if (c?.employer_name) setName(c.employer_name as string);
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [saId]);

  async function submit() {
    const employer = name.trim();
    if (!employer || !saId) return;
    setSubmitting(true);
    setErr('');
    try {
      const { data: existing } = await supabase
        .from('employers').select('id, referred_by_sa_id')
        .ilike('name', employer).limit(1).maybeSingle();

      if (existing?.id) {
        if (!existing.referred_by_sa_id) {
          await supabase.from('employers')
            .update({ referred_by_sa_id: saId }).eq('id', existing.id);
        }
      } else {
        await supabase.from('employers').insert({
          name: employer,
          hr_contact_name: hrName.trim(),
          hr_contact_email: hrEmail.trim(),
          notes: note.trim() ? `Client referral: ${note.trim()}` : '',
          source: 'CLIENT_REFERRAL',
          referred_by_sa_id: saId,
          lead_status: 'NOT_CONTACTED',
          scheme_status: 'UNKNOWN',
        });
      }

      // Notify the adviser via the client's latest FNA, if there is one.
      const { data: fna } = await supabase
        .from('fna_records').select('id, adviser_id, client_name')
        .eq('client_sa_id', saId).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (fna?.id && fna.adviser_id) {
        const who = (user?.user_metadata?.full_name as string | undefined) || (fna.client_name as string | undefined) || saId;
        await supabase.from('fna_client_notifications').insert({
          fna_id: fna.id,
          adviser_id: fna.adviser_id,
          client_sa_id: saId,
          client_name: who,
          message: `${who} referred their employer "${employer}" for a group benefits conversation. See Group Schemes.`,
          fields_updated: ['Employer Referral'],
          read: false,
        });
      }
      setDone(true);
    } catch {
      setErr('Could not send that just now — please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!saId || !ready) return null;

  if (alreadyName || done) {
    return (
      <div className="mt-6 p-4 rounded-2xl" style={{ background: 'rgba(124,58,237,0.05)', border: `1.5px solid rgba(124,58,237,0.18)` }}>
        <p className="text-sm font-bold mb-1" style={{ color: 'var(--deep)' }}>Thanks — that's with your adviser</p>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-2)' }}>
          You told us about <span className="font-semibold">{alreadyName || name.trim()}</span>. Your Partridg3 adviser
          will look into whether a workplace group scheme — or a better one — makes sense for your colleagues.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-6 p-4 rounded-2xl" style={{ background: 'rgba(124,58,237,0.05)', border: `1.5px solid rgba(124,58,237,0.18)` }}>
      <p className="text-sm font-bold mb-1" style={{ color: 'var(--deep)' }}>No group cover — or it hasn't kept up?</p>
      <p className="text-xs mb-3 leading-relaxed" style={{ color: 'var(--text-2)' }}>
        Tell us about your employer and your adviser can approach HR about setting up a group scheme, or replacing an
        outdated one. It often costs employees nothing and covers the whole team.
      </p>
      <div className="space-y-2">
        <input className={field} style={fieldStyle} placeholder="Employer / company name"
          value={name} onChange={e => setName(e.target.value)} />
        <input className={field} style={fieldStyle} placeholder="HR / benefits contact name (optional)"
          value={hrName} onChange={e => setHrName(e.target.value)} />
        <input className={field} style={fieldStyle} type="email" placeholder="HR contact email (optional)"
          value={hrEmail} onChange={e => setHrEmail(e.target.value)} />
        <textarea className={field} style={{ ...fieldStyle, resize: 'none' }} rows={2}
          placeholder="Anything useful — team size, current provider, who to speak to (optional)"
          value={note} onChange={e => setNote(e.target.value)} />
      </div>
      {err && <p className="text-[11px] mt-2" style={{ color: '#B91C1C' }}>{err}</p>}
      <button onClick={submit} disabled={submitting || !name.trim()}
        className="mt-3 w-full py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
        style={{ background: PURPLE }}>
        {submitting ? 'Sending…' : 'Send to my adviser'}
      </button>
      <p className="text-[10px] mt-2 leading-relaxed" style={{ color: 'rgba(13,44,26,0.35)' }}>
        We'll only use these details to contact your employer about group benefits, in line with POPIA.
      </p>
    </div>
  );
}
