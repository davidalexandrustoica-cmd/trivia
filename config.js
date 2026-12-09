// config.js
const SUPABASE_URL = 'https://crynjbokxsgrpqsnclzd.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_aA3LPJFoCvZbuqntUC2Q2g_7wcYAdJB';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Configurare Arene (Stil Clash Royale - ușor de extins oricând)
const ARENAS = [
  { level: 1, name: 'Rookie Lounge', minTrophies: 0, badge: '🌱' },
  { level: 2, name: 'Street Smart', minTrophies: 100, badge: '⚡' },
  { level: 3, name: 'Pub Quiz Pro', minTrophies: 250, badge: '🔥' },
  { level: 4, name: 'Mastermind', minTrophies: 500, badge: '👑' },
  { level: 5, name: 'Grand Encyclopedia', minTrophies: 1000, badge: '💎' }
];

function getArenaByTrophies(trophies) {
  let current = ARENAS[0];
  for (const arena of ARENAS) {
    if (trophies >= arena.minTrophies) {
      current = arena;
    }
  }
  return current;
}
