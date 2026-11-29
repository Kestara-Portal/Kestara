import type { ReactNode } from "react";

/**
 * One number from the dashboard. Rendered as a definition list pair so screen
 * readers announce the label with its value.
 *
 * `emphasis` is used for the single metric that asks for action (applications
 * waiting on a decision, verifications pending). Everything else stays quiet,
 * which is what makes the emphasis readable as hierarchy instead of decoration.
 */
export function Stat({
  label,
  value,
  hint,
  emphasis = false,
}: {
  label: string;
  value: number | string;
  hint?: string;
  emphasis?: boolean;
}) {
  return (
    <div
      className={
        emphasis
          ? "rounded-[14px] border border-brand/30 bg-brand-soft px-4 py-3"
          : "rounded-[14px] border border-line bg-white px-4 py-3"
      }
    >
      <dt className="text-sm font-medium text-muted">{label}</dt>
      <dd
        className={
          emphasis
            ? "mt-1 text-2xl font-bold tabular-nums text-brand-dark"
            : "mt-1 text-2xl font-bold tabular-nums text-foreground"
        }
      >
        {value}
      </dd>
      {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

/** Metrics row. `children` are `Stat` elements. */
export function StatRow({
  children,
  columns = 3,
}: {
  children: ReactNode;
  columns?: 3 | 4;
}) {
  const layout =
    columns === 4
      ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      : "grid grid-cols-1 gap-3 sm:grid-cols-3";

  return <dl className={layout}>{children}</dl>;
}

/** A titled block. Keeps section headings in one place instead of repeating. */
export function Panel({
  id,
  title,
  description,
  action,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id={id} className="text-lg font-semibold text-foreground">
            {title}
          </h2>
          {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
        </div>
        {action}
      </div>
      <div className="rounded-[14px] border border-line bg-white">{children}</div>
    </section>
  );
}
