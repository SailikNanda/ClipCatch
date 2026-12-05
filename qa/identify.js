(() => ({
  href: location.href,
  theme: document.documentElement.dataset.theme,
  bodyClass: document.body.className,
  width: innerWidth,
  height: innerHeight,
  dpr: devicePixelRatio,
  screenX: window.screenX,
  screenY: window.screenY,
  text: document.body.innerText.slice(0, 320),
}))()
