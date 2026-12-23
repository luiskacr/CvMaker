/** The CvMaker mark: a sheet with a check, as in the app icon (desktop/build/icon-src). */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 1024 1024" aria-hidden>
      <rect width="1024" height="1024" rx="230" fill="var(--primary)" />
      <g transform="translate(-102 -102) scale(1.2)">
        <rect x="300" y="226" width="424" height="548" rx="64" fill="#fff" />
        <rect x="366" y="314" width="200" height="40" rx="20" fill="var(--primary)" />
        <rect x="366" y="398" width="292" height="26" rx="13" fill="var(--primary)" fillOpacity="0.32" />
        <rect x="366" y="456" width="252" height="26" rx="13" fill="var(--primary)" fillOpacity="0.32" />
        <circle cx="690" cy="712" r="124" fill="#3ddc97" />
        <path
          d="M630 714 L672 756 L752 668"
          fill="none"
          stroke="#fff"
          strokeWidth="34"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
