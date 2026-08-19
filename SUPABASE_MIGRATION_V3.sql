-- ============================================================
-- SUPABASE_MIGRATION_V3.sql  — Sprint C: Shield enquiries
-- Run in: Supabase Studio → SQL Editor
-- ============================================================

-- ─── SHIELD ENQUIRIES ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS shield_enquiries (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sa_id_number    TEXT,
  full_name       TEXT NOT NULL,
  phone           TEXT NOT NULL,
  message         TEXT,
  status          TEXT NOT NULL DEFAULT 'RECEIVED',
  -- RECEIVED | NOTIFIED | ADVISER_ASSIGNED | CONSULTATION_BOOKED | CLOSED
  assigned_to     TEXT,
  adviser_notes   TEXT,
  notified_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE shield_enquiries ENABLE ROW LEVEL SECURITY;

-- Client can see their own enquiries
CREATE POLICY "client_own_shield_enquiries" ON shield_enquiries
  FOR ALL TO authenticated
  USING (sa_id_number = get_client_sa_id())
  WITH CHECK (sa_id_number = get_client_sa_id());

-- Advisers can see all enquiries
CREATE POLICY "adviser_all_shield_enquiries" ON shield_enquiries
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

DO $$ BEGIN
  CREATE TRIGGER trg_shield_enquiries_updated_at
    BEFORE UPDATE ON shield_enquiries
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


-- ─── SUPABASE DATABASE WEBHOOK (configure in Dashboard) ─────
--
-- After running this SQL, go to:
--   Supabase Dashboard → Database → Webhooks → Create a new hook
--
-- Settings:
--   Name:           shield_enquiry_to_n8n
--   Table:          shield_enquiries
--   Events:         INSERT
--   Type:           HTTP Request
--   Method:         POST
--   URL:            https://your-n8n-instance.com/webhook/shield-enquiry
--   HTTP Headers:   { "Content-Type": "application/json" }
--
-- The webhook payload will contain the full new record (id, sa_id_number,
-- full_name, phone, message, status, created_at).
-- ─────────────────────────────────────────────────────────────
