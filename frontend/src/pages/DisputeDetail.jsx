import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApp, useNow } from "../state/AppContext";
import { useBookingView } from "./useBookingView";
import { ACTIONS, toastOf } from "../lib/actions";
import { displayStatus } from "../lib/status";
import { CONTRACT, EXPECTED_NAME, S, txUrl } from "../lib/contract";
import { ago, eth, fmtRange, sameAddr } from "../lib/format";
import { colorFor } from "../lib/offchain";
import TopBar from "../components/TopBar";
import Timeline from "../components/Timeline";
import BalancePanel from "../components/BalancePanel";
import ActivityLog from "../components/ActivityLog";
import ConfirmDialog from "../components/ConfirmDialog";
import { useTx } from "../components/TxProgress";
import { EmptyState, StatusChip, TxLink } from "../components/Bits";
import { NotArbiter } from "./Disputes";

export default function DisputeDetail() {
  const id = Number(useParams().id);
  const { isArbiter, cfg, nameOf, profileOf, toast, wrongNetwork } = useApp();
  const now = useNow();
  const nav = useNavigate();
  const v = useBookingView(id);
  const { run, modal, busy } = useTx();
  const [pct, setPct] = useState(50);
  const [confirm, setConfirm] = useState(false);
  const b = v.b;

  if (cfg && !isArbiter) return <NotArbiter />;

  if (v.loading || v.notFound || !b) {
    return (
      <div className="page">
        <TopBar />
        <main className="main">
          <Link to="/arbiter" className="back">
            ← Disputes
          </Link>
          {v.notFound ? <EmptyState title="Booking not found" text={`There is no booking #${id}.`} h={2} /> : <span className="sk" style={{ height: 200, borderRadius: 24 }} />}
        </main>
      </div>
    );
  }

  const st = displayStatus(b, now);
  const ownerName = nameOf(b.owner);
  const sitterName = nameOf(b.sitter);
  const sp = profileOf(b.sitter);
  const raisedBy = v.disputeRow ? (sameAddr(v.disputeRow.from, b.owner) ? "owner" : "caregiver") : null;
  const open = b.status === S.Disputed;
  const res = v.resolution;

  const toSitter = (b.amount * BigInt(pct)) / 100n;
  const toOwner = b.amount - toSitter;
  const names = { owner: ownerName, sitter: sitterName };
  const ctx = { now, cfg: v.cfg, viewer: null, names, finalAt: v.finalAt, resolution: res, createdAt: v.createdAt };

  const resolve = async () => {
    setConfirm(false);
    await run("resolveDispute", (c) => c.resolveDispute(b.id, pct * 100), {
      label: `Resolve dispute · ${pct} / ${100 - pct}`,
      before: v.reload,
      after: async () => {
        await v.reload();
        toast(toastOf("resolveDispute", names));
      },
    });
  };

  const resPct = res ? Number((res.toSitter * 100n) / b.amount) : null;

  return (
    <div className="page">
      <TopBar />
      <main className="main" style={{ gap: 22 }}>
        <Link to="/arbiter" className="back">
          ← Disputes
        </Link>

        <section className="card" style={{ padding: "24px 28px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 20 }}>
          <span aria-hidden="true" style={{ width: 64, height: 64, borderRadius: "50%", background: "#FFE3D3", color: "#B4552D", display: "grid", placeItems: "center", fontFamily: "var(--head)", fontWeight: 600, fontSize: 28 }}>
            {b.petName.slice(0, 1).toUpperCase()}
          </span>
          <div style={{ flex: "1 1 300px", display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
              <h1 style={{ fontSize: 36 }}>{b.petName}</h1>
              <span style={{ fontWeight: 800, color: "#8A6F64" }}>#{b.id}</span>
              <StatusChip status={st} large />
            </div>
            <span style={{ color: "var(--muted)" }}>
              {v.notes?.petType ? `${v.notes.petType} · ` : ""}
              {fmtRange(b.startTime, b.endTime)}
              {raisedBy && ` · Raised by the ${raisedBy}${v.disputeRow?.time ? ` ${ago(v.disputeRow.time, now)}` : ""}`}
            </span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
            <span style={{ fontSize: 13, color: "var(--muted-2)", fontWeight: 700 }}>{open ? "Frozen in escrow" : "Was frozen"}</span>
            <span style={{ fontFamily: "var(--head)", fontSize: 30, fontWeight: 600 }}>{eth(b.amount)} ETH</span>
          </div>
        </section>

        <BalancePanel
          avatars
          cards={[
            { key: "o", label: ownerName.startsWith("0x") ? "Owner" : `Owner · ${ownerName}`, addr: b.owner, share: res ? res.toOwner : toOwner, flash: v.flash.o, avatar: { name: ownerName, wallet: b.owner, color: "gold" }, extra: res ? "Received from the split" : `Gets ${100 - pct}% if you resolve now` },
            { key: "c", label: sitterName.startsWith("0x") ? "Caregiver" : `Caregiver · ${sitterName}`, addr: b.sitter, share: res ? res.toSitter : toSitter, flash: v.flash.c, avatar: { name: sitterName, wallet: b.sitter, color: sp?.color, photo: sp?.photo }, extra: res ? "Received from the split" : `Gets ${pct}% if you resolve now` },
            { key: "e", label: "Escrow · this booking", addr: CONTRACT.address, bal: v.bal.held, flash: v.flash.e, escrow: true, extra: open ? "Frozen until you decide" : "Paid out" },
          ]}
        />

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 22 }}>
          <div style={{ flex: "999 1 560px", minWidth: 0, display: "flex", flexDirection: "column", gap: 22 }}>
            <section className="card" style={{ padding: "24px 28px", display: "flex", flexDirection: "column", gap: 18 }}>
              <h2 style={{ fontSize: 24 }}>What happened</h2>
              <Timeline b={b} c={ctx} />
              <div style={{ padding: "14px 16px", borderRadius: 16, background: "#FFF4F2", boxShadow: "0 0 0 1.5px #F6CFCB", display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 800 }}>
                  Note from the {v.reason?.by ? (sameAddr(v.reason.by, b.owner) ? "owner" : "caregiver") : raisedBy || "parties"}
                </span>
                <span style={{ color: "#3D2F29" }}>{v.reason === null ? "…" : v.reason.reason ? `“${v.reason.reason}”` : "No reason was written."}</span>
              </div>
              <ActivityLog rows={v.rows} compact />
            </section>

            <section className="card" style={{ padding: "22px 28px", display: "flex", flexDirection: "column", gap: 10 }}>
              <h2 style={{ fontSize: 22, display: "flex", alignItems: "center", gap: 10 }}>
                Care notes from the owner
              </h2>
              <p style={{ margin: 0, whiteSpace: "pre-line", color: "#3D2F29" }}>{v.notes === null ? "…" : v.notes.notes || <span style={{ color: "var(--muted-2)" }}>No care notes were added.</span>}</p>
            </section>
          </div>

          <aside className="card card-ink" style={{ flex: "1 1 360px", padding: 26, display: "flex", flexDirection: "column", gap: 16 }}>
            <h2 style={{ fontSize: 24 }}>Split the money</h2>
            {open ? (
              <>
                <label htmlFor="split" style={{ fontWeight: 800, fontSize: 18 }}>
                  Caregiver gets {pct}%
                </label>
                <input id="split" type="range" min={0} max={100} step={5} value={pct} onChange={(e) => setPct(Number(e.target.value))} style={{ width: "100%", accentColor: "#1C1A1A" }} />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div style={{ padding: 14, borderRadius: 16, background: colorFor(b.sitter, sp?.color)[0] }}>
                    <div style={{ fontSize: 13, fontWeight: 800 }}>Caregiver</div>
                    <div className="m-in" style={{ fontFamily: "var(--head)", fontSize: 22, fontWeight: 600 }}>
                      +{eth(toSitter)}
                    </div>
                  </div>
                  <div style={{ padding: 14, borderRadius: 16, background: "#FCE3A2" }}>
                    <div style={{ fontSize: 13, fontWeight: 800 }}>Owner</div>
                    <div className="m-in" style={{ fontFamily: "var(--head)", fontSize: 22, fontWeight: 600 }}>
                      +{eth(toOwner)}
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  {[
                    [0, "All to owner"],
                    [50, "50/50"],
                    [100, "All to caregiver"],
                  ].map(([p, l]) => (
                    <button key={p} type="button" className="fchip" aria-pressed={pct === p} onClick={() => setPct(p)} style={{ flex: 1 }}>
                      {l}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn btn-primary" disabled={busy || wrongNetwork} onClick={() => setConfirm(true)} style={{ minHeight: 56, fontSize: 17 }}>
                  Resolve dispute
                </button>
                {wrongNetwork && <span style={{ fontSize: 13, fontWeight: 700, color: "var(--muted)" }}>Switch to {EXPECTED_NAME} first.</span>}
              </>
            ) : res ? (
              <>
                <div style={{ fontFamily: "var(--head)", fontSize: 22, fontWeight: 600 }}>
                  Resolved · {resPct}% caregiver / {100 - resPct}% owner
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div style={{ padding: 14, borderRadius: 16, background: "var(--bg)" }}>
                    <div style={{ fontSize: 13, fontWeight: 800 }}>Caregiver</div>
                    <div className="m-in" style={{ fontWeight: 800 }}>+{eth(res.toSitter)} ETH</div>
                  </div>
                  <div style={{ padding: 14, borderRadius: 16, background: "var(--bg)" }}>
                    <div style={{ fontSize: 13, fontWeight: 800 }}>Owner</div>
                    <div className="m-in" style={{ fontWeight: 800 }}>+{eth(res.toOwner)} ETH</div>
                  </div>
                </div>
                <p style={{ margin: 0, color: "var(--muted)" }}>Both wallets were paid in the same transaction. This decision is final.</p>
                {v.rows?.find((r) => r.ev.name === "DisputeResolved") && (
                  <TxLink url={txUrl(v.rows.find((r) => r.ev.name === "DisputeResolved").hash)} hash={v.rows.find((r) => r.ev.name === "DisputeResolved").hash} />
                )}
                <button type="button" className="btn btn-ghost" onClick={() => nav("/arbiter")}>
                  Back to disputes
                </button>
              </>
            ) : (
              <p style={{ margin: 0, color: "var(--muted)" }}>This booking isn’t disputed.</p>
            )}
          </aside>
        </div>
      </main>
      {confirm && (
        <ConfirmDialog
          title={`Confirm · ${pct} / ${100 - pct}`}
          text={ACTIONS.resolveDispute.confirm.text(b, names)}
          money={ACTIONS.resolveDispute.money(b, { toSitter, toOwner, unit: true })}
          confirmLabel="Resolve dispute"
          onCancel={() => setConfirm(false)}
          onConfirm={resolve}
        />
      )}
      {modal}
    </div>
  );
}
