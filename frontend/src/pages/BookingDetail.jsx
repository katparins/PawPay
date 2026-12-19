import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useApp, useNow } from "../state/AppContext";
import { useBookingView } from "./useBookingView";
import { ACTIONS, planFor, toastOf } from "../lib/actions";
import { displayStatus, timers } from "../lib/status";
import { CONTRACT, EXPECTED_NAME, STATUS, addrUrl, txUrl } from "../lib/contract";
import { eth, fmtRange, short } from "../lib/format";
import { api } from "../lib/offchain";
import TopBar from "../components/TopBar";
import Timeline from "../components/Timeline";
import BalancePanel from "../components/BalancePanel";
import ActionButton from "../components/ActionButton";
import ActivityLog from "../components/ActivityLog";
import ConfirmDialog from "../components/ConfirmDialog";
import { useTx } from "../components/TxProgress";
import { Avatar, EmptyState, StatusChip, TxLink } from "../components/Bits";
import Icon from "../components/Icon";

export default function BookingDetail() {
  const id = Number(useParams().id);
  const { account, nameOf, profileOf, toast, wrongNetwork } = useApp();
  const now = useNow();
  const v = useBookingView(id);
  const { run, modal, busy } = useTx();
  const [dialog, setDialog] = useState(null);
  const b = v.b;

  if (v.loading || v.notFound || !b) {
    return (
      <div className="page">
        <TopBar />
        <main className="main">
          <Link to="/owner" className="back">
            ← My bookings
          </Link>
          {v.notFound ? (
            <EmptyState title="Booking not found" text={`There is no booking #${id} in the PawPay contract.`} h={2} />
          ) : (
            <>
              <span className="sk" style={{ height: 124, borderRadius: 24 }} />
              <span className="sk" style={{ height: 110, borderRadius: 24 }} />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
                {[0, 1, 2].map((i) => (
                  <span key={i} className="sk" style={{ height: 120, borderRadius: 24 }} />
                ))}
              </div>
            </>
          )}
        </main>
      </div>
    );
  }

  const viewer = account?.toLowerCase() === b.owner.toLowerCase() ? "owner" : account?.toLowerCase() === b.sitter.toLowerCase() ? "sitter" : null;
  const st = displayStatus(b, now);
  const ownerName = nameOf(b.owner);
  const sitterName = nameOf(b.sitter);
  const sitterProfile = profileOf(b.sitter);
  const names = { owner: ownerName.startsWith("0x") ? "The owner" : ownerName.split(" ")[0], sitter: sitterName.startsWith("0x") ? "The caregiver" : sitterName.split(" ")[0] };
  const locked =
    viewer === "sitter" ? "Locked until you finish and the owner confirms" : `Locked until ${names.sitter} finishes and you confirm`;
  const ctx = { now, cfg: v.cfg, viewer, names, finalAt: v.finalAt, resolution: v.resolution, createdAt: v.createdAt };
  const plan = planFor(b, ctx);
  const t = timers(b, v.cfg);

  const other =
    viewer === "sitter"
      ? { role: "Pet owner", name: ownerName, wallet: b.owner, color: "gold" }
      : { role: "Caregiver", name: sitterName, wallet: b.sitter, color: sitterProfile?.color, photo: sitterProfile?.photo };

  const doAction = async (key, reason) => {
    const a = ACTIONS[key];
    setDialog(null);
    await run(key, (c) => c[a.fn](b.id), {
      before: v.reload,
      after: async () => {
        if (key === "raiseDispute" && reason) {
          await api.saveDisputeReason(b.id, { reason, by: account }).catch(() => {});
          v.loadNotes();
        }
        await v.reload();
        toast(toastOf(key, names));
      },
    });
  };

  const click = (key) => {
    const a = ACTIONS[key];
    if (a.confirm) setDialog(key);
    else doAction(key);
  };

  const finalRow = v.rows?.find((r) => ["PaymentReleased", "BookingRefunded", "DisputeResolved"].includes(r.ev.name));

  const notesCard = (highlight) => (
    <section
      aria-labelledby="notes-h"
      className="card"
      style={{
        padding: "22px 28px",
        display: "flex",
        flexDirection: "column",
        gap: 10,
        ...(highlight ? { background: "#FFFBEF", boxShadow: "0 0 0 2px #F2D27A, 0 5px 0 #F2D27A" } : {}),
      }}
    >
      <h2 id="notes-h" style={{ fontSize: 22, display: "flex", alignItems: "center", gap: 10 }}>
        {highlight ? `Care notes from ${names.owner === "The owner" ? "the owner" : names.owner}` : "Care notes"}
      </h2>
      <p style={{ margin: 0, whiteSpace: "pre-line", color: "#3D2F29" }}>
        {v.notes === null ? "…" : v.notes.notes || <span style={{ color: "var(--muted-2)" }}>No care notes were added.</span>}
      </p>
    </section>
  );

  return (
    <div className="page">
      <TopBar viewAs={viewer === "sitter" ? "caregiver" : viewer === "owner" ? "owner" : undefined} />
      <main className="main" style={{ paddingTop: 8, gap: 22 }}>
        <Link to={viewer === "sitter" ? "/caregiver" : "/owner"} className="back">
          ← {viewer === "sitter" ? "My jobs" : viewer === "owner" ? "My bookings" : "Back"}
        </Link>

        <section className="card" style={{ padding: "24px 28px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 22 }}>
          <span aria-hidden="true" style={{ width: 76, height: 76, flex: "none", borderRadius: "50%", background: "#FFE3D3", color: "#B4552D", display: "grid", placeItems: "center", fontFamily: "var(--head)", fontWeight: 600, fontSize: 34, lineHeight: 1 }}>
            {b.petName.slice(0, 1).toUpperCase()}
          </span>
          <div style={{ flex: "1 1 300px", display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
              <h1 style={{ fontSize: 40, lineHeight: 1.05 }}>{b.petName}</h1>
              <span style={{ fontWeight: 800, color: "#8A6F64" }}>#{b.id}</span>
              <StatusChip status={st} large />
            </div>
            <span style={{ color: "var(--muted)" }}>
              {v.notes?.petType ? `${v.notes.petType} · ` : ""}
              {fmtRange(b.startTime, b.endTime)}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderRadius: 18, background: "var(--bg)" }}>
            <Avatar name={other.name} wallet={other.wallet} color={other.color} photo={other.photo} size={48} />
            <div>
              <div style={{ fontSize: 13, color: "var(--muted-2)", fontWeight: 700 }}>{other.role}</div>
              {!other.name.startsWith("0x") && <div style={{ fontWeight: 800 }}>{other.name}</div>}
              <div className="mono" style={{ fontSize: 13, color: "var(--muted-2)" }}>
                {short(other.wallet)}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
            <span style={{ fontSize: 13, color: "var(--muted-2)", fontWeight: 700 }}>{viewer === "sitter" ? "You’ll receive" : "Price"}</span>
            <span style={{ fontFamily: "var(--head)", fontSize: 30, fontWeight: 600 }}>{eth(b.amount)} ETH</span>
          </div>
        </section>

        {viewer === "sitter" && notesCard(true)}

        <section aria-label="Booking timeline" className="card" style={{ padding: "26px 28px" }}>
          <Timeline b={b} c={ctx} />
        </section>

        <BalancePanel
          cards={[
            viewer === "owner" && { key: "o", label: "My wallet", addr: b.owner, bal: v.bal.o, flash: v.flash.o, fee: v.fee?.who === "o" ? v.fee.amount : null },
            viewer === "sitter" && { key: "c", label: "My wallet", addr: b.sitter, bal: v.bal.c, flash: v.flash.c, fee: v.fee?.who === "c" ? v.fee.amount : null },
            {
              key: "e",
              label: "Escrow · this booking",
              addr: CONTRACT.address,
              bal: v.bal.held,
              flash: v.flash.e,
              escrow: true,
              extra: {
                upcoming: locked,
                progress: locked,
                overdue: locked,
                completed: viewer === "sitter" ? "Paid to you when the owner confirms" : `Paid to ${names.sitter} when you confirm`,
                disputed: "Frozen until the arbiter decides",
              }[st] || "Paid out",
            },
          ].filter(Boolean)}
        />

        <section aria-labelledby="act-h" className="card" style={{ padding: "26px 28px", display: "flex", flexDirection: "column", gap: 16 }}>
          <h2 id="act-h" style={{ fontSize: 24 }}>
            {plan.actions.length ? "My next step" : "Status"}
          </h2>
          {plan.info && (
            <p style={{ margin: 0, display: "flex", alignItems: "center", gap: 10, fontSize: 17, fontWeight: 600, color: "#3D2F29" }}>
              <Icon name="info" size={22} sw={2.2} />
              {plan.info}
            </p>
          )}
          {plan.countdown && (
            <span style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 14px", borderRadius: 999, background: "#FFF0C2", color: "#6B4500", fontWeight: 800, fontSize: 14 }}>
              <Icon name="clock" size={16} sw={2.4} />
              {plan.countdown}
            </span>
          )}
          {plan.actions.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16 }}>
              {plan.actions.map((a) => (
                <ActionButton
                  key={a.key}
                  actionKey={a.key}
                  ok={a.ok && !wrongNetwork}
                  reason={wrongNetwork ? `Switch to ${EXPECTED_NAME} first.` : a.reason}
                  busy={busy}
                  onClick={() => click(a.key)}
                />
              ))}
            </div>
          )}
          {plan.summary && (
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "16px 18px", borderRadius: 18, background: "var(--bg)" }}>
              <Icon name="okCircle" size={22} sw={2.4} />
              <span style={{ flex: 1, fontWeight: 700, fontSize: 17 }}>{plan.summary}</span>
              {finalRow && <TxLink url={txUrl(finalRow.hash)} hash={finalRow.hash} />}
            </div>
          )}
          {st === "disputed" && v.reason?.reason && (
            <div style={{ padding: "14px 16px", borderRadius: 16, background: "var(--bg)", fontSize: 15, color: "#3D2F29" }}>
              <b>Dispute reason</b>: “{v.reason.reason}”
            </div>
          )}
        </section>

        {viewer !== "sitter" && notesCard(false)}

        <section aria-labelledby="log-h" className="card" style={{ padding: "22px 28px", display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 id="log-h" style={{ fontSize: 22 }}>
            Activity log
          </h2>
          <ActivityLog rows={v.rows} />
        </section>

        <details className="card" style={{ padding: "18px 28px" }}>
          <summary style={{ cursor: "pointer", fontWeight: 800, minHeight: 32, display: "flex", alignItems: "center" }}>Contract details</summary>
          <dl style={{ margin: "14px 0 4px", display: "grid", gridTemplateColumns: "180px 1fr", gap: "8px 16px", fontSize: 15 }}>
            <dt style={{ color: "var(--muted-2)" }}>Contract address</dt>
            <dd style={{ margin: 0 }} className="mono">
              {addrUrl(CONTRACT.address) ? (
                <a href={addrUrl(CONTRACT.address)} target="_blank" rel="noopener noreferrer">
                  {CONTRACT.address}
                </a>
              ) : (
                CONTRACT.address
              )}
            </dd>
            <dt style={{ color: "var(--muted-2)" }}>Booking ID</dt>
            <dd style={{ margin: 0 }} className="mono">
              {b.id}
            </dd>
            <dt style={{ color: "var(--muted-2)" }}>Raw status</dt>
            <dd style={{ margin: 0 }} className="mono">
              {b.status} ({STATUS[b.status]})
            </dd>
            <dt style={{ color: "var(--muted-2)" }}>Review period</dt>
            <dd style={{ margin: 0 }}>{v.cfg.reviewPeriod} seconds</dd>
            <dt style={{ color: "var(--muted-2)" }}>Grace period</dt>
            <dd style={{ margin: 0 }}>
              {v.cfg.gracePeriod} seconds (claim refund from {new Date(t.graceEnds * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })})
            </dd>
            <dt style={{ color: "var(--muted-2)" }}>Network</dt>
            <dd style={{ margin: 0 }}>{EXPECTED_NAME}</dd>
          </dl>
        </details>
      </main>

      {dialog && (
        <ConfirmDialog
          title={ACTIONS[dialog].confirm.title}
          text={ACTIONS[dialog].confirm.text(b, names)}
          money={ACTIONS[dialog].money(b, { viewer })}
          reasonBox={!!ACTIONS[dialog].confirm.reason}
          onCancel={() => setDialog(null)}
          onConfirm={(reason) => doAction(dialog, reason)}
        />
      )}
      {modal}
    </div>
  );
}
