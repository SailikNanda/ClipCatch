(() => ({
  buttons: [...document.querySelectorAll("button")]
    .map((button) => ({
      label: button.getAttribute("aria-label"),
      title: button.getAttribute("title"),
      text: button.innerText.replace(/\s+/g, " ").trim().slice(0, 60),
    }))
    .filter((entry) => entry.label || entry.text)
    .slice(0, 30),
  status: document.querySelector("footer")?.innerText.replace(/\s+/g, " ").trim(),
}))()
