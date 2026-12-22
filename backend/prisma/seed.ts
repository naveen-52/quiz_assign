import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const loginId = process.env.SEED_ADMIN_ID || 'admin1';
  const password = process.env.SEED_ADMIN_PASSWORD || 'admin123';
  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.user.upsert({
    where: { login_id: loginId },
    update: {},
    create: {
      role: 'ADMIN',
      name: 'System Admin',
      login_id: loginId,
      password_hash: passwordHash,
      must_change_password: false,
    },
  });

  console.log(`Seeded ADMIN account: ${loginId}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
