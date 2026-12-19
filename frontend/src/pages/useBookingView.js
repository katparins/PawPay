// Shared data for the booking detail and dispute detail pages: the booking, its
// events and activity rows, off-chain notes, and the balance panel with
// before/after diffs.
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp, useEventsByBooking, useResolutions } from "../state/AppContext";
import { CONTRACT, txMeta } from "../lib/contract";
import { isHeld } from "../lib/status";
import { api } from "../lib/offchain";
import { useLogRows } from "../components/ActivityLog";
import { sameAddr } from "../lib/format";

export function useBookingView(id) {
  const { bookings, cfg, readProvider, tick } = useApp();
  const byBooking = useEventsByBooking();
  const resolutions = useResolutions();
  const b = (bookings || []).find((x) => x.id === id) || null;
  const evs = byBooking.get(id) || [];
  const rows = useLogRows(b, evs, cfg);

  const createdAt = rows?.find((r) => r.ev.name === "BookingCreated")?.time;
  const finalRow = rows?.find((r) => ["PaymentReleased", "BookingRefunded", "DisputeResolved"].includes(r.ev.name));
  const disputeRow = rows?.find((r) => r.ev.name === "DisputeRaised");

  // ---- off-chain notes ----
  const [notes, setNotes] = useState(null);
  const [reason, setReason] = useState(null);
  const loadNotes = useCallback(async () => {
    const [n, r] = await Promise.all([api.notes(id), api.disputeReason(id)]);
    setNotes(n);
    setReason(r);
  }, [id]);
  useEffect(() => {
    loadNotes();
  }, [loadNotes, tick]);

  // ---- balances ----
  const [bal, setBal] = useState({ o: null, c: null, held: null, contract: null });
  const [flash, setFlash] = useState({});
  const [fee, setFee] = useState(null); // { who: "o" | "c" | "a", amount }
  const prev = useRef(null);
  const lastTx = useRef(null);
  const flashTimer = useRef(null);
  const busy = useRef(false);
  const queued = useRef(false);

  const reload = useCallback(async () => {
    if (!readProvider || !b) return;
    if (busy.current) {
      queued.current = true;
      return;
    }
    busy.current = true;
    try {
      // Newest transaction on this booking: who sent it and what fee they paid.
      // Diffs are only computed when a new transaction shows up, against the
      // snapshot taken before it, so the fee can be separated out reliably.
      // Balances are read at that transaction's block so they always include it.
      const newest = [...evs].sort((x, y) => y.blockNumber - x.blockNumber || y.logIndex - x.logIndex)[0];
      const isNew = newest && newest.txHash !== lastTx.current;
      const tag = isNew && prev.current ? newest.blockNumber : "latest";
      const [o, c, contract] = await Promise.all([
        readProvider.getBalance(b.owner, tag),
        readProvider.getBalance(b.sitter, tag),
        readProvider.getBalance(CONTRACT.address, tag),
      ]);
      const held = isHeld(b) ? b.amount : 0n;
      const next = { o, c, held, contract };
      if (!prev.current || !isNew) {
        if (!prev.current) {
          prev.current = next;
          lastTx.current = newest?.txHash ?? null;
        }
        setBal(next);
        return;
      }
      const m = await txMeta(readProvider, newest).catch(() => null);
      lastTx.current = newest.txHash;
      const who = m ? (sameAddr(m.from, b.owner) ? "o" : sameAddr(m.from, b.sitter) ? "c" : "a") : null;
      if (m) setFee({ who, amount: m.fee });
      const p = prev.current;
      const d = { o: o - p.o, c: c - p.c, e: held - p.held };
      if (who === "o") d.o += m.fee;
      if (who === "c") d.c += m.fee;
      const f = {};
      // ignore dust (< 0.00005 ETH)
      const DUST = 50_000_000_000_000n;
      for (const k of ["o", "c", "e"]) if (d[k] >= DUST || d[k] <= -DUST) f[k] = d[k];
      setFlash(f);
      clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setFlash({}), 5000);
      prev.current = next;
      setBal(next);
    } finally {
      busy.current = false;
      if (queued.current) {
        queued.current = false;
        reloadRef.current();
      }
    }
  }, [readProvider, b, evs]);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const reloadLatest = useCallback(() => reloadRef.current(), []);

  useEffect(() => {
    reload();
  }, [tick, b?.status, readProvider]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    b,
    cfg,
    loading: bookings === null || !cfg,
    notFound: bookings !== null && !b,
    rows,
    createdAt,
    finalAt: finalRow?.time,
    disputeRow,
    resolution: resolutions.get(id),
    notes,
    reason,
    loadNotes,
    bal,
    flash,
    fee,
    reload: reloadLatest,
  };
}
