import type { ReactNode } from 'react'
import { go } from '../router'
import { toggleTheme, useTheme } from '../theme'
import { Icon, Logo } from './Icons'

export function Link({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  return <a href={to} className={className} onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); go(to) } }}>{children}</a>
}

export function Nav({ children }: { children?: ReactNode }) {
  const theme = useTheme()
  const label = `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`
  return (
    <header className="nav">
      <Link to="/" className="brand"><Logo /> TTB+</Link>
      <nav><button className="theme-btn" aria-label={label} title={label} onClick={toggleTheme}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} /></button>{children}</nav>
    </header>
  )
}
