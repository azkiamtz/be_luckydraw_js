import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { ALL_PERMISSIONS, DEV_PERMISSION, DEV_ROLE } from '../src/admin/permissions.constants';

const prisma = new PrismaClient();

async function upsertPermission(name: string) {
  return prisma.permission.upsert({
    where: { name_guardName: { name, guardName: 'web' } },
    create: { name, guardName: 'web' },
    update: {},
  });
}

async function main(): Promise<void> {
  // 1. Permissions (normal + dev-only)
  const permissions: { id: number; name: string }[] = [];
  for (const name of ALL_PERMISSIONS) {
    permissions.push(await upsertPermission(name));
  }
  const devPermission = await upsertPermission(DEV_PERMISSION);

  // 2. Roles (admin = all normal perms, operator = empty, dev = all + dev.access)
  const adminRole = await prisma.role.upsert({
    where: { name_guardName: { name: 'admin', guardName: 'web' } },
    create: { name: 'admin', guardName: 'web' },
    update: {},
  });
  await prisma.role.upsert({
    where: { name_guardName: { name: 'operator', guardName: 'web' } },
    create: { name: 'operator', guardName: 'web' },
    update: {},
  });
  const devRole = await prisma.role.upsert({
    where: { name_guardName: { name: DEV_ROLE, guardName: 'web' } },
    create: { name: DEV_ROLE, guardName: 'web' },
    update: {},
  });

  // admin role -> all normal permissions
  await prisma.rolePermission.deleteMany({ where: { roleId: adminRole.id } });
  await prisma.rolePermission.createMany({
    data: permissions.map((p) => ({ roleId: adminRole.id, permissionId: p.id })),
    skipDuplicates: true,
  });

  // dev role -> all normal permissions + dev.access
  const devRolePerms = [...permissions, devPermission];
  await prisma.rolePermission.deleteMany({ where: { roleId: devRole.id } });
  await prisma.rolePermission.createMany({
    data: devRolePerms.map((p) => ({ roleId: devRole.id, permissionId: p.id })),
    skipDuplicates: true,
  });

  // 3. Super admin user (admin@gmail.com / 123)
  const adminPassword = await bcrypt.hash('123', 12);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@gmail.com' },
    create: { name: 'IT Super', email: 'admin@gmail.com', password: adminPassword },
    update: { name: 'IT Super', password: adminPassword },
  });
  await prisma.userRole.deleteMany({ where: { userId: admin.id } });
  await prisma.userRole.create({ data: { userId: admin.id, roleId: adminRole.id } });
  await prisma.userPermission.deleteMany({ where: { userId: admin.id } });
  await prisma.userPermission.createMany({
    data: permissions.map((p) => ({ userId: admin.id, permissionId: p.id })),
    skipDuplicates: true,
  });

  // 4. Hidden developer user (dev@system.local / dev12345) with dev role + all perms + dev.access
  const devPassword = await bcrypt.hash('dev12345', 12);
  const dev = await prisma.user.upsert({
    where: { email: 'dev@system.local' },
    create: { name: 'Developer', email: 'dev@system.local', password: devPassword },
    update: { name: 'Developer', password: devPassword },
  });
  await prisma.userRole.deleteMany({ where: { userId: dev.id } });
  await prisma.userRole.create({ data: { userId: dev.id, roleId: devRole.id } });
  await prisma.userPermission.deleteMany({ where: { userId: dev.id } });
  await prisma.userPermission.createMany({
    data: devRolePerms.map((p) => ({ userId: dev.id, permissionId: p.id })),
    skipDuplicates: true,
  });

  // eslint-disable-next-line no-console
  console.log(
    `Seed complete: ${permissions.length} normal perms + dev.access, roles [admin, operator, dev], ` +
      `users admin@gmail.com/123 and dev@system.local/dev12345 (hidden)`,
  );
}

main()
  .catch((error) => {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
