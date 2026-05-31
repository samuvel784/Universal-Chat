import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export default function ThreeHeroScene() {
  const containerRef = useRef<HTMLDivElement>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const visibleRef = useRef(true);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.z = 5;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    const colors = ['#818cf8', '#a78bfa', '#67e8f9', '#f472b6', '#c084fc'];
    const disposables: { dispose: () => void }[] = [];

    const bubbleData = [
      { pos: [-1.8, 0.5, -1], size: 0.5, speed: 0.8, delay: 0 },
      { pos: [2, -0.3, -0.5], size: 0.35, speed: 1.1, delay: 1.2 },
      { pos: [-1.2, -1, 1.5], size: 0.25, speed: 0.6, delay: 0.5 },
      { pos: [1.5, 1.2, 0.8], size: 0.3, speed: 0.9, delay: 2.0 },
      { pos: [-0.5, -0.8, -2], size: 0.2, speed: 1.3, delay: 0.8 },
    ];

    const meshes: { mesh: THREE.Mesh; speed: number; delay: number; basePos: THREE.Vector3 }[] = [];

    for (const d of bubbleData) {
      const geometry = new THREE.SphereGeometry(d.size, 24, 24);
      const material = new THREE.MeshPhysicalMaterial({
        color: colors[Math.floor(Math.random() * colors.length)],
        transparent: true,
        opacity: 0.25,
        roughness: 0.3,
        metalness: 0.1,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(d.pos[0], d.pos[1], d.pos[2]);
      scene.add(mesh);
      meshes.push({ mesh, speed: d.speed, delay: d.delay, basePos: new THREE.Vector3(d.pos[0], d.pos[1], d.pos[2]) });
      disposables.push(geometry, material);
    }

    const particleCount = 80;
    const particleGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 2 + Math.random() * 5;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: '#818cf8',
      size: 0.03,
      transparent: true,
      opacity: 0.6,
      sizeAttenuation: true,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);
    disposables.push(particleGeo, particleMat);

    let animId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      if (!visibleRef.current) {
        animId = requestAnimationFrame(animate);
        return;
      }
      animId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      for (const b of meshes) {
        b.mesh.position.x = b.basePos.x + Math.sin(elapsed * b.speed + b.delay) * 0.3;
        b.mesh.position.y = b.basePos.y + Math.cos(elapsed * b.speed * 0.7 + b.delay) * 0.3;
        b.mesh.rotation.x = Math.sin(elapsed * b.speed + b.delay) * 0.3;
        b.mesh.rotation.y = Math.cos(elapsed * b.speed * 0.7 + b.delay) * 0.3;
      }

      particles.rotation.y = elapsed * 0.05;
      particles.rotation.x = Math.sin(elapsed * 0.03) * 0.1;

      renderer.render(scene, camera);
    };

    animate();

    observerRef.current = new IntersectionObserver(
      ([entry]) => { visibleRef.current = entry.isIntersecting; },
      { threshold: 0 }
    );
    observerRef.current.observe(container);

    const resize = () => {
      const cw = container.clientWidth || window.innerWidth;
      const ch = container.clientHeight || window.innerHeight;
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setSize(cw, ch);
    };

    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(animId);
      if (observerRef.current) observerRef.current.disconnect();
      window.removeEventListener('resize', resize);
      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="w-full h-full" />;
}
