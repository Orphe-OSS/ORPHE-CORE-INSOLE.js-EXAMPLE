// The diagrams use the same materials as the shoe in the scene. All three stay sharp at card width.
const NS = 'http://www.w3.org/2000/svg';

function label(x, y, text, { color = 'ink', size = 12, anchor = 'middle', weight = 550 } = {}) {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="var(--${color})">${text}</text>`;
}

// A common silhouette makes it easy to recognise the same foot as it rolls from heel to toe.
function sneaker(detail = false) {
  return `<g stroke-linecap="round" stroke-linejoin="round">
    <path d="M10 39 8 12 15 9 24 30Z" fill="var(--shoe-panel)" stroke="var(--shoe-rubber)" stroke-width="2"/>
    <path d="M7 52Q7 39 11 21Q16 12 23 18Q36 32 48 30Q59 30 67 20L74 14Q78 11 83 16L94 28Q110 36 139 41Q154 44 169 44Q182 45 188 52L184 62 13 65Q5 64 7 52Z"
      fill="var(--shoe-upper)" stroke="var(--shoe-rubber)" stroke-width="2"/>
    <path d="M20 20Q42 40 58 31L69 22 72 19Q62 39 46 38Q30 36 20 20Z" fill="var(--shoe-rubber)"/>
    <path d="M11 39Q21 36 32 42L53 50Q72 50 99 35L114 39Q81 61 53 57L13 49Z" fill="var(--shoe-panel)"/>
    <path d="M7 53Q24 54 45 57Q61 60 80 56Q98 52 119 54Q162 59 187 49Q193 48 190 55Q181 68 158 70L113 71Q96 70 80 69Q64 73 49 73L14 72Q4 72 6 64Z"
      fill="var(--shoe-foam)" stroke="var(--shoe-rubber)" stroke-width="1.8"/>
    <path d="M7 68Q25 70 49 70Q60 71 78 66Q140 75 176 64L185 59Q180 68 163 71Q148 75 113 74L80 72 54 76 13 75Q8 75 7 68Z" fill="var(--shoe-rubber)"/>
    ${detail ? `<path d="m19 61 18 1m-13 3 18 1m22-2 9-2m60 0 12 0" stroke="var(--shoe-panel)" stroke-width="1.8"/>
    <path d="m64 26 12-7m-6 11 13-7m19 15 7-5m0 8 7-5" stroke="var(--shoe-rubber)" stroke-width="3.9"/>
    <path d="m64 25 12-7m-6 11 13-7m19 15 7-5m0 8 7-5" stroke="var(--shoe-lace)" stroke-width="2.1"/>
    <path d="m136 47 3 1m5 0 3 1m4 0 3 1m4 0 2 0" stroke="var(--shoe-panel)" stroke-width="1.6"/>` : ''}
    <g transform="translate(89 26) rotate(26)">
      <rect x="-12" y="-7.5" width="24" height="13" rx="3.7" fill="var(--shoe-core)" stroke="var(--shoe-rubber)" stroke-width="1.8"/>
      <path d="m-3-3 5 2-5 2Z" fill="var(--shoe-rubber)"/>
    </g>
  </g>`;
}

function attach(t) {
  return `
    <g transform="translate(6 25) scale(1.13)">${sneaker(true)}</g>
    <path d="M108 45 120 23H139" fill="none" stroke="var(--scene-accent)" stroke-width="1.6"/>
    ${label(117, 17, t('figure.laces'), { color: 'scene-accent', anchor: 'start', size: 12.5, weight: 650 })}
    <path d="M230 17v93" stroke="var(--border)" stroke-dasharray="2 4"/>
    <g transform="translate(241 21) scale(.25)">${sneaker()}
      <path d="M79 18 62 59l16 2 16-35Z" fill="var(--shoe-panel)" stroke="var(--shoe-rubber)" stroke-width="2"/>
      <rect x="74" y="18" width="15" height="10" rx="2" fill="var(--shoe-core)" transform="rotate(18 74 18)"/>
    </g>
    ${label(264, 57, t('figure.strap'), { anchor: 'middle', color: 'muted', size: 11.7 })}
    <g transform="translate(244 74) rotate(-10)">
      <path d="M0 7Q1 0 9 1Q16 3 21 3Q30-1 38 1Q46 3 46 9Q46 15 36 15Q23 10 10 15Q0 18 0 7Z"
        fill="var(--shoe-foam)" stroke="var(--shoe-rubber)" stroke-width="1.5"/>
      <rect x="6" y="5" width="10" height="6" rx="1.7" fill="var(--shoe-core)" stroke="var(--shoe-rubber)" stroke-width="1"/>
    </g>
    ${label(264, 104, t('figure.insole'), { anchor: 'middle', color: 'muted', size: 11.7 })}
    <path d="M16 128l4 4 8-9" fill="none" stroke="var(--ok)" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>
    ${label(34, 132, t('figure.orient'), { anchor: 'start', weight: 650, size: 12.5 })}`;
}

function cycle(t) {
  // Rotate around the toe at heel rise, and around the heel at first contact.
  const poses = [
    [7, 55, 0, 0, 0], [72, 55, 30, 177, 69], [135, 34, -6, 91, 43],
    [196, 55, -17, 14, 71], [257, 55, 0, 0, 0],
  ];
  return `
    <path d="M88 36Q148 -7 217 34" stroke="var(--part)" stroke-opacity=".5" stroke-width="1.5" stroke-dasharray="3 4" fill="none"/>
    <path d="m211 34 7 1-2-7" fill="none" stroke="var(--part)" stroke-opacity=".7" stroke-width="1.7"/>
    ${poses.map(([x, y, angle, pivotX, pivotY]) => `<g transform="translate(${x} ${y}) scale(.255) rotate(${angle} ${pivotX} ${pivotY})">${sneaker()}</g>`).join('')}
    <path d="M7 75H305" stroke="var(--border)" stroke-width="1.3"/>
    <rect x="7" y="81" width="298" height="7" rx="3.5" fill="var(--ok)"/>
    <path d="M63 81h181v7H63Z" fill="var(--part)"/>
    ${[
      [29, 'still'], [91, 'heel'], [156, 'swing'], [219, 'strike'], [279, 'still'],
    ].map(([x, key]) => label(x, 106, t('figure.' + key), { color: key === 'still' ? 'ok' : 'ink', size: 11, weight: 650 })).join('')}`;
}

function chain(t) {
  const boxes = [
    { x: 6, key: 'acc', path: 'M8 46h10l5-11 6 19 6-25 6 17h27' },
    { x: 117, key: 'speed', path: 'M8 51h9q5 0 10-10t14-10q7 0 13 10t14 10' },
    { x: 228, key: 'position', path: 'M8 53q17 0 26-10t16-10q6-2 18-2' },
  ];
  return `
    ${[99, 210].map(x => `
      ${label(x, 14, t('figure.integrate'), { color: 'muted', size: 10.8 })}
      <path d="M${x} 19v20" fill="none" stroke="var(--border)" stroke-dasharray="2 3"/>
      <path d="M${x - 12} 51h23m-6-5 6 5-6 5" stroke="var(--ink)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`).join('')}
    ${boxes.map(({ x, key, path }) => `<g transform="translate(${x} 22)">
      <rect width="78" height="61" rx="8" fill="var(--raised)" stroke="var(--border)" stroke-width="1.2"/>
      ${label(39, 18, t('figure.' + key), { weight: 650, size: 12.1 })}
      <path d="M8 53h61" fill="none" stroke="var(--border)"/>
      ${key === 'position' ? '<path d="M8 53q17 0 26-10t16-10q6-2 18-2v-7q-16 0-28 9T8 53Z" fill="var(--lin)" opacity=".4"/>' : ''}
      <path d="${path}" stroke="var(--ink)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    </g>`).join('')}
    <path d="M207 96Q238 96 259 88l-2 8Z" fill="var(--lin)" opacity=".65"/>
    ${label(302, 111, t('figure.error'), { anchor: 'end', color: 'lin', size: 12 })}`;
}

const FIGURES = Object.freeze({
  attach: { height: 142, draw: attach }, cycle: { height: 115, draw: cycle }, chain: { height: 117, draw: chain },
});

/** Build fresh translated labels when the page language changes. */
export function createFigure(name, t) {
  const figure = FIGURES[name];
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 312 ${figure.height}`);
  svg.setAttribute('width', '100%');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', t(`figure.${name}`));
  svg.style.display = 'block';
  svg.innerHTML = figure.draw(t);
  return svg;
}
