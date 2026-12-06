/* Docs chrome: builds the nav into <nav data-docs-nav> and offers a helper
 * for rendering a component's state matrix. */
(function () {
  'use strict';
  const PAGES = [
    { group: 'Start' },
    { href: 'index.html', label: 'Overview', icon: 'sparkle' },
    { href: 'tokens.html', label: 'Tokens', icon: 'droplet' },
    { href: 'typography.html', label: 'Typography', icon: 'info' },
    { group: 'Components' },
    { href: 'button.html', label: 'Button', icon: 'plus' },
    { href: 'input.html', label: 'Input', icon: 'leash' },
    { href: 'select.html', label: 'Native select', icon: 'chevron-down' },
    { href: 'avatar.html', label: 'Avatar & stack', icon: 'paw' },
    { href: 'card.html', label: 'Card & highlights', icon: 'tree' },
    { href: 'badge.html', label: 'Badge & chip', icon: 'dot' },
    { href: 'segmented.html', label: 'Segmented & tabs', icon: 'busy' },
    { href: 'schedule.html', label: 'Day picker & slot', icon: 'calendar' },
    { group: 'Overlays' },
    { href: 'dialog.html', label: 'Modal & sheet', icon: 'share' },
    { href: 'popover.html', label: 'Popover', icon: 'chevron-down' },
    { href: 'tooltip.html', label: 'Tooltip', icon: 'info' },
    { href: 'toast.html', label: 'Toast', icon: 'check' },
    { group: 'Prototype' },
    { href: 'park.html', label: 'Park page', icon: 'map-pin', proto: true },
  ];

  function buildNav() {
    const nav = document.querySelector('[data-docs-nav]');
    if (!nav) return;
    const here = location.pathname.split('/').pop() || 'index.html';
    nav.setAttribute('aria-label', 'Design system');
    nav.innerHTML =
      `<div class="docs-nav__bar">
        <a class="lockup" href="index.html" aria-label="Pawtiful design system home">
          <span class="lockup__mark" data-paw-mark></span><span class="lockup__word">pawtiful</span>
        </a>
        <span class="docs-nav__spacer"></span>
        <span data-palette-select></span>
        <button class="btn btn--ghost btn--icon btn--sm" type="button" data-theme-toggle></button>
        <button class="btn btn--ghost btn--icon btn--sm docs-nav__menu" type="button" aria-expanded="false" aria-label="Menu"><i data-icon="chevron-down"></i></button>
      </div>
      <ul class="docs-nav__list">` +
      PAGES.map((p) =>
        p.group
          ? `<li class="eyebrow docs-nav__group">${p.group}</li>`
          : `<li><a class="docs-nav__link${p.proto ? ' docs-nav__link--proto' : ''}" href="${p.href}"${p.href === here ? ' aria-current="page"' : ''}><i data-icon="${p.icon}"></i>${p.label}</a></li>`
      ).join('') +
      `</ul>`;
    const menu = nav.querySelector('.docs-nav__menu');
    menu.addEventListener('click', () => {
      const open = nav.dataset.open !== 'true';
      nav.dataset.open = String(open);
      menu.setAttribute('aria-expanded', String(open));
    });
  }

  /* Render rows × states. Each row is { label, sub, html(state) } where state is
   * one of: default, hover, focus, active, disabled, loading, error. The html
   * function returns the markup for that cell (or '' for n/a). */
  const STATE_LABEL = { default: 'Default', hover: 'Hover', focus: 'Focus-visible', active: 'Active', disabled: 'Disabled', loading: 'Loading', error: 'Error' };
  const STATE_CLASS = { hover: 'is-hover', focus: 'is-focus', active: 'is-active' };
  window.Docs = {
    stateClass: (s) => STATE_CLASS[s] || '',
    matrix(el, states, rows) {
      el.innerHTML =
        `<table class="state-grid"><thead><tr><th></th>${states.map((s) => `<th>${STATE_LABEL[s] || s}</th>`).join('')}</tr></thead><tbody>` +
        rows.map((r) => `<tr><td>${r.label}${r.sub ? `<small>${r.sub}</small>` : ''}</td>${states.map((s) => `<td>${r.html(s) || '<span class="caption">—</span>'}</td>`).join('')}</tr>`).join('') +
        `</tbody></table>`;
      // pinned-state specimens are for looking at, not tabbing through
      el.querySelectorAll('button, input, select, a').forEach((n) => n.setAttribute('tabindex', '-1'));
      window.Paw && Paw.hydrate(el);
    },
  };

  const ready = () => { buildNav(); Paw.hydrate(); Paw.syncThemeToggles(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
