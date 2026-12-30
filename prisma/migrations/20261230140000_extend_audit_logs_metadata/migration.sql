-- Non-destructive extension of admin_audit_logs for Activity Logs module
ALTER TABLE "admin_audit_logs"
  ADD COLUMN IF NOT EXISTS "actor_name" TEXT,
  ADD COLUMN IF NOT EXISTS "actor_department" TEXT,
  ADD COLUMN IF NOT EXISTS "module" TEXT,
  ADD COLUMN IF NOT EXISTS "result" TEXT,
  ADD COLUMN IF NOT EXISTS "severity" TEXT,
  ADD COLUMN IF NOT EXISTS "target_label" TEXT,
  ADD COLUMN IF NOT EXISTS "request_id" TEXT;

CREATE INDEX IF NOT EXISTS "admin_audit_logs_module_idx" ON "admin_audit_logs"("module");
CREATE INDEX IF NOT EXISTS "admin_audit_logs_result_idx" ON "admin_audit_logs"("result");
CREATE INDEX IF NOT EXISTS "admin_audit_logs_severity_idx" ON "admin_audit_logs"("severity");

