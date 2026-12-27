const P: Record<string, string> = {
  lock: 'M5 7V5a3 3 0 0 1 6 0v2h1v7H4V7h1Zm1.5 0h3V5a1.5 1.5 0 0 0-3 0v2Z',
  unlock: 'M6.500 7V4.500a1.500 1.500 0 0 1 3 0h1.500a3 3 0 0 0-6 0V7H4v7h8V7H6.500Z',
  x: 'm4.300 3.200 3.700 3.700 3.700-3.700 1.100 1.100L9.100 8l3.700 3.700-1.100 1.100L8 9.100l-3.700 3.700-1.100-1.100L6.900 8 3.200 4.300l1.100-1.100Z',
  plus: 'M7.200 3h1.600v4.200H13v1.600H8.800V13H7.200V8.800H3V7.200h4.200V3Z',
  check: 'm3.200 8.300 1.100-1.100 2.500 2.500 5-5 1.100 1.100-6.100 6.100-3.600-3.600Z',
  caret: 'm6 4 4 4-4 4V4Z',
  sun: 'M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM7.300 1h1.400v2H7.300V1Zm0 12h1.400v2H7.300v-2ZM1 7.300h2v1.400H1V7.300Zm12 0h2v1.400h-2V7.300ZM2.600 3.500l.9-.9L5 4l-1 1-1.400-1.500ZM11 12l1-1 1.400 1.500-.9.9L11 12ZM12.500 2.600l.9.9L12 5l-1-1 1.500-1.400ZM4 11l1 1-1.500 1.400-.9-.9L4 11Z',
  moon: 'M6.200 1.800a6.500 6.500 0 1 0 8 8A5.500 5.500 0 0 1 6.200 1.800Z',
  updown: 'M8 2.500 11.500 6.500h-7L8 2.500Zm0 11L4.500 9.500h7L8 13.500Z',
}
export const Icon = ({ name, size = 16 }: { name: keyof typeof P | string; size?: number }) => (
  <svg viewBox="0 0 16 16" width={size} height={size} fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d={P[name]} /></svg>
)
export const Logo = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><g fill="var(--brand)"><rect x="0" y="0" width="4.6" height="9" rx="1.4" /><rect x="5.7" y="4" width="4.6" height="12" rx="1.4" opacity=".7" /><rect x="11.4" y="1.5" width="4.6" height="7" rx="1.4" /></g></svg>
)
