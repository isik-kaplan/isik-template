import { Avatar, AvatarFallback, AvatarImage } from '@/components/base/avatar'

import { getInitials } from '@/lib/utils'

/** Somebody's photo beside their name, which says who it is, so neither the photo nor the initials shown until it
 *  loads are read out. Nothing for somebody without one. */
export function PersonPhoto({ name, photo, size }: { name: string; photo?: string; size: 'sm' | 'lg' }) {
  if (!photo) return null
  return (
    <Avatar size={size} aria-hidden="true">
      <AvatarImage src={photo} alt="" />
      <AvatarFallback>{getInitials(name)}</AvatarFallback>
    </Avatar>
  )
}
