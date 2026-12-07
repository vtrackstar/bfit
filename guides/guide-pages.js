(() => {
  const picker = document.getElementById("chapterSelect");
  const contents = document.getElementById("guide-chapters");
  const chapters = [...contents.querySelectorAll('a[href^="#"]')].map(link => document.getElementById(link.hash.slice(1)));
  const overview = document.querySelectorAll("[data-guide-overview]");
  const title = document.title;
  const pager = document.querySelector("[data-guide-pager]");
  const menu = picker.closest(".chapter-picker");
  menu.hidden = false;

  function render(focusHeading) {
    const destination = document.getElementById(location.hash.slice(1));
    const chapter = chapters.find(section => section.contains(destination));
    for (const section of chapters) section.hidden = section !== chapter;
    for (const element of overview) element.hidden = Boolean(chapter);
    picker.value = chapter?.id || contents.id;
    for (const link of contents.querySelectorAll('a[href^="#"]')) {
      if (chapter && link.hash === "#" + chapter.id) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
    const heading = chapter?.querySelector("h2") || document.querySelector("h1");
    document.title = chapter ? heading.textContent + " | " + title : title;
    if (pager) {
      pager.hidden = !chapter;
      if (chapter) {
        const index = chapters.indexOf(chapter);
        pager.replaceChildren();
        for (const [label, target] of [["Previous", chapters[index - 1]], ["Contents", contents], ["Next", chapters[index + 1]]]) {
          if (!target) continue;
          const link = document.createElement("a");
          link.href = "#" + target.id;
          link.className = "bfit-nav-chip";
          if (label === "Next") link.classList.add("primary");
          const option = [...picker.options].find(item => item.value === target.id);
          link.textContent = target === contents ? label : label + ": " + option.textContent;
          pager.append(link);
        }
      }
    }
    if (focusHeading) {
      const target = destination === contents ? contents : chapter && destination !== chapter ? (destination.matches('summary,button,input,select,textarea,a[href]') ? destination : destination.querySelector('h2,h3,h4,summary') || destination) : heading;
      if (!target.matches('summary,button,input,select,textarea,a[href]')) target.tabIndex = -1;
      target.focus({preventScroll:true});
    }
    if (chapter && destination !== chapter) {
      destination.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
  }

  picker.addEventListener("change", () => { location.hash = picker.value; });
  document.addEventListener("click", event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const skip = link.classList.contains("skip");
    if (!skip && !["#top", "#bfit-page-top"].includes(link.hash)) return;
    event.preventDefault();
    const target = skip ? (chapters.find(section => !section.hidden)?.querySelector("h2") || document.querySelector("h1")) : picker;
    target.tabIndex = skip ? -1 : 0;
    target.focus();
    window.scrollTo(0, 0);
  });
  window.addEventListener("hashchange", () => render(true));
  render(Boolean(location.hash));
})();
