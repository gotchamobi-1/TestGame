import "./style.css";

const canvas = document.getElementById("table");
const ctx = canvas.getContext("2d");
const messageEl = document.getElementById("message");
const shotsEl = document.getElementById("shots");
const pottedEl = document.getElementById("potted");

const W = canvas.width;
const H = canvas.height;

const CUSHION = 30; // felt starts this far inside the canvas
const R = 11; // ball radius
const POCKET_R = 21;

// Tuned together: too little friction and the table never settles, too much and
// a full-power break dies before it reaches the rack.
const FRICTION = 0.988;
const STOP_SPEED = 0.06;
const CUSHION_BOUNCE = 0.86;
const BALL_BOUNCE = 0.96;
const MAX_POWER = 19;
const AIM_RANGE = 240; // mouse distance from the cue ball that means full power
const SUBSTEPS = 4; // position is integrated in slices so fast balls can't tunnel

const LEFT = CUSHION + R;
const RIGHT = W - CUSHION - R;
const TOP = CUSHION + R;
const BOTTOM = H - CUSHION - R;

const POCKETS = [
  { x: CUSHION, y: CUSHION },
  { x: W / 2, y: CUSHION - 5 },
  { x: W - CUSHION, y: CUSHION },
  { x: CUSHION, y: H - CUSHION },
  { x: W / 2, y: H - CUSHION + 5 },
  { x: W - CUSHION, y: H - CUSHION },
];

const COLORS = {
  1: "#e8b93b",
  2: "#2f5fd0",
  3: "#cf3b32",
  4: "#6b3fa0",
  5: "#e07b2f",
  6: "#1f8a4c",
  7: "#8c2f2f",
  8: "#15181c",
};

const HEAD_SPOT = { x: CUSHION + (W - 2 * CUSHION) * 0.25, y: H / 2 };

let balls = [];
let shots = 0;
let state = "aim"; // aim | moving | over
let mouse = { x: HEAD_SPOT.x + 160, y: H / 2, inside: false };

function ballColor(n) {
  return COLORS[n > 8 ? n - 8 : n];
}

function rack() {
  const cue = { n: 0, x: HEAD_SPOT.x, y: HEAD_SPOT.y, vx: 0, vy: 0, potted: false };

  // 1-15 with the 8 pinned to the centre of the third row, the rest shuffled.
  const rest = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }

  const objects = [];
  const apexX = CUSHION + (W - 2 * CUSHION) * 0.72;
  const rowGap = R * 2 * Math.cos(Math.PI / 6) + 0.5;
  let next = 0;

  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) {
      const isEightSpot = row === 2 && i === 1;
      objects.push({
        n: isEightSpot ? 8 : rest[next++],
        x: apexX + row * rowGap,
        y: H / 2 + (i - row / 2) * (R * 2 + 0.5),
        vx: 0,
        vy: 0,
        potted: false,
      });
    }
  }

  balls = [cue, ...objects];
  shots = 0;
  state = "aim";
  messageEl.hidden = true;
  updateHud();
}

function updateHud() {
  shotsEl.textContent = String(shots);
  pottedEl.textContent = String(balls.filter((b) => b.n !== 0 && b.potted).length);
}

function cueBall() {
  return balls[0];
}

function moving() {
  return balls.some((b) => !b.potted && (b.vx !== 0 || b.vy !== 0));
}

// ------------------------------------------------------------------ physics

function step() {
  for (let s = 0; s < SUBSTEPS; s++) {
    for (const b of balls) {
      if (b.potted) continue;
      b.x += b.vx / SUBSTEPS;
      b.y += b.vy / SUBSTEPS;
      cushions(b);
    }
    collide();
  }

  for (const b of balls) {
    if (b.potted) continue;
    b.vx *= FRICTION;
    b.vy *= FRICTION;
    if (Math.hypot(b.vx, b.vy) < STOP_SPEED) {
      b.vx = 0;
      b.vy = 0;
    }
  }

  pockets();
}

function cushions(b) {
  if (b.x < LEFT) {
    b.x = LEFT;
    b.vx = Math.abs(b.vx) * CUSHION_BOUNCE;
  } else if (b.x > RIGHT) {
    b.x = RIGHT;
    b.vx = -Math.abs(b.vx) * CUSHION_BOUNCE;
  }
  if (b.y < TOP) {
    b.y = TOP;
    b.vy = Math.abs(b.vy) * CUSHION_BOUNCE;
  } else if (b.y > BOTTOM) {
    b.y = BOTTOM;
    b.vy = -Math.abs(b.vy) * CUSHION_BOUNCE;
  }
}

function collide() {
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (a.potted) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (b.potted) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d === 0 || d >= R * 2) continue;

      const nx = dx / d;
      const ny = dy / d;

      // Separate first, or balls resting in contact jitter against each other.
      const overlap = (R * 2 - d) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;

      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (vn > 0) continue; // already separating

      const impulse = (-(1 + BALL_BOUNCE) * vn) / 2; // equal masses
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
    }
  }
}

function pockets() {
  for (const b of balls) {
    if (b.potted) continue;
    const inPocket = POCKETS.some((p) => Math.hypot(b.x - p.x, b.y - p.y) < POCKET_R);
    if (!inPocket) continue;

    b.vx = 0;
    b.vy = 0;

    if (b.n === 0) {
      respawnCue();
      continue;
    }

    b.potted = true;

    if (b.n === 8) {
      const othersLeft = balls.some((o) => o.n !== 0 && o.n !== 8 && !o.potted);
      finish(othersLeft ? "lose" : "win");
    }
  }
  updateHud();
}

