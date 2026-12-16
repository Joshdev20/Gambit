import { WHITE, FLAG_CAPTURE, FLAG_EP, FLAG_PROMO, moveFrom, moveTo, movePromo, moveFlags, pieceType } from '../engine/constants.js';
import { generateLegalMoves, moveToUci } from '../engine/movegen.js';
import { evaluate, hasNonPawnMaterial } from './evaluate.js';

export const MATE = 32000;
const MATE_THRESHOLD = 30000;
const INF = 40000;
const TT_EXACT = 0;
const TT_LOWER = 1;
const TT_UPPER = 2;
const MAX_PLY = 96;

const isCapture = (position, move) =>
  Boolean(moveFlags(move) & (FLAG_CAPTURE | FLAG_EP)) || Boolean(position.board[moveTo(move)]);

export class Searcher {
  constructor(ttBits = 19) {
    this.ttSize = 1 << ttBits;
    this.ttMask = this.ttSize - 1;
    this.ttKeyLo = new Int32Array(this.ttSize);
    this.ttKeyHi = new Int32Array(this.ttSize);
    this.ttDepth = new Int8Array(this.ttSize);
    this.ttScore = new Int32Array(this.ttSize);
    this.ttFlag = new Int8Array(this.ttSize);
    this.ttMove = new Int32Array(this.ttSize);
    this.killers = Array.from({ length: MAX_PLY }, () => [0, 0]);
    this.history = new Int32Array(2 * 64 * 64);
    this.pvTable = Array.from({ length: MAX_PLY }, () => []);
    this.moveScores = new Int32Array(256);
    this.nodes = 0;
    this.aborted = false;
    this.deadline = Infinity;
  }

  clear() {
    this.ttKeyLo.fill(0);
    this.ttKeyHi.fill(0);
    this.ttDepth.fill(0);
    this.ttMove.fill(0);
    this.history.fill(0);
    this.killers = Array.from({ length: MAX_PLY }, () => [0, 0]);
  }

  abort() {
    this.aborted = true;
  }

  timeUp() {
    if (this.aborted) return true;
    if ((this.nodes & 1023) === 0 && performance.now() >= this.deadline) this.aborted = true;
    return this.aborted;
  }

  search(position, options = {}) {
    const maxDepth = Math.max(1, options.maxDepth ?? 6);
    const timeMs = options.timeMs ?? 1000;
    this.nodes = 0;
    this.aborted = false;
    this.deadline = performance.now() + timeMs;
    this.pvTable[0] = [];
    const start = performance.now();
    const rootMoves = generateLegalMoves(position);
    if (!rootMoves.length) return null;

    let bestMove = rootMoves[0];
    let bestScore = 0;
    let completedDepth = 0;
    let pv = [];

    for (let depth = 1; depth <= maxDepth; depth++) {
      const result = this.searchRoot(position, depth, rootMoves, bestMove);
      if (this.aborted) break;
      bestMove = result.bestMove;
      bestScore = result.score;
      completedDepth = depth;
      pv = [...this.pvTable[0]];
      if (options.onInfo) {
        options.onInfo({
          score: bestScore,
          depth,
          nodes: this.nodes,
          timeMs: Math.round(performance.now() - start),
          pv: pv.map(moveToUci),
          mate: this.mateDistance(bestScore),
        });
      }
      if (Math.abs(bestScore) > MATE_THRESHOLD) break;
      if (performance.now() >= this.deadline) break;
    }

    if (options.randomness > 0 || options.blunderChance > 0) {
      const pick = this.pickWeakerMove(position, rootMoves, options, bestMove);
      if (pick !== null) {
        bestMove = pick;
        pv = [pick];
        bestScore = 0;
      }
    }

    return {
      move: bestMove,
      uci: moveToUci(bestMove),
      score: bestScore,
      depth: completedDepth,
      nodes: this.nodes,
      timeMs: Math.round(performance.now() - start),
      pv: pv.map(moveToUci),
      mate: this.mateDistance(bestScore),
    };
  }

