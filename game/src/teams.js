// teams.js — the two street crews of Neon Street Cup, their colours,
// formations and player names. Everything here is original: no real clubs,
// no licensed names, no copied kits.
export const TEAMS = [
  {
    id: 0,
    name: 'NEON VIPERS',
    short: 'VIP',
    primary: '#22e6ff',
    secondary: '#0a4d66',
    trim: '#e8ff47',
    keeper: '#ffcf3d',
    players: [
      { num: 1, name: 'Raka', role: 'GK' },
      { num: 4, name: 'Bimo', role: 'DF' },
      { num: 7, name: 'Sinta', role: 'DF' },
      { num: 9, name: 'Dimas', role: 'MF' },
      { num: 10, name: 'Nadia', role: 'FW' },
    ],
  },
  {
    id: 1,
    name: 'EMBER WOLVES',
    short: 'WOL',
    primary: '#ff5a3c',
    secondary: '#5c130a',
    trim: '#ffd23d',
    keeper: '#3dff8e',
    players: [
      { num: 1, name: 'Arka', role: 'GK' },
      { num: 3, name: 'Tari', role: 'DF' },
      { num: 5, name: 'Yoga', role: 'DF' },
      { num: 8, name: 'Laras', role: 'MF' },
      { num: 11, name: 'Fajar', role: 'FW' },
    ],
  },
];

// 5-a-side formation, in fractions of the pitch from the team's own goal.
// The team attacks to the right when `attackDir` is +1.
export function formationSpots(attackDir) {
  const spots = [
    { fx: 0.06, fy: 0.50, role: 'GK' },
    { fx: 0.24, fy: 0.28, role: 'DF' },
    { fx: 0.24, fy: 0.72, role: 'DF' },
    { fx: 0.44, fy: 0.50, role: 'MF' },
    { fx: 0.62, fy: 0.50, role: 'FW' },
  ];
  if (attackDir < 0) return spots.map((s) => ({ ...s, fx: 1 - s.fx }));
  return spots;
}

export const DIFFICULTY = {
  street: { label: 'STREET', aiSpeed: 0.82, aiError: 0.30, keeperSkill: 0.55, desc: 'Relaxed kickabout' },
  pro: { label: 'PRO', aiSpeed: 0.95, aiError: 0.16, keeperSkill: 0.72, desc: 'A real contest' },
  legend: { label: 'LEGEND', aiSpeed: 1.08, aiError: 0.07, keeperSkill: 0.86, desc: 'Neon Cup final pace' },
};

export const MODES = [
  { id: 'match', label: 'QUICK MATCH', desc: 'Two halves under the floodlights' },
  { id: 'golden', label: 'GOLDEN GOAL', desc: 'First goal wins. No mercy.' },
  { id: 'pens', label: 'PENALTY SHOOTOUT', desc: 'Five kicks each from the spot' },
];

export const LENGTHS = [
  { id: 60, label: '1 MIN / HALF' },
  { id: 120, label: '2 MIN / HALF' },
  { id: 240, label: '4 MIN / HALF' },
];
