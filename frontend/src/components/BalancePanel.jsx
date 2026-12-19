// My wallet + Escrow (this booking). Cards that just changed get a +/− badge for
// about 5 seconds; the sender's card shows the gas fee. A card with `share` shows an
// amount someone gets from a dispute split instead of a wallet balance.
import { eth, short, signedEth } from "../lib/format";
import { Avatar } from "./Bits";

export default function BalancePanel({ cards, avatars }) {
  return (
    <section aria-label="Wallet balances" style={{ display: "grid", gridTemplateColumns: `repeat(${cards.length}, minmax(0, 1fr))`, gap: 16 }}>
      {cards.map((w) => {
        const f = w.flash;
        const up = f !== null && f !== undefined && f > 0n;
        const down = f !== null && f !== undefined && f < 0n;
        const cls = up ? "bal-card bal-in" : down ? "bal-card bal-out" : w.escrow ? "bal-card card-amber" : "bal-card card";
        return (
          <div key={w.key} className={cls}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                {avatars && w.avatar && <Avatar {...w.avatar} size={40} />}
                <span style={{ fontWeight: 800 }}>{w.label}</span>
              </span>
              {(up || down) && <span className={`flash-badge ${up ? "flash-in" : "flash-out"}`}>{signedEth(f)}</span>}
            </div>
            <span className="mono" style={{ fontSize: 13, color: "var(--muted-2)" }}>
              {short(w.addr)}
            </span>
            {w.share !== undefined ? (
              <span className="bal-num m-in">
                +{eth(w.share)} <small>ETH</small>
              </span>
            ) : w.bal === null || w.bal === undefined ? (
              <span className="sk" style={{ width: "70%", height: 34, margin: "2px 0" }} />
            ) : (
              <span className="bal-num">
                {eth(w.bal)} <small>ETH</small>
              </span>
            )}
            {w.extra && <span style={{ fontSize: 13, fontWeight: 700, color: w.escrow ? "#6B4500" : "var(--muted)" }}>{w.extra}</span>}
            {w.fee ? <span style={{ fontSize: 13, color: "var(--muted-2)" }}>Fee: {eth(w.fee, w.fee < 100_000_000_000_000n ? 6 : 4)} ETH</span> : null}
          </div>
        );
      })}
    </section>
  );
}
