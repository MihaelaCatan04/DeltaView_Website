// DeltaView - page logic.
// Reads data/index.json (which days exist) and data/days/<day>.png (red = raw L3, green = raw L4, log codes 1..254).
// Everything else - our line, the 7-day composite, the lab check - is computed here, in the browser.
{
let L = "ro"; try { L = localStorage.getItem("dv_lang") || "ro" } catch (e) {}
const t = k => T[L][k];
const $ = id => document.getElementById(id);
const fmt = (x, d) => x == null ? "–" : (L == "ro" ? x.toFixed(d).replace(".", ",") : x.toFixed(d));
const fdate = s => { const [y, m, d] = s.split("-"); return L == "ro" ? `${d}.${m}.${y}` : `${d}/${m}/${y}` };
const addDays = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) };

const CITIES = [["Sulina", 29.66, 45.16], ["Sf. Gheorghe", 29.61, 44.90], ["Constanța", 28.65, 44.17], ["Mangalia", 28.58, 43.81], ["Vama Veche", 28.57, 43.75]];
// Validation of Copernicus as delivered (Cătălin's analysis, 3x3 pixels, same day)
const VAL = [["EMODnet", 19, 1.07, 1.28], ["GEM 2022", 13, 1.02, 1.25], ["ASTRA 2025", 5, 0.68, 2.0], ["GEM 2021", 17, 2.79, 3.23, 1]];
const ALG = [["Copernicus regional", 30, 0.91, 1.62], ["POLYMER + raport regional", 26, 0.97, 1.60], ["ESA + raport regional", 17, 1.12, 1.37], ["ESA OC4Me (global)", 21, 2.95, 3.26], ["POLYMER (global)", 21, 2.61, 3.03]];
// Benchmark of our correction (notebook 03, section 3.2, honest test on 57 stations)
const COR = [["OURS: L3 + dreapta noastră", "OURS: L3 + our line", 41, 1.01, 1], ["OURS: test complet, cu alegerea corecției", "OURS: full test, incl. the choice", 42, 1.02, 1], ["Copernicus L3 300 m", "Copernicus L3 300 m", 48, 0.85], ["Copernicus L4 1 km", "Copernicus L4 1 km", 55, 0.89], ["Sentinel-3 NN (global)", "Sentinel-3 NN (global)", 84, 1.62], ["Sentinel-3 OC4Me (global)", "Sentinel-3 OC4Me (global)", 117, 2.17]];
const FC = [["„Mâine e ca azi”", "“Tomorrow = today”", 79.5, 69.5, 61.0], ["Regresie AR-5", "AR-5 regression", 82.3, 73.2, 67.6], ["U-Net, fără Dunăre", "U-Net, without Danube", 83.0, 75.1, 69.3], ["U-Net, cu Dunăre", "U-Net, with Danube", 83.2, 75.0, 68.6]];

const VIR = ["#440154", "#482878", "#3e4989", "#31688e", "#26828e", "#1f9e89", "#35b779", "#6ece58", "#b5de2b", "#fde725"];
const AGE = ["#1a9850", "#66bd63", "#a6d96a", "#fee08b", "#fdae61", "#f46d43", "#d73027"];
const FILL_L4 = "#5b8fb0", SRC_L3 = "#1f77b4", SRC_L4 = "#ff7f0e";
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = (cs, f) => { const p = Math.max(0, Math.min(1, f)) * (cs.length - 1), i = Math.min(cs.length - 2, Math.floor(p)), a = hex(cs[i]), b = hex(cs[i + 1]), u = p - i; return a.map((v, k) => Math.round(v + (b[k] - v) * u)) };
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

// ---------- state ----------
const S = { mode: "cor", view: "zi", date: null, idx: 0, sel: null, play: null, tok: 0, show: false, z: 1, ox: 0, oy: 0 };
let IDX = null, EV = null, DAYS = [], MASK = null, G = null;
const PNG = {};                        // day -> {l3, l4} code arrays (cached)
let LAYER = null;                      // what is on the map now: {canvas, val, src, age, cov, med, kind}

// codes 1..254 -> mg/m3, and the same after our line; computed once per code
let RAW = null, COR3 = null, COR4 = null;
function makeTables() {
  const [lo, hi] = IDX.scala, l0 = Math.log10(lo), l1 = Math.log10(hi), ln = IDX.linii;
  RAW = new Float32Array(256); COR3 = new Float32Array(256); COR4 = new Float32Array(256);
  for (let c = 1; c < 255; c++) {
    const lg = l0 + (c - 1) / 253 * (l1 - l0);
    RAW[c] = 10 ** lg;
    COR3[c] = 10 ** (ln.l3.a + ln.l3.b * lg);
    COR4[c] = 10 ** (ln.l4.a + ln.l4.b * lg);
  }
}
const colourOf = v => { const [lo, hi] = IDX.scala; return ramp(VIR, (Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) };

// ---------- loading ----------
function loadPng(url) {
  return new Promise((ok, no) => {
    const im = new Image(); im.crossOrigin = "anonymous";
    im.onload = () => { const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0); ok(x.getImageData(0, 0, c.width, c.height).data) };
    im.onerror = no; im.src = url;
  });
}
async function getDay(day) {
  if (!IDX.zile[day]) return null;
  if (!PNG[day]) PNG[day] = loadPng(`data/days/${day}.png?v=${IDX.zile[day].s}`).then(d => {
    const n = G.nx * G.ny, l3 = new Uint8Array(n), l4 = new Uint8Array(n);
    for (let i = 0; i < n; i++) { l3[i] = d[i * 4]; l4[i] = d[i * 4 + 1] }
    return { l3, l4 };
  }).catch(() => null);
  return PNG[day];
}

