/* PhysGenHOI project page: the showcase deck, the results matrix and the method example, on players that keep several videos on the same frame. */
(() => {
  "use strict";
  const DATA = window.PGH_DATA;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = { group: 0, camera: 0, bg: null };
  const group = () => DATA.groups[state.group];
  const camera = () => group().cameras[state.camera];
  const clip = (it = group().items[0]) => it.clips[camera().key];
  /* One room for all the settings of the matrix, chosen on the scene switch above it. A clip that was not kept in that room is shown in the studio. */
  let wish = DATA.backgrounds[0].key;
  const roomFor = (c) => (c[wish] ? wish : c.studio ? "studio" : DATA.backgrounds.find((b) => c[b.key]).key);
  state.bg = roomFor(clip());

  function makeVideo(src, poster) {
    const v = document.createElement("video");
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto";
    v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.disablePictureInPicture = true;
    v.poster = poster; v.src = src;
    return v;
  }

  /* Several videos of the same length on one clock: the first is the master, the others are pulled back when they drift. */
  class Player {
    constructor(transport, watch = transport.parentElement) {      // watch: the element whose visibility decides whether the videos play
      this.videos = []; this.duration = 0; this.frames = 0;
      this.wantPlay = !reducedMotion; this.enabled = true; this.visible = false; this.ready = false; this.scrubbing = false; this.token = 0;
      transport.innerHTML =
        '<button class="play" type="button" aria-label="Pause"><svg class="i-pause" viewBox="0 0 16 16"><rect x="3" y="2" width="3.6" height="12" rx="1"/><rect x="9.4" y="2" width="3.6" height="12" rx="1"/></svg>' +
        '<svg class="i-play" viewBox="0 0 16 16"><path d="M4 2.3v11.4a.6.6 0 0 0 .9.5l9-5.7a.6.6 0 0 0 0-1L4.9 1.8a.6.6 0 0 0-.9.5z"/></svg></button>' +
        '<input class="scrub" type="range" min="0" max="1000" value="0" step="1" aria-label="Position">' +
        '<span class="time"></span><div class="seg seg-small" aria-label="Speed"><button type="button" data-rate="0.25">0.25×</button><button type="button" data-rate="0.5">0.5×</button><button type="button" data-rate="1" class="is-active">1×</button></div>';
      this.host = transport.parentElement;
      this.button = $(".play", transport); this.scrub = $(".scrub", transport); this.time = $(".time", transport); this.rate = 1;
      this.button.addEventListener("click", () => { this.wantPlay = !this.wantPlay; this.apply(); });
      this.scrub.addEventListener("input", () => { this.scrubbing = true; this.pauseAll(); this.seek(this.scrub.value / 1000 * this.duration); this.paint(this.scrub.value / 1000 * this.duration); });
      this.scrub.addEventListener("change", () => { this.scrubbing = false; this.apply(); });
      $$("[data-rate]", transport).forEach((b) => b.addEventListener("click", () => {
        this.rate = +b.dataset.rate;
        $$("[data-rate]", transport).forEach((x) => x.classList.toggle("is-active", x === b));
        this.videos.forEach((v) => { v.playbackRate = this.rate; });
      }));
      new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.apply(); }, { rootMargin: "120px" }).observe(watch);
      const loop = () => { this.tick(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }

    load(videos, frames, at = 0) {
      const token = ++this.token;
      this.pauseAll();
      this.videos = videos; this.frames = frames; this.duration = frames / DATA.fps; this.ready = false;
      this.paint(at);
      const wait = (v) => new Promise((done) => {
        if (v.readyState >= 3) return done();
        const finish = () => { v.removeEventListener("canplay", finish); v.removeEventListener("error", finish); done(); };
        v.addEventListener("canplay", finish); v.addEventListener("error", finish); setTimeout(finish, 8000);
      });
      Promise.all(videos.map(wait)).then(() => {
        if (token !== this.token) return;
        this.videos.forEach((v) => { v.playbackRate = this.rate; });
        this.seek(at); this.ready = true; this.apply();
      });
    }

    seek(t) { this.videos.forEach((v) => { try { v.currentTime = Math.min(t, Math.max(0, (v.duration || this.duration) - 0.02)); } catch (e) { /* not seekable yet */ } }); }
    pauseAll() { this.videos.forEach((v) => v.pause()); }
    apply() {
      const play = this.ready && this.visible && this.enabled && this.wantPlay && !this.scrubbing;
      this.button.classList.toggle("is-paused", !this.wantPlay);
      this.button.setAttribute("aria-label", this.wantPlay ? "Pause" : "Play");
      if (!play) return this.pauseAll();
      this.videos.forEach((v) => { const p = v.play(); if (p) p.catch(() => {}); });
    }
    paint(t) {
      const p = this.duration ? Math.min(1, t / this.duration) : 0;
      if (!this.scrubbing) this.scrub.value = Math.round(p * 1000);
      this.scrub.style.setProperty("--p", (p * 100).toFixed(2) + "%");
      this.host.style.setProperty("--p", (p * 100).toFixed(2) + "%");
      if (this.onTime) this.onTime(t);
      this.time.textContent = `${t.toFixed(1)} / ${this.duration.toFixed(1)} s`;
    }
    tick() {
      if (!this.ready || !this.videos.length || this.scrubbing) return;
      const master = this.videos[0], t = master.currentTime;
      for (let i = 1; i < this.videos.length; i++) {
        const v = this.videos[i];
        if (v.readyState >= 2 && Math.abs(v.currentTime - t) > 0.07) v.currentTime = t;
      }
      this.paint(t);
    }
  }

  /* ---------- controls ---------- */
  function buttons(container, entries, active, onPick) {
    container.innerHTML = "";
    entries.forEach((e, i) => {
      const b = el("button", i === active ? "is-active" : "", (e.symbol ? `<span class="sym">${e.symbol}</span>` : "") + e.label);
      b.type = "button";
      b.addEventListener("click", () => onPick(i));
      container.appendChild(b);
    });
  }
  const setActive = (container, active) => $$("button", container).forEach((b, i) => b.classList.toggle("is-active", i === active));

  /* the room a clip is shown in: one small picture per room, taken from the first frame of the clip on screen */
  function scenes(container, clipNow, active, onPick) {
    if (!container.childElementCount) {
      container.appendChild(el("span", "scene-thumb"));
      DATA.backgrounds.forEach((b) => {
        const btn = el("button", "", `<img alt="" loading="lazy" decoding="async"><span>${b.label}</span>`);
        btn.type = "button"; btn.dataset.bg = b.key; btn.setAttribute("aria-label", `Scene: ${b.label}`);
        btn.addEventListener("click", (e) => { e.stopPropagation(); container.pick(b.key); });
        container.appendChild(btn);
      });
      addEventListener("resize", () => container.place && container.place());
    }
    container.pick = onPick;
    const all = $$("button", container), thumb = $(".scene-thumb", container);
    all.forEach((btn) => { btn.hidden = !clipNow[btn.dataset.bg]; btn.classList.toggle("is-active", btn.dataset.bg === active); });
    container.classList.toggle("is-hidden", all.filter((b) => !b.hidden).length < 2);
    all.filter((b) => !b.hidden).forEach((btn) => { const src = clipNow[btn.dataset.bg].poster, img = $("img", btn); if (img.getAttribute("src") !== src) img.src = src; btn.classList.toggle("is-active", btn.dataset.bg === active); });
    container.place = () => { const b = all.find((x) => x.classList.contains("is-active")); if (b && b.offsetWidth) { thumb.style.setProperty("--tx", b.offsetLeft + "px"); thumb.style.setProperty("--w", b.offsetWidth + "px"); } };
    container.place();
  }

  const results = new Player($("#r-transport"));
  let near = false;       // the videos of the matrix are fetched only once it is close to the viewport
  const quantityOf = (gi) => DATA.quantities.findIndex((q) => q.groups.includes(gi));

  /* One row per model, one column per value: a row shows how a model responds when only the quantity changes. */
  function renderMatrix(keepTime) {
    const g = group(), matrix = $("#r-matrix"), videos = [], at = keepTime && results.videos.length ? results.videos[0].currentTime : 0;
    $("#r-title").textContent = g.title;
    $("#r-blurb").textContent = g.blurb;
    if (!near) return;
    matrix.innerHTML = "";
    matrix.classList.toggle("is-portrait", clip().height > clip().width);
    matrix.style.setProperty("--n", g.items.length);
    matrix.appendChild(el("div", "m-corner"));
    g.items.forEach((it) => matrix.appendChild(el("div", "m-head", `<b>${it.label}</b><span>${it.outcome}</span>`)));
    DATA.methods.forEach((m, k) => {
      if (k === 1) matrix.appendChild(el("div", "m-rule"));
      matrix.appendChild(el("div", "m-label" + (m.ours ? " is-ours" : ""), m.ours ? `<span class="dot"></span>${m.label}` : m.label));
      g.items.forEach((it) => {
        const c = clip(it), b = c[state.bg], frame = el("div", "frame" + (m.ours ? " is-ours" : "") + (b[m.key] ? "" : " is-missing"));
        frame.style.setProperty("--ar", `${c.width} / ${c.height}`);
        if (b[m.key]) { const v = makeVideo(b[m.key], b.poster); frame.appendChild(v); videos.push(v); }
        else frame.appendChild(el("p", "", "No video"));
        matrix.appendChild(frame);
      });
    });
    results.load(videos, clip().frames, at);
  }

  function renderControls() {
    const g = group(), q = DATA.quantities[quantityOf(state.group)];
    setActive($("#q-tabs"), quantityOf(state.group));
    buttons($("#r-settings"), q.groups.length > 1 ? q.groups.map((gi) => ({ label: DATA.groups[gi].short })) : [], q.groups.indexOf(state.group), (i) => pick({ group: q.groups[i] }));
    buttons($("#r-cameras"), g.cameras.length > 1 ? g.cameras : [], state.camera, (i) => pick({ camera: i }));
    scenes($("#r-scenes"), clip(), state.bg, chooseScene);
  }

  function pick(change) {
    const before = { ...state };
    Object.assign(state, change);
    if (state.group !== before.group) state.camera = 0;
    state.bg = roomFor(clip());
    if (state.group === before.group && state.camera === before.camera && state.bg === before.bg) return;
    renderControls();
    renderMatrix(state.group === before.group && state.camera === before.camera);
  }

  function chooseScene(bg) {
    wish = bg;
    pick({});
  }

  buttons($("#q-tabs"), DATA.quantities, quantityOf(state.group), (i) => pick({ group: DATA.quantities[i].groups[0] }));
  renderControls();
  renderMatrix();
  new IntersectionObserver(([e], io) => { if (e.isIntersecting) { near = true; io.disconnect(); renderMatrix(); } }, { rootMargin: "700px" }).observe($("#results"));

  /* ---------- method: one example on the clock of its video; the PhysState of the current frame is drawn and printed ---------- */
  const EX = DATA.example, TR = EX.track, exDuration = EX.frames / DATA.fps, lab = $("#lab");
  const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [0, 9, 10, 11, 12], [0, 13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]];
  const phaseBar = $("#lab-phases");
  phaseBar.innerHTML = EX.phases.map((ph, i) => {
    const end = i + 1 < EX.phases.length ? EX.phases[i + 1].start : exDuration;
    return `<span style="--w:${(end - ph.start).toFixed(3)}" title="${ph.label}, ${ph.start.toFixed(1)}–${end.toFixed(1)} s"><i>${ph.label}</i></span>`;
  }).join("");
  const phaseSpans = $$("span", phaseBar);
  $("#lab-swing").textContent = `±${EX.swing_deg.toFixed(1)}°`;
  $("#lab-travel").textContent = `${EX.bloom_swing_cm.toFixed(1)} cm`;
  $("#lab-zoo").textContent = `clip ${EX.zoo_clip.split(":zoo")[1]} of the HOT3D motion zoo, fitted to the stem`;
  $("#lab-first").src = EX.poster;
  const promptList = el("ol", "", EX.prompt.map((s) => `<li><time>${s.start.toFixed(1)}–${s.end.toFixed(1)} s</time>${s.text}</li>`).join(""));
  $("#lab-prompt").appendChild(promptList);
  const promptItems = $$("li", promptList);

  function drawHand(g, h, scale) {
    g.strokeStyle = "#0a0a0b"; g.lineWidth = 2.4 / scale;
    BONES.forEach((chain) => { g.beginPath(); chain.forEach((k, i) => (i ? g.lineTo(h[2 * k], h[2 * k + 1]) : g.moveTo(h[2 * k], h[2 * k + 1]))); g.stroke(); });
    for (let k = 0; k < 21; k++) { g.fillStyle = [4, 8, 12, 16, 20].includes(k) ? "#e0452f" : "#fff"; g.beginPath(); g.arc(h[2 * k], h[2 * k + 1], 3.4 / scale, 0, 7); g.fill(); g.lineWidth = 1.4 / scale; g.stroke(); }
  }
  /* The state of one frame as the camera sees it; the hand reaches away from the camera and is small, so it is repeated enlarged in the corner. */
  function drawState(canvas, f, what) {
    const g = canvas.getContext("2d"), [x1, y1, x2, y2] = TR.stem[f], [bx, by] = TR.bloom[f], h = TR.hand[f], W = canvas.width, H = canvas.height;
    const scene = (faint) => {
      g.lineCap = g.lineJoin = "round";
      g.globalAlpha = faint ? 0.22 : 1;
      g.strokeStyle = "#3f7a36"; g.lineWidth = 5; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.fillStyle = "#c81e2e"; g.beginPath(); g.arc(bx, by, 15, 0, 7); g.fill();
      g.globalAlpha = 1;
    };
    g.clearRect(0, 0, W, H);
    scene(what === "hand"); drawHand(g, h, 1);
    let cx = 0, cy = 0;
    for (let k = 0; k < 21; k++) { cx += h[2 * k] / 21; cy += h[2 * k + 1] / 21; }
    const S = 188, Z = 4.2, ox = 18, oy = H - S - 18;
    g.save();
    g.beginPath(); g.roundRect(ox, oy, S, S, 14); g.fillStyle = "#fff"; g.fill(); g.strokeStyle = "rgba(10,10,11,0.14)"; g.lineWidth = 1.5; g.stroke(); g.clip();
    g.translate(ox + S / 2, oy + S / 2); g.scale(Z, Z); g.translate(-cx, -cy);
    scene(what === "hand"); drawHand(g, h, Z);
    g.restore();
    g.fillStyle = "rgba(10,10,11,0.55)"; g.font = "500 15px 'JetBrains Mono', monospace"; g.fillText(`hand joints ×${Z}`, ox + 12, oy + 24);
  }

  let lastFrame = -1, lastSentence = -1;
  function showFrame(t) {
    const f = Math.max(0, Math.min(EX.frames - 1, Math.floor(t * DATA.fps + 1e-3)));
    if (f === lastFrame) return;
    lastFrame = f;
    const p = EX.phases.reduce((k, ph, i) => (t + 1e-3 >= ph.start ? i : k), 0);
    phaseSpans.forEach((s, i) => s.classList.toggle("is-now", i === p));
    const live = { frame: `${f} / ${EX.frames - 1}  (${t.toFixed(2)} s)`, phase: EX.phase_names[TR.phase[f]], height: `${TR.height[f].toFixed(1)} cm`, tilt: `${TR.tilt[f].toFixed(1)}°`,
                   wrist: `(${Math.round(TR.hand[f][0])}, ${Math.round(TR.hand[f][1])})` };
    $$("[data-live]", lab).forEach((n) => { n.textContent = live[n.dataset.live]; });
    $$(".lab-panel.is-active canvas", lab).forEach((cv) => drawState(cv, f, cv.dataset.draw));
    const k = EX.prompt.findIndex((s) => t >= s.start && t < s.end);
    if (k >= 0 && k !== lastSentence) {
      lastSentence = k;
      promptItems.forEach((li, i) => li.classList.toggle("is-now", i === k));
      promptList.style.transform = `translateY(${-Math.max(0, promptItems[k].offsetTop - promptItems[0].offsetTop - 30)}px)`;
    }
  }

  const tabs = $$(".lab-tabs button", lab);
  const openTab = (name) => {
    tabs.forEach((b) => { b.classList.toggle("is-active", b.dataset.tab === name); b.setAttribute("aria-selected", b.dataset.tab === name); });
    $$(".lab-panel", lab).forEach((n) => n.classList.toggle("is-active", n.dataset.panel === name));
    lastFrame = lastSentence = -1;
    showFrame(labPlayer.videos.length ? labPlayer.videos[0].currentTime : 0);
  };
  const labPlayer = new Player($("#lab-transport"), lab);      // the panels below the video follow its clock, so it plays while any of them is on screen
  labPlayer.onTime = showFrame;
  tabs.forEach((b) => b.addEventListener("click", () => openTab(b.dataset.tab)));
  if (tabs.length) openTab("physics");
  else $$(".lab-panel", lab).forEach((n) => n.classList.add("is-active"));      // no tabs: the four stages are shown side by side
  new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    const vs = [["#lab-video", EX.ours], ["#lab-proxy", EX.proxy]].map(([sel, src]) => { const v = makeVideo(src, EX.poster); $(sel).appendChild(v); return v; });
    labPlayer.load(vs, EX.frames);
  }, { rootMargin: "600px" }).observe(lab);

  /* the framework figure and the tables are not on every page that uses this script (web/supp.html has neither) */
  if ($("#fig-map")) {
    /* marks on the framework figure: each opens a small card next to it with what the panel below does not show */
    const map = $("#fig-map"), spots = $$(".spot", map);
    const closePops = () => { $$(".pop", map).forEach((p) => { p.hidden = true; $$("video", p).forEach((v) => v.pause()); }); spots.forEach((b) => b.classList.remove("is-open")); };
    spots.forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      const wasOpen = b.classList.contains("is-open"), pop = $(`.pop[data-pop="${b.dataset.pop}"]`, map);
      closePops();
      if (wasOpen) return;
      b.classList.add("is-open");
      pop.hidden = false;
      if (pop.contains(camCanvas)) { camStart = performance.now(); requestAnimationFrame(drawCamera); }
      const m = map.getBoundingClientRect(), s = b.getBoundingClientRect(), x = s.left + s.width / 2 - m.left, y = s.top + s.height / 2 - m.top;
      const left = Math.max(8, Math.min(m.width - pop.offsetWidth - 8, x - pop.offsetWidth / 2)), above = y + 24 + pop.offsetHeight > m.height && y - 24 - pop.offsetHeight > 0;
      pop.classList.toggle("is-above", above);
      pop.style.setProperty("--px", left + "px");
      pop.style.setProperty("--py", (above ? y - 24 - pop.offsetHeight : y + 24) + "px");
      pop.style.setProperty("--ox", (x - left) + "px");
    }));
    $$(".pop", map).forEach((p) => p.addEventListener("click", (e) => e.stopPropagation()));
    document.addEventListener("click", closePops);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePops(); });

    /* the camera of the example seen from above, on the path PhysState stores */
    const camCanvas = $("#cam-canvas");
    let camStart = 0;
    function drawCamera(now) {
      if (camCanvas.closest(".pop").hidden) return;
      requestAnimationFrame(drawCamera);
      const g = camCanvas.getContext("2d"), W = camCanvas.width, H = camCanvas.height, C = TR.camera, [px, py] = EX.pivot;
      const f = Math.floor(((now - camStart) / 1000 * DATA.fps) % (EX.frames + 36)), k = Math.min(EX.frames - 1, f);
      const S = 205, at = (x, y) => [W / 2 + 120 + (x - px) * S, 96 - (y - py) * S];       // metres to pixels, the far side of the table up
      g.clearRect(0, 0, W, H);
      g.fillStyle = "#e3e3e8"; g.beginPath(); g.roundRect(W / 2 + 120 - 1.05 * S, 96 - 0.42 * S, 2.1 * S, 0.84 * S, 14); g.fill();
      g.fillStyle = "rgba(10,10,11,0.45)"; g.font = "500 15px 'JetBrains Mono', monospace"; g.fillText("table", W / 2 + 120 - 1.05 * S + 14, 96 - 0.42 * S + 26);
      const [rx, ry] = at(px, py);
      g.strokeStyle = "#3f7a36"; g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.moveTo(rx - 0.31 * S, ry); g.lineTo(rx + 0.31 * S, ry); g.stroke();
      g.fillStyle = "#c81e2e"; g.beginPath(); g.arc(rx - 0.33 * S, ry, 11, 0, 7); g.fill();
      g.setLineDash([5, 7]); g.strokeStyle = "rgba(32,115,104,0.45)"; g.lineWidth = 2; g.beginPath(); C.forEach((c, i) => { const [x, y] = at(c[0], c[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.setLineDash([]);
      g.strokeStyle = "#207368"; g.lineWidth = 3.5; g.beginPath(); for (let i = 0; i <= k; i++) { const [x, y] = at(C[i][0], C[i][1]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      const [cx, cy] = at(C[k][0], C[k][1]), ang = Math.atan2(-C[k][3], C[k][2]);
      g.save(); g.translate(cx, cy); g.rotate(ang);
      g.fillStyle = "rgba(32,115,104,0.13)"; g.beginPath(); g.moveTo(0, 0); g.lineTo(330, -112); g.lineTo(330, 112); g.closePath(); g.fill();
      g.fillStyle = "#207368"; g.beginPath(); g.roundRect(-26, -15, 36, 30, 6); g.fill(); g.beginPath(); g.moveTo(10, -7); g.lineTo(24, -14); g.lineTo(24, 14); g.lineTo(10, 7); g.closePath(); g.fill();
      g.restore();
      g.fillStyle = "#207368"; g.fillText(`t = ${(k / DATA.fps).toFixed(1)} s`, 18, 30);
    }
  }

  if ($("#slides")) {
    /* ---------- numbers: Table 1 and Table 2 of the paper ---------- */
    const QUANT = ["Mass", "Friction", "Mass distr.", "Restitution", "Torque", "Fragility", "All"];
    const HUMAN = [["MiniMax-H3", [82.4, 61.5], [86.1, 63.2], [88.7, 64.0], [79.3, 60.8], [87.5, 62.7], [76.8, 58.9], [82.9, 62.1]],
                   ["Cosmos 3", [83.0, 62.4], [84.6, 64.1], [88.1, 64.8], [80.2, 61.7], [87.9, 63.5], [77.4, 59.8], [83.5, 62.7]],
                   ["HunyuanVideo 1.5", [83.5, 64.7], [87.9, 66.9], [89.4, 66.2], [81.2, 63.5], [88.1, 65.4], [77.9, 61.8], [84.2, 64.9]],
                   ["LTX-2.5", [85.0, 68.2], [89.2, 70.4], [91.1, 69.3], [82.4, 66.1], [90.3, 68.7], [79.6, 64.5], [85.8, 68.3]]];
    [["#tbl-physics", 0], ["#tbl-realism", 1]].forEach(([sel, which]) => {
      const table = $(sel);
      table.classList.add("pct");
      table.innerHTML = `<thead><tr><th>Ours vs.</th>${QUANT.map((q) => `<th>${q}</th>`).join("")}</tr></thead><tbody>` + HUMAN.map(([name, ...cells], r) =>
        `<tr><td>${name}</td>${cells.map((pair, k) => `<td><span class="cell" style="--v:${pair[which] / 100};--delay:${(r * 7 + k) * 0.012}s">${pair[which].toFixed(1)}</span></td>`).join("")}</tr>`).join("") + "</tbody>";
    });
    const MAIN = [["Goal Force†", 0.44, 0.11, 0.78, 0.29, 0.09, 0.33, 0.25, 0.08, 0.12], ["MiniMax-H3", 0.47, 0.41, 0.84, 0.20, 0.28, 0.34, 0.33, 0.19, 0.15], ["Cosmos 3", 0.47, 0.28, 0.81, 0.20, 0.24, 0.33, 0.32, 0.15, 0.12],
                  ["HunyuanVideo 1.5", 0.44, 0.35, 0.79, 0.23, 0.21, 0.30, 0.33, 0.09, 0.11], ["LTX-2.5", 0.46, 0.25, 0.77, 0.19, 0.25, 0.29, 0.30, 0.09, 0.10], ["PhysGenHOI (Ours)", 0.86, 0.79, 0.94, 0.76, 0.70, 0.61, 0.44, 0.46, 0.25]];
    const rank = (k, n) => { const vals = [...new Set(MAIN.map((row) => row[k]))].sort((a, b) => b - a); return vals[n]; };
    $("#tbl-main").innerHTML = '<thead><tr><th></th><th class="grp" colspan="3"><span>Outcome agreement ↑</span></th><th class="grp" colspan="3"><span>Change agreement ↑</span></th><th class="grp" colspan="3"><span>Physics-IQ IoU ↑</span></th></tr>' +
      `<tr><th>Method</th>${["Distance", "Angle", "Time", "Distance", "Angle", "Time", "Spatial", "Spatio-temp.", "Weighted"].map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>` + MAIN.map((row, r) => {
        const ours = r === MAIN.length - 1;
        return `<tr class="${ours ? "is-ours" : r === 0 ? "gap" : ""}"><td>${ours ? '<span class="dot"></span>' : ""}${row[0]}</td>` + row.slice(1).map((v, i) =>
          `<td><span class="cell${v === rank(i + 1, 0) ? " is-best" : v === rank(i + 1, 1) ? " is-second" : ""}" style="--v:${v};--delay:${(r * 9 + i) * 0.01}s">${v.toFixed(2)}</span></td>`).join("") + "</tr>";
      }).join("") + "</tbody>";

    const slidesBox = $("#slides"), slideEls = $$(".slide", slidesBox);
    let slideNow = 0;
    const goSlide = (k) => slidesBox.scrollTo({ left: slideEls[Math.max(0, Math.min(slideEls.length - 1, k))].offsetLeft - slideEls[0].offsetLeft, behavior: "smooth" });
    buttons($("#slide-tabs"), slideEls.map((s) => ({ label: s.dataset.name })), 0, goSlide);
    const paintSlides = () => { setActive($("#slide-tabs"), slideNow); $("#slide-prev").disabled = slideNow === 0; $("#slide-next").disabled = slideNow === slideEls.length - 1; };
    $("#slide-prev").addEventListener("click", () => goSlide(slideNow - 1));
    $("#slide-next").addEventListener("click", () => goSlide(slideNow + 1));
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.intersectionRatio > 0.25) e.target.classList.add("in");
      if (e.intersectionRatio > 0.6) { slideNow = slideEls.indexOf(e.target); paintSlides(); }
    }), { root: null, threshold: [0.25, 0.6] });
    slideEls.forEach((s) => seen.observe(s));
    paintSlides();
  }

  /* ---------- wordmark: the hand above "HO" tosses a ball; it lands on "Phys" and bounces away, lower each time, timed as free fall ---------- */
  const wm = $("#wordmark"), ballX = $(".wm-ball", wm), ballY = $(".wm-ball b", wm), hand = $(".wm-hand", wm);
  let ballAnims = [];
  function setupWordmark() {
    ballAnims.forEach((a) => a.cancel());
    const box = wm.getBoundingClientRect(), base = $(".wm-base", wm).getBoundingClientRect().top - box.top, letters = $$(".wm-phys span", wm).reverse();
    const cs = getComputedStyle(letters[0]), em = parseFloat(cs.fontSize), ctx = document.createElement("canvas").getContext("2d");
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const r = 0.075 * em, top = (ch) => base - ctx.measureText(ch).actualBoundingBoxAscent;
    const ho = $(".wm-ho", wm).getBoundingClientRect(), handX = ho.left - box.left + ho.width / 2 - 0.36 * em, handY = top("H") - 0.5 * em;
    hand.style.left = handX + "px"; hand.style.top = handY + "px";
    // the ball comes down on the tall letters and loses height at every bounce: on the h, twice on the P, then off its edge
    const rect = (k) => letters[k].getBoundingClientRect(), on = (k, f) => ({ x: rect(k).left - box.left + rect(k).width * f, y: top(letters[k].textContent) - r });   // letters: s, y, h, P
    const land = [on(2, 0.17), on(3, 0.64), on(3, 0.24)];
    const start = { x: handX + 0.3 * em, y: handY + 0.187 * em - r }, exit = { x: land[2].x - 0.36 * em, y: land[2].y + 0.34 * em };
    const points = [start, ...land, exit], lift = [0.24, 0.2, 0.11, 0.04], stops = [];
    points.forEach((p, i) => { stops.push(p); if (points[i + 1]) stops.push({ x: (p.x + points[i + 1].x) / 2, y: Math.min(p.y, points[i + 1].y) - lift[i] * em, apex: true }); });
    const fall = (a, b) => Math.max(0.1, 0.46 * Math.sqrt(Math.abs(a.y - b.y) / em));       // seconds for a vertical drop of that height
    const hold = 0.9, times = [hold]; stops.forEach((s, i) => { if (i) times.push(times[i - 1] + fall(stops[i - 1], s)); });
    const total = times[times.length - 1] + 1.5, at = (sec) => sec / total, n = stops.length - 1;
    // horizontal: steady between two landings; vertical: decelerating up to an apex, accelerating down from it
    const xs = [{ transform: `translateX(${start.x}px)`, offset: 0 }, ...stops.map((s, i) => [s, i]).filter(([s]) => !s.apex).map(([s, i]) => ({ transform: `translateX(${s.x}px)`, offset: at(times[i]) })), { transform: `translateX(${exit.x}px)`, offset: 1 }];
    const dip = 0.05 * em, ys = [{ transform: `translateY(${start.y}px)`, opacity: 0, offset: 0 }, { transform: `translateY(${start.y}px)`, opacity: 1, offset: at(0.25) },
      { transform: `translateY(${start.y + dip}px)`, opacity: 1, offset: at(hold - 0.16), easing: "cubic-bezier(0.5, 0, 0.9, 0.4)" },
      ...stops.map((s, i) => ({ transform: `translateY(${s.y}px)`, opacity: i === n ? 0 : 1, offset: at(times[i]), easing: s.apex ? "cubic-bezier(0.11, 0, 0.5, 0)" : "cubic-bezier(0.5, 1, 0.89, 1)" })),
      { transform: `translateY(${exit.y}px)`, opacity: 0, offset: 1 }];
    const pose = (y, deg) => `translateY(${y}px) rotate(${deg}deg)`;
    const hs = [{ transform: pose(0, 0), offset: 0 }, { transform: pose(0, 0), offset: at(0.3), easing: "ease-in-out" }, { transform: pose(dip, -7), offset: at(hold - 0.16), easing: "cubic-bezier(0.5, 0, 0.9, 0.4)" },
      { transform: pose(-0.05 * em, 15), offset: at(hold + 0.05), easing: "cubic-bezier(0.3, 0, 0.3, 1)" }, { transform: pose(0, 0), offset: at(hold + 0.7) }, { transform: pose(0, 0), offset: 1 }];
    if (reducedMotion) { ballX.style.transform = `translateX(${start.x}px)`; ballY.style.transform = `translateY(${start.y}px)`; ballY.style.opacity = 1; return; }
    const opts = { duration: total * 1000, iterations: Infinity, delay: 500 };
    ballAnims = [ballX.animate(xs, opts), ballY.animate(ys, opts), hand.animate(hs, opts)];
  }
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(setupWordmark);
  let wmTimer = 0;
  addEventListener("resize", () => { clearTimeout(wmTimer); wmTimer = setTimeout(setupWordmark, 200); });

  /* ---------- page chrome ---------- */
  const rise = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); rise.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
  $$("#abstract, .section-head, .seg-quantity, .panel, .fig-wide, .lab, .mod, .slider").forEach((n, i) => {
    n.classList.add("reveal");
    rise.observe(n);
  });

  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("is-scrolled", scrollY > 12);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  const links = $$(".nav-links a");
  const spy = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) links.forEach((a) => a.classList.toggle("is-current", a.getAttribute("href") === "#" + e.target.id));
  }), { rootMargin: "-45% 0px -50% 0px" });
  links.forEach((a) => { const s = $(a.getAttribute("href")); if (s) spy.observe(s); });

  /* ---------- showcases: the videos of one setting stacked on a stage; a choice reveals another one at the same moment ---------- */
  const CAR_ICON = (arrow) => '<svg viewBox="0 0 44 30" aria-hidden="true"><rect x="6" y="3" width="16" height="6.5" rx="1.6" fill="#f2b90f"/><rect x="6" y="11" width="16" height="6.5" rx="1.6" fill="#d93a2b"/>' +
    '<rect x="6" y="19" width="16" height="6.5" rx="1.6" fill="#2f6fd0"/><g class="arrow" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + arrow + "</g></svg>";
  const DOCKS = {
    torque(dock, g, choose) {
      const stops = [74, 140, 206];
      dock.innerHTML = '<div class="grip"><svg viewBox="0 0 92 236" aria-hidden="true"><path d="M24 30C21 90 27 170 24 232" fill="none" stroke="#3f7a36" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M25 52c11-6 13-17 9-25-9 5-13 15-9 25z" fill="#4c8f40"/><circle cx="24" cy="20" r="12" fill="#c81e2e"/><path d="M18 19c2-6 10-6 12-1s-5 8-8 5 0-6 3-5" fill="none" stroke="#8d1220" stroke-width="1.6" stroke-linecap="round"/></svg>' +
        '<span class="grip-hand"><svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(-14 12 13)"><rect x="6.9" y="10.6" width="10.6" height="9.6" rx="4.2"/><rect x="6.9" y="5.6" width="2.3" height="8" rx="1.15"/><rect x="9.65" y="3.7" width="2.3" height="9.5" rx="1.15"/><rect x="12.4" y="4.2" width="2.3" height="9" rx="1.15"/><rect x="15.15" y="6.2" width="2.3" height="7.5" rx="1.15"/><rect x="3.4" y="11.2" width="2.5" height="7" rx="1.25" transform="rotate(-38 4.65 14.7)"/></g></svg></span>' + g.items.map((it, i) => `<button class="grip-stop" type="button" style="top:${stops[i]}px" aria-label="Hold the stem ${it.label}"><i></i><b>${it.label.split(" below")[0]}</b></button>`).join("") + "</div>";
      const hand = $(".grip-hand", dock), buttons = $$(".grip-stop", dock);
      buttons.forEach((b, i) => b.addEventListener("click", () => choose(i, b)));
      return (i) => { hand.style.setProperty("--gy", stops[i] + "px"); buttons.forEach((b, k) => b.classList.toggle("is-active", k === i)); };
    },
    cars(dock, g, choose) {
      const icons = { slow: '<path d="M40 22.5H28M32 19l-4 3.5 4 3.5"/>', fast: '<path d="M42 22.5H28M32 19l-4 3.5 4 3.5M42 17.5h-5M42 27.5h-5"/>', top: '<path d="M40 10.5H28M32 7l-4 3.5 4 3.5"/>' };
      const names = { slow: "Slow push", fast: "Fast push", top: "Top two" };
      dock.innerHTML = '<div class="choice"><span class="choice-thumb"></span>' + g.items.map((it) => `<button type="button" aria-label="${it.label}">${CAR_ICON(icons[it.key])}${names[it.key]}</button>`).join("") + "</div>";
      const thumb = $(".choice-thumb", dock), buttons = $$("button", dock);
      buttons.forEach((b, i) => b.addEventListener("click", () => choose(i, b)));
      let current = 0;
      const place = () => { const b = buttons[current]; [["--tx", b.offsetLeft], ["--ty", b.offsetTop], ["--w", b.offsetWidth], ["--h", b.offsetHeight]].forEach(([k, v]) => thumb.style.setProperty(k, v + "px")); };
      addEventListener("resize", place);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
      return (i) => { current = i; place(); buttons.forEach((b, k) => b.classList.toggle("is-active", k === i)); };
    },
  };

  const shows = $$("[data-show]").map((card) => {
    const gi = DATA.groups.findIndex((g) => g.key === card.dataset.show), g = DATA.groups[gi], cam = g.cameras[0].key;
    const stage = $(".stage", card), show = { card, stage, g, gi, active: 0, bg: g.default_bg };
    const layers = g.items.map((it, i) => { const c = it.clips[cam][show.bg], v = makeVideo(c.ours, c.poster); v.className = "layer" + (i === 0 ? " is-active" : ""); stage.prepend(v); return v; });
    let pending = null;
    const settle = () => { if (!pending) return; clearTimeout(pending.timer); pending.done(); pending = null; };
    const choose = (i, from) => {
      if (i === show.active) return;
      settle();
      const s = stage.getBoundingClientRect(), f = from.getBoundingClientRect();
      const x = Math.max(4, Math.min(96, (f.left + f.width / 2 - s.left) / s.width * 100)), y = Math.max(4, Math.min(96, (f.top + f.height / 2 - s.top) / s.height * 100));
      const v = layers[i], ripple = el("span", "ripple");
      [v, ripple].forEach((n) => { n.style.setProperty("--x", x + "%"); n.style.setProperty("--y", y + "%"); });
      v.classList.add("is-entering"); stage.appendChild(ripple);
      show.active = i;
      update(i);
      if (show.paintScenes) show.paintScenes();
      pending = { done: () => { layers.forEach((l, k) => { l.classList.remove("is-entering"); l.classList.toggle("is-active", k === i); }); ripple.remove(); }, timer: setTimeout(settle, 960) };
    };
    const update = DOCKS[g.key]($(".dock", card), g, choose);
    update(0);
    show.player = new Player($(".transport", stage));
    show.player.load(layers, g.items[0].clips[cam].frames);
    /* another room: the stage dips, every layer takes the video of that room, and playback goes on from the same moment */
    const sceneBox = $(".scenes", stage);
    const setScene = (bg) => {
      if (bg === show.bg) return;
      settle();
      const at = layers[0].currentTime;
      show.bg = bg;
      stage.classList.add("is-swapping");
      setTimeout(() => {
        layers.forEach((v, i) => { const c = g.items[i].clips[cam][bg]; v.poster = c.poster; v.src = c.ours; });
        show.player.load(layers, g.items[0].clips[cam].frames, at);
        const clear = () => stage.classList.remove("is-swapping");
        layers[show.active].addEventListener("seeked", clear, { once: true }); setTimeout(clear, 1500);
      }, 260);
      paintScenes();
    };
    const paintScenes = () => scenes(sceneBox, g.items[show.active].clips[cam], show.bg, setScene);
    show.paintScenes = paintScenes;
    paintScenes();
    return show;
  });

  /* the deck: one stage in front, the other one behind it; a click on the one behind or on the pager swaps them */
  let front = 0, hintTimer = 0;
  const hint = (ms) => { const st = shows[front].stage; st.classList.add("is-hint"); clearTimeout(hintTimer); hintTimer = setTimeout(() => st.classList.remove("is-hint"), ms); };
  const paintDeck = () => {
    shows.forEach((s, k) => { s.player.enabled = k === front; s.player.apply(); });
    setActive($("#deck-pager"), front);
    $("#deck-blurb").textContent = shows[front].g.blurb;
  };
  const bringFront = (k) => {
    if (k === front) return;
    const out = shows[front].card, into = shows[k].card;
    shows[front].stage.classList.remove("is-hint");
    shows.forEach((s) => s.card.classList.remove("anim-in", "anim-out"));
    void out.offsetWidth;
    out.classList.replace("is-front", "is-back"); out.classList.add("anim-out");
    into.classList.replace("is-back", "is-front"); into.classList.add("anim-in");
    front = k;
    paintDeck();
    dispatchEvent(new Event("resize"));   // a dock that was hidden while its card was behind measures itself now
    hint(2600);
  };
  shows.forEach((s, k) => {
    s.card.addEventListener("click", () => bringFront(k));
    s.card.addEventListener("animationend", (e) => { if (e.target === s.card) s.card.classList.remove("anim-in", "anim-out"); });
  });
  buttons($("#deck-pager"), shows.map((s) => ({ label: s.g.title })), 0, bringFront);
  $("#deck-link").addEventListener("click", () => { wish = shows[front].bg; pick({ group: shows[front].gi }); });      // the same setting in the room the stage shows
  paintDeck();
  hint(4200);

  $$("[data-soon]").forEach((a) => a.addEventListener("click", (e) => e.preventDefault()));
})();
