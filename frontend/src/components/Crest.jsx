export default function Crest({ className = '', size = 56 }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="Aurelia University crest"
    >
      <defs>
        <linearGradient id="crestGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff0bd" />
          <stop offset="0.5" stopColor="#e8bd6c" />
          <stop offset="1" stopColor="#9a7333" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="rgba(8,10,8,0.55)" />
      <circle cx="32" cy="32" r="29" fill="none" stroke="url(#crestGold)" strokeWidth="1.7" />
      <circle cx="32" cy="32" r="24.5" fill="none" stroke="url(#crestGold)" strokeWidth="0.8" opacity="0.7" />
      <path
        d="M32 10l3 6 6.6.8-4.9 4.5 1.3 6.5L32 24.6 26 27.8l1.3-6.5-4.9-4.5 6.6-.8L32 10z"
        fill="url(#crestGold)"
      />
      <path
        d="M19 44.5c0-7.4 5.8-12.8 13-12.8s13 5.4 13 12.8"
        fill="none"
        stroke="url(#crestGold)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d="M32 35v11M23.5 47.5h17" stroke="url(#crestGold)" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="32" cy="48.5" r="1.6" fill="url(#crestGold)" />
      <path d="M14 52.5c5.6 2.2 12 3.3 18 3.3s12.4-1.1 18-3.3" fill="none" stroke="url(#crestGold)" strokeWidth="0.9" opacity="0.65" />
    </svg>
  );
}
