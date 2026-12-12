import React, { useEffect } from 'react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import {
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  LogOut,
} from 'lucide-react';
import { OrchestrationStep } from '../../types/workspace';

interface ReplayControllerProps {
  currentCycle: number;
  totalCycles: number;
  steps: OrchestrationStep[];
  isPlaying: boolean;
  replaySpeed: number;
  onPrevious: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onSelectCycle: (cycle: number) => void;
  onChangeSpeed: (speed: number) => void;
  onExitReplay: () => void;
}

export const ReplayController: React.FC<ReplayControllerProps> = ({
  currentCycle,
  totalCycles,
  steps,
  isPlaying,
  replaySpeed,
  onPrevious,
  onNext,
  onTogglePlay,
  onSelectCycle,
  onChangeSpeed,
  onExitReplay,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onPrevious();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onNext();
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        onTogglePlay();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onExitReplay();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onPrevious, onNext, onTogglePlay, onExitReplay]);

  const activeStep = currentCycle > 0 ? steps[currentCycle - 1] : null;

  return (
    <div className="bg-zinc-950 border-b border-zinc-800 p-2.5 sticky top-0 z-30 select-none">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-2.5">
        {/* Left: Replay Mode Badge & Current Cycle Indicator */}
        <div className="flex items-center gap-3">
          <Badge variant="high" size="sm">
            Replay
          </Badge>

          <div className="text-xs font-mono text-zinc-300 flex items-center gap-2">
            <span>
              {currentCycle === 0 ? (
                <span className="text-zinc-400">Baseline</span>
              ) : (
                <>
                  <strong className="text-zinc-100">Cycle {currentCycle}</strong> of {totalCycles}
                </>
              )}
            </span>

            {activeStep?.selected_worker && (
              <>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-300">
                  {activeStep.selected_worker}
                </span>
              </>
            )}

            {activeStep?.confidence_after !== undefined && activeStep?.confidence_after !== null && (
              <>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-300">
                  {Math.round(activeStep.confidence_after * 100)}%
                </span>
              </>
            )}
          </div>
        </div>

        {/* Center: Playback Controls & Timeline Scrubber */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={onPrevious}
              disabled={currentCycle <= 0 || isPlaying}
              icon={<ChevronLeft className="w-4 h-4" />}
            />

            <Button
              variant={isPlaying ? 'danger' : 'primary'}
              size="sm"
              onClick={onTogglePlay}
              icon={
                isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )
              }
            >
              {isPlaying ? 'Pause' : 'Play'}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={onNext}
              disabled={currentCycle >= totalCycles || isPlaying}
              icon={<ChevronRight className="w-4 h-4" />}
            />
          </div>

          {/* Scrubber pills */}
          <div className="flex items-center gap-1 overflow-x-auto max-w-[320px] py-0.5">
            <button
              type="button"
              onClick={() => onSelectCycle(0)}
              className={`px-2 py-0.5 rounded text-[10px] font-mono transition-all shrink-0 ${
                currentCycle === 0
                  ? 'bg-amber-500 text-black font-bold'
                  : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800'
              }`}
            >
              C0
            </button>
            {steps.map((st) => (
              <button
                key={st.cycle}
                type="button"
                onClick={() => onSelectCycle(st.cycle)}
                className={`px-2 py-0.5 rounded text-[10px] font-mono transition-all shrink-0 ${
                  currentCycle === st.cycle
                    ? 'bg-blue-600 text-white font-bold'
                    : currentCycle >= st.cycle
                    ? 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                    : 'bg-zinc-950 text-zinc-600 hover:text-zinc-400'
                }`}
              >
                C{st.cycle}
              </button>
            ))}
          </div>

          {/* Speed */}
          <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded p-0.5 text-[10px] font-mono">
            {[
              { label: '1x', speed: 1500 },
              { label: '2x', speed: 800 },
            ].map(({ label, speed }) => (
              <button
                key={label}
                type="button"
                onClick={() => onChangeSpeed(speed)}
                className={`px-1.5 py-0.5 rounded ${
                  replaySpeed === speed ? 'bg-blue-600 text-white font-bold' : 'text-zinc-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Exit Replay */}
        <div>
          <Button
            variant="ghost"
            size="sm"
            icon={<LogOut className="w-3.5 h-3.5" />}
            onClick={onExitReplay}
          >
            Exit Replay
          </Button>
        </div>
      </div>
    </div>
  );
};
