'use client';

import { useEffect, useRef } from 'react';

/**
 * Renders an animated mesh-gradient canvas behind the hero. Cheap (4 blob
 * gradients animated via requestAnimationFrame) and respects
 * prefers-reduced-motion.
 */
export function HeroMesh() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      if (!canvas) return;
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
    }
    resize();
    window.addEventListener('resize', resize);

    const blobs = [
      { x: 0.2, y: 0.3, r: 0.42, color: 'rgba(124,58,237,0.55)', sx: 0.0007, sy: 0.0009 },
      { x: 0.7, y: 0.2, r: 0.36, color: 'rgba(6,182,212,0.45)',  sx: -0.0006, sy: 0.0008 },
      { x: 0.5, y: 0.7, r: 0.46, color: 'rgba(59,130,246,0.50)', sx: 0.0005, sy: -0.0007 },
      { x: 0.85, y: 0.75, r: 0.30, color: 'rgba(217,70,239,0.40)', sx: -0.0008, sy: -0.0006 },
    ];

    let raf = 0;
    let t = 0;
    function frame() {
      if (!canvas || !ctx) return;
      t += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const b of blobs) {
        b.x += b.sx;
        b.y += b.sy;
        if (b.x < 0.05 || b.x > 0.95) b.sx *= -1;
        if (b.y < 0.05 || b.y > 0.95) b.sy *= -1;
        const cx = b.x * canvas.width;
        const cy = b.y * canvas.height;
        const r = b.r * Math.min(canvas.width, canvas.height);
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, b.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      if (!reduced) raf = requestAnimationFrame(frame);
    }
    frame();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full opacity-70" />;
}
