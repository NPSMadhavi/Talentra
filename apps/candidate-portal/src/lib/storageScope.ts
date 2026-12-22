/**
 * Browser storage belongs to one signed-in person. The portal keeps a few UI caches in
 * localStorage under "bh_*" keys; when a different account signs in on this browser (or the
 * current one signs out) they are wiped, so nothing from one person ever shows to another.
 */
const OWNER_PREFIX = "talentra_owner_";

function purgeCaches() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("bh_")) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
    const sKeys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith("bh_")) sKeys.push(k);
    }
    sKeys.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // storage unavailable (private mode): nothing to clear
  }
}

/** Call with the signed-in user's id (or null when signed out) for the given portal. */
export function claimBrowserStorage(portal: "admin" | "candidate", userId: string | null) {
  try {
    const key = OWNER_PREFIX + portal;
    const previous = localStorage.getItem(key);
    if (userId === null) {
      if (previous) {
        purgeCaches();
        localStorage.removeItem(key);
      }
      return;
    }
    if (previous !== userId) {
      purgeCaches();
      localStorage.setItem(key, userId);
    }
  } catch {
    // ignore
  }
}
