interface Props {
  dark: boolean;
  onToggle: () => void;
}

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

/** Sun that morphs into a crescent moon with stars. All motion is CSS, keyed off `data-dark`. */
export function ThemeToggle({ dark, onToggle }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark theme"
      title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      className="theme-toggle"
      data-dark={dark}
      onClick={onToggle}
    >
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <mask id="theme-toggle-crescent">
          <rect width="32" height="32" fill="#fff" />
          <circle className="tt-shadow" cx="20.5" cy="12" r="7.5" fill="#000" />
        </mask>
        <g className="tt-rays">
          {RAYS.map((deg) => (
            <line key={deg} x1="16" y1="3" x2="16" y2="6" transform={`rotate(${deg} 16 16)`} />
          ))}
        </g>
        <g className="tt-disc">
          <circle cx="16" cy="16" r="9" mask="url(#theme-toggle-crescent)" />
        </g>
        <g className="tt-stars">
          <circle cx="25" cy="8" r="1.2" />
          <circle cx="21" cy="13" r="0.9" />
          <circle cx="27" cy="15" r="0.8" />
        </g>
      </svg>
    </button>
  );
}
