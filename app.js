// app.js
let currentUser = null;
let currentProfile = null;
let currentLeague = null;
let authMode = 'login';
let lastShareText = '';

// Inițializare la încărcarea paginii
window.addEventListener('DOMContentLoaded', async () => {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) {
    currentUser = session.user;
    await loadDashboard();
  } else {
    showScreen('auth-screen');
  }
});

function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(screenId).classList.add('active');
}

// --- AUTH ---
function switchAuthTab(mode) {
  authMode = mode;
  document.getElementById('tab-login').classList.toggle('active', mode === 'login');
  document.getElementById('tab-signup').classList.toggle('active', mode === 'signup');
  document.getElementById('username-field').classList.toggle('hidden', mode === 'login');
  document.getElementById('auth-submit-btn').textContent = mode === 'login' ? 'Enter Arena' : 'Create Account';
  document.getElementById('auth-error').textContent = '';
}

async function handleAuth(e) {
  e.preventDefault();
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  const username = document.getElementById('auth-username').value.trim();
  const errorEl = document.getElementById('auth-error');
  errorEl.textContent = '';

  try {
    if (authMode === 'signup') {
      if (!username) throw new Error('Please choose a username.');
      const { data, error } = await supabaseClient.auth.signUp({ email, password });
      if (error) throw error;

      const colors = ['#7C5CFF', '#00E599', '#FF4D6D', '#3B82F6', '#F59E0B'];
      const randomColor = colors[Math.floor(Math.random() * colors.length)];

      const { error: profileError } = await supabaseClient.from('profiles').insert({
        id: data.user.id,
        username: username,
        avatar_color: randomColor
      });
      if (profileError) throw profileError;
      currentUser = data.user;
    } else {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
      currentUser = data.user;
    }

    await loadDashboard();
  } catch (err) {
    errorEl.textContent = err.message;
  }
}

async function handleLogout() {
  await supabaseClient.auth.signOut();
  currentUser = null;
  currentProfile = null;
  currentLeague = null;
  showScreen('auth-screen');
}

// --- DASHBOARD & LIGA GAȘTII ---
async function loadDashboard() {
  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('*')
    .eq('id', currentUser.id)
    .single();

  currentProfile = profile;
  const arena = getArenaByTrophies(profile.trophies);

  document.getElementById('user-avatar').textContent = profile.username[0].toUpperCase();
  document.getElementById('user-avatar').style.backgroundColor = profile.avatar_color;
  document.getElementById('user-name-display').textContent = profile.username;
  document.getElementById('user-arena-display').textContent = `${arena.badge} ${arena.name}`;
  document.getElementById('user-trophies').textContent = profile.trophies;
  document.getElementById('streak-display').textContent = `🔥 ${profile.daily_streak}d`;

  // Verifică dacă a jucat deja Daily-ul azi
  const today = new Date().toISOString().split('T')[0];
  const dailyBtn = document.getElementById('play-daily-btn');
  if (profile.last_daily_date === today) {
    dailyBtn.disabled = true;
    dailyBtn.textContent = '✅ Played Today (Come back tomorrow)';
  } else {
    dailyBtn.disabled = false;
    dailyBtn.textContent = "Play Today's Drop (5 Qs)";
  }

  // Verifică dacă aparține unei ligi
  const { data: membership } = await supabaseClient
    .from('league_members')
    .select('league_id, leagues(*)')
    .eq('user_id', currentUser.id)
    .limit(1)
    .maybeSingle();

  if (membership && membership.leagues) {
    currentLeague = membership.leagues;
    document.getElementById('no-league-view').classList.add('hidden');
    document.getElementById('active-league-view').classList.remove('hidden');
    document.getElementById('league-name').textContent = currentLeague.name;
    document.getElementById('league-code').textContent = currentLeague.invite_code;
    await loadLeaderboard(currentLeague.id);
  } else {
    document.getElementById('no-league-view').classList.remove('hidden');
    document.getElementById('active-league-view').classList.add('hidden');
  }

  showScreen('home-screen');
}

async function loadLeaderboard(leagueId) {
  const { data: members } = await supabaseClient
    .from('league_members')
    .select('weekly_points, user_id, profiles(username, trophies)')
    .eq('league_id', leagueId)
    .order('weekly_points', { ascending: false });

  const container = document.getElementById('leaderboard-list');
  container.innerHTML = '';

  members.forEach((m, index) => {
    const isMe = m.user_id === currentUser.id;
    const medal = index === 0 ? '👑' : `#${index + 1}`;
    const row = document.createElement('div');
    row.className = `lb-row ${isMe ? 'me' : ''}`;
    row.innerHTML = `
      <div class="lb-left">
        <span class="lb-rank">${medal}</span>
        <span>${m.profiles.username} <span class="muted small">(${m.profiles.trophies}🏆)</span></span>
      </div>
      <span class="lb-pts">${m.weekly_points} pts</span>
    `;
    container.appendChild(row);
  });
}

