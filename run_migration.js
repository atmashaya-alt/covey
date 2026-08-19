/**
 * Partridg3 — Supabase migration runner
 * Reads DB_PASSWORD from .env.migration and runs SUPABASE_MIGRATION.sql
 * Usage: node run_migration.js
 */
import { readFileSync } from 'fs';
import { createInterface } from 'readline';
import pg from 'pg';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ── Load .env.migration ────────────────────────────────────────────────────
function loadEnv() {
  const envPath = path.join(__dirname, '.env.migration');
  try {
    const lines = readFileSync(envPath, 'utf8').split('\n');
    const env = {};
    for (const line of lines) {
      const [k, ...v] = line.split('=');
      if (k && !k.startsWith('#')) env[k.trim()] = v.join('=').trim();
    }
    return env;
  } catch {
    console.error('❌  .env.migration not found. Create it with DB_PASSWORD=<your-password>');
    process.exit(1);
  }
}

const env = loadEnv();
const DB_PASSWORD = env.DB_PASSWORD;
const PROJECT_REF  = 'aebsqfrfqovyfztmdnkw';

if (!DB_PASSWORD) {
  console.error('❌  DB_PASSWORD not set in .env.migration');
  process.exit(1);
}

// ── Connection ─────────────────────────────────────────────────────────────
const client = new pg.Client({
  host: `db.${PROJECT_REF}.supabase.co`,
  port: 5432,
  database: 'postgres',
  user: 'postgres',
  password: DB_PASSWORD,
  ssl: { rejectUnauthorized: false },
});

// ── Run SQL file ───────────────────────────────────────────────────────────
const sqlFile = path.join(__dirname, 'SUPABASE_MIGRATION.sql');
const fullSql = readFileSync(sqlFile, 'utf8');

// Split on statement boundaries (semicolons not inside strings/comments)
function splitStatements(sql) {
  const stmts = [];
  let current = '';
  let inString = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (c === '\n') inLineComment = false;
      current += c;
      continue;
    }
    if (inBlockComment) {
      if (c === '*' && next === '/') { inBlockComment = false; current += '*/'; i++; }
      else current += c;
      continue;
    }
    if (!inString && c === '-' && next === '-') { inLineComment = true; current += '--'; i++; continue; }
    if (!inString && c === '/' && next === '*') { inBlockComment = true; current += '/*'; i++; continue; }
    if (c === "'" && !inBlockComment) inString = !inString;

    if (c === ';' && !inString) {
      const stmt = current.trim();
      if (stmt.length > 0) stmts.push(stmt + ';');
      current = '';
    } else {
      current += c;
    }
  }
  const last = current.trim();
  if (last.length > 0) stmts.push(last);
  return stmts.filter(s => s.replace(/[;\s]/g, '').length > 0);
}