// ---------- which days does the current view need ----------
const lastClearDay = () => { for (let i = DAYS.length - 1; i >= 0; i--) if (IDX.zile[DAYS[i]].l3 >= 60) return DAYS[i]; return DAYS[DAYS.length - 1] };
const week = d => [6, 5, 4, 3, 2, 1, 0].map(n => addDays(d, -n));
const camp = () => /^c\d/.test(S.view) ? EV.campanii[+S.view.slice(1)] : null;
function series() { if (S.view == "serie") return week(S.date); const c = camp(); return c ? c.zile.map(z => z.zi) : null }
const shownDay = () => { const s = series(); return s ? s[S.idx] : S.date };

// ---------- build the map layer ----------
async function build() {
  const tok = ++S.tok, n = G.nx * G.ny, cor = S.mode == "cor";
  const val = new Float32Array(n), src = new Uint8Array(n), age = new Uint8Array(n);   // src: 1 = L3, 2 = L4; age: days old + 1 (composite)
  let kind = "day", days;
  if (S.view == "comp") { kind = "comp"; days = week(S.date) } else days = [shownDay()];
  const data = await Promise.all(days.map(getDay));
  if (tok != S.tok) return;
  const anchor = data[data.length - 1];
  if (!data.some(Boolean)) { LAYER = { empty: true }; paint(); return }
  // newest L3 first; in the composite older days only fill what is still empty
  for (let k = data.length - 1; k >= 0; k--) {
    const d = data[k]; if (!d) continue;
    for (let i = 0; i < n; i++) {
      if (src[i] || !MASK[i]) continue;
      const c = d.l3[i]; if (!c) continue;
      val[i] = cor ? COR3[c] : RAW[c]; src[i] = 1; age[i] = data.length - k;
    }
  }
  let l3n = 0, sea = 0;
  for (let i = 0; i < n; i++) { if (MASK[i]) { sea++; if (src[i]) l3n++ } }
  if (cor && anchor) for (let i = 0; i < n; i++) {
    if (src[i] || !MASK[i]) continue;
    const c = anchor.l4[i]; if (!c) continue;
    val[i] = COR4[c]; src[i] = 2;
  }
  const vs = []; for (let i = 0; i < n; i += 3) if (src[i]) vs.push(val[i]);
  vs.sort((a, b) => a - b);
  LAYER = { kind, val, src, age, cov: sea ? l3n / sea * 100 : 0, med: vs.length ? vs[vs.length >> 1] : null, empty: !anchor && kind == "day", days, data };
  paint();
}
function paint() {
  const tok = S.tok;
  const c = document.createElement("canvas"); c.width = G.nx; c.height = G.ny;
  const x = c.getContext("2d"), id = x.createImageData(G.nx, G.ny), d = id.data;
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const nd = dark ? [24, 36, 42] : [238, 242, 243], ld = dark ? [58, 58, 54] : [217, 212, 204];
  const showAge = S.show && LAYER.kind == "comp", showSrc = S.show && LAYER.kind == "day" && S.mode == "cor";
  const cache = new Map();
  for (let i = 0; i < G.nx * G.ny; i++) {
    let rgb;
    if (!MASK[i]) rgb = ld;
    else if (LAYER.empty || !LAYER.src[i]) rgb = nd;
    else if (showAge) rgb = LAYER.src[i] == 2 ? hex(FILL_L4) : hex(AGE[Math.min(6, LAYER.age[i] - 1)]);
    else if (showSrc) rgb = hex(LAYER.src[i] == 1 ? SRC_L3 : SRC_L4);
    else { const v = LAYER.val[i]; rgb = cache.get(v); if (!rgb) { rgb = colourOf(v); cache.set(v, rgb) } }
    d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = 255;
  }
  x.putImageData(id, 0, 0); LAYER.canvas = c;
  $("mapmsg").hidden = !LAYER.empty; if (LAYER.empty) $("mapmsg").textContent = t("noDay");
  if (tok == S.tok) { renderStats(); renderVer(); renderChips(); draw() }
}

