# Milestone 2 – Academy & Teacher Management: Acceptance Test Checklist

Site: https://shininchrist-prod.vercel.app

Tick each box as you go. If something does not behave as described, write down the step number, what you saw, and a screenshot, and send it back.

## 0. Before you start

You need **three Google accounts** (sign-in on this site is Google only):

| Role | Used for | How it is set up |
|---|---|---|
| **Admin** (you) | Approving, assigning, scheduling | Already an admin |
| **Teacher** | Applying to teach, then teaching | Any normal Google account. Becomes a teacher in Part 2. |
| **Student** | Enrolling and learning | Any normal Google account **with an active membership** (admin: Admin → Members → give membership if needed) |

Tip: use three different browsers, or one normal window plus two private/incognito windows, so you can stay signed in as all three at once.

Menu names below are written exactly as they appear. Admin menu = left sidebar under **Admin**. Student/teacher menu = left sidebar under **My Account**.

---

## Part 1 – Public Academy pages (no sign-in needed)

Open each page from the main menu: **Academy**.

- [ ] **Academy home** (`/academy`): page loads with no errors, text and images show.
- [ ] **Fields of Learning**: loads and lists the fields.
- [ ] **Courses** (`/academy/courses`): course cards show. Click one: the course page opens with its lessons listed.
- [ ] **Assessments** (`/academy/assessments`): loads.
- [ ] **Teachers** (`/academy/teachers`): loads. Shows the teachers section and the **Teach with ShininChrist** application form further down.
- [ ] **Learner Support** (`/academy/learner-support`): loads.
- [ ] **WhatsApp link** (footer or contact area): opens WhatsApp chat with **+234 706 718 0270**.
- [ ] **Phone / small screen**: open the Academy and Courses pages on a phone. Nothing is cut off or overlapping.

---

## Part 2 – Teacher application (Teacher account)

1. [ ] Sign in with the **Teacher** Google account (**Log in** → Continue with Google).
2. [ ] Go to **Academy → Teachers**, scroll to **Teach with ShininChrist**.
3. [ ] Click **Send application** with the form empty. **Expect:** red messages telling you what is missing. Nothing is sent.
4. [ ] Fill in the form:
   - name, email, phone, country
   - **Fields you would like to teach in** (tick one or more)
   - short message about yourself
   - upload a **CV** (PDF or Word `.docx`, up to 2 MB)
   - optional cover letter
5. [ ] Try uploading a wrong file (a picture or a `.exe`/`.txt` renamed as PDF). **Expect:** it is refused with a clear message.
6. [ ] Click **Send application**. **Expect:** a success message. The button briefly shows **Sending…**.
7. [ ] **Admin email:** the admin notification address receives an email about the new application.
8. [ ] **Applicant email:** you receive a confirmation email (if enabled).
9. [ ] Try to send a second application right away. **Expect:** it is blocked or says one is already pending.

---

## Part 3 – Admin reviews the application (Admin account)

1. [ ] Sign in as **Admin**. Open **Admin → Academy → Teacher Applications**.
2. [ ] The sidebar shows a **number badge** on this item. **Expect:** the new application is listed with status **Submitted**.
3. [ ] Open it. **Expect:** you see the applicant's details and their fields.
4. [ ] Click the CV link. **Expect:** the document opens or downloads (private link, expires after a while).
5. [ ] **Approve** the application (use the Approve/Reject buttons on the application).
6. [ ] **Expect:** status changes. The applicant receives an approval email. The badge count goes down.
7. [ ] Go to **Admin → Members**, find the Teacher account. **Expect:** it now has the **teacher** role.
8. [ ] (Optional) Test **Reject** with a second applicant. **Expect:** rejection email and no teacher role.
9. [ ] Applications must **not** appear in **Admin → Form Submissions** (they have their own page).

---

## Part 4 – Assign a teacher to a course (Admin)

