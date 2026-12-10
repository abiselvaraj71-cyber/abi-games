# Abi Games — AI-Powered Tic-Tac-Toe (X-O) Platform

A responsive, AI-styled Tic-Tac-Toe gaming platform by **Abi Games** featuring an authentication-first gateway, **Player vs Computer** (Easy, Medium, and unbeatable Minimax Hard AI), **2-Player Local Mode**, **User Accounts**, **Player Profiles**, **Match History**, and a **Global Leaderboard**.

## Project Structure

```text
xo-game/
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── backend/
│   ├── server.js
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   │   ├── authController.js
│   │   └── gameController.js
│   ├── middleware/
│   │   └── auth.js
│   ├── models/
│   │   └── store.js
│   └── routes/
│       ├── auth.js
│       └── game.js
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Features

- **Game Interface**: 3×3 responsive board, animated SVG X/O strokes, dynamic SVG winning-line overlay, turn indicator, synthesized Web Audio SFX toggle, and New Round / Reset Session controls.
- **Game Modes**:
  - **vs Computer**: Easy, Medium, and Hard (unbeatable Minimax with alpha-beta pruning), plus ability to play as `X` or `O`.
  - **2 Players**: Local pass-and-play with customizable Player O name.
- **User Accounts & Profiles**: Sign Up, Sign In (JWT + bcryptjs), persistent career stats (wins, losses, draws, win rate, streaks, Hard AI wins, points).
- **Global Leaderboard & Match History**: Ranked player table + visual 3×3 mini-board match cards.
- **Database Flexibility**: Uses **MongoDB** when `MONGO_URI` is provided, and automatically falls back to local JSON persistence (`data/db.json`) so it runs immediately without external database setup.

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. (Optional) Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Leave `MONGO_URI` blank to use automatic local JSON storage (`data/db.json`), or set a MongoDB connection string (local or Atlas).

3. Start the server:
   ```bash
   npm start
   ```

4. Open `http://localhost:3000` in your browser.
