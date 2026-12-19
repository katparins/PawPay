import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useApp, useNow, useResolutions } from "../state/AppContext";
import { mine, useParty } from "../state/hooks";
import { S } from "../lib/contract";
import { eth, short } from "../lib/format";
import { displayStatus } from "../lib/status";
import { cardFor } from "../lib/actions";
import TopBar from "../components/TopBar";
import BookingCard from "../components/BookingCard";
import { EmptyState, SkeletonCards } from "../components/Bits";
import Icon, { PawMark } from "../components/Icon";

const EMPTY_TEXT = { upcoming: "No upcoming bookings", progress: "No bookings in progress", review: "Nothing ready to pay", disputed: "No disputes", past: "No past bookings yet" };

const TABS = [
  ["upcoming", "Upcoming"],
  ["progress", "In progress"],
  ["review", "Ready to pay"],
  ["disputed", "Disputed"],
  ["past", "Past"],
];

export default function OwnerDashboard() {
  const { account, bookings, balance, cfg, events, nameOf } = useApp();
  const now = useNow();
  const resolutions = useResolutions();
  const party = useParty();
  const [tab, setTab] = useState(null);
  // Every visit (including clicking the logo while already here) starts on Upcoming.
  const { key: visit } = useLocation();
  useEffect(() => setTab(null), [visit]);

  const list = useMemo(() => mine(bookings, account, "owner"), [bookings, account]);
  const loading = bookings === null || !cfg;

  const cards = useMemo(() => {
    if (!cfg) return [];
    return list
      .map((b) => {
        const status = displayStatus(b, now);
        const names = { owner: "you", sitter: nameOf(b.sitter) };
        const card = cardFor(b, { now, cfg, viewer: "owner", names, resolution: resolutions.get(b.id) });
        return { b, status, card };
      })
      .sort((x, y) => y.b.id - x.b.id);
  }, [list, now, cfg, resolutions, nameOf]);

  const counts = Object.fromEntries(TABS.map(([k]) => [k, cards.filter((c) => c.card.tab === k).length]));
  const current = tab || "upcoming";
  const shown = cards.filter((c) => c.card.tab === current);

  // Summary numbers
  const heldList = list.filter((b) => b.status === S.Funded || b.status === S.Completed);
  const held = heldList.reduce((s, b) => s + b.amount, 0n);
  const myIds = new Set(list.map((b) => b.id));
  let paid = 0n;
  const paidIds = new Set();
  for (const e of events) {
    if (e.name === "PaymentReleased" && myIds.has(e.bookingId)) {
      paid += BigInt(e.args.amount);
      paidIds.add(e.bookingId);
    }
  }
  for (const [id, r] of resolutions) {
    if (myIds.has(id) && r.toSitter > 0n) {
      paid += r.toSitter;
      paidIds.add(id);
    }
  }
  const active = list.filter((b) => b.status === S.Funded || b.status === S.Completed || b.status === S.Disputed).length;
  const review = list.filter((b) => b.status === S.Completed).length;

  return (
    <div className="page">
      <TopBar viewAs="owner" />
      <main className="main" style={{ gap: 28 }}>
        <div className="head-row">
          <h1 className="h-page">My bookings</h1>
          <Link to="/owner/caregivers" className="btn btn-primary" style={{ minHeight: 54, fontSize: 17 }}>
            <Icon name="plus" size={18} sw={2.6} />
            Book a caregiver
          </Link>
        </div>

        <section aria-label="Summary" className="dash-cards" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
          <div className="card sum-card">
            <span className="sum-label">My wallet</span>
            <span className="big-num">
              {balance === null ? "—" : eth(balance)} <small>ETH</small>
            </span>
            <span className="mono" style={{ fontSize: 13, color: "var(--muted-2)" }}>
              {short(account)}
            </span>
          </div>
          <div className="card card-amber sum-card">
            <span className="sum-label" style={{ color: "#6B4500", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Icon name="lock" size={16} sw={2.4} />
              Held in escrow
            </span>
            <span className="big-num">
              {eth(held)} <small>ETH</small>
            </span>
            <span style={{ fontSize: 13, color: "#6B4500" }}>
              For {heldList.length} of your booking{heldList.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="card sum-card">
            <span className="sum-label">Paid to caregivers</span>
            <span className="big-num">
              {eth(paid)} <small>ETH</small>
            </span>
            <span style={{ fontSize: 13, color: "var(--muted-2)" }}>
              {paidIds.size ? `For ${paidIds.size} completed booking${paidIds.size === 1 ? "" : "s"}` : "No payments yet"}
            </span>
          </div>
          <div className="card sum-card">
            <span className="sum-label">Active bookings</span>
            <span className="big-num">{active}</span>
            <span style={{ fontSize: 13, color: review ? "#A3242C" : "var(--muted-2)", fontWeight: review ? 700 : 400 }}>
              {review ? `${review} ready to pay` : "Nothing to pay yet"}
            </span>
          </div>
        </section>

        <section aria-label="Bookings" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div role="tablist" aria-label="Booking status" className="tabs">
            {TABS.map(([k, l]) => (
              <button key={k} type="button" role="tab" className="tab" aria-selected={k === current} onClick={() => setTab(k)}>
                {l}
                {k === "review" && counts[k] > 0 ? (
                  <span className="tab-dot" aria-label={`${counts[k]} need attention`}>
                    {counts[k]}
                  </span>
                ) : (
                  <span className="tab-count">{counts[k]}</span>
                )}
              </button>
            ))}
          </div>

          {loading ? (
            <SkeletonCards text="Reading your bookings from the blockchain…" />
          ) : list.length === 0 ? (
            <EmptyState title="No bookings yet" text="Find a caregiver near you and pay safely into escrow." h={2}>
              <Link to="/owner/caregivers" className="btn btn-primary">
                Find a caregiver
              </Link>
            </EmptyState>
          ) : shown.length === 0 ? (
            <div className="card" style={{ padding: 32, display: "flex", flexDirection: "column", alignItems: "center", gap: 12, color: "var(--muted)" }}>
              <span aria-hidden="true" className="blobby" style={{ width: 64, height: 64, background: "#FFE3D3", display: "grid", placeItems: "center" }}>
                <PawMark size={28} color="#1C1A1A" />
              </span>
              {EMPTY_TEXT[current]}
            </div>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 14 }}>
              {shown.map(({ b, status, card }) => (
                <BookingCard key={b.id} b={b} status={status} card={card} other={party(b.sitter)} viewer="owner" />
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
