import { useLayoutEffect } from "react";

export default function ViewportHeightFix() {
  useLayoutEffect(() => {
    let raf = 0;

    const writeHeight = () => {
      const h = window.visualViewport?.height ?? window.innerHeight;
      document.documentElement.style.setProperty("--app-vh", `${h * 0.01}px`);
    };
    const apply = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        writeHeight();
      });
    };

    const vv = window.visualViewport;

    // Initialize before paint; subsequent real viewport events keep editors
    // responsive to the IME independently of the chart's held surface.
    writeHeight();

    window.addEventListener("resize", apply, { passive: true });
    window.addEventListener("orientationchange", apply, { passive: true });
    vv?.addEventListener("resize", apply, { passive: true });
    vv?.addEventListener("scroll", apply, { passive: true });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("resize", apply);
      window.removeEventListener("orientationchange", apply);
      vv?.removeEventListener("resize", apply);
      vv?.removeEventListener("scroll", apply);
    };
  }, []);

  return null;
}
