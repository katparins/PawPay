// A contract action button. When the action isn't allowed yet, the reason is shown under it.
import { ACTIONS } from "../lib/actions";

/** key: action key in ACTIONS; ok/reason from allowed(). */
export default function ActionButton({ actionKey, ok = true, reason, onClick, busy, label }) {
  const a = ACTIONS[actionKey];
  const cls = ok ? `btn btn-${a.style}` : "btn";
  return (
    <div className="action" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <button
        type="button"
        className={cls}
        disabled={!ok || busy}
        onClick={onClick}
        style={{ minHeight: 52, fontSize: 16 }}
      >
        {busy ? (
          <>
            <span className="spinner" />
            Waiting for wallet…
          </>
        ) : (
          label || a.label
        )}
      </button>
      {!ok && reason && <span style={{ fontSize: 13, fontWeight: 700, color: "var(--muted)" }}>{reason}</span>}
    </div>
  );
}
