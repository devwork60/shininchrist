"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FIELDS } from "@/constant/academyData";

interface OwnApplication {
  isTeacher: boolean;
  canApply: boolean;
  application: {
    reference: string;
    status: string;
    statusText: string;
    submittedAt: string;
    hasCv: boolean;
    hasCoverLetter: boolean;
    decisionMessage: string | null;
  } | null;
}

const input =
  "w-full min-w-0 rounded-md border border-primary-green/25 bg-white-color px-3 py-2 text-sm text-text-dark outline-none focus:border-primary-green";

const MAX_BYTES = 2 * 1024 * 1024;

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

/** Checks a chosen document in the browser before sending (the server checks it again, properly). */
const fileProblem = (file: File | null, label: string) => {
  if (!file) return `${label}: please choose a file.`;
  const ext = file.name.toLowerCase().split(".").pop();
  if (ext !== "pdf" && ext !== "docx") return `${label}: only PDF or Word (.docx) files are allowed.`;
  if (file.size > MAX_BYTES) return `${label}: the file is too large (maximum 2 MB).`;
  return null;
};

/**
 * "Apply to teach": signed-out visitors are asked to log in (no membership needed); signed-in people see their current
 * application status, or the form with CV and cover letter. Applying never gives the teacher role: an administrator
 * reviews each application.
 */
