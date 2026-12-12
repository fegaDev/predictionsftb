import { cva } from 'class-variance-authority';
import { cn } from '../../lib/utils.js';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
  {
    variants: {
      variant: {
        neutral:
          'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
        info: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
        success:
          'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
        warning:
          'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
        danger: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
);

export function Badge({ className, variant, ...props }) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
