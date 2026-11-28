// Demo app page: copy a ready-made prompt. Falls back to selecting the text when the clipboard is not allowed.
for (const button of document.querySelectorAll('[data-copy]')) {
  const label = button.textContent;
  button.addEventListener('click', async () => {
    const node = document.getElementById(button.dataset.copy);
    if (!node) return;
    try {
      await navigator.clipboard.writeText(node.textContent);
      button.textContent = button.dataset.done;
      setTimeout(() => { button.textContent = label; }, 1600);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(node);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
  });
}
