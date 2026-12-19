// Client for the small off-chain API (server/). Off-chain data: caregiver profiles,
// care notes, dispute reasons, display names and roles.

const BASE = (import.meta.env.VITE_API_URL || "http://localhost:8787").replace(/\/$/, "");

let down = false;
const listeners = new Set();
const setDown = (v) => {
  if (down !== v) {
    down = v;
    listeners.forEach((l) => l(v));
  }
};
export const onApiStatus = (fn) => {
  listeners.add(fn);
  fn(down);
  return () => listeners.delete(fn);
};

async function req(path, opts = {}) {
  try {
    const res = await fetch(BASE + path, {
      ...opts,
      headers: { "content-type": "application/json", ...(opts.headers || {}) },
    });
    setDown(false);
    if (res.status === 404) return null;
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `API error ${res.status}`);
    }
    return res.json();
  } catch (err) {
    if (err instanceof TypeError) setDown(true);
    throw err;
  }
}

const put = (path, body) => req(path, { method: "PUT", body: JSON.stringify(body) });
const safe = async (p, fallback) => {
  try {
    return (await p) ?? fallback;
  } catch {
    return fallback;
  }
};

export const api = {
  caregivers: () => safe(req("/caregivers"), []),
  caregiver: (wallet) => safe(req(`/caregivers/${wallet}`), null),
  saveCaregiver: (wallet, profile) => put(`/caregivers/${wallet}`, profile),

  notes: (id) => safe(req(`/bookings/${id}/notes`), { notes: "", petType: "" }),
  saveNotes: (id, body) => put(`/bookings/${id}/notes`, body),

  disputeReason: (id) => safe(req(`/bookings/${id}/dispute-reason`), { reason: "", by: "" }),
  saveDisputeReason: (id, body) => put(`/bookings/${id}/dispute-reason`, body),

  user: (wallet) => safe(req(`/users/${wallet}`), { displayName: "", role: "", lastView: "" }),
  saveUser: (wallet, body) => put(`/users/${wallet}`, body),
};

export const PET_TYPES = ["Dogs", "Cats", "Birds", "Small pets"];
/** Booking form uses the singular form. */
export const PET_SINGULAR = { Dogs: "Dog", Cats: "Cat", Birds: "Bird", "Small pets": "Small pet" };

export const AVATAR_COLORS = {
  green: ["#BDEBD3", "#14532D"],
  pink: ["#FFC8D9", "#7A1F45"],
  blue: ["#BDE0F5", "#2D3A8C"],
  yellow: ["#FCE3A2", "#6B4500"],
  purple: ["#E9E0FB", "#4F2F99"],
  orange: ["#FFE3D3", "#A84A1F"],
  gold: ["#F2B94B", "#1C1A1A"],
};

/** Stable colour for a wallet that has no profile colour. */
export function colorFor(wallet, preferred) {
  if (preferred && AVATAR_COLORS[preferred]) return AVATAR_COLORS[preferred];
  const keys = Object.keys(AVATAR_COLORS);
  const n = wallet ? parseInt(wallet.slice(-4), 16) : 0;
  return AVATAR_COLORS[keys[n % keys.length]];
}
