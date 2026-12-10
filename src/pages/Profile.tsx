import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import AvatarUpload from '../components/AvatarUpload';
import { useCurrentClient } from '../hooks/useCurrentClient';
import {
  ageFromSaId, bandForAge, buildPillars, overallScore, scoreColor,
  type FnaForScoring,
} from '../lib/wellnessScore';

type ClientRow = {
  full_name?: string; sa_id_number?: string; phone_number?: string; email?: string;
  status?: string; insurer?: string; product?: string; monthly_premium?: number;
  next_review_date?: string; adviser_name?: string; lead_source?: string;
  reengagement_opt_out?: boolean; postal_code?: string;
};

type FnaRow = {
  id: string;
  adviser_id: string;
  // Financial info
  gross_monthly_income?: number;
  number_of_dependants?: number;
  medical_aid_scheme?: string;
  medical_aid_plan?: string;
  medical_aid_members?: number;
  medical_aid_monthly_contribution?: number;
  employer_name?: string;
  occupation?: string;
  client_phone?: string;
  client_email?: string;
  has_pending_client_update?: boolean;
  client_name?: string;
  // Existing cover (editable by client)
  lc_existing_cover?: number;
  dd_existing_cover?: number;
  cd_existing_cover?: number;
  tip_existing_monthly_benefit?: number;
  pip_existing_monthly_benefit?: number;
  ef_existing_liquid_savings?: number;
  will_exists?: boolean;
  // Group employer (read-only)
  employer_group_life?: number;
  employer_group_ip_monthly?: number | null;
  employer_group_disability_monthly?: number | null;
  employer_group_funeral?: number | null;
  // Recommendations (for score calculation)
  lc_system_recommendation?: number | null;
  lc_adviser_recommendation?: number | null;
  dd_system_recommendation?: number | null;
  dd_adviser_recommendation?: number | null;
  cd_system_recommendation?: number | null;
  cd_adviser_recommendation?: number | null;
  tip_system_recommendation?: number | null;
  tip_adviser_recommendation?: number | null;
  pip_system_recommendation?: number | null;
  pip_adviser_recommendation?: number | null;
  ret_fv_savings?: number | null;
  ret_fv_contributions?: number | null;
  ret_target_capital?: number | null;
  ef_system_recommendation?: number | null;
  ef_adviser_recommendation?: number | null;
  est_liquid_assets?: number;
  est_life_cover_in_estate?: number;
  est_total_settlement?: number | null;
  fna_funeral_members?: { existing_cover: number; recommended_cover: number }[];
};

type BankingDetails = {
  account_holder?: string; bank_name?: string; account_type?: string;
  account_number?: string; branch_code?: string; debit_date?: number; verified?: boolean;
};

type EditableFields = {
  gross_monthly_income: number;
  number_of_dependants: number;
  medical_aid_scheme: string;
  medical_aid_plan: string;
  medical_aid_members: number;
  medical_aid_monthly_contribution: number;
  employer_name: string;
  occupation: string;
  client_phone: string;
  client_email: string;
};

type CoverFields = {
  lc_existing_cover: number;
  dd_existing_cover: number;
  cd_existing_cover: number;
  tip_existing_monthly_benefit: number;
  pip_existing_monthly_benefit: number;
  ef_existing_liquid_savings: number;
  will_exists: boolean;
};

const FIELD_LABELS: Record<keyof EditableFields, string> = {
  gross_monthly_income:             'Gross Monthly Income',
  number_of_dependants:             'Number of Dependants',
  medical_aid_scheme:               'Medical Aid Scheme',
  medical_aid_plan:                 'Medical Aid Plan / Option',
  medical_aid_members:              'Medical Aid Members',
  medical_aid_monthly_contribution: 'Medical Aid Monthly Contribution',
  employer_name:                    'Employer Name',
  occupation:                       'Occupation / Job Title',
  client_phone:                     'Phone Number',
  client_email:                     'Email Address',
};

const COVER_LABELS: Record<keyof CoverFields, string> = {
  lc_existing_cover:             'Life Cover',
  dd_existing_cover:             'Dread Disease Cover',
  cd_existing_cover:             'Capital Disability Cover',
  tip_existing_monthly_benefit:  'Temporary Income Protection (monthly)',
  pip_existing_monthly_benefit:  'Permanent Income Protection (monthly)',
  ef_existing_liquid_savings:    'Emergency Fund / Liquid Savings',
  will_exists:                   'Valid Will in Place',
};

