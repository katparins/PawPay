import { useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../state/AppContext";
import { statsFor, useCaregiverStats } from "../state/hooks";
import { sameAddr, short } from "../lib/format";
import { PET_TYPES } from "../lib/offchain";
import TopBar from "../components/TopBar";
import { Avatar, EmptyState } from "../components/Bits";
import Icon from "../components/Icon";

export function CaregiverCard({ c, stats, isMe, preview }) {
  return (
    <div className="card" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 14, height: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <Avatar name={c.name} wallet={c.wallet} color={c.color} photo={c.photo} size={60} blob />
        <div style={{ minWidth: 0 }}>
          <h2 style={{ fontSize: 23, lineHeight: 1.15 }}>{c.name || "Your name"}</h2>
          <span className="mono" style={{ fontSize: 13, color: "var(--muted-2)" }}>
            {short(c.wallet)}
          </span>
        </div>
      </div>
      <p style={{ margin: 0, color: "var(--muted)", fontSize: 15, minHeight: 46 }}>{c.bio}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {(c.petTypes || []).map((p) => (
          <span key={p} className="tag">
            {p}
          </span>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, padding: 12, borderRadius: 16, background: "var(--bg)" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontFamily: "var(--head)", fontSize: 22, fontWeight: 600 }}>{stats.jobs}</span>
          <span style={{ fontSize: 13, color: "var(--muted-2)" }}>Completed jobs</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontFamily: "var(--head)", fontSize: 22, fontWeight: 600 }}>{stats.disputes}</span>
          <span style={{ fontSize: 13, color: "var(--muted-2)" }}>Disputes</span>
        </div>
        <span className="verified" style={{ gridColumn: "1 / -1" }}>
          <Icon name="shield" size={14} sw={2.6} />
          VERIFIED ON-CHAIN
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: "auto" }}>
        <span>
          <span style={{ fontFamily: "var(--head)", fontSize: 22, fontWeight: 600 }}>{Number(c.ratePerVisit || 0).toFixed(4)} ETH</span>
          <span style={{ fontSize: 14, color: "var(--muted-2)" }}> / visit</span>
        </span>
        {preview ? (
          <span className="btn btn-primary" aria-hidden="true" style={{ minHeight: 44 }}>
            Book
          </span>
        ) : isMe ? (
          <span className="btn" aria-disabled="true" style={{ minHeight: 44 }} title="You can’t book yourself">
            This is you
          </span>
        ) : (
          <Link to={`/owner/book/${c.wallet}`} className="btn btn-primary" style={{ minHeight: 44 }}>
            Book
          </Link>
        )}
      </div>
    </div>
  );
}

export default function FindCaregiver() {
  const { caregivers, account, cfg } = useApp();
  const stats = useCaregiverStats();
  const [f, setF] = useState("All");
  // The arbiter can never be booked, so it is left out of the list.
  const list = caregivers.filter((c) => !(cfg && sameAddr(c.wallet, cfg.arbiter)) && (f === "All" || (c.petTypes || []).includes(f)));

  return (
    <div className="page">
      <TopBar viewAs="owner" />
      <main className="main">
        <Link to="/owner" className="back">
          ← My bookings
        </Link>
        <div className="head-row">
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <h1 className="h-page">Find a caregiver</h1>
            <p style={{ margin: 0, color: "var(--muted)" }}>
              Job counts and disputes come straight from the blockchain, so no one can fake them.
            </p>
          </div>
          <div role="group" aria-label="Filter by pet type" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {["All", ...PET_TYPES].map((l) => (
              <button key={l} type="button" className="fchip" aria-pressed={l === f} onClick={() => setF(l)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        {list.length === 0 ? (
          <EmptyState title="No caregivers found" text={caregivers.length ? "Try another pet type." : "Start the off-chain API with npm run api to load caregiver profiles."} h={2} />
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 20 }}>
            {list.map((c) => (
              <li key={c.wallet}>
                <CaregiverCard c={c} stats={statsFor(stats, c.wallet)} isMe={sameAddr(c.wallet, account)} />
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
