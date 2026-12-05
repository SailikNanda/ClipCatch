(() => {
  const input = document.querySelector('input[aria-label="Search clips"]');
  if (!input) return { found: false };
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  ).set;
  setter.call(input, "resumed");
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.focus();
  return { found: true, focused: document.activeElement === input };
})()
