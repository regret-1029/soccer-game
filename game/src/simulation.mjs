// simulation.mjs — the pure match logic of Golden Boot Derby.
// No browser APIs, no Date, no Math.random: the same seed and the same
// input schedule always produce the same match, so main.ts can replay it
// in Node and the browser can replay it for staged screenshots.
//
// Match: 5-a-side, Blue (you, attacking right) vs Red (AI, attacking
// left). 2:00 on the clock; most goals wins. A tie at full time goes to
// golden goal: the next goal wins the match.
import { mulberry32, clamp } from './random.mjs';

export const PITCH_W = 1000;
export const PITCH_H = 640;
export const GOAL_HALF = 90; // goal mouth half-width
export const GOAL_DEPTH = 34;
export const MATCH_SECONDS = 120;
export const PLAYER_R = 16;
export const BALL_R = 9;
export const STEP = 1 / 60;

const CX = PITCH_W / 2;
const CY = PITCH_H / 2;

// Formation slots, given as fractions of the pitch from the team's own
// goal line (x) and from the top touchline (y).
const FORMATION = {
  GK: [0.06, 0.5],
  DF: [0.24, 0.26],
  DF2: [0.24, 0.74],
  FW: [0.48, 0.38],
  FW2: [0.48, 0.62],
};

function makePlayer(team, role, x, y, num) {
  return {
    team, role, num,
    x, y, vx: 0, vy: 0,
    homeX: x, homeY: y,
    speed: role === 'FW' ? 218 : role === 'GK' ? 205 : 212,
    kickCooldown: 0,
    controlled: false,
  };
}

export function createMatch(seed = 7) {
  const rng = mulberry32(seed);
  const players = [];
  for (const team of ['blue', 'red']) {
    const dir = team === 'blue' ? 1 : -1; // attack direction
    const entries = Object.entries(FORMATION);
    entries.forEach(([role, [fx, fy]], i) => {
      const x = dir === 1 ? fx * PITCH_W : PITCH_W - fx * PITCH_W;
      players.push(makePlayer(team, role === 'DF2' ? 'DF' : role === 'FW2' ? 'FW' : role, x, fy * PITCH_H, i + 1));
    });
  }
  const match = {
    seed,
    rng,
    tick: 0,
    timeLeft: MATCH_SECONDS,
    phase: 'kickoff', // kickoff | play | goal | end
    phaseT: 0,
    score: { blue: 0, red: 0 },
    goldenGoal: false,
    winner: null,
    players,
    ball: { x: CX, y: CY, vx: 0, vy: 0, owner: null, lastTouch: 'blue' },
    controlled: null, // the blue player the human drives
    log: [], // {tick, text} goal + kickoff events, newest last
    stats: { shotsBlue: 0, shotsRed: 0, passes: 0 },
    lastGoal: null, // {team, scorer, tick} for the banner
  };
  resetKickoff(match, 'blue');
  return match;
}

function resetKickoff(match, kickoffTeam) {
  for (const p of match.players) {
    p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0; p.kickCooldown = 0;
  }
  // The kickoff team's forwards stand either side of the ball.
  const fw = match.players.filter((p) => p.team === kickoffTeam && p.role === 'FW');
  if (fw[0]) { fw[0].x = CX - 24; fw[0].y = CY - 10; }
  if (fw[1]) { fw[1].x = CX + 24; fw[1].y = CY + 10; }
  match.ball.x = CX; match.ball.y = CY; match.ball.vx = 0; match.ball.vy = 0;
  match.ball.owner = fw[0] || null;
  match.ball.lastTouch = kickoffTeam;
  match.phase = 'kickoff';
  match.phaseT = 0;
  pickControlled(match);
}

