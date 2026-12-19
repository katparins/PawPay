import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApp, useEventsByBooking, useNow, useResolutions } from "../state/AppContext";
import { S } from "../lib/contract";
import { ago, eth, short } from "../lib/format";
import TopBar from "../components/TopBar";
import { EmptyState, SkeletonCards } from "../components/Bits";
import Icon from "../components/Icon";
import { useBlockTimes } from "./useBlockTimes";

export function NotArbiter() {
  return (
    <div className="page">
      <TopBar />
      <main className="main">
        <div style={{ marginTop: 24 }}>
          <EmptyState icon="lock" tint="#E9E0FB" title="Only the arbiter can view disputes" text="This wallet isn’t the arbiter set in the PawPay contract. Switch to the arbiter wallet in MetaMask to continue.">
            <Link to="/" className="btn btn-primary">
              Go to my bookings
            </Link>
          </EmptyState>
        </div>
      </main>
    </div>
  );
}

export default function Disputes() {
  const { isArbiter, bookings, cfg, nameOf } = useApp();
  const byBooking = useEventsByBooking();
  const resolutions = useResolutions();
  const now = useNow();
  const nav = useNavigate();
  const [tab, setTab] = useState("open");

  const rows = useMemo(() => {
    return (bookings || [])
      .filter((b) => b.status === S.Disputed || b.status === S.Resolved)
      .map((b) => {
        const evs = byBooking.get(b.id) || [];
        const raised = evs.find((e) => e.name === "DisputeRaised");
        const resolved = evs.find((e) => e.name === "DisputeResolved");
        return { b, raised, resolved };
      })
      .sort((x, y) => (y.raised?.blockNumber || 0) - (x.raised?.blockNumber || 0));
  }, [bookings, byBooking]);
  const times = useBlockTimes(rows.flatMap((r) => [r.raised?.blockNumber, r.resolved?.blockNumber]));

  if (cfg && !isArbiter) return <NotArbiter />;

  const open = rows.filter((r) => r.b.status === S.Disputed);
  const done = rows.filter((r) => r.b.status === S.Resolved);
  const frozen = open.reduce((s, r) => s + r.b.amount, 0n);
  const shown = tab === "open" ? open : done;

  const who = (r) => {
    if (!r.raised) return "—";
    const by = r.raised.args.by;
    return by.toLowerCase() === r.b.owner.toLowerCase() ? "Owner" : "Caregiver";
  };

  return (
    <div className="page">
      <TopBar />
      <main className="main" style={{ gap: 28 }}>
        <div className="head-row" style={{ alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <h1 className="h-page">Disputes</h1>
            <p style={{ margin: 0, color: "var(--muted)" }}>Money in these bookings is frozen until you decide how to split it.</p>
          </div>
          <div className="card card-amber sum-card" style={{ minWidth: 260 }}>
            <span className="sum-label" style={{ color: "#6B4500", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Icon name="lock" size={16} sw={2.4} />
              Frozen in escrow
            </span>
            <span className="big-num">
              {eth(frozen)} <small>ETH</small>
            </span>
            <span style={{ fontSize: 13, color: "#6B4500" }}>
              In {open.length} open dispute{open.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        <div role="tablist" className="tabs">
          <button type="button" role="tab" className="tab" aria-selected={tab === "open"} onClick={() => setTab("open")}>
            Open
            {open.length > 0 ? <span className="tab-dot">{open.length}</span> : <span className="tab-count">0</span>}
          </button>
          <button type="button" role="tab" className="tab" aria-selected={tab === "resolved"} onClick={() => setTab("resolved")}>
            Resolved <span className="tab-count">{done.length}</span>
          </button>
        </div>

        {bookings === null ? (
          <SkeletonCards count={1} text="Reading disputes from the blockchain…" />
        ) : shown.length === 0 ? (
          <EmptyState icon="paw" tint="#E9E0FB" title={tab === "open" ? "No open disputes" : "No resolved disputes yet"} text="When an owner or caregiver reports a problem, it shows up here." h={2} />
        ) : (
          <div className="card" style={{ padding: "8px 16px" }}>
            <table className="log dtable">
              <thead>
                <tr>
                  <th scope="col">BOOKING</th>
                  <th scope="col">PET</th>
                  <th scope="col">OWNER</th>
                  <th scope="col">CAREGIVER</th>
                  <th scope="col">{tab === "open" ? "AMOUNT FROZEN" : "SPLIT (CAREGIVER / OWNER)"}</th>
                  <th scope="col">{tab === "open" ? "RAISED" : "RESOLVED"}</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const res = resolutions.get(r.b.id);
                  const t = tab === "open" ? times[r.raised?.blockNumber] : times[r.resolved?.blockNumber];
                  return (
                    <tr key={r.b.id} style={{ cursor: "pointer" }} onClick={() => nav(`/arbiter/${r.b.id}`)}>
                      <td style={{ fontWeight: 800 }}>#{r.b.id}</td>
                      <td style={{ fontWeight: 700 }}>{r.b.petName}</td>
                      <td>
                        {nameOf(r.b.owner)}
                        {!nameOf(r.b.owner).startsWith("0x") && (
                          <div className="mono" style={{ fontSize: 12, color: "var(--muted-2)" }}>
                            {short(r.b.owner)}
                          </div>
                        )}
                      </td>
                      <td>
                        {nameOf(r.b.sitter)}
                        {!nameOf(r.b.sitter).startsWith("0x") && (
                          <div className="mono" style={{ fontSize: 12, color: "var(--muted-2)" }}>
                            {short(r.b.sitter)}
                          </div>
                        )}
                      </td>
                      <td style={{ fontWeight: 700 }}>
                        {tab === "open" ? (
                          `${eth(r.b.amount)} ETH`
                        ) : res ? (
                          <>
                            <span className="m-in">+{eth(res.toSitter)}</span> / <span className="m-in">+{eth(res.toOwner)}</span>
                            <div style={{ fontSize: 12, color: "var(--muted-2)", fontWeight: 600 }}>
                              {Number((res.toSitter * 100n) / r.b.amount)}% caregiver / {100 - Number((res.toSitter * 100n) / r.b.amount)}% owner
                            </div>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        By {who(r).toLowerCase()}
                        <div style={{ fontSize: 12, color: "var(--muted-2)" }}>{t ? ago(t, now) : "…"}</div>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <button
                          type="button"
                          className={tab === "open" ? "btn btn-primary" : "btn btn-ghost"}
                          style={{ minHeight: 40, whiteSpace: "nowrap" }}
                          onClick={(e) => {
                            e.stopPropagation();
                            nav(`/arbiter/${r.b.id}`);
                          }}
                        >
                          {tab === "open" ? "Review" : "View"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
