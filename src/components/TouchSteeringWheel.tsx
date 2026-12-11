import React, { useRef, useState } from 'react';
import { EffectiveOrientation } from '../game/types';

interface TouchSteeringWheelProps {
  steerAngleNorm: number; // -1 (left) .. +1 (right)
  onSteerAxis: (axis: number | null) => void;
  orientation?: EffectiveOrientation;
  cssRotated?: boolean;
}

export const TouchSteeringWheel: React.FC<TouchSteeringWheelProps> = ({
  steerAngleNorm,
  onSteerAxis,
  orientation = 'portrait',
  cssRotated = false,
}) => {
  const wheelRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const lastAngleRef = useRef<number>(0);
  const startCoordRef = useRef<number>(0);
  const startAxisRef = useRef<number>(0);
  const accumDegRef = useRef<number>(0);
  const hasMovedRef = useRef<boolean>(false);
  const [dragging, setDragging] = useState(false);

  const getPointerInfo = (clientX: number, clientY: number) => {
    const rect = wheelRef.current?.getBoundingClientRect();
    if (!rect) return { angle: 0, dx: 0, dy: 0, radius: 70 };
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = clientX - cx;
    const dy = clientY - cy;
    return {
      angle: Math.atan2(dy, dx),
      dx,
      dy,
      radius: rect.width * 0.5,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;
    setDragging(true);
    hasMovedRef.current = false;

    const info = getPointerInfo(e.clientX, e.clientY);
    lastAngleRef.current = info.angle;
    startCoordRef.current = cssRotated ? e.clientY : e.clientX;
    startAxisRef.current = steerAngleNorm;
    accumDegRef.current = steerAngleNorm * 180;

    // Immediate intuitive left/right response when tapping outer left or right rim of the wheel
    const localDx = cssRotated ? info.dy : info.dx;
    const normX = localDx / (info.radius || 70);
    if (Math.abs(normX) > 0.32) {
      const tapAxis = Math.max(-1, Math.min(1, normX * 1.15));
      accumDegRef.current = tapAxis * 180;
      onSteerAxis(tapAxis);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();

    const info = getPointerInfo(e.clientX, e.clientY);
    const distFromCenter = Math.hypot(info.dx, info.dy);
    const currCoord = cssRotated ? e.clientY : e.clientX;
    const moveDx = currCoord - startCoordRef.current;

    if (Math.abs(moveDx) > 4 || distFromCenter > 16) {
      hasMovedRef.current = true;
    }

    if (distFromCenter > info.radius * 0.24) {
      // Realistic circular wheel rotation tracking around rim (angle-preserving under CSS rotation)
      let delta = info.angle - lastAngleRef.current;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      lastAngleRef.current = info.angle;

      // Boost sensitivity slightly so Android thumb rotation reaches full lock effortlessly
      accumDegRef.current = Math.max(
        -180,
        Math.min(180, accumDegRef.current + (delta * 180) / Math.PI * 1.35)
      );
      onSteerAxis(accumDegRef.current / 180);
    } else {
      // Smooth horizontal slide fallback if thumb moves near wheel center
      const slideAxis = Math.max(-1, Math.min(1, startAxisRef.current + moveDx / (info.radius * 0.9)));
      accumDegRef.current = slideAxis * 180;
      onSteerAxis(slideAxis);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    accumDegRef.current = 0;
    setDragging(false);
    onSteerAxis(null);
  };

  const visualDeg = steerAngleNorm * 220;

  return (
    <div className="flex flex-col items-center select-none shrink-0">
      {/* Subtle Left / Right steering indicator bar above wheel */}
      <div className="flex items-center gap-1 mb-1 px-1.5 py-0.5 rounded-md bg-[#0b0f17]/86 border border-slate-700/80 text-[9px] font-mono-num text-slate-300">
        <span className={steerAngleNorm < -0.1 ? 'text-amber-400 font-bold' : 'text-slate-500'}>
          ◀L
        </span>
        <div className="w-12 h-1.5 bg-slate-800 rounded-full relative overflow-hidden">
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-600" />
          <div
            className="absolute top-0 bottom-0 w-2.5 rounded-full bg-amber-400"
            style={{ left: `calc(${(steerAngleNorm + 1) * 50}% - 5px)` }}
          />
        </div>
        <span className={steerAngleNorm > 0.1 ? 'text-amber-400 font-bold' : 'text-slate-500'}>
          R▶
        </span>
      </div>

      {/* Realistic Rotatable Volvo FH16 Touch Steering Wheel */}
      <div
        ref={wheelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={handlePointerUp}
        role="slider"
        aria-label="Steering wheel"
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-valuenow={Math.round(steerAngleNorm * 100)}
        className={`touch-control relative ${
          orientation === 'landscape'
            ? 'w-[clamp(90px,min(18vw,27dvh),142px)] h-[clamp(90px,min(18vw,27dvh),142px)]'
            : 'w-[clamp(96px,min(33vw,17dvh),144px)] h-[clamp(96px,min(33vw,17dvh),144px)]'
        } rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing ${
          dragging ? 'scale-[1.02]' : ''
        } transition-transform duration-100`}
      >
        <svg
          viewBox="0 0 180 180"
          className="w-full h-full drop-shadow-2xl"
          style={{ transform: `rotate(${visualDeg}deg)` }}
        >
          {/* Outer Leather Rim Shadow & Cushion */}
          <circle
            cx="90"
            cy="90"
            r="74"
            fill="rgba(11, 15, 23, 0.56)"
            stroke="#111827"
            strokeWidth="22"
          />
          <circle
            cx="90"
            cy="90"
            r="74"
            fill="none"
            stroke="#334155"
            strokeWidth="15"
            strokeDasharray="2 0"
          />
          <circle
            cx="90"
            cy="90"
            r="74"
            fill="none"
            stroke="#1e293b"
            strokeWidth="12"
          />
          {/* Rim highlight ring */}
          <circle
            cx="90"
            cy="90"
            r="81"
            fill="none"
            stroke="rgba(148,163,184,0.35)"
            strokeWidth="1.5"
          />
          <circle
            cx="90"
            cy="90"
            r="67"
            fill="none"
            stroke="rgba(15,23,42,0.85)"
            strokeWidth="2"
          />

          {/* Top 12-o'clock Amber Alignment Band */}
          <rect x="84" y="6" width="12" height="20" rx="3" fill="#f59e0b" />

          {/* Ergonomic Thumb Grips at 9 & 3 o'clock */}
          <path
            d="M 18 76 Q 26 90 18 104"
            fill="none"
            stroke="#475569"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M 162 76 Q 154 90 162 104"
            fill="none"
            stroke="#475569"
            strokeWidth="7"
            strokeLinecap="round"
          />

          {/* 4 Metallic Volvo FH16 Spokes */}
          <line x1="24" y1="90" x2="156" y2="90" stroke="#94a3b8" strokeWidth="12" strokeLinecap="round" />
          <line x1="28" y1="90" x2="152" y2="90" stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round" />
          <line x1="90" y1="90" x2="58" y2="152" stroke="#64748b" strokeWidth="10" strokeLinecap="round" />
          <line x1="90" y1="90" x2="122" y2="152" stroke="#64748b" strokeWidth="10" strokeLinecap="round" />

          {/* Center Horn Pad & Volvo Iron Mark */}
          <circle cx="90" cy="90" r="27" fill="#0f172a" stroke="#94a3b8" strokeWidth="3" />
          <circle cx="90" cy="90" r="21" fill="#1e293b" stroke="#475569" strokeWidth="1.2" />
          <line x1="76" y1="103" x2="104" y2="77" stroke="#cbd5e1" strokeWidth="2.5" />
          <rect x="69" y="83" width="42" height="14" rx="2.5" fill="#1d4ed8" stroke="#f8fafc" strokeWidth="1.2" />
          <text
            x="90"
            y="93"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="9"
            fontWeight="700"
            fontFamily="Chakra Petch, sans-serif"
          >
            VOLVO
          </text>
        </svg>
      </div>
    </div>
  );
};
