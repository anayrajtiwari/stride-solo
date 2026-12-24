import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';

interface DashNode {
  baseAngle: number;
  ringNorm: number;
  speed: number;
  len: number;
  radius: number;
  color: string;
  phase: number;
}

const SPECTRUM = [
  '#f24b1d', // Stride coral
  '#6366f1', // Indigo
  '#8b5cf6', // Violet
  '#0284c7', // Sky blue
  '#64748b', // Slate
  '#94a3b8', // Cool gray
];

/**
 * Gallery-white kinetic particle halo inspired by antigravity.google.
 * Renders crisp directional micro-dashes along wide orbital arcs that gently deflect around the cursor.
 */
export function HeroCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.45, vx: 0, vy: 0, active: false });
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
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      pointerRef.current = {
        vx: nx - pointerRef.current.x,
        vy: ny - pointerRef.current.y,
        x: nx,
        y: ny,
        active: true,
      };
    };

    const parentEl = canvas.parentElement;
    parentEl?.addEventListener('pointermove', onPointerMove, { passive: true });

    // 260 crisp micro-dashes distributed across wide orbital bands
    const nodes: DashNode[] = Array.from({ length: 260 }, (_, i) => {
      const seed = (i * 1.61803398875) % 1;
      const ring = 0.24 + ((i * 73) % 100) / 100 * 0.72;
      return {
        baseAngle: (i / 260) * Math.PI * 2 + seed * 0.5,
        ringNorm: ring,
        speed: (0.04 + seed * 0.05) * (i % 2 === 0 ? 1 : -0.65),
        len: 4 + (i % 5) * 2.4,
        radius: 1.05 + (i % 3) * 0.35,
        color: SPECTRUM[i % SPECTRUM.length],
        phase: seed * Math.PI * 2,
      };
    });

    const renderFrame = (t: number) => {
      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.44;
      const rx = width < 640 ? Math.max(width * 0.54, 180) : Math.max(width * 0.48, 320);
      const ry = width < 640 ? Math.max(height * 0.36, 170) : Math.max(height * 0.42, 220);

      const px = pointerRef.current.x * width;
      const py = pointerRef.current.y * height;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const angle = n.baseAngle + t * n.speed;
        const wobble = Math.sin(angle * 3 + t * 0.4 + n.phase) * 0.045;
        const rScale = n.ringNorm + wobble;

        let x = cx + Math.cos(angle) * rx * rScale;
        let y = cy + Math.sin(angle) * ry * rScale;
        let tangent = angle + Math.PI * 0.5;

        // Soft center-safe repulsion so hero typography stays razor sharp
        const cdx = x - cx;
        const cdy = y - cy;
        const normDistCenter = Math.hypot(cdx / (rx * 0.44), cdy / (ry * 0.36));
        let alphaBoost = 1;
        if (normDistCenter < 1.0) {
          alphaBoost = Math.max(0.14, normDistCenter * normDistCenter);
        }

        // Physical field deflection around cursor
        if (pointerRef.current.active) {
          const dx = x - px;
          const dy = y - py;
          const dist = Math.hypot(dx, dy);
          const influence = 210;
          if (dist < influence && dist > 1) {
            const strength = (1 - dist / influence) ** 2;
            x += (dx / dist) * strength * 34;
            y += (dy / dist) * strength * 34;
            tangent = Math.atan2(dy, dx) + Math.PI * 0.5;
          }
        }

        const fade = (0.28 + 0.52 * (0.5 + 0.5 * Math.sin(t * 0.8 + n.phase))) * alphaBoost;
        const halfLen = n.len * 0.5;
        const dxL = Math.cos(tangent) * halfLen;
        const dyL = Math.sin(tangent) * halfLen;

        ctx.save();
        ctx.globalAlpha = fade;
        ctx.strokeStyle = n.color;
        ctx.lineWidth = n.radius * 1.45;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - dxL, y - dyL);
        ctx.lineTo(x + dxL, y + dyL);
        ctx.stroke();
        ctx.restore();
      }
    };

    if (shouldReduceMotion) {
      renderFrame(0.8);
    } else {
      const tick = () => {
        time += 0.016;
        renderFrame(time);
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
