/* Shared by portfolio, projects and the published engineering blog. */
(() => {
  const root = document.documentElement;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  function restore() {
    try {
      const saved = localStorage.getItem('theme');
      if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
      else delete root.dataset.theme;
    } catch {}
  }
  function isDark() {
    return root.dataset.theme ? root.dataset.theme === 'dark' : media.matches;
  }
  restore();
  function init() {
    const buttons = [...document.querySelectorAll('[data-site-theme]')];
    function sync() {
      const dark = isDark();
      for (const button of buttons) {
        button.querySelector('[data-theme-icon="sun"]').hidden = !dark;
        button.querySelector('[data-theme-icon="moon"]').hidden = dark;
        const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
        button.setAttribute('aria-label', label);
        button.title = label;
      }
    }
    for (const button of buttons) {
      button.addEventListener('click', () => {
        const next = isDark() ? 'light' : 'dark';
        root.dataset.theme = next;
        try { localStorage.setItem('theme', next); } catch {}
        sync();
      });
    }
    media.addEventListener('change', sync);
    window.addEventListener('storage', event => {
      if (event.key === 'theme' || event.key === null) { restore(); sync(); }
    });
    window.addEventListener('pageshow', () => { restore(); sync(); });
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
