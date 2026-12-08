import type { ReactNode } from 'react';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 pt-2 md:mb-7 md:pt-0">
      <div className="min-w-0">
        <h1 className="text-[2rem] leading-[1.1] font-bold text-stone-900 md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm font-medium text-stone-500">{subtitle}</p>}
      </div>
      {actions}
    </header>
  );
}

export function ComingSoon({ phase, children }: { phase: number; children: ReactNode }) {
  return (
    <div className="empty-state text-left">
      <p className="mb-1 text-xs font-semibold tracking-wide text-indigo-600 uppercase">Phase {phase}</p>
      {children}
    </div>
  );
}