  pickWeakerMove(position, rootMoves, options, bestMove) {
    if (options.blunderChance > 0 && Math.random() < options.blunderChance) {
      return rootMoves[Math.floor(Math.random() * rootMoves.length)];
    }
    if (!(options.randomness > 0)) return null;
    const depth = Math.min(2, Math.max(1, options.maxDepth ?? 2));
    const scored = [];
    for (const move of rootMoves) {
      const undo = position.makeMove(move);
      let score = -this.negamax(position, depth - 1, -INF, INF, 1);
      position.unmakeMove(move, undo);
      if (this.aborted) return null;
      score += (Math.random() * 2 - 1) * options.randomness;
      scored.push({ move, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored[0].move === bestMove ? null : scored[0].move;
  }

  searchRoot(position, depth, rootMoves, previousBest) {
    let alpha = -INF;
    const beta = INF;
    let bestScore = -INF;
    let bestMove = previousBest;
    this.pvTable[0] = [];
    this.orderMoves(position, rootMoves, previousBest, 0);

    for (let i = 0; i < rootMoves.length; i++) {
      const move = rootMoves[i];
      const undo = position.makeMove(move);
      let score;
      if (i === 0) {
        score = -this.negamax(position, depth - 1, -beta, -alpha, 1);
      } else {
        score = -this.negamax(position, depth - 1, -alpha - 1, -alpha, 1);
        if (score > alpha && score < beta) {
          score = -this.negamax(position, depth - 1, -beta, -alpha, 1);
        }
      }
      position.unmakeMove(move, undo);
      if (this.aborted) break;
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
        if (score > alpha) {
          alpha = score;
          this.pvTable[0] = [move, ...(this.pvTable[1] || [])];
        }
      }
    }
    return { bestMove, score: bestScore };
  }

  negamax(position, depth, alpha, beta, ply) {
    if (this.timeUp()) return 0;
    this.nodes++;
    this.pvTable[ply] = [];

    if (ply >= MAX_PLY - 1) return evaluate(position) * position.turn;
    if (position.halfmove >= 100) return 0;
    if (depth <= 0) return this.quiescence(position, alpha, beta, ply, 5);

    const alphaOrig = alpha;
    const pvNode = beta - alpha > 1;
    const idx = (position.hashLo >>> 0) & this.ttMask;
    let ttMove = 0;
    if (this.ttKeyLo[idx] === position.hashLo && this.ttKeyHi[idx] === position.hashHi) {
      ttMove = this.ttMove[idx];
      if (!pvNode && this.ttDepth[idx] >= depth) {
        let score = this.ttScore[idx];
        if (score > MATE_THRESHOLD) score -= ply;
        else if (score < -MATE_THRESHOLD) score += ply;
        const flag = this.ttFlag[idx];
        if (flag === TT_EXACT) return score;
        if (flag === TT_LOWER && score >= beta) return score;
        if (flag === TT_UPPER && score <= alpha) return score;
      }
    }

    const inCheck = position.inCheck();
    if (inCheck) depth++;

    if (!inCheck && depth >= 3 && ply > 0 && hasNonPawnMaterial(position, position.turn)) {
      const undo = position.makeNullMove();
      const score = -this.negamax(position, depth - 3, -beta, -beta + 1, ply + 1);
      position.unmakeNullMove(undo);
      if (this.aborted) return 0;
      if (score >= beta) return beta;
    }

    const moves = generateLegalMoves(position);
    if (!moves.length) return inCheck ? -MATE + ply : 0;

    this.orderMoves(position, moves, ttMove, ply);
    let bestScore = -INF;
    let bestMove = 0;
    let searched = 0;

    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const capture = isCapture(position, move);
      const promo = Boolean(moveFlags(move) & FLAG_PROMO);
      const undo = position.makeMove(move);
      let score;
      if (searched === 0) {
        score = -this.negamax(position, depth - 1, -beta, -alpha, ply + 1);
      } else {
        let reduction = 0;
        if (depth >= 3 && searched >= 3 && !inCheck && !capture && !promo) reduction = 1;
        score = -this.negamax(position, depth - 1 - reduction, -alpha - 1, -alpha, ply + 1);
        if (score > alpha && reduction > 0) {
          score = -this.negamax(position, depth - 1, -alpha - 1, -alpha, ply + 1);
        }
        if (score > alpha && score < beta) {
          score = -this.negamax(position, depth - 1, -beta, -alpha, ply + 1);
        }
      }
      position.unmakeMove(move, undo);
      if (this.aborted) return 0;
      searched++;

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
        if (score > alpha) {
          alpha = score;
          this.pvTable[ply] = [move, ...(this.pvTable[ply + 1] || [])];
        }
      }
      if (alpha >= beta) {
        if (!capture && !promo) {
          const killers = this.killers[ply];
          if (killers[0] !== move) {
            killers[1] = killers[0];
            killers[0] = move;
          }
          const side = position.turn === WHITE ? 0 : 1;
          const historyIndex = side * 4096 + moveFrom(move) * 64 + moveTo(move);
          this.history[historyIndex] = Math.min(1 << 24, this.history[historyIndex] + depth * depth);
        }
        break;
      }
    }

    let storeScore = bestScore;
    if (storeScore > MATE_THRESHOLD) storeScore += ply;
    else if (storeScore < -MATE_THRESHOLD) storeScore -= ply;
    const flag = bestScore <= alphaOrig ? TT_UPPER : bestScore >= beta ? TT_LOWER : TT_EXACT;
    this.ttKeyLo[idx] = position.hashLo;
    this.ttKeyHi[idx] = position.hashHi;
    this.ttDepth[idx] = Math.min(127, depth);
    this.ttScore[idx] = storeScore;
    this.ttFlag[idx] = flag;
    this.ttMove[idx] = bestMove;
    return bestScore;
  }

