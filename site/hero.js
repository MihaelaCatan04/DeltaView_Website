// [DeltaView live] Hero figure: the Romanian coast drawn from the site's land mask,
// with particles drifting in a schematic coastal current (static/hero/flow.png, made by
// tools/make_hero_flow.py). Each particle is coloured by chlorophyll from the latest day
// (Copernicus L4 + our local line). The motion is illustrative; the colours are data.
(function () {
  const hero = document.querySelector(".hero");
  if (!hero) return;

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const back = document.createElement("canvas");   // land, coastline, graticule
  const trails = document.createElement("canvas"); // particle trails
  back.className = "fig fig-back";
  trails.className = "fig fig-trails";
  back.setAttribute("aria-hidden", "true");
  trails.setAttribute("aria-hidden", "true");
  hero.prepend(trails);
  hero.prepend(back);

  const caption = document.createElement("p");
  caption.className = "figcap";
  hero.querySelector(".stamp").after(caption);

  // viridis, the same scale as the map legend
  const VIR = [[68,1,84],[72,40,120],[62,74,137],[49,104,142],[38,130,142],[31,158,137],[53,183,121],[109,205,89],[180,222,44],[253,231,37]];
  const BUCKETS = 24;
  const colours = [];
  for (let i = 0; i < BUCKETS; i++) {
    const f = i / (BUCKETS - 1) * (VIR.length - 1), k = Math.min(Math.floor(f), VIR.length - 2), r = f - k;
    const c = VIR[k].map((v, j) => Math.round(v + (VIR[k + 1][j] - v) * r));
    colours.push(`rgba(${c[0]},${c[1]},${c[2]},${0.55 + 0.4 * i / (BUCKETS - 1)})`);
  }

  function loadImage(src) {
    return new Promise((ok, fail) => { const im = new Image(); im.onload = () => ok(im); im.onerror = fail; im.src = src; });
  }
  function pixels(im) {
    const c = document.createElement("canvas");
    c.width = im.width; c.height = im.height;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(im, 0, 0);
    return x.getImageData(0, 0, im.width, im.height).data;
  }

  let flow, fw, fh, mask, mw, mh, chlBucket = null, dayLabel = "";
  let box = { x: 0, y: 0, w: 0, h: 0 }, dpr = 1;
  let parts = [], seaCells = [], mouths = [];
  let running = false, visible = true;

  async function init() {
    const [fIm, mIm] = await Promise.all([loadImage("static/hero/flow.png"), loadImage("static/legacy/masca.png")]);
    fw = fIm.width; fh = fIm.height; flow = pixels(fIm);
    mw = mIm.width; mh = mIm.height; mask = pixels(mIm);
    for (let i = 0; i < fw * fh; i++) if (flow[i * 4 + 2] > 127) seaCells.push(i);

    // Danube mouths (Chilia, Sulina, Sf. Gheorghe) in flow-grid coordinates
    const g = { n: 45.39946, s: 43.60189, w: 28.40091, e: 31.49715 };
    mouths = [[45.33, 29.80], [45.155, 29.76], [44.885, 29.65]].map(([la, lo]) =>
      [(lo - g.w) / (g.e - g.w) * fw, (g.n - la) / (g.n - g.s) * fh]);

    try { await loadChl(); } catch (e) { /* no data yet: particles stay sea-foam */ }

    layout();
    for (let i = 0; i < count(); i++) parts.push(spawn(true));
    drawBack();
    setCaption();

    if (still) { for (let i = 0; i < 160; i++) step(); return; }
    new IntersectionObserver(es => { visible = es[0].isIntersecting; kick(); }).observe(hero);
    document.addEventListener("visibilitychange", kick);
    kick();
  }

  async function loadChl() {
    const idx = await (await fetch("data/index.json", { cache: "no-cache" })).json();
    const days = Object.keys(idx.zile).sort();
    const day = days[days.length - 1];
    const im = await loadImage(`data/days/${day}.png`);
    const px = pixels(im);
    const [lo, hi] = idx.scala, l0 = Math.log10(lo), l1 = Math.log10(hi);
    const { a, b } = idx.linii.l4;
    chlBucket = new Int8Array(im.width * im.height).fill(-1);
    for (let i = 0; i < im.width * im.height; i++) {
      const code = px[i * 4 + 1];                       // G = Copernicus L4
      if (!code) continue;
      const raw = l0 + (code - 1) / 253 * (l1 - l0);     // log10 mg/m³
      const cor = a + b * raw;                           // our local line
      const f = (cor - l0) / (l1 - l0);
      chlBucket[i] = Math.max(0, Math.min(BUCKETS - 1, Math.round(f * (BUCKETS - 1))));
    }
    const [y, m, d] = day.split("-");
    dayLabel = `${d}.${m}.${y}`;
  }

  function count() { return Math.round(Math.min(2200, Math.max(700, box.w * box.h / 260))); }

  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = hero.clientWidth, H = hero.clientHeight;
    for (const c of [back, trails]) {
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      c.style.width = W + "px"; c.style.height = H + "px";
    }
    // the map keeps its own aspect; it fills the hero height and sits on the right
    const aspect = mw / mh;
    const h = H * 1.3, w = h * aspect;
    const narrow = W < 760;
    const x = narrow ? (W - w) / 2 + w * 0.12 : W - w + w * 0.06;
    box = { x, y: -H * 0.02, w, h };
  }

  function toScreen(fx, fy) { return [box.x + fx / fw * box.w, box.y + fy / fh * box.h]; }

  function spawn(fresh) {
    let x, y;
    if (Math.random() < 0.4) {
      const m = mouths[(Math.random() * mouths.length) | 0];
      x = m[0] + (Math.random() - 0.5) * 6; y = m[1] + (Math.random() - 0.5) * 6;
    } else {
      const i = seaCells[(Math.random() * seaCells.length) | 0];
      x = i % fw + Math.random(); y = (i / fw | 0) + Math.random();
    }
    const life = 120 + Math.random() * 260;
    return { x, y, age: fresh ? Math.random() * life : 0, life };
  }

  function sea(x, y) {
    const i = (y | 0) * fw + (x | 0);
    return x >= 0 && y >= 0 && x < fw && y < fh && flow[i * 4 + 2] > 127;
  }
  function vel(x, y) {
    const i = ((y | 0) * fw + (x | 0)) * 4;
    return [(flow[i] - 128) / 127, (flow[i + 1] - 128) / 127];
  }
  function bucket(x, y) {
    if (!chlBucket) return -1;
    const mx = Math.min(mw - 1, x / fw * mw | 0), my = Math.min(mh - 1, y / fh * mh | 0);
    return chlBucket[my * mw + mx];
  }

  const SPEED = 0.55;
  function step() {
    const ctx = trails.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "rgba(0,0,0,0.045)";
    ctx.fillRect(0, 0, trails.width, trails.height);
    ctx.globalCompositeOperation = "source-over";
    ctx.lineWidth = 1;
    ctx.lineCap = "round";

    const paths = Array.from({ length: BUCKETS + 1 }, () => []);
    for (let k = 0; k < parts.length; k++) {
      const p = parts[k];
      if (++p.age > p.life || !sea(p.x, p.y)) { parts[k] = spawn(false); continue; }
      const [u, v] = vel(p.x, p.y);
      const nx = p.x + u * SPEED, ny = p.y + v * SPEED;
      if (!sea(nx, ny)) { parts[k] = spawn(false); continue; }
      const b = bucket(nx, ny);
      paths[b < 0 ? BUCKETS : b].push(p.x, p.y, nx, ny);
      p.x = nx; p.y = ny;
    }
    for (let b = 0; b <= BUCKETS; b++) {
      const s = paths[b];
      if (!s.length) continue;
      ctx.strokeStyle = b === BUCKETS ? "rgba(207,230,227,0.5)" : colours[b];
      ctx.beginPath();
      for (let i = 0; i < s.length; i += 4) {
        const [ax, ay] = toScreen(s[i], s[i + 1]), [bx, by] = toScreen(s[i + 2], s[i + 3]);
        ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
      }
      ctx.stroke();
    }
  }

  function drawBack() {
    const ctx = back.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, back.width, back.height);

    // land (very faint) and coastline (foam), from the mask
    const img = document.createElement("canvas");
    img.width = mw; img.height = mh;
    const ix = img.getContext("2d"), data = ix.createImageData(mw, mh);
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
      const i = y * mw + x, isSea = mask[i * 4] > 127;
      let edge = false;
      if (!isSea) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < mw && yy < mh && mask[(yy * mw + xx) * 4] > 127) edge = true;
      }
      const o = i * 4;
      if (edge) { data.data[o] = 207; data.data[o + 1] = 230; data.data[o + 2] = 227; data.data[o + 3] = 150; }
          }
    ix.putImageData(data, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, box.x, box.y, box.w, box.h);

    // graticule every 0.5°, like the map below
    const g = { n: 45.39946, s: 43.60189, w: 28.40091, e: 31.49715 };
    const L = document.documentElement.lang === "en" ? "." : ",";
    ctx.strokeStyle = "rgba(207,230,227,0.09)";
    ctx.fillStyle = "rgba(207,230,227,0.42)";
    ctx.font = "11px Inter, system-ui, sans-serif";
    ctx.setLineDash([2, 5]);
    for (let lon = 28.5; lon <= 31.5; lon += 0.5) {
      const x = box.x + (lon - g.w) / (g.e - g.w) * box.w;
      if (x < 0 || x > hero.clientWidth) continue;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, hero.clientHeight); ctx.stroke();
      ctx.fillText(lon.toFixed(1).replace(".", L) + "°E", x + 4, 16);
    }
    for (let lat = 44; lat <= 45; lat += 0.5) {
      const y = box.y + (g.n - lat) / (g.n - g.s) * box.h;
      ctx.beginPath(); ctx.moveTo(Math.max(0, box.x), y); ctx.lineTo(hero.clientWidth, y); ctx.stroke();
      ctx.fillText(lat.toFixed(1).replace(".", L) + "°N", hero.clientWidth - 52, y - 4);
    }
    ctx.setLineDash([]);
  }

  function setCaption() {
    const L = document.documentElement.lang === "en" ? "en" : "ro";
    const f = (typeof T !== "undefined" && T[L] && T[L].heroFig) || null;
    caption.textContent = f ? f(dayLabel) : "";
  }

  function loop() {
    if (!running) return;
    step();
    requestAnimationFrame(loop);
  }
  function kick() {
    const want = visible && !document.hidden;
    if (want && !running) { running = true; requestAnimationFrame(loop); }
    if (!want) running = false;
  }

  let rt;
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      layout(); drawBack();
      trails.getContext("2d").clearRect(0, 0, trails.width, trails.height);
      parts = parts.slice(0, count());
      while (parts.length < count()) parts.push(spawn(true));
      if (still) for (let i = 0; i < 160; i++) step();
    }, 150);
  });
  // language switch: re-draw labels and caption
  new MutationObserver(() => { if (mask) { drawBack(); setCaption(); } })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  init().catch(() => {});
})();
