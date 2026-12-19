// Transaction progress modal and the hook that drives it:
// 1 Confirm in your wallet → 2 Processing (hash + Etherscan) → 3 Confirmed → closes.
import { useCallback, useRef, useState } from "react";
import { useApp } from "../state/AppContext";
import { ACTIONS } from "../lib/actions";
import { friendly } from "../lib/errors";
import { txUrl, writeContract } from "../lib/contract";
import { short } from "../lib/format";
import { TxLink } from "./Bits";

function Step({ n, state, label, sub }) {
  // state: todo | current | done | rejected | failed
  const base = { background: "#F3E8E2", color: "#7E655B" };
  const styles = {
    todo: base,
    current:
      n === 2
        ? { border: "3px solid #1C1A1A", borderRightColor: "transparent", animation: "spin 1s linear infinite", background: "#FFD86B" }
        : { background: "#FFD86B", color: "#1C1A1A" },
    done: { background: "#1E9A57", color: "#fff" },
    rejected: { background: "#ECE7E4", color: "#5A4E48" },
    failed: { background: "#C9302C", color: "#fff" },
  };
  const mark = { done: "✓", rejected: "✕", failed: "!", current: n === 2 ? "" : String(n), todo: String(n) }[state];
  return (
    <li style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
      <span className="txdot" style={styles[state]}>
        {mark}
      </span>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, paddingTop: 3 }}>
        <span style={{ fontWeight: 800, color: state === "todo" ? "#7E655B" : "#1C1A1A" }}>{label}</span>
        {sub && <span style={{ fontSize: 13, color: "var(--muted-2)" }}>{sub}</span>}
      </div>
    </li>
  );
}

export function TxModal({ tx, onClose, onRetry }) {
  if (!tx) return null;
  const a = ACTIONS[tx.key];
  const { step, hash, error } = tx; // step: 1 | 2 | 3 | "rejected" | "failed"
  const s1 = step === 1 ? "current" : step === "rejected" ? "rejected" : step === "failed" && !hash ? "failed" : "done";
  const s2 = step === 2 ? "current" : step === 3 ? "done" : step === "failed" && hash ? "failed" : "todo";
  const s3 = step === 3 ? "done" : "todo";
  return (
    <div className="overlay">
      <div role="dialog" aria-modal="true" aria-labelledby="tx-h" className="card dialog" style={{ gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <h2 id="tx-h" style={{ fontSize: 24 }}>
            {tx.label || a.label}
          </h2>
          <code>{a.fn}()</code>
        </div>
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
          <Step
            n={1}
            state={s1}
            label={step === "rejected" ? "Cancelled in wallet" : s1 === "done" ? "Confirmed in wallet" : "Confirm in your wallet"}
            sub={step === 1 ? `MetaMask: ${tx.label || a.label}` : ""}
          />
          <Step
            n={2}
            state={s2}
            label={step === "failed" && hash ? "Transaction failed" : step === 3 ? "Processed" : "Processing"}
            sub={step === 2 ? "Waiting for the network…" : ""}
          />
          <Step n={3} state={s3} label={step === 3 ? "Done · Confirmed" : "Done"} />
        </ol>

        {step === 1 && (
          <div style={{ padding: 12, borderRadius: 16, background: "#FFF4E5", fontSize: 14, color: "#6B4500", fontWeight: 600 }}>
            MetaMask is open. Approve the transaction there.
          </div>
        )}
        {(step === 2 || step === 3 || (step === "failed" && hash)) && hash && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14 }}>
            <span className="mono">Tx {short(hash)}</span>
            <TxLink url={txUrl(hash)} />
          </div>
        )}
        {step === "rejected" && (
          <>
            <div role="alert" className="alert">
              You rejected the MetaMask request. Nothing was sent and no money moved.
            </div>
            <div className="dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Close
              </button>
              <button type="button" className="btn btn-primary" onClick={onRetry}>
                Try again
              </button>
            </div>
          </>
        )}
        {step === "failed" && (
          <>
            <div role="alert" className="alert">
              {error}
            </div>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>
              {hash ? "No money moved. Only the network fee was used." : "No money moved."}
            </span>
            <div className="dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Close
              </button>
              <button type="button" className="btn btn-primary" onClick={onRetry}>
                Try again
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * useTx(): run(key, send, { label, before, after }) where send(contract) returns a
 * transaction. before() runs right before the wallet opens (balance snapshot) and
 * after(receipt) runs once it's mined.
 */
export function useTx() {
  const { walletProvider, refresh } = useApp();
  const [tx, setTx] = useState(null);
  const last = useRef(null);

  const run = useCallback(
    async (key, send, opts = {}) => {
      last.current = { key, send, opts };
      setTx({ key, label: opts.label, step: 1 });
      let hash = null;
      try {
        await opts.before?.();
        const signer = await walletProvider.getSigner();
        const c = writeContract(signer);
        const sent = await send(c);
        hash = sent.hash;
        setTx({ key, label: opts.label, step: 2, hash });
        const receipt = await sent.wait();
        if (receipt.status !== 1) throw new Error("Transaction reverted");
        setTx({ key, label: opts.label, step: 3, hash });
        await refresh();
        await opts.after?.(receipt);
        setTimeout(() => setTx((t) => (t && t.hash === hash ? null : t)), 1100);
        return receipt;
      } catch (err) {
        console.error(err);
        const f = friendly(err, ACTIONS[key].fn);
        setTx({ key, label: opts.label, step: f.rejected ? "rejected" : "failed", hash, error: f.message });
        return null;
      }
    },
    [walletProvider, refresh]
  );

  const modal = (
    <TxModal
      tx={tx}
      onClose={() => setTx(null)}
      onRetry={() => last.current && run(last.current.key, last.current.send, last.current.opts)}
    />
  );
  return { run, modal, busy: !!tx && (tx.step === 1 || tx.step === 2) };
}
