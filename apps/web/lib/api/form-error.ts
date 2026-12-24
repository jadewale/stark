import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { toast } from 'sonner';
import { isApiError } from './error';

type FieldErrorRecord = Record<string, string | string[]>;

function extractFieldErrors(body: unknown): FieldErrorRecord | null {
  if (!body || typeof body !== 'object') return null;
  const candidate =
    (body as { fieldErrors?: unknown; errors?: unknown }).fieldErrors ??
    (body as { errors?: unknown }).errors;
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return null;
  }

  const result: FieldErrorRecord = {};
  for (const [key, value] of Object.entries(candidate as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim()) {
      result[key] = value.trim();
    } else if (Array.isArray(value)) {
      const messages = value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
      if (messages.length > 0) result[key] = messages;
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}

/**
 * Maps an `ApiError` from a mutation's `mutateAsync` onto react-hook-form field errors
 * when the API returns per-field validation details, or falls back to a toast for
 * general errors (such as 409 "Game not available").
 */
export function handleFormApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fallbackMessage = 'Something went wrong. Please try again.',
): void {
  if (isApiError(error)) {
    const fieldErrors = extractFieldErrors(error.body);
    if (fieldErrors) {
      for (const [field, value] of Object.entries(fieldErrors)) {
        const message = Array.isArray(value) ? value.join(', ') : value;
        setError(field as Path<T>, { type: 'server', message });
      }
      return;
    }
    toast.error(error.message || fallbackMessage);
    return;
  }

  toast.error(error instanceof Error ? error.message : fallbackMessage);
}
