-- Migration: Harden direct client inserts and restrict feedback read access to admins
-- Date: 2026-12-26
-- Additive security migration for NurseSafe-Karaikal Two-Portal Architecture.
-- Does NOT modify 20261203_00_base_tables.sql or 20261203_phase1_security_audit.sql.
-- Does NOT delete or alter any existing clinical_sessions or student_feedback records.
-- Does NOT create speculative profile, question-review, or content-approval tables.

-- 1. Ensure RLS remains enabled on protected tables
ALTER TABLE IF EXISTS public.clinical_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.student_feedback ENABLE ROW LEVEL SECURITY;

-- 2. Remove permissive direct client INSERT policy on clinical_sessions
--    All graded session inserts MUST flow through the server POST /api/sessions route
--    (service_role bypasses RLS after JWT verification, server-side scoring, and nonce dedup).
DROP POLICY IF EXISTS "Students insert own clinical sessions only" ON public.clinical_sessions;
DROP POLICY IF EXISTS "Deny direct client inserts to clinical sessions" ON public.clinical_sessions;

CREATE POLICY "Deny direct client inserts to clinical sessions" ON public.clinical_sessions
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (false);

-- 3. Remove permissive direct client INSERT policy on student_feedback
--    All feedback submissions (including anonymous public submissions) MUST flow through
--    the server POST /api/feedback route (rate limiting, honeypot, signed fill-time token,
--    and strict allowlist validation). service_role bypasses RLS safely.
DROP POLICY IF EXISTS "Students insert own pending feedback only" ON public.student_feedback;
DROP POLICY IF EXISTS "Deny direct client inserts to student feedback" ON public.student_feedback;

CREATE POLICY "Deny direct client inserts to student feedback" ON public.student_feedback
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (false);

-- 4. Remove student SELECT access on student_feedback; restrict SELECT strictly to verified admins
--    Trusted admin check uses ONLY server-controlled app_metadata.role or active public.admin_users.
DROP POLICY IF EXISTS "Students read own feedback or admins read all" ON public.student_feedback;
DROP POLICY IF EXISTS "Only admins may read feedback" ON public.student_feedback;

CREATE POLICY "Only admins may read feedback" ON public.student_feedback
    FOR SELECT
    TO authenticated
    USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
        OR EXISTS (
            SELECT 1 FROM public.admin_users au
            WHERE au.user_id = auth.uid() AND au.is_active = true
        )
    );

-- NOTE ON REMAINING POLICIES (preserved unchanged from 20261203_phase1_security_audit.sql):
--   clinical_sessions:
--     - SELECT: "Students read own clinical sessions or admins read all" (auth.uid() = user_id OR verified admin)
--     - UPDATE: "Only admins may update or delete clinical sessions"
--     - DELETE: "Only admins may delete clinical sessions"
--   student_feedback:
--     - UPDATE: "Only admins may update feedback review status"
--     - DELETE: "Only admins may delete feedback"
--   admin_users:
--     - SELECT: "Admins can view own admin_users entry" (auth.uid() = user_id)
--     - ALL writes: "Deny client writes to admin_users"
--   audit_logs:
--     - SELECT: "Only admins may read audit logs"
--     - INSERT: "Deny client writes to audit logs"
--
-- Verification check:
--   No PERMISSIVE policy grants anon/authenticated INSERT on clinical_sessions or student_feedback.
--   No PERMISSIVE policy grants anon or non-admin authenticated SELECT on student_feedback.
--   Backend service_role key bypasses RLS and remains unaffected.

-- ROLLBACK SCRIPT (Reversible):
-- DROP POLICY IF EXISTS "Deny direct client inserts to clinical sessions" ON public.clinical_sessions;
-- CREATE POLICY "Students insert own clinical sessions only" ON public.clinical_sessions
--     FOR INSERT
--     TO authenticated
--     WITH CHECK (auth.uid() = user_id);
--
-- DROP POLICY IF EXISTS "Deny direct client inserts to student feedback" ON public.student_feedback;
-- CREATE POLICY "Students insert own pending feedback only" ON public.student_feedback
--     FOR INSERT
--     TO authenticated
--     WITH CHECK (
--         auth.uid() = user_id
--         AND status = 'Pending'
--     );
--
-- DROP POLICY IF EXISTS "Only admins may read feedback" ON public.student_feedback;
-- CREATE POLICY "Students read own feedback or admins read all" ON public.student_feedback
--     FOR SELECT
--     TO authenticated
--     USING (
--         auth.uid() = user_id
--         OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
--         OR EXISTS (
--             SELECT 1 FROM public.admin_users au
--             WHERE au.user_id = auth.uid() AND au.is_active = true
--         )
--     );
