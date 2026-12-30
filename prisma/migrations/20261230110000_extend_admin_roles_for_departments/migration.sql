-- Non-destructive extension of admin_roles for department scoping, archiving, and optimistic concurrency
ALTER TABLE "admin_roles"
  ADD COLUMN IF NOT EXISTS "department_id" UUID,
  ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMP(3);

DO $$ BEGIN
  ALTER TABLE "admin_roles"
    ADD CONSTRAINT "admin_roles_department_id_fkey"
    FOREIGN KEY ("department_id") REFERENCES "admin_departments"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "admin_roles_department_id_idx" ON "admin_roles"("department_id");

