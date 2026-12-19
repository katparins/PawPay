import { useEffect, useState } from "react";
import { Money } from "./Bits";

/** Title, one-sentence consequence, the money movement, "This can't be undone", Go back / Confirm. */
export default function ConfirmDialog({ title, text, money, reasonBox, confirmLabel = "Confirm", danger = true, onCancel, onConfirm }) {
  const [reason, setReason] = useState("");
  useEffect(() => {
    const h = (e) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onCancel]);
  return (
    <div className="overlay" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-labelledby="dlg-h" className="card dialog" onClick={(e) => e.stopPropagation()}>
        <h2 id="dlg-h" style={{ fontSize: 26 }}>
          {title}
        </h2>
        <p style={{ margin: 0, color: "var(--muted)" }}>{text}</p>
        <div className="dialog-money">
          <Money parts={money} />
        </div>
        {reasonBox && (
          <div className="field">
            <label htmlFor="reason" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span>What went wrong? <span className="required" aria-hidden="true">*</span></span>
            </label>
            <textarea
              id="reason"
              rows={3}
              maxLength={1000}
              value={reason}
              autoFocus
              placeholder="Tell the arbiter what happened."
              onChange={(e) => setReason(e.target.value)}
              style={{ minHeight: 90 }}
            />
            <span className="hint">The arbiter reads this before deciding. This can’t be undone.</span>
          </div>
        )}
        {!reasonBox && <span style={{ fontSize: 13, color: "var(--muted-2)" }}>This can’t be undone.</span>}
        <div className="dialog-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Go back
          </button>
          <button
            type="button"
            className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
            disabled={reasonBox && !reason.trim()}
            onClick={() => onConfirm(reason.trim())}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
