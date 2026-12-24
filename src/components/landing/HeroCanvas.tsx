import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  accent: boolean;
  trail: Array<{ x: number; y: number }>;
}

/**
 * 60fps interactive topographic contour + kinetic route particle canvas.
 * Gently responds to cursor position while respecting reduced-motion preferences.
 */
export function HeroCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.42, active: false });
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let time = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = parent.clientWidth;
      height = parent.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerRef.current = {
        x: (e.clientX - rect.left) / rect.width,
        y: (e.clientY - rect.top) / rect.height,
        active: true,
      };
    };

    const parentEl = canvas.parentElement;
    parentEl?.addEventListener('pointermove', onPointerMove, { passive: true });

    const count = 42;
    const createParticle = (seed: number): Particle => {
      const x = ((seed * 97) % 100) / 100 * (width || 1200);
      const y = ((seed * 53) % 100) / 100 * (height || 700);
      return {
        x,
        y,
        vx: 0,
        vy: 0,
        life: (seed * 11) % 240,
        maxLife: 220 + ((seed * 19) % 140),
        accent: seed % 4 === 0,
        trail: [],
      };
    };

    const particles: Particle[] = Array.from({ length: count }, (_, i) => createParticle(i + 1));

    const drawContours = (t: number) => {
      const px = pointerRef.current.x * width;
      const py = pointerRef.current.y * height;

      // Flowing elevation iso-lines across hero depth
      const rings = 9;
      for (let r = 0; r < rings; r++) {
        ctx.beginPath();
        const baseY = height * (0.18 + r * 0.085);
        const steps = 44;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const x = u * width;
          const wave =
            Math.sin(u * 5.2 + t * 0.35 + r * 0.55) * 26 +
            Math.cos(u * 2.8 - t * 0.22 + r * 0.8) * 18;

          // Subtle cursor field deflection
          const dx = x - px;
          const dy = baseY + wave - py;
          const dist = Math.hypot(dx, dy);
          const pull = dist < 240 ? ((240 - dist) / 240) * 22 * (dy >= 0 ? 1 : -1) : 0;

          const y = baseY + wave + pull;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        const isAccentLine = r === 3 || r === 6;
        ctx.strokeStyle = isAccentLine
          ? 'rgba(242, 75, 29, 0.14)'
          : `rgba(255, 255, 255, ${0.032 + (r % 3) * 0.012})`;
        ctx.lineWidth = isAccentLine ? 1.2 : 1;
        ctx.stroke();
      }
    };

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);

      // Ambient pointer glow
      const gx = pointerRef.current.x * width;
      const gy = pointerRef.current.y * height;
      const rad = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(width, 600) * 0.45);
      rad.addColorStop(0, 'rgba(242, 75, 29, 0.13)');
      rad.addColorStop(0.45, 'rgba(139, 92, 246, 0.045)');
      rad.addColorStop(1, 'rgba(6, 7, 9, 0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, width, height);

      drawContours(time);

      if (!shouldReduceMotion) {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const angle =
            Math.sin((p.x / Math.max(width, 1)) * 4.5 + time * 0.25) * 1.15 +
            Math.cos((p.y / Math.max(height, 1)) * 3.8 - time * 0.2) * 0.85;

          const dx = gx - p.x;
          const dy = gy - p.y;
          const dist = Math.hypot(dx, dy);
          let steerX = Math.cos(angle) * 0.95;
          let steerY = Math.sin(angle) * 0.65;

          if (pointerRef.current.active && dist > 16 && dist < 260) {
            // Subtle orbital drift around cursor
            const force = ((260 - dist) / 260) * 0.55;
            steerX += (-dy / dist) * force;
            steerY += (dx / dist) * force;
          }

          p.vx = p.vx * 0.9 + steerX * 0.18;
          p.vy = p.vy * 0.9 + steerY * 0.18;
          p.x += p.vx;
          p.y += p.vy;
          p.life += 1;

          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 18) p.trail.shift();

          if (p.life > p.maxLife || p.x < -30 || p.x > width + 30 || p.y < -30 || p.y > height + 30) {
            p.x = Math.random() * width;
            p.y = Math.random() * height;
            p.vx = 0;
            p.vy = 0;
            p.life = 0;
            p.trail = [];
            continue;
          }

          const fade = Math.sin((p.life / p.maxLife) * Math.PI);
          if (p.trail.length > 2) {
            ctx.beginPath();
            ctx.moveTo(p.trail[0].x, p.trail[0].y);
            for (let j = 1; j < p.trail.length; j++) {
              ctx.lineTo(p.trail[j].x, p.trail[j].y);
            }
            ctx.strokeStyle = p.accent
              ? `rgba(242, 75, 29, ${(0.52 * fade).toFixed(3)})`
              : `rgba(244, 244, 242, ${(0.2 * fade).toFixed(3)})`;
            ctx.lineWidth = p.accent ? 1.6 : 1.1;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.accent ? 2 : 1.3, 0, Math.PI * 2);
          ctx.fillStyle = p.accent
            ? `rgba(242, 75, 29, ${(0.85 * fade).toFixed(3)})`
            : `rgba(244, 244, 242, ${(0.45 * fade).toFixed(3)})`;
          ctx.fill();
        }
      }
    };

    if (shouldReduceMotion) {
      renderFrame();
    } else {
      const tick = () => {
        time += 0.016;
        renderFrame();
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      parentEl?.removeEventListener('pointermove', onPointerMove);
    };
  }, [shouldReduceMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