// ---------- panel ----------
function chipList() {
  const a = [{ k: "zi", lab: t("chDay"), sm: IDX.zile[S.date] ? fmt(IDX.zile[S.date].l3, 0) + "%" : "–" }, { k: "comp", lab: t("chComp") }, { k: "serie", lab: t("chSeries") }];
  EV.campanii.forEach((c, i) => a.push({ k: "c" + i, lab: t("grpCamp")(c.id), sm: t("nd")(c.zile.length) }));
  const lc = lastClearDay(); a.push({ k: "senin", lab: `${t("clear")} · ${fdate(lc)}`, sm: fmt(IDX.zile[lc].l3, 0) + "%", day: lc });
  if (IDX.zile[EV.vara]) a.push({ k: "vara", lab: `${t("summer")} · ${fdate(EV.vara)}`, sm: fmt(IDX.zile[EV.vara].l3, 0) + "%", day: EV.vara });
  return a;
}
function renderChips() {
  $("chips").innerHTML = chipList().map(s => {
    const on = s.day ? (S.view == "zi" && S.date == s.day) : (s.k == S.view && !(s.k == "zi" && chipList().some(q => q.day == S.date)));
    return `<button class="chip" data-k="${s.k}" ${s.day ? `data-day="${s.day}"` : ""} aria-pressed="${on}">${s.lab}${s.sm ? `<small class="num">${s.sm}</small>` : ""}</button>`
  }).join("");
  const comp = S.view == "comp", tog = comp || (S.mode == "cor" && S.view != "comp");
  $("srcTog").hidden = !tog; $("srcTogT").textContent = comp ? t("srcTogAge") : t("srcTogSrc");
  $("date").value = S.date;
  const i = DAYS.indexOf(S.date); $("dBack").disabled = i <= 0; $("dFwd").disabled = i >= DAYS.length - 1;
  renderDays(); renderKeys();
}
function renderKeys() {
  const k = [`<span><i style="background:var(--land)"></i>${t("kLand")}</span>`, `<span><i style="background:var(--nodata);border:1px solid var(--line)"></i>${t("kCloud")}</span>`, `<span><i style="background:var(--acc);border-radius:50%"></i>${t("kBuoy")}</span>`, `<span><i style="background:#7b3fa0;transform:rotate(45deg) scale(.85)"></i>${t("kCoast")} <small>· ${t("kCbHint")}</small></span>`];
  if (camp()) k.push(`<span><i style="background:#fff;border:2px solid #0f1d24;border-radius:50%"></i>${t("kProbe")}</span>`);
  $("keys").innerHTML = k.join("");
}
function renderDays() {
  const s = series(); $("days").hidden = !s; if (!s) { stopPlay(); return }
  const d = s[S.idx], info = IDX.zile[d], r = $("dRange"); r.max = s.length - 1; r.value = S.idx;
  $("dayLab").textContent = fdate(d);
  $("dayInfo").textContent = info ? t("dayInfo")(fmt(info.l3, 0), info.s == "NRT" ? t("nrt") : t("my")) : t("noDay");
  $("dPrev").disabled = S.idx == 0; $("dNext").disabled = S.idx == s.length - 1;
  $("dTicks").innerHTML = s.map((z, i) => { const c = IDX.zile[z] ? IDX.zile[z].l3 : 0; return `<span data-d="${i}" title="${fdate(z)} · ${fmt(c, 0)}%"><i style="height:${2 + c / 100 * 16}px;opacity:${i == S.idx ? 1 : .4}"></i><b style="font-weight:${i == S.idx ? 700 : 400}">${z.slice(8)}</b></span>` }).join("");
  $("dPlay").textContent = S.play ? "❚❚" : "▶"; $("dPlay").setAttribute("aria-label", t(S.play ? "pause" : "play"));
}
function renderStats() {
  if (!LAYER || LAYER.empty) { $("sCov").textContent = "–"; $("sMed").textContent = "–"; $("sSrc").textContent = "–" }
  else {
    $("sCov").textContent = fmt(LAYER.cov, 0) + "%"; $("sMed").textContent = fmt(LAYER.med, 2);
    const nrt = LAYER.days.some(d => IDX.zile[d] && IDX.zile[d].s == "NRT"); $("sSrc").textContent = nrt ? t("nrt") : t("my");
  }
  const ln = IDX.linii;
  let u = S.mode == "cor" ? t("uncCor")(ln.l3.typical_error_pct, ln.l4.typical_error_pct) : t("uncRaw")(IDX.eroare_livrat.l3);
  if (S.show && S.view == "comp") u = t("ageNote"); else if (S.show && S.mode == "cor") u = t("srcNote");
  $("unc").textContent = u; legend();
}
function legend() {
  const c = $("leg"), x = c.getContext("2d"), w = c.width;
  if (S.show && S.view == "comp") { for (let i = 0; i < 7; i++) { x.fillStyle = AGE[i]; x.fillRect(i * w / 8, 0, w / 8 + 1, 14) } x.fillStyle = FILL_L4; x.fillRect(7 * w / 8, 0, w / 8, 14); $("ticks").innerHTML = `<span>${t("daysAgo")(0)}</span><span>${t("daysAgo")(6)}</span><span>L4</span>`; return }
  if (S.show && S.mode == "cor") { x.fillStyle = SRC_L3; x.fillRect(0, 0, w / 2, 14); x.fillStyle = SRC_L4; x.fillRect(w / 2, 0, w / 2, 14); $("ticks").innerHTML = "<span>L3</span><span>L4</span>"; return }
  for (let i = 0; i < w; i++) { const r = ramp(VIR, i / (w - 1)); x.fillStyle = `rgb(${r})`; x.fillRect(i, 0, 1, 14) }
  $("ticks").innerHTML = [0.05, 0.2, 1, 5, 50].map(v => `<span>${fmt(v, v < 1 ? (v < 0.1 ? 2 : 1) : 0)}</span>`).join("");
}

