/**
 * Computes the next Staff ID sequentially from the highest existing numeric suffix
 * (e.g., INF1019 -> INF1020). Preserves prefix & zero-padding of the highest ID.
 * Safe to import in both Client Components and Server/API routes.
 */
export function computeNextStaffIdFromList(existingIds: Array<string | null | undefined>): string {
  let bestNum = 0;
  let bestPrefix = 'INF';
  let bestPadLen = 4;

  for (const raw of existingIds) {
    const s = String(raw || '').trim();
    if (!s) continue;
    const match = s.match(/^(.*?)(\d+)$/);
    if (!match) continue;
    const prefix = match[1] || '';
    const numStr = match[2];
    const num = parseInt(numStr, 10);
    if (!Number.isFinite(num)) continue;
    if (num > bestNum || (num === bestNum && prefix.length > bestPrefix.length)) {
      bestNum = num;
      bestPrefix = prefix || 'INF';
      bestPadLen = numStr.length;
    }
  }

  if (bestNum <= 0) {
    return 'INF1001';
  }
  return `${bestPrefix}${String(bestNum + 1).padStart(bestPadLen, '0')}`;
}
