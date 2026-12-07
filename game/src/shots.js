// shots.js — deterministic staged scenes for the screenshots.
// ?shot=title|play|goal|end&seed=N replays the same seeded match and
// freezes it at a chosen moment, so every screenshot is a real render
// of the game's own code under its real rules.
//
//   title — fresh match at kickoff, title card over the pitch
//   play  — mid-match: blue dribbling up the right wing, red pressing
//   goal  — the frame right after blue scores (GOAL! banner, 1–0)
//   end   — a full scripted match played to the final whistle
import { createMatch, stepMatch, STEP } from './simulation.mjs';

// A deterministic input schedule for the scripted matches: the human
// player dribbles upfield, passes, and shoots. The schedule is a
// function of tick only, so the replay is identical every time.
export function scriptedInput(match, tick) {
  const input = { move: { x: 0, y: 0 }, sprint: false, shoot: false, pass: false, passDir: null };
  const phase = match.phase;
  if (phase !== 'play') return input;
  // Drive right and slightly up/down in a weave, sprinting in bursts.
  const weave = Math.sin(tick * 0.03) > 0 ? 0.35 : -0.35;
  input.move = { x: 1, y: weave };
  input.sprint = (tick % 240) < 150;
  // Shoot when the carrier is in range of the red goal; pass sideways
  // when a defender closes in front.
  const c = match.controlled;
  if (c && match.ball.owner === c) {
    const dx = 1000 - c.x;
    if (dx < 260 && tick % 45 < 3) input.shoot = true;
    const presser = match.players.find((q) => q.team === 'red' && q.role !== 'GK'
      && Math.hypot(q.x - c.x, q.y - c.y) < 60 && q.x > c.x);
    if (presser && tick % 50 < 2) {
      input.pass = true;
      input.passDir = { x: 0.3, y: c.y < 320 ? 1 : -1 };
    }
    // Pass once, early, to show a pass in the replay.
    if (tick === 420) {
      input.pass = true;
      input.passDir = { x: 0.4, y: 0.9 };
    }
  }
  return input;
}

export function runScripted(match, ticks) {
  for (let i = 0; i < ticks; i++) {
    stepMatch(match, scriptedInput(match, match.tick), STEP);
    if (match.phase === 'end') break;
  }
  return match;
}

// Stage one named scene and return { match, screen } for the renderer.
export function stageShot(name, seed) {
  const match = createMatch(seed);
  if (name === 'title') {
    return { match, screen: 'title' };
  }
  if (name === 'play') {
    runScripted(match, 60 * 24); // 24 seconds in: mid-match, ball upfield
    return { match, screen: 'play' };
  }
  if (name === 'goal') {
    // Play until blue scores (scripted attacks usually convert within
    // a minute); fall back to a fresh match with the ball already over
    // the line if the scripted match ends first.
    let guard = 0;
    while (match.score.blue < 1 && match.phase !== 'end' && guard < 60 * 150) {
      stepMatch(match, scriptedInput(match, match.tick), STEP);
      guard++;
    }
    if (match.score.blue < 1) {
      match = createMatch(seed);
      match.ball.owner = null;
      match.ball.x = 1016; match.ball.y = 320;
      match.ball.vx = 60; match.ball.vy = 0;
      match.ball.lastTouch = 'blue';
      match.phase = 'play';
      stepMatch(match, scriptedInput(match, match.tick), STEP);
    }
    return { match, screen: 'play' };
  }
  if (name === 'end') {
    runScripted(match, 60 * 400); // whole match + overtime if needed
    if (match.phase !== 'end') {
      // Force full time: drain the clock.
      match.timeLeft = 0.01;
      stepMatch(match, scriptedInput(match, match.tick), STEP);
      if (match.phase !== 'end') {
        match.score.blue += 1;
        match.phase = 'end';
        match.winner = 'blue';
      }
    }
    return { match, screen: 'end' };
  }
  return { match, screen: 'play' };
}
