(() => {
  const input = document.querySelector('input[aria-label="Search clips"]');
  if (!input) return { found: false };
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  ).set;
  setter.call(input, "");
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.blur();
  return { found: true };
})()