// ---------- lab check (campaign days): satellite = median of 3x3 L3 pixels on the map shown ----------
function satAt(lon, lat) {
  const [px, py] = geo(lon, lat), cx = Math.floor(px), cy = Math.floor(py);
  if (cx < 0 || cy < 0 || cx >= G.nx || cy >= G.ny) return { out: true };
  const v = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= G.nx || y >= G.ny) continue; const i = y * G.nx + x; if (LAYER.src[i] == 1) v.push(LAYER.val[i]) }
  if (v.length < 3) return { n: v.length };
  v.sort((a, b) => a - b); return { sat: v[v.length >> 1], n: v.length };
}
const gmean = a => a.length ? Math.exp(a.reduce((u, x) => u + Math.log(x), 0) / a.length) : null;
const lnr = a => a.length ? Math.exp(Math.sqrt(a.reduce((u, x) => u + Math.log(x) ** 2, 0) / a.length)) : null;
function renderVer() {
  const c = camp(); if (!c || !LAYER || LAYER.empty) { $("ver").hidden = true; return }
  const d = c.zile[S.idx]; $("ver").hidden = false; $("verT").textContent = t("verT")(fdate(d.zi));
  const rows = d.probe.map(p => ({ ...p, ...satAt(p.lon, p.lat) }));
  const rs = rows.filter(p => p.sat).map(p => p.sat / p.lab);
  $("verSum").innerHTML = `<div><b class="num">${rows.length}</b>${t("sN")}</div><div><b class="num">${rs.length}</b>${t("sSat")}</div><div><b class="num">${rs.length ? "×" + fmt(gmean(rs), 2) : "–"}</b>${t("sMedR")}</div>`;
  $("verBody").innerHTML = rows.map(p => { const r = p.sat ? p.sat / p.lab : null, off = r && (r > 1.5 || r < 1 / 1.5); return `<tr data-s="${p.statie}" class="${S.sel == p.statie ? "sel" : ""}"><td>${p.statie}${p.steag ? ` <span class="warn" title="${t("flag")}">*</span>` : ""}</td><td class="num">${p.ora || "–"}</td><td class="num">${fmt(p.lab, 2)}</td><td class="num">${p.sat ? fmt(p.sat, 2) : `<span style="color:var(--mut)">${p.out ? t("outMap") : t("cloudSt")}</span>`}</td><td class="num${off ? " warn" : ""}">${r ? "×" + fmt(r, 2) : "–"}</td></tr>` }).join("");
  $("verNote").textContent = [(t("noteC")[c.id] || ""), t(S.mode == "cor" ? "campCor" : "campRaw"), t("pClick")].join(" ");
  campaignSummary(c);
}
async function campaignSummary(c) {                 // whole campaign, same method as on screen
  const tok = S.tok, cor = S.mode == "cor", all = [];
  for (const z of c.zile) {
    const d = await getDay(z.zi); if (!d) continue;
    for (const p of z.probe) {
      const [px, py] = geo(p.lon, p.lat), cx = Math.floor(px), cy = Math.floor(py); if (cx < 0 || cy < 0 || cx >= G.nx || cy >= G.ny) continue;
      const v = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = (cy + dy) * G.nx + cx + dx, k = d.l3[i]; if (k && MASK[i]) v.push(cor ? COR3[k] : RAW[k]) }
      if (v.length >= 3) { v.sort((a, b) => a - b); all.push(v[v.length >> 1] / p.lab) }
    }
  }
  if (tok != S.tok || !all.length) return;
  $("verNote").textContent = [(t("noteC")[c.id] || ""), t("campAll")(c.id, all.length, fmt(gmean(all), 2), fmt(lnr(all), 2)), t(S.mode == "cor" ? "campCor" : "campRaw"), t("pClick")].join(" ");
}

