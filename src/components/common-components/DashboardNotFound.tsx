import Link from "next/link";

/**
 * Shown INSIDE a dashboard (so the sidebar and header stay) when a page does not exist or is not available to this person.
 * It deliberately does not say which: that would reveal whether a hidden course, class or area exists.
 */
const DashboardNotFound = ({
  backHref,
  backLabel,
  extra,
}: {
  backHref: string;
  backLabel: string;
  extra?: { href: string; label: string };
}) => (
  <div className="rounded-xl border border-primary-green/10 bg-white-color p-6 sm:p-8">
    <p className="text-sm font-bold uppercase tracking-wider text-primary-gold">404</p>
    <h2 className="mt-1 font-heading text-2xl font-semibold text-primary-green">This page is not available</h2>
    <p className="mt-2 max-w-xl text-sm text-text-dark">
      It may not exist, or it may not be open to your account. Use the menu, or go back to where you were.
    </p>
    <div className="mt-5 flex flex-wrap gap-3">
      <Link href={backHref} className="inline-flex min-h-11 items-center rounded-lg bg-primary-green px-5 text-sm font-semibold text-white-color hover:opacity-90">
        {backLabel}
      </Link>
      {extra && (
        <Link href={extra.href} className="inline-flex min-h-11 items-center rounded-lg border border-primary-green/30 px-5 text-sm font-semibold text-primary-green hover:bg-primary-green/5">
          {extra.label}
        </Link>
      )}
    </div>
  </div>
);

export default DashboardNotFound;
