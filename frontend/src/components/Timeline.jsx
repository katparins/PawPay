// Booked → In progress → Completed → Paid, with the alternate endings.
import { displayStatus } from "../lib/status";
import { fmtDateTime, fmtTime } from "../lib/format";
import { timelineSub } from "../lib/actions";

const END = {
  paid: { label: "Paid", dot: "#1E9A57", text: "#17603A", mark: "✓" },
  refunded: { label: "Refunded", dot: "#6E625C", text: "#5A4E48", mark: "✓" },
  disputed: { label: "Disputed", dot: "#C9302C", text: "#A3242C", mark: "!" },
  resolved: { label: "Resolved", dot: "#6B47C2", text: "#4F2F99", mark: "✓" },
};

/** c = { now, cfg, viewer, resolution, createdAt, finalAt } */
export default function Timeline({ b, c }) {
  const st = displayStatus(b, c.now);
  const terminal = ["paid", "refunded", "disputed", "resolved"].includes(st);
  const end = END[st] || END.paid;
  const sub = timelineSub(b, c);

  const startedBy = c.finalAt ?? c.now;
  const reached = [
    true,
    st === "progress" || st === "overdue" || st === "completed" || st === "disputed" || st === "resolved" || st === "paid" || (st === "refunded" && startedBy >= b.startTime),
    b.completedAt > 0,
    terminal,
  ];
  const current = { upcoming: 0, progress: 1, overdue: 1, completed: 2 }[st] ?? 3;

  const labels = ["Booked", st === "overdue" ? "Overdue" : "In progress", "Completed", end.label];
  const times = [
    c.createdAt ? fmtDateTime(c.createdAt) : "",
    reached[1] ? fmtDateTime(b.startTime) : "",
    b.completedAt ? `Marked at ${fmtTime(b.completedAt)}` : "",
    "",
  ];

  return (
    <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
      {labels.map((label, i) => {
        const isEnd = i === 3 && terminal;
        const isCur = !terminal && i === current;
        const done = !isCur && (i < current ? reached[i] : isEnd);
        const skipped = terminal && i > 0 && i < 3 && !reached[i];
        const overdue = st === "overdue" && i === 1;
        const dotStyle = isEnd
          ? { background: end.dot, color: "#fff" }
          : done
          ? { background: "#1C1A1A", color: "#fff" }
          : isCur
          ? { background: overdue ? "#FCDDEB" : "#FFD86B", color: overdue ? "#8C1D52" : "#1C1A1A", boxShadow: `0 0 0 4px ${overdue ? "#FDEEF5" : "#FFF0C2"}` }
          : { background: "#F3E8E2", color: "#7E655B" };
        const lineDone = i < 3 && (i < current || terminal) && reached[i + 1];
        const labelColor = isEnd ? end.text : done || isCur ? (overdue ? "#8C1D52" : "#1C1A1A") : skipped ? "#9C857B" : "#7E655B";
        return (
          <li key={i} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <span
                style={{
                  width: 34,
                  height: 34,
                  flex: "none",
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  fontSize: 15,
                  fontWeight: 800,
                  ...dotStyle,
                }}
              >
                {isEnd ? end.mark : done ? "✓" : overdue ? "!" : i + 1}
              </span>
              {i < 3 && (
                <span aria-hidden="true" style={{ flex: 1, height: 4, margin: "0 8px", borderRadius: 4, background: lineDone ? "#1C1A1A" : "#F0DDD5" }} />
              )}
            </div>
            <span style={{ fontWeight: 800, color: labelColor, textDecoration: skipped ? "line-through" : "none" }}>{label}</span>
            {(isCur || isEnd) && sub && (
              <span style={{ fontSize: 13, fontWeight: 700, color: isEnd ? end.text : overdue ? "#8C1D52" : "#6B4500" }}>{sub}</span>
            )}
            {!isCur && !isEnd && done && times[i] && <span style={{ fontSize: 13, color: "var(--muted)" }}>{times[i]}</span>}
          </li>
        );
      })}
    </ol>
  );
}
