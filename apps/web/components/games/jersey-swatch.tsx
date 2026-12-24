import { cn } from '@/lib/utils';

/** A team's shirt colour. Accepts any CSS colour, as stored (e.g. "#d32f2f" or "red"). */
export function JerseySwatch({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('inline-block size-4 shrink-0 rounded-full ring-1 ring-foreground/20 ring-inset', className)}
      style={{ backgroundColor: color }}
    />
  );
}
