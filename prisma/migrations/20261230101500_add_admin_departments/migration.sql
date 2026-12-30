-- Non-destructive migration for Admin Departments & Memberships
DO $$ BEGIN
  CREATE TYPE "DepartmentStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "admin_departments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "description" TEXT,
  "icon" TEXT NOT NULL DEFAULT 'building',
  "status" "DepartmentStatus" NOT NULL DEFAULT 'ACTIVE',
  "manager_id" UUID,
  "allowed_modules" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "archived_at" TIMESTAMP(3),
  CONSTRAINT "admin_departments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "admin_departments_name_key" UNIQUE ("name"),
  CONSTRAINT "admin_departments_code_key" UNIQUE ("code"),
  CONSTRAINT "admin_departments_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "admin_departments_status_idx" ON "admin_departments"("status");
CREATE INDEX IF NOT EXISTS "admin_departments_manager_id_idx" ON "admin_departments"("manager_id");

CREATE TABLE IF NOT EXISTS "admin_department_memberships" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "department_id" UUID NOT NULL,
  "admin_id" UUID NOT NULL,
  "is_primary" BOOLEAN NOT NULL DEFAULT true,
  "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "admin_department_memberships_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "admin_department_memberships_department_id_admin_id_key" UNIQUE ("department_id", "admin_id"),
  CONSTRAINT "admin_department_memberships_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "admin_departments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "admin_department_memberships_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admin_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "admin_department_memberships_admin_id_is_primary_idx" ON "admin_department_memberships"("admin_id", "is_primary");

