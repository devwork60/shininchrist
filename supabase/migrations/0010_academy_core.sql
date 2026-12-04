-- Milestone 2 (Academy and Teacher Management): core tables.   *** DRAFT FOR REVIEW. NOT APPLIED. ***
--
-- Additive only: creates new enums, tables, indexes, triggers, functions and policies. It does NOT drop, rename or
-- change anything that exists, and it does NOT touch site_content (the live course JSON stays the source of truth
-- until a later, separately approved backfill + switch-over step). Nothing here reads or writes existing rows.
--
-- NOT in this file (deliberately):
--   * the 'teacher_application' value for submission_type. ALTER TYPE ... ADD VALUE needs its own migration (as 0008
--     did), so it will be 0011.
--   * storage bucket limits / policies for the 'submissions' bucket (CV uploads). Separate migration.
--   * backfill of academy_courses / academy_lessons from site_content.academy_courses.
--
-- SECURITY MODEL (read this first)
--   * The website connects to Postgres as the `postgres` role, which has BYPASSRLS. RLS therefore does NOT protect
--     anything the server does; the server's own role checks (admin / assigned teacher / active learner) remain the
--     real gate. RLS + revoked grants protect the other door: the Supabase REST/Realtime API used with the public
--     (anon) key or a member's own login token.
--   * Supabase grants anon and authenticated full table privileges by default. Here every new table gets
--     RLS enabled in this same migration, ALL privileges REVOKED from anon, and write privileges REVOKED from
--     authenticated. Only SELECT policies exist, only `to authenticated`, and none is broad:
--     visitors (anon) can read nothing; there are no write policies for anyone; every write goes through server code.
--   * Database triggers enforce the workflow rules below even if some future server code forgets to.
--   * Every function pins search_path to public, pg_temp. Trigger functions and academy_approve_revision are executable
--     by nobody except their owner (postgres, i.e. the server): public, anon, authenticated and service_role are revoked.
--
-- DELETE POLICY: history is protected. Foreign keys from enrolments, live classes and lesson revisions to courses, and
-- from revisions and progress to lessons, are ON DELETE RESTRICT: a course or lesson that has that history cannot be
-- deleted by accident. Rows that are plain children (course-teacher assignments, attendance, a member's own rows when
-- the account is erased) still cascade.
--
-- To undo (only while the tables are still empty): drop the functions and tables created below in reverse order, then the types.

begin;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type academy_course_status      as enum ('published', 'coming_soon', 'draft');
create type academy_enrollment_status  as enum ('pending', 'active', 'rejected', 'withdrawn');
create type academy_revision_status    as enum ('pending', 'approved', 'rejected', 'withdrawn');
create type academy_live_status        as enum ('scheduled', 'cancelled', 'completed');
create type academy_attendance_status  as enum ('present', 'late', 'absent', 'excused');

