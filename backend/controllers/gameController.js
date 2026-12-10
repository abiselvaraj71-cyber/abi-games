const store = require('../models/store');

const VALID_MODES = new Set(['pvp', 'ai']);
const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);
const VALID_WINNERS = new Set(['X', 'O', 'DRAW']);
const VALID_CELLS = new Set(['X', 'O', '']);

function validateMatchBody(body) {
  if (!body || typeof body !== 'object') {
    return 'Invalid request payload.';
  }

  const { mode, difficulty, playerSymbol, winner, board, winningLine, movesCount } = body;

  if (!VALID_MODES.has(mode)) {
    return 'Mode must be "pvp" or "ai".';
  }

  if (mode === 'ai' && !VALID_DIFFICULTIES.has(difficulty)) {
    return 'AI difficulty must be "easy", "medium", or "hard".';
  }

  if (playerSymbol !== undefined && playerSymbol !== 'X' && playerSymbol !== 'O') {
    return 'playerSymbol must be "X" or "O".';
  }

  if (!VALID_WINNERS.has(winner)) {
    return 'Winner must be "X", "O", or "DRAW".';
  }

  if (!Array.isArray(board) || board.length !== 9 || !board.every((c) => VALID_CELLS.has(c))) {
    return 'Board must be a 9-element array of "X", "O", or "".';
  }

  if (winningLine !== undefined && (!Array.isArray(winningLine) || !winningLine.every((n) => Number.isInteger(n) && n >= 0 && n <= 8))) {
    return 'winningLine must contain valid board indices (0–8).';
  }

  if (!Number.isInteger(movesCount) || movesCount < 1 || movesCount > 9) {
    return 'movesCount must be an integer between 1 and 9.';
  }

  return null;
}

async function createMatch(req, res) {
  try {
    const error = validateMatchBody(req.body);
    if (error) {
      return res.status(400).json({ error });
    }

    const {
      mode,
      difficulty = null,
      playerSymbol = 'X',
      opponentName = mode === 'ai' ? `CPU (${difficulty})` : 'Player O',
      winner,
      winningLine = [],
      board,
      movesCount,
      durationMs = 0
    } = req.body;

    const cleanOpponent = String(opponentName || '').trim().slice(0, 24) || (mode === 'ai' ? `CPU (${difficulty})` : 'Player O');

    const result = await store.recordMatch(
      {
        mode,
        difficulty: mode === 'ai' ? difficulty : null,
        playerSymbol,
        opponentName: cleanOpponent,
        winner,
        winningLine,
        board,
        movesCount,
        durationMs: Math.max(0, Math.round(Number(durationMs) || 0))
      },
      req.user ? req.user.id : null
    );

    return res.status(201).json(result);
  } catch (err) {
    console.error('[Game] createMatch error:', err);
    return res.status(500).json({ error: 'Failed to save match.' });
  }
}

async function listMatches(req, res) {
  try {
    const mineOnly = req.query.mine === 'true';
    if (mineOnly && !req.user) {
      return res.status(401).json({ error: 'Sign in to view your personal match history.' });
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
    const matches = await store.getMatches({
      userId: mineOnly ? req.user.id : null,
      limit
    });

    return res.json({ matches });
  } catch (err) {
    console.error('[Game] listMatches error:', err);
    return res.status(500).json({ error: 'Failed to load match history.' });
  }
}

async function getStats(req, res) {
  try {
    const global = await store.getGlobalStats();
    let userStats = null;

    if (req.user) {
      const userRecord = await store.findUserById(req.user.id);
      if (userRecord) {
        userStats = store.sanitizeUser(userRecord).stats;
      }
    }

    return res.json({ global, userStats });
  } catch (err) {
    console.error('[Game] getStats error:', err);
    return res.status(500).json({ error: 'Failed to load statistics.' });
  }
}

async function getLeaderboard(req, res) {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const leaderboard = await store.getLeaderboard(limit);
    return res.json({ leaderboard });
  } catch (err) {
    console.error('[Game] getLeaderboard error:', err);
    return res.status(500).json({ error: 'Failed to load leaderboard.' });
  }
}

async function clearMyMatches(req, res) {
  try {
    const deletedCount = await store.clearUserMatches(req.user.id);
    return res.json({ deletedCount });
  } catch (err) {
    console.error('[Game] clearMyMatches error:', err);
    return res.status(500).json({ error: 'Failed to clear match history.' });
  }
}

module.exports = {
  createMatch,
  listMatches,
  getStats,
  getLeaderboard,
  clearMyMatches
};