// ---------- drawing ----------
const buoys = () => EV.balize;
function geo(lon, lat) { return [(lon - G.lon_w) / (G.lon_e - G.lon_w) * G.nx, (G.lat_n - lat) / (G.lat_n - G.lat_s) * G.ny] }
function draw() {
  const cv = $("cv"), W = cv.clientWidth, H = cv.clientHeight, dpr = devicePixelRatio || 1; if (!W || !G) return;
  cv.width = W * dpr; cv.height = H * dpr; const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
  if (!LAYER || !LAYER.canvas) return;
  const k = W / G.nx * S.z; x.imageSmoothingEnabled = false; x.save(); x.translate(S.ox, S.oy); x.scale(k, k); x.drawImage(LAYER.canvas, 0, 0); x.restore();
  const P = (lon, lat) => { const [px, py] = geo(lon, lat); return [S.ox + px * k, S.oy + py * k] };
  x.font = "600 13px Inter,sans-serif"; x.lineJoin = "round";
  for (const [n, lo, la] of CITIES) { const [a, b] = P(lo, la); x.fillStyle = "#0f1d24"; x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill(); x.strokeStyle = "rgba(255,255,255,.9)"; x.lineWidth = 4; x.textAlign = "right"; x.strokeText(n, a - 7, b + 4); x.fillText(n, a - 7, b + 4) }
  for (const bz of buoys()) { const [a, b] = P(bz.lon, bz.lat), co = bz.tip == "coasta"; x.fillStyle = co ? "#7b3fa0" : (css("--acc") || "#e4572e"); x.strokeStyle = "#fff"; x.lineWidth = 1.5; x.beginPath(); if (co) { x.moveTo(a, b - 7); x.lineTo(a + 7, b); x.lineTo(a, b + 7); x.lineTo(a - 7, b); x.closePath() } else x.arc(a, b, 6, 0, 7); x.fill(); x.stroke(); const n = bz.baliza.replace("EUXRo", ""); x.fillStyle = "#0f1d24"; x.lineWidth = 4; x.strokeStyle = "rgba(255,255,255,.9)"; x.textAlign = "left"; x.strokeText(n, a + 9, b - 6); x.fillText(n, a + 9, b - 6) }
  const c = camp(); if (c) {
    for (const p of c.zile[S.idx].probe) {
      const [a, b] = P(p.lon, p.lat), sel = S.sel == p.statie, r = sel ? 10 : 7;
      x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = `rgb(${colourOf(Math.max(p.lab, IDX.scala[0]))})`; x.fill(); x.lineWidth = sel ? 3 : 2; x.strokeStyle = sel ? (css("--acc") || "#e4572e") : "#0f1d24"; x.stroke(); x.lineWidth = 1; x.strokeStyle = "#fff"; x.beginPath(); x.arc(a, b, r + 2, 0, 7); x.stroke();
      if (S.z >= 2 || sel) { x.font = "600 12px Inter,sans-serif"; x.textAlign = "left"; x.lineWidth = 4; x.strokeStyle = "rgba(255,255,255,.9)"; x.fillStyle = "#0f1d24"; x.strokeText(p.statie, a + 11, b - 8); x.fillText(p.statie, a + 11, b - 8) }
    }
  }
}
function probeAt(cx, cy) { const c = camp(); if (!c) return null; const k = $("cv").clientWidth / G.nx * S.z; let best = null, bd = 144; for (const p of c.zile[S.idx].probe) { const [px, py] = geo(p.lon, p.lat), dx = S.ox + px * k - cx, dy = S.oy + py * k - cy, q = dx * dx + dy * dy; if (q < bd) { bd = q; best = p } } return best }
function buoyAt(cx, cy) { const k = $("cv").clientWidth / G.nx * S.z; let best = null, bd = 196; for (const bz of buoys()) { if (bz.tip != "coasta") continue; const [px, py] = geo(bz.lon, bz.lat), dx = S.ox + px * k - cx, dy = S.oy + py * k - cy, q = dx * dx + dy * dy; if (q < bd) { bd = q; best = bz } } return best }
function focusProbe(st) { const p = camp().zile[S.idx].probe.find(q => q.statie == st); if (!p) return; S.sel = st; const W = $("cv").clientWidth, H = $("cv").clientHeight; S.z = Math.max(S.z, 3); const k = W / G.nx * S.z, [px, py] = geo(p.lon, p.lat); S.ox = W / 2 - px * k; S.oy = H / 2 - py * k; clampView(); renderVer(); draw() }
function hover(e) {
  if (!LAYER || !LAYER.canvas) return; const r = $("cv").getBoundingClientRect(), k = r.width / G.nx * S.z;
  const pr = probeAt(e.clientX - r.left, e.clientY - r.top);
  if (pr && !LAYER.empty) { const s = satAt(pr.lon, pr.lat); $("readout").textContent = t("hovP")(pr.statie, fmt(pr.lab, 2), s.sat ? fmt(s.sat, 2) : t("cloudSt"), s.sat ? fmt(s.sat / pr.lab, 2) : null); return }
  const px = Math.floor((e.clientX - r.left - S.ox) / k), py = Math.floor((e.clientY - r.top - S.oy) / k);
  if (px < 0 || py < 0 || px >= G.nx || py >= G.ny) { $("readout").textContent = t("hover"); return }
  const i = py * G.nx + px, lat = G.lat_n - (py + .5) / G.ny * (G.lat_n - G.lat_s), lon = G.lon_w + (px + .5) / G.nx * (G.lon_e - G.lon_w);
  const pos = `${fmt(lat, 3)}°N ${fmt(lon, 3)}°E · `;
  if (!MASK[i]) { $("readout").textContent = pos + t("land"); return }
  if (LAYER.empty || !LAYER.src[i]) { $("readout").textContent = pos + t("cloud"); return }
  const ln = IDX.linii, s = LAYER.src[i];
  const from = S.mode == "raw" ? t("srcL3raw") : (s == 1 ? t("srcL3cor")(ln.l3.typical_error_pct) : t("srcL4cor")(ln.l4.typical_error_pct));
  const when = LAYER.kind == "comp" && s == 1 ? " · " + t("daysAgo")(LAYER.age[i] - 1) : "";
  $("readout").textContent = `${pos}${fmt(LAYER.val[i], 2)} mg/m³ · ${from}${when}`;
}
function clampView() { const W = $("cv").clientWidth, H = $("cv").clientHeight; S.z = Math.max(1, Math.min(8, S.z)); S.ox = Math.min(0, Math.max(W - W * S.z, S.ox)); S.oy = Math.min(0, Math.max(H - H * S.z, S.oy)) }
function zoomAt(f, cx, cy) { const nz = Math.max(1, Math.min(8, S.z * f)), q = nz / S.z; S.ox = cx - (cx - S.ox) * q; S.oy = cy - (cy - S.oy) * q; S.z = nz; clampView(); draw() }

