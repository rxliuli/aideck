import { ARCHETYPES, MODEL_COLORS, PERSONAS, normalizeRarity, type WrappedReport } from '@aideck/shared';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderOgSvg(report: WrappedReport): string {
  const p = PERSONAS[report.primaryModel];
  const arch = ARCHETYPES[report.archetypeId].en;
  const agents = report.agents
    .slice(0, 4)
    .map((a) => a.name)
    .join(' · ');

  const monthRects = report.monthlyDominant
    .map((m, i) => {
      const color = m ? MODEL_COLORS[m] : '#e2e8f0';
      const x = 64 + i * 88;
      return `<rect x="${x}" y="476" width="80" height="26" rx="6" fill="${color}" stroke="#1e192b" stroke-width="3"/>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#dff0ff"/>
      <stop offset="55%" stop-color="${p.accentSoft}"/>
      <stop offset="100%" stop-color="#fff6e8"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="20" y="20" width="1160" height="590" rx="30" fill="none" stroke="#1e192b" stroke-width="8"/>

  <rect x="64" y="58" width="280" height="46" rx="23" fill="#ffe066" stroke="#1e192b" stroke-width="4"/>
  <text x="204" y="88" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="800" font-size="22" fill="#1e192b">★ ${esc(normalizeRarity(report.rarity))} · AI DECK ${report.year}</text>

  <text x="64" y="200" font-family="system-ui, sans-serif" font-weight="900" font-size="92" fill="#1e192b">${esc(p.name)}</text>
  <text x="64" y="252" font-family="system-ui, sans-serif" font-weight="800" font-size="30" fill="${p.accentDeep}">SYNC ${report.syncPct}% · ${esc(p.role.en)} · ${esc(arch)}</text>

  <g font-family="system-ui, sans-serif">
    <rect x="64" y="294" width="248" height="124" rx="18" fill="#ffffff" stroke="#1e192b" stroke-width="4"/>
    <text x="86" y="334" font-size="18" font-weight="800" fill="#5b536e">ACTIVE DAYS</text>
    <text x="86" y="388" font-size="42" font-weight="900" fill="#1e192b">${report.activeDays}d</text>

    <rect x="336" y="294" width="248" height="124" rx="18" fill="#ffffff" stroke="#1e192b" stroke-width="4"/>
    <text x="358" y="334" font-size="18" font-weight="800" fill="#5b536e">PEAK HOUR</text>
    <text x="358" y="388" font-size="36" font-weight="900" fill="#1e192b">${esc(report.peakHourLabel)}</text>

    <rect x="608" y="294" width="248" height="124" rx="18" fill="#ffffff" stroke="#1e192b" stroke-width="4"/>
    <text x="630" y="334" font-size="18" font-weight="800" fill="#5b536e">LONGEST BATTLE</text>
    <text x="630" y="388" font-size="40" font-weight="900" fill="#1e192b">${report.longestBattle.turns} turns</text>

    <rect x="880" y="294" width="256" height="124" rx="18" fill="#ffffff" stroke="#1e192b" stroke-width="4"/>
    <text x="902" y="334" font-size="18" font-weight="800" fill="#5b536e">TOOL CALLS</text>
    <text x="902" y="388" font-size="38" font-weight="900" fill="#1e192b">${report.totalToolCalls.toLocaleString()}</text>
  </g>

  ${monthRects}

  <text x="64" y="556" font-family="ui-monospace, monospace" font-weight="700" font-size="22" fill="#5b536e">$ npx -y aideck  ·  ${esc(agents || 'Local Coding Agents')}</text>
</svg>`;
}