-- ---------------------------------------------------------------------------
-- academy_courses
-- id is the existing course slug (e.g. 'course-mvzc4f20jaj', 'e2e-open') so URLs and assignment submissions
-- (form_submissions.data->>'courseId') keep working. Length allows the "-n" suffix the editor can append.
-- resources and assignments stay JSON on purpose (agreed): their ids are referenced by submissions, which are not
-- tied to courses by a foreign key.
-- ---------------------------------------------------------------------------
create table academy_courses (
  id          text primary key check (id ~ '^[a-z0-9-]+$' and char_length(id) between 1 and 120),
  title       text not null check (char_length(title) between 1 and 100),
  field       text not null,
  summary     text not null default '' check (char_length(summary) <= 300),
  description text not null default '' check (char_length(description) <= 8000),
  image       text not null default '',
  image_alt   text not null default '' check (char_length(image_alt) <= 160),
  level       text not null default '' check (char_length(level) <= 60),
  duration    text not null default '' check (char_length(duration) <= 60),
  status      academy_course_status not null default 'draft',
  position    integer not null default 0,
  resources   jsonb not null default '[]'::jsonb check (jsonb_typeof(resources) = 'array'),
  assignments jsonb not null default '[]'::jsonb check (jsonb_typeof(assignments) = 'array'),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index academy_courses_status_position on academy_courses (status, position);
create trigger academy_courses_updated before update on academy_courses for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- academy_lessons
-- Lesson ids are unique only WITHIN a course (as in the JSON), so the primary key is (course_id, id).
-- CORRECTION 1: the explicit UNIQUE (id, course_id) below is the key that revisions and progress point at with
-- composite foreign keys, so a row there can never reference a lesson that belongs to a different course.
-- Teachers never write here: only admin-approved revisions (academy_approve_revision) or admin server code do.
-- content_version is the "version stamp" used for the stale-revision check. It starts at 1 and goes up by one ONLY when
-- the lesson's title, summary, content or video link actually change (trigger below). Reordering (position) or any other
-- change does not move it, so reordering a course never makes teachers' pending revisions stale.
-- ---------------------------------------------------------------------------
create table academy_lessons (
  id              text not null check (id ~ '^[a-z0-9-]+$' and char_length(id) between 1 and 120),
  course_id       text not null references academy_courses (id) on delete cascade,
  title           text not null check (char_length(title) between 1 and 120),
  summary         text not null default '' check (char_length(summary) <= 300),
  content         text not null default '' check (char_length(content) <= 20000),
  video_url       text not null default '',
  position        integer not null default 0,
  content_version integer not null default 1 check (content_version >= 1),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (course_id, id),
  constraint academy_lessons_id_course_key unique (id, course_id)
);
create index academy_lessons_course_position on academy_lessons (course_id, position);
create trigger academy_lessons_updated before update on academy_lessons for each row execute function set_updated_at();

-- content_version is maintained by the database only: whatever a writer supplies is overwritten.
create or replace function academy_lesson_version_bump() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.content_version := 1;
  elsif new.title     is distinct from old.title
     or new.summary   is distinct from old.summary
     or new.content   is distinct from old.content
     or new.video_url is distinct from old.video_url then
    new.content_version := old.content_version + 1;
  else
    new.content_version := old.content_version;            -- position-only (or no) change: version unchanged
  end if;
  return new;
end $$;
create trigger academy_lessons_version before insert or update on academy_lessons
  for each row execute function academy_lesson_version_bump();

-- ---------------------------------------------------------------------------
-- academy_course_teachers: which approved teachers are assigned to which course.
-- The primary key prevents the same teacher being assigned twice to one course.
-- A trigger requires the person to hold the 'teacher' role (given by an admin after approving an application).
-- ---------------------------------------------------------------------------
create table academy_course_teachers (
  course_id   text not null references academy_courses (id) on delete cascade,
  teacher_id  uuid not null references auth.users (id) on delete cascade,
  assigned_by uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (course_id, teacher_id)
);
create index academy_course_teachers_teacher on academy_course_teachers (teacher_id);

create or replace function academy_check_teacher_role() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from user_roles where user_id = new.teacher_id and role = 'teacher') then
    raise exception 'academy: user % does not hold the teacher role', new.teacher_id using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger academy_course_teachers_role before insert on academy_course_teachers
  for each row execute function academy_check_teacher_role();

