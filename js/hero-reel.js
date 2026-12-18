// Hero carousel: one curved row of photos that streams from right to left
// around the inside of a cylinder. The centre faces you flat, the ends bend
// toward you and fade into the page.
//
// A box can't bend, so every tile is cut into SLICES vertical strips. Each
// strip is turned a few degrees round the cylinder's axis, so together they
// look like one curved photo. The tile itself is what moves (one rotateY
// animation), so its strips never drift apart.

// Imported, so Vite copies the photos into the build
import im01 from '../image/im01.jpeg';
import im02 from '../image/im02.jpeg';
import im03 from '../image/im03.jpeg';
import im04 from '../image/im04.jpeg';
import im05 from '../image/im05.jpeg';
import im06 from '../image/im06.jpg';

const IMAGES = [im01, im02, im03, im04, im05, im06];

const SLICES = 16;        // strips per tile
const CAMERA = 1.6;       // camera distance, as a multiple of the cylinder radius
const MAX_WIDTH = 55;     // a tile is never wider than this % of the hero
const SPEED = 4;          // seconds for the row to move by one tile
const TILE_HEIGHT = 26;   // tile height, % of the hero height
const ASPECT = 16 / 9;    // tile width / tile height
const GAP = 6;            // space between tiles, % of the tile height
const AXIS = 56;          // vertical centre of the row, % of the hero height
const CURVE = 80;         // how far the row bends round by the edge, degrees
const FADE = 12;          // width of the fade at each end, % of the hero width

const bend = (CURVE * Math.PI) / 180;
const deg = (rad) => (rad * 180) / Math.PI;
const round = (n) => +n.toFixed(4);

// Cylinder radius, as a share of the hero's width, that puts the frame's
// edge `bend` radians round the arc as seen through the camera.
function arc(b) {
  return (CAMERA - 1 + Math.cos(b)) / (2 * CAMERA * Math.sin(b));
}

// How many tiles the loop needs and how far round (in degrees) it reaches.
function measure(width, height) {
  const h = Math.min((TILE_HEIGHT / 100) * height, ((MAX_WIDTH / 100) * width) / ASPECT);
  const radius = width * arc(bend);
  if (!(h > 0) || !(radius > 0)) return null;
  const unit = deg(h / radius);                    // arc one tile-height spans
  const pitch = (ASPECT + GAP / 100) * unit;       // arc from one tile to the next
  const limit = deg(bend) + (ASPECT * unit) / 2;   // past this a tile is off-screen
  const columns = Math.min(60, Math.max(2, Math.ceil((2 * limit) / pitch)));
  const sweep = round((columns * pitch) / 2);
  return { h, radius, columns, sweep, unit: round(unit), limit: round(Math.min(sweep, limit)) };
}

const reel = document.querySelector('.hero-reel');

if (reel) {
  // Load every photo up front, so a tile never comes back into view empty
  IMAGES.forEach((src) => { new Image().src = src; });

  const style = document.createElement('style');
  document.head.appendChild(style);
  let lastSize = '';

  function build() {
    const width = reel.clientWidth;
    const height = reel.clientHeight;
    const size = `${width}x${height}`;
    if (size === lastSize) return;
    lastSize = size;

    const m = measure(width, height);
    if (!m) return;
    const { h, radius, columns, sweep, unit, limit } = m;

    const px = (n) => `${round(n * h)}px`; // lengths are multiples of the tile height
    const r = round(radius);
    // Out to the axis, round it, back in: puts a box on the cylinder
    const turn = (d) => `translateZ(${r}px) rotateY(${round(d)}deg) translateZ(-${r}px)`;

    // Hidden while off-screen, so the jump back to the start is never seen
    const hide = round(((sweep - limit) / (2 * sweep || 1)) * 100);
    style.textContent =
      `@keyframes reelOrbit{` +
      `from{transform:${turn(-sweep)}}to{transform:${turn(sweep)}}` +
      `0%,${hide}%,${100 - hide}%,100%{visibility:hidden}` +
      `${hide + 0.001}%,${100 - hide - 0.001}%{visibility:visible}}`;

    const share = ASPECT / SLICES;
    const duration = columns * SPEED;

    const stage = document.createElement('div');
    stage.className = 'reel-stage';
    stage.style.perspective = `${round(r * CAMERA)}px`;
    stage.style.perspectiveOrigin = `50% ${AXIS}%`;
    const mask = `linear-gradient(90deg, transparent, #000 ${FADE}%, #000 ${100 - FADE}%, transparent)`;
    stage.style.maskImage = mask;
    stage.style.webkitMaskImage = mask;

    for (let t = 0; t < columns; t++) {
      // Numbers the tiles in the order they come on screen
      const first = columns - 1 - t;

      const tile = document.createElement('div');
      tile.className = 'reel-tile';
      tile.style.left = `calc(50% - ${px(ASPECT / 2)})`;
      tile.style.top = `calc(${AXIS}% - ${px(0.5)})`;
      tile.style.width = px(ASPECT);
      tile.style.height = px(1);
      // Tile t starts t tiles along the loop
      tile.style.animation = `reelOrbit ${duration}s linear ${-t * SPEED}s infinite`;

      const imgs = [];
      for (let k = 0; k < SLICES; k++) {
        const slice = document.createElement('div');
        slice.className = 'reel-slice';
        slice.style.left = px((ASPECT - share) / 2);
        // A pixel wider than its share, so no hairline opens between strips
        slice.style.width = k === SLICES - 1 ? px(share) : `calc(${px(share)} + 1px)`;
        slice.style.height = px(1);
        slice.style.transform = turn((ASPECT / 2 - (k + 0.5) * share) * unit);

        const img = document.createElement('img');
        img.src = IMAGES[first % IMAGES.length];
        img.alt = '';
        img.draggable = false;
        img.style.left = px(-k * share);
        img.style.width = px(ASPECT);
        img.style.height = px(1);

        slice.appendChild(img);
        tile.appendChild(slice);
        imgs.push(img);
      }

      // Each time the tile wraps (out of sight) it takes the next photo
      tile.addEventListener('animationiteration', (e) => {
        const lap = Math.round(e.elapsedTime / duration);
        const src = IMAGES[(lap * columns + first) % IMAGES.length];
        imgs.forEach((img) => { img.src = src; });
      });

      stage.appendChild(tile);
    }

    reel.replaceChildren(stage);
  }

  // Rebuild when the hero changes size (at most once per frame)
  let frame = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(build);
  }).observe(reel);
}
