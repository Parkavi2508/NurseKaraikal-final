-- Migration: Phase 1 Security Remediation — Strict Ownership & Role-Based RLS, Admin Roles, and Audit Logging
-- Date: 2026-12-03
-- Reversible SQL Migration for NurseSafe-Karaikal

-- 1. Create server-managed admin_users table (never writable by students)
CREATE TABLE IF NOT EXISTS admin_users (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view own admin_users entry" ON admin_users;
CREATE POLICY "Admins can view own admin_users entry" ON admin_users
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Deny all client writes to admin_users (managed exclusively via service_role / SQL)
DROP POLICY IF EXISTS "Deny client writes to admin_users" ON admin_users;
CREATE POLICY "Deny client writes to admin_users" ON admin_users
    FOR ALL
    TO anon, authenticated
    USING (false)
    WITH CHECK (false);

-- 2. Add auth.uid() ownership mapping & submission deduplication to existing tables
-- Preserves existing historical records (nullable user_id for legacy rows) while requiring auth.uid() for all new inserts
ALTER TABLE IF EXISTS clinical_sessions
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS submission_nonce TEXT;

CREATE INDEX IF NOT EXISTS idx_clinical_sessions_user_id ON clinical_sessions(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_clinical_sessions_user_nonce
    ON clinical_sessions(user_id, submission_nonce)
    WHERE submission_nonce IS NOT NULL;

ALTER TABLE IF EXISTS student_feedback
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_student_feedback_user_id ON student_feedback(user_id);

-- 3. Ensure RLS is enabled on all protected tables
ALTER TABLE IF EXISTS clinical_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS student_feedback ENABLE ROW LEVEL SECURITY;

-- 4. Create Audit Logs Table for Sensitive Administrative Actions
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    admin_id TEXT NOT NULL,
    action TEXT NOT NULL,
    target_id TEXT,
    details JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- 5. Remove insecure permissive policies from earlier revision
DROP POLICY IF EXISTS "Allow authenticated users to read/write clinical sessions" ON clinical_sessions;
DROP POLICY IF EXISTS "Allow student feedback submission and admin review" ON student_feedback;
DROP POLICY IF EXISTS "Allow admin access to audit logs" ON audit_logs;

-- Helper expression used in policies:
-- Admin check relies ONLY on server-controlled app_metadata.role or server-managed admin_users table (never user_metadata)

-- 6. Strict RLS Policies for clinical_sessions
DROP POLICY IF EXISTS "Students read own clinical sessions or admins read all" ON clinical_sessions;
CREATE POLICY "Students read own clinical sessions or admins read all" ON clinical_sessions
    FOR SELECT
    TO authenticated
    USING (
        auth.uid() = user_id
        OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
        OR EXISTS (
            SELECT 1 FROM admin_users au
            WHERE au.user_id = auth.uid() AND au.is_active = true
        )
    );

DROP POLICY IF EXISTS "Students insert own clinical sessions only" ON clinical_sessions;
CREATE POLICY "Students insert own clinical sessions only" ON clinical_sessions
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Only admins may update or delete clinical sessions" ON clinical_sessions;
CREATE POLICY "Only admins may update or delete clinical sessions" ON clinical_sessions
    FOR UPDATE
    TO authenticated
    USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
        OR EXISTS (
            SELECT 1 FROM admin_users au
            WHERE au.user_id = auth.uid() AND au.is_active = true
        )
    )
    WITH CHECK (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
        OR EXISTS (
            SELECT 1 FROM admin_users au
            WHERE au.user_id = auth.uid() AND au.is_active = true
        )
    );

DROP POLICY IF EXISTS "Only admins may delete clinical sessions" ON clinical_sessions;
CREATE POLICY "Only admins may delete clinical sessions" ON clinical_sessions
    FOR DELETE
    TO authenticated
    USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
        OR EXISTS (
            SELECT 1 FROM admin_users au
            WHERE au.user_id = auth.uid() AND au.is_active = true
        )
    );