-- ---------------------------------------------------------------------------
-- academy_teacher_profiles: the minimal, admin-controlled public profile. Teacher APPLICATIONS are not stored here
-- (they reuse form_submissions in a later migration), so nothing private from an application lives in this table.
-- `is_public` (shown on the Teachers page) can only be true with a recorded consent, so a photo/bio is never published
-- by accident. Only admin server code sets `is_public`.
-- ---------------------------------------------------------------------------
create table academy_teacher_profiles (
  user_id           uuid primary key references auth.users (id) on delete cascade,
  display_name      text not null check (char_length(display_name) between 1 and 100),
  headline          text not null default '' check (char_length(headline) <= 160),
  bio               text not null default '' check (char_length(bio) <= 2000),
  photo_path        text,
  is_public         boolean not null default false,
  public_consent_at timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint academy_teacher_public_needs_consent check (not is_public or public_consent_at is not null)
);
create trigger academy_teacher_profiles_updated before update on academy_teacher_profiles for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- academy_lesson_revisions: a teacher's proposed change to a lesson, or a proposed NEW lesson.
--   lesson_id NULL            => proposes a new lesson (an id is assigned on approval); base_content_version is NULL.
--   lesson_id set             => proposes an edit; base_content_version (>= 1) is the lesson's content_version when the
--                                teacher began. If the lesson's content has changed since, the revision is stale.
-- CORRECTION 1: (lesson_id, course_id) is a COMPOSITE foreign key to academy_lessons(id, course_id), so the revision's
-- course must be the lesson's own course. With lesson_id NULL (MATCH SIMPLE) the composite key is skipped and the
-- separate course_id key still applies.
-- Both keys are ON DELETE RESTRICT: a lesson or course with revision history cannot be deleted.
-- Workflow rules enforced by triggers below:
--   * created as 'pending' only, by a person who holds the teacher role AND is assigned to that course; an edit must be
--     based on the lesson's current version;
--   * one pending revision per lesson (partial unique index);
--   * approval needs an admin reviewer who is NOT the author, a teacher who still holds the role and the assignment,
--     and fails if the live lesson's content changed since the revision began (stale check);
--   * a decided revision (approved / rejected / withdrawn) can never be changed again.
-- The published lesson stays untouched while a revision is pending.
-- ---------------------------------------------------------------------------
create table academy_lesson_revisions (
  id                   uuid primary key default gen_random_uuid(),
  course_id            text not null references academy_courses (id) on delete restrict,
  lesson_id            text,
  teacher_id           uuid references auth.users (id) on delete set null,
  title                text not null check (char_length(title) between 1 and 120),
  summary              text not null default '' check (char_length(summary) <= 300),
  content              text not null default '' check (char_length(content) <= 20000),
  video_url            text not null default '',
  position             integer,
  base_content_version integer,
  status               academy_revision_status not null default 'pending',
  reviewed_by          uuid references auth.users (id) on delete set null,
  reviewed_at          timestamptz,
  review_note          text check (char_length(review_note) <= 2000),
  published_lesson_id  text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint academy_revisions_lesson_fk
    foreign key (lesson_id, course_id) references academy_lessons (id, course_id) on delete restrict,
  -- new-lesson proposal: no base version; edit of an existing lesson: a base version >= 1.
  constraint academy_revisions_base_matches_kind check (
    (lesson_id is null and base_content_version is null)
    or (lesson_id is not null and base_content_version >= 1)
  ),
  constraint academy_revisions_decision_has_time check (status = 'pending' or status = 'withdrawn' or reviewed_at is not null)
);
-- At most one open revision per existing lesson, so two teachers cannot overwrite each other.
create unique index academy_revisions_one_pending_per_lesson
  on academy_lesson_revisions (course_id, lesson_id)
  where status = 'pending' and lesson_id is not null;
create index academy_revisions_status_created on academy_lesson_revisions (status, created_at);
create index academy_revisions_teacher on academy_lesson_revisions (teacher_id);
create trigger academy_lesson_revisions_updated before update on academy_lesson_revisions for each row execute function set_updated_at();

