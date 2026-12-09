'use client'

import { useEffect, useState } from 'react'

import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useFilterParams } from './useFilterParams'

const DEBOUNCE_MS = 300

/** A search box narrowing a listing on the server, as the address bar's `name`, once typing pauses. */
export function SearchFilter({ name, label, placeholder }: { name: string; label: string; placeholder?: string }) {
  const { held, show } = useFilterParams()
  const [typed, setTyped] = useState(held(name))

  useEffect(() => {
    if (typed.trim() === held(name)) {
      return
    }
    const timer = setTimeout(() => show(name, typed.trim()), DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [typed, name, held, show])

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`filter-${name}`}>{label}</Label>
      <Input
        id={`filter-${name}`}
        type="search"
        className="w-64"
        placeholder={placeholder}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
      />
    </div>
  )
}
