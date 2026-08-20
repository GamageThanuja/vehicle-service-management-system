/**
 * Generates a human-friendly document code, e.g. WO-20260814-8F3A.
 */
export function generateCode(prefix: string): string {
  const now = new Date();
  const datePart = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('');
  const rand = Math.random().toString(16).slice(2, 6).toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}
