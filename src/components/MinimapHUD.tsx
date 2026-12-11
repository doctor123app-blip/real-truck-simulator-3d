import React, { useEffect, useRef, useState } from 'react';
import { TruckSimEngine } from '../game/TruckSimEngine';
import { EffectiveOrientation, TruckTelemetry } from '../game/types';

interface MinimapHUDProps {
  engine: TruckSimEngine | null;
  telemetry: TruckTelemetry;
  showMirrors: boolean;
  rearCamActive?: boolean;
  orientation: EffectiveOrientation;
}

export const MinimapHUD: React.FC<MinimapHUDProps> = ({
  engine,
  telemetry,
  showMirrors,
  rearCamActive = false,
  orientation,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [zoomWide, setZoomWide] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !engine) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mapData = engine.getMinimapData();
    const trafficPts = engine.getTrafficPositions();

    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.56;
    // Pixels per meter: Close = crisp petrol station / slip road view; Wide = full NH-3 valley preview
    const scale = zoomWide ? 0.24 : 0.72;

    // Background radar grid
    ctx.fillStyle = '#09111d';
    ctx.fillRect(0, 0, w, h);

    // Subtle concentric GPS range rings
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 1;
    for (const r of [34, 68, 102]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // World -> Heading-up screen transform (heading = 0 means facing -Z -> straight UP on canvas!)
    const px = telemetry.playerX;
    const pz = telemetry.playerZ;
    const cosH = Math.cos(telemetry.playerHeading);
    const sinH = Math.sin(telemetry.playerHeading);

    const toScreen = (wx: number, wz: number): [number, number] => {
      const dx = wx - px;
      const dz = wz - pz;
      // Rotate world delta by +heading so truck forward (-sinH, -cosH) maps to (0, -1) on canvas
      const rx = dx * cosH - dz * sinH;
      const rz = dx * sinH + dz * cosH;
      return [cx + rx * scale, cy + rz * scale];
    };

    const strokePolyline = (
      pts: { x: number; z: number }[],
      color: string,
      lineWidth: number,
      closed = false,
      dash: number[] = []
    ) => {
      if (pts.length < 2) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash(dash);
      ctx.beginPath();
      pts.forEach((pt, idx) => {
        const [sx, sy] = toScreen(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      if (closed) ctx.closePath();
      ctx.stroke();
      ctx.restore();
    };

    // 1. Truck Parking Concrete Court footprint
    const drawWorldRect = (
      rx: number,
      rz: number,
      rw: number,
      rl: number,
      fill: string,
      stroke?: string
    ) => {
      const hw = rw * 0.5;
      const hl = rl * 0.5;
      const corners = [
        toScreen(rx - hw, rz - hl),
        toScreen(rx + hw, rz - hl),
        toScreen(rx + hw, rz + hl),
        toScreen(rx - hw, rz + hl),
      ];
      ctx.beginPath();
      ctx.moveTo(corners[0][0], corners[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i][0], corners[i][1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    };

    drawWorldRect(-60, -89, 23.5, 80.5, '#1e293b', '#334155');

    // 2. Petrol Station Forecourt + Canopy footprint
    const ps = mapData.petrolStation;
    drawWorldRect(ps.x, ps.z, ps.width, ps.length, '#1f332b', '#22c55e');

    // 3. Connector driveways & Curved Entrance/Exit Slip Roads (clearly highlighted!)
    const slipW = Math.max(4, 10.6 * scale);
    strokePolyline(mapData.parkingLoop, '#475569', Math.max(3, 8.5 * scale));
    strokePolyline(mapData.entranceRoad, '#64748b', slipW);
    strokePolyline(mapData.entranceRoad, '#fbbf24', Math.max(1.2, 1.8 * scale), false, [4, 4]);
    strokePolyline(mapData.exitRoad, '#64748b', slipW);
    strokePolyline(mapData.exitRoad, '#38bdf8', Math.max(1.2, 1.8 * scale), false, [4, 4]);

    // 4. Main NH-3 Continuous Highway Loop
    const hwyW = Math.max(6.0, 16.0 * scale);
    strokePolyline(mapData.highwayLoop, '#334155', hwyW + 2, true);
    strokePolyline(mapData.highwayLoop, '#475569', hwyW, true);
    strokePolyline(mapData.highwayLoop, '#f59e0b', Math.max(1, 1.6 * scale), true, [5, 5]);

    // 5. Landscaped Highway Separator Island (clearly visible between NH-3 & Petrol Station!)
    drawWorldRect(-13.2, -75.5, 7.6, 41.2, '#1e3a24', '#4ade80');

    // 6. Petrol Pump Station Icon Badge
    const [psx, psy] = toScreen(ps.x, ps.z);
    ctx.fillStyle = telemetry.isRefueling ? '#38bdf8' : '#22c55e';
    ctx.beginPath();
    ctx.arc(psx, psy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#052e16';
    ctx.font = 'bold 11px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('F', psx, psy + 0.5);

    // 7. Toll Plaza Marker
    const [tx, ty] = toScreen(mapData.tollPlaza.x, mapData.tollPlaza.z);
    if (tx > -12 && tx < w + 12 && ty > -12 && ty < h + 12) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(tx - 5, ty - 3, 10, 6);
    }

    // 8. Nearby AI Traffic Dots
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    for (const t of trafficPts) {
      const [ax, ay] = toScreen(t.x, t.z);
      if (ax > 4 && ax < w - 4 && ay > 4 && ay < h - 4) {
        ctx.beginPath();
        ctx.arc(ax, ay, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 9. Active Mission / Parking Waypoint Marker
    if (telemetry.beaconX !== null && telemetry.beaconZ !== null) {
      const [bx, by] = toScreen(telemetry.beaconX, telemetry.beaconZ);
      const clampedX = Math.max(10, Math.min(w - 10, bx));
      const clampedY = Math.max(10, Math.min(h - 10, by));
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(clampedX, clampedY, 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 10. Player Volvo FH16 500 Directional Arrow (centered, pointing straight up)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 11. North Compass Pip around Minimap Rim
    const [nx, ny] = toScreen(px, pz - 100);
    const nAng = Math.atan2(ny - cy, nx - cx);
    const nDist = Math.min(w, h) * 0.42;
    const ncx = cx + Math.cos(nAng) * nDist;
    const ncy = cy + Math.sin(nAng) * nDist;
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', ncx, ncy);
  }, [engine, telemetry, zoomWide]);

  const pumpDist = Math.round(telemetry.distanceToPumpM);
  const hudMetrics = engine?.getHudLayoutMetrics() ?? {
    topOffset: 82,
    padX: 8,
    mirrorWidth: 72,
    mirrorHeight: 98,
    rearWidth: 164,
    rearHeight: 92,
  };

  // Portrait: center GPS cleanly between L & R mirrors (or dock under Left Mirror when Rear Cam occupies center).
  // Landscape: always dock neatly under Left Mirror so the wide center highway stays completely unobstructed.
  const isLandscape = orientation === 'landscape';
  const dockUnderLeftMirror = isLandscape || rearCamActive;
  const topPos = dockUnderLeftMirror
    ? Math.round(hudMetrics.topOffset + (showMirrors ? hudMetrics.mirrorHeight + 8 : 0))
    : Math.round(hudMetrics.topOffset);

  const posStyle: React.CSSProperties = dockUnderLeftMirror
    ? {
        top: `${topPos}px`,
        left: `${Math.round(hudMetrics.padX)}px`,
      }
    : {
        top: `${topPos}px`,
        left: '50%',
        transform: 'translateX(-50%)',
      };

  const canvasClass = isLandscape
    ? 'w-[clamp(86px,13vw,122px)] h-[clamp(60px,17dvh,86px)] block'
    : dockUnderLeftMirror
    ? 'w-[86px] h-[68px] block'
    : 'w-[126px] h-[84px] block';

  return (
    <button
      type="button"
      onClick={() => setZoomWide((z) => !z)}
      title="Tap to toggle Close / Wide GPS zoom"
      style={posStyle}
      className="pointer-events-auto touch-control absolute z-20 flex flex-col overflow-hidden rounded-xl bg-[#0b0f17]/92 border border-slate-700/90 shadow-2xl transition-all"
    >
      <canvas ref={canvasRef} width={156} height={138} className={canvasClass} />
      <div className="px-1.5 py-0.5 bg-[#0d1524] border-t border-slate-800 flex items-center justify-between gap-1 text-[9px] font-mono-num">
        <span className="text-emerald-400 font-bold">
          FUEL {pumpDist < 999 ? `${pumpDist}m` : `${(pumpDist / 1000).toFixed(1)}k`}
        </span>
        <span className="text-slate-400">{zoomWide ? 'WIDE' : 'GPS'}</span>
      </div>
    </button>
  );
};
