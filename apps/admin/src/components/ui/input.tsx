import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const base =
  'w-full rounded-md border bg-card px-3 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50'

const tone = (invalid: boolean | undefined) => (invalid ? 'border-destructive' : 'border-border')

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(base, 'h-10', tone(props['aria-invalid'] === true || props['aria-invalid'] === 'true'), className)} {...props} />
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(base, 'min-h-24 py-2', tone(props['aria-invalid'] === true || props['aria-invalid'] === 'true'), className)}
      {...props}
    />
  )
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(base, 'h-10', tone(props['aria-invalid'] === true || props['aria-invalid'] === 'true'), className)} {...props} />
}
