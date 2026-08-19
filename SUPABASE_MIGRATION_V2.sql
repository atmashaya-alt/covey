-- ============================================================
-- SUPABASE_MIGRATION_V2.sql  — Sprint A new tables
-- Run in: Supabase Studio → SQL Editor
-- ============================================================

-- ─── COMPLAINTS ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS complaints (
  id               UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sa_id_number     TEXT,
  complaint_type   TEXT NOT NULL,
  description      TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'RECEIVED',
  -- RECEIVED | UNDER_REVIEW | REFERRED_TO_OMBUD | RESOLVED | CLOSED
  adviser_notes    TEXT,
  resolved_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE complaints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "client_own_complaints" ON complaints
  FOR ALL TO authenticated
  USING (sa_id_number = get_client_sa_id())
  WITH CHECK (sa_id_number = get_client_sa_id());

CREATE POLICY "adviser_all_complaints" ON complaints
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

-- ─── NOTIFICATIONS ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sa_id_number TEXT,
  title        TEXT NOT NULL,
  body         TEXT,
  type         TEXT DEFAULT 'INFO',
  -- INFO | ACTION_REQUIRED | ALERT | REMINDER
  read         BOOLEAN DEFAULT FALSE,
  link         TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "client_own_notifications" ON notifications
  FOR ALL TO authenticated
  USING (sa_id_number = get_client_sa_id())
  WITH CHECK (sa_id_number = get_client_sa_id());

CREATE POLICY "adviser_all_notifications" ON notifications
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

-- ─── COMMISSION RATES (Sprint D) ────────────────────────────
CREATE TABLE IF NOT EXISTS commission_rates (
  id                UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  insurer           TEXT NOT NULL,
  product_type      TEXT NOT NULL,
  initial_rate_pct  NUMERIC(5,2) NOT NULL DEFAULT 0,
  ongoing_rate_pct  NUMERIC(5,2) NOT NULL DEFAULT 0,
  notes             TEXT,
  effective_from    DATE DEFAULT CURRENT_DATE,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (insurer, product_type)
);

ALTER TABLE commission_rates ENABLE ROW LEVEL SECURITY;

-- Only advisers (authenticated) see commission rates — clients never see this
CREATE POLICY "adviser_commission_rates" ON commission_rates
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

-- ─── COMMISSIONS (Sprint D) ─────────────────────────────────
CREATE TABLE IF NOT EXISTS commissions (
  id                UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sa_id_number      TEXT,
  policy_id         UUID,
  insurer           TEXT,
  product_type      TEXT,
  premium           NUMERIC(12,2),
  initial_rate_pct  NUMERIC(5,2),
  ongoing_rate_pct  NUMERIC(5,2),
  initial_amount    NUMERIC(12,2),
  ongoing_amount    NUMERIC(12,2),
  commission_month  DATE,
  paid              BOOLEAN DEFAULT FALSE,
  paid_at           TIMESTAMPTZ,
  notes             TEXT,
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE commissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "adviser_all_commissions" ON commissions
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

-- ─── TRIGGERS ───────────────────────────────────────────────
DO $$ BEGIN
  CREATE TRIGGER trg_complaints_updated_at
    BEFORE UPDATE ON complaints
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TRIGGER trg_commission_rates_updated_at
    BEFORE UPDATE ON commission_rates
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
