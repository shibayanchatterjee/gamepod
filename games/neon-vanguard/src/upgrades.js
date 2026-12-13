// Roguelite upgrade catalog offered on level-up

export const UPGRADE_CATALOG = [
  {
    id: 'multishot',
    name: 'Split Barrel',
    tag: 'WEAPON',
    maxRank: 4,
    describe: (rank) => `Fire +1 additional plasma bolt per volley (${rank + 1} total).`,
    apply: (player) => {
      player.multishot += 1;
    },
  },
  {
    id: 'firerate',
    name: 'Overclocked Core',
    tag: 'WEAPON',
    maxRank: 5,
    describe: () => 'Increase primary weapon fire rate by 18%.',
    apply: (player) => {
      player.fireRateMult *= 1.18;
    },
  },
  {
    id: 'damage',
    name: 'Plasma Capacitor',
    tag: 'WEAPON',
    maxRank: 5,
    describe: () => 'Increase all weapon and ability damage by 24%.',
    apply: (player) => {
      player.damageMult *= 1.24;
    },
  },
  {
    id: 'pierce',
    name: 'Railgun Slugs',
    tag: 'WEAPON',
    maxRank: 3,
    describe: () => 'Bolts pierce +1 extra hostile and gain +15% velocity.',
    apply: (player) => {
      player.pierce += 1;
      player.bulletSpeedMult *= 1.15;
    },
  },
  {
    id: 'orbitals',
    name: 'Aegis Sawblades',
    tag: 'ORBITAL',
    maxRank: 4,
    describe: (rank) =>
      rank === 1
        ? 'Deploy 2 orbiting plasma blades that shred nearby enemies.'
        : 'Add +1 orbital blade and increase rotation speed.',
    apply: (player) => {
      player.orbitals += rankIncrement(player.orbitals);
      player.orbitalSpeed += 0.45;
    },
  },
  {
    id: 'chain',
    name: 'Arc Conduit',
    tag: 'TECH',
    maxRank: 4,
    describe: (rank) => `Shots have a ${Math.min(75, 22 + rank * 13)}% chance to arc lightning to nearby foes.`,
    apply: (player) => {
      player.chainLevel += 1;
    },
  },
  {
    id: 'thrusters',
    name: 'Ion Thrusters',
    tag: 'MOBILITY',
    maxRank: 4,
    describe: () => 'Gain +14% flight speed and 18% faster Phase Dash recharge.',
    apply: (player) => {
      player.speed *= 1.14;
      player.dashCooldownMax *= 0.82;
    },
  },
  {
    id: 'magnet',
    name: 'Gravity Well',
    tag: 'UTILITY',
    maxRank: 4,
    describe: () => 'Expand XP plasma magnet radius by 45%.',
    apply: (player) => {
      player.magnetRadius *= 1.45;
    },
  },
  {
    id: 'hull',
    name: 'Nanite Plating',
    tag: 'DEFENSE',
    maxRank: 5,
    describe: () => 'Gain +25 Max Hull and immediately repair 35 Hull.',
    apply: (player) => {
      player.maxHp += 25;
      player.hp = Math.min(player.maxHp, player.hp + 35);
    },
  },
  {
    id: 'nova',
    name: 'Flux Dynamo',
    tag: 'SPECIAL',
    maxRank: 4,
    describe: () => 'EMP Nova charges 30% faster and expands 20% wider.',
    apply: (player) => {
      player.novaGainMult *= 1.3;
      player.novaRadius *= 1.2;
    },
  },
];

function rankIncrement(current) {
  return current === 0 ? 2 : 1;
}

export function pickUpgradeChoices(ranks, count = 3) {
  const available = UPGRADE_CATALOG.filter((u) => (ranks[u.id] || 0) < u.maxRank);
  // Shuffle Fisher-Yates
  for (let i = available.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [available[i], available[j]] = [available[j], available[i]];
  }
  return available.slice(0, count);
}
