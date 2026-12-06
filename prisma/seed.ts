import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcrypt';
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
  ];

  for (const department of departments) {
    await prisma.department.upsert({
      where: { name: department.name },
      update: { description: department.description },
      create: department,
    });
  }

  const [adminRole, adminDepartment] = await Promise.all([
    prisma.role.findUniqueOrThrow({ where: { name: 'HRD_ADMIN' } }),
    prisma.department.findUniqueOrThrow({ where: { name: 'Human Resources' } }),
  ]);

  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@mail.com';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'adminpassword';
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.employee.upsert({
    where: { email: adminEmail },
    update: {
      roleId: adminRole.id,
      departmentId: adminDepartment.id,
      passwordHash,
      isActive: true,
    },
    create: {
      employeeNumber: process.env.SEED_ADMIN_EMPLOYEE_NUMBER ?? 'ADM-001',
      fullName: 'HRD Administrator',
      email: adminEmail,
      passwordHash,
      roleId: adminRole.id,
      departmentId: adminDepartment.id,
      hireDate: new Date('2024-01-01T00:00:00.000Z'),
      employmentStatus: 'PERMANENT',
      isActive: true,
    },
  });

  console.log(`Seeded HRD admin account: ${adminEmail}`);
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