const TeacherApplicationForm = () => {
  const [state, setState] = useState<"loading" | "signed-out" | "error" | "ready">("loading");
  const [own, setOwn] = useState<OwnApplication | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = async () => {
    const res = await fetch("/api/academy/teacher-applications", { cache: "no-store" });
    if (res.status === 401) return setState("signed-out");
    if (!res.ok) return setState("error");
    setOwn((await res.json()) as OwnApplication);
    setState("ready");
  };
  useEffect(() => {
    // Loaded in the browser so the page itself stays fast and cacheable.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, []);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const problem =
      fileProblem(form.get("cv") instanceof File && (form.get("cv") as File).size > 0 ? (form.get("cv") as File) : null, "CV") ??
      fileProblem(
        form.get("coverLetter") instanceof File && (form.get("coverLetter") as File).size > 0 ? (form.get("coverLetter") as File) : null,
        "Cover letter",
      );
    if (problem) return setMessage({ ok: false, text: problem });
    if (form.getAll("fields").length === 0)
      return setMessage({ ok: false, text: "Choose at least one field you would like to teach in." });
    setBusy(true);
    setMessage(null);
    const res = await fetch("/api/academy/teacher-applications", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      setShowForm(false);
      setMessage({ ok: true, text: `Thank you. Your application was sent (reference ${data.reference}). We will email you.` });
      void load();
    } else {
      setMessage({ ok: false, text: data.error ?? "Could not send your application. Please try again." });
    }
  };

  return (
    <section id="apply" className="scroll-mt-24 bg-white-color py-10 lg:py-14">
      <div className="wrapper-narrow">
        <h2 className="text-center font-heading text-3xl font-semibold text-[var(--academy-navy)]">Teach with ShininChrist</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-sm text-text-dark">
          Share your gifts with learners around the world. Send your details with a CV and a cover letter. An administrator
          reviews every application. You do not need to be a member to apply.
        </p>

        <div className="mx-auto mt-8 max-w-2xl">
          {state === "loading" && <p className="text-center text-sm text-text-grey">Loading…</p>}
          {state === "error" && (
            <p className="text-center text-sm text-red-800">This form could not be loaded. Please refresh the page.</p>
          )}
          {state === "signed-out" && (
            <div className="rounded-xl border border-primary-gold/30 bg-cream p-5 text-center">
              <p className="text-sm text-text-dark">Please log in to apply. Any Google account works.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                <Link
                  href={`/login?next=${encodeURIComponent("/academy/teachers#apply")}`}
                  className="rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90"
                >
                  Log in to apply
                </Link>
                <Link href="/join" className="rounded-lg border border-primary-green/30 px-5 py-2.5 text-sm font-semibold text-primary-green hover:bg-primary-green/5">
                  Join ShininChrist as a learner
                </Link>
              </div>
            </div>
          )}

          {state === "ready" && own && (
            <>
              {own.isTeacher ? (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5 text-center text-sm text-emerald-900">
                  You are a ShininChrist teacher.{" "}
                  <Link href="/academy/teacher" className="font-semibold underline">
                    Open your Teacher Dashboard
                  </Link>
                  .
                </div>
              ) : own.application && !showForm ? (
                <div className="rounded-xl border border-primary-green/15 bg-cream p-5 text-sm text-text-dark">
                  <p>
                    Your application <strong>{own.application.reference}</strong>, sent {when(own.application.submittedAt)}:{" "}
                    <strong>{own.application.statusText}</strong>.
                  </p>
                  {own.application.decisionMessage && (
                    <p className="mt-3 rounded-md bg-white-color p-3">
                      <span className="font-semibold">Message from the team: </span>
                      {own.application.decisionMessage}
                    </p>
                  )}
                  {own.canApply && (
                    <button type="button" onClick={() => setShowForm(true)} className="mt-4 rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90">
                      Apply again
                    </button>
                  )}
                </div>
              ) : own.canApply ? (
                <form onSubmit={submit} className="grid gap-4 rounded-xl border border-primary-green/15 bg-cream p-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-1 text-sm text-text-dark">
                      Full name
                      <input name="fullName" className={input} required maxLength={100} />
                    </label>
                    <label className="grid gap-1 text-sm text-text-dark">
                      Email (leave empty to use your account email)
                      <input name="email" type="email" className={input} maxLength={160} />
                    </label>
                    <label className="grid gap-1 text-sm text-text-dark">
                      Phone or WhatsApp number
                      <input name="phone" className={input} required maxLength={30} />
                    </label>
                    <label className="grid gap-1 text-sm text-text-dark">
                      Country and city
                      <input name="location" className={input} required maxLength={120} />
                    </label>
                  </div>
                  <fieldset className="grid gap-2">
                    <legend className="text-sm text-text-dark">Fields you would like to teach in</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {FIELDS.map((f) => (
                        <label key={f.id} className="flex items-center gap-2 text-sm text-text-dark">
                          <input type="checkbox" name="fields" value={f.id} />
                          {f.title}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label className="grid gap-1 text-sm text-text-dark">
                    Subjects you would teach
                    <input name="subjects" className={input} required maxLength={300} />
                  </label>
                  <label className="grid gap-1 text-sm text-text-dark">
                    Qualifications and experience
                    <textarea name="qualifications" className={input} rows={4} required maxLength={2000} />
                  </label>
                  <label className="grid gap-1 text-sm text-text-dark">
                    Why you want to teach with ShininChrist
                    <textarea name="motivation" className={input} rows={4} required maxLength={2000} />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-1 text-sm text-text-dark">
                      CV (PDF or Word .docx, up to 2 MB)
                      <input name="cv" type="file" required accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="text-sm" />
                    </label>
                    <label className="grid gap-1 text-sm text-text-dark">
                      Cover letter (PDF or Word .docx, up to 2 MB)
                      <input name="coverLetter" type="file" required accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="text-sm" />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="submit" disabled={busy} className="rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90 disabled:opacity-60">
                      {busy ? "Sending…" : "Send application"}
                    </button>
                    {own.application && (
                      <button type="button" onClick={() => setShowForm(false)} className="text-sm font-semibold text-primary-green underline">
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              ) : null}
            </>
          )}

          {message && (
            <p role="status" className={`mt-4 text-center text-sm ${message.ok ? "text-primary-green" : "text-red-800"}`}>
              {message.text}
            </p>
          )}
        </div>
      </div>
    </section>
  );
};

export default TeacherApplicationForm;
