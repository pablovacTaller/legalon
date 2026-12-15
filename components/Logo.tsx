// The mark is also the favicon: keep app/icon.svg in sync with it.
export default function Logo() {
  return (
    <span className="logo" role="img" aria-label="Legalon">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="#1B3A5C" />
        <g fill="#F7F6F2">
          <polygon points="16,5.5 26.5,11 5.5,11" />
          <rect x="7" y="12.5" width="18" height="1.5" />
          <rect x="8.5" y="15" width="2.5" height="7.5" />
          <rect x="14.75" y="15" width="2.5" height="7.5" />
          <rect x="21" y="15" width="2.5" height="7.5" />
        </g>
        <rect x="6" y="23.5" width="20" height="3" rx="0.5" fill="#6DB38A" />
      </svg>
      <span className="logo-wordmark">LEGALON</span>
    </span>
  );
}
