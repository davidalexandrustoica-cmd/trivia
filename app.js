// app.js — Application State, Custom Modals & Supabase Sync
let currentUser = null;
let userProfile = null;
let activeLeague = null;
let authMode = 'login';
let currentMatchMode = 'ranked';
let lastResultShareText = '';

function getTodayStr() {
  return new Date().toISOString().split('T')[0];
}

function getDailyKey() {
  if (!currentUser || !activeLeague) return null;
  return `poingo_daily_${currentUser.id}_${activeLeague.id}`;
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, 2600);
}

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

function closeModalOnBackdrop(event, id) {
  if (event.target.id === id) closeModal(id);
}

function showInfoModal(title, body) {
  closeModal('menu-modal');
  document.getElementById('info-modal-title').textContent = title;
  document.getElementById('info-modal-body').textContent = body;
  openModal('info-modal');
}

function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(screenId).classList.add('active');
}

function switchAuthTab(mode) {
  authMode = mode;
  document.getElementById('tab-login').classList.toggle('active', mode === 'login');
  document.getElementById('tab-signup').classList.toggle('active', mode === 'signup');
  document.getElementById('username-group').classList.toggle('hidden', mode === 'login');
  document.getElementById('auth-submit-btn').textContent = mode === 'login' ? 'Log In' : 'Create Account';
  document.getElementById('auth-error').classList.add('hidden');
}

async function handleAuth(e) {
  e.preventDefault();
  const email = document.getElementById('email-input').value.trim();
  const password = document.getElementById('password-input').value;
  const username = document.getElementById('username-input').value.trim();
  const errorEl = document.getElementById('auth-error');
  errorEl.classList.add('hidden');

  try {
    if (authMode === 'signup') {
      if (!username) throw new Error('Please choose a username.');
      const { data, error } = await supabaseClient.auth.signUp({ email, password });
      if (error) throw error;
      if (data.user) {
        const { error: profileErr } = await supabaseClient
          .from('profiles')
          .insert([{ id: data.user.id, username, trophies: 0 }]);
        if (profileErr) throw profileErr;
      }
    } else {
      const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
    await initUserSession();
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove('hidden');
  }
}

async function handleLogout() {
  closeModal('menu-modal');
  await supabaseClient.auth.signOut();
  currentUser = null;
  userProfile = null;
  activeLeague = null;
  showScreen('auth-screen');
}

async function initUserSession() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) {
    showScreen('auth-screen');
    return;
  }
  currentUser = session.user;

  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('*')
    .eq('id', currentUser.id)
    .single();

  if (profile) {
    userProfile = profile;
    renderLobby();
    await loadUserSquad();
    await loadRecentForm();
    showScreen('lobby-screen');
  }
}

function getArenaName(trophies) {
  if (trophies >= 500) return '💎 Diamond Summit';
  if (trophies >= 250) return '🔥 Gold Colosseum';
  if (trophies >= 100) return '⚡ Silver Circuit';
  return '🌱 Rookie Lounge';
}

function renderLobby() {
  const name = userProfile.username || 'Player';
  const trophies = userProfile.trophies || 0;
  document.getElementById('display-username').textContent = name;
  document.getElementById('settings-username').textContent = name;
  document.getElementById('user-avatar').textContent = name.charAt(0).toUpperCase();
  document.getElementById('display-trophies').textContent = trophies;
  document.getElementById('display-arena-title').textContent = getArenaName(trophies);
}

async function loadRecentForm() {
  const container = document.getElementById('recent-form-dots');
  container.innerHTML = '';

  const formKey = `poingo_form_${currentUser.id}`;
  const localForm = JSON.parse(localStorage.getItem(formKey) || '[]');

  for (let i = 0; i < 5; i++) {
    const dot = document.createElement('span');
    if (localForm[i] === 'W' || localForm[i] === 'L') {
      dot.className = `form-dot ${localForm[i] === 'W' ? 'win' : 'loss'}`;
      dot.textContent = localForm[i];
    } else {
      dot.className = 'form-dot empty';
      dot.textContent = '-';
    }
    container.appendChild(dot);
  }
}
async function loadUserSquad() {
  const { data: memberships } = await supabaseClient
    .from('league_members')
    .select('league_id, leagues(id, name, invite_code)')
    .eq('user_id', currentUser.id)
    .limit(1);

  if (memberships && memberships.length > 0 && memberships[0].leagues) {
    activeLeague = memberships[0].leagues;
    document.getElementById('no-squad-card').classList.add('hidden');
    document.getElementById('active-squad-preview').classList.remove('hidden');
    document.getElementById('squad-name-preview').textContent = activeLeague.name;
    document.getElementById('squad-name-display').textContent = activeLeague.name;
    document.getElementById('squad-invite-code').textContent = activeLeague.invite_code;
    await loadSquadLeaderboard();
  } else {
    activeLeague = null;
    document.getElementById('no-squad-card').classList.remove('hidden');
    document.getElementById('active-squad-preview').classList.add('hidden');
  }
}

