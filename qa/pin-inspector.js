(() => {
  const button = [...document.querySelectorAll('button[aria-label="Pin clip"]')].find(
    (entry) => !entry.closest('[role="option"]'),
  );
  if (!button) return { found: false };
  button.click();
  return { found: true };
})()
