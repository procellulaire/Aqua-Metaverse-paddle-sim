export function assetUrl(path: string): string {
  const base = typeof import.meta !== "undefined" && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : "/";
  return `${base}${path.replace(/^\//, "")}`;
}
