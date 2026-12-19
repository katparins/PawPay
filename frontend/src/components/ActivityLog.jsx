// Every PawPay event for one booking, newest first, with the contract function that
// emitted it (decoded from the transaction), who sent it and the money that moved.
import { useEffect, useState } from "react";
import { useApp } from "../state/AppContext";
import { ACTIONS, labelOf, sharePct } from "../lib/actions";
import { txMeta, txUrl } from "../lib/contract";
import { fmtDateTime, fmtTime, sameAddr, short } from "../lib/format";
import { Money, TxLink } from "./Bits";

const FALLBACK_FN = {
  BookingCreated: "createBooking",
  BookingCompleted: "markCompleted",
  DisputeRaised: "raiseDispute",
  DisputeResolved: "resolveDispute",
};

function guessFn(ev, from, b) {
  if (FALLBACK_FN[ev.name]) return FALLBACK_FN[ev.name];
  if (ev.name === "PaymentReleased") return sameAddr(from, b.sitter) ? "claimPayment" : "confirmAndRelease";
  if (ev.name === "BookingRefunded") return sameAddr(from, b.sitter) ? "cancelJob" : "cancelBooking";
  return null;
}

export function useLogRows(b, events, cfg) {
  const { readProvider } = useApp();
  const [rows, setRows] = useState(null);
  const key = events.map((e) => e.txHash + e.logIndex).join(",");
  useEffect(() => {
    if (!readProvider || !b) return;
    let alive = true;
    (async () => {
      const sorted = [...events].sort((x, y) => y.blockNumber - x.blockNumber || y.logIndex - x.logIndex);
      const metas = await Promise.all(sorted.map((e) => txMeta(readProvider, e).catch(() => null)));
      if (!alive) return;
      setRows(
        sorted.map((ev, i) => {
          const m = metas[i] || {};
          const fn = (m.fn && ACTIONS[m.fn] ? m.fn : null) || guessFn(ev, m.from, b);
          const role = sameAddr(m.from, b.owner)
            ? "Owner"
            : sameAddr(m.from, b.sitter)
            ? "Caregiver"
            : cfg && sameAddr(m.from, cfg.arbiter)
            ? "Arbiter"
            : "Wallet";
          const extra =
            ev.name === "DisputeResolved"
              ? { toSitter: BigInt(ev.args.toSitter), toOwner: BigInt(ev.args.toOwner), pct: sharePct(ev.args.toSitter, b.amount) }
              : {};
          return {
            id: ev.txHash + ev.logIndex,
            ev,
            fn,
            time: m.timestamp,
            what: fn ? labelOf(fn, extra) : ev.name,
            by: role,
            from: m.from,
            fee: m.fee,
            money: fn ? ACTIONS[fn].money(b, { log: true, ...extra }) : [],
            url: txUrl(ev.txHash),
            hash: ev.txHash,
          };
        })
      );
    })();
    return () => {
      alive = false;
    };
  }, [readProvider, b?.id, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return rows;
}

export default function ActivityLog({ rows, compact }) {
  const today = new Date().toDateString();
  const when = (t) => (!t ? "…" : new Date(t * 1000).toDateString() === today ? fmtTime(t) : fmtDateTime(t));
  if (!rows)
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <span className="sk" style={{ width: "100%", height: 18 }} />
        <span className="sk" style={{ width: "80%", height: 18 }} />
      </div>
    );
  if (!rows.length) return <p style={{ margin: 0, color: "var(--muted)" }}>No activity yet.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="log" style={{ minWidth: compact ? 640 : 860 }}>
        <thead>
          <tr>
            <th scope="col" style={{ width: "12%" }}>TIME</th>
            <th scope="col" style={{ width: "18%" }}>WHAT HAPPENED</th>
            <th scope="col" style={{ width: "19%" }}>CONTRACT ACTION</th>
            <th scope="col" style={{ width: "18%" }}>DONE BY</th>
            <th scope="col" style={{ width: compact ? "33%" : "26%" }}>MONEY MOVED</th>
            {!compact && <th scope="col" style={{ width: "7%" }}>LINK</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td style={{ color: "var(--muted-2)", whiteSpace: "nowrap" }}>{when(r.time)}</td>
              <td style={{ fontWeight: 700 }}>{r.what}</td>
              <td>{r.fn ? <code>{ACTIONS[r.fn].fn}()</code> : "—"}</td>
              <td>
                {r.by}{" "}
                <span className="mono" style={{ fontSize: 12, color: "var(--muted-2)" }}>
                  {short(r.from)}
                </span>
              </td>
              <td>
                <Money parts={r.money} />
              </td>
              {!compact && (
                <td>
                  <TxLink url={r.url} hash={r.hash}>
                    View
                  </TxLink>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
