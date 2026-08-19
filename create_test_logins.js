/**
 * Partridg3 — Test login creator
 * Uses only the service role key (no DB password needed).
 * Reads SUPABASE_SERVICE_ROLE_KEY from .env.migration
 *
 * Usage: node create_test_logins.js
 */
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ── Load .env.migration ───────────────────────────────────────────────────
function loadEnv() {
  try {
    return Object.fromEntries(
      readFileSync(path.join(__dirname, '.env.migration'), 'utf8')
        .split('\n')
        .filter(l => l.includes('=') && !l.startsWith('#'))
        .map(l => { const [k, ...v] = l.split('='); return [k.trim(), v.join('=').trim()]; })
    );
  } catch {
    console.error('❌  .env.migration not found');
    process.exit(1);
  }
}

const env = loadEnv();
const SERVICE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const SUPABASE_URL = 'https://aebsqfrfqovyfztmdnkw.supabase.co';

if (!SERVICE_KEY || SERVICE_KEY.length < 20) {
  console.error('❌  SUPABASE_SERVICE_ROLE_KEY is not set in .env.migration');
  console.error('    Go to: Supabase Dashboard → Settings → API → service_role');
  process.exit(1);
}

const HEADERS = {
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${SERVICE_KEY}`,
  'apikey': SERVICE_KEY,
};

// ── Test accounts ─────────────────────────────────────────────────────────
const TEST_ACCOUNTS = [
  {
    email: 'atmashaya@gmail.com',
    password: 'Partridg3#Test1',
    sa_id: 'TEST-ADVISER-001',
    full_name: 'Akhona Mashaya',
    phone: '+27000000001',
    role: 'adviser',
    label: 'Owner / Adviser',
  },
  {
    email: 'test.alpha@partridg3.co.za',
    password: 'Partridg3#Test2',
    sa_id: 'TEST-CLIENT-001',
    full_name: 'Test Client Alpha',
    phone: '+27000000002',
    insurer: 'Discovery Life',
    product: 'Life Plan',
    monthly_premium: 1250,
    adviser_name: 'Akhona Mashaya',
    role: 'client',
    label: 'Client Alpha (Discovery Life — active policy)',
  },
  {
    email: 'test.beta@partridg3.co.za',
    password: 'Partridg3#Test3',
    sa_id: 'TEST-CLIENT-002',
    full_name: 'Test Client Beta',
    phone: '+27000000003',
    insurer: 'Momentum',
    product: 'Myriad',
    monthly_premium: 2100,
    adviser_name: 'Akhona Mashaya',
    role: 'client',
    label: 'Client Beta (Momentum — FNA in progress)',
  },
];

// ── Helpers ───────────────────────────────────────────────────────────────
async function createAuthUser(account) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify({
      email: account.email,
      password: account.password,
      email_confirm: true,
      user_metadata: {
        sa_id_number: account.sa_id,
        full_name: account.full_name,
        role: account.role,
      },
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    // If user already exists, look them up
    if (data.msg?.includes('already') || data.message?.includes('already')) {
      return await findAuthUser(account.email);
    }
    throw new Error(data.msg || data.message || JSON.stringify(data));
  }
  return data;
}

async function findAuthUser(email) {
  const res = await fetch(
    `${SUPABASE_URL}/auth/v1/admin/users?email=${encodeURIComponent(email)}`,
    { headers: HEADERS }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(data));
  const users = data.users || [];
  return users.find(u => u.email === email) || null;
}

async function upsertClient(account, authUserId) {
  const body = {
    full_name: account.full_name,
    email: account.email,
    sa_id_number: account.sa_id,
    phone_number: account.phone,
    status: 'ACTIVE',
    client_portal_enabled: true,
    auth_user_id: authUserId,
  };
  if (account.insurer)          body.insurer          = account.insurer;
  if (account.product)          body.product          = account.product;
  if (account.monthly_premium)  body.monthly_premium  = account.monthly_premium;
  if (account.adviser_name)     body.adviser_name     = account.adviser_name;

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/clients?sa_id_number=eq.${account.sa_id}&on_conflict=sa_id_number`,
    {
      method: 'POST',
      headers: { ...HEADERS, 'Prefer': 'resolution=merge-duplicates' },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    // auth_user_id column may not exist yet — retry without it
    if (text.includes('auth_user_id')) {
      delete body.auth_user_id;
      const r2 = await fetch(
        `${SUPABASE_URL}/rest/v1/clients?sa_id_number=eq.${account.sa_id}&on_conflict=sa_id_number`,
        {
          method: 'POST',
          headers: { ...HEADERS, 'Prefer': 'resolution=merge-duplicates' },
          body: JSON.stringify(body),
        }
      );
      if (!r2.ok) throw new Error(await r2.text());
      return;
    }
    throw new Error(text);
  }
}

