import React from 'react';
import { Check, RefreshCw, Smartphone, X } from 'lucide-react';
import { OrientationStateSnapshot } from '../game/screenOrientation';
import { ScreenOrientationMode } from '../game/types';

interface ScreenRotationModalProps {
  orientationState: OrientationStateSnapshot;
  onSelectMode: (mode: ScreenOrientationMode) => void;
  onClose: () => void;
}

const OPTIONS: {
  id: ScreenOrientationMode;
  title: string;
  ratio: string;
  description: string;
}[] = [
  {
    id: 'portrait',
    title: 'Portrait Mode',
    ratio: '9:16',
    description: 'Full-screen vertical mobile layout with wheel on left & pedals on right',
  },
  {
    id: 'landscape',
    title: 'Landscape Mode',
    ratio: '16:9',
    description: 'Full horizontal widescreen highway cockpit with wide road & mirror view',
  },
  {
    id: 'auto',
    title: 'Auto Rotate Mode',
    ratio: 'AUTO',
    description: 'Automatically adapts layout & 3D camera when you rotate your device',
  },
];

export const ScreenRotationModal: React.FC<ScreenRotationModalProps> = ({
  orientationState,
  onSelectMode,
  onClose,
}) => {
  return (
    <div
      onClick={onClose}
      className="pointer-events-auto absolute inset-0 z-40 bg-[#060a12]/80 backdrop-blur-[2px] flex items-center justify-center p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm max-h-[92%] overflow-y-auto bg-[#0e1525] border border-slate-700/90 rounded-2xl p-3.5 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
              <RefreshCw className="w-4 h-4 text-amber-400" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm sm:text-base font-bold text-white leading-tight truncate">
                Screen Rotation
              </h3>
              <p className="text-[10px] text-slate-400 truncate">
                {orientationState.statusNote}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Screen Rotation Panel"
            className="touch-control w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Orientation Choices */}
        <div className="mt-2.5 space-y-2">
          {OPTIONS.map((opt) => {
            const active = orientationState.mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onSelectMode(opt.id);
                  onClose();
                }}
                className={`touch-control w-full text-left p-2.5 rounded-xl border transition-colors flex items-center gap-3 ${
                  active
                    ? 'bg-amber-500/15 border-amber-400 text-white'
                    : 'bg-slate-900/90 border-slate-800 text-slate-200 hover:bg-slate-800/90 hover:border-slate-600'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {opt.id === 'portrait' ? (
                    <Smartphone className="w-4 h-4" />
                  ) : opt.id === 'landscape' ? (
                    <Smartphone className="w-4 h-4 -rotate-90" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display font-bold text-xs sm:text-sm leading-tight">
                      {opt.title}
                    </span>
                    <span
                      className={`font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        active
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-amber-300'
                      }`}
                    >
                      {opt.ratio}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                    {opt.description}
                  </p>
                </div>

                {active && (
                  <div className="w-5 h-5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