function respawnCue() {
  const cue = cueBall();
  cue.vx = 0;
  cue.vy = 0;
  // Walk left along the baulk line until the spot is clear.
  for (let x = HEAD_SPOT.x; x > LEFT; x -= 6) {
    const clear = balls.every(
      (o) => o === cue || o.potted || Math.hypot(x - o.x, HEAD_SPOT.y - o.y) > R * 2.2,
    );
    if (clear) {
      cue.x = x;
      cue.y = HEAD_SPOT.y;
      return;
    }
  }
  cue.x = HEAD_SPOT.x;
  cue.y = HEAD_SPOT.y;
}

function finish(result) {
  state = "over";
  messageEl.hidden = false;
  messageEl.innerHTML =
    result === "win"
      ? `Cleared in ${shots} shots<small>Click the table to rack again</small>`
      : `8 ball potted early<small>Click the table to rack again</small>`;
}

// -------------------------------------------------------------------- input

function pointer(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((evt.clientX - rect.left) / rect.width) * W,
    y: ((evt.clientY - rect.top) / rect.height) * H,
  };
}

function aim() {
  const cue = cueBall();
  const dx = mouse.x - cue.x;
  const dy = mouse.y - cue.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return null;
  return { nx: dx / d, ny: dy / d, power: Math.min(d / AIM_RANGE, 1) };
}

canvas.addEventListener("mousemove", (e) => {
  const p = pointer(e);
  mouse.x = p.x;
  mouse.y = p.y;
  mouse.inside = true;
});

canvas.addEventListener("mouseleave", () => {
  mouse.inside = false;
});

canvas.addEventListener("click", () => {
  if (state === "over") {
    rack();
    return;
  }
  if (state !== "aim") return;

  const shot = aim();
  if (!shot || shot.power < 0.05) return;

  const cue = cueBall();
  cue.vx = shot.nx * shot.power * MAX_POWER;
  cue.vy = shot.ny * shot.power * MAX_POWER;
  shots += 1;
  state = "moving";
  updateHud();
});

document.getElementById("reset").addEventListener("click", rack);

// ------------------------------------------------------------------- render

function drawTable() {
  ctx.fillStyle = "#d4a017"; // yellow rails
  ctx.fillRect(0, 0, W, H);

  const felt = ctx.createLinearGradient(0, 0, 0, H);
  felt.addColorStop(0, "#1c6ea8");
  felt.addColorStop(1, "#12507c");
  ctx.fillStyle = felt;
  ctx.fillRect(CUSHION, CUSHION, W - CUSHION * 2, H - CUSHION * 2);

  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(HEAD_SPOT.x, CUSHION);
  ctx.lineTo(HEAD_SPOT.x, H - CUSHION);
  ctx.stroke();

  for (const p of POCKETS) {
    ctx.fillStyle = "#0a0c0e";
    ctx.beginPath();
    ctx.arc(p.x, p.y, POCKET_R, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBall(b) {
  ctx.save();
  ctx.translate(b.x, b.y);

  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fillStyle = b.n === 0 ? "#f4f1ea" : ballColor(b.n);
  ctx.fill();

  if (b.n > 8) {
    // Stripe: a horizontal band of the base colour over white.
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(-R, -R, R * 2, R * 0.42);
    ctx.fillRect(-R, R * 0.58, R * 2, R * 0.42);
    ctx.restore();
  }

  if (b.n !== 0) {
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.46, 0, Math.PI * 2);
    ctx.fillStyle = "#f7f5f0";
    ctx.fill();
    ctx.fillStyle = "#15181c";
    ctx.font = "600 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(b.n), 0, 0.5);
  }

  // Highlight, so the balls read as spheres rather than discs.
  const gloss = ctx.createRadialGradient(-R * 0.35, -R * 0.4, 1, 0, 0, R);
  gloss.addColorStop(0, "rgba(255,255,255,0.45)");
  gloss.addColorStop(0.5, "rgba(255,255,255,0)");
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fillStyle = gloss;
  ctx.fill();

  ctx.restore();
}

function drawAim() {
  if (state !== "aim" || !mouse.inside) return;
  const shot = aim();
  if (!shot) return;
  const cue = cueBall();

  ctx.save();
  ctx.setLineDash([6, 7]);
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cue.x, cue.y);
  ctx.lineTo(cue.x + shot.nx * 190, cue.y + shot.ny * 190);
  ctx.stroke();
  ctx.restore();

  // Power bar tucked into the bottom cushion.
  const barW = 150;
  const x = W - CUSHION - barW;
  const y = H - CUSHION + 9;
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x, y, barW, 8);
  ctx.fillStyle = shot.power > 0.75 ? "#e0553f" : "#23c37a";
  ctx.fillRect(x, y, barW * shot.power, 8);
}

function frame() {
  if (state === "moving") {
    step();
    if (!moving()) state = "aim";
  }

  drawTable();
  for (const b of balls) if (!b.potted) drawBall(b);
  drawAim();

  requestAnimationFrame(frame);
}

rack();
frame();
