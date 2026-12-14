// DYC Studio brand mark: a play button, drawn inside the square logo tile.
export function PlayMark({ size = 14, color = '#09090b' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M5 2.6 L13.4 8 L5 13.4 Z" fill={color} strokeLinejoin="round" stroke={color} strokeWidth="1.2" />
    </svg>
  );
}
