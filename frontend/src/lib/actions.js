// ONE table of every contract action. Buttons, on-chain previews, confirm dialogs,
// toasts and the activity log all read from here so they never disagree.
import { S } from "./contract";
import { eth, minus, countdown, fmtTime, fmtDate } from "./format";
import { displayStatus, timers, CHIPS } from "./status";

// ---- money parts -----------------------------------------------------------
// A part is { t, kind } where kind is "out" (red, −), "in" (green, +) or "neu".
const unitOf = (o) => (o?.unit ? " ETH" : "");
export const out = (who, wei, o) => ({ t: `${who} ${minus(eth(wei))}${unitOf(o)}`, kind: "out" });
export const inn = (who, wei, o, arrow = true) => ({ t: `${arrow ? "→ " : ""}${who} +${eth(wei)}${unitOf(o)}`, kind: "in" });
export const neu = (t) => ({ t, kind: "neu" });

const ownerWord = (o) => (o?.viewer === "owner" ? "You" : "Owner");
const sitterWord = (o) => (o?.viewer === "sitter" ? "You" : "Caregiver");

/** Caregiver share of a dispute in percent, from the DisputeResolved amounts. */
export const sharePct = (toSitter, amount) => (amount > 0n ? Number((BigInt(toSitter) * 100n) / BigInt(amount)) : 0);

export const ACTIONS = {
  createBooking: {
    fn: "createBooking",
    label: "Book & pay",
    caller: "owner",
    style: "primary",
    to: "upcoming",
    what: "Booking created",
    toast: "Booked. Your payment is held in escrow",
    money: (b, o) => [out(o?.viewer === "owner" && !o?.log ? "My wallet" : "Owner", b.amount, o), inn("Escrow", b.amount, o)],
  },

  cancelBooking: {
    fn: "cancelBooking",
    label: "Cancel booking",
    caller: "owner",
    style: "ghost",
    to: "refunded",
    what: "Booking cancelled",
    toast: "Booking cancelled. You got your money back",
    money: (b, o) => [out("Escrow", b.amount, o), inn(ownerWord(o), b.amount, o)],
    allowed: (b, c) => {
      if (b.status !== S.Funded) return no("This booking has already moved on.");
      if (c.now >= b.startTime) return no("The job has started, so it can’t be cancelled.");
      return yes();
    },
    confirm: {
      title: "Cancel this booking?",
      text: (b, n) => `${n.sitter} won’t care for ${b.petName}, and you get the full ${eth(b.amount)} ETH back.`,
    },
  },

  cancelJob: {
    fn: "cancelJob",
    label: "Cancel job",
    caller: "sitter",
    style: "warn",
    to: "refunded",
    what: "Caregiver cancelled the job",
    toast: "Job cancelled. The owner was refunded",
    money: (b, o) => [out("Escrow", b.amount, o), inn(ownerWord(o), b.amount, o)],
    allowed: (b) => (b.status === S.Funded ? yes() : no("This booking has already moved on.")),
    confirm: {
      title: "Cancel this job?",
      text: (b, n) => `${n.owner} gets the full ${eth(b.amount)} ETH back and the booking ends.`,
    },
  },

  markCompleted: {
    fn: "markCompleted",
    label: "Mark care completed",
    caller: "sitter",
    style: "primary",
    to: "completed",
    what: "Care marked complete",
    toast: (n) => `Marked complete. ${n.owner} can now review`,
    money: (b, o) => [neu(o?.log ? "No money moved" : "No money moves yet")],
    allowed: (b, c) => {
      if (b.status !== S.Funded) return no("This booking has already moved on.");
      const t = timers(b, c.cfg);
      if (c.now < b.startTime) return no(`Available when the job starts at ${fmtTime(b.startTime)}`);
      if (c.now >= t.graceEnds) return no("The completion window has closed.");
      return yes();
    },
  },

  confirmAndRelease: {
    fn: "confirmAndRelease",
    label: "Confirm & pay caregiver",
    caller: "owner",
    style: "primary",
    to: "paid",
    what: "Payment released",
    toast: "Payment released",
    money: (b, o) => [out("Escrow", b.amount, o), inn(sitterWord(o), b.amount, o)],
    allowed: (b) => (b.status === S.Completed ? yes() : no("The caregiver hasn’t marked the job complete yet.")),
  },

  claimPayment: {
    fn: "claimPayment",
    label: "Claim payment",
    caller: "sitter",
    style: "primary",
    to: "paid",
    what: "Payment claimed",
    toast: "Payment received",
    money: (b, o) => [out("Escrow", b.amount, o), inn(sitterWord(o), b.amount, o)],
    allowed: (b, c) => {
      if (b.status !== S.Completed) return no("This booking isn’t waiting for payment.");
      const t = timers(b, c.cfg);
      if (c.now < t.reviewEnds) return no(`Available after ${fmtTime(t.reviewEnds)}, when the owner’s review period ends`);
      return yes();
    },
  },

  claimRefund: {
    fn: "claimRefund",
    label: "Claim refund",
    caller: "owner",
    style: "primary",
    to: "refunded",
    what: "Refund claimed",
    toast: "Refund received",
    money: (b, o) => [out("Escrow", b.amount, o), inn(ownerWord(o), b.amount, o)],
    allowed: (b, c) => {
      if (b.status !== S.Funded) return no("This booking has already moved on.");
      const t = timers(b, c.cfg);
      if (c.now < t.graceEnds) return no(`Available after ${fmtTime(t.graceEnds)}`);
      return yes();
    },
  },

  raiseDispute: {
    fn: "raiseDispute",
    label: "Report a problem",
    caller: "participant",
    style: "warn",
    to: "disputed",
    what: "Problem reported",
    toast: "Problem reported. Money is frozen until the arbiter decides",
    money: (b, o) => [neu(o?.log ? `Escrow frozen ${eth(b.amount)}` : "No money moves · escrow frozen")],
    allowed: (b, c) => {
      const t = timers(b, c.cfg);
      if (b.status === S.Funded) return c.now >= b.startTime ? yes() : no("Available once the job starts.");
      if (b.status === S.Completed) return c.now < t.reviewEnds ? yes() : no("The review period is over.");
      return no("This booking can’t be disputed now.");
    },
    confirm: {
      title: "Report a problem?",
      text: (b) => `The ${eth(b.amount)} ETH stays frozen in escrow until the arbiter decides how to split it.`,
      reason: true,
    },
  },

  resolveDispute: {
    fn: "resolveDispute",
    label: "Resolve dispute",
    caller: "arbiter",
    style: "primary",
    to: "resolved",
    what: (x) => (x?.pct !== undefined ? `Dispute resolved ${x.pct} / ${100 - x.pct}` : "Dispute resolved"),
    toast: "Dispute resolved. Both wallets were paid",
    money: (b, o) => {
      const toSitter = o?.toSitter ?? 0n;
      const toOwner = o?.toOwner ?? b.amount - toSitter;
      return [out("Escrow", b.amount, o), inn(sitterWord(o), toSitter, o), inn(ownerWord(o), toOwner, o, false)];
    },
    allowed: (b) => (b.status === S.Disputed ? yes() : no("This booking isn’t disputed.")),
    confirm: {
      title: "Resolve this dispute?",
      text: () => "The decision is final. The contract pays both sides at once and the booking is closed.",
    },
  },
};

