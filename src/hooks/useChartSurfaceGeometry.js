import { useCallback, useLayoutEffect, useRef, useState } from 'react';

const readWindow = () => ({
  w: window.innerWidth, h: window.innerHeight,
  vw: window.visualViewport?.width ?? window.innerWidth,
  vh: window.visualViewport?.height ?? window.innerHeight,
  x: window.visualViewport?.offsetLeft ?? 0,
  y: window.visualViewport?.offsetTop ?? 0,
  angle: window.screen.orientation?.angle ?? window.orientation ?? 0,
  outerW: window.outerWidth, outerH: window.outerHeight,
});
const sameRect = (a, b) => a && b && ['x', 'y', 'w', 'h'].every(key => Math.abs(a[key] - b[key]) < 0.5);
const recovered = (now, before) => now.w === before.w && now.h >= before.h - 1 &&
  now.vw >= before.vw - 1 && now.vh >= before.vh - 1 &&
  Math.abs(now.x - before.x) < 1 && Math.abs(now.y - before.y) < 1;

// The probe follows layout; the visible surface always uses the last accepted
// rectangle. Thus autofocus/IME/RemoveScroll cannot resize it even for one frame.
// Only geometry is held: chart data and its thermal scale remain live.
export default function useChartSurfaceGeometry(editorActive, fullScreen) {
  const probeRef = useRef(null);
  const activeRef = useRef(editorActive);
  activeRef.current = editorActive;
  const stateRef = useRef(null);
  const [geometry, setGeometry] = useState(null);
  const refreshRef = useRef(() => {});
  const observerRef = useRef(null);
  const attachProbe = useCallback(node => {
    if (probeRef.current) observerRef.current?.unobserve(probeRef.current);
    probeRef.current = node;
    if (node) observerRef.current?.observe(node);
    refreshRef.current();
  }, []);

  useLayoutEffect(() => {
    let frame = 0;
    let candidate = null;
    const measure = () => {
      const probe = probeRef.current;
      if (!probe) return;
      const rect = probe.getBoundingClientRect();
      const next = { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
      if (next.w <= 0 || next.h <= 0) return;
      const now = readWindow();
      let state = stateRef.current;
      // Some Android windows change outerHeight for IME. It is not, alone,
      // evidence of rotation or a new usable chart surface.
      const windowChanged = state && (now.angle !== state.window.angle ||
        now.w !== state.window.w || now.outerW !== state.window.outerW);
      if (state && activeRef.current) state.held = true;
      // Real rotation, split-screen and desktop window resizing are admissible.
      // Height-only IME and visualViewport changes are not orientation signals.
      if (state?.held && !windowChanged) {
        if (activeRef.current || !recovered(now, state.window) ||
            document.body.hasAttribute('data-scroll-locked') ||
            document.activeElement?.matches('input, textarea, [contenteditable="true"]')) {
          candidate = null;
          return;
        }
        // Let --app-vh, focus restoration and scroll unlocking commit first.
        // Two equal animation-frame samples, not a time-based delay.
        if (!sameRect(candidate, next)) {
          candidate = next;
          frame = requestAnimationFrame(measure);
          return;
        }
      }
      state = { rect: next, window: now, held: activeRef.current };
      stateRef.current = state;
      setGeometry(previous => sameRect(previous, next) && previous?.portrait === (now.w < now.h)
        ? previous : { ...next, portrait: now.w < now.h });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    refreshRef.current = schedule;
    const observer = new ResizeObserver(schedule);
    observerRef.current = observer;
    if (probeRef.current) observer.observe(probeRef.current);
    const mutation = new MutationObserver(schedule);
    mutation.observe(document.body, { attributes: true, attributeFilter: ['style', 'data-scroll-locked'] });
    // Insets can move the origin without changing width/height, so RO alone
    // cannot detect all native safe-area updates.
    mutation.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('scroll', schedule);
    document.addEventListener('focusout', schedule);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      observerRef.current = null;
      mutation.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      window.visualViewport?.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener('scroll', schedule);
      document.removeEventListener('focusout', schedule);
    };
  }, [fullScreen]);

  useLayoutEffect(() => {
    if (editorActive && stateRef.current) stateRef.current.held = true;
    refreshRef.current();
  }, [editorActive]);

  return { probeRef: attachProbe, geometry };
}
