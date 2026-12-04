/*
 * Milestone 2 (Academy) TEST DATA seeder, with a matching clean-up. Safe to run again.
 *
 * The site signs in with Google only, so this works with REAL Google accounts: every person named below must have
 * signed in to the site once (so they exist in auth.users). Nothing is emailed by this script.
 *
 *   Preview only (default: runs everything, then rolls it back, changes NOTHING):
 *     node supabase/seed/milestone2-seed.mjs seed --teacher teacher@gmail.com --learner learner@gmail.com --enrolled enrolled@gmail.com
 *   Really create the data:   add  --apply
 *   Remove ALL of it again:   node supabase/seed/milestone2-seed.mjs clean --apply
 *
 *   --teacher  gets the teacher role, is assigned to the test course, and has two lesson submissions waiting for review
 *   --learner  is an active member with a PENDING enrollment request (for testing admin approve / reject)
 *   --enrolled is an active member with an ACTIVE enrollment (for testing the learner dashboard, live class, progress)
 *   Each flag is optional. Use three different accounts. An admin account is needed too (you already have two).
 *
 * What it creates: ONE course "[TEST] Academy Walkthrough" (id zz-m2-test, PUBLISHED so enrollment can be tested, which
 * means visitors can see it on the live site until you run `clean`), two lessons, and one live class tomorrow with a
 * placeholder link. Uses DIRECT_URL from .env.local and refuses to run against any other Supabase project.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const here = path.dirname(fileURLToPath(import.meta.url));

const EXPECTED_REF = "vnjduymsglsgbknbzfeg";
const COURSE = "zz-m2-test";
const ACTION = "seed.milestone2";

const args = process.argv.slice(2);
const mode = args[0];
const flag = (name) => { const i = args.indexOf("--" + name); return i >= 0 ? String(args[i + 1] ?? "").trim().toLowerCase() : ""; };
const apply = args.includes("--apply");
if (!["seed", "clean"].includes(mode)) { console.log("Usage: node supabase/seed/milestone2-seed.mjs seed|clean [--teacher e] [--learner e] [--enrolled e] [--apply]"); process.exit(1); }

const env = {};
const envFile = path.join(here, "..", "..", ".env.local");
for (const l of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
const red = (s) => String(s).replace(/postgres(ql)?:\/\/\S+/g, "[redacted]");

(async () => {
  // Refuse to touch any other project. Only true/false is printed, never the address.
  let userRef = "";
  try { userRef = decodeURIComponent(new URL(env.DIRECT_URL).username).split(".").pop(); } catch {}
  if (userRef !== EXPECTED_REF) { console.log("STOP: DIRECT_URL does not point at the expected Supabase project. Nothing was done."); process.exit(1); }

  const c = new Client({ connectionString: env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const q = async (s, p) => (await c.query(s, p)).rows;
  console.log(`Mode: ${mode.toUpperCase()} | ${apply ? "APPLY (changes will be saved)" : "PREVIEW (everything is rolled back)"}\n`);

  try {
    await c.query("begin");

    if (mode === "seed") {
      const who = { teacher: flag("teacher"), learner: flag("learner"), enrolled: flag("enrolled") };
      const given = Object.entries(who).filter(([, e]) => e);
      if (given.length === 0) throw new Error("Give at least one account: --teacher, --learner or --enrolled.");
      if (new Set(given.map(([, e]) => e)).size !== given.length) throw new Error("Use a different account for each role.");

      const people = {};
      for (const [role, email] of given) {
        const r = await q("select id from auth.users where lower(email) = $1", [email]);
        if (r.length === 0) throw new Error(`No account for ${email}. They must sign in to the site with Google once first.`);
        people[role] = r[0].id;
      }
      const admin = (await q("select user_id from user_roles where role in ('admin','super_admin') order by user_id limit 1"))[0];
      if (!admin) throw new Error("No admin account exists.");

      // Course + lessons (re-running refreshes them).
      await q(`insert into academy_courses (id, title, field, summary, description, level, duration, status, position)
               values ($1, '[TEST] Academy Walkthrough', 'life', 'A test course for checking the Academy workflows.',
                       'This course exists only for testing. It will be removed.', 'Beginner', '1 week', 'published', 998)
               on conflict (id) do update set status = 'published'`, [COURSE]);
      for (const [i, t] of [["m2-lesson-1", "Test lesson one"], ["m2-lesson-2", "Test lesson two"]].entries())
        await q(`insert into academy_lessons (id, course_id, title, summary, content, position)
                 values ($1, $2, $3, 'A short test lesson.', 'Original lesson text for testing.', $4) on conflict do nothing`, [t[0], COURSE, t[1], i]);
      console.log(`course ${COURSE}: published, 2 lessons`);

      const undo = { memberships: [], grantedTeacher: null };

      // Active membership for learners (status only; no Member ID is issued, so the ID counter is untouched).
      for (const role of ["learner", "enrolled"]) if (people[role]) {
        const m = (await q("select status from memberships where user_id = $1", [people[role]]))[0];
        if (m.status !== "active") { await q("update memberships set status = 'active' where user_id = $1", [people[role]]); undo.memberships.push({ userId: people[role], previous: m.status }); }
      }

      if (people.teacher) {
        const had = (await q("select 1 from user_roles where user_id = $1 and role = 'teacher'", [people.teacher])).length > 0;
        if (!had) { await q("insert into user_roles (user_id, role) values ($1, 'teacher')", [people.teacher]); undo.grantedTeacher = people.teacher; }
        await q("insert into academy_course_teachers (course_id, teacher_id, assigned_by) values ($1, $2, $3) on conflict do nothing", [COURSE, people.teacher, admin.user_id]);
        const have = (await q("select count(*)::int n from academy_lesson_revisions where course_id = $1 and teacher_id = $2 and status = 'pending'", [COURSE, people.teacher]))[0].n;
        if (have === 0) {
          await q(`insert into academy_lesson_revisions (course_id, lesson_id, teacher_id, title, summary, content, base_content_version)
                   values ($1, 'm2-lesson-1', $2, 'Test lesson one (improved)', 'Edited summary.', 'Improved lesson text proposed by the teacher.', 1)`, [COURSE, people.teacher]);
          await q(`insert into academy_lesson_revisions (course_id, lesson_id, teacher_id, title, summary, content)
                   values ($1, null, $2, 'A brand new test lesson', 'Proposed new lesson.', 'Text of a new lesson proposed by the teacher.')`, [COURSE, people.teacher]);
        }
        console.log(`teacher ${who.teacher}: teacher role, assigned to the test course, 2 submissions waiting for review`);
      }
      if (people.learner) {
        await q("insert into academy_enrollments (course_id, user_id) values ($1, $2) on conflict do nothing", [COURSE, people.learner]);
        console.log(`learner ${who.learner}: active member, PENDING enrollment (approve or reject it in Admin > Course enrollments)`);
      }
      if (people.enrolled) {
        const e = (await q("select id, status from academy_enrollments where course_id = $1 and user_id = $2", [COURSE, people.enrolled]))[0];
        if (!e) {
          const id = (await q("insert into academy_enrollments (course_id, user_id) values ($1, $2) returning id", [COURSE, people.enrolled]))[0].id;
          await q("update academy_enrollments set status = 'active', decided_by = $2 where id = $1", [id, admin.user_id]);
        }
        console.log(`enrolled ${who.enrolled}: active member with an ACTIVE enrollment`);
      }
      if ((await q("select count(*)::int n from academy_live_classes where course_id = $1", [COURSE]))[0].n === 0) {
        await q(`insert into academy_live_classes (course_id, title, description, starts_at, ends_at, provider, join_url, created_by)
                 values ($1, 'Test live class', 'Placeholder session for testing.', date_trunc('hour', now()) + interval '1 day', date_trunc('hour', now()) + interval '1 day 1 hour',
                         'Test', 'https://meet.example.com/m2-test', $2)`, [COURSE, admin.user_id]);
        console.log("live class: tomorrow, placeholder link https://meet.example.com/m2-test");
      }
      await q("insert into audit_log (actor_id, action, target, details) values (null, $1, $2, $3)", [ACTION, COURSE, JSON.stringify(undo)]);
    } else {
      // ---- clean: remove everything this seeder (and testing on its course) created ----
      const logs = await q("select id, details from audit_log where action = $1", [ACTION]);
      const enrolledUsers = (await q("select distinct user_id from academy_enrollments where course_id = $1", [COURSE])).map((r) => r.user_id);
      for (const l of logs) {
        for (const m of l.details?.memberships ?? [])
          await q("update memberships set status = $2 where user_id = $1 and status = 'active'", [m.userId, m.previous]);
        if (l.details?.grantedTeacher) await q("delete from user_roles where user_id = $1 and role = 'teacher'", [l.details.grantedTeacher]);
      }
      for (const t of ["academy_attendance", "academy_lesson_progress", "academy_enrollments", "academy_live_classes", "academy_lesson_revisions", "academy_course_teachers"])
        console.log(`${t}: removed ${(await c.query(`delete from ${t} where course_id = $1`, [COURSE])).rowCount}`);
      console.log(`academy_lessons: removed ${(await c.query("delete from academy_lessons where course_id = $1", [COURSE])).rowCount}`);
      console.log(`academy_courses: removed ${(await c.query("delete from academy_courses where id = $1", [COURSE])).rowCount}`);
      // The "learner" label given on approval goes too, but only for people with no other enrollment.
      const dropped = await c.query(`delete from user_roles where role = 'learner' and user_id = any($1::uuid[])
                                      and not exists (select 1 from academy_enrollments e where e.user_id = user_roles.user_id)`, [enrolledUsers]);
      console.log(`learner role labels removed: ${dropped.rowCount}`);
      console.log(`seed audit rows removed: ${(await c.query("delete from audit_log where action = $1", [ACTION])).rowCount}`);
    }

    if (apply) { await c.query("commit"); console.log("\nSAVED."); } else { await c.query("rollback"); console.log("\nPREVIEW ONLY: everything above was rolled back. Add --apply to save it."); }
  } catch (e) {
    await c.query("rollback").catch(() => {});
    console.log("\nSTOPPED, nothing was changed:", red(e.message));
    process.exitCode = 1;
  }
  await c.end();
})().catch((e) => { console.error("ERR", red(e.message)); process.exit(1); });
