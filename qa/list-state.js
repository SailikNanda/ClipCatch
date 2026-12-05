(() => {
  const scroll = document.querySelector('[role="listbox"]');
  const rows = [...document.querySelectorAll('[role="option"]')];
  return {
    header: document.querySelector("main")?.innerText.slice(0, 220),
    rowCount: rows.length,
    rowTexts: rows.map((row) => row.innerText.replace(/\s+/g, " ").slice(0, 80)),
    scroll: scroll
      ? {
          clientHeight: scroll.clientHeight,
          scrollHeight: scroll.scrollHeight,
          scrollTop: scroll.scrollTop,
          rect: scroll.getBoundingClientRect().toJSON(),
        }
      : null,
    bodyLength: document.body.innerText.length,
    bodyStart: document.body.innerText.slice(0, 500),
    innerBoxes: scroll
      ? [...scroll.querySelectorAll(":scope > div > div")].slice(0, 5).map((node) => ({
          text: node.innerText.replace(/\s+/g, " ").slice(0, 50),
          transform: node.style.transform,
          height: node.getBoundingClientRect().height,
        }))
      : [],
  };
})()
