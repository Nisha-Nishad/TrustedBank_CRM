const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

/**
 * Idempotent production seed script.
 * NEVER deletes or overwrites existing client data.
 * Only creates the initial Administrator account if zero Admin users exist.
 */
async function main() {
  const adminEmail = (process.env.INITIAL_ADMIN_EMAIL || 'ernishanishad@gmail.com').toLowerCase();
  const adminName = process.env.INITIAL_ADMIN_NAME || 'Nisha Nishad';
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD || '#dev@Free';

  const existingAdminCount = await prisma.user.count({
    where: { role: 'ADMIN' },
  });

  if (existingAdminCount > 0) {
    console.log(`[seed-admin] Skipped: ${existingAdminCount} Admin account(s) already exist. Existing production data preserved.`);
    return;
  }

  const passwordHash = await bcrypt.hash(adminPassword, 12);
  const admin = await prisma.user.create({
    data: {
      name: adminName,
      email: adminEmail,
      passwordHash,
      role: 'ADMIN',
      isActive: true,
    },
  });

  console.log(`[seed-admin] Created initial production Admin account: ${admin.email}`);
}

main()
  .catch((err) => {
    console.error('[seed-admin] Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
