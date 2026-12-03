import React, { useRef } from 'react';
import { Minus, Plus, X, GripHorizontal } from 'lucide-react';
import type { FloatingWindowState } from '../types/studio';

interface FloatingWindowProps {
  win: FloatingWindowState;
  onFocus: (id: FloatingWindowState['id']) => void;
  onMove: (id: FloatingWindowState['id'], x: number, y: number) => void;
  onToggleMinimize: (id: FloatingWindowState['id']) => void;
  onClose: (id: FloatingWindowState['id']) => void;
  children: React.ReactNode;
}

export const FloatingWindow: React.FC<FloatingWindowProps> = ({
  win,
  onFocus,
  onMove,
  onToggleMinimize,
  onClose,
  children,
}) => {
  const dragOffset = useRef<{ dx: number; dy: number } | null>(null);

  if (!win.open) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus(win.id);
    dragOffset.current = {
      dx: e.clientX - win.x,
      dy: e.clientY - win.y,
    };

    const handleMove = (moveEv: PointerEvent) => {
      if (!dragOffset.current) return;
      const maxX = Math.max(16, window.innerWidth - win.width - 12);
      const maxY = Math.max(60, window.innerHeight - 64);
      const nextX = Math.max(12, Math.min(maxX, moveEv.clientX - dragOffset.current.dx));
      const nextY = Math.max(60, Math.min(maxY, moveEv.clientY - dragOffset.current.dy));
      onMove(win.id, nextX, nextY);
    };

    const handleUp = () => {
      dragOffset.current = null;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  return (
    <section
      aria-label={win.title}
      data-testid={`window-${win.id}`}
      onPointerDown={() => onFocus(win.id)}
      style={{
        transform: `translate3d(${win.x}px, ${win.y}px, 0)`,
        width: `${win.width}px`,
        zIndex: win.zIndex,
      }}
      className="fixed top-0 left-0 flex flex-col rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#161b22]/95 backdrop-blur-md shadow-lg shadow-slate-900/5 dark:shadow-black/30 transition-shadow duration-150"
    >
      {/* Draggable Title Bar */}
      <div
        onPointerDown={handlePointerDown}
        className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 cursor-grab active:cursor-grabbing select-none rounded-t-xl bg-slate-50/70 dark:bg-slate-900/40"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
          <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
            {win.title}
          </h2>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleMinimize(win.id)}
            aria-label={win.minimized ? `Perluas ${win.title}` : `Lipat ${win.title}`}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {win.minimized ? <Plus className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onClose(win.id)}
            aria-label={`Tutup ${win.title}`}
            className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/50 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Collapsible Body */}
      {!win.minimized && (
        <div className="p-4 max-h-[calc(100vh-140px)] overflow-y-auto text-slate-800 dark:text-slate-100">
          {children}
        </div>
      )}
    </section>
  );
};