async function promptCreateLeague() {
  const name = prompt('Enter your Squad League name (e.g. The Boys):');
  if (!name || name.trim().length < 2) return;

  const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
  const { data: league, error } = await supabaseClient
    .from('leagues')
    .insert({ name: name.trim(), invite_code: inviteCode, created_by: currentUser.id })
    .select()
    .single();

  if (error) return alert(error.message);

  await supabaseClient.from('league_members').insert({
    league_id: league.id,
    user_id: currentUser.id,
    weekly_points: 0
  });

  await loadDashboard();
}

async function promptJoinLeague() {
  const code = prompt('Enter 6-character Squad Invite Code:');
  if (!code) return;

  const { data: league } = await supabaseClient
    .from('leagues')
    .select('*')
    .eq('invite_code', code.trim().toUpperCase())
    .maybeSingle();

  if (!league) return alert('Squad not found. Check the code!');

  await supabaseClient.from('league_members').insert({
    league_id: league.id,
    user_id: currentUser.id,
    weekly_points: 0
  });

  await loadDashboard();
}

function copyInviteCode() {
  if (!currentLeague) return;
  navigator.clipboard.writeText(currentLeague.invite_code);
  alert(`Invite code ${currentLeague.invite_code} copied! Send it to your friends.`);
}

// --- MOD 1: DAILY SQUAD DROP ---
async function startDailyGame() {
  const { data: allQuestions } = await supabaseClient.from('questions').select('*');
  if (!allQuestions || allQuestions.length < 5) return alert('Not enough questions in DB!');

  // Selectăm 5 întrebări deterministe pe ziua de azi (toți prietenii primesc aceleași întrebări)
  const daySeed = new Date().getDate();
  const shuffled = [...allQuestions].sort((a, b) => ((a.id.charCodeAt(0) + daySeed) % 7) - ((b.id.charCodeAt(0) + daySeed) % 7));
  const dailySet = shuffled.slice(0, 5);

  QuizEngine.start(dailySet, 'DAILY SQUAD DROP', async (result) => {
    const today = new Date().toISOString().split('T')[0];

    // Salvăm meciul și actualizăm profilul + punctele din ligă
    await supabaseClient.from('matches').insert({
      user_id: currentUser.id,
      mode: 'daily',
      score: result.score,
      trophy_change: 0
    });

    await supabaseClient
      .from('profiles')
      .update({
        last_daily_date: today,
        daily_streak: currentProfile.daily_streak + 1
      })
      .eq('id', currentUser.id);

    if (currentLeague) {
      const { data: currentMember } = await supabaseClient
        .from('league_members')
        .select('weekly_points')
        .eq('league_id', currentLeague.id)
        .eq('user_id', currentUser.id)
        .single();

      await supabaseClient
        .from('league_members')
        .update({ weekly_points: (currentMember?.weekly_points || 0) + result.score })
        .eq('league_id', currentLeague.id)
        .eq('user_id', currentUser.id);
    }

    showResultScreen({
      emoji: result.correctCount >= 4 ? '🔥' : '⚡',
      title: 'Daily Drop Complete!',
      subtitle: `You got ${result.correctCount}/${result.total} right`,
      score: `${result.score} pts`,
      trophies: `🔥 ${currentProfile.daily_streak + 1}d Streak`,
      shareMsg: `⚡ QUIZCLASH Daily Drop: I scored ${result.score} pts (${result.correctCount}/5)! Join my squad with code ${currentLeague?.invite_code || ''} and beat me!`
    });
  });
}

