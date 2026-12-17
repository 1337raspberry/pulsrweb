// Sideways takes: a landscape picture recorded on its side in a phone video, to be watched
// with the phone turned. The picture is turned a quarter clockwise, its top against the
// video's right edge, so it stands upright once the phone is turned the usual way, a
// quarter anticlockwise. Each take opens with a phone in the middle turning on its side,
// drawn upright to someone holding the phone as it comes.

// The video's size, and the picture's, which is the video's turned.
export const VIDEO = { width: 1080, height: 1920 };
export const PICTURE = { width: VIDEO.height, height: VIDEO.width };

// How long the opening lasts, in seconds, and the stretch of it in which the phone turns.
export const OPENING = 1.5;
const TURN_FROM = 0.25;
const TURN_TO = 0.85;
// Seconds it takes to fade in at the start and out at the end.
const FADE = 0.2;

// The phone, in video pixels: its body, its corners, the line it is drawn with, and the
// panel behind it that keeps it clear of the picture.
const PHONE_W = 170;
const PHONE_H = 300;
const PHONE_CORNER = 26;
const LINE = 10;
const PANEL = 440;
const PANEL_CORNER = 48;
// The share of the panel's colour that covers the picture.
const PANEL_COVER = 0.85;

const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const clamp = (x) => Math.min(Math.max(x, 0), 1);

// How the opening stands `seconds` into a take: how far the phone has turned, 0 upright to
// 1 on its side (anticlockwise), and how much of it shows, 0 to 1. Past the opening,
// nothing shows.
export function openingAt(seconds) {
  if (!(seconds >= 0) || seconds >= OPENING) return { turned: 1, shown: 0 };
  const turned = ease(clamp((seconds - TURN_FROM) / (TURN_TO - TURN_FROM)));
  const shown = Math.min(clamp(seconds / FADE), clamp((OPENING - seconds) / FADE));
  return { turned, shown };
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// The phone turning, centred in a video of `width` by `height`, in `ink` on a panel of
// `ground`.
function drawOpening(ctx, seconds, { width, height, ink, ground }) {
  const { turned, shown } = openingAt(seconds);
  if (shown <= 0) return;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.globalAlpha = shown * PANEL_COVER;
  ctx.fillStyle = ground;
  roundedRect(ctx, -PANEL / 2, -PANEL / 2, PANEL, PANEL, PANEL_CORNER);
  ctx.fill();
  ctx.globalAlpha = shown;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = LINE;
  ctx.lineCap = 'round';
  // An arrow round the phone, the way to turn it, fading once it has turned.
  ctx.save();
  ctx.globalAlpha = shown * (1 - turned * 0.7);
  const radius = PHONE_H / 2 + 34;
  const from = -Math.PI / 2 + 0.35;
  const to = -Math.PI + 0.35;
  ctx.beginPath();
  ctx.arc(0, 0, radius, from, to, true);
  ctx.stroke();
  const tipX = radius * Math.cos(to);
  const tipY = radius * Math.sin(to);
  ctx.translate(tipX, tipY);
  // The arrowhead's point lies along the way round the arc is drawn, anticlockwise.
  ctx.rotate(to + Math.PI);
  ctx.beginPath();
  ctx.moveTo(-22, -18);
  ctx.lineTo(0, 6);
  ctx.lineTo(22, -18);
  ctx.stroke();
  ctx.restore();
  // The phone, with a speaker at its top so its turn can be followed.
  ctx.rotate(-turned * (Math.PI / 2));
  roundedRect(ctx, -PHONE_W / 2, -PHONE_H / 2, PHONE_W, PHONE_H, PHONE_CORNER);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-22, -PHONE_H / 2 + 28);
  ctx.lineTo(22, -PHONE_H / 2 + 28);
  ctx.stroke();
  ctx.restore();
}

// What a sideways take encodes: `canvas`, a 2D canvas the video's size, and `draw(picture,
// seconds, colours)`, which lays the landscape picture into it turned, with the opening
// over it while it lasts. `colours` is { ink, ground }, CSS colours.
export function createSideways(make = () => new OffscreenCanvas(VIDEO.width, VIDEO.height)) {
  const canvas = make();
  const ctx = canvas.getContext('2d', { alpha: false });
  function draw(picture, seconds, { ink, ground }) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // A quarter turn clockwise: the picture's top goes to the video's right edge.
    ctx.translate(VIDEO.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(picture, 0, 0, PICTURE.width, PICTURE.height);
    ctx.restore();
    drawOpening(ctx, seconds, { ...VIDEO, ink, ground });
  }
  return { canvas, draw };
}