create or replace function academy_revision_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  live_version integer;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'academy: a revision must be created as pending' using errcode = 'check_violation';
    end if;
    -- The author must hold the teacher role AND be assigned to this course right now.
    if new.teacher_id is null
       or not exists (select 1 from user_roles where user_id = new.teacher_id and role = 'teacher') then
      raise exception 'academy: revisions can only come from a user who holds the teacher role' using errcode = 'check_violation';
    end if;
    if not exists (select 1 from academy_course_teachers where course_id = new.course_id and teacher_id = new.teacher_id) then
      raise exception 'academy: revisions can only come from a teacher assigned to the course' using errcode = 'check_violation';
    end if;
    if new.lesson_id is not null then
      select content_version into live_version from academy_lessons where course_id = new.course_id and id = new.lesson_id;
      if live_version is distinct from new.base_content_version then
        raise exception 'academy: the lesson changed since this revision was started (stale revision)' using errcode = 'serialization_failure';
      end if;
    end if;
    return new;
  end if;

  -- UPDATE
  if old.status <> 'pending' then
    raise exception 'academy: a decided revision cannot be changed' using errcode = 'check_violation';
  end if;
  if new.course_id <> old.course_id or new.lesson_id is distinct from old.lesson_id
     or new.teacher_id is distinct from old.teacher_id
     or new.base_content_version is distinct from old.base_content_version then
    raise exception 'academy: a revision cannot be moved to another course, lesson or teacher' using errcode = 'check_violation';
  end if;

  if new.status = 'approved' then
    -- Admin approval is required before anything is published, and nobody approves their own revision.
    if new.reviewed_by is null
       or not exists (select 1 from user_roles where user_id = new.reviewed_by and role in ('admin', 'super_admin')) then
      raise exception 'academy: only an admin can approve a revision' using errcode = 'insufficient_privilege';
    end if;
    if new.teacher_id is null or new.reviewed_by = new.teacher_id then
      raise exception 'academy: an admin cannot approve their own revision' using errcode = 'insufficient_privilege';
    end if;
    -- The author must still hold the teacher role and the course assignment.
    if not exists (select 1 from user_roles where user_id = new.teacher_id and role = 'teacher')
       or not exists (select 1 from academy_course_teachers where course_id = new.course_id and teacher_id = new.teacher_id) then
      raise exception 'academy: the author no longer holds the teacher role or the course assignment' using errcode = 'check_violation';
    end if;
    new.reviewed_at := coalesce(new.reviewed_at, now());
    if new.lesson_id is not null then
      -- Stale check: the live lesson's content must be exactly the version the teacher started from.
      select content_version into live_version from academy_lessons
       where course_id = new.course_id and id = new.lesson_id for update;
      if live_version is distinct from new.base_content_version then
        raise exception 'academy: the lesson changed since this revision was started (stale revision)' using errcode = 'serialization_failure';
      end if;
    end if;
  elsif new.status = 'rejected' then
    if new.reviewed_by is null
       or not exists (select 1 from user_roles where user_id = new.reviewed_by and role in ('admin', 'super_admin')) then
      raise exception 'academy: only an admin can reject a revision' using errcode = 'insufficient_privilege';
    end if;
    new.reviewed_at := coalesce(new.reviewed_at, now());
  end if;
  return new;
end $$;
create trigger academy_lesson_revisions_guard before insert or update on academy_lesson_revisions
  for each row execute function academy_revision_guard();

-- Approve a revision and publish it, atomically. Called by admin server code only (see grants at the end).
-- p_admin_id must be the id of the signed-in admin making the request (the server passes its verified session user).
-- The revision is marked approved FIRST so the trigger's stale check sees the unchanged live lesson, then the lesson is written.
create or replace function academy_approve_revision(p_revision_id uuid, p_admin_id uuid, p_note text default null)
returns academy_lesson_revisions
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r          academy_lesson_revisions;
  new_id     text;
  next_pos   integer;
