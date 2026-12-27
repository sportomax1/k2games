/* Shared, deliberately non-invasive browser interaction policy for K2.
   No pointer, touch, click, dblclick, key, scroll or gamepad events are
   intercepted. Cancel browser defaults only; game handlers still receive
   their events, including custom pinch, wheel, drag and context-menu input. */
(() => {
  'use strict';
  const root = document.documentElement;
  const nativeZoom = () => root.hasAttribute('data-k2-native-zoom');
  const form = 'input,textarea,select,[contenteditable]:not([contenteditable="false"])';
  const closest = (event, selector) => {
    const target = event.target;
    const el = target && (target.nodeType === 1 ? target : target.parentElement);
    return !!el?.closest?.(selector);
  };
  const prevent = (event) => {
    if (event.cancelable && !event.defaultPrevented) event.preventDefault();
  };

  document.addEventListener('selectstart', (event) => {
    if (closest(event, form + ',[data-k2-selectable]')) return;
    // Respect any game-defined explicit selection behavior.
    const el = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
    if (el) {
      const style = getComputedStyle(el);
      if (style.userSelect === 'text' || style.userSelect === 'all') return;
    }
    prevent(event);
  });

  document.addEventListener('contextmenu', (event) => {
    if (!closest(event, form + ',[data-k2-native-menu],[data-k2-selectable]')) prevent(event);
  });

  document.addEventListener('dragstart', (event) => {
    if (!closest(event, form + ',[draggable="true" i],[data-k2-native-drag],[data-k2-selectable]')) prevent(event);
  });

  // Safari's native gesture events are not touch/pointer events. Preventing
  // their default does not block the game's two-finger camera controls.
  const preventBrowserGesture = (event) => {
    if (!nativeZoom()) prevent(event);
  };
  document.addEventListener('gesturestart', preventBrowserGesture, { passive: false });
  document.addEventListener('gesturechange', preventBrowserGesture, { passive: false });

  // Desktop trackpad pinch is frequently exposed as ctrl+wheel. Regular wheel
  // events remain untouched (including game camera zoom and scrolling).
  document.addEventListener('wheel', (event) => {
    if (event.ctrlKey && !nativeZoom()) prevent(event);
  }, { passive: false });
})();
