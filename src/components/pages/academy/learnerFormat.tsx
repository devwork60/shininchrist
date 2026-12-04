/** Shared by the learner dashboard (client) and the course view (server). No "use client": plain helpers only. */

export const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

export const whenTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(iso)) +
  " UTC";

export const ProgressBar = ({ completed, total }: { completed: number; total: number }) => {
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
  return (
    <div>
      <div className="flex justify-between text-xs text-text-grey">
        <span>Lessons completed</span>
        <span>
          {completed} of {total}
        </span>
      </div>
      <div
        className="mt-1 h-2 overflow-hidden rounded-full bg-cream"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="h-full bg-primary-green" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};