1. [ ] **Admin → Academy → Teacher Assignments**.
2. [ ] Under **Assign a teacher to a course**: choose the teacher and a course, click **Assign teacher**. **Expect:** it appears under **Current assignments**.
3. [ ] Assign the same teacher to the same course again. **Expect:** refused (no duplicates).
4. [ ] Try to assign a person who is **not** a teacher. **Expect:** not offered, or refused.

---

## Part 5 – Teacher dashboard (Teacher account)

1. [ ] Reload the site as the **Teacher**. In the left menu under **Teaching** you now see **Teacher Dashboard** (before approval it said "Apply to Teach").
2. [ ] Open **Teacher Dashboard**. **Expect:** only the courses assigned to you are shown.
3. [ ] Open a course. **Expect:** lessons, **Live classes**, and **Your lesson submissions** sections.
4. [ ] Try to open a course that is **not** assigned to you by changing the address. **Expect:** "not found" page, no data.
5. [ ] Click **Read the lesson** on a lesson. **Expect:** the lesson text opens.

### Teacher submits a lesson change

6. [ ] On a lesson, edit the content and click **Send for review** (or **Submit a new lesson** for a brand-new lesson).
7. [ ] **Expect:** a message that it was sent. It appears under **Your lesson submissions** as **Pending**.
8. [ ] **Expect:** the lesson on the public course page has **not** changed yet.
9. [ ] You can **withdraw** a pending submission. **Expect:** status shows **Withdrawn**.

---

## Part 6 – Admin approves lesson changes (Admin)

1. [ ] **Admin → Academy → Lesson Revisions**. A badge shows the pending count.
2. [ ] Open the teacher's submission. **Expect:** you see the new text and who sent it.
3. [ ] Click **Approve**. **Expect:** status **Approved**, shown as **Published now**.
4. [ ] Open the public course page (**Academy → Courses →** that course). **Expect:** the lesson shows the new content (may take a moment).
5. [ ] Submit another change as Teacher, then **Reject** it with a note. **Expect:** status **Rejected**. The public lesson is unchanged. The teacher sees the note.
6. [ ] **Stale check:** as Teacher submit a change. As Admin edit the same lesson directly in **Academy → Courses & Lessons** and save. Then try to approve the teacher's change. **Expect:** it is marked **Stale** and cannot overwrite your newer edit.
7. [ ] **Admin → Academy → Courses & Lessons:** add or edit a course, lesson, price or description and save. **Expect:** a success message, and the public page shows it.

---

## Part 7 – Student enrolment (Student + Admin)

### Student requests

1. [ ] Sign in as **Student**. Go to **Academy → Courses**, open a course.
2. [ ] Click **Enroll in this course** / **Request enrollment**. **Expect:** status becomes **Pending**.
3. [ ] **Expect:** a confirmation email, and the admin gets a notification email.
4. [ ] Click **Withdraw request**. **Expect:** status **Withdrawn**. Then **Request enrollment again** works.
5. [ ] Send the request again so it is pending.
6. [ ] A person **without** an active membership: try to enroll. **Expect:** blocked with a message asking for membership.

### Admin decides

7. [ ] **Admin → Academy → Enrollments** (badge shows pending). **Expect:** the request lists member, email, membership, requested date.
8. [ ] Click **Approve** (or the matching button). **Expect:** status active. The student receives an email.
9. [ ] On another request click **Reject**. **Expect:** status **Rejected**. The student sees **Request not approved**.
10. [ ] On an active enrollment click **Remove from course**. **Expect:** it is removed. Attendance and progress history are kept.

---

## Part 8 – Student dashboard (Student)

1. [ ] Left menu → **My Courses**. **Expect:** the approved course is listed. A number badge on the menu item shows active courses.
2. [ ] Open the course. **Expect:** the lessons, **Upcoming live classes**, **Earlier classes**, **Your attendance**.
3. [ ] Open a lesson and mark it **complete** (progress button). **Expect:** progress percentage goes up. Un-mark works too.
4. [ ] Open a course you are **not** enrolled in, by changing the address. **Expect:** "not found".
5. [ ] **Admin → Academy → Enrollments → Lesson progress:** the admin sees the same progress.

