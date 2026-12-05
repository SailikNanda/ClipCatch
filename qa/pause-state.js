(() => ({
  resumeVisible: Boolean(
    [...document.querySelectorAll("button")].find((entry) =>
      /resume clipboard capture/i.test(entry.getAttribute("title") ?? ""),
    ),
  ),
  pauseVisible: Boolean(
    [...document.querySelectorAll("button")].find((entry) =>
      /pause clipboard capture/i.test(entry.getAttribute("title") ?? ""),
    ),
  ),
  headerText: document.querySelector("header")?.innerText.replace(/\s+/g, " ").trim(),
  footer: document.querySelector("footer")?.innerText.replace(/\s+/g, " ").trim(),
  toasts: [...document.querySelectorAll("[role=status]")].map((entry) =>
    entry.innerText.replace(/\s+/g, " ").trim(),
  ),
}))()
