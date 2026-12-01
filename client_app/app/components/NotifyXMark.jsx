export default function NotifyXMark({ size = 18, className = "" }) {
  return (
    <svg
      className={`notifyx-mark ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M5 19V5l9 14V5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17.1 9.2a4.1 4.1 0 0 1 0 5.6"
        stroke="var(--color-secondary-accent, #2DD4BF)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="16.9" cy="12" r="1.1" fill="var(--color-secondary-accent, #2DD4BF)" />
    </svg>
  );
}
