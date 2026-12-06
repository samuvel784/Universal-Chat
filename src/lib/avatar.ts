/** A self-contained random avatar: no third-party image host and no network request. */
const PALETTES: Array<[string, string, string]> = [
  ['#6366f1', '#a855f7', '#fbbf24'],
  ['#0ea5e9', '#22c55e', '#f97316'],
  ['#ec4899', '#8b5cf6', '#facc15'],
  ['#14b8a6', '#3b82f6', '#f43f5e'],
  ['#f59e0b', '#ef4444', '#8b5cf6'],
  ['#84cc16', '#06b6d4', '#f472b6'],
  ['#8b5cf6', '#ec4899', '#22d3ee'],
  ['#f97316', '#facc15', '#10b981'],
];

function pick<T>(items: T[]): T {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return items[buf[0] % items.length];
}

/** Returns a compact `data:image/svg+xml` URL that the <img> renderer can show everywhere. */
export function randomAvatar(): string {
  const [a, b, accent] = pick(PALETTES);
  const rotation = Math.floor(Math.random() * 360);
  const eye = pick(['#111827', '#1f2937', '#0f172a']);
  const smile = Math.random() > 0.35;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="Random avatar">
<defs><linearGradient id="g" gradientTransform="rotate(${rotation} .5 .5)"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect width="128" height="128" rx="28" fill="url(#g)"/>
<circle cx="64" cy="70" r="34" fill="#ffffff" fill-opacity=".18"/>
<circle cx="64" cy="58" r="20" fill="#ffffff" fill-opacity=".92"/>
<circle cx="57" cy="56" r="2.6" fill="${eye}"/><circle cx="71" cy="56" r="2.6" fill="${eye}"/>
${smile
    ? `<path d="M55 65 q9 8 18 0" stroke="${eye}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
    : `<path d="M55 67 h18" stroke="${eye}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`}
<path d="M32 112 q32 -30 64 0" fill="${accent}" fill-opacity=".9"/>
<circle cx="30" cy="34" r="7" fill="${accent}" fill-opacity=".75"/>
<circle cx="99" cy="30" r="4.5" fill="#ffffff" fill-opacity=".65"/>
</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
