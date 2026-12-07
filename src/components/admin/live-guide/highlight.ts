import type { GuideHighlight } from '@/lib/admin/live-guide/types';

export function hlClass(
  id: GuideHighlight,
  active: GuideHighlight | undefined,
  pulse?: boolean
) {
  const on = active === id;
  return [
    'relative rounded-xl transition duration-300',
    on ? 'ring-2 ring-[#0B7F61] ring-offset-2 bg-[#D5F3E7]/80' : '',
    on && pulse ? 'animate-pulse' : '',
  ]
    .filter(Boolean)
    .join(' ');
}
