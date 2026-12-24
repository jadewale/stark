import { cn } from '@/lib/utils';

/** The Stark wordmark: a halfway line and centre circle, then the name. */
export function StarkMark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-semibold tracking-tight', className)}>
      <svg viewBox="0 0 24 24" aria-hidden className="size-6 text-primary">
        <rect x="1.5" y="3.5" width="21" height="17" rx="3" fill="none" stroke="currentColor" strokeWidth="1.75" />
        <path d="M12 3.5v17" stroke="currentColor" strokeWidth="1.75" />
        <circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
        <circle cx="12" cy="12" r="1" fill="currentColor" />
      </svg>
      <span className="text-lg">Stark</span>
    </span>
  );
}
