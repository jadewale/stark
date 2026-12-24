import { cn } from '@/lib/utils';

export function StarkLogo({ className, size = 'md' }: { className?: string; size?: 'sm' | 'md' | 'lg' }) {
  const iconBox = size === 'sm' ? 'size-7 rounded-md' : size === 'lg' ? 'size-10 rounded-lg' : 'size-8 rounded-lg';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        aria-hidden
        className={cn(
          'inline-flex items-center justify-center border border-primary/35 bg-primary/15 text-primary shadow-xs',
          iconBox,
        )}
      >
        <svg viewBox="0 0 24 24" fill="none" className="size-[62%]" stroke="currentColor" strokeWidth="1.9">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <line x1="12" y1="5" x2="12" y2="19" />
          <circle cx="12" cy="12" r="2.75" />
        </svg>
      </span>
      <span className={cn('font-semibold tracking-tight text-foreground', textSize)}>Stark</span>
    </span>
  );
}
