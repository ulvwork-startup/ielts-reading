/** Small line icons for the app chrome (24px grid, 1.75 stroke, currentColor). Decorative: always aria-hidden. */
type P = { className?: string };
const base = {
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export const IconToday = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3.5" />
  </svg>
);
export const IconPractice = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M5 4.5h9.5a3 3 0 0 1 3 3V19.5H8a3 3 0 0 1-3-3z" />
    <path d="M8.5 9h5.5M8.5 12.5h5.5" />
  </svg>
);
export const IconProgress = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4.5 19.5h15" />
    <path d="M7 15.5l4-4.5 3 2.5 4.5-6" />
  </svg>
);
export const IconWords = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="4.5" y="6.5" width="12" height="13" rx="2" />
    <path d="M8 3.5h9.5a2 2 0 0 1 2 2V16" />
  </svg>
);
export const IconMore = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="6" cy="12" r="1" fill="currentColor" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
    <circle cx="18" cy="12" r="1" fill="currentColor" />
  </svg>
);
export const IconClasses = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="9" cy="9" r="3" />
    <path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5" />
    <path d="M15.5 6.5a3 3 0 0 1 0 5.5M17 14.8c1.8.5 3 1.9 3.5 4.2" />
  </svg>
);
export const IconBook = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 6.5c-1.8-1.3-4.3-2-7.5-2v13c3.2 0 5.7.7 7.5 2 1.8-1.3 4.3-2 7.5-2v-13c-3.2 0-5.7.7-7.5 2z" />
    <path d="M12 6.5v13" />
  </svg>
);
export const IconChevron = ({ className }: P) => (
  <svg {...base} className={className} width={16} height={16}>
    <path d="M7 10l5 5 5-5" />
  </svg>
);

/** Brand mark: a page of text with one line marked by a highlighter (the core skill: find the evidence). */
export function BrandMark({ className }: P) {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden className={className}>
      <rect width="28" height="28" rx="8" fill="var(--accent)" />
      <rect x="7" y="8" width="14" height="2" rx="1" fill="white" opacity="0.55" />
      <rect className="stroke-in" x="6" y="12.25" width="16" height="4.5" rx="1.5" fill="var(--highlight)" />
      <rect x="7" y="13.5" width="11" height="2" rx="1" fill="#171a22" opacity="0.8" />
      <rect x="7" y="19" width="9" height="2" rx="1" fill="white" opacity="0.55" />
    </svg>
  );
}
