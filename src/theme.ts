import { useSyncExternalStore } from 'react'

const subs = new Set<() => void>()
export type Theme = 'dark' | 'light'
export const getTheme = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
export const useTheme = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), getTheme)

export function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = next
  try { localStorage.setItem('ttbplus.theme', next) } catch { /* not remembered, still works */ }
  subs.forEach((f) => f())
}
