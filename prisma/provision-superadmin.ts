/**
 * Secure Initial Super Admin Provisioning CLI
 * Usage:
 *   $env:SUPER_ADMIN_EMAIL="admin@bokspot.com"
 *   $env:SUPER_ADMIN_NAME="Platform Super Admin"
 *   $env:SUPER_ADMIN_PASSWORD="your-strong-12+-char-password"
 *   npx ts-node prisma/provision-superadmin.ts
 */

import * as bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { ADMIN_PERMISSIONS, INITIAL_ADMIN_ROLES } from '../src/modules/admin/admin.constants';

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  const name = (process.env.SUPER_ADMIN_NAME || 'Platform Super Admin').trim();
  const password = process.env.SUPER_ADMIN_PASSWORD || '';

  if (!email || !email.includes('@')) {
    throw new Error('SUPER_ADMIN_EMAIL environment variable is required and must be a valid email.');
  }
  if (!password || password.length < 12) {
    throw new Error('SUPER_ADMIN_PASSWORD environment variable is required and must be at least 12 characters.');
  }

  // 1. Ensure all granular permissions exist
  for (const perm of ADMIN_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: perm.key },
      update: { module: perm.module, description: perm.description },
      create: { key: perm.key, module: perm.module, description: perm.description },
    });
  }

  const allPerms = await prisma.permission.findMany();
  const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));

  // 2. Ensure all 7 initial system roles exist with default permissions
  for (const roleDef of INITIAL_ADMIN_ROLES) {
    const role = await prisma.adminRole.upsert({
      where: { code: roleDef.code },
      update: {
        name: roleDef.name,
        description: roleDef.description,
        isSystem: roleDef.isSystem,
      },
      create: {
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
        isSystem: roleDef.isSystem,
      },
    });

    for (const permKey of roleDef.permissions) {
      const permissionId = permByKey.get(permKey);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId },
      });
    }
  }

  const superAdminRole = await prisma.adminRole.findUnique({ where: { code: 'SUPER_ADMIN' } });
  if (!superAdminRole) {
    throw new Error('Failed to provision SUPER_ADMIN role.');
  }

  // 3. Provision or update the Super Admin account securely (bcrypt cost 12)
  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await prisma.adminAccount.findUnique({ where: { email } });

  const account = existing
    ? await prisma.adminAccount.update({
        where: { email },
        data: {
          name,
          passwordHash,
          roleId: superAdminRole.id,
          status: 'ACTIVE',
        },
      })
    : await prisma.adminAccount.create({
        data: {
          email,
          name,
          passwordHash,
          roleId: superAdminRole.id,
          status: 'ACTIVE',
        },
      });

  await prisma.auditLog.create({
    data: {
      actorId: account.id,
      actorEmail: account.email,
      actorRole: 'SUPER_ADMIN',
      action: 'SUPER_ADMIN_PROVISIONED',
      targetType: 'AdminAccount',
      targetId: account.id,
      reason: 'CLI initial provisioning',
    },
  });

  console.log(`Super Admin provisioned: ${account.email} (${account.id})`);
  if (!account.mfaEnabled) {
    console.log(
      'NOTE: MFA is not yet enabled. In production, call POST /api/v1/admin/auth/mfa/setup and /verify immediately after first login.',
    );
  }
}

main()
  .catch((err) => {
    console.error('Provisioning failed:', err.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

