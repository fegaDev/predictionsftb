import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Une clases condicionales resolviendo conflictos de Tailwind. */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