  quiescence(position, alpha, beta, ply, qdepth) {
    if (this.timeUp()) return 0;
    this.nodes++;
    const inCheck = position.inCheck();

    if (inCheck) {
      const moves = generateLegalMoves(position);
      if (!moves.length) return -MATE + ply;
      if (qdepth <= 0) return alpha;
      this.orderMoves(position, moves, 0, ply);
      let best = -INF;
      for (const move of moves) {
        const undo = position.makeMove(move);
        const score = -this.quiescence(position, -beta, -alpha, ply + 1, qdepth - 1);
        position.unmakeMove(move, undo);
        if (this.aborted) return 0;
        if (score > best) best = score;
        if (score > alpha) alpha = score;
        if (alpha >= beta) return alpha;
      }
      return best;
    }

    const standPat = evaluate(position) * position.turn;
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (qdepth <= 0) return alpha;

    const moves = generateLegalMoves(position).filter(
      (move) => isCapture(position, move) || moveFlags(move) & FLAG_PROMO,
    );
    this.orderMoves(position, moves, 0, ply);
    for (const move of moves) {
      const undo = position.makeMove(move);
      const score = -this.quiescence(position, -beta, -alpha, ply + 1, qdepth - 1);
      position.unmakeMove(move, undo);
      if (this.aborted) return 0;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  orderMoves(position, moves, ttMove, ply) {
    const scores = this.moveScores;
    const side = position.turn === WHITE ? 0 : 1;
    const killers = this.killers[ply] || [0, 0];
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      let score = 0;
      if (move === ttMove) {
        score = 1 << 24;
      } else if (isCapture(position, move)) {
        const victim = pieceType(position.board[moveTo(move)] || 1);
        const attacker = pieceType(position.board[moveFrom(move)]);
        score = 1 << 20;
        score += (victim === 1 ? 105 : victim === 6 ? 20000 : victim * 100) - attacker;
        if (moveFlags(move) & FLAG_EP) score += 100;
      } else if (moveFlags(move) & FLAG_PROMO) {
        score = (1 << 19) + movePromo(move);
      } else if (move === killers[0]) {
        score = 1 << 18;
      } else if (move === killers[1]) {
        score = (1 << 18) - 1;
      } else {
        score = Math.min(1 << 17, this.history[side * 4096 + moveFrom(move) * 64 + moveTo(move)]);
      }
      scores[i] = score;
    }

    for (let i = 1; i < moves.length; i++) {
      const move = moves[i];
      const score = scores[i];
      let j = i - 1;
      while (j >= 0 && scores[j] < score) {
        moves[j + 1] = moves[j];
        scores[j + 1] = scores[j];
        j--;
      }
      moves[j + 1] = move;
      scores[j + 1] = score;
    }
  }

  mateDistance(score) {
    if (Math.abs(score) <= MATE_THRESHOLD) return null;
    const plies = MATE - Math.abs(score);
    const moves = Math.ceil(plies / 2);
    return score > 0 ? moves : -moves;
  }
}

export function scoreToWhitePerspective(score, sideToMove) {
  return sideToMove === WHITE ? score : -score;
}