// --- MOD 2: RANKED 1V1 (STIL CLASH ROYALE GHOST BATTLE) ---
async function startRankedGame() {
  const { data: allQuestions } = await supabaseClient.from('questions').select('*');
  if (!allQuestions || allQuestions.length < 5) return alert('Not enough questions in DB!');

  const randomSet = [...allQuestions].sort(() => 0.5 - Math.random()).slice(0, 5);

  QuizEngine.start(randomSet, '1V1 RANKED DUEL', async (result) => {
    // Căutăm un Ghost Opponent real din baza de date sau generăm unul calibrat pe arena ta
    const { data: recentMatches } = await supabaseClient
      .from('matches')
      .select('score, profiles(username)')
      .eq('mode', 'ranked')
      .neq('user_id', currentUser.id)
      .limit(10);

    let opponentName = 'Alex_UK';
    let opponentScore = Math.floor(180 + Math.random() * 210);

    if (recentMatches && recentMatches.length > 0) {
      const pick = recentMatches[Math.floor(Math.random() * recentMatches.length)];
      opponentName = pick.profiles?.username || 'Rival';
      opponentScore = pick.score;
    }

    const won = result.score >= opponentScore;
    const trophyDelta = won ? 25 : -15;
    const newTrophies = Math.max(0, currentProfile.trophies + trophyDelta);
    const newArena = getArenaByTrophies(newTrophies);

    await supabaseClient.from('matches').insert({
      user_id: currentUser.id,
      mode: 'ranked',
      arena_level: newArena.level,
      score: result.score,
      trophy_change: trophyDelta
    });

    await supabaseClient
      .from('profiles')
      .update({ trophies: newTrophies, arena_level: newArena.level })
      .eq('id', currentUser.id);

    showResultScreen({
      emoji: won ? '🏆' : '💀',
      title: won ? 'Victory!' : 'Defeat!',
      subtitle: `You ${result.score} pts vs ${opponentName} ${opponentScore} pts`,
      score: `${result.score} pts`,
      trophies: won ? `+25 🏆 (${newTrophies})` : `-15 🏆 (${newTrophies})`,
      opponentHtml: `<strong>Opponent:</strong> ${opponentName} • <strong>${opponentScore} pts</strong><br><span class="muted small">Current Arena: ${newArena.badge} ${newArena.name}</span>`,
      shareMsg: `⚔️ I just ${won ? 'crushed' : 'battled'} ${opponentName} (${result.score} vs ${opponentScore}) in QUIZCLASH Ranked! Currently at ${newTrophies} 🏆.`
    });
  });
}

function showResultScreen({ emoji, title, subtitle, score, trophies, opponentHtml, shareMsg }) {
  document.getElementById('result-emoji').textContent = emoji;
  document.getElementById('result-title').textContent = title;
  document.getElementById('result-subtitle').textContent = subtitle;
  document.getElementById('final-score').textContent = score;
  document.getElementById('final-trophies').textContent = trophies;

  const oppBox = document.getElementById('opponent-comparison');
  if (opponentHtml) {
    oppBox.innerHTML = opponentHtml;
    oppBox.classList.remove('hidden');
  } else {
    oppBox.classList.add('hidden');
  }

  lastShareText = shareMsg;
  showScreen('result-screen');
}

function shareResult() {
  navigator.clipboard.writeText(lastShareText);
  alert('Result copied to clipboard! Paste it in your group chat.');
}

async function returnHome() {
  await loadDashboard();
}

// --- LEGAL & FAQ MODAL (GDPR / UE) ---
const LEGAL_CONTENT = {
  faq: {
    title: 'FAQ & Game Rules',
    html: `
      <h4>How does Daily Squad League work?</h4>
      <p>Every day, everyone in your squad gets the exact same 5 questions. You have 8 seconds per question—faster answers earn up to 100 points. One attempt per day!</p>
      <h4>How does 1v1 Ranked work?</h4>
      <p>Play unlimited 5-question duels to earn Trophies (+25 win / -15 loss) and unlock higher Arenas.</p>
      <h4>Why only 8 seconds per question?</h4>
      <p>To keep it fast, intense, and fair—no time to search answers online.</p>
    `
  },
  terms: {
    title: 'Terms & Conditions',
    html: `
      <h4>1. Fair Play</h4>
      <p>QUIZCLASH is built for fun competition. Using bots, scripts, or automated tools to manipulate scores or leaderboards is strictly prohibited and will result in account suspension.</p>
      <h4>2. Accounts</h4>
      <p>You are responsible for keeping your login credentials secure. Offensive usernames may be reset.</p>
      <h4>3. Service Availability</h4>
      <p>The game is provided "as is" and may be updated with new arenas, rules, and features over time.</p>
    `
  },
  privacy: {
    title: 'Privacy Policy (GDPR)',
    html: `
      <h4>1. Data We Collect</h4>
      <p>We only collect your email address (for authentication), chosen username, and gameplay statistics (scores, trophies, league membership).</p>
      <h4>2. Data Storage (EU)</h4>
      <p>All user data is securely stored on EU servers via Supabase with Row-Level Security enabled.</p>
      <h4>3. Your Rights</h4>
      <p>Under EU GDPR, you have the right to access or request complete deletion of your account and personal data at any time.</p>
    `
  }
};

function openLegalModal(type) {
  document.getElementById('modal-title').textContent = LEGAL_CONTENT[type].title;
  document.getElementById('modal-body').innerHTML = LEGAL_CONTENT[type].html;
  document.getElementById('legal-modal').classList.remove('hidden');
}

function closeLegalModal() {
  document.getElementById('legal-modal').classList.add('hidden');
}