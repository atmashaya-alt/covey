-- ============================================================
-- PARTRIDG3 FULL SCHEMA MIGRATION
-- Run once in the Supabase SQL editor
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Add missing columns to existing clients table
ALTER TABLE clients ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'LEAD';
ALTER TABLE clients ADD COLUMN IF NOT EXISTS product TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS monthly_premium NUMERIC;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS phone_number TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS lead_source TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS next_review_date DATE;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS employer TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS province TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS insurer TEXT;

-- Drop NOT NULL constraints that block adviser app inserts (columns may not exist — safe to attempt)
DO $$ BEGIN
  ALTER TABLE clients ALTER COLUMN first_names DROP NOT NULL;
EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE clients ALTER COLUMN surname DROP NOT NULL;
EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE clients ALTER COLUMN whatsapp_number DROP NOT NULL;
EXCEPTION WHEN OTHERS THEN NULL; END $$;

-- Ensure beneficiaries table has sa_id_number (may exist with id_number from prior schema)
ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS sa_id_number TEXT;

-- Link clients to Supabase auth
ALTER TABLE clients ADD COLUMN IF NOT EXISTS auth_user_id UUID;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS client_portal_enabled BOOLEAN DEFAULT false;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS portal_registered_at TIMESTAMPTZ;

-- ── FNA RECORDS ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fna_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sa_id_number TEXT NOT NULL,
  adviser_name TEXT,
  status TEXT DEFAULT 'DRAFT', -- DRAFT | IN_PROGRESS | COMPLETE | VERIFIED
  version INTEGER DEFAULT 1,
  -- Section flags
  section_personal              BOOLEAN DEFAULT false,
  section_beneficiaries         BOOLEAN DEFAULT false,
  section_existing_cover        BOOLEAN DEFAULT false,
  section_financial_position    BOOLEAN DEFAULT false,
  section_protection_needs      BOOLEAN DEFAULT false,
  section_retirement            BOOLEAN DEFAULT false,
  section_estate_planning       BOOLEAN DEFAULT false,
  section_health_underwriting   BOOLEAN DEFAULT false,
  section_financial_underwriting BOOLEAN DEFAULT false,
  section_consents              BOOLEAN DEFAULT false,
  section_quotes                BOOLEAN DEFAULT false,
  section_recommendation        BOOLEAN DEFAULT false,
  -- Key financials
  monthly_income      NUMERIC,
  monthly_expenses    NUMERIC,
  net_worth           NUMERIC,
  total_existing_cover NUMERIC,
  -- Gaps (system-calculated)
  life_cover_gap          NUMERIC,
  disability_cover_gap    NUMERIC,
  income_protection_gap   NUMERIC,
  dread_disease_gap       NUMERIC,
  retirement_shortfall    NUMERIC,
  -- Recommendation
  recommended_quote_id UUID,
  reason_for_recommendation TEXT,
  conflicts_of_interest TEXT,
  -- Client decision
  client_selected_quote_id UUID,
  client_selected_at TIMESTAMPTZ,
  client_selection_channel TEXT,
  -- Timestamps
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  verified_at  TIMESTAMPTZ
);

