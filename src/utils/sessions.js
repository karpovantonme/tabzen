// Session age helpers — used by Archive view and SessionsGrid filter.

export const ARCHIVE_THRESHOLD_DAYS = 30;

/** A session is "archived" when its last activity is older than the threshold. */
export function isArchived(session) {
  const stamp = session.updatedAt || session.createdAt;
  if (!stamp) return false;
  return (Date.now() - new Date(stamp).getTime()) > ARCHIVE_THRESHOLD_DAYS * 86400000;
}

/** Whole days since the session was last touched. */
export function daysSince(session) {
  const stamp = session.updatedAt || session.createdAt;
  if (!stamp) return 0;
  return Math.floor((Date.now() - new Date(stamp).getTime()) / 86400000);
}
