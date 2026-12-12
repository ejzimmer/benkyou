export const TABS = [
  { id: 'media', label: 'Media', path: '/' },
  { id: 'wanikani', label: 'WaniKani', path: '/wanikani' },
  { id: 'cards', label: 'Cards', path: '/cards' },
  { id: 'writing', label: 'Writing', path: '/writing' },
] as const;

export type TabId = (typeof TABS)[number]['id'];

/** The tab a page belongs to. Every page outside Media, WaniKani and Writing is a Cards page. */
export function findTabAtPath(pathname: string) {
  if (pathname === '/') return TABS[0];
  if (pathname.startsWith('/wanikani')) return TABS[1];
  if (pathname.startsWith('/writing')) return TABS[3];
  return TABS[2];
}
