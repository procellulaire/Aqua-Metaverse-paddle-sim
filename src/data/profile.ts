export const AQUA_APP_ID = "68c659013fad54e747947490";
export const AQUA_LOGIN_URL = "https://aqua-metaverse.com/login";
export const AQUA_USER_ME_URL = `https://aqua-metaverse.com/api/apps/${AQUA_APP_ID}/entities/User/me`;
export const TOKEN_KEY = "breakline_access_token";

export type RiderProfile = {
  signedIn: boolean;
  name: string;
  email: string | null;
  photoUrl: string | null;
};

const PHOTO_KEYS = [
  "picture",
  "photo",
  "photo_url",
  "photoUrl",
  "image",
  "image_url",
  "imageUrl",
  "avatar",
  "avatar_url",
  "avatarUrl",
  "profile_image",
  "profile_photo",
  "profile_picture",
  "profilePicture",
];

export function emptyProfile(): RiderProfile {
  return { signedIn: false, name: "Guest", email: null, photoUrl: null };
}

export function loginUrl(returnUrl: string): string {
  const url = new URL(AQUA_LOGIN_URL);
  url.searchParams.set("from_url", returnUrl);
  url.searchParams.set("app_id", AQUA_APP_ID);
  return url.toString();
}

export function readTokenFromUrl(href: string): string | null {
  const url = new URL(href);
  const query = url.searchParams.get("access_token");
  if (query) return query;
  const hash = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
  if (!hash) return null;
  return new URLSearchParams(hash).get("access_token");
}

export function stripTokenFromUrl(href: string): string {
  const url = new URL(href);
  url.searchParams.delete("access_token");
  url.searchParams.delete("is_new_user");
  if (url.hash) {
    const hash = new URLSearchParams(url.hash.startsWith("#") ? url.hash.slice(1) : url.hash);
    hash.delete("access_token");
    hash.delete("is_new_user");
    const next = hash.toString();
    url.hash = next ? `#${next}` : "";
  }
  return url.toString();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function looksLikePhotoUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  if (/\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(trimmed)) return trimmed;
  if (/googleusercontent\.com|ggpht\.com|gravatar\.com|base44\.com|aqua-metaverse\.com/i.test(trimmed)) return trimmed;
  return null;
}

export function photoUrlFromUser(user: unknown): string | null {
  const seen = new Set<unknown>();
  const walk = (value: unknown, depth: number): string | null => {
    if (depth > 4 || value == null || seen.has(value)) return null;
    const direct = looksLikePhotoUrl(value);
    if (direct) return direct;
    const rec = asRecord(value);
    if (!rec) return null;
    seen.add(value);
    for (const key of PHOTO_KEYS) {
      const hit = looksLikePhotoUrl(rec[key]);
      if (hit) return hit;
    }
    for (const nested of Object.values(rec)) {
      const hit = walk(nested, depth + 1);
      if (hit) return hit;
    }
    return null;
  };
  return walk(user, 0);
}

export function profileFromUser(user: unknown): RiderProfile {
  const rec = asRecord(user) ?? {};
  const nested = asRecord(rec.data) ?? asRecord(rec.user) ?? rec;
  const email = typeof nested.email === "string" ? nested.email : typeof rec.email === "string" ? rec.email : null;
  const nameCandidates = [nested.full_name, nested.name, nested.display_name, rec.full_name, rec.name, email];
  const name = nameCandidates.find((v) => typeof v === "string" && v.trim()) as string | undefined;
  return {
    signedIn: true,
    name: name?.trim() || "Rider",
    email,
    photoUrl: photoUrlFromUser(user),
  };
}

export function captureAccessToken(storage: Pick<Storage, "getItem" | "setItem">, href: string): string | null {
  const fromUrl = readTokenFromUrl(href);
  if (fromUrl) {
    storage.setItem(TOKEN_KEY, fromUrl);
    return fromUrl;
  }
  return storage.getItem(TOKEN_KEY);
}

export async function fetchRiderProfile(token: string, fetchImpl: typeof fetch = fetch): Promise<RiderProfile> {
  const res = await fetchImpl(AQUA_USER_ME_URL, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) throw new Error(`User profile ${res.status}`);
  return profileFromUser(await res.json());
}