// ---------- coastal buoy chart (static data, 2024) ----------
const CBS = { sel: "EUXRoCB02", d: null, hx: null };
function renderCB() { const d = CBS.d; $("cbBox").hidden = !d; if (!d) return; const ks = Object.keys(d.balize);
  $("cbTabs").innerHTML = ks.map(k => `<button data-b="${k}" aria-pressed="${k == CBS.sel}">${k.replace("EUXRo", "")}</button>`).join("");
  const b = d.balize[CBS.sel], z = b.rezumat, fz = b.zile.filter((_, i) => b.baliza[i] != null);
  $("cbMet").innerHTML = `<div><b class="num">${z.zile_comune}</b>${t("cbM1")}</div><div><b class="num">${fmt(z.rmse, 2)}</b>${t("cbM2")} · ${t("cbM2b")} ${fmt(z.rmse_log, 2)}</div><div><b class="num">${fmt(z.r2_log, 2)}</b>${t("cbM3")} · ${t("cbM3b")} ${fmt(z.r2_lin, 2)}</div>`;
  $("cbSum").textContent = t("cbSum")(z.zile_baliza, fdate(fz[0]), fdate(fz[fz.length - 1]), z.zile_comune, fmt(z.raport_sat_baliza, 2)) + (CBS.sel == "EUXRoCB01" ? " " + t("cbCB01") : "") + " " + t("cbMetNote"); drawCB() }
function drawCB() { const d = CBS.d; if (!d || $("cbBox").hidden) return; const cv = $("cbCv"), W = cv.clientWidth, H = cv.clientHeight, dpr = devicePixelRatio || 1; if (!W) return; cv.width = W * dpr; cv.height = H * dpr; const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
  const b = d.balize[CBS.sel], t0 = Date.parse("2024-05-15"), t1 = Date.parse("2024-12-31"), L0 = -1, L1 = 2, ml = 38, mr = 8, mt = 8, mb = 22;
  const X = s => ml + (Date.parse(s) - t0) / (t1 - t0) * (W - ml - mr), Y = v => mt + (1 - (Math.log10(Math.max(v, 0.1)) - L0) / (L1 - L0)) * (H - mt - mb);
  const rc = v => { const e = document.createElement("span"); e.style.color = `var(${v})`; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c }; const mut = rc("--mut"), line = rc("--line"); x.font = "12px Inter,sans-serif";
  x.strokeStyle = line; x.lineWidth = 1; x.fillStyle = mut; x.textAlign = "right"; x.textBaseline = "middle";
  for (const v of [0.1, 1, 10, 100]) { const y = Y(v); x.beginPath(); x.moveTo(ml, y); x.lineTo(W - mr, y); x.stroke(); x.fillText(fmt(v, v < 1 ? 1 : 0), ml - 6, y) }
  x.textAlign = "center"; x.textBaseline = "top"; const mo = L == "ro" ? ["iun", "iul", "aug", "sep", "oct", "nov", "dec"] : ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  mo.forEach((m, i) => { const s = `2024-${String(i + 6).padStart(2, "0")}-01`; const xx = X(s); x.fillText(m, xx, H - mb + 5); x.beginPath(); x.moveTo(xx, H - mb); x.lineTo(xx, H - mb + 3); x.stroke() });
  x.save(); x.translate(11, mt + (H - mt - mb) / 2); x.rotate(-Math.PI / 2); x.textBaseline = "middle"; x.fillText("µg/l", 0, 0); x.restore();
  x.strokeStyle = "#3b6e8f"; x.lineWidth = 1.6; x.beginPath(); let prev = null; b.zile.forEach((s, i) => { const v = b.baliza[i]; if (v == null) { prev = null; return } const xx = X(s), yy = Y(v), gap = prev && Date.parse(s) - Date.parse(prev) > 86400000 * 1.5; if (!prev || gap) x.moveTo(xx, yy); else x.lineTo(xx, yy); prev = s }); x.stroke();
  x.fillStyle = css("--acc") || "#e4572e"; b.zile.forEach((s, i) => { const v = b.satelit[i]; if (v == null) return; x.beginPath(); x.arc(X(s), Y(v), 2.6, 0, 7); x.fill() });
  if (CBS.hx != null) { const s = b.zile[CBS.hx]; x.strokeStyle = mut; x.lineWidth = 1; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(X(s), mt); x.lineTo(X(s), H - mb); x.stroke(); x.setLineDash([]) } }
function cbHover(e) { const d = CBS.d; if (!d) return; const r = $("cbCv").getBoundingClientRect(), t0 = Date.parse("2024-05-15"), t1 = Date.parse("2024-12-31"), tt = t0 + (e.clientX - r.left - 38) / (r.width - 46) * (t1 - t0); const b = d.balize[CBS.sel]; let bi = null, bd = 4 * 86400000;
  b.zile.forEach((s, i) => { const q = Math.abs(Date.parse(s) - tt); if (q < bd) { bd = q; bi = i } }); CBS.hx = bi; $("cbRead").textContent = bi == null ? "" : t("cbHov")(fdate(b.zile[bi]), b.baliza[bi] == null ? "–" : fmt(b.baliza[bi], 2), b.satelit[bi] == null ? "–" : fmt(b.satelit[bi], 2)); drawCB() }

