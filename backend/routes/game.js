const express = require('express');
const gameController = require('../controllers/gameController');
const { optionalAuth, requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/matches', requireAuth, gameController.createMatch);
router.get('/matches', optionalAuth, gameController.listMatches);
router.delete('/matches', requireAuth, gameController.clearMyMatches);
router.get('/stats', optionalAuth, gameController.getStats);
router.get('/leaderboard', gameController.getLeaderboard);

module.exports = router;
