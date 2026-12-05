(() => ({
  visibility: document.visibilityState,
  focused: document.hasFocus(),
  overlay: document.body.classList.contains("overlay-body"),
  width: innerWidth,
  height: innerHeight,
  screenX: window.screenX,
  screenY: window.screenY,
}))()
