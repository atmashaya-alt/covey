import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

const CENTRAL_WA = '27718810266';

type Profile = { display_name: string | null; avatar_url: string | null; fsp_number: string | null; fsca_rep_number: string | null };
type Qualification = { id: string; qualification_name: string; institution: string | null; nqf_level: number | null; completion_date: string | null; status: string };
type ReExam = { id: string; exam_type: string; pass_date: string | null; status: string };

function fmtYear(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).getFullYear();
}

export default function AdviserProfile() {
  const navigate = useNavigate();
  const { saId, loading: clientLoading } = useCurrentClient();
  const [adviserName, setAdviserName] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [quals, setQuals] = useState<Qualification[]>([]);
  const [reExams, setReExams] = useState<ReExam[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (clientLoading) return;
    if (!saId) { setLoading(false); return; }
    load();
  }, [saId, clientLoading]);

  async function load() {
    setLoading(true);
    const { data: clientRow } = await supabase.from('clients').select('adviser_id,adviser_name').eq('sa_id_number', saId).maybeSingle();
    const adviserId = (clientRow as { adviser_id: string | null } | null)?.adviser_id;
    setAdviserName((clientRow as { adviser_name: string | null } | null)?.adviser_name ?? null);

    if (!adviserId) { setLoading(false); return; }

    // adviser_qualifications/re_exams key off adviser_compliance.id, not the
    // adviser's real auth user_id directly — resolve that compliance row
    // first, same join path the RLS policies use.
    const [profRes, complianceRes] = await Promise.all([
      supabase.from('adviser_profiles').select('display_name,avatar_url,fsp_number,fsca_rep_number').eq('user_id', adviserId).maybeSingle(),
      supabase.from('adviser_compliance_client_view').select('id').eq('user_id', adviserId).maybeSingle(),
    ]);
    setProfile((profRes.data as Profile) ?? null);

    const complianceId = (complianceRes.data as { id: string } | null)?.id;
    if (complianceId) {
      const [qualRes, reRes] = await Promise.all([
        supabase.from('adviser_qualifications').select('id,qualification_name,institution,nqf_level,completion_date,status').eq('adviser_id', complianceId).order('completion_date', { ascending: false }),
        supabase.from('re_exams').select('id,exam_type,pass_date,status').eq('adviser_id', complianceId),
      ]);
      setQuals(((qualRes.data as Qualification[]) || []).filter(q => q.status === 'ACTIVE'));
      setReExams(((reRes.data as ReExam[]) || []).filter(r => r.status === 'PASSED'));
    }
    setLoading(false);
  }

  const name = profile?.display_name ?? adviserName ?? 'Your Adviser';
  const re5 = reExams.find(r => r.exam_type === 'RE5');

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 max-w-lg mx-auto">
      <button onClick={() => navigate(-1)} className="text-sm mb-4" style={{ color: 'var(--text-2)' }}>← Back</button>

      {/* Identity card */}
      <div className="rounded-3xl p-6 mb-5" style={{
        background: 'linear-gradient(155deg, rgba(255,255,255,0.94) 0%, rgba(255,255,255,0.82) 100%)',
        boxShadow: '0 0 0 1.5px rgba(5,150,105,0.18), 0 10px 36px rgba(5,150,105,0.10), 0 1px 0 rgba(255,255,255,0.95) inset',
        border: '1.5px solid rgba(5,150,105,0.18)',
      }}>
        <div className="flex items-center gap-4 mb-4">
          {profile?.avatar_url ? (
            <img src={profile.avatar_url} alt="" className="w-16 h-16 rounded-2xl object-cover flex-shrink-0" style={{ boxShadow: '0 2px 8px rgba(13,44,26,0.12)' }} />
          ) : (
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center flex-shrink-0 font-bold text-2xl text-white"
              style={{ background: 'linear-gradient(135deg, #059669, #047857)', boxShadow: '0 2px 8px rgba(5,150,105,0.25)' }}>
              {name.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-lg font-bold" style={{ color: 'var(--deep)' }}>{name}</div>
            <div className="flex items-center gap-1.5 mt-1">
              <div className="w-1.5 h-1.5 rounded-full" style={{ background: '#059669' }} />
              <span className="text-[10px] font-semibold" style={{ color: '#059669' }}>Licensed FAIS Adviser · Regulated by FSCA</span>
            </div>
          </div>
        </div>

        {(profile?.fsp_number || profile?.fsca_rep_number) && (
          <div className="flex gap-4 pt-4" style={{ borderTop: '1px solid rgba(13,44,26,0.08)' }}>
            {profile?.fsp_number && (
              <div>
                <div className="text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-2)' }}>FSP Number</div>
                <div className="text-sm font-mono font-semibold" style={{ color: 'var(--deep)' }}>{profile.fsp_number}</div>
              </div>
            )}
            {profile?.fsca_rep_number && (
              <div>
                <div className="text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-2)' }}>FSCA Rep Number</div>
                <div className="text-sm font-mono font-semibold" style={{ color: 'var(--deep)' }}>{profile.fsca_rep_number}</div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Qualifications */}
      <div className="rounded-2xl p-5 mb-4" style={{ border: '1px solid rgba(0,0,0,0.08)' }}>
        <div className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-2)' }}>Qualifications</div>
        {re5 && (
          <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-xl" style={{ background: 'rgba(5,150,105,0.06)' }}>
            <span style={{ color: '#059669' }}>✓</span>
            <span className="text-xs font-semibold" style={{ color: 'var(--deep)' }}>
              RE5 Qualified{re5.pass_date ? ` — Regulatory Exam passed ${fmtYear(re5.pass_date)}` : ''}
            </span>
          </div>
        )}
        {quals.length === 0 && !re5 ? (
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>No qualifications on file yet.</p>
        ) : (
          <div className="space-y-3">
            {quals.map(q => (
              <div key={q.id} className="flex items-start gap-2.5">
                <div className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0" style={{ background: '#059669' }} />
                <div>
                  <div className="text-sm font-semibold" style={{ color: 'var(--deep)' }}>
                    {q.qualification_name}{q.nqf_level ? ` (NQF ${q.nqf_level})` : ''}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-2)' }}>
                    {[q.institution, fmtYear(q.completion_date)].filter(Boolean).join(' · ')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <a href={`https://wa.me/${CENTRAL_WA}`} target="_blank" rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-semibold text-white"
        style={{ background: '#25D366', boxShadow: '0 2px 8px rgba(37,211,102,0.35)' }}>
        💬 Message us on WhatsApp
      </a>
      <p className="text-[10px] text-center mt-3" style={{ color: 'var(--text-2)' }}>
        Routed through Partridg3's support line so your query is tracked and answered even if your adviser is unavailable.
      </p>
    </div>
  );
}