function openSquadScreen() {
  if (!activeLeague) return;
  loadSquadLeaderboard();
  showScreen('squad-screen');
}

async function submitCreateSquad() {
  const input = document.getElementById('new-squad-name');
  const name = input.value.trim();
  if (!name) {
    showToast('Enter a squad name first');
    return;
  }

  const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
  const { data: league, error } = await supabaseClient
    .from('leagues')
    .insert([{ name, invite_code: inviteCode, created_by: currentUser.id }])
    .select()
    .single();

  if (error) {
    showToast(error.message);
    return;
  }

  await supabaseClient.from('league_members').insert([{
    league_id: league.id,
    user_id: currentUser.id,
    daily_score: 0
  }]);

  input.value = '';
  closeModal('create-squad-modal');
  showToast(`Squad "${name}" created!`);
  await loadUserSquad();
}

async function submitJoinSquad() {
  const input = document.getElementById('join-squad-code-input');
  const code = input.value.trim().toUpperCase();
  if (code.length < 4) {
    showToast('Enter a valid invite code');
    return;
  }

  const { data: league } = await supabaseClient
    .from('leagues')
    .select('*')
    .eq('invite_code', code)
    .single();

  if (!league) {
    showToast('Squad not found');
    return;
  }

  await supabaseClient.from('league_members').insert([{
    league_id: league.id,
    user_id: currentUser.id,
    daily_score: 0
  }]);

  input.value = '';
  closeModal('join-squad-modal');
  showToast(`Joined ${league.name}!`);
  await loadUserSquad();
}

