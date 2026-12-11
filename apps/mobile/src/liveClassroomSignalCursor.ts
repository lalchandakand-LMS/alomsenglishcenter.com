/** Returns true when a signal is strictly after the current timestamp/ID cursor. */
export function isClassroomSignalAfterCursor(
  signal: { createdAt: string; id: string },
  cursor: { createdAt: string; id: string },
): boolean {
  return signal.createdAt > cursor.createdAt
    || (signal.createdAt === cursor.createdAt && signal.id > cursor.id);
}