-- ── EXISTING COVER ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS existing_cover (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  fna_id UUID REFERENCES fna_records(id) ON DELETE CASCADE,
  sa_id_number TEXT,
  insurer TEXT,
  product_type TEXT, -- LIFE | DISABILITY | DREAD_DISEASE | INCOME_PROTECTION | RA | ENDOWMENT | TFSA | LIVING_ANNUITY
  policy_number TEXT,
  monthly_premium NUMERIC,
  sum_assured NUMERIC,
  inception_date DATE,
  adviser_who_placed TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── PROTECTION GAPS ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS protection_gaps (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  fna_id UUID REFERENCES fna_records(id) ON DELETE CASCADE,
  sa_id_number TEXT,
  gap_type TEXT, -- LIFE | DISABILITY | DREAD_DISEASE | INCOME_PROTECTION | RETIREMENT
  current_cover   NUMERIC DEFAULT 0,
  recommended_cover NUMERIC,
  gap_amount      NUMERIC,
  gap_percentage  NUMERIC,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── UNDERWRITING RESPONSES ──────────────────────────────────
CREATE TABLE IF NOT EXISTS underwriting_responses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  fna_id UUID REFERENCES fna_records(id) ON DELETE CASCADE,
  sa_id_number TEXT,
  -- Health
  smoker BOOLEAN,
  height_cm NUMERIC,
  weight_kg NUMERIC,
  bmi NUMERIC,
  chronic_conditions TEXT[],
  surgical_history TEXT,
  family_history TEXT,
  current_medication TEXT,
  disability_status TEXT,
  hiv_consent BOOLEAN DEFAULT false,
  hiv_status TEXT,
  -- Financial underwriting
  total_existing_sum_assured NUMERIC,
  income_monthly NUMERIC,
  cover_purpose TEXT, -- PERSONAL | BUSINESS | KEY_PERSON
  previously_declined BOOLEAN DEFAULT false,
  decline_details TEXT,
  claims_history TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── CONSENTS ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS consents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sa_id_number TEXT NOT NULL,
  fna_id UUID REFERENCES fna_records(id),
  consent_type TEXT NOT NULL, -- POPIA | ASTUTE | MARKETING | EMAIL | RECORDING | TRANSFER
  obtained BOOLEAN DEFAULT false,
  obtained_at TIMESTAMPTZ,
  obtained_method TEXT, -- IN_PERSON | WHATSAPP | EMAIL | DIGITAL_SIGNATURE
  obtained_by TEXT,
  verified_by_client BOOLEAN DEFAULT false,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── QUOTES ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS quotes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  fna_id UUID REFERENCES fna_records(id) ON DELETE CASCADE,
  sa_id_number TEXT,
  insurer TEXT NOT NULL,
  product_name TEXT NOT NULL,
  product_type TEXT,
  sum_assured NUMERIC,
  monthly_premium NUMERIC,
  exclusions TEXT,
  loadings TEXT,
  waiting_period_months INTEGER DEFAULT 0,
  definition_type TEXT, -- OWN_OCC | ANY_OCC
  key_benefits TEXT[],
  quote_date DATE,
  quote_reference TEXT,
  adviser_notes TEXT,
  is_recommended BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── BANKING DETAILS ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS banking_details (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sa_id_number TEXT NOT NULL,
  account_holder TEXT,
  bank_name TEXT,
  account_number TEXT,
  account_type TEXT, -- CHEQUE | SAVINGS | TRANSMISSION
  branch_code TEXT,
  debit_date INTEGER,
  verified BOOLEAN DEFAULT false,
  verified_at TIMESTAMPTZ,
  client_confirmed BOOLEAN DEFAULT false,
  client_confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── POLICY SUBMISSIONS ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS policy_submissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sa_id_number TEXT NOT NULL,
  fna_id UUID REFERENCES fna_records(id),
  quote_id UUID REFERENCES quotes(id),
  insurer TEXT,
  product_name TEXT,
  monthly_premium NUMERIC,
  sum_assured NUMERIC,
  submission_reference TEXT,
  submission_date DATE,
  status TEXT DEFAULT 'SUBMITTED', -- SUBMITTED | UNDERWRITING | APPROVED | DECLINED | RATED | LAPSED
  underwriting_notes TEXT,
  decision_date DATE,
  policy_number TEXT,
  commencement_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── POLICIES ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS policies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sa_id_number TEXT NOT NULL,
  submission_id UUID REFERENCES policy_submissions(id),
  policy_number TEXT,
  insurer TEXT,
  product_name TEXT,
  product_type TEXT,
  monthly_premium NUMERIC,
  sum_assured NUMERIC,
  commencement_date DATE,
  status TEXT DEFAULT 'ACTIVE', -- ACTIVE | LAPSED | CANCELLED | MATURED | CLAIMED
  debit_date INTEGER,
  adviser_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── CLIENT CASE STATUS ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS client_case_status (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sa_id_number TEXT NOT NULL UNIQUE,
  current_stage TEXT DEFAULT 'PROFILE_CREATED',
  -- Stage timestamps
  profile_created_at          TIMESTAMPTZ,
  info_gathering_complete_at  TIMESTAMPTZ,
  fna_started_at              TIMESTAMPTZ,
  fna_complete_at             TIMESTAMPTZ,
  quotes_requested_at         TIMESTAMPTZ,
  quotes_received_at          TIMESTAMPTZ,
  recommendation_presented_at TIMESTAMPTZ,
  solution_selected_at        TIMESTAMPTZ,
  documents_submitted_at      TIMESTAMPTZ,
  medicals_requested_at       TIMESTAMPTZ,
  medicals_complete_at        TIMESTAMPTZ,
  case_submitted_at           TIMESTAMPTZ,
  underwriting_started_at     TIMESTAMPTZ,
  underwriting_decision_at    TIMESTAMPTZ,
  policy_issued_at            TIMESTAMPTZ,
  first_premium_at            TIMESTAMPTZ,
  policy_active_at            TIMESTAMPTZ,
  -- Notes
  underwriting_notes TEXT,
  policy_number TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── CLIENT VERIFICATIONS (AGENT 8) ──────────────────────────
CREATE TABLE IF NOT EXISTS client_verifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sa_id_number TEXT NOT NULL,
  fna_id UUID REFERENCES fna_records(id),
  section TEXT NOT NULL, -- PERSONAL | BENEFICIARIES | HEALTH | FINANCIAL | BANKING | POLICY_TERMS
  message_sent TEXT,
  sent_at TIMESTAMPTZ,
  sent_via TEXT, -- WHATSAPP | EMAIL
  client_response TEXT,
  responded_at TIMESTAMPTZ,
  status TEXT DEFAULT 'PENDING', -- PENDING | CONFIRMED | DISPUTED | TIMEOUT
  dispute_detail TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── PRE-COMMENCEMENT CHECKLIST ──────────────────────────────
CREATE TABLE IF NOT EXISTS pre_commencement_checklist (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sa_id_number TEXT NOT NULL,
  fna_id UUID REFERENCES fna_records(id),
  submission_id UUID REFERENCES policy_submissions(id),
  fna_complete                   BOOLEAN DEFAULT false,
  personal_details_verified      BOOLEAN DEFAULT false,
  beneficiaries_verified         BOOLEAN DEFAULT false,
  health_underwriting_verified   BOOLEAN DEFAULT false,
  financial_underwriting_verified BOOLEAN DEFAULT false,
  banking_details_verified       BOOLEAN DEFAULT false,
  policy_terms_verified          BOOLEAN DEFAULT false,
  consents_obtained              BOOLEAN DEFAULT false,
  documents_complete             BOOLEAN DEFAULT false,
  ready_for_commencement         BOOLEAN DEFAULT false,
  commencement_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── CLIENT DOCUMENTS ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS client_documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sa_id_number TEXT NOT NULL,
  document_type TEXT NOT NULL,
  -- DISCLOSURE | ID_COPY | PROOF_OF_ADDRESS | BANK_STATEMENT | MEDICAL
  -- FNA | ROA | COMPLIANCE_PACK | POLICY_SCHEDULE | OTHER
  document_name TEXT,
  status TEXT DEFAULT 'PENDING',
  -- PENDING | SENT | RECEIVED | SIGNED | OUTSTANDING | WAIVED
  sent_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  signed_at TIMESTAMPTZ,
  storage_path TEXT,
  notes TEXT,
  uploaded_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── BENEFICIARIES ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS beneficiaries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sa_id_number TEXT NOT NULL,
  policy_id UUID REFERENCES policies(id),
  full_name TEXT NOT NULL,
  relationship TEXT,
  date_of_birth DATE,
  sa_id_beneficiary TEXT,
  contact_number TEXT,
  allocation_percentage NUMERIC CHECK (allocation_percentage BETWEEN 0 AND 100),
  beneficiary_type TEXT DEFAULT 'PRIMARY', -- PRIMARY | CONTINGENT
  guardian_name TEXT,
  guardian_contact TEXT,
  verified BOOLEAN DEFAULT false,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── ACTIVITY LOG ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS activity_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sa_id_number TEXT,
  adviser_name TEXT,
  action_type TEXT NOT NULL,
  -- MEETING | CALL | DOCUMENT_SENT | QUOTE_PRESENTED | POLICY_SUBMITTED
  -- FIELD_CAPTURE | FOLLOW_UP | NOTE | CONSENT_OBTAINED | STATUS_UPDATE
  action_detail TEXT,
  channel TEXT, -- PORTAL | WHATSAPP | INPUT_APP | SYSTEM | PHONE
  outcome TEXT,
  follow_up_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── WELLNESS SCORES ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS wellness_scores (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sa_id_number TEXT NOT NULL,
  overall_score      NUMERIC CHECK (overall_score BETWEEN 0 AND 100),
  protection_score   NUMERIC CHECK (protection_score BETWEEN 0 AND 100),
  retirement_score   NUMERIC CHECK (retirement_score BETWEEN 0 AND 100),
  savings_score      NUMERIC CHECK (savings_score BETWEEN 0 AND 100),
  estate_score       NUMERIC CHECK (estate_score BETWEEN 0 AND 100),
  debt_score         NUMERIC CHECK (debt_score BETWEEN 0 AND 100),
  notes TEXT,
  assessed_by TEXT,
  assessed_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── ADVISER REQUESTS ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS adviser_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  request_type TEXT, -- POLICY_ISSUE | DATA_CHANGE | COMMISSION_QUERY | COMPLIANCE | GENERAL
  title TEXT NOT NULL,
  description TEXT,
  raised_by TEXT,
  assigned_to TEXT,
  status TEXT DEFAULT 'OPEN', -- OPEN | IN_PROGRESS | RESOLVED | CLOSED
  priority TEXT DEFAULT 'MEDIUM', -- LOW | MEDIUM | HIGH | URGENT
  resolution_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE fna_records             ENABLE ROW LEVEL SECURITY;
ALTER TABLE existing_cover          ENABLE ROW LEVEL SECURITY;
ALTER TABLE protection_gaps         ENABLE ROW LEVEL SECURITY;
ALTER TABLE underwriting_responses  ENABLE ROW LEVEL SECURITY;
ALTER TABLE consents                ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotes                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE banking_details         ENABLE ROW LEVEL SECURITY;
ALTER TABLE policy_submissions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE policies                ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_case_status      ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_verifications    ENABLE ROW LEVEL SECURITY;
ALTER TABLE pre_commencement_checklist ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_documents        ENABLE ROW LEVEL SECURITY;
ALTER TABLE beneficiaries           ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_log            ENABLE ROW LEVEL SECURITY;
ALTER TABLE wellness_scores         ENABLE ROW LEVEL SECURITY;
ALTER TABLE adviser_requests        ENABLE ROW LEVEL SECURITY;

-- Function: get the SA ID of the currently signed-in client
CREATE OR REPLACE FUNCTION get_client_sa_id()
RETURNS TEXT LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT sa_id_number FROM clients WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- Adviser policies: full access for authenticated users (portal advisers)
-- Client policies: read-only access to own records via get_client_sa_id()

-- clients table: allow advisers full access
CREATE POLICY "adviser_full_clients" ON clients FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Helper macro: adviser full access + client read-own
-- Applied per table below:

CREATE POLICY "adviser_full_fna"           ON fna_records            FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "client_read_fna"            ON fna_records            FOR SELECT TO authenticated USING (sa_id_number = get_client_sa_id());

CREATE POLICY "adviser_full_gaps"          ON protection_gaps         FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_existing"      ON existing_cover          FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_underwriting"  ON underwriting_responses  FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_consents"      ON consents                FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_quotes"        ON quotes                  FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_banking"       ON banking_details         FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_submissions"   ON policy_submissions      FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_policies"      ON policies                FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_activity"      ON activity_log            FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_wellness"      ON wellness_scores         FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_requests"      ON adviser_requests        FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_beneficiaries" ON beneficiaries           FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_docs"          ON client_documents        FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_verifications" ON client_verifications    FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "adviser_full_checklist"     ON pre_commencement_checklist FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "client_read_case_status"    ON client_case_status      FOR SELECT TO authenticated USING (sa_id_number = get_client_sa_id());
CREATE POLICY "adviser_full_case_status"   ON client_case_status      FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "client_read_docs"           ON client_documents        FOR SELECT TO authenticated USING (sa_id_number = get_client_sa_id());
CREATE POLICY "client_read_beneficiaries"  ON beneficiaries           FOR SELECT TO authenticated USING (sa_id_number = get_client_sa_id());

-- ============================================================
-- STORAGE: policy-documents bucket
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('policy-documents', 'policy-documents', false)
ON CONFLICT (id) DO NOTHING;

-- Storage policy: authenticated users can upload/read
CREATE POLICY "adviser_storage_all" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'policy-documents')
  WITH CHECK (bucket_id = 'policy-documents');

-- Clients can read their own documents (path starts with their SA ID)
CREATE POLICY "client_storage_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'policy-documents'
    AND (storage.foldername(name))[1] = get_client_sa_id()
  );

-- ============================================================
-- UPDATE TIMESTAMP TRIGGER
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;

CREATE TRIGGER trg_case_status_updated
  BEFORE UPDATE ON client_case_status
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_checklist_updated
  BEFORE UPDATE ON pre_commencement_checklist
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
