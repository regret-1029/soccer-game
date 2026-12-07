// render.js — canvas drawing for Golden Boot Derby.
// Everything is drawn in code: striped pitch, chalk lines, nets, players
// as numbered shirts, a shadowed ball, and the HUD. No image assets.
import { PITCH_W, PITCH_H, GOAL_HALF, GOAL_DEPTH, formatClock } from './simulation.mjs';

export const VIEW_W = 1280;
export const VIEW_H = 720;

// Fit the 1000x640 pitch under the HUD bar.
export function viewTransform() {
  const s = Math.min((VIEW_W - 70) / PITCH_W, (VIEW_H - 118) / PITCH_H);
  return {
    s,
    ox: (VIEW_W - PITCH_W * s) / 2,
    oy: 96 + (VIEW_H - 96 - PITCH_H * s) / 2,
  };
}

function stripes(ctx, v) {
  const stripeW = PITCH_W / 10;
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3d';
    ctx.fillRect(v.ox + i * stripeW * v.s, v.oy, stripeW * v.s + 1, PITCH_H * v.s);
  }
}

function chalk(ctx, v) {
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.rect(v.ox, v.oy, PITCH_W * v.s, PITCH_H * v.s);
  ctx.stroke();
  // Halfway line + centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(v.ox + (PITCH_W / 2) * v.s, v.oy);
  ctx.lineTo(v.ox + (PITCH_W / 2) * v.s, v.oy + PITCH_H * v.s);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(v.ox + (PITCH_W / 2) * v.s, v.oy + (PITCH_H / 2) * v.s, 78 * v.s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(v.ox + (PITCH_W / 2) * v.s, v.oy + (PITCH_H / 2) * v.s, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes + six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? v.ox : v.ox + PITCH_W * v.s;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(x0, v.oy + (PITCH_H / 2 - 150) * v.s, 150 * v.s * dir, 300 * v.s);
    ctx.strokeRect(x0, v.oy + (PITCH_H / 2 - 80) * v.s, 62 * v.s * dir, 160 * v.s);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(x0 + 108 * v.s * dir, v.oy + (PITCH_H / 2) * v.s, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    const cy = side === 0 ? v.oy : v.oy;
    ctx.beginPath();
    ctx.arc(v.ox + (side === 0 ? 0 : PITCH_W) * v.s, v.oy, 14 * v.s, 0, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(v.ox + (side === 0 ? 0 : PITCH_W) * v.s, v.oy + PITCH_H * v.s, 14 * v.s, -Math.PI / 2, 0);
    ctx.stroke();
    void cy;
  }
}

function drawGoals(ctx, v) {
  for (const side of [0, 1]) {
    const gx = side === 0 ? v.ox : v.ox + PITCH_W * v.s;
    const dir = side === 0 ? -1 : 1;
    const gy = v.oy + (PITCH_H / 2 - GOAL_HALF) * v.s;
    const gh = GOAL_HALF * 2 * v.s;
    const gd = GOAL_DEPTH * v.s;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx, gy, gd * dir, gh);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + (gd * dir * i) / 5, gy);
      ctx.lineTo(gx + (gd * dir * i) / 5, gy + gh);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(gx, gy + (gh * i) / 8);
      ctx.lineTo(gx + gd * dir, gy + (gh * i) / 8);
      ctx.stroke();
    }
    // Posts + crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx, gy + gh);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(gx, gy, 5, 0, Math.PI * 2);
    ctx.arc(gx, gy + gh, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCrowd(ctx, v, rngTick) {
  // Dotted stands above and below the pitch.
  const cols = ['#e63946', '#f4d35e', '#faf0ca', '#4361ee', '#f72585', '#4cc9f0'];
  for (let y = 0; y < 2; y++) {
    const baseY = y === 0 ? 78 : VIEW_H - 8;
    for (let x = 0; x < 1280; x += 11) {
      const wob = Math.sin(x * 0.11 + rngTick * 0.02 + y * 7) * 2;
      ctx.fillStyle = cols[(x * 7 + y * 13) % cols.length];
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, baseY + wob, 6, 6);
    }
  }
  ctx.globalAlpha = 1;
}

function drawPlayer(ctx, v, p, tick) {
  const x = v.ox + p.x * v.s;
  const y = v.oy + p.y * v.s;
  const r = 16 * v.s;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + r * 0.75, r * 0.95, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring.
  if (p.controlled) {
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r + 6 + Math.sin(tick * 0.12) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shirt.
  const shirt = p.team === 'blue' ? '#2563eb' : '#dc2626';
  const trim = p.team === 'blue' ? '#93c5fd' : '#fca5a5';
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${Math.round(15 * v.s) + 2}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), x, y + 1);
  // GK gloves dot.
  if (p.role === 'GK') {
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.arc(x, y - r - 5, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBall(ctx, v, ball) {
  const x = v.ox + ball.x * v.s;
  const y = v.oy + ball.y * v.s;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 7, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(x, y, 2.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawHud(ctx, match, view) {
  // Top bar.
  ctx.fillStyle = '#0b1f14';
  ctx.fillRect(0, 0, VIEW_W, 64);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚽ GOLDEN BOOT DERBY', 24, 33);
  // Scoreboard, centred.
  const cx = VIEW_W / 2;
  ctx.fillStyle = '#122b1c';
  roundRect(ctx, cx - 190, 6, 380, 54, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, cx - 190, 6, 380, 54, 10);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#60a5fa';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('BLUE', cx - 128, 25);
  ctx.fillStyle = '#f87171';
  ctx.fillText('RED', cx + 128, 25);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.fillText(`${match.score.blue}  –  ${match.score.red}`, cx, 26);
  // (The clock is drawn under the score by drawClockUnderScore.)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#e5e7eb';
  ctx.font = '16px Arial, sans-serif';
  ctx.fillText(`Shots ${match.stats.shotsBlue}–${match.stats.shotsRed}   Passes ${match.stats.passes}`, VIEW_W - 24, 33);
  void view;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawClockUnderScore(ctx, match) {
  // The clock sits under the score inside the board.
  const cx = VIEW_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = match.goldenGoal && match.phase !== 'end' ? '#ffd60a' : '#d1fae5';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText(match.goldenGoal && match.phase !== 'end' ? 'GOLDEN GOAL' : formatClock(match), cx, 50);
}

function drawLog(ctx, match) {
  // Event log, bottom-left over the stands.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let y = VIEW_H - 66;
  ctx.font = '13px Arial, sans-serif';
  for (let i = match.log.length - 1; i >= 0; i--) {
    const e = match.log[i];
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText(e.text).width + 16;
    roundRect(ctx, 12, y - 15, w, 20, 6);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.fillText(e.text, 20, y);
    y -= 24;
    if (y < VIEW_H - 190) break;
  }
}

function drawBanner(ctx, match) {
  if (match.phase !== 'goal' || !match.lastGoal) return;
  const team = match.lastGoal.team;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const pulse = 1 + Math.sin(match.phaseT * 10) * 0.03;
  ctx.save();
  ctx.translate(VIEW_W / 2, 300);
  ctx.scale(pulse, pulse);
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.strokeText('GOAL!', 0, 0);
  ctx.fillStyle = team === 'blue' ? '#60a5fa' : '#f87171';
  ctx.fillText('GOAL!', 0, 0);
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(`${team === 'blue' ? 'BLUE' : 'RED'}  ${match.score.blue} – ${match.score.red}`, 0, 52);
  ctx.restore();
}

function drawKickoffHint(ctx, match) {
  if (match.phase !== 'kickoff') return;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText(match.goldenGoal ? 'GOLDEN GOAL — next goal wins!' : 'KICK OFF', VIEW_W / 2, 330);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(6,24,15,0.88)';
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,10,0.5)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 16);
  ctx.stroke();
}

export function drawTitle(ctx, match) {
  const v = viewTransform();
  drawPitch(ctx, match, v);
  ctx.fillStyle = 'rgba(4,20,11,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 290, 130, 700, 460);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 52px Arial, sans-serif';
  ctx.fillText('⚽ GOLDEN BOOT', 640, 205);
  ctx.fillText('DERBY', 640, 262);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('5-a-side arcade soccer — Blue vs Red', 640, 312);
  ctx.fillStyle = '#d1fae5';
  ctx.font = '18px Arial, sans-serif';
  ctx.fillText('2:00 on the clock. Most goals wins. Tied at full time?', 640, 352);
  ctx.fillText('Golden goal — the next goal takes the derby.', 640, 378);
  ctx.fillStyle = '#fef9c3';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText('WASD / Arrows — move    SPACE — shoot    X or Click — pass', 640, 428);
  ctx.fillText('SHIFT — sprint    P — pause    M — sound    R — restart', 640, 456);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('Press ENTER or click to kick off', 640, 516);
  ctx.fillStyle = '#9ca3af';
  ctx.font = '15px Arial, sans-serif';
  ctx.fillText('You are BLUE, attacking right. The gold ring marks your player.', 640, 556);
}

export function drawEnd(ctx, match) {
  const v = viewTransform();
  drawPitch(ctx, match, v);
  ctx.fillStyle = 'rgba(4,20,11,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 330, 150, 620, 420);
  const title = match.winner === 'blue' ? '🏆 BLUE WINS THE DERBY!'
    : match.winner === 'red' ? 'RED WINS THE DERBY' : 'A DERBY DRAW';
  ctx.textAlign = 'center';
  ctx.fillStyle = match.winner === 'blue' ? '#ffd60a' : '#fff';
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillText(title, 640, 225);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 54px Arial, sans-serif';
  ctx.fillText(`${match.score.blue}  –  ${match.score.red}`, 640, 300);
  ctx.fillStyle = '#d1fae5';
  ctx.font = '19px Arial, sans-serif';
  ctx.fillText(`Shots  ${match.stats.shotsBlue} – ${match.stats.shotsRed}      Passes  ${match.stats.passes}`, 640, 356);
  ctx.fillText(match.goldenGoal ? 'Decided by golden goal.' : 'Full time, 2:00 played.', 640, 388);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('Press R to play again', 640, 452);
  ctx.fillStyle = '#9ca3af';
  ctx.font = '15px Arial, sans-serif';
  ctx.fillText('Same seed, same match — press R and the derby replays.', 640, 520);
}

export function drawPitch(ctx, match, v) {
  // Stands background.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#0e3b22');
  g.addColorStop(1, '#0a2a18');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawCrowd(ctx, v, match.tick);
  stripes(ctx, v);
  chalk(ctx, v);
  drawGoals(ctx, v);
  for (const p of match.players) drawPlayer(ctx, v, p, match.tick);
  drawBall(ctx, v, match.ball);
}

export function drawFrame(ctx, match, screen) {
  const v = viewTransform();
  if (screen === 'title') { drawTitle(ctx, match); return; }
  if (screen === 'end') { drawEnd(ctx, match); return; }
  drawPitch(ctx, match, v);
  drawHud(ctx, match, v);
  drawClockUnderScore(ctx, match);
  drawBanner(ctx, match);
  drawKickoffHint(ctx, match);
  drawLog(ctx, match);
  if (match.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px Arial, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.font = '20px Arial, sans-serif';
    ctx.fillText('Press P to resume', VIEW_W / 2, VIEW_H / 2 + 44);
  }
}
