import React, { Component, Suspense, useEffect, useId, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play } from 'lucide-react';

class WebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

interface Scene3DShellProps {
  title: string;
  subtitle: string;
  heightClass?: string;
  render3D: (opts: { paused: boolean }) => React.ReactNode;
  render2DFallback: () => React.ReactNode;
  toolbarExtra?: React.ReactNode;
  defaultCollapsed?: boolean;
}

export function Scene3DShell({
  title,
  subtitle,
  heightClass = 'h-[340px] sm:h-[390px]',
  render3D,
  render2DFallback,
  toolbarExtra,
  defaultCollapsed = false,
}: Scene3DShellProps) {
  const [webglAvailable] = useState(() => detectWebGLSupport());
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [paused, setPaused] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const viewportId = useId();

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const listener = (e: MediaQueryListEvent) => setPaused(e.matches);
    mq.addEventListener?.('change', listener);
    return () => mq.removeEventListener?.('change', listener);
  }, []);

  return (
    <section className="surface-card rounded-2xl overflow-hidden">
      <div
        className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-[#FDFBF7] ${
          collapsed ? '' : 'border-b border-[#1C1B18]/10'
        }`}
      >
        <div>
          <h2 className="font-display text-sm font-medium text-[#1C1B18] tracking-tight">
            {title}
          </h2>
          <p className="text-xs text-[#7A746A]">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          {toolbarExtra}
          {webglAvailable && !collapsed && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#1C1B18]/12 bg-[#F4F1EA] text-xs font-medium text-[#1C1B18] hover:bg-[#EBE5D9] transition-colors"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{paused ? 'Resume motion' : 'Pause motion'}</span>
            </button>
          )}
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls={viewportId}
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1C1B18]/12 bg-[#F4F1EA] text-xs font-medium text-[#1C1B18] hover:bg-[#EBE5D9] transition-colors"
          >
            {collapsed ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Show 3D</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Hide 3D</span>
              </>
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div id={viewportId} className={`relative w-full ${heightClass} bg-[#ECE6DA]`}>
          {webglAvailable ? (
            <WebGLErrorBoundary fallback={render2DFallback()}>
              <Suspense
                fallback={
                  <div className="w-full h-full flex items-center justify-center text-xs font-mono text-[#7A746A]">
                    Initializing 3D Digital Twin...
                  </div>
                }
              >
                {render3D({ paused })}
              </Suspense>
            </WebGLErrorBoundary>
          ) : (
            <div className="w-full h-full overflow-auto">{render2DFallback()}</div>
          )}
        </div>
      )}
    </section>
  );
}
