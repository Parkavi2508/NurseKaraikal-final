-- Migration: Pre-Phase-1 Base Tables Initialization for NurseSafe-Karaikal
-- Date: 2026-12-03
-- Safe & non-destructive: creates base clinical_sessions and student_feedback tables
-- only if missing, enables RLS (deny-by-default), and leaves user_id, submission_nonce,
-- and strict RLS policies to 20261203_phase1_security_audit.sql.

CREATE TABLE IF NOT EXISTS public.clinical_sessions (
    id TEXT PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    session_data JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_clinical_sessions_created_at
    ON public.clinical_sessions (created_at DESC);

ALTER TABLE public.clinical_sessions ENABLE ROW LEVEL SECURITY;


CREATE TABLE IF NOT EXISTS public.student_feedback (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    category TEXT NOT NULL CHECK (
        category IN (
            'Overall Experience',
            'Learning Materials',
            'Clinical Modules',
            'Quiz and Assessments',
            'Website Design',
            'Technical Issues'
        )
    ),
    comments TEXT NOT NULL CHECK (char_length(comments) BETWEEN 1 AND 2000),
    recommendation TEXT NOT NULL DEFAULT 'Yes' CHECK (recommendation IN ('Yes', 'No', 'Maybe')),
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Reviewed')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    feedback_data JSONB
);

CREATE INDEX IF NOT EXISTS idx_student_feedback_created_at
    ON public.student_feedback (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_student_feedback_status
    ON public.student_feedback (status);

ALTER TABLE public.student_feedback ENABLE ROW LEVEL SECURITY;