function yes() {
  return { ok: true, reason: "" };
}
function no(reason) {
  return { ok: false, reason };
}

export const labelOf = (key, x) => {
  const v = ACTIONS[key].what;
  return typeof v === "function" ? v(x) : v;
};
export const toastOf = (key, names) => {
  const v = ACTIONS[key].toast;
  return typeof v === "function" ? v(names) : v;
};

/** Status label an action moves the booking to. */
export const toLabel = (key) => CHIPS[ACTIONS[key].to].label;

/**
 * What the booking detail shows for a viewer right now.
 * c = { now, cfg, viewer: "owner" | "sitter" | null, names: { owner, sitter }, finalAt, resolution }
 * Returns { info, countdown, actions: [{ key, ok, reason }], summary }
 */
export function planFor(b, c) {
  const st = displayStatus(b, c.now);
  const t = timers(b, c.cfg);
  const act = (key) => ({ key, ...(ACTIONS[key].allowed ? ACTIONS[key].allowed(b, c) : yes()) });
  const amt = eth(b.amount);
  const on = c.finalAt ? ` on ${fmtDate(c.finalAt)}` : "";
  const res = c.resolution;
  const pct = res ? sharePct(res.toSitter, b.amount) : 0;
  const p = { info: "", countdown: "", actions: [], summary: "" };

  if (c.viewer === "owner") {
    if (st === "upcoming") {
      p.actions = [act("cancelBooking")];
      p.countdown = `Starts in ${countdown(b.startTime - c.now)} · free cancellation until then`;
    } else if (st === "progress") {
      p.info = "Waiting for the caregiver to finish.";
      p.actions = [act("raiseDispute")];
      p.countdown = `Ends in ${countdown(b.endTime - c.now)}`;
    } else if (st === "overdue") {
      p.info = `The job ended without ${c.names.sitter} marking it complete.`;
      p.actions = [act("claimRefund")];
      if (c.now < t.graceEnds) p.countdown = `Refund available in ${countdown(t.graceEnds - c.now)}`;
    } else if (st === "completed") {
      if (c.now < t.reviewEnds) {
        p.actions = [act("confirmAndRelease"), act("raiseDispute")];
        p.countdown = `Auto-pays caregiver in ${countdown(t.reviewEnds - c.now)}`;
      } else {
        p.info = "The review window is over. The caregiver can now claim payment.";
        p.actions = [act("confirmAndRelease")];
      }
    } else if (st === "disputed") {
      p.info = "Waiting for the arbiter to decide. Money is frozen in escrow.";
    } else if (st === "paid") {
      p.summary = `You paid ${amt} ETH to ${c.names.sitter}${on}`;
    } else if (st === "refunded") {
      p.summary = `You were refunded ${amt} ETH${on}`;
    } else if (st === "resolved" && res) {
      p.summary = `Arbiter split ${pct}% to ${c.names.sitter} (${eth(res.toSitter)} ETH) / ${100 - pct}% to you (${eth(res.toOwner)} ETH)`;
    }
  } else if (c.viewer === "sitter") {
    if (st === "upcoming") {
      p.info = `Job starts in ${countdown(b.startTime - c.now)}.`;
      p.actions = [act("cancelJob")];
    } else if (st === "progress") {
      p.actions = [act("markCompleted"), act("raiseDispute"), act("cancelJob")];
      p.countdown = `Ends in ${countdown(b.endTime - c.now)}`;
    } else if (st === "overdue") {
      if (c.now < t.graceEnds) {
        p.info = "The end time has passed. You can still mark the job complete.";
        p.actions = [act("markCompleted"), act("cancelJob")];
        p.countdown = `Completion window closes in ${countdown(t.graceEnds - c.now)}`;
      } else {
        p.info = "Completion window closed. The owner can claim a refund.";
      }
    } else if (st === "completed") {
      if (c.now < t.reviewEnds) {
        p.info = "Waiting for the owner to confirm.";
        p.actions = [act("raiseDispute")];
        p.countdown = `You can claim payment in ${countdown(t.reviewEnds - c.now)} if the owner doesn’t respond`;
      } else {
        p.actions = [act("claimPayment")];
      }
    } else if (st === "disputed") {
      p.info = "Waiting for the arbiter to decide. Money is frozen in escrow.";
    } else if (st === "paid") {
      p.summary = `You received ${amt} ETH${on}`;
    } else if (st === "refunded") {
      p.summary = `The booking ended. ${c.names.owner} was refunded ${amt} ETH${on}`;
    } else if (st === "resolved" && res) {
      p.summary = `You received ${eth(res.toSitter)} ETH (${pct}%)${on}`;
    }
  } else {
    // someone else: read-only
    if (st === "paid") p.summary = `${c.names.sitter} was paid ${amt} ETH${on}`;
    else if (st === "refunded") p.summary = `${c.names.owner} was refunded ${amt} ETH${on}`;
    else if (st === "resolved" && res) p.summary = `Arbiter split ${pct}% to the caregiver / ${100 - pct}% to the owner`;
    else if (st === "disputed") p.info = "Waiting for the arbiter to decide. Money is frozen in escrow.";
    else p.info = "You’re viewing this booking read-only. Only its owner and caregiver can act on it.";
  }
  return p;
}

