import React from "react";

/** Chevron des déclencheurs de menus au-dessus du graphique. */
const ChartQueryChevron: React.FC = () => (
  <svg
    className="pointer-events-none absolute end-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--fg-muted)]"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
  </svg>
);

export default ChartQueryChevron;
