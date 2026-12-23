/**
 * MB/X Workstation: window focus, deep links, clock and clipboard.
 * No framework, no build step: a small progressive enhancement over
 * plain semantic HTML.
 */
(function () {
  'use strict';

  const tiles = document.querySelector('.tiles');
  if (!tiles) {
    return;
  }

  const windows = Array.from(tiles.querySelectorAll('[data-window]'));
  const windowsById = new Map(windows.map((win) => [win.dataset.window, win]));
  const ids = Array.from(windowsById.keys());

  const windowLinks = Array.from(document.querySelectorAll('[data-window-link]'));
  const windowToggles = Array.from(document.querySelectorAll('[data-window-toggle]'));
  const openButtons = Array.from(document.querySelectorAll('[data-open-window]'));
  const brandLink = document.querySelector('[data-brand]');
  const announcer = document.getElementById('announcer');

  function titleOf(id) {
    const win = windowsById.get(id);
    return win ? win.dataset.title || id : id;
  }

  function isValidWindow(id) {
    return ids.includes(id);
  }

  /*
   * Decide the initial window: an explicit #hash wins, otherwise use
   * the server-rendered default (About).
   */
  const initialHash = decodeURIComponent(window.location.hash.slice(1));
  const renderedActive = tiles.dataset.active || '';
  let active = isValidWindow(initialHash)
    ? initialHash
    : isValidWindow(renderedActive)
      ? renderedActive
      : '';

  /**
   * Reflect the current `active` window in classes, ARIA state and labels.
   * CSS handles show/hide so that content is fully visible without JS.
   */
  function syncState() {
    tiles.classList.toggle('has-active', active !== '');
    if (active) {
      tiles.dataset.active = active;
    } else {
      delete tiles.dataset.active;
    }

    windows.forEach((win) => {
      win.classList.toggle('is-active', win.dataset.window === active);
    });

    windowLinks.forEach((link) => {
      link.setAttribute('aria-expanded', String(link.dataset.windowLink === active));
    });

    windowToggles.forEach((button) => {
      const id = button.dataset.windowToggle;
      const isOpen = id === active;
      button.setAttribute('aria-expanded', String(isOpen));
      button.setAttribute('aria-label', isOpen ? titleOf(id) + ': minimize window' : titleOf(id) + ': open window');
    });
  }

  function writeHash(id) {
    try {
      const url = new URL(window.location.href);
      url.hash = id || '';
      window.history.replaceState(null, '', url);
    } catch (error) {
      // Preview origins and sandboxed documents may disallow history updates.
    }
  }

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /**
   * Make sure a newly opened window's title bar is visible. On stacked
   * layouts a lower tile can open below the fold; on the desktop layout
   * the tiles are already on screen and nothing scrolls.
   */
  function revealWindow(id, instant) {
    const win = windowsById.get(id);
    if (!win) {
      return;
    }

    window.requestAnimationFrame(() => {
      const rect = win.getBoundingClientRect();
      const topInset = window.matchMedia('(min-width: 901px)').matches ? 0 : 44;
      const titleBarBelowFold = rect.top > window.innerHeight - 160;
      if (instant || rect.top < topInset || titleBarBelowFold) {
        win.scrollIntoView({
          block: 'start',
          behavior: instant || reduceMotion.matches ? 'auto' : 'smooth',
        });
      }
    });
  }

  /**
   * Open a window, reflow the tiled workspace and optionally move focus
   * to the window's title bar (needed when the trigger is about to hide).
   */
  function setActive(id, options) {
    const settings = options || {};
    const next = isValidWindow(id) ? id : '';
    const previous = active;
    active = next;
    syncState();

    if (settings.updateUrl !== false) {
      writeHash(active);
    }

    if (settings.announce !== false && previous !== active && announcer) {
      announcer.textContent = active ? titleOf(active) + ' window opened.' : 'All windows minimized.';
    }

    if (settings.focusWindow && active) {
      const win = windowsById.get(active);
      const target = win && win.querySelector('[data-window-toggle]');
      if (target) {
        target.focus({ preventScroll: true });
      }
    }

    if (previous !== active && active) {
      revealWindow(active, false);
    }
  }

  /* Dock navigation: the active window stays open; others come forward. */
  windowLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      event.preventDefault();
      const id = link.dataset.windowLink;
      if (id !== active) {
        setActive(id);
      } else {
        revealWindow(id, false);
      }
    });
  });

  if (brandLink) {
    brandLink.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      event.preventDefault();
      if (active !== 'about') {
        setActive('about');
      } else {
        revealWindow('about', false);
      }
    });
  }

  /* Clicking the title bar toggles a window; collapsed tiles open on click anywhere. */
  windowToggles.forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.dataset.windowToggle;
      setActive(id === active ? '' : id, { focusWindow: false });
    });
  });

  /* In-content links ("See my work") open a window and hand focus to its title bar. */
  openButtons.forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      event.preventDefault();
      const id = link.dataset.openWindow;
      if (id !== active) {
        setActive(id, { focusWindow: true });
      } else {
        revealWindow(id, false);
      }
    });
  });

  /* Support manual hash edits and back/forward between deep links. */
  window.addEventListener('hashchange', () => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (isValidWindow(id) && id !== active) {
      setActive(id, { updateUrl: false });
    }
  });

  window.addEventListener('popstate', () => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (isValidWindow(id) && id !== active) {
      setActive(id, { updateUrl: false });
    }
  });

  /* Keep the initial state in sync without announcing anything on load. */
  syncState();
  if (active !== renderedActive) {
    writeHash(active);
  }
  if (isValidWindow(initialHash) && active === initialHash) {
    revealWindow(active, true);
  }

  /* ── Varese clock ───────────────────────────────────────── */
  const clockElements = Array.from(document.querySelectorAll('[data-clock]'));
  if (clockElements.length) {
    let timeFormatter;
    try {
      timeFormatter = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Rome',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    } catch (error) {
      timeFormatter = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    }

    const renderClock = () => {
      const value = timeFormatter.format(new Date());
      clockElements.forEach((element) => {
        if (element.textContent !== value) {
          element.textContent = value;
        }
      });
    };

    renderClock();
    window.setInterval(renderClock, 30000);
  }

  /* ── Email copy button ──────────────────────────────────── */
  const copyButtons = Array.from(document.querySelectorAll('[data-copy]'));
  const resetTimers = new WeakMap();

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const helper = document.createElement('textarea');
    helper.value = text;
    helper.className = 'copy-helper';
    helper.setAttribute('readonly', '');
    document.body.appendChild(helper);
    helper.select();
    const copied = document.execCommand('copy');
    helper.remove();
    if (!copied) {
      throw new Error('Copy command was rejected');
    }
  }

  copyButtons.forEach((button) => {
    button.addEventListener('click', async () => {
      const text = button.dataset.copy || '';
      try {
        await copyText(text);
        button.textContent = 'Copied';
        button.dataset.copied = 'true';
        button.setAttribute('aria-label', 'Email address copied');
        if (announcer) {
          announcer.textContent = 'Email address copied.';
        }
        window.clearTimeout(resetTimers.get(button));
        resetTimers.set(
          button,
          window.setTimeout(() => {
            button.textContent = 'Copy';
            delete button.dataset.copied;
            button.setAttribute('aria-label', 'Copy email address');
          }, 2000),
        );
      } catch (error) {
        if (announcer) {
          announcer.textContent = "Couldn't copy automatically. The address is " + text + '.';
        }
      }
    });
  });
})();