async function run() {
  console.log('🔌  Connecting to Supabase Postgres...');
  await client.connect();
  console.log('✅  Connected.\n');

  const statements = splitStatements(fullSql);
  console.log(`📋  Running ${statements.length} SQL statements...\n`);

  let passed = 0;
  let skipped = 0;
  let failed = 0;

  for (let i = 0; i < statements.length; i++) {
    const stmt = statements[i];
    const preview = stmt.replace(/\s+/g, ' ').slice(0, 80);
    process.stdout.write(`  [${i + 1}/${statements.length}] ${preview}... `);
    try {
      await client.query(stmt);
      console.log('✅');
      passed++;
    } catch (err) {
      // Tolerate "already exists" errors gracefully
      if (err.message.includes('already exists') || err.message.includes('duplicate')) {
        console.log('⏭️  (already exists, skipped)');
        skipped++;
      } else {
        console.log(`\n     ❌  ${err.message}`);
        failed++;
      }
    }
  }

  // ── Insert test clients ─────────────────────────────────────────────────
  console.log('\n🧑‍💼  Inserting test clients...');
  const testClients = [
    {
      full_name: 'Akhona Mashaya',
      email: 'atmashaya@gmail.com',
      sa_id_number: 'TEST-ADVISER-001',
      phone_number: '+27000000001',
      status: 'ACTIVE',
      adviser_name: 'Partridg3 Admin',
      client_portal_enabled: true,
    },
    {
      full_name: 'Test Client Alpha',
      email: 'test.alpha@partridg3.co.za',
      sa_id_number: 'TEST-CLIENT-001',
      phone_number: '+27000000002',
      status: 'ACTIVE',
      insurer: 'Discovery Life',
      product: 'Life Plan',
      monthly_premium: 1250,
      adviser_name: 'Akhona Mashaya',
      client_portal_enabled: true,
    },
    {
      full_name: 'Test Client Beta',
      email: 'test.beta@partridg3.co.za',
      sa_id_number: 'TEST-CLIENT-002',
      phone_number: '+27000000003',
      status: 'ACTIVE',
      insurer: 'Momentum',
      product: 'Myriad',
      monthly_premium: 2100,
      adviser_name: 'Akhona Mashaya',
      client_portal_enabled: true,
    },
  ];

  for (const c of testClients) {
    try {
      await client.query(
        `INSERT INTO clients (full_name, email, sa_id_number, phone_number, status, insurer, product, monthly_premium, adviser_name, client_portal_enabled)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (sa_id_number) DO UPDATE SET client_portal_enabled = true`,
        [c.full_name, c.email, c.sa_id_number, c.phone_number, c.status,
         c.insurer ?? null, c.product ?? null, c.monthly_premium ?? null,
         c.adviser_name, c.client_portal_enabled]
      );
      console.log(`  ✅  ${c.full_name} (${c.email})`);
    } catch (err) {
      console.log(`  ❌  ${c.full_name}: ${err.message}`);
    }
  }

  // ── Insert test case statuses ───────────────────────────────────────────
  console.log('\n📊  Inserting test case statuses...');
  const now = new Date().toISOString();
  const caseStatuses = [
    {
      sa_id_number: 'TEST-CLIENT-001',
      current_stage: 'UNDERWRITING_STARTED',
      profile_created_at: now,
      info_gathering_complete_at: now,
      fna_started_at: now,
      fna_complete_at: now,
      quotes_requested_at: now,
      quotes_received_at: now,
      recommendation_presented_at: now,
      solution_selected_at: now,
      documents_submitted_at: now,
      case_submitted_at: now,
      underwriting_started_at: now,
    },
    {
      sa_id_number: 'TEST-CLIENT-002',
      current_stage: 'FNA_STARTED',
      profile_created_at: now,
      info_gathering_complete_at: now,
      fna_started_at: now,
    },
  ];

  for (const cs of caseStatuses) {
    const keys   = Object.keys(cs);
    const vals   = Object.values(cs);
    const cols   = keys.join(', ');
    const params = keys.map((_, i) => `$${i + 1}`).join(', ');
    try {
      await client.query(
        `INSERT INTO client_case_status (${cols}) VALUES (${params})
         ON CONFLICT (sa_id_number) DO NOTHING`,
        vals
      );
      console.log(`  ✅  Case status: ${cs.sa_id_number} → ${cs.current_stage}`);
    } catch (err) {
      console.log(`  ❌  ${cs.sa_id_number}: ${err.message}`);
    }
  }

  await client.end();

  console.log(`
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅  Migration complete
    Statements: ${passed} passed · ${skipped} skipped · ${failed} failed

📱  TEST LOGIN CREDENTIALS (for localhost:5176)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  Account 1 — Adviser / Owner
    Email:     atmashaya@gmail.com
    SA ID:     TEST-ADVISER-001
    Password:  (set on Register tab)

  Account 2 — Test Client Alpha
    Email:     test.alpha@partridg3.co.za
    SA ID:     TEST-CLIENT-001
    Password:  (set on Register tab)

  Account 3 — Test Client Beta
    Email:     test.beta@partridg3.co.za
    SA ID:     TEST-CLIENT-002
    Password:  (set on Register tab)

  → Go to localhost:5176 → Register tab
  → Enter the email + SA ID above + choose a password
  → You'll be signed in immediately
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`);
}

run().catch(err => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
