-- Milestone 2: close three read leaks on Supabase's DIRECT database API (PostgREST, used with the public key or a member's
-- own login token). The website itself connects as `postgres` (which bypasses these rules) and is not affected.
--
-- 1. form_submissions.admin_notes: a signed-in person could read their OWN submission row in full, including the
--    admins' internal notes (now used for teacher applications).
-- 2. academy_lesson_revisions.reviewed_by: a revision's author could read which admin reviewed it.
-- 3. academy_live_classes: teachers and learners could read cancelled and finished classes, including their meeting link.
--
-- HOW (important): PostgreSQL ignores a column-level REVOKE while the role still holds SELECT on the whole table, and
-- Supabase grants whole-table SELECT by default. So for 1 and 2 the table-level SELECT is revoked and SELECT is granted
-- again on every column EXCEPT the private one. Row rules (RLS policies) are unchanged. INSERT/UPDATE/DELETE grants are
-- unchanged. postgres and service_role keep full access.
-- NOTE for later migrations: a column ADDED to either table is not readable by anon/authenticated until it is granted.
--
-- To undo: grant select on public.form_submissions to anon, authenticated;
--          grant select on public.academy_lesson_revisions to authenticated;
--          alter policy academy_live_classes_select on public.academy_live_classes using (<the 0010 condition>);

begin;

-- 1. form_submissions: every column except admin_notes. (anon is included for consistency: its row rule already
--    returns no rows, so nothing changes for visitors.)
revoke select on public.form_submissions from anon, authenticated;
grant select (id, reference, type, status, user_id, name, email, data, file_paths, created_at, updated_at)
  on public.form_submissions to anon, authenticated;

-- 2. academy_lesson_revisions: every column except reviewed_by (anon already has no access since 0010).
revoke select on public.academy_lesson_revisions from authenticated;
grant select (id, course_id, lesson_id, teacher_id, title, summary, content, video_url, position, base_content_version,
              status, reviewed_at, review_note, published_lesson_id, created_at, updated_at)
  on public.academy_lesson_revisions to authenticated;

-- 3. Live classes: admins still read every class; assigned teachers and active learners (with an active membership)
--    only see classes that are scheduled and have not ended yet.
alter policy academy_live_classes_select on public.academy_live_classes
  using (
    is_admin()
    or (
      status = 'scheduled'
      and ends_at > now()
      and (academy_is_course_teacher(course_id) or (academy_is_active_learner(course_id) and is_active_member()))
    )
  );

commit;