// ---------- static sections ----------
const tipEl = document.createElement("div"); tipEl.id = "tip"; tipEl.setAttribute("role", "tooltip"); tipEl.hidden = true; document.body.appendChild(tipEl);
function showTip(el) { const [k, i] = el.dataset.tip.split("."); const txt = (T[L][k] || [])[+i]; if (!txt) return; tipEl.textContent = txt; tipEl.hidden = false; const r = el.getBoundingClientRect(), w = Math.min(340, innerWidth - 24); tipEl.style.width = w + "px"; tipEl.style.left = Math.min(Math.max(12, r.left), innerWidth - w - 12) + "px"; let y = r.bottom + 8; tipEl.style.top = y + "px"; const h = tipEl.offsetHeight; if (y + h > innerHeight - 8) tipEl.style.top = Math.max(8, r.top - h - 8) + "px" }
const hideTip = () => { tipEl.hidden = true };
document.addEventListener("mouseover", e => { const el = e.target.closest("[data-tip]"); if (el) showTip(el); else hideTip() });
document.addEventListener("focusin", e => { const el = e.target.closest("[data-tip]"); if (el) showTip(el) }); document.addEventListener("focusout", hideTip);
addEventListener("scroll", hideTip, { passive: true });
function renderStatic() {
  const maxR = 4, pos = x => 50 + 50 * Math.log(x) / Math.log(maxR);
  $("valRows").innerHTML = VAL.map((r, i) => { const lo = pos(r[2] / r[3]), hi = pos(Math.min(r[2] * r[3], maxR)); return `<div class="row${r[4] ? " off" : ""}"><span><span class="tipt" tabindex="0" data-tip="srcTip.${i}">${r[0]}</span> <small style="color:var(--mut)">${r[1]} ${t("probes")}</small></span><div class="track"><div class="one" style="left:50%"></div><div class="bar" style="left:${Math.max(0, lo)}%;width:${Math.max(0, hi - Math.max(0, lo))}%"></div><div class="dot" style="left:${pos(r[2])}%"></div></div><span class="num">×${fmt(r[2], 2)}</span></div>` }).join("");
  $("valAxis").innerHTML = [0.25, 0.5, 1, 2, 4].map(v => `<span style="left:${pos(v)}%">×${fmt(v, v < 1 ? 2 : 0)}</span>`).join("");
  $("algBody").innerHTML = ALG.map((r, i) => `<tr><td><span class="tipt" tabindex="0" data-tip="algTip.${i}">${L == "en" ? r[0].replace("raport regional", "regional ratio") : r[0]}</span></td><td class="num">${r[1]}</td><td class="num">×${fmt(r[2], 2)}</td><td class="num">×${fmt(r[3], 2)}</td></tr>`).join("");
  $("corBody").innerHTML = COR.map(r => `<tr class="${r[4] ? "ours" : ""}"><td>${L == "ro" ? r[0] : r[1]}</td><td class="num">${r[2]}%</td><td class="num">×${fmt(r[3], 2)}</td></tr>`).join("");
  $("fcBody").innerHTML = FC.map(r => `<tr><td>${L == "ro" ? r[0] : r[1]}</td>${r.slice(2).map(v => `<td class="num">${fmt(v, 1)}%</td>`).join("")}</tr>`).join("");
}
function applyLang() {
  document.documentElement.lang = L;
  for (const el of document.querySelectorAll("[data-i]")) { const v = T[L][el.dataset.i]; if (typeof v == "string") el.textContent = v }
  for (const el of document.querySelectorAll("[data-h]")) el.innerHTML = T[L][el.dataset.h] || "";
  hideTip(); $("bRo").setAttribute("aria-pressed", L == "ro"); $("bEn").setAttribute("aria-pressed", L == "en");
  $("mRaw").setAttribute("aria-pressed", S.mode == "raw"); $("mCor").setAttribute("aria-pressed", S.mode == "cor");
  renderStatic(); if (CBS.d) renderCB();
  if (IDX) { $("stamp").textContent = t("stamp")(IDX.generat, fdate(DAYS[DAYS.length - 1])); $("dateNote").textContent = t("dateNote")(fdate(DAYS[0]), fdate(DAYS[DAYS.length - 1]), DAYS.length); renderChips(); if (LAYER) { renderStats(); renderVer(); draw() } }
}

