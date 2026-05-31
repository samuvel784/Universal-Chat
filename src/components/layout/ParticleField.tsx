import React, { useRef, useEffect, useCallback } from 'react';
import { useChatStore } from '../../store/useChatStore';

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  glowRadius: number;
  color: string;
  alpha: number;
  phase: number;
  speed: number;
}

const DARK_COLORS = ['#818cf8', '#a78bfa', '#67e8f9', '#f472b6', '#c084fc', '#34d399'];
const LIGHT_COLORS = ['#a5b4fc', '#c4b5fd', '#99f6e4', '#f9a8d4', '#ddd6fe', '#86efac'];
const PARTICLE_COUNT = typeof window !== 'undefined' && window.innerWidth < 768 ? 20 : 40;
const CONNECTION_DIST = 100;
const MOUSE_RADIUS = 200;

const ParticleField: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const mouseRef = useRef({ x: -9999, y: -9999 });
  const animFrameRef = useRef<number>(0);
  const isDarkMode = useChatStore((s) => s.isDarkMode);

  const colorsRef = useRef(isDarkMode ? DARK_COLORS : LIGHT_COLORS);

  useEffect(() => {
    colorsRef.current = isDarkMode ? DARK_COLORS : LIGHT_COLORS;
    const colors = colorsRef.current;
    for (const p of particlesRef.current) {
      p.color = colors[Math.floor(Math.random() * colors.length)];
    }
  }, [isDarkMode]);

  const initParticles = useCallback((w: number, h: number) => {
    const colors = colorsRef.current;
    const particles: Particle[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        z: Math.random() * 300,
        vx: 0,
        vy: 0,
        vz: (Math.random() - 0.5) * 0.3,
        radius: 1.5 + Math.random() * 3.5,
        glowRadius: 8 + Math.random() * 18,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 0.3 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        speed: 0.15 + Math.random() * 0.35,
      });
    }
    particlesRef.current = particles;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = window.innerWidth;
    let h = window.innerHeight;
    canvas.width = w;
    canvas.height = h;

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w;
      canvas.height = h;
      initParticles(w, h);
    };

    const onMouse = (e: MouseEvent) => {
      mouseRef.current = { x: e.clientX, y: e.clientY };
    };

    const onMouseLeave = () => {
      mouseRef.current = { x: -9999, y: -9999 };
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouse);
    window.addEventListener('mouseleave', onMouseLeave);
    initParticles(w, h);

    const animate = () => {
      if (document.hidden) {
        return;
      }

      const colors = colorsRef.current;
      ctx.clearRect(0, 0, w, h);

      const particles = particlesRef.current;
      const mouse = mouseRef.current;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.phase += 0.01;

        const drift = Math.sin(p.phase) * 0.2;
        p.vy = -p.speed;
        p.vx = drift;
        p.z += p.vz;

        if (p.z < 0) p.z = 0;
        if (p.z > 300) p.z = 300;

        const depthScale = 1 + (1 - p.z / 300) * 0.6;
        const depthAlpha = 0.4 + (1 - p.z / 300) * 0.6;

        if (mouse.x >= 0 && mouse.y >= 0) {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < MOUSE_RADIUS && dist > 0) {
            const force = (MOUSE_RADIUS - dist) / MOUSE_RADIUS;
            const pushX = (dx / dist) * force * 0.8;
            const pushY = (dy / dist) * force * 0.8;
            p.vx += pushX;
            p.vy += pushY;
          }
        }

        p.x += p.vx;
        p.y += p.vy;

        if (p.y < -20) {
          p.y = h + 20;
          p.x = Math.random() * w;
          p.z = Math.random() * 300;
          p.color = colors[Math.floor(Math.random() * colors.length)];
        }
        if (p.x < -20) p.x = w + 20;
        if (p.x > w + 20) p.x = -20;

        const scaledRadius = p.radius * depthScale;
        const scaledGlow = p.glowRadius * depthScale;
        const alpha = p.alpha * depthAlpha;

        const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, scaledGlow);
        gradient.addColorStop(0, p.color + Math.round(alpha * 180).toString(16).padStart(2, '0'));
        gradient.addColorStop(1, p.color + '00');
        ctx.beginPath();
        ctx.arc(p.x, p.y, scaledGlow, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(p.x, p.y, scaledRadius, 0, Math.PI * 2);
        ctx.fillStyle = p.color + Math.round(alpha * 255).toString(16).padStart(2, '0');
        ctx.fill();
      }

      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const a = particles[i];
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dz = a.z - b.z;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq < CONNECTION_DIST * CONNECTION_DIST) {
            const dist = Math.sqrt(distSq);
            const alpha = (1 - dist / CONNECTION_DIST) * 0.12;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = isDarkMode
              ? `rgba(129, 140, 248, ${alpha})`
              : `rgba(165, 180, 252, ${alpha})`;
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
        }
      }

      animFrameRef.current = requestAnimationFrame(animate);
    };

    animFrameRef.current = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouse);
      window.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [initParticles, isDarkMode]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none -z-10"
    />
  );
};

export default ParticleField;
