export function getUpcomingAdminLiveClasses<T extends { scheduledIso?: string; trashed?: boolean }>(
  liveClasses: T[],
  now = Date.now(),
  limit = 5,
): T[] {
  const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 5;
  if (!safeLimit) return [];
  return liveClasses
    .filter((item) => {
      if (item.trashed) return false;
      const scheduledAt = Date.parse(item.scheduledIso || '');
      return Number.isFinite(scheduledAt) && scheduledAt >= now;
    })
    .sort((a, b) => Date.parse(a.scheduledIso || '') - Date.parse(b.scheduledIso || ''))
    .slice(0, safeLimit);
}
