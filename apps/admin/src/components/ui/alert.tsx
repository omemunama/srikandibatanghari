import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const alertVariants = cva('flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-4 py-3 text-sm', {
  variants: {
    variant: {
      warning: 'border-amber-300 bg-warning text-warning-foreground',
      destructive: 'border-red-300 bg-red-50 text-destructive',
    },
  },
  defaultVariants: { variant: 'warning' },
})

/** Always announced to assistive tech (role="alert"). */
export function Alert({ className, variant, ...props }: ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
}
