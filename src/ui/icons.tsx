const base = { viewBox: '0 0 48 48', fill: 'none', stroke: 'currentColor', strokeWidth: 3.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, focusable: false };

export const FallIcon = () => (
  <svg {...base}><circle cx="30" cy="9" r="5" /><path d="M28 16 18 28l10 4 6 12M18 28 6 34M24 22l12 2" /><path d="M4 44h40" /></svg>
);
export const NearIcon = () => (
  <svg {...base}><path d="M24 5 44 41H4Z" /><path d="M24 19v10M24 35v.5" /></svg>
);
export const LogIcon = () => (
  <svg {...base}><rect x="8" y="5" width="32" height="38" rx="4" /><path d="M15 16h18M15 24h18M15 32h11" /></svg>
);
export const SendIcon = () => (
  <svg {...base}><path d="M5 22 43 6 33 42l-9-14Z" /><path d="M24 28 43 6" /></svg>
);
export const TickIcon = () => (
  <svg {...base}><circle cx="24" cy="24" r="20" /><path d="m15 25 6 6 12-13" /></svg>
);
