type Props = {
  className?: string;
};

export function TagIcon({ className }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 12V4h8l10 10-8 8z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <circle cx="7.5" cy="8.5" r="1.5" fill="currentColor" />
    </svg>
  );
}
