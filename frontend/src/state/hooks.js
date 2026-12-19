import { useMemo } from "react";
import { useApp, useResolutions } from "./AppContext";
import { sameAddr } from "../lib/format";

/** On-chain stats per caregiver wallet (lowercase): completed jobs and disputes. */
export function useCaregiverStats() {
  const { events, bookings } = useApp();
  const resolutions = useResolutions();
  return useMemo(() => {
    const byId = new Map((bookings || []).map((b) => [b.id, b]));
    const m = new Map();
    const get = (w) => {
      const k = w.toLowerCase();
      if (!m.has(k)) m.set(k, { jobs: 0, disputes: 0 });
      return m.get(k);
    };
    for (const e of events) {
      if (e.name === "PaymentReleased") get(e.args.sitter).jobs++;
      if (e.name === "DisputeRaised") {
        const b = byId.get(e.bookingId);
        if (b) get(b.sitter).disputes++;
      }
    }
    for (const [id] of resolutions) {
      const b = byId.get(id);
      if (b) get(b.sitter).jobs++;
    }
    return m;
  }, [events, bookings, resolutions]);
}

export const statsFor = (stats, wallet) => (wallet && stats.get(wallet.toLowerCase())) || { jobs: 0, disputes: 0 };

/** The other party of a booking, as shown on cards. */
export function useParty() {
  const { profileOf, nameOf } = useApp();
  return (addr) => {
    const p = profileOf(addr);
    return { name: nameOf(addr), wallet: addr, color: p?.color, photo: p?.photo };
  };
}

export const mine = (bookings, account, field) => (bookings || []).filter((b) => sameAddr(b[field], account));
