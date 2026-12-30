-- Non-destructive migration for AdminInvitation management
DO $$ BEGIN
  CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "InvitationEmailStatus" AS ENUM ('NOT_CONFIGURED', 'SENT', 'FAILED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "admin_invitations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "email" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "phone" TEXT,
  "department_id" UUID,
  "role_id" UUID NOT NULL,
  "category_scopes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "city_scopes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "personal_message" TEXT,
  "invited_by_id" UUID NOT NULL,
  "admin_account_id" UUID,
  "token_hash" TEXT NOT NULL,
  "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
  "validity_hours" INTEGER NOT NULL DEFAULT 24,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "accepted_at" TIMESTAMP(3),
  "revoked_at" TIMESTAMP(3),
  "revoked_by_id" UUID,
  "revocation_reason" TEXT,
  "resend_count" INTEGER NOT NULL DEFAULT 0,
  "last_resent_at" TIMESTAMP(3),
  "email_delivery_status" "InvitationEmailStatus" NOT NULL DEFAULT 'NOT_CONFIGURED',
  "email_error" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "admin_invitations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "admin_invitations_token_hash_key" UNIQUE ("token_hash"),
  CONSTRAINT "admin_invitations_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "admin_departments"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "admin_invitations_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "admin_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "admin_invitations_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "admin_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "admin_invitations_admin_account_id_fkey" FOREIGN KEY ("admin_account_id") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "admin_invitations_status_expires_at_idx" ON "admin_invitations"("status", "expires_at");
CREATE INDEX IF NOT EXISTS "admin_invitations_email_idx" ON "admin_invitations"("email");
CREATE INDEX IF NOT EXISTS "admin_invitations_invited_by_id_idx" ON "admin_invitations"("invited_by_id");
CREATE INDEX IF NOT EXISTS "admin_invitations_department_id_idx" ON "admin_invitations"("department_id");
CREATE INDEX IF NOT EXISTS "admin_invitations_role_id_idx" ON "admin_invitations"("role_id");