export default function Profile() {
  const navigate = useNavigate();
  const { user, saId, loading: clientLoading } = useCurrentClient();
  const [client,       setClient]       = useState<ClientRow | null>(null);
  const [fna,          setFna]          = useState<FnaRow | null>(null);
  const [banking,      setBanking]      = useState<BankingDetails | null>(null);
  const [familyCount,  setFamilyCount]  = useState(0);
  const [loading,      setLoading]      = useState(true);
  const [editing,      setEditing]      = useState(false);
  const [saving,       setSaving]       = useState(false);
  const [savedMsg,     setSavedMsg]     = useState('');
  const [avatarUrl,    setAvatarUrl]    = useState<string | null>(null);
  const [coverEditing, setCoverEditing] = useState(false);
  const [coverSaving,  setCoverSaving]  = useState(false);
  const [notifSaving,  setNotifSaving]  = useState(false);
  const [postalCode,       setPostalCode]       = useState('');
  const [postalCodeSaving, setPostalCodeSaving] = useState(false);
  const [postalCodeSaved,  setPostalCodeSaved]  = useState(false);

  const [form, setForm] = useState<EditableFields>({
    gross_monthly_income: 0, number_of_dependants: 0,
    medical_aid_scheme: '', medical_aid_plan: '', medical_aid_members: 1,
    medical_aid_monthly_contribution: 0, employer_name: '', occupation: '',
    client_phone: '', client_email: '',
  });

  const [coverForm, setCoverForm] = useState<CoverFields>({
    lc_existing_cover: 0,
    dd_existing_cover: 0,
    cd_existing_cover: 0,
    tip_existing_monthly_benefit: 0,
    pip_existing_monthly_benefit: 0,
    ef_existing_liquid_savings: 0,
    will_exists: false,
  });

  useEffect(() => {
    if (clientLoading) return;
    async function load() {
      if (!user) return;

      const [cRes, fRes, bRes] = await Promise.all([
        supabase.from('clients').select('*').eq('sa_id_number', saId).single(),
        supabase.from('fna_records')
          .select(`
            id,adviser_id,gross_monthly_income,number_of_dependants,
            medical_aid_scheme,medical_aid_plan,medical_aid_members,medical_aid_monthly_contribution,
            employer_name,occupation,client_phone,client_email,has_pending_client_update,client_name,
            lc_existing_cover,dd_existing_cover,cd_existing_cover,
            tip_existing_monthly_benefit,pip_existing_monthly_benefit,
            ef_existing_liquid_savings,will_exists,will_last_updated,
            employer_group_life,employer_group_ip_monthly,employer_group_disability_monthly,employer_group_funeral,
            lc_system_recommendation,lc_adviser_recommendation,
            dd_system_recommendation,dd_adviser_recommendation,
            cd_system_recommendation,cd_adviser_recommendation,
            tip_system_recommendation,tip_adviser_recommendation,
            pip_system_recommendation,pip_adviser_recommendation,
            ret_fv_savings,ret_fv_contributions,ret_target_capital,
            ef_system_recommendation,ef_adviser_recommendation,
            est_liquid_assets,est_life_cover_in_estate,est_total_settlement,
            fna_funeral_members(existing_cover,recommended_cover)
          `)
          .eq('client_sa_id', saId)
          .not('status', 'eq', 'EXPORTED')
          .order('created_at', { ascending: false })
          .limit(1)
          .single(),
        // Only what a masked debit-order confirmation line needs — never the
        // branch code or the full account number in the portal. account_holder
        // is fetched but only shown as initial + surname.
        supabase.from('banking_details')
          .select('account_holder, bank_name, account_type, account_number, debit_date, verified')
          .eq('sa_id_number', saId).order('created_at', { ascending: false }).limit(1).single(),
      ]);

      if (cRes.data) {
        setClient(cRes.data as ClientRow);
        setAvatarUrl((cRes.data as ClientRow & { avatar_url?: string }).avatar_url ?? null);
        setPostalCode((cRes.data as ClientRow).postal_code ?? '');
      }
      if (fRes.data) {
        const row = fRes.data as FnaRow;
        setFna(row);
        setForm({
          gross_monthly_income:             row.gross_monthly_income ?? 0,
          number_of_dependants:             row.number_of_dependants ?? 0,
          medical_aid_scheme:               row.medical_aid_scheme ?? '',
          medical_aid_plan:                 row.medical_aid_plan ?? '',
          medical_aid_members:              row.medical_aid_members ?? 1,
          medical_aid_monthly_contribution: row.medical_aid_monthly_contribution ?? 0,
          employer_name:                    row.employer_name ?? '',
          occupation:                       row.occupation ?? '',
          client_phone:                     row.client_phone ?? cRes.data?.phone_number ?? '',
          client_email:                     row.client_email ?? cRes.data?.email ?? '',
        });
        setCoverForm({
          lc_existing_cover:            row.lc_existing_cover ?? 0,
          dd_existing_cover:            row.dd_existing_cover ?? 0,
          cd_existing_cover:            row.cd_existing_cover ?? 0,
          tip_existing_monthly_benefit: row.tip_existing_monthly_benefit ?? 0,
          pip_existing_monthly_benefit: row.pip_existing_monthly_benefit ?? 0,
          ef_existing_liquid_savings:   row.ef_existing_liquid_savings ?? 0,
          will_exists:                  row.will_exists ?? false,
        });
      }
      if (bRes.data) setBanking(bRes.data as BankingDetails);
      setLoading(false);

      supabase.from('client_family_members').select('id', { count: 'exact', head: true })
        .eq('client_sa_id', saId).then(({ count }) => setFamilyCount(count || 0));
    }
    load();
  }, [clientLoading, user, saId]);

  async function handleSave() {
    if (!fna) return;
    setSaving(true);
    try {
      if (!user) return;
      const userName = user.user_metadata?.full_name || client?.full_name || 'Client';

      const changedFields: (keyof EditableFields)[] = (Object.keys(form) as (keyof EditableFields)[])
        .filter(key => String(form[key]) !== String((fna as unknown as Record<string, unknown>)[key] ?? ''));

      if (changedFields.length === 0) { setEditing(false); setSaving(false); return; }

      const updatePayload: Partial<EditableFields> & { has_pending_client_update: boolean } = {
        ...Object.fromEntries(changedFields.map(k => [k, form[k]])) as Partial<EditableFields>,
        has_pending_client_update: true,
      };

      const { error } = await supabase.from('fna_records').update(updatePayload).eq('id', fna.id);
      if (error) throw error;

      const auditEntries = changedFields.map(field => ({
        fna_id:          fna.id,
        field_name:      field,
        field_label:     FIELD_LABELS[field],
        old_value:       String((fna as unknown as Record<string, unknown>)[field] ?? '') || null,
        new_value:       String(form[field]) || null,
        changed_by:      user.id,
        changed_by_name: userName,
        source:          'COVEY',
        role:            'CLIENT',
      }));
      await supabase.from('fna_audit_log').insert(auditEntries);

      await supabase.from('fna_client_notifications').insert({
        fna_id:         fna.id,
        adviser_id:     fna.adviser_id,
        client_sa_id:   saId,
        client_name:    client?.full_name ?? saId,
        message:        `${userName} updated their financial information on Covey.`,
        fields_updated: changedFields.map(k => FIELD_LABELS[k]),
        read:           false,
      });

      setFna(prev => prev ? { ...prev, ...updatePayload } : prev);
      setEditing(false);
      setSavedMsg('Your information has been sent to your adviser for review.');
      setTimeout(() => setSavedMsg(''), 6000);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  async function handleCoverSave() {
    if (!fna) return;
    setCoverSaving(true);
    try {
      if (!user) return;
      const userName = user.user_metadata?.full_name || client?.full_name || 'Client';

      const updatePayload = { ...coverForm, has_pending_client_update: true };
      const { error } = await supabase.from('fna_records').update(updatePayload).eq('id', fna.id);
      if (error) throw error;

      // Audit log for cover changes
      const auditEntries = (Object.keys(coverForm) as (keyof CoverFields)[])
        .filter(k => coverForm[k] !== (fna[k] ?? (typeof coverForm[k] === 'boolean' ? false : 0)))
        .map(k => ({
          fna_id:          fna.id,
          field_name:      k,
          field_label:     COVER_LABELS[k],
          old_value:       String(fna[k] ?? ''),
          new_value:       String(coverForm[k]),
          changed_by:      user.id,
          changed_by_name: userName,
          source:          'COVEY',
          role:            'CLIENT',
        }));
      if (auditEntries.length > 0) {
        await supabase.from('fna_audit_log').insert(auditEntries);
      }

      await supabase.from('fna_client_notifications').insert({
        fna_id:         fna.id,
        adviser_id:     fna.adviser_id,
        client_sa_id:   saId,
        client_name:    client?.full_name ?? saId,
        message:        `${userName} updated their existing cover amounts on Covey. Please review and update the FNA if needed.`,
        fields_updated: Object.keys(coverForm).map(k => COVER_LABELS[k as keyof CoverFields]),
        read:           false,
      });

      // Recalculate and persist wellness score
      const updatedFna: FnaForScoring = {
        lc_existing_cover:            coverForm.lc_existing_cover,
        employer_group_life:          fna.employer_group_life ?? 0,
        lc_system_recommendation:     fna.lc_system_recommendation ?? null,
        lc_adviser_recommendation:    fna.lc_adviser_recommendation ?? null,
        dd_existing_cover:            coverForm.dd_existing_cover,
        dd_system_recommendation:     fna.dd_system_recommendation ?? null,
        dd_adviser_recommendation:    fna.dd_adviser_recommendation ?? null,
        cd_existing_cover:            coverForm.cd_existing_cover,
        cd_system_recommendation:     fna.cd_system_recommendation ?? null,
        cd_adviser_recommendation:    fna.cd_adviser_recommendation ?? null,
        tip_existing_monthly_benefit: coverForm.tip_existing_monthly_benefit,
        tip_system_recommendation:    fna.tip_system_recommendation ?? null,
        tip_adviser_recommendation:   fna.tip_adviser_recommendation ?? null,
        pip_existing_monthly_benefit: coverForm.pip_existing_monthly_benefit,
        pip_system_recommendation:    fna.pip_system_recommendation ?? null,
        pip_adviser_recommendation:   fna.pip_adviser_recommendation ?? null,
        ret_fv_savings:               fna.ret_fv_savings ?? null,
        ret_fv_contributions:         fna.ret_fv_contributions ?? null,
        ret_target_capital:           fna.ret_target_capital ?? null,
        ef_existing_liquid_savings:   coverForm.ef_existing_liquid_savings,
        ef_system_recommendation:     fna.ef_system_recommendation ?? null,
        ef_adviser_recommendation:    fna.ef_adviser_recommendation ?? null,
        est_liquid_assets:            fna.est_liquid_assets ?? 0,
        est_life_cover_in_estate:     fna.est_life_cover_in_estate ?? 0,
        est_total_settlement:         fna.est_total_settlement ?? null,
        will_exists:                  coverForm.will_exists,
        will_last_updated:            (fna as Record<string, unknown>).will_last_updated as string | null ?? null,
        fna_funeral_members:          fna.fna_funeral_members ?? [],
        employer_group_ip_monthly:            fna.employer_group_ip_monthly ?? null,
        employer_group_disability_monthly:    fna.employer_group_disability_monthly ?? null,
        employer_group_funeral:               fna.employer_group_funeral ?? 0,
        // STI (not captured on Profile page — use safe defaults for scoring)
        sti_vehicles_insured:  false,
        sti_buildings_insured: false,
        sti_contents_insured:  false,
        sti_portables_insured: false,
        sti_total_monthly:     0,
        sti_uninsured_flag:    false,
        sti_underinsured_flag: false,
        // Health (not captured on Profile page — use safe defaults for scoring)
        health_has_gap_cover:        false,
        health_has_health_insurance: false,
        health_gap_flag:             false,
        health_uninsured_flag:       false,
      };

      const age = ageFromSaId(saId ?? '');
      const band = bandForAge(age);
      const pillars = buildPillars(updatedFna, band);
      const newScore = overallScore(pillars);

      await supabase.from('clients').update({
        wellness_score: newScore,
        wellness_score_updated_at: new Date().toISOString(),
      }).eq('sa_id_number', saId);

      setFna(prev => prev ? { ...prev, ...updatePayload } : prev);
      setCoverEditing(false);
      setSavedMsg(`Your cover information was updated. Financial wellness score: ${newScore}%.`);
      setTimeout(() => setSavedMsg(''), 8000);
    } catch (err) {
      console.error(err);
    } finally {
      setCoverSaving(false);
    }
  }

  async function handleAvatarUploaded(url: string) {
    setAvatarUrl(url);
    const saId = client?.sa_id_number;
    if (saId) await supabase.from('clients').update({ avatar_url: url }).eq('sa_id_number', saId);
  }

  async function toggleReengagement() {
    const saId = client?.sa_id_number;
    if (!saId) return;
    const next = !client?.reengagement_opt_out;
    setNotifSaving(true);
    await supabase.from('clients').update({ reengagement_opt_out: next }).eq('sa_id_number', saId);
    setClient(c => c ? { ...c, reengagement_opt_out: next } : c);
    setNotifSaving(false);
  }

  // Coarse-only geolocation (postal code, not GPS) — used to show nearby
  // Rewards partner discounts and, in aggregate only, to help pitch new
  // local businesses ("N clients already in this area"). Never shared
  // with partners individually.
  async function savePostalCode() {
    const saId = client?.sa_id_number;
    if (!saId) return;
    setPostalCodeSaving(true);
    await supabase.from('clients').update({ postal_code: postalCode.trim() || null }).eq('sa_id_number', saId);
    setClient(c => c ? { ...c, postal_code: postalCode.trim() } : c);
    setPostalCodeSaving(false);
    setPostalCodeSaved(true);
    setTimeout(() => setPostalCodeSaved(false), 3000);
  }

  if (loading) return (
    <div className="px-4 pt-6 max-w-lg mx-auto space-y-4">
      {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-32 bg-gray-100 rounded-2xl animate-pulse" />)}
    </div>
  );

  const R = (n?: number) => n ? `R ${Number(n).toLocaleString('en-ZA')}` : undefined;
  const hasCoverData = fna && (
    (fna.lc_existing_cover ?? 0) > 0 ||
    (fna.dd_existing_cover ?? 0) > 0 ||
    (fna.cd_existing_cover ?? 0) > 0 ||
    (fna.tip_existing_monthly_benefit ?? 0) > 0 ||
    (fna.ef_existing_liquid_savings ?? 0) > 0 ||
    fna.will_exists
  );

  return (
    <div className="px-4 pt-6 pb-4 max-w-lg mx-auto">
      {/* Avatar */}
      {user?.id && (
        <div className="flex flex-col items-center mb-6">
          <AvatarUpload
            userId={user.id}
            currentUrl={avatarUrl}
            name={client?.full_name}
            size={96}
            onUploaded={handleAvatarUploaded}
          />
          <p className="text-[11px] mt-2" style={{color:'var(--text-2)'}}>Tap to update your photo</p>
        </div>
      )}

      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#1A2E26]">My Profile</h1>
          <p className="text-gray-400 text-sm mt-1">
            {editing ? 'Update your information below.' : 'Your financial profile on Partridg3.'}
          </p>
        </div>
        {fna && !editing && !coverEditing && (
          <button onClick={() => setEditing(true)}
            className="text-xs font-semibold px-4 py-2 rounded-xl"
            style={{ background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' }}>
            Update Info
          </button>
        )}
        {(editing || coverEditing) && (
          <button onClick={() => { setEditing(false); setCoverEditing(false); }}
            className="text-xs px-3 py-2 rounded-xl text-gray-400">
            Cancel
          </button>
        )}
      </div>

      {/* Success / status message */}
      {savedMsg && (
        <div className="mb-4 px-4 py-3 rounded-2xl text-sm"
          style={{ background: '#F0FDF4', border: '1px solid #A7F3D0', color: '#065F46' }}>
          ✓ {savedMsg}
        </div>
      )}

      {/* Pending update notice */}
      {fna?.has_pending_client_update && !editing && !coverEditing && (
        <div className="mb-4 px-4 py-3 rounded-2xl text-sm"
          style={{ background: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E' }}>
          ⏳ Your recent updates are with your adviser for review.
        </div>
      )}

      {/* Personal Details */}
      <Section title="Personal Details">
        <Row label="Full Name"    value={client?.full_name} />
        <Row label="SA ID Number" value={client?.sa_id_number} mono />
      </Section>

      {/* My Family & Beneficiaries — entry point */}
      <button
        onClick={() => navigate('/family')}
        className="w-full card-hover p-4 mb-4 flex items-center gap-3.5 text-left"
        style={{ background: 'linear-gradient(155deg, rgba(5,150,105,0.08), rgba(5,150,105,0.02))', border: '1px solid rgba(5,150,105,0.15)' }}
      >
        <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl flex-shrink-0"
          style={{ background: 'rgba(5,150,105,0.14)', border: '1px solid rgba(5,150,105,0.22)',
            boxShadow: '0 3px 10px rgba(5,150,105,0.16), 0 2px 0 rgba(5,150,105,0.24), 0 1px 0 rgba(255,255,255,0.7) inset' }}>
          👨‍👩‍👧
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-bold" style={{ color: '#1A2E26' }}>My Family &amp; Beneficiaries</div>
          <div className="text-[11px] mt-0.5 leading-snug" style={{ color: '#6B7280' }}>
            {familyCount > 0 ? `${familyCount} member${familyCount !== 1 ? 's' : ''} on record` : 'Add dependants and nominate beneficiaries'}
          </div>
        </div>
        <div className="text-lg flex-shrink-0" style={{ color: '#059669' }}>→</div>
      </button>

      {/* Financial Info — editable */}
      {editing && fna ? (
        <div className="card p-4 mb-4 space-y-4">
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-3">
            Financial Information — Edit
          </div>
          <div className="space-y-3">
            <FieldInput label="Gross Monthly Income (R)" type="number"
              value={form.gross_monthly_income} onChange={v => setForm(f => ({ ...f, gross_monthly_income: Number(v) }))}
              placeholder="e.g. 35000" />
            <FieldInput label="Number of Dependants" type="number"
              value={form.number_of_dependants} onChange={v => setForm(f => ({ ...f, number_of_dependants: Number(v) }))}
              placeholder="e.g. 2" />
            <FieldInput label="Employer Name"
              value={form.employer_name} onChange={v => setForm(f => ({ ...f, employer_name: v as string }))}
              placeholder="e.g. Standard Bank" />
            <FieldInput label="Occupation / Job Title"
              value={form.occupation} onChange={v => setForm(f => ({ ...f, occupation: v as string }))}
              placeholder="e.g. Senior Engineer" />
            <FieldInput label="Email Address" type="email"
              value={form.client_email} onChange={v => setForm(f => ({ ...f, client_email: v as string }))}
              placeholder="you@email.com" />
            <FieldInput label="Phone Number" type="tel"
              value={form.client_phone} onChange={v => setForm(f => ({ ...f, client_phone: v as string }))}
              placeholder="+27 71 000 0000" />
          </div>
          <div className="border-t border-gray-100 pt-4">
            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-3">Medical Aid</div>
            <div className="space-y-3">
              <FieldInput label="Medical Aid Scheme"
                value={form.medical_aid_scheme} onChange={v => setForm(f => ({ ...f, medical_aid_scheme: v as string }))}
                placeholder="e.g. Discovery Health, Bonitas" />
              <FieldInput label="Plan / Option"
                value={form.medical_aid_plan} onChange={v => setForm(f => ({ ...f, medical_aid_plan: v as string }))}
                placeholder="e.g. Classic Comprehensive" />
              <FieldInput label="Number of Members" type="number"
                value={form.medical_aid_members} onChange={v => setForm(f => ({ ...f, medical_aid_members: Number(v) }))}
                placeholder="1" />
              <FieldInput label="Monthly Contribution (R)" type="number"
                value={form.medical_aid_monthly_contribution} onChange={v => setForm(f => ({ ...f, medical_aid_monthly_contribution: Number(v) }))}
                placeholder="e.g. 4200" />
            </div>
          </div>
          <div className="text-[11px] text-gray-400 leading-relaxed px-1">
            Your adviser will be notified of these updates and will confirm the changes with you.
          </div>
          <button onClick={handleSave} disabled={saving}
            className="w-full py-3 rounded-2xl text-sm font-bold"
            style={{ background: saving ? '#D1FAE5' : '#059669', color: saving ? '#059669' : '#fff' }}>
            {saving ? 'Sending to adviser…' : 'Submit Updates'}
          </button>
        </div>
      ) : (
        <>
          <Section title="Financial Information" comingSoon={!fna}>
            {fna ? (
              <>
                <Row label="Gross Monthly Income"   value={R(fna.gross_monthly_income)} />
                <Row label="Number of Dependants"   value={fna.number_of_dependants != null ? String(fna.number_of_dependants) : undefined} />
                <Row label="Employer"               value={fna.employer_name} />
                <Row label="Occupation"             value={fna.occupation} />
                <Row label="Email"                  value={fna.client_email} />
                <Row label="Phone"                  value={fna.client_phone} />
              </>
            ) : null}
          </Section>

          <Section title="Medical Aid" comingSoon={!fna?.medical_aid_scheme}>
            {fna?.medical_aid_scheme ? (
              <>
                <Row label="Scheme"        value={fna.medical_aid_scheme} />
                <Row label="Plan / Option" value={fna.medical_aid_plan} />
                <Row label="Members"       value={fna.medical_aid_members != null ? String(fna.medical_aid_members) : undefined} />
                <Row label="Monthly Cost"  value={R(fna.medical_aid_monthly_contribution)} />
              </>
            ) : null}
          </Section>
        </>
      )}

      {/* Existing Cover — editable */}
      {fna && !editing && (
        coverEditing ? (
          <div className="card p-4 mb-4">
            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">
              My Existing Cover — Update
            </div>
            <p className="text-[11px] text-gray-400 mb-4 leading-relaxed">
              Enter the benefit amounts you already have in place. These update your financial wellness score immediately.
              You can upload a benefits statement as evidence from the Documents tab.
            </p>
            <div className="space-y-3">
              <FieldInput label="Life Cover (R)" type="number"
                value={coverForm.lc_existing_cover}
                onChange={v => setCoverForm(f => ({ ...f, lc_existing_cover: Number(v) }))}
                placeholder="e.g. 2000000" />
              <FieldInput label="Dread Disease Cover (R)" type="number"
                value={coverForm.dd_existing_cover}
                onChange={v => setCoverForm(f => ({ ...f, dd_existing_cover: Number(v) }))}
                placeholder="e.g. 500000" />
              <FieldInput label="Capital Disability Cover (R)" type="number"
                value={coverForm.cd_existing_cover}
                onChange={v => setCoverForm(f => ({ ...f, cd_existing_cover: Number(v) }))}
                placeholder="e.g. 1500000" />
              <FieldInput label="Income Protection — monthly benefit (R)" type="number"
                value={coverForm.tip_existing_monthly_benefit}
                onChange={v => setCoverForm(f => ({ ...f, tip_existing_monthly_benefit: Number(v) }))}
                placeholder="e.g. 25000" />
              <FieldInput label="Permanent Disability IP — monthly benefit (R)" type="number"
                value={coverForm.pip_existing_monthly_benefit}
                onChange={v => setCoverForm(f => ({ ...f, pip_existing_monthly_benefit: Number(v) }))}
                placeholder="e.g. 25000" />
              <FieldInput label="Emergency Fund / Liquid Savings (R)" type="number"
                value={coverForm.ef_existing_liquid_savings}
                onChange={v => setCoverForm(f => ({ ...f, ef_existing_liquid_savings: Number(v) }))}
                placeholder="e.g. 80000" />
              <div className="flex items-center justify-between py-2">
                <span className="text-xs text-gray-500">I have a valid Will in place</span>
                <button
                  onClick={() => setCoverForm(f => ({ ...f, will_exists: !f.will_exists }))}
                  className="relative w-11 h-6 rounded-full transition-colors"
                  style={{ background: coverForm.will_exists ? '#059669' : '#E5E7EB' }}>
                  <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform"
                    style={{ left: coverForm.will_exists ? '1.375rem' : '0.125rem' }} />
                </button>
              </div>
            </div>

            {/* Benefits statement upload */}
            <button
              onClick={() => navigate('/documents')}
              className="w-full mt-4 pt-4 border-t border-gray-100 text-left flex items-center gap-2 pb-1"
            >
              <span className="text-sm">📄</span>
              <span className="text-xs font-semibold" style={{ color: '#059669' }}>
                Upload a benefits statement or policy schedule in Documents →
              </span>
            </button>

            <div className="text-[11px] text-gray-400 leading-relaxed mt-3 px-1">
              Your adviser will be notified to review. No policy changes are made without adviser sign-off.
            </div>

            <button onClick={handleCoverSave} disabled={coverSaving}
              className="w-full mt-4 py-3 rounded-2xl text-sm font-bold"
              style={{ background: coverSaving ? '#D1FAE5' : '#059669', color: coverSaving ? '#059669' : '#fff' }}>
              {coverSaving ? 'Updating score…' : 'Save & Update My Wellness Score'}
            </button>
          </div>
        ) : (
          <div className="card p-4 mb-4">
            <div className="flex items-center justify-between mb-3">
              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">My Existing Cover</div>
              <button onClick={() => setCoverEditing(true)}
                className="text-xs font-semibold px-3 py-1.5 rounded-xl"
                style={{ background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' }}>
                Update Cover
              </button>
            </div>
            {hasCoverData ? (
              <>
                {(fna.lc_existing_cover ?? 0) > 0 && <Row label="Life Cover"            value={R(fna.lc_existing_cover)} />}
                {(fna.dd_existing_cover ?? 0) > 0 && <Row label="Dread Disease"         value={R(fna.dd_existing_cover)} />}
                {(fna.cd_existing_cover ?? 0) > 0 && <Row label="Capital Disability"    value={R(fna.cd_existing_cover)} />}
                {(fna.tip_existing_monthly_benefit ?? 0) > 0 && <Row label="Income Protection" value={`${R(fna.tip_existing_monthly_benefit)}/mo`} />}
                {(fna.ef_existing_liquid_savings ?? 0) > 0 && <Row label="Emergency Fund"      value={R(fna.ef_existing_liquid_savings)} />}
                <Row label="Valid Will" value={fna.will_exists ? 'Yes' : 'No'} />
              </>
            ) : (
              <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-2)' }}>
                No existing cover captured yet. Tap <strong>Update Cover</strong> to add what you already have in place —
                it will update your financial wellness score immediately.
              </div>
            )}

            {/* Upload shortcut */}
            <div className="mt-3 pt-3 border-t border-gray-50">
              <button
                onClick={() => navigate('/documents')}
                className="w-full py-2 rounded-xl text-xs font-medium border transition-colors"
                style={{ borderColor: '#E5E7EB', color: '#6B7280', background: '#F9FAFB' }}>
                ↑ Upload benefits statement in Documents
              </button>
            </div>
          </div>
        )
      )}

      {/* Policy Information */}
      <Section title="Policy Information">
        <Row label="Insurer"         value={client?.insurer} />
        <Row label="Product"         value={client?.product} />
        <Row label="Monthly Premium" value={R(client?.monthly_premium)} />
        <Row label="Policy Status"   value={client?.status} badge />
        <Row label="Next Review"     value={client?.next_review_date
          ? new Date(client.next_review_date).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })
          : undefined} />
      </Section>

      {/* Debit order — masked confirmation only. Full banking details are never
          shown or captured in the client portal; they live with your adviser. */}
      <Section title="Debit Order" comingSoon={!banking}>
        {banking ? (
          <>
            <Row label="Account holder" value={initialSurname(banking.account_holder) ?? undefined} />
            <Row label="Debit order"
              value={[banking.bank_name, banking.account_type,
                banking.account_number ? `····${String(banking.account_number).slice(-4)}` : null]
                .filter(Boolean).join(' · ') || undefined} />
            <Row label="Debit Date"  value={banking.debit_date ? `${banking.debit_date}${ordinal(banking.debit_date)} of the month` : undefined} />
            {banking.verified !== undefined && (
              <div className={`mt-2 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${banking.verified ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-amber-50 text-amber-600'}`}>
                {banking.verified ? '✓ Verified' : '⏳ Pending verification'}
              </div>
            )}
            <p className="text-[10px] mt-2" style={{ color: 'var(--text-2)' }}>
              Your full account details are held securely with your adviser, not here. To change them, contact your adviser.
            </p>
          </>
        ) : null}
      </Section>

      <button onClick={() => navigate('/documents')}
        className="w-full card p-4 mb-4 flex items-center gap-3 text-left transition-all product-tap">
        <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl flex-shrink-0"
          style={{ background: 'rgba(5,150,105,0.10)', border: '1px solid rgba(5,150,105,0.2)' }}>
          📄
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-bold" style={{ color: 'var(--deep)' }}>Documents</div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-2)' }}>KYC uploads, signed disclosures, quotes</div>
        </div>
        <span className="text-[13px] font-bold flex-shrink-0" style={{ color: 'var(--emerald)' }}>→</span>
      </button>

      <Section title="Your Adviser">
        <Row label="Adviser Name"     value={client?.adviser_name} />
        <Row label="How You Found Us" value={client?.lead_source} />
      </Section>

      <Section title="Notifications">
        <div className="flex items-center justify-between py-1">
          <div className="pr-3">
            <div className="text-[12px] font-semibold" style={{ color: 'var(--deep)' }}>WhatsApp check-in messages</div>
            <div className="text-[10px] mt-0.5 leading-snug" style={{ color: 'var(--text-2)' }}>
              An occasional nudge if it's been a while since you last opened Covey.
            </div>
          </div>
          <button
            disabled={notifSaving}
            onClick={toggleReengagement}
            className="flex-shrink-0 rounded-full transition-all"
            style={{
              width: 44, height: 26, padding: 3,
              background: client?.reengagement_opt_out ? 'rgba(13,44,26,0.15)' : '#059669',
              cursor: notifSaving ? 'default' : 'pointer',
            }}>
            <div className="rounded-full bg-white transition-all" style={{
              width: 20, height: 20,
              transform: client?.reengagement_opt_out ? 'translateX(0)' : 'translateX(18px)',
              boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
            }} />
          </button>
        </div>
      </Section>

      <Section title="Local Area">
        <p className="text-[11px] leading-snug mb-3" style={{ color: 'var(--text-2)' }}>
          Used to show you nearby local business discounts and help us grow partnerships in your area — never shared with individual partners.
        </p>
        <div className="flex items-center gap-2">
          <input
            value={postalCode}
            onChange={e => setPostalCode(e.target.value)}
            placeholder="Postal code"
            maxLength={4}
            className="flex-1 px-3 py-2 rounded-xl text-sm border border-gray-200 focus:outline-none focus:border-emerald-400"
            style={{ color: 'var(--deep)' }}
          />
          <button
            disabled={postalCodeSaving || postalCode.trim() === (client?.postal_code ?? '')}
            onClick={savePostalCode}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-40 flex-shrink-0"
            style={{ background: '#059669' }}>
            {postalCodeSaving ? '…' : 'Save'}
          </button>
        </div>
        {postalCodeSaved && <p className="text-emerald-600 text-[10px] mt-2">Saved.</p>}
      </Section>

      {!fna && (
        <div className="mt-4 bg-blue-50 border border-blue-100 rounded-2xl p-4">
          <div className="text-blue-700 text-xs">
            <strong>See something incorrect?</strong> Contact your adviser via WhatsApp to update your details.
          </div>
        </div>
      )}
    </div>
  );
}

function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}

// "Wei Chen" -> "W. Chen" — enough for the client to confirm the debit order
// is against their own account, without showing the full name.
function initialSurname(name?: string | null): string | null {
  if (!name) return null;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] || null;
  const first = parts[0];
  const last = parts[parts.length - 1];
  const initial = /^[A-Za-z]$/.test(first) ? `${first.toUpperCase()}.`
    : /^[A-Za-z]/.test(first) ? `${first[0].toUpperCase()}.`
    : first;
  return `${initial} ${last}`;
}

function Section({ title, children, comingSoon }: { title: string; children: React.ReactNode; comingSoon?: boolean }) {
  return (
    <div className="card p-4 mb-4">
      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-3">{title}</div>
      {comingSoon ? (
        <div className="coming-soon pulse-soft">Your adviser is working on this · Coming soon</div>
      ) : children}
    </div>
  );
}

function Row({ label, value, mono, badge }: { label: string; value?: string | number; mono?: boolean; badge?: boolean }) {
  return (
    <div className="flex items-start justify-between py-2 border-b border-gray-50 last:border-0">
      <span className="text-gray-400 text-xs flex-shrink-0 w-36">{label}</span>
      {value ? (
        badge ? (
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669]">{value}</span>
        ) : (
          <span className={`text-sm font-medium text-[#1A2E26] text-right ${mono ? 'font-mono' : ''}`}>{value}</span>
        )
      ) : (
        <span className="text-xs text-gray-300 italic">Not captured</span>
      )}
    </div>
  );
}

function FieldInput({ label, value, onChange, type = 'text', placeholder = '' }: {
  label: string; value: string | number; onChange: (v: string | number) => void;
  type?: string; placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-xs text-gray-400 mb-1">{label}</label>
      <input
        type={type}
        value={value === 0 && type === 'number' ? '' : value}
        onChange={e => onChange(type === 'number' ? e.target.value : e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 rounded-xl text-sm border outline-none focus:ring-2 focus:ring-emerald-200"
        style={{ borderColor: '#E5E7EB', color: '#1A2E26', background: '#F9FAFB' }}
      />
    </div>
  );
}
