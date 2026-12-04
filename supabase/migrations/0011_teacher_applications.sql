-- Milestone 2: teacher applications arrive in the same inbox as other form submissions.
--
-- 1. A new submission type. Like 0008, this statement stands alone: PostgreSQL does not let a new enum value be USED in
--    the transaction that adds it, so nothing below refers to 'teacher_application'.
--    Enum values cannot be removed later. The generic /api/forms/submit route must refuse this type (as it does for
--    'assignment'): teacher applications are created only by their own server route, which checks the signed-in user.
-- 2. An index so "does this person already have an open application?" and "this person's applications, newest first"
--    stay fast: (type, user_id, created_at desc). Existing rows and types are untouched.
--
-- Not added here (the table already has what the first version needs): form_submissions keeps status, user_id,
-- file_paths (private storage paths) and admin_notes. It has no reviewed_by / reviewed_at columns; the reviewing admin
-- and time are recorded in audit_log instead.
alter type public.submission_type add value if not exists 'teacher_application';

create index if not exists form_submissions_type_user_created_idx
  on public.form_submissions (type, user_id, created_at desc);
