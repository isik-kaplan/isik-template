'use client'

import type React from 'react'
import { useState } from 'react'

import { Button } from '@/components/base/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/base/dialog'

type ConfirmButtonProps = {
  label: string
  title: string
  hint: string
  /** What the button that does it says, when that isn't `label`. */
  confirm?: string
  variant?: React.ComponentProps<typeof Button>['variant']
  /** What it does can't be taken back, which the button confirming it shows. */
  destructive?: boolean
  size?: React.ComponentProps<typeof Button>['size']
  className?: string
  /** What a screen reader calls it, where `label` alone doesn't say which one. */
  name?: string
  disabled?: boolean
  /** Whether it's being done. */
  isRunning?: boolean
  /** Left out, it closes by itself once confirmed. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onConfirm: () => void
}

/** A button that says what it does, and asks, before doing it. */
export function ConfirmButton({
  label,
  title,
  hint,
  confirm = label,
  variant = 'outline',
  destructive,
  size = 'sm',
  className,
  name,
  disabled,
  isRunning,
  open,
  onOpenChange,
  onConfirm,
}: ConfirmButtonProps) {
  const [asking, setAsking] = useState(false)
  const settle = () => {
    setAsking(false)
    onConfirm()
  }
  return (
    <Dialog open={open ?? asking} onOpenChange={onOpenChange ?? setAsking}>
      <DialogTrigger
        render={<Button variant={variant} size={size} className={className} aria-label={name} disabled={disabled} />}
      >
        {label}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{hint}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant={destructive ? 'destructive' : 'default'} disabled={isRunning} onClick={settle}>
            {confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