// ---------- events ----------
function stopPlay() { if (S.play) { clearInterval(S.play); S.play = null; $("dPlay").textContent = "▶" } }
function nearestDay(d) { if (IDX.zile[d]) return d; let best = DAYS[0]; for (const z of DAYS) if (Math.abs(Date.parse(z) - Date.parse(d)) < Math.abs(Date.parse(best) - Date.parse(d))) best = z; return best }
function setDate(d, note) { const n = nearestDay(d); $("dateNote").textContent = n != d && note ? t("snapNote")(fdate(n)) : t("dateNote")(fdate(DAYS[0]), fdate(DAYS[DAYS.length - 1]), DAYS.length); S.date = n; if (camp() || S.view == "senin" || S.view == "vara") S.view = "zi"; if (S.view == "serie") S.idx = 6; S.sel = null; refresh() }
function refresh() { stopPlay(); renderChips(); build() }
const cv = $("cv"); let drag = null;
cv.addEventListener("pointerdown", e => { drag = [e.clientX, e.clientY, S.ox, S.oy]; cv.setPointerCapture(e.pointerId) });
cv.addEventListener("pointermove", e => { if (drag) { S.ox = drag[2] + e.clientX - drag[0]; S.oy = drag[3] + e.clientY - drag[1]; clampView(); draw() } hover(e) });
cv.addEventListener("pointerup", e => { const mv = drag ? Math.abs(e.clientX - drag[0]) + Math.abs(e.clientY - drag[1]) : 9; drag = null; if (mv < 4) { const r = cv.getBoundingClientRect(), p = probeAt(e.clientX - r.left, e.clientY - r.top); if (p) focusProbe(p.statie); else { const bz = buoyAt(e.clientX - r.left, e.clientY - r.top); if (bz && CBS.d && CBS.d.balize[bz.baliza]) { CBS.sel = bz.baliza; CBS.hx = null; renderCB(); $("cbBox").scrollIntoView({ behavior: "smooth", block: "center" }) } } } });
cv.addEventListener("wheel", e => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top) }, { passive: false });
$("zin").onclick = () => zoomAt(1.5, cv.clientWidth / 2, cv.clientHeight / 2); $("zout").onclick = () => zoomAt(1 / 1.5, cv.clientWidth / 2, cv.clientHeight / 2); $("zres").onclick = () => { S.z = 1; S.ox = 0; S.oy = 0; draw() };
new ResizeObserver(() => { if (G) { clampView(); draw() } }).observe(cv);
$("chips").addEventListener("click", e => { const b = e.target.closest(".chip"); if (!b) return; S.sel = null; S.show = false; $("src").checked = false;
  if (b.dataset.day) { S.view = "zi"; S.date = b.dataset.day; S.idx = 0 }
  else { S.view = b.dataset.k; const s = series(); S.idx = S.view == "serie" ? 6 : 0; const c = camp(); if (c) S.date = c.zile[0].zi }
  refresh() });
$("date").addEventListener("change", e => { if (e.target.value) setDate(e.target.value, true) });
$("dBack").onclick = () => { const i = DAYS.indexOf(S.date); if (i > 0) setDate(DAYS[i - 1]) };
$("dFwd").onclick = () => { const i = DAYS.indexOf(S.date); if (i < DAYS.length - 1) setDate(DAYS[i + 1]) };
function onIdx() { S.sel = null; const c = camp(); if (c) S.date = c.zile[S.idx].zi; renderChips(); build() }
$("dRange").addEventListener("input", e => { S.idx = +e.target.value; onIdx() });
$("dPrev").onclick = () => { if (S.idx > 0) { S.idx--; onIdx() } }; $("dNext").onclick = () => { const s = series(); if (s && S.idx < s.length - 1) { S.idx++; onIdx() } };
$("dTicks").addEventListener("click", e => { const sp = e.target.closest("[data-d]"); if (sp) { S.idx = +sp.dataset.d; onIdx() } });
$("dPlay").onclick = () => { if (S.play) { stopPlay(); renderDays(); return } S.play = setInterval(() => { const s = series(); if (!s) return stopPlay(); S.idx = (S.idx + 1) % s.length; S.sel = null; const c = camp(); if (c) S.date = c.zile[S.idx].zi; renderDays(); build() }, 1800); renderDays() };
$("cbTabs").addEventListener("click", e => { const bt = e.target.closest("button[data-b]"); if (bt) { CBS.sel = bt.dataset.b; CBS.hx = null; $("cbRead").textContent = ""; renderCB() } });
$("cbCv").addEventListener("pointermove", cbHover); $("cbCv").addEventListener("pointerleave", () => { CBS.hx = null; $("cbRead").textContent = ""; drawCB() });
new ResizeObserver(() => drawCB()).observe($("cbCv"));
$("verBody").addEventListener("click", e => { const tr = e.target.closest("tr[data-s]"); if (tr) focusProbe(tr.dataset.s) });
$("mRaw").onclick = () => { S.mode = "raw"; S.show = false; $("src").checked = false; applyLang(); build() };
$("mCor").onclick = () => { S.mode = "cor"; S.show = false; $("src").checked = false; applyLang(); build() };
$("src").onchange = e => { S.show = e.target.checked; if (LAYER) paint() };
$("bRo").onclick = () => { L = "ro"; try { localStorage.setItem("dv_lang", L) } catch (e) {} applyLang() };
$("bEn").onclick = () => { L = "en"; try { localStorage.setItem("dv_lang", L) } catch (e) {} applyLang() };

// ---------- start ----------
applyLang();
fetch("static/cb_2024.json").then(r => r.json()).then(d => { CBS.d = d; renderCB() }).catch(() => {});
Promise.all([
  fetch("data/index.json", { cache: "no-cache" }).then(r => r.json()),
  fetch("static/events.json").then(r => r.json()),
  loadPng("static/masca.png")
]).then(([idx, ev, mask]) => {
  IDX = idx; EV = ev; G = idx.grila; DAYS = Object.keys(idx.zile).sort();
  if (!DAYS.length) throw new Error("empty archive");
  MASK = new Uint8Array(G.nx * G.ny); for (let i = 0; i < MASK.length; i++) MASK[i] = mask[i * 4] > 0 ? 1 : 0;
  makeTables();
  $("date").min = DAYS[0]; $("date").max = DAYS[DAYS.length - 1];
  const newest = DAYS[DAYS.length - 1];
  S.date = newest; S.view = "zi";      // opens on the newest day Copernicus has (like notebook 03)
  applyLang(); build();
}).catch(() => { $("mapmsg").textContent = t("nodata") });
}
