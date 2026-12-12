type Props = {
  className?: string;
};

export function InfinityIcon({ className }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M6.5 8.5a3.5 3.5 0 1 0 0 7c3.5 0 7.5-7 11-7a3.5 3.5 0 1 1 0 7c-3.5 0-7.5-7-11-7z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