begin
  select * into r from academy_lesson_revisions where id = p_revision_id for update;
  if not found then
    raise exception 'academy: revision not found' using errcode = 'no_data_found';
  end if;
  if r.status <> 'pending' then
    raise exception 'academy: this revision has already been decided' using errcode = 'check_violation';
  end if;

  -- Independent authorization checks (the guard trigger repeats them on the UPDATE below).
  if p_admin_id is null
     or not exists (select 1 from user_roles where user_id = p_admin_id and role in ('admin', 'super_admin')) then
    raise exception 'academy: only an admin can approve a revision' using errcode = 'insufficient_privilege';
  end if;
  if r.teacher_id is null or p_admin_id = r.teacher_id then
    raise exception 'academy: an admin cannot approve their own revision' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from user_roles where user_id = r.teacher_id and role = 'teacher') then
    raise exception 'academy: the author no longer holds the teacher role' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from academy_course_teachers where course_id = r.course_id and teacher_id = r.teacher_id) then
    raise exception 'academy: the author is no longer assigned to this course' using errcode = 'check_violation';
  end if;

  new_id := coalesce(r.lesson_id, 'lesson-' || substr(replace(r.id::text, '-', ''), 1, 10));

  update academy_lesson_revisions
     set status = 'approved', reviewed_by = p_admin_id, reviewed_at = now(), review_note = p_note, published_lesson_id = new_id
   where id = r.id
   returning * into r;                                  -- trigger: admin check + stale check (content_version)

  if r.lesson_id is not null then
    update academy_lessons                              -- trigger bumps content_version if the content really changed
       set title = r.title, summary = r.summary, content = r.content, video_url = r.video_url,
           position = coalesce(r.position, position)
     where course_id = r.course_id and id = r.lesson_id;
  else
    select coalesce(max(position), 0) + 1 into next_pos from academy_lessons where course_id = r.course_id;
    insert into academy_lessons (id, course_id, title, summary, content, video_url, position)
    values (new_id, r.course_id, r.title, r.summary, r.content, r.video_url, coalesce(r.position, next_pos));
  end if;

  insert into audit_log (actor_id, action, target, details)
  values (p_admin_id, 'academy.revision_approve', 'academy_lesson_revisions:' || r.id,
          jsonb_build_object('courseId', r.course_id, 'lessonId', new_id, 'teacherId', r.teacher_id));
  return r;
end $$;

