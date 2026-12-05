(() => {
  const input = document.querySelector('input[aria-label="Search clips"]');
  if (!input) return { error: "input not found" };
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  setter.call(input, "debounce");
  input.dispatchEvent(new Event("input", { bubbles: true }));
  return { value: input.value };
})()
