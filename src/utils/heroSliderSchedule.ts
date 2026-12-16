export interface ScheduledHeroSlide {
  active: boolean;
  order: number;
  startDate?: string;
  endDate?: string;
}

/** Returns active slides whose optional schedule includes the viewer's local calendar day. */
export function getVisibleHeroSlides<T extends ScheduledHeroSlide>(
  slides: T[] | undefined,
  now: Date = new Date(),
): T[] {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return (slides || [])
    .filter((slide) => slide.active && (!slide.startDate || slide.startDate <= today) && (!slide.endDate || slide.endDate >= today))
    .sort((a, b) => a.order - b.order);
}
