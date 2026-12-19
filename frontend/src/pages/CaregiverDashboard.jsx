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

const EMPTY_TEXT = { upcoming: "No upcoming jobs", active: "No jobs in progress", awaiting: "Nothing awaiting payment", disputed: "No disputes", past: "No past jobs yet" };

const TABS = [
  ["upcoming", "Upcoming"],
  ["active", "In progress"],
  ["awaiting", "Awaiting payment"],
  ["disputed", "Disputed"],
  ["past", "Past"],
];

export default function CaregiverDashboard() {
  const { account, bookings, balance, cfg, events, nameOf, profileOf, caregivers } = useApp();
  const now = useNow();
  const resolutions = useResolutions();
  const party = useParty();
  const [tab, setTab] = useState(null);
  // Every visit (including clicking the logo while already here) starts on Upcoming.
  const { key: visit } = useLocation();
  useEffect(() => setTab(null), [visit]);
  const profile = profileOf(account);

  const list = useMemo(() => mine(bookings, account, "sitter"), [bookings, account]);
  const loading = bookings === null || !cfg;

  const cards = useMemo(() => {
    if (!cfg) return [];
    return list
      .map((b) => {
        const status = displayStatus(b, now);
        const names = { owner: nameOf(b.owner), sitter: "you" };
        const card = cardFor(b, { now, cfg, viewer: "sitter", names, resolution: resolutions.get(b.id) });
        return { b, status, card };
      })
      .sort((x, y) => y.b.id - x.b.id);
  }, [list, now, cfg, resolutions, nameOf]);

  const counts = Object.fromEntries(TABS.map(([k]) => [k, cards.filter((c) => c.card.tab === k).length]));
  const current = tab || "upcoming";
  const shown = cards.filter((c) => c.card.tab === current);

  const waitingList = list.filter((b) => b.status === S.Funded || b.status === S.Completed);
  const waiting = waitingList.reduce((s, b) => s + b.amount, 0n);
  const myIds = new Set(list.map((b) => b.id));
  let earned = 0n;
  let jobs = 0;
  for (const e of events) {
    if (e.name === "PaymentReleased" && myIds.has(e.bookingId)) {
      earned += BigInt(e.args.amount);
      jobs++;
    }
  }
  for (const [id, r] of resolutions) {
    if (myIds.has(id)) {
      earned += r.toSitter;
      jobs++;
    }
  }

  if (!profile) {
    return (
      <div className="page">
        <TopBar viewAs="caregiver" />
        <main className="main">
          {caregivers.length === 0 && bookings === null ? (
            <SkeletonCards count={1} />
          ) : (
            <div style={{ marginTop: 24 }}>
              <EmptyState icon="heartFill" tint="#BDEBD3" color="#14532D" title="You’re not set up as a caregiver yet" text="Create a caregiver profile so owners can find you and book you.">
                <Link to="/caregiver/profile" className="btn btn-primary">
                  Create caregiver profile
                </Link>
              </EmptyState>
            </div>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="page">
      <TopBar viewAs="caregiver" />
      <main className="main" style={{ gap: 28 }}>
        <div className="head-row">
          <h1 className="h-page">My jobs</h1>
          <Link to="/caregiver/profile" className="btn btn-ghost">
            <Icon name="pencil" size={18} sw={2.2} />
            Edit profile
          </Link>
        </div>

        <section aria-label="Summary" className="dash-cards" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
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
              Waiting in escrow
            </span>
            <span className="big-num">
              {eth(waiting)} <small>ETH</small>
            </span>
            <span style={{ fontSize: 13, color: "#6B4500" }}>
              {waitingList.length ? `For ${waitingList.length} job${waitingList.length === 1 ? "" : "s"}, paid when confirmed` : "No jobs waiting"}
            </span>
          </div>
          <div className="card sum-card">
            <span className="sum-label">Total earned</span>
            <span className="big-num" style={{ color: "var(--in)" }}>
              +{eth(earned)} <small>ETH</small>
            </span>
            <span style={{ fontSize: 13, color: "var(--muted-2)" }}>
              From {jobs} completed job{jobs === 1 ? "" : "s"}
            </span>
          </div>
        </section>

        <section aria-label="Jobs" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div role="tablist" aria-label="Job status" className="tabs">
            {TABS.map(([k, l]) => (
              <button key={k} type="button" role="tab" className="tab" aria-selected={k === current} onClick={() => setTab(k)}>
                {l}
                {(k === "awaiting" || k === "active") && counts[k] > 0 ? (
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
            <SkeletonCards count={1} text="Reading your jobs from the blockchain…" />
          ) : list.length === 0 ? (
            <EmptyState icon="heartFill" tint="#BDEBD3" color="#14532D" title="No jobs yet" text="Owners will find you in the caregiver directory." h={2}>
              <Link to="/caregiver/profile" className="btn btn-ghost">
                Check my profile
              </Link>
            </EmptyState>
          ) : shown.length === 0 ? (
            <div className="card" style={{ padding: 32, display: "flex", flexDirection: "column", alignItems: "center", gap: 12, color: "var(--muted)" }}>
              <span aria-hidden="true" className="blobby" style={{ width: 64, height: 64, background: "#CDEFDC", display: "grid", placeItems: "center" }}>
                <PawMark size={28} color="#1C1A1A" />
              </span>
              {EMPTY_TEXT[current]}
            </div>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 14 }}>
              {shown.map(({ b, status, card }) => (
                <BookingCard key={b.id} b={b} status={status} card={card} other={party(b.owner)} viewer="sitter" />
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
