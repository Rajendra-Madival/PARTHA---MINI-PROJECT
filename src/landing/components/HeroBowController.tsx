import { useCallback, useEffect, useRef, useState } from 'react';

interface HeroBowOverlayProps {
  reducedMotion: boolean;
  hasShot: boolean;
  onRamaPoseChange: (pose: 'ready' | 'draw') => void;
  onShoot: () => void;
}

export function HeroBowOverlay({
  reducedMotion,
  hasShot,
  onRamaPoseChange,
  onShoot,
}: HeroBowOverlayProps) {
  const [isDrawing, setIsDrawing] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const shotFiredRef = useRef(hasShot || reducedMotion);
  const hasScrolledRef = useRef(false);

  const onRamaPoseChangeRef = useRef(onRamaPoseChange);
  onRamaPoseChangeRef.current = onRamaPoseChange;
  const onShootRef = useRef(onShoot);
  onShootRef.current = onShoot;

  const fireShot = useCallback(() => {
    if (shotFiredRef.current) return;
    shotFiredRef.current = true;
    setIsDrawing(false);
    onRamaPoseChangeRef.current('ready');
    onShootRef.current();
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      shotFiredRef.current = true;
      onRamaPoseChangeRef.current('ready');
      return;
    }

    const handleScrollIntent = () => {
      if (window.scrollY > 4) {
        hasScrolledRef.current = true;
        fireShot();
      } else if (hasScrolledRef.current && window.scrollY <= 2) {
        hasScrolledRef.current = false;
        shotFiredRef.current = false;
        setIsDrawing(false);
        onRamaPoseChangeRef.current('draw');
      }
    };

    const handleWheelIntent = (e: WheelEvent) => {
      if (e.deltaY > 2) {
        hasScrolledRef.current = true;
        fireShot();
      }
    };

    window.addEventListener('scroll', handleScrollIntent, { passive: true });
    window.addEventListener('wheel', handleWheelIntent, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScrollIntent);
      window.removeEventListener('wheel', handleWheelIntent);
    };
  }, [fireShot, reducedMotion]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (shotFiredRef.current || reducedMotion) return;

    if (e.pointerType === 'touch') {
      fireShot();
      return;
    }

    dragStartRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsDrawing(true);
    onRamaPoseChangeRef.current('draw');
  };

  const handlePointerRelease = (e: React.PointerEvent<HTMLButtonElement>) => {
    const start = dragStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    dragStartRef.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    if (!shotFiredRef.current) {
      fireShot();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (shotFiredRef.current || reducedMotion) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fireShot();
    }
  };

  return (
    <>
      {/* Invisible point anchor fallback at Rama's drawn arrow/bowstring line */}
      <div
        aria-hidden="true"
        data-arrow-origin="true"
        className="pointer-events-none absolute left-[35%] top-[43.4%] -translate-x-1/2 -translate-y-1/2 w-1 h-1 opacity-0"
      />

      {/* Clean, invisible interactive bow hit area over Rama (no blocking text label) */}
      {!hasShot && !reducedMotion && (
        <button
          type="button"
          data-hero-bow-trigger="true"
          aria-label="Pull and release Rama's bow to shoot the golden arrow"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerRelease}
          onPointerCancel={handlePointerRelease}
          onKeyDown={handleKeyDown}
          style={{ left: '30%', top: '46%' }}
          className={[
            'pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-[13%] min-w-[68px] h-[28%] min-h-[76px] rounded-full bg-transparent border-0 select-none touch-none',
            isDrawing ? 'cursor-grabbing' : 'cursor-grab',
          ].join(' ')}
        />
      )}
    </>
  );
}