---

## Part 9 – Live classes (Admin, then Student/Teacher)

1. [ ] **Admin → Academy → Live Classes**.
2. [ ] Click **Schedule a live class**. Pick a course, title, date/time (in the future), teacher, and a meeting link (Zoom/Meet). Click **Schedule class**.
3. [ ] **Expect:** it shows as **Scheduled**.
4. [ ] As **Student** (enrolled): **My Courses →** course → **Upcoming live classes**. **Expect:** the class and a join link.
5. [ ] As **Teacher** (assigned): course page → **Live classes**. **Expect:** the same class.
6. [ ] A student **not** enrolled in that course must **not** see it.
7. [ ] Edit the class (**Save changes**). **Expect:** the update shows for everyone.
8. [ ] After the class: **Mark as completed**. **Expect:** it moves to **Earlier classes**.
9. [ ] Click **Add recording link** and add a URL. **Expect:** students see it under **Earlier classes**.
10. [ ] Schedule another class and click **Cancel**. **Expect:** shows **Cancelled**, and is not listed as upcoming.

---

## Part 10 – Attendance (Admin, then Student)

1. [ ] **Admin → Academy → Live Classes**, open a class's **Attendance**.
2. [ ] **Expect:** a list of enrolled students.
3. [ ] Mark each as present / absent / late (as offered) and click **Save attendance**. **Expect:** success message.
4. [ ] Reload. **Expect:** your choices are still there.
5. [ ] As **Student**: **My Courses →** course → **Your attendance**. **Expect:** your own record only.

---

## Part 11 – Dashboard layout and navigation

- [ ] **Admin:** left sidebar groups (Overview, People, Inbox, Website, **Academy**, Money & Orders). The **Academy** group opens to the six pages above. The current page is highlighted. The top bar shows the page title and path.
- [ ] **Student/Teacher:** sidebar under **My Account**: **My Profile**, **My Courses**, **Browse Academy Courses**, **Teacher Dashboard** (teachers) or **Apply to Teach**. Admins also see **Admin Portal →**.
- [ ] The public site header/footer do **not** show inside dashboards. **Back to website** returns to the site.
- [ ] **Phone:** tap the menu button (top left). A side drawer opens and closes. No sideways scrolling anywhere.
- [ ] Open a wrong address inside a dashboard (e.g. `/admin/academy/xyz`). **Expect:** a friendly "not found" with a link back, not a blank page.
- [ ] Top-right name menu: **My Profile**, **Admin Portal** (admins), **Sign out**. **Sign out** works.

---

## Part 12 – Security checks (should all be refused)

- [ ] Signed out, open `/admin`, `/academy/my-courses`, `/academy/teacher`. **Expect:** sent to log in, or "not found".
- [ ] As Student, open `/admin`. **Expect:** no access.
- [ ] As Student, open `/academy/teacher`. **Expect:** "not found".
- [ ] As Teacher, open a course not assigned to you. **Expect:** "not found".
- [ ] A teacher cannot approve their own lesson submissions (only Admin can).
- [ ] CV links do not work when pasted in a private window after they expire, and are not visible to other users.

---

## Part 13 – Clean-up

After testing, tell the developer so the test accounts, test enrollments and test classes can be removed with the seeder's clean command, or delete them yourself in **Admin → Members** and the Academy pages.

---

## Sign-off

| Part | Passed | Notes |
|---|---|---|
| 1 Public pages | ☐ | |
| 2 Teacher application | ☐ | |
| 3 Admin review | ☐ | |
| 4 Teacher assignments | ☐ | |
| 5 Teacher dashboard | ☐ | |
| 6 Lesson revisions | ☐ | |
| 7 Enrolment | ☐ | |
| 8 Student dashboard | ☐ | |
| 9 Live classes | ☐ | |
| 10 Attendance | ☐ | |
| 11 Layout | ☐ | |
| 12 Security | ☐ | |

Tested by: ____________  Date: ____________
