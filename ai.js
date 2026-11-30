/*
 * TRANSITUS AI ENGINE
 * Strategic search with minimax and alpha-beta pruning.
 *
 * Board: 64 squares, row-major order.
 * "W" = White, "B" = Black, null = empty.
 *
 * Movement:
 * White moves up; Black moves down.
 * Both may move one square sideways.
 * No backward moves, diagonals, jumping, or capturing.
 */

(function () {
  "use strict";

  const SIZE = 8;
  const EMPTY = null;

  function opponent(color) {
    return color === "W" ? "B" : "W";
  }

  function goalRow(color) {
    return color === "W" ? 0 : 7;
  }

  function legalMoves(board, from) {
    const piece = board[from];
    if (piece !== "W" && piece !== "B") return [];

    const row = Math.floor(from / SIZE);
    const col = from % SIZE;
    const forward = piece === "W" ? -1 : 1;

    const candidates = [
      [row + forward, col],
      [row, col - 1],
      [row, col + 1]
    ];

    return candidates
      .filter(([r, c]) =>
        r >= 0 && r < SIZE &&
        c >= 0 && c < SIZE
      )
      .map(([r, c]) => r * SIZE + c)
      .filter(to => board[to] === EMPTY)
      .map(to => ({ from, to }));
  }

  function allLegalMoves(board, color) {
    const moves = [];

    for (let from = 0; from < SIZE * SIZE; from++) {
      if (board[from] !== color) continue;
      moves.push(...legalMoves(board, from));
    }

    return moves;
  }

  function applyMove(board, move) {
    const next = board.slice();
    next[move.to] = next[move.from];
    next[move.from] = EMPTY;
    return next;
  }

  function hasReachedGoal(board, color) {
    const row = goalRow(color);
    const start = row * SIZE;

    for (let col = 0; col < SIZE; col++) {
      if (board[start + col] === color) return true;
    }

    return false;
  }

  function evaluate(board, perspective) {
    const enemy = opponent(perspective);

    // A reached goal is the most important outcome.
    if (hasReachedGoal(board, perspective)) return 100000;
    if (hasReachedGoal(board, enemy)) return -100000;

    const myMoves = allLegalMoves(board, perspective);
    const enemyMoves = allLegalMoves(board, enemy);

    // A player with no legal move loses under Transitus rules.
    if (myMoves.length === 0) return -90000;
    if (enemyMoves.length === 0) return 90000;

    let score = 0;

    for (let i = 0; i < SIZE * SIZE; i++) {
      const piece = board[i];
      if (!piece) continue;

      const row = Math.floor(i / SIZE);
      const col = i % SIZE;

      const progress = piece === "W" ? 7 - row : row;
      const centerBonus = 3.5 - Math.abs(3.5 - col);

      let value = progress * 12 + centerBonus * 2;

      // Reward pieces that have room to advance.
      const forward = piece === "W" ? -1 : 1;
      const nextRow = row + forward;

      if (
        nextRow >= 0 && nextRow < SIZE &&
        board[nextRow * SIZE + col] === EMPTY
      ) {
        value += 5;
      }

      // Encourage mobility without letting it dominate progress.
      const mobility = legalMoves(board, i).length;
      value += mobility * 2;

      score += piece === perspective ? value : -value;
    }

    score += myMoves.length * 2;
    score -= enemyMoves.length * 2;

    return score;
  }

function orderMoves(board, moves, perspective, maximizing) {
  return moves.slice().sort((a, b) => {
    function movePriority(move) {
      const piece = board[move.from];

      const oldRow = Math.floor(move.from / SIZE);
      const oldCol = move.from % SIZE;
      const newRow = Math.floor(move.to / SIZE);
      const newCol = move.to % SIZE;

      const progress = piece === "W"
        ? oldRow - newRow
        : newRow - oldRow;

      const oldCenter = 3.5 - Math.abs(3.5 - oldCol);
      const newCenter = 3.5 - Math.abs(3.5 - newCol);

      const sign = piece === perspective ? 1 : -1;

      let score = sign * (
        progress * 100 +
        (newCenter - oldCenter) * 2
      );

      if (newRow === goalRow(piece)) {
        score += sign * 100000;
      }

      return score;
    }

    const difference =
      movePriority(b) - movePriority(a);

    return maximizing ? difference : -difference;
  });
}


function minimax(
  board,
  depth,
  alpha,
  beta,
  maximizing,
  perspective,
  transpositionTable
) {
  const enemy = opponent(perspective);

  if (
    depth === 0 ||
    hasReachedGoal(board, "W") ||
    hasReachedGoal(board, "B")
  ) {
    return evaluate(board, perspective);
  }

  const originalAlpha = alpha;
  const originalBeta = beta;

  const key =
    board.map(piece => piece || "-").join("") +
    (maximizing ? "|M" : "|m");

  const cached = transpositionTable.get(key);

  if (cached && cached.depth >= depth) {
    if (cached.flag === "exact") {
      return cached.score;
    }

    if (cached.flag === "lower") {
      alpha = Math.max(alpha, cached.score);
    } else if (cached.flag === "upper") {
      beta = Math.min(beta, cached.score);
    }

    if (alpha >= beta) {
      return cached.score;
    }
  }

  const color = maximizing ? perspective : enemy;
  const moves = allLegalMoves(board, color);

  if (moves.length === 0) {
    return maximizing ? -90000 - depth : 90000 + depth;
  }

  const orderedMoves = orderMoves(
    board,
    moves,
    perspective,
    maximizing
  );

  let best = maximizing ? -Infinity : Infinity;

  for (const move of orderedMoves) {
    const value = minimax(
      applyMove(board, move),
      depth - 1,
      alpha,
      beta,
      !maximizing,
      perspective,
      transpositionTable
    );

    if (maximizing) {
      best = Math.max(best, value);
      alpha = Math.max(alpha, best);
    } else {
      best = Math.min(best, value);
      beta = Math.min(beta, best);
    }

    if (beta <= alpha) break;
  }

  let flag = "exact";

  if (best <= originalAlpha) {
    flag = "upper";
  } else if (best >= originalBeta) {
    flag = "lower";
  }

  if (
    !transpositionTable.has(key) &&
    transpositionTable.size >= 100000
  ) {
    const oldestKey = transpositionTable.keys().next().value;
    transpositionTable.delete(oldestKey);
  }

  transpositionTable.set(key, {
    depth,
    score: best,
    flag
  });

  return best;
}

    board,
    depth,
    alpha,
    beta,
    maximizing,
    perspective
  ) {
    const enemy = opponent(perspective);

    if (
      depth === 0 ||
      hasReachedGoal(board, "W") ||
      hasReachedGoal(board, "B")
    ) {
      return evaluate(board, perspective);
    }

    const color = maximizing ? perspective : enemy;
    const moves = allLegalMoves(board, color);
    const orderedMoves = orderMoves(
  board,
  moves,
  perspective,
  maximizing
);

    if (moves.length === 0) {
      // The player to move loses.
      return maximizing ? -90000 - depth : 90000 + depth;
    }

    if (maximizing) {
      let best = -Infinity;

for (const move of orderedMoves) {
        const value = minimax(
          applyMove(board, move),
          depth - 1,
          alpha,
          beta,
          false,
          perspective
        );

        best = Math.max(best, value);
        alpha = Math.max(alpha, best);

        if (beta <= alpha) break;
      }

      return best;
    }

    let best = Infinity;

for (const move of orderedMoves) {
      const value = minimax(
        applyMove(board, move),
        depth - 1,
        alpha,
        beta,
        true,
        perspective
      );

      best = Math.min(best, value);
      beta = Math.min(beta, best);

      if (beta <= alpha) break;
    }

    return best;
  }
function hashSeed(seed, board, color) {
  const text = String(seed) + "|" + color + "|" + board.join("");
  let hash = 2166136261;

  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function seededRandom(seed) {
  let state = seed >>> 0;

  return function () {
    state += 0x6D2B79F5;

    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function chooseMove(board, color, options = {}) {
  if (!Array.isArray(board) || board.length !== 64) {
    throw new Error("Invalid board.");
  }

  if (color !== "W" && color !== "B") {
    throw new Error("Invalid color.");
  }

  const depth = Math.max(1, Math.min(25, options.depth || 3));

  // Elo controls how close a move must be to the best move.
  const elo = Math.max(
    100,
    Math.min(4000, Number(options.elo) || 1500)
  );

  const weakness = (4000 - elo) / 3900;
  const tolerance = 3 + 97 * weakness * weakness;

  const moves = allLegalMoves(board, color);

  if (moves.length === 0) {
    return null;
  }

  // Each match should supply its own seed.
  const seed = options.seed ?? Math.floor(Math.random() * 4294967296);

  const random = seededRandom(hashSeed(seed, board, color));
  const transpositionTable = new Map();

  const scoredMoves = moves.map(move => {
    const nextBoard = applyMove(board, move);

   const score = minimax(
  nextBoard,
  depth - 1,
  -Infinity,
  Infinity,
  false,
  color,
  transpositionTable
);

    return {
      move,
      score
    };
  });

  // Find the strongest move.
  const bestScore = Math.max(
    ...scoredMoves.map(item => item.score)
  );

  // Never sacrifice a forced win or choose a worse forced outcome
  // just to introduce Elo-based mistakes.
  const margin = Math.abs(bestScore) >= 90000
    ? 0
    : tolerance;

  // Lower Elo allows a wider range of strategically weaker moves.
  const candidates = scoredMoves.filter(item =>
    item.score >= bestScore - margin
  );

  // Match-specific randomness selects between the candidates.
  const selected = candidates[
    Math.floor(random() * candidates.length)
  ];

  return {
    from: selected.move.from,
    to: selected.move.to,
    score: selected.score,
    depth,
    elo
  };
}

  const TransitusAI = {
    legalMoves,
    allLegalMoves,
    evaluate,
    chooseMove
  };

  if (typeof window !== "undefined") {
    window.TransitusAI = TransitusAI;
  } else {
    self.TransitusAI = TransitusAI;
  }
})();