async function loadSquadLeaderboard() {
  if (!activeLeague) return;
  const today = getTodayStr();
  const dailyKey = getDailyKey();

  const { data: members } = await supabaseClient
    .from('league_members')
    .select('user_id, daily_score, last_played, profiles(username, trophies)')
    .eq('league_id', activeLeague.id)
    .order('daily_score', { ascending: false });

  const listEl = document.getElementById('squad-leaderboard');
  const playBtn = document.getElementById('play-daily-btn');
  listEl.innerHTML = '';

  let playedToday = dailyKey && localStorage.getItem(dailyKey) === today;

  if (members) {
    members.forEach((m, idx) => {
      const isMe = m.user_id === currentUser.id;
      const uname = m.profiles?.username || 'Player';
      const displayScore = m.last_played === today ? m.daily_score : 0;

      if (isMe) {
        document.getElementById('squad-rank-preview').textContent = `Rank #${idx + 1} of ${members.length} • Tap to open`;
        if (m.last_played === today) playedToday = true;
      }

      const row = document.createElement('div');
      row.className = `lb-row ${isMe ? 'me' : ''}`;
      row.innerHTML = `
        <span>${idx === 0 ? '👑' : `#${idx + 1}`} ${uname}</span>
        <span class="lb-score">${displayScore} pts</span>
      `;
      listEl.appendChild(row);
    });
  }

  if (playBtn) {
    if (playedToday) {
      playBtn.disabled = true;
      playBtn.textContent = "✓ Played Today — Back Tomorrow";
      playBtn.style.opacity = "0.55";
      playBtn.style.cursor = "not-allowed";
    } else {
      playBtn.disabled = false;
      playBtn.textContent = "Play Today's Drop (5 Qs)";
      playBtn.style.opacity = "1";
      playBtn.style.cursor = "pointer";
    }
  }
}

function copyInviteCode() {
  if (!activeLeague) return;
  navigator.clipboard.writeText(activeLeague.invite_code);
  showToast(`Copied code: ${activeLeague.invite_code}`);
}

async function startMatch(mode) {
  currentMatchMode = mode;

  if (mode === 'daily' && activeLeague) {
    const today = getTodayStr();
    const dailyKey = getDailyKey();

    if (dailyKey && localStorage.getItem(dailyKey) === today) {
      showToast("You already played today's drop! Come back tomorrow.");
      return;
    }

    const { data: me } = await supabaseClient
      .from('league_members')
      .select('last_played')
      .eq('league_id', activeLeague.id)
      .eq('user_id', currentUser.id)
      .single();

    if (me && me.last_played === today) {
      if (dailyKey) localStorage.setItem(dailyKey, today);
      showToast("You already played today's drop! Come back tomorrow.");
      return;
    }
  }

  const { data: questions, error } = await supabaseClient
    .from('questions')
    .select('*')
    .limit(20);

  if (error || !questions || questions.length < 5) {
    showToast('Not enough questions in database');
    return;
  }

  const seen = new Set();
  const uniqueQuestions = questions.filter(q => {
    const key = (q.question_text || '').trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const selected = uniqueQuestions.sort(() => 0.5 - Math.random()).slice(0, 5);
  document.getElementById('quiz-mode-badge').textContent = mode === 'daily' ? 'DAILY DROP' : '1V1 DUEL';
  showScreen('quiz-screen');
  startQuizEngine(selected, onMatchComplete);
}

async function onMatchComplete(finalScore) {
  showScreen('results-screen');
  const oppBanner = document.getElementById('opponent-summary');

  if (currentMatchMode === 'daily') {
    const today = getTodayStr();
    const dailyKey = getDailyKey();
    if (dailyKey) localStorage.setItem(dailyKey, today);

    await supabaseClient
      .from('league_members')
      .update({ daily_score: finalScore, last_played: today })
      .eq('league_id', activeLeague.id)
      .eq('user_id', currentUser.id);

    document.getElementById('result-icon').textContent = '🔥';
    document.getElementById('result-title').textContent = 'Daily Drop Complete!';
    document.getElementById('result-subtitle').textContent = `Posted to ${activeLeague.name}`;
    document.getElementById('result-score').textContent = `${finalScore} pts`;
    document.getElementById('result-right-label').textContent = 'SQUAD';
    document.getElementById('result-right-value').textContent = activeLeague.name;
    oppBanner.classList.add('hidden');
    lastResultShareText = `I scored ${finalScore} pts on today's Poingo Squad Drop! Beat me in ${activeLeague.name}.`;
  } else {
    const { data: pastMatches } = await supabaseClient
      .from('matches')
      .select('score, profiles(username)')
      .neq('player_id', currentUser.id)
      .limit(10);

    let oppName = 'Alex_UK';
    let oppScore = Math.floor(Math.random() * 180) + 210;

    if (pastMatches && pastMatches.length > 0) {
      const pick = pastMatches[Math.floor(Math.random() * pastMatches.length)];
      oppName = pick.profiles?.username || 'Rival';
      oppScore = pick.score;
    }

    const won = finalScore >= oppScore;
    const formKey = `poingo_form_${currentUser.id}`;
    const localForm = JSON.parse(localStorage.getItem(formKey) || '[]');
    localForm.unshift(won ? 'W' : 'L');
    localStorage.setItem(formKey, JSON.stringify(localForm.slice(0, 5)));
    const delta = won ? 25 : -15;
    const newTrophies = Math.max(0, (userProfile.trophies || 0) + delta);

    await supabaseClient.from('matches').insert([{
      player_id: currentUser.id,
      score: finalScore,
      opponent_score: oppScore
    }]);

    await supabaseClient
      .from('profiles')
      .update({ trophies: newTrophies })
      .eq('id', currentUser.id);

    userProfile.trophies = newTrophies;

    document.getElementById('result-icon').textContent = won ? '🏆' : '⚔️';
    document.getElementById('result-title').textContent = won ? 'Victory!' : 'Defeat';
    document.getElementById('result-subtitle').textContent = `You ${finalScore} pts vs ${oppName} ${oppScore} pts`;
    document.getElementById('result-score').textContent = `${finalScore} pts`;
    document.getElementById('result-right-label').textContent = 'TROPHIES';
    document.getElementById('result-right-value').textContent = `${won ? '+25' : '-15'} 🏆 (${newTrophies})`;

    oppBanner.textContent = `Opponent: ${oppName} (${oppScore} pts) • ${getArenaName(newTrophies)}`;
    oppBanner.classList.remove('hidden');
    lastResultShareText = `I scored ${finalScore} pts in a 1v1 Poingo duel! Think you can beat me?`;
  }
}

function shareChallenge() {
  navigator.clipboard.writeText(lastResultShareText);
  showToast('Challenge copied to clipboard!');
}

async function returnToLobby() {
  renderLobby();
  await loadUserSquad();
  await loadRecentForm();
  showScreen('lobby-screen');
}

window.addEventListener('DOMContentLoaded', initUserSession);
