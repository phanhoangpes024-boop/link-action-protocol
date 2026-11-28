// Product page: keep the hidden variant code in sync with the chosen size.
const select = document.getElementById('size-chon');
const hidden = document.getElementById('mon-chon');
if (select && hidden) {
  const sync = () => { hidden.value = `${hidden.dataset.base}-${select.value}`; };
  select.addEventListener('change', sync);
  sync();
  // The size select is only a helper; do not send it as its own parameter.
  select.removeAttribute('name');
}
