(() => {
  'use strict';

  const WIN_PATTERNS = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6]
  ];

  const TOKEN_KEY = 'abi_games_token';
  const THEME_KEY = 'abi_games_theme';
  const VALID_THEMES = new Set(['aurora', 'matrix', 'light']);

  const state = {
    board: Array(9).fill(''),
    currentTurn: 'X',
    mode: 'ai', // 'ai' | 'pvp'
    difficulty: 'medium', // 'easy' | 'medium' | 'hard'
    playerSymbol: 'X',
    p2Name: 'Player O',
    gameOver: false,
    aiThinking: false,
    winningLine: [],
    movesCount: 0,
    roundStartedAt: Date.now(),
    soundEnabled: true,
    sessionScore: { X: 0, O: 0, DRAW: 0 },
    user: null,
    token: localStorage.getItem(TOKEN_KEY) || null,
    backendOnline: false,
    activeView: 'play',
    historyFilter: 'all',
    theme: localStorage.getItem(THEME_KEY) || 'aurora'
  };

  let aiTimerId = null;
  let audioCtx = null;

  const els = {
    authGate: document.getElementById('authGate'),
    appShell: document.getElementById('appShell'),
    gateStorageBadge: document.getElementById('gateStorageBadge'),
    storageBadge: document.getElementById('storageBadge'),
    themeChips: document.querySelectorAll('[data-theme-pick]'),

    gateTitle: document.getElementById('gateTitle'),
    gateSubtitle: document.getElementById('gateSubtitle'),
    tabLoginBtn: document.getElementById('tabLoginBtn'),
    tabRegisterBtn: document.getElementById('tabRegisterBtn'),
    authErrorBox: document.getElementById('authErrorBox'),
    loginForm: document.getElementById('loginForm'),
    registerForm: document.getElementById('registerForm'),
    loginIdentifier: document.getElementById('loginIdentifier'),
    loginPassword: document.getElementById('loginPassword'),
    regUsername: document.getElementById('regUsername'),
    regEmail: document.getElementById('regEmail'),
    regPassword: document.getElementById('regPassword'),

    navTabs: document.querySelectorAll('.nav-tab'),
    views: document.querySelectorAll('.view'),
    userProfileChip: document.getElementById('userProfileChip'),
    userAvatar: document.getElementById('userAvatar'),
    headerUsername: document.getElementById('headerUsername'),
    headerUserPoints: document.getElementById('headerUserPoints'),
    logoutBtn: document.getElementById('logoutBtn'),

    modeBtns: document.querySelectorAll('[data-mode]'),
    difficultyBtns: document.querySelectorAll('[data-difficulty]'),
    symbolBtns: document.querySelectorAll('[data-symbol]'),
    aiControls: document.getElementById('aiControls'),
    pvpControls: document.getElementById('pvpControls'),
    p2NameInput: document.getElementById('p2NameInput'),

    statusBanner: document.getElementById('statusBanner'),
    statusText: document.getElementById('statusText'),
    boardStage: document.querySelector('.board-stage'),
    cells: Array.from(document.querySelectorAll('.cell')),
    winLine: document.getElementById('winLine'),

    restartBtn: document.getElementById('restartBtn'),
    resetScoreBtn: document.getElementById('resetScoreBtn'),
    soundToggleBtn: document.getElementById('soundToggleBtn'),

    xLabel: document.getElementById('xLabel'),
    oLabel: document.getElementById('oLabel'),
    scoreX: document.getElementById('scoreX'),
    scoreDraw: document.getElementById('scoreDraw'),
    scoreO: document.getElementById('scoreO'),

    sidebarAccountTitle: document.getElementById('sidebarAccountTitle'),
    sidebarProfileBtn: document.getElementById('sidebarProfileBtn'),
    sidebarAccountBody: document.getElementById('sidebarAccountBody'),
    recentMatchesList: document.getElementById('recentMatchesList'),

    leaderboardBody: document.getElementById('leaderboardBody'),
    refreshLeaderboardBtn: document.getElementById('refreshLeaderboardBtn'),

    filterAllHistoryBtn: document.getElementById('filterAllHistoryBtn'),
    filterMyHistoryBtn: document.getElementById('filterMyHistoryBtn'),
    clearMyHistoryBtn: document.getElementById('clearMyHistoryBtn'),
    historyGrid: document.getElementById('historyGrid'),

    profileBigAvatar: document.getElementById('profileBigAvatar'),
    profileUsername: document.getElementById('profileUsername'),
    profileEmail: document.getElementById('profileEmail'),
    profileJoined: document.getElementById('profileJoined'),
    profilePoints: document.getElementById('profilePoints'),
    statGames: document.getElementById('statGames'),
    statWins: document.getElementById('statWins'),
    statLosses: document.getElementById('statLosses'),
    statDraws: document.getElementById('statDraws'),
    statWinRate: document.getElementById('statWinRate'),
    statStreak: document.getElementById('statStreak'),
    statBestStreak: document.getElementById('statBestStreak'),
    statHardWins: document.getElementById('statHardWins'),

    toast: document.getElementById('toast')
  };

  // --- Theme & Utilities ---

  function applyTheme(themeName) {
    const safeTheme = VALID_THEMES.has(themeName) ? themeName : 'aurora';
    state.theme = safeTheme;
    document.documentElement.setAttribute('data-theme', safeTheme);
    localStorage.setItem(THEME_KEY, safeTheme);
    els.themeChips.forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.themePick === safeTheme);
    });
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 2800);
  }

  function playTone(type) {
    if (!state.soundEnabled) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!audioCtx) audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const playNote = (freq, start, duration, gainVal = 0.06, wave = 'sine') => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(gainVal, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + duration);
      };

      if (type === 'X') {
        playNote(540, now, 0.09, 0.06, 'triangle');
      } else if (type === 'O') {
        playNote(400, now, 0.1, 0.06, 'sine');
      } else if (type === 'WIN') {
        playNote(523.25, now, 0.12, 0.07, 'triangle');
        playNote(659.25, now + 0.09, 0.12, 0.07, 'triangle');
        playNote(783.99, now + 0.18, 0.24, 0.08, 'triangle');
      } else if (type === 'DRAW') {
        playNote(330, now, 0.12, 0.05, 'sine');
        playNote(311, now + 0.12, 0.16, 0.05, 'sine');
      }
    } catch {
      // Ignore audio restriction errors
    }
  }

  function formatRelativeTime(iso) {
    if (!iso) return 'Just now';
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return new Date(iso).toLocaleDateString();
  }

  function capitalize(str) {
    return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
  }

  async function apiRequest(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (state.token) {
      headers.Authorization = `Bearer ${state.token}`;
    }

    const res = await fetch(path, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // --- Auth Gate & App Shell Transitions ---

  function setAuthTab(tab) {
    const isLogin = tab === 'login';
    els.tabLoginBtn.classList.toggle('active', isLogin);
    els.tabLoginBtn.setAttribute('aria-selected', String(isLogin));
    els.tabRegisterBtn.classList.toggle('active', !isLogin);
    els.tabRegisterBtn.setAttribute('aria-selected', String(!isLogin));
    els.loginForm.classList.toggle('hidden', !isLogin);
    els.registerForm.classList.toggle('hidden', isLogin);
    els.gateTitle.textContent = isLogin ? 'Sign In to Abi Games' : 'Create Your Abi Games Account';
    els.gateSubtitle.textContent = isLogin
      ? 'Authenticate to enter the game arena'
      : 'Join Abi Games to unlock AI battles & rankings';
    els.authErrorBox.classList.add('hidden');
  }

  function showAuthError(msg) {
    els.authErrorBox.textContent = msg;
    els.authErrorBox.classList.remove('hidden');
  }

  function showAuthGate() {
    clearTimeout(aiTimerId);
    state.user = null;
    els.appShell.classList.add('hidden');
    els.authGate.classList.remove('hidden');
    setAuthTab('login');
  }

  async function enterAppShell() {
    if (!state.user) {
      showAuthGate();
      return;
    }
    els.authGate.classList.add('hidden');
    els.appShell.classList.remove('hidden');
    renderUserUi();
    switchView('play');
    startNewRound();
    await refreshArenaData();
  }

  // --- Game Logic & Neural AI ---

  function checkBoardState(board) {
    for (const pattern of WIN_PATTERNS) {
      const [a, b, c] = pattern;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line: pattern };
      }
    }
    if (board.every((cell) => cell !== '')) {
      return { winner: 'DRAW', line: [] };
    }
    return { winner: null, line: [] };
  }

  function getAvailableMoves(board) {
    const moves = [];
    for (let i = 0; i < 9; i++) {
      if (board[i] === '') moves.push(i);
    }
    return moves;
  }

  function findWinningMove(board, symbol) {
    for (const i of getAvailableMoves(board)) {
      board[i] = symbol;
      const res = checkBoardState(board);
      board[i] = '';
      if (res.winner === symbol) return i;
    }
    return -1;
  }

  function minimax(board, depth, isMaximizing, aiSym, humanSym, alpha, beta) {
    const { winner } = checkBoardState(board);
    if (winner === aiSym) return 10 - depth;
    if (winner === humanSym) return depth - 10;
    if (winner === 'DRAW') return 0;

    const moves = getAvailableMoves(board);

    if (isMaximizing) {
      let best = -Infinity;
      for (const idx of moves) {
        board[idx] = aiSym;
        const score = minimax(board, depth + 1, false, aiSym, humanSym, alpha, beta);
        board[idx] = '';
        best = Math.max(best, score);
        alpha = Math.max(alpha, best);
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const idx of moves) {
        board[idx] = humanSym;
        const score = minimax(board, depth + 1, true, aiSym, humanSym, alpha, beta);
        board[idx] = '';
        best = Math.min(best, score);
        beta = Math.min(beta, best);
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  function chooseAiMove(board, difficulty, aiSym, humanSym) {
    const available = getAvailableMoves(board);
    if (available.length === 0) return -1;

    if (difficulty === 'easy') {
      if (Math.random() < 0.25) {
        const winMove = findWinningMove(board, aiSym);
        if (winMove !== -1) return winMove;
      }
      return available[Math.floor(Math.random() * available.length)];
    }

    if (difficulty === 'medium') {
      const winMove = findWinningMove(board, aiSym);
      if (winMove !== -1) return winMove;

      const blockMove = findWinningMove(board, humanSym);
      if (blockMove !== -1) return blockMove;

      if (Math.random() < 0.6) {
        if (board[4] === '') return 4;
        const corners = [0, 2, 6, 8].filter((i) => board[i] === '');
        if (corners.length > 0) {
          return corners[Math.floor(Math.random() * corners.length)];
        }
      }
      return available[Math.floor(Math.random() * available.length)];
    }

    if (available.length === 9) {
      const openings = [0, 2, 4, 6, 8];
      return openings[Math.floor(Math.random() * openings.length)];
    }

    let bestScore = -Infinity;
    let bestMoves = [];

    for (const idx of available) {
      board[idx] = aiSym;
      const score = minimax(board, 0, false, aiSym, humanSym, -Infinity, Infinity);
      board[idx] = '';

      if (score > bestScore) {
        bestScore = score;
        bestMoves = [idx];
      } else if (score === bestScore) {
        bestMoves.push(idx);
      }
    }

    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  // --- SVG Rendering ---

  function createSymbolSvg(symbol) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.classList.add('symbol-svg', symbol === 'X' ? 'symbol-x' : 'symbol-o');

    if (symbol === 'X') {
      const l1 = document.createElementNS(ns, 'line');
      l1.setAttribute('x1', '20');
      l1.setAttribute('y1', '20');
      l1.setAttribute('x2', '80');
      l1.setAttribute('y2', '80');

      const l2 = document.createElementNS(ns, 'line');
      l2.setAttribute('x1', '80');
      l2.setAttribute('y1', '20');
      l2.setAttribute('x2', '20');
      l2.setAttribute('y2', '80');

      svg.append(l1, l2);
    } else {
      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('cx', '50');
      circle.setAttribute('cy', '50');
      circle.setAttribute('r', '28');
      svg.appendChild(circle);
    }

    return svg;
  }

  function drawWinningLine(line) {
    if (!line || line.length !== 3) return;
    const stageRect = els.boardStage.getBoundingClientRect();
    if (!stageRect.width || !stageRect.height) return;

    const firstRect = els.cells[line[0]].getBoundingClientRect();
    const lastRect = els.cells[line[2]].getBoundingClientRect();

    let x1 = ((firstRect.left + firstRect.width / 2 - stageRect.left) / stageRect.width) * 300;
    let y1 = ((firstRect.top + firstRect.height / 2 - stageRect.top) / stageRect.height) * 300;
    let x2 = ((lastRect.left + lastRect.width / 2 - stageRect.left) / stageRect.width) * 300;
    let y2 = ((lastRect.top + lastRect.height / 2 - stageRect.top) / stageRect.height) * 300;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const pad = 16;
    x1 -= (dx / len) * pad;
    y1 -= (dy / len) * pad;
    x2 += (dx / len) * pad;
    y2 += (dy / len) * pad;

    els.winLine.classList.remove('animate');
    void els.winLine.getBoundingClientRect();
    els.winLine.setAttribute('x1', x1.toFixed(1));
    els.winLine.setAttribute('y1', y1.toFixed(1));
    els.winLine.setAttribute('x2', x2.toFixed(1));
    els.winLine.setAttribute('y2', y2.toFixed(1));
    els.winLine.classList.add('animate');
  }

  function clearWinningLine() {
    els.winLine.classList.remove('animate');
    els.winLine.setAttribute('x1', '0');
    els.winLine.setAttribute('y1', '0');
    els.winLine.setAttribute('x2', '0');
    els.winLine.setAttribute('y2', '0');
  }

  // --- Match Flow ---

  function getPlayerLabels() {
    const humanName = state.user ? state.user.username : 'Player';
    if (state.mode === 'ai') {
      const aiName = `Abi AI (${capitalize(state.difficulty)})`;
      return state.playerSymbol === 'X'
        ? { X: `${humanName} (X)`, O: `${aiName} (O)` }
        : { X: `${aiName} (X)`, O: `${humanName} (O)` };
    }
    const p2Name = (els.p2NameInput.value || '').trim() || 'Player O';
    return { X: humanName, O: p2Name };
  }

  function updateScoreLabels() {
    const labels = getPlayerLabels();
    els.xLabel.textContent = labels.X;
    els.oLabel.textContent = labels.O;
    els.scoreX.textContent = state.sessionScore.X;
    els.scoreDraw.textContent = state.sessionScore.DRAW;
    els.scoreO.textContent = state.sessionScore.O;
  }

  function updateStatusBanner(result = null) {
    els.statusBanner.className = 'status-banner';
    const labels = getPlayerLabels();

    if (result) {
      if (result.winner === 'DRAW') {
        els.statusBanner.classList.add('draw');
        els.statusText.textContent = "It's a Draw! Well played.";
      } else {
        els.statusBanner.classList.add('win');
        els.statusText.textContent = `${labels[result.winner]} wins the round!`;
      }
      return;
    }

    if (state.aiThinking) {
      els.statusBanner.classList.add(state.currentTurn === 'X' ? 'turn-x' : 'turn-o');
      els.statusText.textContent = `Abi AI (${capitalize(state.difficulty)}) is calculating...`;
      return;
    }

    els.statusBanner.classList.add(state.currentTurn === 'X' ? 'turn-x' : 'turn-o');
    els.statusText.textContent = `${labels[state.currentTurn]}'s Turn`;
  }

  function renderBoard() {
    const isAiTurn = state.mode === 'ai' && state.currentTurn !== state.playerSymbol;

    els.cells.forEach((cell, idx) => {
      const val = state.board[idx];
      const row = Math.floor(idx / 3) + 1;
      const col = (idx % 3) + 1;

      cell.classList.toggle('is-x', val === 'X');
      cell.classList.toggle('is-o', val === 'O');
      cell.classList.toggle('win-cell', state.winningLine.includes(idx));
      cell.disabled = !state.user || state.gameOver || state.aiThinking || isAiTurn || val !== '';
      cell.setAttribute('aria-label', `Row ${row} Column ${col}, ${val || 'empty'}`);

      if (val && cell.childElementCount === 0) {
        cell.appendChild(createSymbolSvg(val));
      } else if (!val && cell.childElementCount > 0) {
        cell.innerHTML = '';
      }
    });
  }

  function handleCellClick(index) {
    if (!state.user) return;
    if (state.gameOver || state.aiThinking || state.board[index] !== '') return;
    if (state.mode === 'ai' && state.currentTurn !== state.playerSymbol) return;
    applyMove(index);
  }

  function applyMove(index) {
    const symbol = state.currentTurn;
    state.board[index] = symbol;
    state.movesCount += 1;
    playTone(symbol);

    const outcome = checkBoardState(state.board);
    if (outcome.winner) {
      finishRound(outcome);
      return;
    }

    state.currentTurn = symbol === 'X' ? 'O' : 'X';
    renderBoard();
    updateStatusBanner();

    if (state.mode === 'ai' && state.currentTurn !== state.playerSymbol) {
      triggerAiMove();
    }
  }

  function triggerAiMove() {
    state.aiThinking = true;
    renderBoard();
    updateStatusBanner();

    const delay = state.difficulty === 'hard' ? 320 : 260;
    aiTimerId = setTimeout(() => {
      state.aiThinking = false;
      if (state.gameOver || !state.user) return;

      const aiSym = state.playerSymbol === 'X' ? 'O' : 'X';
      const moveIdx = chooseAiMove([...state.board], state.difficulty, aiSym, state.playerSymbol);
      if (moveIdx !== -1) {
        applyMove(moveIdx);
      }
    }, delay);
  }

  async function finishRound(outcome) {
    state.gameOver = true;
    state.aiThinking = false;
    state.winningLine = outcome.line;
    state.sessionScore[outcome.winner] += 1;

    renderBoard();
    updateScoreLabels();
    updateStatusBanner(outcome);

    if (outcome.winner === 'DRAW') {
      playTone('DRAW');
    } else {
      playTone('WIN');
      requestAnimationFrame(() => drawWinningLine(outcome.line));
    }

    const durationMs = Date.now() - state.roundStartedAt;
    const opponentName =
      state.mode === 'ai'
        ? `Abi AI (${capitalize(state.difficulty)})`
        : (els.p2NameInput.value || '').trim() || 'Player O';

    const payload = {
      mode: state.mode,
      difficulty: state.mode === 'ai' ? state.difficulty : null,
      playerSymbol: state.mode === 'ai' ? state.playerSymbol : 'X',
      opponentName,
      winner: outcome.winner,
      winningLine: outcome.line,
      board: [...state.board],
      movesCount: state.movesCount,
      durationMs
    };

    await persistMatch(payload);
  }

  function startNewRound() {
    clearTimeout(aiTimerId);
    state.board = Array(9).fill('');
    state.currentTurn = 'X';
    state.gameOver = false;
    state.aiThinking = false;
    state.winningLine = [];
    state.movesCount = 0;
    state.roundStartedAt = Date.now();

    clearWinningLine();
    els.cells.forEach((c) => {
      c.innerHTML = '';
      c.classList.remove('is-x', 'is-o', 'win-cell');
    });

    updateScoreLabels();
    renderBoard();
    updateStatusBanner();

    if (state.user && state.mode === 'ai' && state.playerSymbol === 'O') {
      triggerAiMove();
    }
  }

  // --- Persistence & Backend Sync ---

  async function persistMatch(payload) {
    if (!state.backendOnline || !state.user) return;

    try {
      const data = await apiRequest('/api/game/matches', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (data.user) {
        state.user = data.user;
        renderUserUi();
      }
      await Promise.all([refreshArenaData(), refreshActiveSecondaryView()]);
    } catch (err) {
      if (err.status === 401) {
        handleExpiredSession();
        return;
      }
      showToast(`Failed to sync match: ${err.message}`);
    }
  }

  async function checkHealth() {
    const badges = [els.gateStorageBadge, els.storageBadge];
    try {
      const data = await apiRequest('/api/health');
      state.backendOnline = Boolean(data.ok);
      const label = data.storage === 'mongodb' ? 'MongoDB Connected' : 'Local JSON';
      badges.forEach((b) => {
        b.textContent = label;
        b.classList.add('online');
        b.title = `Abi Games backend active (${data.storage})`;
      });
    } catch {
      state.backendOnline = false;
      badges.forEach((b) => {
        b.textContent = 'Server Offline';
        b.classList.remove('online');
        b.title = 'Start Node.js backend to sign in and play';
      });
    }
  }

  function handleExpiredSession() {
    state.token = null;
    localStorage.removeItem(TOKEN_KEY);
    showAuthGate();
    showToast('Session expired. Please sign in again.');
  }

  async function restoreSession() {
    if (!state.token || !state.backendOnline) {
      showAuthGate();
      return;
    }

    try {
      const data = await apiRequest('/api/auth/me');
      state.user = data.user;
      await enterAppShell();
    } catch {
      state.token = null;
      localStorage.removeItem(TOKEN_KEY);
      showAuthGate();
    }
  }

  async function refreshArenaData() {
    if (!state.backendOnline || !state.user) return;

    try {
      const [statsRes, matchesRes] = await Promise.all([
        apiRequest('/api/game/stats'),
        apiRequest('/api/game/matches?limit=5')
      ]);
      renderSidebarAccountStats(statsRes.userStats || state.user.stats);
      renderRecentMatches(matchesRes.matches || []);
    } catch (err) {
      console.warn('Arena refresh failed:', err.message);
    }
  }

  function renderSidebarAccountStats(userStats = {}) {
    els.sidebarAccountBody.innerHTML = '';
    const items = [
      { label: 'Career Wins', value: userStats.wins || 0 },
      { label: 'Points', value: userStats.points || 0 },
      { label: 'Best Streak', value: userStats.bestStreak || 0 },
      { label: 'Hard AI Wins', value: userStats.hardAiWins || 0 }
    ];

    for (const item of items) {
      const box = document.createElement('div');
      box.className = 'mini-stat';
      const span = document.createElement('span');
      span.textContent = item.label;
      const strong = document.createElement('strong');
      strong.textContent = String(item.value);
      box.append(span, strong);
      els.sidebarAccountBody.appendChild(box);
    }
  }

  function renderRecentMatches(matches) {
    els.recentMatchesList.innerHTML = '';
    if (!matches || matches.length === 0) {
      const p = document.createElement('p');
      p.className = 'empty-note';
      p.textContent = 'Play a round to record your first match.';
      els.recentMatchesList.appendChild(p);
      return;
    }

    for (const m of matches.slice(0, 5)) {
      const row = document.createElement('div');
      row.className = 'recent-item';

      const meta = document.createElement('div');
      meta.className = 'recent-meta';

      const title = document.createElement('strong');
      const modeTag =
        m.mode === 'ai'
          ? `vs Abi AI (${capitalize(m.difficulty)})`
          : `vs ${m.opponentName || 'Player O'}`;
      title.textContent = `${m.username || 'Player'} · ${modeTag}`;

      const sub = document.createElement('small');
      sub.textContent = `${m.movesCount} moves · ${formatRelativeTime(m.createdAt)}`;
      meta.append(title, sub);

      const pill = document.createElement('span');
      pill.className = 'result-pill';
      if (m.winner === 'DRAW') {
        pill.classList.add('draw');
        pill.textContent = 'Draw';
      } else {
        pill.classList.add(m.winner === 'X' ? 'win-x' : 'win-o');
        pill.textContent = `${m.winner} Won`;
      }

      row.append(meta, pill);
      els.recentMatchesList.appendChild(row);
    }
  }

  // --- Leaderboard, History & Profile Views ---

  async function loadLeaderboard() {
    if (!state.backendOnline) return;

    try {
      const data = await apiRequest('/api/game/leaderboard?limit=25');
      const rows = data.leaderboard || [];
      els.leaderboardBody.innerHTML = '';

      if (rows.length === 0) {
        els.leaderboardBody.innerHTML =
          '<tr><td colspan="7" class="empty-cell">No ranked players yet. Play a match to claim #1 on Abi Games!</td></tr>';
        return;
      }

      for (const entry of rows) {
        const tr = document.createElement('tr');
        if (state.user && state.user.id === entry.id) {
          tr.classList.add('is-me');
        }

        const tdRank = document.createElement('td');
        const rankSpan = document.createElement('span');
        rankSpan.className = `rank-badge ${entry.rank <= 3 ? `rank-${entry.rank}` : ''}`;
        rankSpan.textContent = `#${entry.rank}`;
        tdRank.appendChild(rankSpan);

        const tdPlayer = document.createElement('td');
        const strongName = document.createElement('strong');
        strongName.textContent = entry.username;
        tdPlayer.appendChild(strongName);
        if (state.user && state.user.id === entry.id) {
          const youTag = document.createElement('span');
          youTag.className = 'badge';
          youTag.style.marginLeft = '0.45rem';
          youTag.textContent = 'You';
          tdPlayer.appendChild(youTag);
        }

        const tdPoints = document.createElement('td');
        const ptsStrong = document.createElement('strong');
        ptsStrong.className = 'text-gold';
        ptsStrong.textContent = String(entry.points);
        tdPoints.appendChild(ptsStrong);

        const tdRecord = document.createElement('td');
        tdRecord.textContent = `${entry.wins} / ${entry.losses} / ${entry.draws}`;

        const tdRate = document.createElement('td');
        tdRate.textContent = `${entry.winRate}%`;

        const tdHard = document.createElement('td');
        tdHard.textContent = String(entry.hardAiWins);

        const tdStreak = document.createElement('td');
        tdStreak.textContent = String(entry.bestStreak);

        tr.append(tdRank, tdPlayer, tdPoints, tdRecord, tdRate, tdHard, tdStreak);
        els.leaderboardBody.appendChild(tr);
      }
    } catch (err) {
      els.leaderboardBody.innerHTML = `<tr><td colspan="7" class="empty-cell">${err.message}</td></tr>`;
    }
  }

  async function loadHistory() {
    els.clearMyHistoryBtn.classList.toggle(
      'hidden',
      !(state.historyFilter === 'mine' && state.user && state.backendOnline)
    );

    if (!state.backendOnline) return;

    try {
      const query = state.historyFilter === 'mine' ? '?mine=true&limit=40' : '?limit=40';
      const data = await apiRequest(`/api/game/matches${query}`);
      renderHistoryCards(data.matches || []);
    } catch (err) {
      els.historyGrid.innerHTML = '';
      const p = document.createElement('p');
      p.className = 'empty-note';
      p.textContent = err.message;
      els.historyGrid.appendChild(p);
    }
  }

  function renderHistoryCards(matches) {
    els.historyGrid.innerHTML = '';
    if (!matches || matches.length === 0) {
      const p = document.createElement('p');
      p.className = 'empty-note';
      p.textContent = 'No matches recorded yet.';
      els.historyGrid.appendChild(p);
      return;
    }

    for (const m of matches) {
      const card = document.createElement('article');
      card.className = 'history-card';

      const miniBoard = document.createElement('div');
      miniBoard.className = 'mini-board';
      const winSet = new Set(m.winningLine || []);

      (m.board || Array(9).fill('')).forEach((val, idx) => {
        const cell = document.createElement('div');
        cell.className = 'mini-cell';
        if (val === 'X') cell.classList.add('x');
        if (val === 'O') cell.classList.add('o');
        if (winSet.has(idx)) cell.classList.add('win');
        cell.textContent = val;
        miniBoard.appendChild(cell);
      });

      const info = document.createElement('div');
      info.className = 'history-info';

      const top = document.createElement('div');
      top.className = 'history-info-top';

      const name = document.createElement('strong');
      name.textContent = m.username || 'Player';

      const pill = document.createElement('span');
      pill.className = 'result-pill';
      if (m.winner === 'DRAW') {
        pill.classList.add('draw');
        pill.textContent = 'Draw';
      } else {
        pill.classList.add(m.winner === 'X' ? 'win-x' : 'win-o');
        pill.textContent = `${m.winner} Won`;
      }
      top.append(name, pill);

      const modeLine = document.createElement('p');
      modeLine.textContent =
        m.mode === 'ai'
          ? `vs Abi AI (${capitalize(m.difficulty)}) · Played ${m.playerSymbol || 'X'}`
          : `2P Local · vs ${m.opponentName || 'Player O'}`;

      const metaLine = document.createElement('p');
      const secs = ((m.durationMs || 0) / 1000).toFixed(1);
      metaLine.textContent = `${m.movesCount} moves · ${secs}s · ${formatRelativeTime(m.createdAt)}`;

      info.append(top, modeLine, metaLine);
      card.append(miniBoard, info);
      els.historyGrid.appendChild(card);
    }
  }

  function renderProfileView() {
    if (!state.user) return;
    const u = state.user;
    const s = u.stats || {};
    const winRate = s.gamesPlayed > 0 ? Math.round((s.wins / s.gamesPlayed) * 100) : 0;

    els.profileBigAvatar.textContent = u.username.charAt(0).toUpperCase();
    els.profileUsername.textContent = u.username;
    els.profileEmail.textContent = u.email;
    els.profileJoined.textContent = u.createdAt
      ? `Abi Games Member · Joined ${new Date(u.createdAt).toLocaleDateString()}`
      : 'Abi Games Member';
    els.profilePoints.textContent = String(s.points || 0);
    els.statGames.textContent = String(s.gamesPlayed || 0);
    els.statWins.textContent = String(s.wins || 0);
    els.statLosses.textContent = String(s.losses || 0);
    els.statDraws.textContent = String(s.draws || 0);
    els.statWinRate.textContent = `${winRate}%`;
    els.statStreak.textContent = String(s.currentStreak || 0);
    els.statBestStreak.textContent = String(s.bestStreak || 0);
    els.statHardWins.textContent = String(s.hardAiWins || 0);
  }

  function renderUserUi() {
    if (!state.user) return;
    els.userAvatar.textContent = state.user.username.charAt(0).toUpperCase();
    els.headerUsername.textContent = state.user.username;
    els.headerUserPoints.textContent = `${state.user.stats?.points || 0} pts`;
    els.sidebarAccountTitle.textContent = `${state.user.username}'s Stats`;
    updateScoreLabels();
    renderProfileView();
  }

  async function refreshActiveSecondaryView() {
    if (state.activeView === 'leaderboard') await loadLeaderboard();
    else if (state.activeView === 'history') await loadHistory();
    else if (state.activeView === 'profile') renderProfileView();
  }

  function switchView(viewName) {
    if (!state.user) {
      showAuthGate();
      return;
    }
    state.activeView = viewName;
    els.navTabs.forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.view === viewName);
    });
    els.views.forEach((view) => {
      view.classList.toggle('active', view.id === `view-${viewName}`);
    });

    if (viewName === 'leaderboard') loadLeaderboard();
    if (viewName === 'history') loadHistory();
    if (viewName === 'profile') renderProfileView();
  }

  // --- Event Listeners ---

  function bindEvents() {
    els.themeChips.forEach((chip) => {
      chip.addEventListener('click', () => applyTheme(chip.dataset.themePick));
    });

    els.cells.forEach((cell) => {
      cell.addEventListener('click', () => {
        handleCellClick(Number(cell.dataset.index));
      });
    });

    els.navTabs.forEach((tab) => {
      tab.addEventListener('click', () => switchView(tab.dataset.view));
    });

    document.querySelectorAll('[data-view-jump]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.viewJump));
    });

    document.querySelector('[data-nav="play"]').addEventListener('click', (e) => {
      e.preventDefault();
      switchView('play');
    });

    els.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        els.modeBtns.forEach((b) => b.classList.toggle('active', b === btn));
        els.aiControls.classList.toggle('hidden', state.mode !== 'ai');
        els.pvpControls.classList.toggle('hidden', state.mode !== 'pvp');
        startNewRound();
      });
    });

    els.difficultyBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.difficulty = btn.dataset.difficulty;
        els.difficultyBtns.forEach((b) => b.classList.toggle('active', b === btn));
        startNewRound();
      });
    });

    els.symbolBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.playerSymbol = btn.dataset.symbol;
        els.symbolBtns.forEach((b) => b.classList.toggle('active', b === btn));
        startNewRound();
      });
    });

    els.p2NameInput.addEventListener('input', updateScoreLabels);
    els.restartBtn.addEventListener('click', startNewRound);

    els.resetScoreBtn.addEventListener('click', () => {
      state.sessionScore = { X: 0, O: 0, DRAW: 0 };
      updateScoreLabels();
      startNewRound();
      showToast('Session scoreboard reset.');
    });

    els.soundToggleBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      els.soundToggleBtn.textContent = state.soundEnabled ? 'SFX: On' : 'SFX: Off';
      els.soundToggleBtn.setAttribute('aria-pressed', String(state.soundEnabled));
    });

    els.userProfileChip.addEventListener('click', () => switchView('profile'));
    els.sidebarProfileBtn.addEventListener('click', () => switchView('profile'));

    els.logoutBtn.addEventListener('click', () => {
      state.token = null;
      state.sessionScore = { X: 0, O: 0, DRAW: 0 };
      localStorage.removeItem(TOKEN_KEY);
      showAuthGate();
      showToast('Signed out of Abi Games.');
    });

    els.tabLoginBtn.addEventListener('click', () => setAuthTab('login'));
    els.tabRegisterBtn.addEventListener('click', () => setAuthTab('register'));

    els.loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!state.backendOnline) {
        showAuthError('Abi Games server is offline. Please start the backend server first.');
        return;
      }
      els.authErrorBox.classList.add('hidden');
      try {
        const data = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            identifier: els.loginIdentifier.value.trim(),
            password: els.loginPassword.value
          })
        });
        state.token = data.token;
        state.user = data.user;
        localStorage.setItem(TOKEN_KEY, data.token);
        els.loginForm.reset();
        await enterAppShell();
        showToast(`Welcome back to Abi Games, ${data.user.username}!`);
      } catch (err) {
        showAuthError(err.message);
      }
    });

    els.registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!state.backendOnline) {
        showAuthError('Abi Games server is offline. Please start the backend server first.');
        return;
      }
      els.authErrorBox.classList.add('hidden');
      try {
        const data = await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            username: els.regUsername.value.trim(),
            email: els.regEmail.value.trim(),
            password: els.regPassword.value
          })
        });
        state.token = data.token;
        state.user = data.user;
        localStorage.setItem(TOKEN_KEY, data.token);
        els.registerForm.reset();
        await enterAppShell();
        showToast(`Welcome to Abi Games, ${data.user.username}!`);
      } catch (err) {
        showAuthError(err.message);
      }
    });

    els.refreshLeaderboardBtn.addEventListener('click', loadLeaderboard);

    els.filterAllHistoryBtn.addEventListener('click', () => {
      state.historyFilter = 'all';
      els.filterAllHistoryBtn.classList.add('active');
      els.filterMyHistoryBtn.classList.remove('active');
      loadHistory();
    });

    els.filterMyHistoryBtn.addEventListener('click', () => {
      state.historyFilter = 'mine';
      els.filterMyHistoryBtn.classList.add('active');
      els.filterAllHistoryBtn.classList.remove('active');
      loadHistory();
    });

    els.clearMyHistoryBtn.addEventListener('click', async () => {
      try {
        const data = await apiRequest('/api/game/matches', { method: 'DELETE' });
        showToast(`Cleared ${data.deletedCount} match record(s).`);
        await Promise.all([loadHistory(), refreshArenaData()]);
      } catch (err) {
        showToast(err.message);
      }
    });

    window.addEventListener('resize', () => {
      if (state.gameOver && state.winningLine.length === 3) {
        drawWinningLine(state.winningLine);
      }
    });
  }

  // --- Bootstrap ---

  async function init() {
    applyTheme(state.theme);
    bindEvents();
    await checkHealth();
    await restoreSession();
  }

  init();
})();