async function insertCaseStatus(saId, stage, timestamps) {
  const body = { sa_id_number: saId, current_stage: stage, ...timestamps };
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/client_case_status?sa_id_number=eq.${saId}&on_conflict=sa_id_number`,
    {
      method: 'POST',
      headers: { ...HEADERS, 'Prefer': 'resolution=merge-duplicates' },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    if (text.includes('does not exist')) return false; // table not created yet
    throw new Error(text);
  }
  return true;
}

// ── Main ──────────────────────────────────────────────────────────────────
async function main() {
  console.log('🚀  Partridg3 — Creating test logins\n');

  const results = [];

  for (const account of TEST_ACCOUNTS) {
    process.stdout.write(`  Creating: ${account.email} ... `);
    try {
      const authUser = await createAuthUser(account);
      const authId = authUser?.id;

      await upsertClient(account, authId);

      console.log('✅');
      results.push({ ...account, success: true });
    } catch (err) {
      console.log(`❌  ${err.message}`);
      results.push({ ...account, success: false, error: err.message });
    }
  }

  // ── Case status test data ─────────────────────────────────────────────
  console.log('\n  Inserting case status data...');
  const now = new Date().toISOString();

  const caseStatusCreated1 = await insertCaseStatus('TEST-CLIENT-001', 'UNDERWRITING_STARTED', {
    profile_created_at: now, info_gathering_complete_at: now, fna_started_at: now,
    fna_complete_at: now, quotes_requested_at: now, quotes_received_at: now,
    recommendation_presented_at: now, solution_selected_at: now,
    documents_submitted_at: now, case_submitted_at: now, underwriting_started_at: now,
    underwriting_notes: 'Application is with underwriting. Outstanding: blood results.',
  });

  const caseStatusCreated2 = await insertCaseStatus('TEST-CLIENT-002', 'FNA_STARTED', {
    profile_created_at: now, info_gathering_complete_at: now, fna_started_at: now,
  });

  const caseStatusNote = caseStatusCreated1
    ? '  Case status data inserted ✅'
    : '  ⚠️  client_case_status table not found — run the schema SQL first for the full Journey view';

  console.log(caseStatusNote);

  // ── Summary ───────────────────────────────────────────────────────────
  const succeeded = results.filter(r => r.success);
  const failed    = results.filter(r => !r.success);

  console.log(`
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅  Test logins created (${succeeded.length}/${results.length})
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  Go to: http://localhost:5176 → Sign In tab

  ┌──────────────────────────────────────────────┐
  │  ACCOUNT 1 — ${results[0].label}
  │  Email:    ${results[0].email}
  │  Password: ${results[0].password}
  ├──────────────────────────────────────────────┤
  │  ACCOUNT 2 — ${results[1].label}
  │  Email:    ${results[1].email}
  │  Password: ${results[1].password}
  ├──────────────────────────────────────────────┤
  │  ACCOUNT 3 — ${results[2].label}
  │  Email:    ${results[2].email}
  │  Password: ${results[2].password}
  └──────────────────────────────────────────────┘
`);

  if (failed.length > 0) {
    console.log('❌  Failed accounts:');
    failed.forEach(f => console.log(`   ${f.email}: ${f.error}`));
  }
}

main().catch(err => {
  console.error('\n❌  Fatal error:', err.message);
  process.exit(1);
});