/** Timeline sub-label under the current step. */
export function timelineSub(b, c) {
  const st = displayStatus(b, c.now);
  const t = timers(b, c.cfg);
  const res = c.resolution;
  switch (st) {
    case "upcoming":
      return `Starts in ${countdown(b.startTime - c.now)}`;
    case "progress":
      return `Ends in ${countdown(b.endTime - c.now)}`;
    case "overdue":
      return c.now < t.graceEnds ? `Overdue · window closes in ${countdown(t.graceEnds - c.now)}` : "Ended without completion";
    case "completed":
      return c.now < t.reviewEnds
        ? `${c.viewer === "sitter" ? "Auto-payment available" : "Auto-payment"} in ${countdown(t.reviewEnds - c.now)}`
        : "Review window over";
    case "disputed":
      return "Waiting for the arbiter";
    case "resolved":
      return res ? `${sharePct(res.toSitter, b.amount)}% caregiver / ${100 - sharePct(res.toSitter, b.amount)}% owner` : "Resolved";
    case "refunded":
      return "Full refund to owner";
    case "paid":
      return "Caregiver paid";
    default:
      return "";
  }
}

/**
 * Dashboard card for a booking.
 * Returns { tab, cta, main, note, tone: "urgent" | "good" | "", priceNote, price }
 */
