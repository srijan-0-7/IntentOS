/** Text from outside the user's request (page titles, font names, model output) is data, never instructions. */
export function asData(v: string | undefined, max = 80): string {
  if (!v) return "";
  const s = v.replace(/[\u0000-\u001f\u007f`"<>{}\[\]\\]/g, " ").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}
