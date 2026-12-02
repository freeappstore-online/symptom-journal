import { formatLocale, t, displayLabel } from "./language";
import { useState, type ReactNode } from "react";
import type { Entry } from "./store";
import { observations, recentWindow, trendBuckets } from "./recap";
import { readingValue } from "./logging";

export function SummarySection({
  title,
  hint,
  defaultOpen = false,
  children,
}: {
  title: string;
  hint: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details className="rounded-3xl bg-panel shadow-sm" open={defaultOpen}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-base font-bold">{t(title)}</span>
          <span className="mt-0.5 block text-xs text-muted">{t(hint)}</span>
        </span>
        <span className="shrink-0 text-accent" aria-hidden="true">
          ▾
        </span>
      </summary>
      <div className="space-y-3 border-t border-line px-4 py-4">{children}</div>
    </details>
  );
}

export function SummaryOverview({
  entries,
  onOpen,
}: {
  entries: Entry[];
  onOpen: (e: Entry) => void;
}) {
  const [days, setDays] = useState(7);
  const now = new Date();
  const window = recentWindow(days, now);
  const period = entries.filter(
    (e) => Date.parse(e.occurredAt) >= window.start && Date.parse(e.occurredAt) <= +now,
  );
  const rows = observations(period);
  const buckets = trendBuckets(rows, window.start, window.end, 1);
  const temperatures = period
    .filter((e) => e.temperature)
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  const latest = temperatures.at(-1);
  const peak = Math.max(1, ...buckets.map((b) => b.count));
  const lo = Math.floor(Math.min(36, ...temperatures.map((e) => e.temperature!.celsius)));
  const hi = Math.ceil(Math.max(39, ...temperatures.map((e) => e.temperature!.celsius)));
  const x = (t: number) => 30 + ((t - window.start) / (window.end - window.start)) * 290;
  const dates = (
    <>
      <text x="30" y="122" className="fill-muted text-[10px]">
        {new Date(window.start).toLocaleDateString(formatLocale(), { month: "short", day: "numeric" })}
      </text>
      <text x="320" y="122" textAnchor="end" className="fill-muted text-[10px]">
        {now.toLocaleDateString(formatLocale(), { month: "short", day: "numeric" })}
      </text>
    </>
  );
  const sleep = period.filter((e) => e.sleep).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const periodLogs = period
    .filter((e) => e.period)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const pressure = period
    .filter((e) => e.bloodPressure)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const glucose = period
    .filter((e) => e.bloodGlucose)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const mood = period.filter(
    (e) => e.category === "mental" || e.feelings?.some((f) => f.kind === "mood"),
  );
  const list = (items: Entry[]) =>
    items.length ? (
      <ul className="space-y-2 text-sm">
        {items.slice(0, 8).map((e) => (
          <li key={e.id}>
            <button
              type="button"
              className="min-h-11 w-full text-left font-semibold text-accent underline"
              onClick={() => onOpen(e)}
            >
              {displayLabel(readingValue(e) || e.symptom)} ·{" "}
              {new Date(e.occurredAt).toLocaleDateString(formatLocale(), {
                month: "short",
                day: "numeric",
              })}
            </button>
          </li>
        ))}
      </ul>
    ) : null;

  return (
    <section aria-label={t("Health overview")} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg">{t("Your overview")}</h2>
        <select
          aria-label={t("Overview period")}
          className="min-h-11 rounded-xl bg-panel px-3 text-sm font-semibold"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          <option value={7}>{t("In the past 7 days")}</option>
          <option value={14}>{t("In the past 14 days")}</option>
          <option value={28}>{t("In the past 28 days")}</option>
        </select>
      </div>
      <SummarySection title="Body symptoms" hint="Mark where you feel it" defaultOpen>
        <p className="text-sm text-muted">
          <strong className="text-ink-strong">{rows.length}</strong> {t("symptom logs")}
        </p>
        {rows.length ? (
          <svg
            viewBox="0 0 340 130"
            className="h-32 w-full"
            role="img"
            aria-label={t("Daily number of symptom logs")}
          >
            <text x="22" y="25" textAnchor="end" className="fill-muted text-[10px]">
              {peak}
            </text>
            <text x="22" y="104" textAnchor="end" className="fill-muted text-[10px]">
              0
            </text>
            <line x1="30" x2="320" y1="100" y2="100" className="stroke-line" />
            {buckets.map((b) => (
              <rect
                key={b.start}
                x={x(b.start) + 1}
                y={100 - (b.count / peak) * 75}
                width={Math.max(2, 290 / days - 3)}
                height={(b.count / peak) * 75}
                rx="2"
                className="fill-accent"
              >
                <title>
                  {new Date(b.start).toLocaleDateString(formatLocale())}: {b.count}{" "}
                  {t("symptom logs")}
                </title>
              </rect>
            ))}
            {dates}
          </svg>
        ) : (
          <p className="text-sm text-muted">{t("No symptoms logged in this period.")}</p>
        )}
      </SummarySection>
      <SummarySection title="Mood & emotions" hint="Record how you feel">
        {list(mood) ?? <p className="text-sm text-muted">{t("No mood logs in this period.")}</p>}
      </SummarySection>
      <SummarySection title="Body measurements" hint="Temperature, blood pressure and blood sugar">
        {latest ? (
          <>
            <p className="text-sm text-muted">
              <strong className="text-lg text-ink-strong">
                {latest.temperature!.celsius.toFixed(1)} °C
              </strong>{" "}
              {t("· Latest")}
              {latest.temperature!.method
                ? ` · ${displayLabel(latest.temperature!.method)}`
                : ""}
            </p>
            <svg
              viewBox="0 0 340 130"
              className="h-32 w-full"
              role="group"
              aria-label={t("Temperature readings in degrees Celsius")}
            >
              {[lo, hi].map((n) => (
                <g key={n}>
                  <line
                    x1="30"
                    x2="320"
                    y1={100 - ((n - lo) / (hi - lo)) * 75}
                    y2={100 - ((n - lo) / (hi - lo)) * 75}
                    className="stroke-line"
                  />
                  <text
                    x="22"
                    y={104 - ((n - lo) / (hi - lo)) * 75}
                    textAnchor="end"
                    className="fill-muted text-[10px]"
                  >
                    {n}°
                  </text>
                </g>
              ))}
              {temperatures.map((e) => (
                <g
                  key={e.id}
                  tabIndex={0}
                  role="button"
                  aria-label={`${e.temperature!.celsius} ${t("degrees Celsius")}, ${new Date(e.occurredAt).toLocaleString(formatLocale())}`}
                  onClick={() => onOpen(e)}
                  onKeyDown={(ev) => {
                    if (ev.key === "Enter" || ev.key === " ") {
                      ev.preventDefault();
                      onOpen(e);
                    }
                  }}
                >
                  <circle
                    cx={x(Date.parse(e.occurredAt))}
                    cy={100 - ((e.temperature!.celsius - lo) / (hi - lo)) * 75}
                    r="12"
                    fill="transparent"
                  />
                  <circle
                    cx={x(Date.parse(e.occurredAt))}
                    cy={100 - ((e.temperature!.celsius - lo) / (hi - lo)) * 75}
                    r="4"
                    className="fill-sky"
                  />
                </g>
              ))}
              {dates}
            </svg>
          </>
        ) : (
          <p className="text-sm text-muted">{t("No temperature readings in this period.")}</p>
        )}
        {list([...pressure, ...glucose])}
      </SummarySection>
      <SummarySection title="Period" hint="Record bleeding or spotting">
        {list(periodLogs) ?? (
          <p className="text-sm text-muted">{t("No period logs in this period.")}</p>
        )}
      </SummarySection>
      <SummarySection title="Sleep" hint="Bedtime and wake time">
        {list(sleep) ?? <p className="text-sm text-muted">{t("No sleep logs in this period.")}</p>}
      </SummarySection>
    </section>
  );
}
