'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'

let online = new Set<string>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function Presence({ userId }: { userId: string }) {
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase.channel('online', { config: { private: true, presence: { key: userId } } })
    channel
      .on('presence', { event: 'sync' }, () => {
        online = new Set(Object.keys(channel.presenceState()))
        emit()
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') channel.track({})
      })
    return () => {
      supabase.removeChannel(channel)
      online = new Set()
      emit()
    }
  }, [userId])
  return null
}

export function useOnline(userId: string) {
  return useSyncExternalStore(subscribe, () => online.has(userId), () => false)
}

export function OnlineDot({ userId, className }: { userId: string; className?: string }) {
  if (!useOnline(userId)) return null
  return (
    <span
      role="img"
      aria-label="Active now"
      className={cn('absolute bottom-0 right-0 size-3 rounded-full bg-online ring-2 ring-background', className)}
    />
  )
}

export function OnlineLabel({ userId }: { userId: string }) {
  if (!useOnline(userId)) return null
  return <span className="block text-xs text-muted-foreground">Active now</span>
}
