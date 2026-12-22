import { useId } from "react";

// Aurora's mark: northern lights over a night sky, to go with Glacier.
// `pro` adds a small gold star for Aurora Pro.
export default function AuroraLogo({ size = 28, pro = false, style, title = "Aurora" }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={title} style={{ flexShrink: 0, display: "block", ...style }}>
      <defs>
        <radialGradient id={`sky-${id}`} cx="50%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#1e2a5a" />
          <stop offset="100%" stopColor="#070b1f" />
        </radialGradient>
        <linearGradient id={`green-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5eead4" stopOpacity="1" />
          <stop offset="55%" stopColor="#34d399" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`violet-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.95" />
          <stop offset="60%" stopColor="#818cf8" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#818cf8" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`disc-${id}`}><circle cx="24" cy="24" r="24" /></clipPath>
      </defs>
      <g clipPath={`url(#disc-${id})`}>
        <rect width="48" height="48" fill={`url(#sky-${id})`} />
        <path d="M-2 19 C8 9, 16 21, 25 13 S40 6, 50 12 L50 25 C40 19, 32 28, 23 23 S7 26, -2 31 Z" fill={`url(#violet-${id})`} />
        <path d="M-2 28 C9 16, 18 32, 27 21 S41 15, 50 21 L50 38 C40 32, 31 41, 22 35 S8 38, -2 43 Z" fill={`url(#green-${id})`} />
        <path d="M0 44 L10 37 L17 41 L26 34 L35 40 L42 36 L48 40 L48 48 L0 48 Z" fill="#0b1229" opacity="0.9" />
        <circle cx="12" cy="9" r="0.9" fill="#fff" opacity="0.9" />
        <circle cx="36" cy="7" r="0.7" fill="#fff" opacity="0.7" />
        <circle cx="31" cy="15" r="0.5" fill="#fff" opacity="0.6" />
      </g>
      {pro && (
        <path d="M40 2.5 L41.6 6.4 L45.5 8 L41.6 9.6 L40 13.5 L38.4 9.6 L34.5 8 L38.4 6.4 Z" fill="#fbbf24" stroke="#070b1f" strokeWidth="0.8" />
      )}
    </svg>
  );
}