-- ---------------------------------------------------------------------------
-- academy_enrollments: a member's request to join a course. Admin approval is required ('active').
-- One row per (course, member): the unique constraint prevents duplicate enrolment.
-- Allowed status changes (enforced by the trigger below):
--   pending  -> active | rejected      admin only
--   active   -> rejected               admin removes a learner (records decided_by / decided_at / decision_note)
--   pending | active -> withdrawn      the member (or an admin) withdraws
--   rejected | withdrawn -> pending    RE-REQUEST (below)
-- CORRECTION 2 (re-request): a rejected or withdrawn member asks again on the SAME row. The trigger, before the row
-- changes, writes the previous decision to audit_log, then resets the row to 'pending', bumps request_count, stamps a
-- new requested_at and clears the old decision. Attendance and progress rows are never touched or deleted; their
-- policies simply hide them unless the enrolment is 'active'. request_count and requested_at cannot be edited except
-- by a re-request.
-- UNIQUE (id, course_id) exists so attendance and progress can reference an enrolment together with its course.
-- The link to the course is ON DELETE RESTRICT: a course with enrolments cannot be deleted.
-- ---------------------------------------------------------------------------
create table academy_enrollments (
  id            uuid primary key default gen_random_uuid(),
  course_id     text not null references academy_courses (id) on delete restrict,
  user_id       uuid not null references auth.users (id) on delete cascade,
  status        academy_enrollment_status not null default 'pending',
  request_count integer not null default 1 check (request_count >= 1),
  requested_at  timestamptz not null default now(),
  decided_by    uuid references auth.users (id) on delete set null,
  decided_at    timestamptz,
  decision_note text check (char_length(decision_note) <= 2000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint academy_enrollments_one_per_member unique (course_id, user_id),
  constraint academy_enrollments_id_course_key unique (id, course_id)
);
create index academy_enrollments_user on academy_enrollments (user_id);
create index academy_enrollments_course_status on academy_enrollments (course_id, status);
create trigger academy_enrollments_updated before update on academy_enrollments for each row execute function set_updated_at();

create or replace function academy_enrollment_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  is_rerequest boolean;
begin
  -- Only an ACTIVE member may request, and only for a published course (same rule the site applies to lessons).
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'academy: an enrolment request starts as pending' using errcode = 'check_violation';
    end if;
    if not exists (select 1 from memberships where user_id = new.user_id and status = 'active') then
      raise exception 'academy: only active members can request enrolment' using errcode = 'insufficient_privilege';
    end if;
    if not exists (select 1 from academy_courses where id = new.course_id and status = 'published') then
      raise exception 'academy: this course is not open for enrolment' using errcode = 'check_violation';
    end if;
    return new;
  end if;

  -- UPDATE: identity of the row never changes.
  if new.course_id <> old.course_id or new.user_id <> old.user_id then
    raise exception 'academy: an enrolment cannot be moved to another course or member' using errcode = 'check_violation';
  end if;

  is_rerequest := old.status in ('rejected', 'withdrawn') and new.status = 'pending';

  -- The request counter and request time move only through a re-request (set below), never by direct edit.
  if not is_rerequest and (new.request_count <> old.request_count or new.requested_at <> old.requested_at) then
    raise exception 'academy: request_count and requested_at cannot be edited' using errcode = 'check_violation';
  end if;

  if new.status = old.status then
    return new;                                         -- note edits etc.
  end if;

  if is_rerequest then
    -- Re-request: keep history, reset the same row.
    if not exists (select 1 from memberships where user_id = old.user_id and status = 'active') then
      raise exception 'academy: only active members can request enrolment' using errcode = 'insufficient_privilege';
    end if;
    if not exists (select 1 from academy_courses where id = old.course_id and status = 'published') then
      raise exception 'academy: this course is not open for enrolment' using errcode = 'check_violation';
    end if;
    insert into audit_log (actor_id, action, target, details)
    values (old.user_id, 'academy.enrollment_rerequest', 'academy_enrollments:' || old.id,
            jsonb_build_object('courseId', old.course_id, 'previousStatus', old.status,
                               'previousRequestedAt', old.requested_at, 'previousDecidedBy', old.decided_by,
                               'previousDecidedAt', old.decided_at, 'previousNote', old.decision_note,
                               'requestCount', old.request_count));
    new.request_count := old.request_count + 1;
    new.requested_at  := now();
    new.decided_by    := null;
    new.decided_at    := null;
    new.decision_note := null;
    return new;
  end if;

  -- Admin decisions: approve / reject a request, or remove (reject) an active learner.
  if (old.status = 'pending' and new.status in ('active', 'rejected'))
     or (old.status = 'active' and new.status = 'rejected') then
    if new.decided_by is null
       or not exists (select 1 from user_roles where user_id = new.decided_by and role in ('admin', 'super_admin')) then
      raise exception 'academy: only an admin can approve, reject or remove an enrolment' using errcode = 'insufficient_privilege';
    end if;
    new.decided_at := now();                            -- always stamp the new decision time
    return new;
  end if;

  if old.status in ('pending', 'active') and new.status = 'withdrawn' then
    new.decided_at := now();
    return new;
  end if;

  raise exception 'academy: enrolment cannot change from % to %', old.status, new.status using errcode = 'check_violation';
end $$;
create trigger academy_enrollments_guard before insert or update on academy_enrollments
  for each row execute function academy_enrollment_guard();

-- ---------------------------------------------------------------------------
-- academy_live_classes: scheduled by ADMINS only. join_url is private (never exposed publicly; see policies).
-- UNIQUE (id, course_id) lets attendance prove the class and the enrolment belong to the same course.
-- The link to the course is ON DELETE RESTRICT: a course with scheduled classes cannot be deleted.
-- ---------------------------------------------------------------------------
create table academy_live_classes (
  id          uuid primary key default gen_random_uuid(),
  course_id   text not null references academy_courses (id) on delete restrict,
  title       text not null check (char_length(title) between 1 and 150),
  description text not null default '' check (char_length(description) <= 2000),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  provider    text not null default '',
  join_url    text not null default '',
  recording_url text not null default '',
  status      academy_live_status not null default 'scheduled',
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint academy_live_classes_time_order check (ends_at > starts_at),
  constraint academy_live_classes_id_course_key unique (id, course_id)
);
create index academy_live_classes_course_start on academy_live_classes (course_id, starts_at);
create trigger academy_live_classes_updated before update on academy_live_classes for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- academy_attendance: marked by admins only. Composite keys guarantee the class and the enrolment share a course.
-- One mark per class per enrolment. Rows survive a re-request (history is kept) but are hidden unless 'active'.
-- ---------------------------------------------------------------------------
create table academy_attendance (
  live_class_id uuid not null,
  enrollment_id uuid not null,
  course_id     text not null,
  status        academy_attendance_status not null,
  marked_by     uuid references auth.users (id) on delete set null,
  marked_at     timestamptz not null default now(),
  note          text check (char_length(note) <= 500),
  primary key (live_class_id, enrollment_id),
  foreign key (live_class_id, course_id) references academy_live_classes (id, course_id) on delete cascade,
  foreign key (enrollment_id, course_id) references academy_enrollments (id, course_id) on delete cascade
);
create index academy_attendance_enrollment on academy_attendance (enrollment_id);

-- ---------------------------------------------------------------------------
-- academy_lesson_progress: a learner marks a lesson complete.
-- CORRECTION 1: (lesson_id, course_id) is a composite foreign key to academy_lessons(id, course_id), and
-- (enrollment_id, course_id) to academy_enrollments(id, course_id), so progress can never point at a lesson from
-- another course, nor mix an enrolment with a foreign course's lesson.
-- The link to the lesson is ON DELETE RESTRICT: a lesson that has learner progress cannot be deleted.
-- ---------------------------------------------------------------------------
create table academy_lesson_progress (
  enrollment_id uuid not null,
  lesson_id     text not null,
  course_id     text not null,
  completed_at  timestamptz not null default now(),
  primary key (enrollment_id, lesson_id),
  foreign key (lesson_id, course_id) references academy_lessons (id, course_id) on delete restrict,
  foreign key (enrollment_id, course_id) references academy_enrollments (id, course_id) on delete cascade
);
create index academy_lesson_progress_course on academy_lesson_progress (course_id, lesson_id);

-- ---------------------------------------------------------------------------
-- Row Level Security: enabled on EVERY new table in this same migration.
-- ---------------------------------------------------------------------------
alter table academy_courses           enable row level security;
alter table academy_lessons           enable row level security;
alter table academy_lesson_revisions  enable row level security;
alter table academy_course_teachers   enable row level security;
alter table academy_teacher_profiles  enable row level security;
alter table academy_enrollments       enable row level security;
alter table academy_live_classes      enable row level security;
alter table academy_attendance        enable row level security;
alter table academy_lesson_progress   enable row level security;

-- Grants: Supabase hands anon/authenticated everything by default. Take it back. The server (postgres) is unaffected.
revoke all on academy_courses, academy_lessons, academy_lesson_revisions, academy_course_teachers,
              academy_teacher_profiles, academy_enrollments, academy_live_classes, academy_attendance,
              academy_lesson_progress
  from anon, authenticated;
grant select on academy_courses, academy_lessons, academy_lesson_revisions, academy_course_teachers,
                academy_teacher_profiles, academy_enrollments, academy_live_classes, academy_attendance,
                academy_lesson_progress
  to authenticated;

-- Small helpers: is the signed-in user an approved learner of this course, or an assigned teacher of it?
create or replace function academy_is_active_learner(p_course text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from academy_enrollments
                 where course_id = p_course and user_id = auth.uid() and status = 'active');
$$;
create or replace function academy_is_course_teacher(p_course text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from academy_course_teachers where course_id = p_course and teacher_id = auth.uid());
$$;

-- SELECT policies only (no insert/update/delete policy exists for anyone). All use `to authenticated`: no anon access.
-- Catalogue: admins, assigned teachers, and active members. Ordinary members see PUBLISHED courses only;
-- coming_soon and draft courses (including their resources/assignments JSON) are visible only to admins and assigned teachers.
create policy academy_courses_select on academy_courses for select to authenticated
  using (is_admin() or academy_is_course_teacher(id) or (is_active_member() and status = 'published'));

-- Lesson text: admins, assigned teachers (to propose revisions), and active members of PUBLISHED courses.
create policy academy_lessons_select on academy_lessons for select to authenticated
  using (is_admin() or academy_is_course_teacher(course_id)
         or (is_active_member() and exists (select 1 from academy_courses c where c.id = course_id and c.status = 'published')));

-- Revisions: the author and admins only.
create policy academy_revisions_select on academy_lesson_revisions for select to authenticated
  using (is_admin() or teacher_id = auth.uid());

-- Teacher assignments: the teacher themself and admins.
create policy academy_course_teachers_select on academy_course_teachers for select to authenticated
  using (is_admin() or teacher_id = auth.uid());

-- Teacher profiles: own row and admins. The PUBLIC Teachers page reads only `is_public = true` rows through the server,
-- not through this API, so no anonymous policy is created.
create policy academy_teacher_profiles_select on academy_teacher_profiles for select to authenticated
  using (is_admin() or user_id = auth.uid());

-- Enrolments: a member sees only their own row; admins see all. Teachers do NOT get learner records from the API.
create policy academy_enrollments_select on academy_enrollments for select to authenticated
  using (is_admin() or user_id = auth.uid());

-- Live classes (including the private join link): admins, assigned teachers, and APPROVED learners of that course
-- who are also still ACTIVE MEMBERS (a suspended member loses the link even if the enrolment row is still active).
create policy academy_live_classes_select on academy_live_classes for select to authenticated
  using (is_admin() or academy_is_course_teacher(course_id)
         or (academy_is_active_learner(course_id) and is_active_member()));

-- Attendance and progress: own rows, and only while the enrolment is 'active' (history is hidden, not deleted, after a
-- withdrawal / rejection); admins see all.
create policy academy_attendance_select on academy_attendance for select to authenticated
  using (is_admin() or exists (select 1 from academy_enrollments e
                               where e.id = enrollment_id and e.user_id = auth.uid() and e.status = 'active'));
create policy academy_lesson_progress_select on academy_lesson_progress for select to authenticated
  using (is_admin() or exists (select 1 from academy_enrollments e
                               where e.id = enrollment_id and e.user_id = auth.uid() and e.status = 'active'));

-- ---------------------------------------------------------------------------
-- Function privileges: the trigger functions and academy_approve_revision are for the database / the server only.
-- (Functions are executable by PUBLIC by default, and Supabase also grants anon / authenticated / service_role.
-- Remove all of it. postgres, the owner and the role the website connects as, keeps access.)
-- The two policy helpers are read-only and must stay callable by authenticated users for the policies to evaluate.
-- ---------------------------------------------------------------------------
revoke all on function academy_lesson_version_bump()                from public, anon, authenticated, service_role;
revoke all on function academy_check_teacher_role()                 from public, anon, authenticated, service_role;
revoke all on function academy_revision_guard()                     from public, anon, authenticated, service_role;
revoke all on function academy_enrollment_guard()                   from public, anon, authenticated, service_role;
revoke all on function academy_approve_revision(uuid, uuid, text)   from public, anon, authenticated, service_role;
revoke all on function academy_is_active_learner(text)              from public, anon;
revoke all on function academy_is_course_teacher(text)              from public, anon;
grant execute on function academy_is_active_learner(text), academy_is_course_teacher(text) to authenticated;

commit;
