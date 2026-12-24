'use client';

import { Loader2Icon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useFormState } from 'react-hook-form';
import { Button } from '@/components/ui/button';

type SubmitButtonProps = Omit<ComponentProps<typeof Button>, 'type'> & {
  /** Shown while the submit handler runs. */
  pendingLabel?: string;
};

/** Must render inside `<Form>`; disables itself and shows a spinner while `formState.isSubmitting`. */
export function SubmitButton({ children = 'Submit', pendingLabel, disabled, ...props }: SubmitButtonProps) {
  const { isSubmitting } = useFormState();
  return (
    <Button type="submit" disabled={disabled || isSubmitting} aria-busy={isSubmitting} {...props}>
      {isSubmitting && <Loader2Icon className="animate-spin" aria-hidden />}
      {isSubmitting ? (pendingLabel ?? children) : children}
    </Button>
  );
}
