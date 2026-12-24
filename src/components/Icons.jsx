export function LogoMark({ size = 40, className = '' }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="#2f7f76" />
      <path d="M8.5 21.2 20 11l11.5 10.2v9.3a2 2 0 0 1-2 2h-19a2 2 0 0 1-2-2z" fill="#fff7ea" />
      <rect x="14.5" y="22" width="4.2" height="5.6" rx="1.1" fill="#e07c2e" />
      <rect x="21.1" y="22" width="4.2" height="5.6" rx="1.1" fill="#3f7fd9" />
      <circle cx="28.4" cy="13.9" r="2.6" fill="#f4c14f" />
      <path d="M11 21.5h18" stroke="#d9c8af" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

export function UsersIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19c.4-3 2.6-4.8 5.5-4.8s5.1 1.8 5.5 4.8" />
      <path d="M16.2 5.6a3 3 0 0 1 0 5.4M17.6 14.6c1.6.7 2.6 2.1 2.9 4.4" />
    </svg>
  );
}

export function CloseIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function ChevronDownIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function SendIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <path d="M4.2 11.6 20 4l-5.4 16-2.9-6.4-7.5-2z" />
      <path d="m11.7 13.6 3.9-4.2" />
    </svg>
  );
}

export function CameraResetIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function FirstPersonIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <path d="M4 8.5V5h3.5M20 8.5V5h-3.5M4 15.5V19h3.5M20 15.5V19h-3.5" />
      <circle cx="12" cy="9.2" r="2.4" />
      <path d="M7.6 17.4c.7-2.3 2.4-3.5 4.4-3.5s3.7 1.2 4.4 3.5" />
    </svg>
  );
}

export function OrbitViewIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <path d="M20.2 12a8.2 8.2 0 0 1-14.1 5.7M3.8 12a8.2 8.2 0 0 1 14.1-5.7" />
      <path d="M18 3.3v3.2h-3.2M6 20.7v-3.2h3.2" />
      <circle cx="12" cy="12" r="2.3" />
    </svg>
  );
}

export function ChatBubbleIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <path d="M5 5.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7.2L7 21v-3.5H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z" />
      <path d="M8 10h8M8 13.2h5" />
    </svg>
  );
}

export function CheckIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base} strokeWidth={2.6}>
      <path d="m5 12.5 4.5 4.5L19.5 7" />
    </svg>
  );
}

export function SearchIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.2 4.2" />
    </svg>
  );
}

export function RefreshIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4.5v4.4h-4.4" />
    </svg>
  );
}

export function SparkIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.4l-1.9-5.6L4.5 10.9 10.1 9z" />
      <path d="M18.5 16.5v3M17 18h3" />
    </svg>
  );
}

export function CopyIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
      <path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
    </svg>
  );
}

export function StopIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2.4" fill="currentColor" />
    </svg>
  );
}

export function ArrowUpIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  );
}

export function ParallelIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <path d="M3.5 7h8M3.5 12h11M3.5 17h8" />
      <path d="m14.5 5 2.5 2-2.5 2M18 10l2.5 2-2.5 2M14.5 15l2.5 2-2.5 2" />
    </svg>
  );
}

export function BranchIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
      <circle cx="6.5" cy="5.5" r="2.2" />
      <circle cx="6.5" cy="18.5" r="2.2" />
      <circle cx="17.5" cy="9.5" r="2.2" />
      <path d="M6.5 7.7v8.6M6.5 12.8c0-2.6 3-3.3 6-3.3h2.8" />
    </svg>
  );
}

export function AlertIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...base} strokeWidth={2.2}>
      <path d="M12 4.2 21 19.2H3z" />
      <path d="M12 9.4v4.6" />
      <circle cx="12" cy="16.6" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}
