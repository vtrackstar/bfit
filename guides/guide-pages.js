/* Chapter reading navigation. History holds only this entry's fragment and scroll position. */
(() => {
  const picker = document.getElementById("chapterSelect");
  const contents = document.getElementById("guide-chapters");
  const menu = picker?.closest(".chapter-picker");
  if (!picker || !contents || !menu) return;
  const chapterLinks = [...contents.querySelectorAll('a[href^="#"]')];
  function destinationFor(hash) {
    try { return document.getElementById(decodeURIComponent(hash.slice(1))); } catch { return null; }
  }
  const chapters = [...new Set(chapterLinks.map(link => destinationFor(link.hash)).filter(Boolean))];
  if (!chapters.length) return;
  const overview = document.querySelectorAll("[data-guide-overview]");
  const title = document.title;
  const pager = document.querySelector("[data-guide-pager]");
  const key = "bfitChapterReadingV1";
  let renderedHash = location.hash, timer = 0, sequence = 0, restoring = false;
  const focusable = 'summary,button,input,select,textarea,a[href]';
  function focus(target) {
    if (!target) return;
    if (!target.matches(focusable)) target.tabIndex = -1;
    target.focus({preventScroll:true});
  }
  function readPosition() {
    try {
      const saved = history.state?.[key];
      return saved && saved.hash === location.hash && Number.isFinite(saved.y) && saved.y >= 0 ? saved : null;
    } catch { return null; }
  }
  function remember() {
    if (restoring || renderedHash !== location.hash) return;
    try {
      const prior = history.state;
      if (prior !== null && (typeof prior !== "object" || Array.isArray(prior))) return;
      history.replaceState({...prior, [key]:{hash:renderedHash,y:window.scrollY}}, "");
    } catch { /* Reading does not depend on history writes. */ }
  }
  function queuePosition() {
    if (restoring || renderedHash !== location.hash) return;
    clearTimeout(timer); timer = setTimeout(remember, 160);
  }
  function render(moveFocus = false, resume = null) {
    clearTimeout(timer); renderedHash = location.hash; const generation = ++sequence;
    restoring = Boolean(resume);
    const destination = destinationFor(location.hash);
    const chapter = chapters.find(section => section === destination || section.contains(destination));
    for (const section of chapters) section.hidden = section !== chapter;
    for (const element of overview) element.hidden = Boolean(chapter);
    picker.value = chapter?.id || contents.id;
    for (const link of chapterLinks) {
      if (chapter && destinationFor(link.hash) === chapter) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
    const heading = chapter?.querySelector("h2") || document.querySelector("h1");
    document.title = chapter && heading ? heading.textContent + " | " + title : title;
    if (pager) {
      pager.hidden = !chapter;
      pager.replaceChildren();
      if (chapter) {
        const index = chapters.indexOf(chapter);
        for (const [label, target] of [["Previous", chapters[index - 1]], ["Contents", contents], ["Next", chapters[index + 1]]]) {
          if (!target) continue;
          const link = document.createElement("a");
          link.href = "#" + target.id;
          link.className = "bfit-nav-chip";
          if (label === "Next") link.classList.add("primary");
          const option = [...picker.options].find(item => item.value === target.id);
          link.textContent = target === contents ? label : label + ": " + (option?.textContent || target.querySelector("h2")?.textContent || target.id);
          pager.append(link);
        }
      }
    }
    if (chapter && destination) {
      for (let node = destination; node && node !== chapter; node = node.parentElement) {
        if (node.tagName === "DETAILS") node.open = true;
      }
    }
    if (moveFocus && !resume) {
      const target = destination === contents ? contents.querySelector("h2") || contents : chapter && destination !== chapter ? (destination.matches(focusable) ? destination : destination.matches("details") ? destination.querySelector("summary") || destination : destination.matches("h1,h2,h3,h4") ? destination : destination.querySelector("h2,h3,h4,summary") || destination) : heading;
      focus(target);
    }
    if (resume) {
      requestAnimationFrame(() => {
        if (generation !== sequence || renderedHash !== location.hash) return;
        window.scrollTo({top:resume.y,behavior:"instant"}); restoring = false;
      });
    } else if (chapter && destination !== chapter) destination.scrollIntoView({block:"start",behavior:"instant"});
    else if (moveFocus || chapter) window.scrollTo({top:0,behavior:"instant"});
  }
  picker.addEventListener("change", () => {
    remember();
    if (location.hash === "#" + picker.value) render(true);
    else location.hash = picker.value;
  });
  document.addEventListener("click", event => {
    const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.target || link.hasAttribute("download")) return;
    remember();
    if (link.classList.contains("skip") || ["#top", "#bfit-page-top"].includes(link.hash)) {
      event.preventDefault();
      const target = link.classList.contains("skip") ? (chapters.find(section => !section.hidden)?.querySelector("h2") || document.querySelector("h1")) : picker;
      focus(target); window.scrollTo({top:0,behavior:"instant"}); return;
    }
    if (link.hash === location.hash && destinationFor(link.hash)) { event.preventDefault(); render(true); }
  });
  window.addEventListener("hashchange", () => render(true, readPosition()));
  window.addEventListener("scroll", queuePosition, {passive:true});
  window.addEventListener("pagehide", remember);
  menu.hidden = false;
  render(Boolean(location.hash), readPosition());
})();
