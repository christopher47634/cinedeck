// Player boot: read the deck from the share link (?d=...) or an example (?ex=...), validate it,
// and hand the engine its scene list before its DOMContentLoaded boot runs.
(function () {
  const S = window.CineDeckSchema, W = window.CineDeckWorlds, EX = window.CineDeckExamples || {};
  window.__CWGL_OCEAN = (window.SCENES_PART_1 || []).find((s) => s.id === "ocean");
  const qs = new URLSearchParams(location.search);
  let raw = null, error = null;
  try {
    if (qs.get("d")) raw = S.decodeDeck(qs.get("d"));
    else raw = EX[qs.get("ex")] || EX[Object.keys(EX)[0]];
  } catch (e) { error = e; }
  let { deck, problems } = S.sanitizeDeck(raw);
  if (!S.isPlayable(deck)) {
    deck = S.sanitizeDeck(EX[Object.keys(EX)[0]]).deck;
    error = error || new Error("deck was empty");
  }
  if (problems.length) console.info("[cinedeck] repaired:", problems.join("; "));
  window.__CINEDECK = deck;
  window.SCENES_PART_1 = W.toScenes(deck);
  window.SCENES_PART_2 = [];

  document.documentElement.lang = deck.lang;
  document.documentElement.setAttribute("data-lang", deck.lang);
  document.title = `${deck.title} — CineDeck`;

  window.addEventListener("DOMContentLoaded", () => {
    const zh = deck.lang === "zh";
    const bar = document.createElement("div");
    bar.id = "cd-brand";
    bar.innerHTML = `
      <a href="/" class="cd-mark" title="CineDeck home">CineDeck</a>
      <span class="cd-title"></span>
      <button type="button" id="cd-share">${zh ? "复制分享链接" : "Copy share link"}</button>
      <a href="/#make" class="cd-make">${zh ? "做一个自己的 →" : "Make your own →"}</a>`;
    bar.querySelector(".cd-title").textContent = deck.title;
    document.body.appendChild(bar);
    const btn = bar.querySelector("#cd-share");
    btn.addEventListener("click", async () => {
      const url = location.href.split("#")[0];
      try { await navigator.clipboard.writeText(url); btn.textContent = zh ? "已复制" : "Copied"; }
      catch { window.prompt(zh ? "复制这个链接：" : "Copy this link:", url); }
      setTimeout(() => { btn.textContent = zh ? "复制分享链接" : "Copy share link"; }, 1800);
    });
    // Sticky playback controls for small screens (peer feedback 2026-12-16: on mobile the
    // deck became a tall column and Play/Next sat below the fold). Always visible on
    // narrow viewports; drives the engine's own director-bar buttons when present.
    const controls = document.createElement("div");
    controls.id = "cd-controls";
    controls.innerHTML = `
      <button type="button" data-cd="prev" aria-label="${zh ? "上一拍" : "Previous beat"}">‹ ${zh ? "上一拍" : "Prev"}</button>
      <button type="button" data-cd="auto" aria-label="${zh ? "自动播放" : "Autoplay"}">${zh ? "自动播放" : "Autoplay"}</button>
      <button type="button" data-cd="next" class="cd-next" aria-label="${zh ? "下一拍" : "Next beat"}">${zh ? "下一拍" : "Next"} ›</button>`;
    document.body.appendChild(controls);
    controls.addEventListener("click", (e) => {
      const action = e.target.closest("button")?.dataset.cd;
      if (!action) return;
      e.stopPropagation();
      const engineBtn = document.getElementById({ prev: "btn-prev", next: "btn-next", auto: "btn-auto" }[action]);
      if (engineBtn) engineBtn.click();
      else window.dispatchEvent(new KeyboardEvent("keydown", { key: { prev: "ArrowLeft", next: "ArrowRight", auto: "a" }[action] }));
    });
    const hint = document.createElement("div");
    hint.id = "cd-hint";
    hint.textContent = zh ? "点击或按 → 推进 · A 自动播放 · O 总览" : "Click or press → to advance · A autoplay · O overview";
    document.body.appendChild(hint);
    const dismiss = () => { hint.classList.add("gone"); };
    setTimeout(dismiss, 6500);
    window.addEventListener("keydown", dismiss, { once: true });
    window.addEventListener("pointerdown", dismiss, { once: true });
    if (error) console.warn("[cinedeck] could not read share link, showing example instead:", error.message);
  });
})();
