import { useSyncExternalStore } from 'react'
const subs = new Set<() => void>()
const fire = () => subs.forEach((f) => f())
window.addEventListener('popstate', fire)
export function go(to: string) {
  history.pushState(null, '', to)
  fire()
  window.scrollTo(0, 0)
}
export const usePath = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => location.pathname)
