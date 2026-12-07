const { execSync } = require('child_process');

// Ensure DATABASE_URL has a working fallback if not set
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'file:./dev.db';
}

const isPostgres =
  process.env.DATABASE_URL.startsWith('postgres://') ||
  process.env.DATABASE_URL.startsWith('postgresql://');

const schemaPath = isPostgres
  ? 'prisma/schema.postgresql.prisma'
  : 'prisma/schema.prisma';

console.log(`==> Detected Database Provider: ${isPostgres ? 'PostgreSQL (Production)' : 'SQLite (Local/Demo)'}`);
console.log(`==> Using Prisma Schema: ${schemaPath}`);

console.log('==> Running Prisma Generate...');
execSync(`npx prisma generate --schema=${schemaPath}`, { stdio: 'inherit', env: process.env });

console.log('==> Syncing Database Schema...');
const pushFlags = isPostgres ? '' : '--accept-data-loss';
execSync(`npx prisma db push --schema=${schemaPath} ${pushFlags}`.trim(), {
  stdio: 'inherit',
  env: process.env,
});

// Safe seeding strategy:
// - PostgreSQL or SEED_MODE=production: Run idempotent admin-only seed (NEVER wipes client data!)
// - SQLite demo mode: Run demo seed unless SEED_MODE=none
const seedMode = process.env.SEED_MODE || (isPostgres ? 'production' : 'demo');

if (seedMode === 'production') {
  console.log('==> Running Idempotent Production Admin Seed (Preserves existing data)...');
  execSync('node prisma/seed-admin.js', { stdio: 'inherit', env: process.env });
} else if (seedMode === 'demo') {
  console.log('==> Seeding Demo Dataset (20 Customers, 10 RMs, Deals, KYC & Tickets)...');
  execSync('node prisma/seed.js', { stdio: 'inherit', env: process.env });
} else {
  console.log('==> Skipping seed (SEED_MODE=none)');
}

console.log('==> Build and database setup completed successfully!');
