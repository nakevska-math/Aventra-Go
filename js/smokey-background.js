/* =========================================
   Aventra Go — smoky background (login.html)
   Draws soft teal/aqua smoke that slowly drifts over navy, on a full-page
   <canvas>. It uses WebGL (the browser's built-in graphics drawing), no library.
   - prefers-reduced-motion: the smoke is drawn once and stands still.
   - No WebGL: the canvas is hidden and the CSS gradient behind it shows instead.
   ========================================= */

const canvas = document.getElementById("smoke-canvas");
const gl = canvas?.getContext("webgl", { antialias: false, alpha: false });

// Small program that runs on the graphics card for every pixel ("shader").
const VERTEX = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const FRAGMENT = `
precision mediump float;
uniform vec2 u_res;
uniform float u_time;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

// Several layers of noise on top of each other look like smoke
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.0 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.y;
  float t = u_time * 0.04;

  vec2 q = vec2(fbm(uv * 1.6 + vec2(t, -t * 0.5)),
                fbm(uv * 1.6 + vec2(5.2, 1.3) - t));
  float n = fbm(uv * 2.0 + q * 1.8 + vec2(t * 0.7, -t * 0.3));

  vec3 navy = vec3(0.059, 0.165, 0.239);  // --navy #0f2a3d
  vec3 teal = vec3(0.149, 0.800, 0.761);  // --teal #26CCC2
  vec3 aqua = vec3(0.416, 0.925, 0.882);  // --aqua #6AECE1

  float y = gl_FragCoord.y / u_res.y;
  vec3 col = mix(navy * 0.6, navy, y);                        // darker at the bottom
  col = mix(col, teal, smoothstep(0.45, 0.95, n) * 0.45);     // teal smoke
  col = mix(col, aqua, smoothstep(0.55, 1.0, n * q.x * 1.7) * 0.25); // brighter wisps
  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

function start() {
  const vs = compile(gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  if (!vs || !fs) return false;

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
  gl.useProgram(program);

  // Two triangles that cover the whole canvas
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, "a_pos");
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(program, "u_res");
  const uTime = gl.getUniformLocation(program, "u_time");

  // Smoke is soft, so half resolution looks the same and is much lighter
  const SCALE = 0.5;
  function resize() {
    const w = Math.max(1, Math.round(canvas.clientWidth * SCALE));
    const h = Math.max(1, Math.round(canvas.clientHeight * SCALE));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(uRes, w, h);
  }

  function draw(seconds) {
    resize();
    gl.uniform1f(uTime, seconds);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;

  function loop(ms) {
    draw(ms / 1000);
    frame = requestAnimationFrame(loop);
  }

  function apply() {
    cancelAnimationFrame(frame);
    if (still.matches) draw(20); // one still picture
    else frame = requestAnimationFrame(loop);
  }

  still.addEventListener("change", apply);
  window.addEventListener("resize", () => { if (still.matches) draw(20); });
  apply();
  return true;
}

if (canvas && (!gl || !start())) {
  canvas.hidden = true; // the CSS gradient behind it stays visible
}