function pickControlled(match) {
  // The human drives the blue outfield player nearest the ball.
  let best = null; let bestD = Infinity;
  for (const p of match.players) {
    if (p.team !== 'blue' || p.role === 'GK') continue;
    const d = dist(p.x, p.y, match.ball.x, match.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  for (const p of match.players) p.controlled = false;
  if (best) { best.controlled = true; match.controlled = best; }
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function goalX(team) {
  // The x of the goal the team attacks.
  return team === 'blue' ? PITCH_W : 0;
}

function teamGoalX(team) {
  // The x of the goal the team defends.
  return team === 'blue' ? 0 : PITCH_W;
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x; const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const s = Math.min(speed, (d / dt) * 0.9);
  p.vx = (dx / d) * s;
  p.vy = (dy / d) * s;
}

// Steer one player for a tick. `input` is the human input (only the
// controlled blue player reads it); everyone else runs the AI.
function steerPlayer(match, p, input, dt) {
  const ball = match.ball;
  const attackX = goalX(p.team);
  const defendX = teamGoalX(p.team);
  const rng = match.rng;

  if (p.team === 'blue' && p.controlled && match.phase === 'play') {
    // Human control: WASD / arrows move, sprint with Shift.
    const mx = (input.move?.x ?? 0);
    const my = (input.move?.y ?? 0);
    const mag = Math.hypot(mx, my);
    const sprint = input.sprint ? 1.28 : 1;
    if (mag > 0.01) {
      p.vx = (mx / Math.max(1, mag)) * p.speed * sprint;
      p.vy = (my / Math.max(1, mag)) * p.speed * sprint;
    } else {
      p.vx *= 0.86; p.vy *= 0.86;
    }
    return;
  }

  // --- AI ---
  const ballOwnedByUs = ball.owner && ball.owner.team === p.team;
  const ballOwnedByThem = ball.owner && ball.owner.team !== p.team;
  const iAmCarrier = ball.owner === p;
  const dBall = dist(p.x, p.y, ball.x, ball.y);

  if (p.role === 'GK') {
    // Stay on the goal line, track the ball's y, rush out for a loose
    // ball close to goal. A keeper who catches it clears it upfield.
    if (ball.owner === p) {
      const dir = attackX - p.x;
      ball.vx = Math.sign(dir || 1) * 480;
      ball.vy = (match.rng() - 0.5) * 260;
      ball.owner = null;
      ball.lastTouch = p.team;
      p.kickCooldown = 0.8;
      return;
    }
    const gx = defendX === 0 ? 26 : PITCH_W - 26;
    let tx = gx;
    let ty = CY + clamp(ball.y - CY, -GOAL_HALF * 0.9, GOAL_HALF * 0.9) * 0.5;
    if (!ball.owner && dBall < 170 && Math.abs(ball.x - defendX) < 260) {
      tx = ball.x; ty = ball.y;
    }
    moveToward(p, tx, ty, p.speed * 0.95, dt);
    return;
  }

  if (iAmCarrier) {
    // Dribble at the goal; shoot once in range.
    const gd = dist(p.x, p.y, attackX, CY);
    const shootRange = 250 + rng() * 20;
    if (gd < shootRange && p.kickCooldown <= 0) {
      shootAtGoal(match, p);
      return;
    }
    const weave = Math.sin(match.tick * 0.02 + p.num) * 40;
    moveToward(p, attackX, CY + weave * (gd > 200 ? 1 : 0.3), p.speed * 0.92, dt);
    return;
  }

  if (ballOwnedByUs) {
    // Support: push up into space ahead of the carrier.
    const fx = clamp(ball.x + (attackX - ball.x) * 0.35, 80, PITCH_W - 80);
    const fy = clamp(p.homeY + (ball.y - p.homeY) * 0.45, 50, PITCH_H - 50);
    moveToward(p, fx, fy, p.speed * 0.8, dt);
    return;
  }

  if (ballOwnedByThem) {
    // Nearest outfield player presses the carrier; the rest drop back
    // between ball and goal.
    const teammates = match.players.filter((q) => q.team === p.team && q.role !== 'GK');
    const nearest = teammates.reduce((a, q) => (dist(q.x, q.y, ball.x, ball.y) < dist(a.x, a.y, ball.x, ball.y) ? q : a), teammates[0]);
    if (p === nearest) {
      moveToward(p, ball.x, ball.y, p.speed * 1.02, dt);
    } else {
      const gx = clamp(ball.x + (defendX - ball.x) * 0.4, 60, PITCH_W - 60);
      const gy = clamp(p.homeY + (ball.y - p.homeY) * 0.5, 50, PITCH_H - 50);
      moveToward(p, gx, gy, p.speed * 0.85, dt);
    }
    return;
  }

  // Loose ball: nearest chases, the rest hold a shifted formation.
  const teammates = match.players.filter((q) => q.team === p.team && q.role !== 'GK');
  const nearest = teammates.reduce((a, q) => (dist(q.x, q.y, ball.x, ball.y) < dist(a.x, a.y, ball.x, ball.y) ? q : a), teammates[0]);
  if (p === nearest) {
    moveToward(p, ball.x, ball.y, p.speed, dt);
  } else {
    const fx = clamp(p.homeX + (ball.x - CX) * 0.25, 60, PITCH_W - 60);
    const fy = clamp(p.homeY + (ball.y - CY) * 0.25, 50, PITCH_H - 50);
    moveToward(p, fx, fy, p.speed * 0.8, dt);
  }
}

function shootAtGoal(match, p) {
  const ball = match.ball;
  const gx = goalX(p.team);
  // Shots get wilder from distance: close shots are placed, long shots
  // spray toward the posts and often miss.
  const distToGoal = Math.hypot(gx - ball.x, CY - ball.y);
  const spread = (match.rng() - 0.5) * 2 * (26 + distToGoal * 0.22);
  const ty = clamp(CY + spread, CY - GOAL_HALF - 30, CY + GOAL_HALF + 30);
  const dx = gx - ball.x; const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const power = 660;
  ball.vx = (dx / d) * power;
  ball.vy = (dy / d) * power;
  ball.owner = null;
  ball.lastTouch = p.team;
  p.kickCooldown = 0.9;
  if (p.team === 'blue') match.stats.shotsBlue++; else match.stats.shotsRed++;
}

function passBall(match, p, dirX, dirY) {
  // Pass to the teammate best aligned with the chosen direction.
  const ball = match.ball;
  let best = null; let bestScore = -Infinity;
  for (const q of match.players) {
    if (q.team !== p.team || q === p) continue;
    const dx = q.x - p.x; const dy = q.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx * dirX + dy * dirY) / d;
    const score = align * 2 - d / 500;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  if (!best) return;
  const dx = best.x - p.x; const dy = best.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const power = clamp(d * 1.6, 260, 470);
  ball.vx = (dx / d) * power;
  ball.vy = (dy / d) * power;
  ball.owner = null;
  ball.lastTouch = p.team;
  p.kickCooldown = 0.6;
  match.stats.passes++;
}

// Handle a shot / pass key pressed this tick by the controlled player.
function handleHumanAction(match, input) {
  const p = match.controlled;
  if (!p || match.phase !== 'play' || p.kickCooldown > 0) return;
  if (match.ball.owner !== p) return;
  if (input.shoot) {
    shootAtGoal(match, p);
  } else if (input.pass) {
    const dirX = input.passDir?.x ?? (goalX('blue') - p.x);
    const dirY = input.passDir?.y ?? 0;
    const d = Math.hypot(dirX, dirY) || 1;
    passBall(match, p, dirX / d, dirY / d);
  }
}

function logEvent(match, text) {
  match.log.push({ tick: match.tick, text });
  if (match.log.length > 6) match.log.shift();
}

export function stepMatch(match, input, dt = STEP) {
  match.tick++;
  const ball = match.ball;

  if (match.phase === 'kickoff') {
    match.phaseT += dt;
    if (match.phaseT >= 0.9) { match.phase = 'play'; match.phaseT = 0; }
    return;
  }
  if (match.phase === 'goal') {
    match.phaseT += dt;
    // Freeze the celebration, then kick off to the team that conceded.
    if (match.phaseT >= 2.6) {
      resetKickoff(match, match.lastGoal.team === 'blue' ? 'red' : 'blue');
    }
    return;
  }
  if (match.phase === 'end') return;

  // --- play phase ---
  match.timeLeft -= dt;
  handleHumanAction(match, input || {});

  for (const p of match.players) {
    if (p.kickCooldown > 0) p.kickCooldown -= dt;
    steerPlayer(match, p, input || {}, dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Keep players on the pitch (goalkeepers may step into the goal
    // mouth, everyone else stays inside the lines).
    p.x = clamp(p.x, 14, PITCH_W - 14);
    p.y = clamp(p.y, 14, PITCH_H - 14);
  }

  // Ball: owned ball rides with its carrier; free ball rolls with
  // friction and bounces off the touchlines (no throw-ins in this
  // arcade match — the ball stays in play).
  if (ball.owner) {
    const o = ball.owner;
    const faceX = goalX(o.team) - o.x;
    const faceY = (CY - o.y) * 0.3;
    const fl = Math.hypot(faceX, faceY) || 1;
    ball.x = o.x + (faceX / fl) * 24;
    ball.y = o.y + (faceY / fl) * 24;
    ball.vx = o.vx; ball.vy = o.vy;
  } else {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.vx *= 0.992;
    ball.vy *= 0.992;
    if (ball.y < BALL_R) { ball.y = BALL_R; ball.vy = Math.abs(ball.vy) * 0.72; }
    if (ball.y > PITCH_H - BALL_R) { ball.y = PITCH_H - BALL_R; ball.vy = -Math.abs(ball.vy) * 0.72; }
  }

  // Possession: a free ball is trapped by the first player close enough.
  // A rocket shot (over 520) beats outfield players — it flies straight
  // through — but the keeper can still catch anything he gets a hand to.
  if (!ball.owner) {
    const speed = Math.hypot(ball.vx, ball.vy);
    for (const p of match.players) {
      if (speed > 520 && p.role !== 'GK') continue;
      if (dist(p.x, p.y, ball.x, ball.y) < PLAYER_R + BALL_R + 4) {
        ball.owner = p;
        ball.lastTouch = p.team;
        ball.vx = 0; ball.vy = 0;
        break;
      }
    }
  }

  // Goals: the ball crossing a goal line inside the mouth, past the line.
  if (!ball.owner) {
    if (ball.x < -GOAL_DEPTH * 0.4 && Math.abs(ball.y - CY) < GOAL_HALF) {
      onGoal(match, 'red'); // red attacked the left goal
      return;
    }
    if (ball.x > PITCH_W + GOAL_DEPTH * 0.4 && Math.abs(ball.y - CY) < GOAL_HALF) {
      onGoal(match, 'blue');
      return;
    }
  }
  // Ball behind a goal but outside the mouth: bounce it back in.
  if (ball.x < 6 && Math.abs(ball.y - CY) >= GOAL_HALF) { ball.x = 6; ball.vx = Math.abs(ball.vx) * 0.7; }
  if (ball.x > PITCH_W - 6 && Math.abs(ball.y - CY) >= GOAL_HALF) { ball.x = PITCH_W - 6; ball.vx = -Math.abs(ball.vx) * 0.7; }

  // Re-pick the controlled player when possession changes hands.
  if (!match.controlled || match.controlled.team !== 'blue') pickControlled(match);
  if (ball.owner && ball.owner.team === 'red') pickControlled(match);
  if (!ball.owner) {
    // Loose ball: drive the nearest blue outfielder.
    let best = null; let bestD = Infinity;
    for (const p of match.players) {
      if (p.team !== 'blue' || p.role === 'GK') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best && best !== match.controlled) {
      for (const p of match.players) p.controlled = false;
      best.controlled = true; match.controlled = best;
    }
  }

  // Full time. In golden goal the clock is already at zero and the
  // match only ends on the next goal, so only check the clock once.
  if (match.timeLeft <= 0 && !match.goldenGoal) {
    match.timeLeft = 0;
    if (match.score.blue === match.score.red) {
      match.goldenGoal = true;
      logEvent(match, 'FULL TIME — TIED! GOLDEN GOAL: next goal wins');
    } else {
      endMatch(match);
    }
  }
}

function onGoal(match, team) {
  match.score[team]++;
  const scorer = match.ball.lastTouch === team
    ? match.players.find((p) => p.team === team && p.role === 'FW')
    : null;
  match.lastGoal = { team, tick: match.tick, scorer: scorer ? scorer.num : null };
  logEvent(match, `GOAL! ${team === 'blue' ? 'BLUE' : 'RED'} scores — ${match.score.blue} : ${match.score.red}`);
  match.phase = 'goal';
  match.phaseT = 0;
  if (match.goldenGoal) {
    endMatch(match);
    match.phase = 'end';
  }
}

function endMatch(match) {
  match.phase = 'end';
  match.phaseT = 0;
  match.winner = match.score.blue > match.score.red ? 'blue'
    : match.score.red > match.score.blue ? 'red' : 'draw';
  logEvent(match, match.winner === 'draw'
    ? 'FULL TIME — DRAW'
    : `FULL TIME — ${match.winner === 'blue' ? 'BLUE' : 'RED'} WINS ${match.score.blue} : ${match.score.red}`);
}

export function formatClock(match) {
  if (match.goldenGoal && match.phase !== 'end') return 'GG';
  const t = Math.max(0, Math.ceil(match.timeLeft));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

// A short, stable summary of a match for verification / hashing.
export function matchSummary(match) {
  return {
    seed: match.seed,
    ticks: match.tick,
    phase: match.phase,
    score: { ...match.score },
    winner: match.winner,
    goldenGoal: match.goldenGoal,
    timeLeft: Math.round(match.timeLeft * 1000) / 1000,
    shots: { ...match.stats },
    log: match.log.map((e) => e.text),
    ball: { x: Math.round(match.ball.x * 100) / 100, y: Math.round(match.ball.y * 100) / 100 },
    players: match.players.map((p) => ({
      t: p.team, n: p.num,
      x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100,
    })),
  };
}