export function cardFor(b, c) {
  const st = displayStatus(b, c.now);
  const t = timers(b, c.cfg);
  const res = c.resolution;
  const r = { tab: "", cta: "", main: false, note: "", tone: "", priceNote: "In escrow", price: `${eth(b.amount)} ETH` };
  if (c.viewer === "owner") {
    r.cta = "View booking";
    if (st === "upcoming") {
      r.tab = "upcoming";
      r.note = `Starts in ${countdown(b.startTime - c.now)} · free cancellation until then`;
    } else if (st === "progress") {
      r.tab = "progress";
      r.note = "Waiting for the caregiver to finish";
    } else if (st === "overdue") {
      r.tab = "progress";
      if (c.now >= t.graceEnds) {
        r.cta = "Claim refund";
        r.main = true;
        r.note = "The caregiver never finished. You can claim a refund.";
        r.tone = "urgent";
      } else {
        r.note = `Overdue · refund available in ${countdown(t.graceEnds - c.now)}`;
        r.tone = "urgent";
      }
    } else if (st === "completed") {
      r.tab = "review";
      r.cta = "Review & pay";
      r.main = true;
      r.tone = "urgent";
      r.note =
        c.now < t.reviewEnds
          ? `Auto-pays caregiver in ${countdown(t.reviewEnds - c.now)}`
          : "Review window over. The caregiver can claim payment.";
    } else if (st === "disputed") {
      r.tab = "disputed";
      r.cta = "View dispute";
      r.note = "Waiting for the arbiter";
      r.tone = "urgent";
      r.priceNote = "Frozen";
    } else {
      r.tab = "past";
      r.priceNote =
        st === "paid" ? `Paid to ${c.names.sitter.split(" ")[0]}` : st === "refunded" ? "Refunded to you" : res ? `Split ${sharePct(res.toSitter, b.amount)} / ${100 - sharePct(res.toSitter, b.amount)}` : "Resolved";
    }
  } else {
    r.cta = "View job";
    r.priceNote = "Waiting in escrow";
    if (st === "upcoming") {
      r.tab = "upcoming";
      r.note = `Starts in ${countdown(b.startTime - c.now)}`;
    } else if (st === "progress") {
      r.tab = "active";
      r.cta = "Mark completed";
      r.main = true;
      r.note = `Ends in ${countdown(b.endTime - c.now)}`;
    } else if (st === "overdue") {
      r.tab = "active";
      if (c.now < t.graceEnds) {
        r.cta = "Mark completed";
        r.main = true;
        r.note = `Overdue · completion window closes in ${countdown(t.graceEnds - c.now)}`;
        r.tone = "urgent";
      } else {
        r.note = "Completion window closed. The owner can claim a refund.";
      }
    } else if (st === "completed") {
      r.tab = "awaiting";
      if (c.now >= t.reviewEnds) {
        r.cta = "Claim payment";
        r.main = true;
        r.note = "Owner didn’t respond. You can claim now.";
        r.tone = "good";
      } else {
        r.note = `You can claim payment in ${countdown(t.reviewEnds - c.now)} if the owner doesn’t respond.`;
        r.tone = "amber";
      }
    } else if (st === "disputed") {
      r.tab = "disputed";
      r.cta = "View dispute";
      r.note = "Waiting for the arbiter";
      r.priceNote = "Frozen";
    } else {
      r.tab = "past";
      if (st === "paid") {
        r.price = `+${eth(b.amount)} ETH`;
        r.priceNote = "Paid to you";
      } else if (st === "refunded") {
        r.priceNote = "Refunded to the owner";
      } else {
        r.price = res ? `+${eth(res.toSitter)} ETH` : r.price;
        r.priceNote = res ? `My share (${sharePct(res.toSitter, b.amount)}%)` : "Resolved";
      }
    }
  }
  return r;
}
