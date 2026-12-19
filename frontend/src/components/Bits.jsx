// Small shared pieces: avatar, status chip, money parts, off-chain tag, skeletons,
// empty states and the toast.
import { CHIPS } from "../lib/status";
import { initials } from "../lib/format";
import { colorFor } from "../lib/offchain";
import { useApp } from "../state/AppContext";
import Icon, { PawMark } from "./Icon";

export function Avatar({ name, wallet, color, photo, size = 56, blob = false, font }) {
  const [bg, fg] = colorFor(wallet, color);
  const style = {
    width: size,
    height: size,
    flex: "none",
    borderRadius: blob ? "46% 54% 42% 58% / 55% 45% 55% 45%" : "50%",
    display: "grid",
    placeItems: "center",
    fontWeight: blob ? 600 : 800,
    fontFamily: blob ? "Fredoka, sans-serif" : undefined,
    fontSize: font || (blob ? Math.round(size * 0.37) : Math.round(size * 0.3)),
    background: bg,
    color: fg,
    overflow: "hidden",
  };
  if (photo) {
    return (
      <span aria-hidden="true" style={style}>
        <img src={photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </span>
    );
  }
  return (
    <span aria-hidden="true" style={style}>
      {initials(name)}
    </span>
  );
}

export function StatusChip({ status, large }) {
  const c = CHIPS[status] || CHIPS.upcoming;
  return (
    <span className={`chip${large ? " chip-lg" : ""}`} style={{ background: c.bg, color: c.fg }}>
      <span className="chip-dot" aria-hidden="true" />
      {c.label}
    </span>
  );
}

export function Money({ parts, gap }) {
  return (
    <span className="money" style={gap ? { gap } : undefined}>
      {parts.map((m, i) => (
        <span key={i} className={m.kind === "out" ? "m-out" : m.kind === "in" ? "m-in" : "m-neu"}>
          {m.t}
        </span>
      ))}
    </span>
  );
}

export function SkeletonCards({ count = 2, text = "Reading from the blockchain…" }) {
  return (
    <div aria-label={text} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card" style={{ padding: 22, display: "flex", alignItems: "center", gap: 18 }}>
          <span className="sk" style={{ width: 56, height: 56, borderRadius: "50%" }} />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
            <span className="sk" style={{ width: `${40 - i * 5}%`, height: 18 }} />
            <span className="sk" style={{ width: `${65 - i * 10}%`, height: 14 }} />
          </div>
          <span className="sk" style={{ width: 140, height: 46, borderRadius: 999 }} />
        </div>
      ))}
      <span style={{ fontSize: 14, color: "var(--muted-2)" }}>{text}</span>
    </div>
  );
}

export function EmptyState({ icon = "paw", tint = "#FFE3D3", color = "#1C1A1A", title, text, children, h = 1 }) {
  const H = h === 1 ? "h1" : "h2";
  return (
    <div className="card" style={{ padding: 48, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 12 }}>
      <span aria-hidden="true" className="blobby" style={{ width: 80, height: 80, background: tint, color, display: "grid", placeItems: "center" }}>
        {icon === "paw" ? <PawMark size={36} color={color} /> : <Icon name={icon} size={36} sw={2} />}
      </span>
      <H style={{ fontSize: h === 1 ? 32 : 28 }}>{title}</H>
      {text && <p style={{ margin: 0, color: "var(--muted)", maxWidth: 460 }}>{text}</p>}
      {children && <div style={{ marginTop: 6, display: "flex", gap: 10 }}>{children}</div>}
    </div>
  );
}

export function Toast() {
  const { toastMsg } = useApp();
  if (!toastMsg) return null;
  return (
    <div role="status" className="toast">
      <Icon name="check" size={18} sw={3} />
      {toastMsg}
    </div>
  );
}

/** Link to the block explorer, or the shortened hash on a local chain. */
export function TxLink({ url, hash, children = "View on Etherscan" }) {
  if (url)
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700 }}>
        {children}
      </a>
    );
  if (hash) return <span className="mono" style={{ fontSize: 12, color: "var(--muted-2)" }} title={hash}>{hash.slice(0, 10)}…</span>;
  return null;
}
