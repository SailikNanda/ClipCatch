(() => {
  const button = document.querySelector('button[aria-label="Settings"]');
  if (!button) return { found: false };
  button.click();
  return { found: true };
})()
