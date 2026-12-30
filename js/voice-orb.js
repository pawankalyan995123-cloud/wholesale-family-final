// LivingVoiceOrb — vanilla port of the supplied React component.
// A drop of warm glass: breathing when idle, rippling with (real or imitated)
// loudness while listening/speaking, drawn-in and fast while thinking.
// States: "idle" | "listening" | "thinking" | "speaking".
// colors: [body, light, rim] hex strings. level: number 0..1, a function
// returning 0..1 (asked every frame), or omitted to imitate a voice.
const FEEL = {
  idle: [0.35, 0.035, 0.66, 3],
  listening: [0.9, 0.085, 0.69, 4],
  thinking: [1.7, 0.055, 0.56, 6],
  speaking: [1.2, 0.115, 0.67, 5],
};
export const ORB_LABELS = { idle: "Ready", listening: "Listening", thinking: "Thinking", speaking: "Speaking" };

export function createVoiceOrb(canvas, { size = 260, colors = ["#e2502b", "#ffc46b", "#7a1230"], state = "idle", level = undefined } = {}) {
  const ctx = canvas?.getContext("2d");
  if (!ctx) return { setState() {}, setColors() {}, destroy() {} };
  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let curState = FEEL[state] ? state : "idle";
  let curLevel = level;
  let [body, light, rim] = colors;
  const dpr = Math.min((typeof devicePixelRatio !== "undefined" && devicePixelRatio) || 1, 2);
  canvas.width = canvas.height = Math.round(size * dpr);
  canvas.style.width = size + "px";
  canvas.style.height = size + "px";
  ctx.setTransform((size * dpr) / 200, 0, 0, (size * dpr) / 200, 0, 0);
  const feel = [...FEEL.idle];
  let loud = 0, t = 0, last = 0, frame = 0, seen = true, destroyed = false;

  const skin = (grow, shift, amount) => {
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const f = feel[3];
      const wave = (n) => Math.sin(a * n + t * 1.3 + shift) * 0.6 + Math.sin(a * (n - 1) - t * 1.9 + shift * 2) * 0.4;
      const k = f - Math.floor(f);
      const r = 100 * feel[2] * grow * (1 + (wave(Math.floor(f)) * (1 - k) + wave(Math.floor(f) + 1) * k) * amount);
      const x = 100 + Math.cos(a) * r, y = 100 + Math.sin(a) * r;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
  };
  const glow = (x, y, r, colour, alpha) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colour + alpha);
    g.addColorStop(1, colour + "00");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 200, 200);
  };
  const draw = (now) => {
    const dt = Math.min(50, now - last) / 1000 || 0.016;
    last = now;
    const talk = curState === "listening" || curState === "speaking";
    const fake = talk ? Math.max(0, Math.sin(now * 0.011) * 0.5 + 0.5) * (0.45 + 0.55 * Math.abs(Math.sin(now * 0.0023))) : 0;
    let goal;
    try { goal = typeof curLevel === "function" ? curLevel() : (curLevel ?? fake); } catch { goal = fake; }
    if (typeof goal !== "number" || !Number.isFinite(goal)) goal = 0;
    goal = Math.max(0, Math.min(1, goal));
    const ease = reduce ? 1 : 1 - Math.exp(-dt * 7);
    loud += ((reduce ? 0.4 : goal) - loud) * (reduce ? 1 : 1 - Math.exp(-dt * 16));
    FEEL[curState].forEach((v, i) => (feel[i] += (v - feel[i]) * ease));
    t += dt * feel[0] * (reduce ? 0 : 2.2);
    const move = feel[1] * (0.35 + loud);

    ctx.clearRect(0, 0, 200, 200);
    ctx.globalAlpha = 0.16 + loud * 0.12;
    ctx.fillStyle = body;
    skin(1.11 + loud * 0.09, 2.1, move * 1.3);
    ctx.fill();
    ctx.globalAlpha = 1;
    skin(1, 0, move);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = body;
    ctx.fillRect(0, 0, 200, 200);
    glow(100 + Math.cos(t * 0.7) * 46, 142 + Math.sin(t * 0.9) * 22, 92, rim, "ee");
    glow(100 + Math.cos(t * 1.1 + 2) * 40, 82 + Math.sin(t * 0.8 + 1) * 30, 74 + loud * 22, light, "f2");
    glow(100 + Math.cos(-t * 0.9 + 4) * 52, 104 + Math.sin(t * 1.2 + 3) * 40, 52, light, "88");
    const round = ctx.createRadialGradient(88, 76, 20, 100, 100, 100 * feel[2] * 1.08);
    round.addColorStop(0.55, rim + "00");
    round.addColorStop(1, rim + "b0");
    ctx.fillStyle = round;
    ctx.fillRect(0, 0, 200, 200);
    ctx.restore();
    ctx.save();
    ctx.translate(74, 100 - 60 * feel[2]);
    ctx.rotate(-0.5);
    ctx.scale(1, 0.46);
    const shine = ctx.createRadialGradient(0, 0, 0, 0, 0, 20);
    shine.addColorStop(0, "rgb(255 255 255 / 0.75)");
    shine.addColorStop(1, "rgb(255 255 255 / 0)");
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, 7);
    ctx.fill();
    ctx.restore();
  };
  const loop = (now) => { draw(now); if (!destroyed) frame = requestAnimationFrame(loop); };
  const start = () => {
    cancelAnimationFrame(frame);
    if (!destroyed && seen && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(loop); }
  };
  let observer = null;
  if (typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver(([e]) => { seen = e.isIntersecting; start(); });
    observer.observe(canvas);
  }
  document.addEventListener("visibilitychange", start);
  start();
  return {
    setState(s) { if (FEEL[s]) curState = s; },
    setLevel(l) { curLevel = l; },
    setColors(c) {
      if (Array.isArray(c) && c.length === 3) { [body, light, rim] = c; }
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", start);
    },
  };
}
