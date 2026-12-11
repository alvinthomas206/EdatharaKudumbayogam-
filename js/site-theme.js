(() => {
    const key = 'edathara-theme';
    const root = document.documentElement;
    const themeColor = document.querySelector('meta[name="theme-color"]');
    const lightColor = themeColor?.content;
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    let choice = 'dark';
    try { if (localStorage.getItem(key) === 'light') choice = 'light'; } catch { /* This tab can still switch themes. */ }
    let toggle;
    function apply() {
        root.dataset.theme = choice;
        toggle?.setAttribute('aria-pressed', String(choice === 'dark'));
        if (themeColor) themeColor.content = standalone || choice === 'dark' ? '#02111b' : lightColor;
    }
    apply();
    document.addEventListener('DOMContentLoaded', () => {
        const directoryMenuToggle = document.querySelector('[data-directory-menu-toggle]');
        directoryMenuToggle?.addEventListener('click', () => {
            const menu = document.getElementById(directoryMenuToggle.getAttribute('aria-controls'));
            directoryMenuToggle.setAttribute('aria-expanded', String(!menu.classList.toggle('hidden')));
        });
        if (document.body.hasAttribute('data-hide-theme-control')) return;
        let footer = [...document.querySelectorAll('footer')].at(-1);
        if (!footer) {
            footer = document.createElement('footer');
            footer.className = 'site-theme-footer-only';
            document.body.append(footer);
        }
        const row = document.createElement('div');
        row.className = 'site-theme-row';
        toggle = document.createElement('button');
        toggle.className = 'site-theme-switch';
        toggle.type = 'button';
        toggle.textContent = 'Dark mode';
        const track = document.createElement('span');
        track.className = 'site-theme-track';
        track.setAttribute('aria-hidden', 'true');
        track.textContent = '☀';
        const thumb = document.createElement('span');
        thumb.className = 'site-theme-thumb';
        track.append(thumb);
        toggle.prepend(track);
        toggle.addEventListener('click', () => {
            choice = choice === 'dark' ? 'light' : 'dark';
            try { localStorage.setItem(key, choice); } catch { /* Keep the setting on this page. */ }
            apply();
        });
        row.append(toggle);
        const language = footer.querySelector('[data-family-language-slot], [data-event-language-switch]');
        const credit = footer.querySelector('.site-design-credit');
        if (language) row.append(language);
        footer.insertBefore(row, credit);
        apply();
    });
    window.addEventListener('storage', event => {
        if (event.key === key || event.key === null) {
            choice = event.key === key && event.newValue === 'light' ? 'light' : 'dark';
            apply();
        }
    });
})();
