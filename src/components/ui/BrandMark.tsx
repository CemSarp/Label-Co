export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      role="img"
      aria-label="Label and Co. emblem"
    >
      <rect width="36" height="36" rx="9" fill="#1C1B18" />
      <path
        d="M18 7.5L27.5 12.8V23.2L18 28.5L8.5 23.2V12.8L18 7.5Z"
        stroke="#F4F1EA"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M18 18V28.5M18 18L27.5 12.8M18 18L8.5 12.8"
        stroke="#F4F1EA"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect x="20.5" y="18.2" width="4.8" height="3.2" rx="0.8" fill="#C84B24" />
    </svg>
  );
}

export function formatTL(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}₺${Math.abs(safe).toLocaleString('en-US')}`;
}

export function formatSignedTL(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (safe > 0) return `+₺${safe.toLocaleString('en-US')}`;
  if (safe < 0) return `-₺${Math.abs(safe).toLocaleString('en-US')}`;
  return '₺0';
}

export function formatPct(ratio: number, digits = 0): string {
  if (!Number.isFinite(ratio)) return '0%';
  return `${(ratio * 100).toFixed(digits)}%`;
}
