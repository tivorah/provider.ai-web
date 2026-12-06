/**
 * A held sign-in (back from Google, Microsoft, Xero or Facebook) can be confirmed once. React may run a page's
 * "just arrived" effect twice in development, so each hold is only sent the first time it is seen.
 */
const sent = new Set<string>();
export function firstTime(hold: string) {
  if (sent.has(hold)) return false;
  sent.add(hold);
  return true;
}