-- 7. Strict RLS Policies for student_feedback
DROP POLICY IF EXISTS "Students read own feedback or admins read all" ON student_feedback;
CREATE POLICY "Students read own feedback or admins read all" ON student_feedback
    FOR SELECT
    TO authenticated
    USING (
        auth.uid() = user_id
        OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
        OR EXISTS (
            SELECT 1 FROM admin_users au
            WHERE au.user_id = auth.uid() AND au.is_active = true
        )
    );

DROP POLICY IF EXISTS "Students insert own pending feedback only" ON student_feedback;
CREATE POLICY "Students insert own pending feedback only" ON student_feedback
    FOR INSERT
    TO authenticated
    WITH CHECK (
        auth.uid() = user_id
        AND status = 'Pending'
    );

DROP POLICY IF EXISTS "Only admins may update feedback review status" ON student_feedback;
CREATE POLICY "Only admins may update feedback review status" ON student_feedback
    FOR UPDATE
    TO authenticated
    USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
        OR EXISTS (
            SELECT 1 FROM admin_users au
            WHERE au.user_id = auth.uid() AND au.is_active = true
        )
    )
    WITH CHECK (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
        OR EXISTS (
            SELECT 1 FROM admin_users au
            WHERE au.user_id = auth.uid() AND au.is_active = true
        )
    );

DROP POLICY IF EXISTS "Only admins may delete feedback" ON student_feedback;
CREATE POLICY "Only admins may delete feedback" ON student_feedback
    FOR DELETE
    TO authenticated
    USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
        OR EXISTS (
            SELECT 1 FROM admin_users au
            WHERE au.user_id = auth.uid() AND au.is_active = true
        )
    );

-- 8. Strict RLS Policies for audit_logs (Admin read-only; writes strictly via server service_role)
DROP POLICY IF EXISTS "Only admins may read audit logs" ON audit_logs;
CREATE POLICY "Only admins may read audit logs" ON audit_logs
    FOR SELECT
    TO authenticated
    USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
        OR EXISTS (
            SELECT 1 FROM admin_users au
            WHERE au.user_id = auth.uid() AND au.is_active = true
        )
    );

DROP POLICY IF EXISTS "Deny client writes to audit logs" ON audit_logs;
CREATE POLICY "Deny client writes to audit logs" ON audit_logs
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (false);

-- ROLLBACK SCRIPT (Reversible):
-- DROP POLICY IF EXISTS "Students read own clinical sessions or admins read all" ON clinical_sessions;
-- DROP POLICY IF EXISTS "Students insert own clinical sessions only" ON clinical_sessions;
-- DROP POLICY IF EXISTS "Only admins may update or delete clinical sessions" ON clinical_sessions;
-- DROP POLICY IF EXISTS "Only admins may delete clinical sessions" ON clinical_sessions;
-- DROP POLICY IF EXISTS "Students read own feedback or admins read all" ON student_feedback;
-- DROP POLICY IF EXISTS "Students insert own pending feedback only" ON student_feedback;
-- DROP POLICY IF EXISTS "Only admins may update feedback review status" ON student_feedback;
-- DROP POLICY IF EXISTS "Only admins may delete feedback" ON student_feedback;
-- DROP POLICY IF EXISTS "Only admins may read audit logs" ON audit_logs;
-- DROP POLICY IF EXISTS "Deny client writes to audit logs" ON audit_logs;
-- DROP POLICY IF EXISTS "Admins can view own admin_users entry" ON admin_users;
-- DROP POLICY IF EXISTS "Deny client writes to admin_users" ON admin_users;
-- DROP INDEX IF EXISTS idx_clinical_sessions_user_nonce;
-- DROP INDEX IF EXISTS idx_clinical_sessions_user_id;
-- DROP INDEX IF EXISTS idx_student_feedback_user_id;
-- ALTER TABLE IF EXISTS clinical_sessions DROP COLUMN IF EXISTS submission_nonce, DROP COLUMN IF EXISTS user_id;
-- ALTER TABLE IF EXISTS student_feedback DROP COLUMN IF EXISTS user_id;
-- DROP TABLE IF EXISTS audit_logs;
-- DROP TABLE IF EXISTS admin_users;
