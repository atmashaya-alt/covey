import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';
import SignaturePad from '../components/SignaturePad';

// ── Types ─────────────────────────────────────────────────────────────────────

type AllRiskItem = { description: string; value: string | number };

// Products needing full medical underwriting — mirrors the adviser-app form.
const FULL_MEDICAL_PRODUCTS = ['LIFE', 'DISABILITY', 'SEVERE_ILLNESS', 'INCOME_PROTECTION'];

interface DisclosureRow {
  id: string;
  fna_id: string;
  disclosure_complete: boolean;
  client_confirmed: boolean;
  client_confirmed_at: string | null;
  adviser_id: string;
  products_quoted: string[] | null;
  // General
  gen_good_health: boolean | null;
  gen_health_deviation: string | null;
  gen_ever_declined: boolean | null;
  gen_declined_detail: string | null;
  gen_pending_applications: boolean | null;
  gen_pending_detail: string | null;
  gen_existing_cover: boolean | null;
  gen_existing_cover_detail: string | null;
  gen_previous_cancelled: boolean | null;
  gen_previous_cancelled_detail: string | null;
  // Life
  life_height_cm: number | null;
  life_weight_kg: number | null;
  life_blood_pressure: string | null;
  life_cholesterol: string | null;
  life_occupation_title: string | null;
  life_occupation_duties: string | null;
  life_smoker: boolean | null;
  life_smoker_type: string | null;
  life_smoker_count_daily: number | null;
  life_quit_date: string | null;
  life_alcohol: boolean | null;
  life_alcohol_units_pw: number | null;
  life_recreational_drugs: boolean | null;
  life_recreational_drugs_detail: string | null;
  life_hazardous_hobby: boolean | null;
  life_hobby_detail: string | null;
  life_aviation: boolean | null;
  life_aviation_detail: string | null;
  life_hazardous_occupation: boolean | null;
  life_occupation_detail: string | null;
  life_license_action: boolean | null;
  life_license_detail: string | null;
  life_hiv_tested: boolean | null;
  life_hiv_positive: boolean | null;
  life_hiv_treatment: string | null;
  life_hiv_diagnosis_date: string | null;
  life_hiv_cd4_count: string | null;
  life_hiv_viral_load: string | null;
  life_hiv_on_art: boolean | null;
  life_hiv_adherence_good: boolean | null;
  life_hiv_aids_defining_illness: boolean | null;
  life_chronic: boolean | null;
  life_chronic_detail: string | null;
  life_diabetic: boolean | null;
  life_diabetes_type: string | null;
  life_diabetes_diagnosis_date: string | null;
  life_diabetes_hba1c: string | null;
  life_diabetes_treatment: string | null;
  life_diabetes_complications: boolean | null;
  life_diabetes_complications_detail: string | null;
  life_cardiac_event: boolean | null;
  life_cardiac_event_type: string | null;
  life_cardiac_event_date: string | null;
  life_cardiac_treatment: string | null;
  life_cardiac_ongoing_symptoms: boolean | null;
  life_mental_health: boolean | null;
  life_mental_health_detail: string | null;
  life_mental_health_treatment: boolean | null;
  life_pregnant: boolean | null;
  life_medications: boolean | null;
  life_medications_detail: string | null;
  life_hospitalized_5yrs: boolean | null;
  life_hospital_detail: string | null;
  life_surgery_5yrs: boolean | null;
  life_surgery_detail: string | null;
  life_family_cardiac: boolean | null;
  life_family_cancer: boolean | null;
  life_family_diabetes: boolean | null;
  life_family_detail: string | null;
  life_travel_high_risk: boolean | null;
  life_travel_countries: string | null;
  life_non_rsa_citizen: boolean | null;
  // STI
  sti_vehicle_make: string | null;
  sti_vehicle_model: string | null;
  sti_vehicle_year: number | null;
  sti_vehicle_reg: string | null;
  sti_vehicle_value: number | null;
  sti_vehicle_finance_house: string | null;
  sti_vehicle_tracking: boolean | null;
  sti_vehicle_tracker: string | null;
  sti_vehicle_overnight: string | null;
  sti_vehicle_claims_3yrs: boolean | null;
  sti_vehicle_claims_detail: string | null;
  sti_additional_vehicles: string | null;
  sti_vehicle_usage: string | null;
  sti_vehicle_license_years: number | null;
  sti_property_address: string | null;
  sti_property_type: string | null;
  sti_walls: string | null;
  sti_roof: string | null;
  sti_alarm: boolean | null;
  sti_armed_response: boolean | null;
  sti_security_gates: boolean | null;
  sti_burglar_bars: boolean | null;
  sti_replacement_value: number | null;
  sti_contents_value: number | null;
  sti_all_risk_items: AllRiskItem[] | null;
  sti_claims_3yrs: boolean | null;
  sti_claims_detail: string | null;
  sti_prev_declined: boolean | null;
  sti_prev_declined_detail: string | null;
  // Medical
  med_prev_scheme: string | null;
  med_prev_scheme_end_date: string | null;
  med_late_joiner: boolean | null;
  med_pre_existing: boolean | null;
  med_pre_existing_detail: string | null;
  med_chronic_register: boolean | null;
  med_chronic_conditions: string | null;
  med_current_treatment: boolean | null;
  med_treatment_detail: string | null;
  med_prev_claim_3yrs: boolean | null;
  med_claim_detail: string | null;
  // Investment
  inv_tax_number: string | null;
  inv_fatca_us_person: boolean | null;
  inv_crs_other_residency: boolean | null;
  inv_crs_countries: string | null;
  inv_source_of_funds: string | null;
  inv_source_of_funds_detail: string | null;
  inv_beneficial_owner: boolean | null;
  inv_beneficial_detail: string | null;
  inv_pep: boolean | null;
  inv_pep_detail: string | null;
  inv_fund_preference: string | null;
  inv_platform: string | null;
  inv_lump_sum: number | null;
  inv_monthly_contribution: number | null;
  inv_debit_order_date: number | null;
  // Notes
  adviser_notes: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function yn(v: boolean | null): string {
  if (v === true) return 'Yes';
  if (v === false) return 'No';
  return 'Not answered';
}

function rnd(v: number | null): string {
  if (v == null) return '—';
  return `R ${Number(v).toLocaleString('en-ZA')}`;
}

function val(v: string | number | null): string {
  if (v == null || v === '') return '—';
  return String(v);
}

const OVERNIGHT_LABELS: Record<string, string> = {
  locked_garage: 'Locked garage',
  carport: 'Open carport / driveway',
  complex_parking: 'Complex / secure parking',
  street: 'Street parking',
};

const PROPERTY_TYPE_LABELS: Record<string, string> = {
  freehold: 'Freehold',
  sectional_title: 'Sectional title',
  complex: 'Estate / complex',
};

const FUNDS_LABELS: Record<string, string> = {
  employment: 'Employment income',
  business: 'Business income',
  inheritance: 'Inheritance / estate',
  sale_asset: 'Sale of asset (property / shares)',
  gift: 'Gift',
  retrenchment: 'Retrenchment / retirement payout',
  other: 'Other',
};

// ── Sub-components ─────────────────────────────────────────────────────────────

function Section({ title, icon, children }: { title: string; icon: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl overflow-hidden mb-4"
      style={{
        background: 'linear-gradient(155deg,rgba(255,255,255,0.94) 0%,rgba(255,255,255,0.82) 100%)',
        backdropFilter: 'blur(32px)',
        WebkitBackdropFilter: 'blur(32px)',
        boxShadow: '0 0 0 1.5px rgba(13,44,26,0.10), 0 8px 28px rgba(13,44,26,0.08)',
      }}>
      <div className="flex items-center gap-3 px-5 py-4 border-b" style={{ borderColor: 'rgba(13,44,26,0.08)' }}>
        <span className="text-xl">{icon}</span>
        <span className="text-[13px] font-black tracking-tight" style={{ color: 'var(--deep)' }}>{title}</span>
      </div>
      <div className="px-5 py-4 space-y-3">{children}</div>
    </div>
  );
}

function Row({ label, value, flag }: { label: string; value: string; flag?: boolean }) {
  if (value === '—' || value === 'Not answered') return null;
  return (
    <div className="flex justify-between items-start gap-4 py-1.5 border-b last:border-0" style={{ borderColor: 'rgba(13,44,26,0.06)' }}>
      <span className="text-[11px]" style={{ color: 'var(--text-2)', flexShrink: 0, maxWidth: '55%' }}>{label}</span>
      <span className={`text-[11px] font-semibold text-right ${flag && value === 'Yes' ? 'text-red-600' : ''}`}
        style={{ color: flag && value === 'Yes' ? '#dc2626' : 'var(--deep)' }}>
        {value}
      </span>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="rounded-xl p-3 mt-1" style={{ background: 'rgba(13,44,26,0.04)', border: '1px solid rgba(13,44,26,0.08)' }}>
      <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--text-2)' }}>{label}</div>
      <div className="text-[11px] leading-relaxed" style={{ color: 'var(--deep)' }}>{value}</div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function Disclosures() {
  const navigate = useNavigate();
  const { user, saId: hookSaId, loading: clientLoading } = useCurrentClient();
  const [disc, setDisc]         = useState<DisclosureRow | null>(null);
  const [loading, setLoading]   = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [notReady, setNotReady] = useState(false);
  const [agreed, setAgreed]     = useState(false);
  const [signing, setSigning]   = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmed, setConfirmed]   = useState(false);
  const [error, setError]           = useState('');
  const [clientName, setClientName] = useState('');
  const [income, setIncome]         = useState<number | null>(null);
  const [incomeType, setIncomeType] = useState<string | null>(null);

  useEffect(() => {
    if (clientLoading) return;
    if (!user) { navigate('/login'); return; }
    if (!hookSaId) { setNotFound(true); setLoading(false); return; }
    const saId = hookSaId;

    async function load() {
      const { data: client } = await supabase
        .from('clients')
        .select('full_name')
        .eq('sa_id_number', saId)
        .maybeSingle();
      if (client?.full_name) setClientName(client.full_name);

      // Fetch most recent disclosure linked to their fna record
      const { data: fna } = await supabase
        .from('fna_records')
        .select('id, gross_monthly_income, income_type')
        .eq('client_sa_id', saId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!fna) { setNotFound(true); setLoading(false); return; }

      // Income isn't captured on the disclosure itself — it's pulled through
      // from the FNA (captured once, never re-asked here) so the client can
      // still see and confirm it as part of the full risk picture.
      setIncome(fna.gross_monthly_income ?? null);
      setIncomeType(fna.income_type ?? null);

      const { data: discRow } = await supabase
        .from('underwriting_disclosures')
        .select('*')
        .eq('fna_id', fna.id)
        .maybeSingle();

      if (!discRow) { setNotFound(true); setLoading(false); return; }

      if (!discRow.disclosure_complete) { setNotReady(true); setLoading(false); return; }

      setDisc(discRow as DisclosureRow);
      if (discRow.client_confirmed) setConfirmed(true);
      setLoading(false);
    }
    load();
  }, [navigate, user, hookSaId, clientLoading]);

  async function confirm(signatureDataUrl: string) {
    if (!disc || !agreed) return;
    setSigning(false);
    setConfirming(true); setError('');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setError('Session expired'); setConfirming(false); return; }

    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/wa-disclosure-confirm`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session.access_token}` },
        body: JSON.stringify({
          disclosure_id: disc.id,
          fna_id: disc.fna_id,
          signature_data_url: signatureDataUrl,
          signature_user_agent: navigator.userAgent,
        }),
      },
    );
    const json = await res.json();
    if (!res.ok) { setError(json.error ?? 'Something went wrong'); setConfirming(false); return; }

    setConfirmed(true);
    setConfirming(false);
  }

  if (loading) return (
    <div className="px-4 pt-8 space-y-4 max-w-lg mx-auto">
      {[1,2,3].map(i => <div key={i} className="h-32 rounded-3xl animate-pulse" style={{ background: 'rgba(255,255,255,0.3)' }} />)}
    </div>
  );

  if (notFound) return (
    <div className="px-4 pt-12 text-center max-w-lg mx-auto">
      <div className="text-4xl mb-4">📋</div>
      <div className="font-bold text-lg mb-2" style={{ color: 'var(--deep)' }}>No disclosures to review</div>
      <p className="text-sm" style={{ color: 'var(--text-2)' }}>Your adviser hasn't completed your disclosure form yet. You'll receive a WhatsApp message when it's ready for your review.</p>
      <button onClick={() => navigate('/dashboard')} className="mt-6 px-6 py-2 rounded-2xl text-sm font-bold"
        style={{ background: 'var(--accent)', color: 'white' }}>Back to Dashboard</button>
    </div>
  );

  if (notReady) return (
    <div className="px-4 pt-12 text-center max-w-lg mx-auto">
      <div className="text-4xl mb-4">⏳</div>
      <div className="font-bold text-lg mb-2" style={{ color: 'var(--deep)' }}>Disclosures being prepared</div>
      <p className="text-sm" style={{ color: 'var(--text-2)' }}>Your adviser is still completing your disclosure form. You'll receive a WhatsApp message as soon as it's ready for your review.</p>
      <button onClick={() => navigate('/dashboard')} className="mt-6 px-6 py-2 rounded-2xl text-sm font-bold"
        style={{ background: 'var(--accent)', color: 'white' }}>Back to Dashboard</button>
    </div>
  );

  if (!disc) return null;

  const bmi = disc.life_height_cm && disc.life_weight_kg
    ? (disc.life_weight_kg / Math.pow(disc.life_height_cm / 100, 2)).toFixed(1)
    : null;

  // Product-aware section visibility, matching the adviser-app form. Older
  // disclosures predate products_quoted (defaults to an empty array) — fall
  // back to inferring from which fields were actually captured so nothing
  // that used to display silently disappears.
  const hasProducts = !!disc.products_quoted && disc.products_quoted.length > 0;
  const showFullLife = !hasProducts || FULL_MEDICAL_PRODUCTS.some(p => disc.products_quoted!.includes(p));
  const showSTI = hasProducts ? disc.products_quoted!.includes('STI') : !!(disc.sti_vehicle_make || disc.sti_property_address);
  const showMedAid = hasProducts ? disc.products_quoted!.includes('MEDICAL_AID') : true;
  const showInvestment = hasProducts ? disc.products_quoted!.includes('INVESTMENT') : !!(disc.inv_tax_number || disc.inv_source_of_funds);

  return (
    <div className="px-4 pt-5 pb-12 max-w-lg mx-auto">
      {/* Header */}
      <div className="mb-5">
        <button onClick={() => navigate('/dashboard')} className="text-sm mb-3 block" style={{ color: 'var(--text-2)' }}>← Dashboard</button>
        <h1 className="text-xl font-black tracking-tight mb-1" style={{ color: 'var(--deep)' }}>Your Disclosures</h1>
        <p className="text-[12px] leading-snug" style={{ color: 'var(--text-2)' }}>
          Please read through the information below carefully. These are the details captured during your financial planning session. Once you confirm, your adviser can proceed with requesting quotes on your behalf.
        </p>
      </div>

      {/* Already confirmed banner */}
      {confirmed && (
        <div className="rounded-2xl px-4 py-3 mb-5 flex items-center gap-3"
          style={{ background: 'rgba(5,150,105,0.10)', border: '1.5px solid rgba(5,150,105,0.25)' }}>
          <span className="text-xl">✅</span>
          <div>
            <div className="text-[12px] font-bold" style={{ color: '#059669' }}>Disclosures confirmed</div>
            {disc.client_confirmed_at && (
              <div className="text-[11px]" style={{ color: 'var(--text-2)' }}>
                {new Date(disc.client_confirmed_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── SECTION 1: General ── */}
      <Section title="General Declarations" icon="📋">
        <Row label="In good health at present" value={yn(disc.gen_good_health)} flag={disc.gen_good_health === false} />
        <DetailRow label="Health deviation" value={disc.gen_health_deviation} />
        <Row label="Any prior application declined / postponed / special terms" value={yn(disc.gen_ever_declined)} flag />
        <DetailRow label="Detail" value={disc.gen_declined_detail} />
        <Row label="Other pending applications" value={yn(disc.gen_pending_applications)} flag />
        <DetailRow label="Detail" value={disc.gen_pending_detail} />
        <Row label="Existing life / disability / dread disease / funeral cover" value={yn(disc.gen_existing_cover)} flag />
        <DetailRow label="Existing cover detail" value={disc.gen_existing_cover_detail} />
        <Row label="Previous insurer cancellation" value={yn(disc.gen_previous_cancelled)} flag />
        <DetailRow label="Cancellation detail" value={disc.gen_previous_cancelled_detail} />
      </Section>

      {/* ── SECTION 2: Life & Disability ── */}
      {showFullLife && <Section title="Life, Dread Disease & Disability" icon="❤️">
        {income != null && (
          <Row label="Gross monthly income" value={`${rnd(income)}${incomeType ? ` (${incomeType === 'SELF_EMPLOYED' ? 'self-employed' : incomeType === 'MIXED' ? 'mixed income' : 'salaried'})` : ''}`} />
        )}
        {disc.life_height_cm && <Row label="Height" value={`${disc.life_height_cm} cm`} />}
        {disc.life_weight_kg && <Row label="Weight" value={`${disc.life_weight_kg} kg`} />}
        {bmi && <Row label="BMI" value={bmi} />}
        <Row label="Blood pressure" value={val(disc.life_blood_pressure)} />
        <Row label="Cholesterol" value={val(disc.life_cholesterol)} />
        <Row label="Occupation" value={val(disc.life_occupation_title)} />
        <DetailRow label="Main duties" value={disc.life_occupation_duties} />
        <Row label="Smoker / tobacco / vaping" value={yn(disc.life_smoker)} flag />
        {disc.life_smoker && (
          <>
            <Row label="Type" value={val(disc.life_smoker_type)} />
            <Row label="Daily count" value={val(disc.life_smoker_count_daily)} />
          </>
        )}
        {disc.life_smoker === false && disc.life_quit_date && (
          <Row label="Quit date" value={disc.life_quit_date} />
        )}
        <Row label="Consumes alcohol" value={yn(disc.life_alcohol)} />
        {disc.life_alcohol && <Row label="Units per week" value={val(disc.life_alcohol_units_pw)} />}
        <Row label="Recreational / non-prescribed drug use" value={yn(disc.life_recreational_drugs)} flag />
        <DetailRow label="Substance detail" value={disc.life_recreational_drugs_detail} />
        <Row label="Hazardous hobbies" value={yn(disc.life_hazardous_hobby)} flag />
        <DetailRow label="Hobby detail" value={disc.life_hobby_detail} />
        <Row label="Aviation (pilot or private)" value={yn(disc.life_aviation)} flag />
        <DetailRow label="Aviation detail" value={disc.life_aviation_detail} />
        <Row label="Hazardous occupation" value={yn(disc.life_hazardous_occupation)} flag />
        <DetailRow label="Occupation detail" value={disc.life_occupation_detail} />
        <Row label="Licence suspension / reckless or drunk driving conviction" value={yn(disc.life_license_action)} flag />
        <DetailRow label="Licence detail" value={disc.life_license_detail} />

        <div className="border-t pt-3 mt-1" style={{ borderColor: 'rgba(13,44,26,0.08)' }}>
          <div className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-2)' }}>Medical History</div>
        </div>
        <Row label="HIV tested" value={yn(disc.life_hiv_tested)} />
        {disc.life_hiv_tested && (
          <Row label="HIV status" value={disc.life_hiv_positive ? 'Positive' : disc.life_hiv_positive === false ? 'Negative' : '—'} flag={!!disc.life_hiv_positive} />
        )}
        {disc.life_hiv_positive && (
          <>
            <Row label="Date of diagnosis" value={val(disc.life_hiv_diagnosis_date)} />
            <Row label="CD4 count" value={val(disc.life_hiv_cd4_count)} />
            <Row label="Viral load" value={val(disc.life_hiv_viral_load)} />
            <Row label="On antiretroviral therapy" value={yn(disc.life_hiv_on_art)} />
            <Row label="Treatment adherence" value={yn(disc.life_hiv_adherence_good)} />
            <Row label="AIDS-defining illness history" value={yn(disc.life_hiv_aids_defining_illness)} flag />
          </>
        )}
        <DetailRow label="HIV treatment notes" value={disc.life_hiv_treatment} />

        <Row label="Diabetic" value={yn(disc.life_diabetic)} flag />
        {disc.life_diabetic && (
          <>
            <Row label="Type" value={disc.life_diabetes_type === 'type_1' ? 'Type 1' : disc.life_diabetes_type === 'type_2' ? 'Type 2' : val(disc.life_diabetes_type)} />
            <Row label="Date of diagnosis" value={val(disc.life_diabetes_diagnosis_date)} />
            <Row label="Most recent HbA1c" value={val(disc.life_diabetes_hba1c)} />
            <Row label="Treatment" value={val(disc.life_diabetes_treatment)} />
            <Row label="Diabetes-related complications" value={yn(disc.life_diabetes_complications)} flag />
            <DetailRow label="Complications detail" value={disc.life_diabetes_complications_detail} />
          </>
        )}

        <Row label="Own cardiac history (not family)" value={yn(disc.life_cardiac_event)} flag />
        {disc.life_cardiac_event && (
          <>
            <Row label="Event / condition type" value={val(disc.life_cardiac_event_type)} />
            <Row label="Date" value={val(disc.life_cardiac_event_date)} />
            <Row label="Treatment" value={val(disc.life_cardiac_treatment)} />
            <Row label="Ongoing symptoms" value={yn(disc.life_cardiac_ongoing_symptoms)} flag />
          </>
        )}

        <Row label="Other diagnosed chronic conditions" value={yn(disc.life_chronic)} flag />
        <DetailRow label="Conditions" value={disc.life_chronic_detail} />
        <Row label="On chronic medication" value={yn(disc.life_medications)} flag />
        <DetailRow label="Medications" value={disc.life_medications_detail} />
        <Row label="Hospitalised in last 5 years" value={yn(disc.life_hospitalized_5yrs)} flag />
        <DetailRow label="Hospital detail" value={disc.life_hospital_detail} />
        <Row label="Surgery in last 5 years" value={yn(disc.life_surgery_5yrs)} flag />
        <DetailRow label="Surgery detail" value={disc.life_surgery_detail} />

        <div className="border-t pt-3 mt-1" style={{ borderColor: 'rgba(13,44,26,0.08)' }}>
          <div className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-2)' }}>Mental Health</div>
        </div>
        <Row label="Diagnosed / treated for a mental health condition" value={yn(disc.life_mental_health)} flag />
        <DetailRow label="Diagnosis detail" value={disc.life_mental_health_detail} />
        {disc.life_mental_health && <Row label="Currently under treatment" value={yn(disc.life_mental_health_treatment)} />}

        <div className="border-t pt-3 mt-1" style={{ borderColor: 'rgba(13,44,26,0.08)' }}>
          <div className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-2)' }}>Family History (parents / siblings)</div>
        </div>
        <Row label="Cardiac event before age 60" value={yn(disc.life_family_cardiac)} flag />
        <Row label="Cancer before age 60" value={yn(disc.life_family_cancer)} flag />
        <Row label="Type 2 diabetes" value={yn(disc.life_family_diabetes)} flag />
        <DetailRow label="Family history detail" value={disc.life_family_detail} />
        <Row label="Currently pregnant" value={yn(disc.life_pregnant)} />
        <Row label="Travel to high-risk countries" value={yn(disc.life_travel_high_risk)} />
        <DetailRow label="Countries" value={disc.life_travel_countries} />
        <Row label="Non-RSA citizen / resident" value={yn(disc.life_non_rsa_citizen)} />
      </Section>}

      {/* ── SECTION 3: Short-term Insurance ── */}
      {showSTI && (disc.sti_vehicle_make || disc.sti_property_address) && (
        <Section title="Short-term Insurance" icon="🏠">
          {disc.sti_vehicle_make && (
            <>
              <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--text-2)' }}>Motor Vehicle</div>
              <Row label="Vehicle" value={[disc.sti_vehicle_year, disc.sti_vehicle_make, disc.sti_vehicle_model].filter(Boolean).join(' ')} />
              <Row label="Registration" value={val(disc.sti_vehicle_reg)} />
              <Row label="Market value" value={rnd(disc.sti_vehicle_value)} />
              <Row label="Finance house" value={val(disc.sti_vehicle_finance_house)} />
              <Row label="Tracking device" value={yn(disc.sti_vehicle_tracking)} />
              {disc.sti_vehicle_tracking && <Row label="Tracker" value={val(disc.sti_vehicle_tracker)} />}
              <Row label="Overnight parking" value={OVERNIGHT_LABELS[disc.sti_vehicle_overnight ?? ''] ?? val(disc.sti_vehicle_overnight)} />
              <Row label="Primary use" value={disc.sti_vehicle_usage === 'business' ? 'Business use' : disc.sti_vehicle_usage === 'personal' ? 'Personal use' : val(disc.sti_vehicle_usage)} />
              <Row label="Years licensed" value={val(disc.sti_vehicle_license_years)} />
              <Row label="Motor claims (last 3 yrs)" value={yn(disc.sti_vehicle_claims_3yrs)} flag />
              <DetailRow label="Claims detail" value={disc.sti_vehicle_claims_detail} />
              <DetailRow label="Additional vehicles" value={disc.sti_additional_vehicles} />
            </>
          )}
          {disc.sti_property_address && (
            <>
              <div className="border-t pt-3 mt-1" style={{ borderColor: 'rgba(13,44,26,0.08)' }}>
                <div className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-2)' }}>Home & Contents</div>
              </div>
              <Row label="Property address" value={val(disc.sti_property_address)} />
              <Row label="Property type" value={PROPERTY_TYPE_LABELS[disc.sti_property_type ?? ''] ?? val(disc.sti_property_type)} />
              <Row label="Construction (walls)" value={val(disc.sti_walls)} />
              <Row label="Construction (roof)" value={val(disc.sti_roof)} />
              <Row label="Alarm system" value={yn(disc.sti_alarm)} />
              <Row label="Armed response" value={yn(disc.sti_armed_response)} />
              <Row label="Security gates" value={yn(disc.sti_security_gates)} />
              <Row label="Burglar bars" value={yn(disc.sti_burglar_bars)} />
              <Row label="Building replacement value" value={rnd(disc.sti_replacement_value)} />
              <Row label="Contents value" value={rnd(disc.sti_contents_value)} />
              {disc.sti_all_risk_items && disc.sti_all_risk_items.length > 0 && (
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-2)' }}>All-risk items</div>
                  {disc.sti_all_risk_items.map((item, i) => (
                    <Row key={i} label={item.description} value={rnd(Number(item.value))} />
                  ))}
                </div>
              )}
              <Row label="Property / contents claims (3 yrs)" value={yn(disc.sti_claims_3yrs)} flag />
              <DetailRow label="Claims detail" value={disc.sti_claims_detail} />
              <Row label="Prior STI application declined" value={yn(disc.sti_prev_declined)} flag />
              <DetailRow label="Detail" value={disc.sti_prev_declined_detail} />
            </>
          )}
        </Section>
      )}

      {/* ── SECTION 4: Medical Aid ── */}
      {showMedAid && <Section title="Medical Aid & Gap Cover" icon="🏥">
        <Row label="Previous medical aid scheme" value={val(disc.med_prev_scheme)} />
        {disc.med_prev_scheme && <Row label="Membership end date" value={val(disc.med_prev_scheme_end_date)} />}
        <Row label="Late joiner (joined after 35, < 12 months prior)" value={yn(disc.med_late_joiner)} flag />
        <Row label="Pre-existing conditions (last 12 months)" value={yn(disc.med_pre_existing)} flag />
        <DetailRow label="Conditions" value={disc.med_pre_existing_detail} />
        <Row label="On Chronic Disease Register (CDR)" value={yn(disc.med_chronic_register)} />
        <DetailRow label="CDR conditions" value={disc.med_chronic_conditions} />
        <Row label="Currently receiving medical treatment" value={yn(disc.med_current_treatment)} />
        <DetailRow label="Treatment detail" value={disc.med_treatment_detail} />
        <Row label="Significant medical claims (last 3 yrs)" value={yn(disc.med_prev_claim_3yrs)} />
        <DetailRow label="Claim detail" value={disc.med_claim_detail} />
      </Section>}

      {/* ── SECTION 5: Investments ── */}
      {showInvestment && (disc.inv_tax_number || disc.inv_source_of_funds) && (
        <Section title="Investments & Retirement" icon="📈">
          <Row label="SARS tax number" value={val(disc.inv_tax_number)} />
          <Row label="US person / citizen (FATCA)" value={yn(disc.inv_fatca_us_person)} flag />
          <Row label="Tax resident in another country (CRS)" value={yn(disc.inv_crs_other_residency)} flag />
          <DetailRow label="CRS countries" value={disc.inv_crs_countries} />
          <Row label="Source of investment funds" value={FUNDS_LABELS[disc.inv_source_of_funds ?? ''] ?? val(disc.inv_source_of_funds)} />
          <DetailRow label="Source detail" value={disc.inv_source_of_funds_detail} />
          <Row label="Beneficial owner of funds" value={yn(disc.inv_beneficial_owner)} />
          <DetailRow label="Beneficial owner detail" value={disc.inv_beneficial_detail} />
          <Row label="Politically Exposed Person (PEP)" value={yn(disc.inv_pep)} flag />
          <DetailRow label="PEP detail" value={disc.inv_pep_detail} />
          {disc.inv_fund_preference && <Row label="Fund preference" value={disc.inv_fund_preference} />}
          {disc.inv_platform && <Row label="Platform" value={disc.inv_platform} />}
          {disc.inv_lump_sum != null && disc.inv_lump_sum > 0 && <Row label="Lump sum" value={rnd(disc.inv_lump_sum)} />}
          {disc.inv_monthly_contribution != null && disc.inv_monthly_contribution > 0 && <Row label="Monthly contribution" value={rnd(disc.inv_monthly_contribution)} />}
          {disc.inv_debit_order_date != null && <Row label="Debit order date" value={`${disc.inv_debit_order_date}${[1].includes(disc.inv_debit_order_date) ? 'st' : [2].includes(disc.inv_debit_order_date) ? 'nd' : [3].includes(disc.inv_debit_order_date) ? 'rd' : 'th'} of each month`} />}
        </Section>
      )}

      {/* ── Confirmation ── */}
      {!confirmed ? (
        <div className="rounded-3xl p-5 mb-4"
          style={{
            background: 'linear-gradient(155deg,rgba(255,255,255,0.96) 0%,rgba(255,255,255,0.88) 100%)',
            boxShadow: '0 0 0 1.5px rgba(5,150,105,0.2), 0 8px 28px rgba(5,150,105,0.10)',
          }}>
          <div className="text-[13px] font-black mb-3" style={{ color: 'var(--deep)' }}>Confirm your disclosures</div>
          <p className="text-[11px] leading-relaxed mb-4" style={{ color: 'var(--text-2)' }}>
            By confirming below, you declare that all the information above is true, accurate, and complete to the best of your knowledge. You understand that failure to disclose material information may result in the rejection of claims or cancellation of cover.
          </p>

          <label className="flex items-start gap-3 cursor-pointer mb-5">
            <div
              onClick={() => setAgreed(a => !a)}
              className="mt-0.5 w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 transition-all"
              style={{
                background: agreed ? '#059669' : 'rgba(13,44,26,0.08)',
                border: `1.5px solid ${agreed ? '#059669' : 'rgba(13,44,26,0.15)'}`,
              }}>
              {agreed && <span className="text-white text-xs font-bold">✓</span>}
            </div>
            <span className="text-[11px] leading-relaxed" style={{ color: 'var(--deep)' }}>
              I, <strong>{clientName}</strong>, confirm that to the best of my knowledge, all information disclosed above is true, accurate and complete. I understand that failure to disclose material information may result in the rejection of claims or cancellation of cover.
            </span>
          </label>

          {error && <p className="text-red-600 text-xs mb-3">{error}</p>}

          <button
            onClick={() => setSigning(true)}
            disabled={!agreed || confirming}
            className="w-full py-3 rounded-2xl text-sm font-bold transition-all"
            style={{
              background: agreed ? 'linear-gradient(135deg,#059669,#047857)' : 'rgba(13,44,26,0.06)',
              color: agreed ? 'white' : 'rgba(13,44,26,0.3)',
              cursor: agreed ? 'pointer' : 'not-allowed',
            }}>
            {confirming ? 'Submitting…' : 'Sign & Confirm'}
          </button>

          {signing && (
            <SignaturePad
              signerName={clientName}
              documentTitle="Pre-Quote Disclosures"
              documentType="COMPLIANCE_PACK"
              onConfirm={confirm}
              onCancel={() => setSigning(false)}
            />
          )}
        </div>
      ) : (
        <div className="rounded-3xl p-5 mb-4 text-center"
          style={{ background: 'rgba(5,150,105,0.08)', border: '1.5px solid rgba(5,150,105,0.20)' }}>
          <div className="text-3xl mb-2">✅</div>
          <div className="text-[13px] font-black mb-1" style={{ color: '#059669' }}>Disclosures confirmed</div>
          <p className="text-[11px]" style={{ color: 'var(--text-2)' }}>
            Your adviser has been notified and will proceed with requesting quotes. You'll receive a WhatsApp message when your quotes are ready.
          </p>
          <button onClick={() => navigate('/dashboard')} className="mt-4 px-6 py-2 rounded-2xl text-sm font-bold"
            style={{ background: '#059669', color: 'white' }}>Back to Dashboard</button>
        </div>
      )}
    </div>
  );
}
