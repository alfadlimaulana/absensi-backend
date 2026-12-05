import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  const roles = [
    {
      name: 'EMPLOYEE',
      description: 'Regular employee access',
    },
    {
      name: 'HRD_ADMIN',
      description: 'HRD administration access',
    },
  ];

  for (const role of roles) {
    await prisma.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: role,
    });
  }

  const departments = [
    {
      name: 'Human Resources',
      description: 'Human resources and people operations',
    },
    {
      name: 'Information Technology',
      description: 'Software engineering and IT infrastructure',
    },
    {
      name: 'Finance',
      description: 'Finance, accounting, and payroll',
    },
    {
      name: 'Operations',
      description: 'Business operations and administration',
    },
  ];

  for (const department of departments) {
    await prisma.department.upsert({
      where: { name: department.name },
      update: { description: department.description },
      create: department,
    });
  }
}

main()
  .catch((error) => {
    console.error('Error seeding database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

