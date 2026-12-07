// main.js — game loop, screens and wiring for Golden Boot Derby.
// Fixed-timestep simulation (60 Hz) with requestAnimationFrame rendering;
// ?shot= scenes stage a frozen frame for screenshots.
import { createMatch, stepMatch, STEP, matchSummary } from './simulation.mjs';
import { drawFrame, VIEW_W, VIEW_H, viewTransform } from './render.js';
import { createInput, attachInput, pollMove, takeActions } from './input.js';
import { createAudio, sfx } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const audio = createAudio();
const input = createInput();

let screen = 'title'; // title | play | end
let match = createMatch(seed);
let lastGoalTick = -1;
let lastPhase = match.phase;
let paused = false;

function startMatch() {
  match = createMatch(seed);
  screen = 'play';
  lastGoalTick = -1;
  lastPhase = match.phase;
  paused = false;
  sfx.whistle(audio, false);
  sfx.click(audio);
}

function backToTitle() {
  match = createMatch(seed);
  screen = 'title';
  paused = false;
}

attachInput(input, canvas, {
  onEnter: () => { if (screen === 'title') startMatch(); else if (screen === 'end') startMatch(); },
  onRestart: () => { if (screen !== 'title') startMatch(); },
  onPause: () => { if (screen === 'play') { paused = !paused; sfx.click(audio); } },
  onMute: () => { audio.muted = !audio.muted; },
  onClick: (mx, my) => {
    if (screen === 'title') { startMatch(); return; }
    if (screen === 'end') { startMatch(); return; }
    // Click to pass toward the clicked spot (screen coords -> pitch).
    const v = viewTransform();
    const px = (mx - v.ox) / v.s;
    const py = (my - v.oy) / v.s;
    const c = match.controlled;
    if (c && match.ball.owner === c && c.kickCooldown <= 0) {
      input.passQueued = true;
      input.passDir = { x: px - c.x, y: py - c.y };
    }
  },
});

// --- staged screenshot mode ---
if (shotName) {
  const staged = stageShot(shotName, seed);
  match = staged.match;
  screen = staged.screen;
  match.paused = false;
  drawFrame(ctx, match, screen);
  document.title = `Golden Boot Derby — shot ${shotName}`;
  // Expose the staged state for the screenshot driver to read.
  window.__shot = { name: shotName, summary: matchSummary(match) };
} else {
  // --- live game ---
  // Debug/verification hook: the play-test driver reads the live match.
  window.__game = {
    summary: () => matchSummary(match),
    screen: () => screen,
  };
  let last = performance.now();
  let acc = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (paused) { drawFrame(ctx, match, screen); return; }
    if (screen === 'play') {
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        pollMove(input);
        const actions = takeActions(input);
        const simInput = {
          move: input.move,
          sprint: input.sprint,
          shoot: actions.shoot,
          pass: actions.pass,
          passDir: actions.passDir,
        };
        stepMatch(match, simInput, STEP);
        // Sounds on events.
        if (match.phase === 'goal' && lastGoalTick !== match.tick) {
          lastGoalTick = match.tick;
          sfx.goal(audio);
        }
        if (match.phase === 'kickoff' && lastPhase !== 'kickoff') sfx.whistle(audio, false);
        if (match.phase === 'end' && lastPhase !== 'end') sfx.whistle(audio, true);
        lastPhase = match.phase;
        if (match.phase === 'end') screen = 'end';
      }
    } else if (screen === 'title' || screen === 'end') {
      // Idle animation: let the crowd shimmer by advancing the tick.
      match.tick += 1;
    }
    match.paused = paused;
    drawFrame(ctx, match, screen);
  }
  requestAnimationFrame(frame);
}

// Keyboard shortcuts that need the match (R restarts from the end screen
// too, handled above via callbacks).
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyT' && screen === 'end') backToTitle();
});
