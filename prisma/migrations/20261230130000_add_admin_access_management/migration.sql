-- Non-destructive migration for Super Admin Access Management
DO $$ BEGIN
  ALTER TYPE "AdminScopeType" ADD VALUE IF NOT EXISTS 'BUSINESS';
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "AccessScopeMode" AS ENUM ('ALL', 'SELECTED', 'NONE');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "AccessValidityType" AS ENUM ('NO_EXPIRY', 'TEMPORARY', 'CUSTOM');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "admin_access_configs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "admin_id" UUID NOT NULL,
  "city_mode" "AccessScopeMode" NOT NULL DEFAULT 'ALL',
  "category_mode" "AccessScopeMode" NOT NULL DEFAULT 'ALL',
  "business_mode" "AccessScopeMode" NOT NULL DEFAULT 'ALL',
  "validity_type" "AccessValidityType" NOT NULL DEFAULT 'NO_EXPIRY',
  "valid_from" TIMESTAMP(3),
  "valid_until" TIMESTAMP(3),
  "is_revoked" BOOLEAN NOT NULL DEFAULT false,
  "revoked_at" TIMESTAMP(3),
  "revoked_by_id" UUID,
  "revoke_reason" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "updated_by_id" UUID,
  "updated_by_email" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "admin_access_configs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "admin_access_configs_admin_id_key" UNIQUE ("admin_id"),
  CONSTRAINT "admin_access_configs_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admin_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "admin_access_configs_validity_type_valid_until_idx" ON "admin_access_configs"("validity_type", "valid_until");
CREATE INDEX IF NOT EXISTS "admin_access_configs_is_revoked_idx" ON "admin_access_configs"("is_revoked");

