// Display status, derived from the contract status and the current time.
import { S } from "./contract";

export const CHIPS = {
  upcoming: { label: "Upcoming", bg: "#DCEBFA", fg: "#1F4E79" },
  progress: { label: "In progress", bg: "#FFE1CF", fg: "#8A3B12" },
  overdue: { label: "Overdue", bg: "#FCDDEB", fg: "#8C1D52" },
  completed: { label: "Completed", bg: "#FFE9B8", fg: "#6B4500" },
  paid: { label: "Paid", bg: "#CDEFDC", fg: "#14532D" },
  refunded: { label: "Refunded", bg: "#EFE9E6", fg: "#5A4038" },
  disputed: { label: "Disputed", bg: "#FDE0DD", fg: "#9B1C1C" },
  resolved: { label: "Resolved", bg: "#E9E0FB", fg: "#4F2F99" },
};

/** upcoming | progress | overdue | completed | paid | refunded | disputed | resolved */
export function displayStatus(b, now) {
  switch (b.status) {
    case S.Funded:
      if (now < b.startTime) return "upcoming";
      if (now < b.endTime) return "progress";
      return "overdue";
    case S.Completed:
      return "completed";
    case S.Released:
      return "paid";
    case S.Refunded:
      return "refunded";
    case S.Disputed:
      return "disputed";
    case S.Resolved:
      return "resolved";
    default:
      return "upcoming";
  }
}

/** Times that matter for a booking. */
export function timers(b, cfg) {
  return {
    graceEnds: b.endTime + cfg.gracePeriod,
    reviewEnds: b.completedAt ? b.completedAt + cfg.reviewPeriod : 0,
  };
}

/** Still held in escrow for this booking (Funded, Completed or Disputed). */
export const isHeld = (b) => b.status === S.Funded || b.status === S.Completed || b.status === S.Disputed;
