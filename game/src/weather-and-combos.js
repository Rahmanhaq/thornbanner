// THORNBANNER — weather over the hedge and the combo chain.
// Every map fights under its own sky: rain drowns bowstrings, fog eats
// long shots, a storm makes everyone sloppy and crits likelier, high wind
// bends arrows but feeds a charge. The preview prices the weather in,
// honestly, before you commit. Kills and abilities in one player turn
// build a combo chain: each link adds +1 damage to the next strike
// (capped at +3), so the order you activate the company in is a plan,
// not a formality.

export const WEATHER = {
  clear: { name: 'Clear', icon: '☀', blurb: 'clear skies — no weather penalty' },
  rain: { name: 'Rain', icon: '🌧', blurb: 'rain: bows -10% hit' },
  fog: { name: 'Fog', icon: '🌫', blurb: 'fog: shots beyond 2 tiles -15% hit' },
  wind: { name: 'High Wind', icon: '🌬', blurb: 'wind: bows -5% hit, melee +5% hit' },
  storm: { name: 'Storm', icon: '⛈', blurb: 'storm: everyone -5% hit, crits +5%' },
};

// Hit/crit modifier the weather applies to one attacker at one distance,
// with the note the damage preview shows the player.
export function weatherMod(weather, attacker, dist) {
  const bow = attacker.maxRange > 1;
  switch (weather) {
    case 'rain':
      return bow ? { hit: -10, crit: 0, note: 'Rain -10% hit' }
        : { hit: 0, crit: 0, note: null };
    case 'fog':
      return dist > 2 ? { hit: -15, crit: 0, note: 'Fog -15% hit' }
        : { hit: 0, crit: 0, note: null };
    case 'wind':
      return bow ? { hit: -5, crit: 0, note: 'Wind -5% hit' }
        : { hit: 5, crit: 0, note: 'Wind +5% hit' };
    case 'storm':
      return { hit: -5, crit: 5, note: 'Storm -5% hit, crits +5%' };
    default:
      return { hit: 0, crit: 0, note: null };
  }
}

// Combo chain: kills and abilities this player turn feed the next strike.
export function comboBonus(combo) {
  return Math.min(3, Math.max(0, combo || 0));
}
