import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../state/AppContext";
import TopBar from "../components/TopBar";
import Icon, { PawMark } from "../components/Icon";

function Flow() {
  return (
    <>
      <ol aria-label="How the money moves" style={{ listStyle: "none", margin: "18px 0 0", padding: 0, display: "flex", alignItems: "stretch", justifyContent: "center", gap: 12 }}>
        <li className="step">
          <span aria-hidden="true" className="step-ico" style={{ background: "#F2B94B" }}>
            <PawMark size={20} color="#1C1A1A" />
          </span>
          <span style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
            <span style={{ fontFamily: "var(--head)", fontWeight: 600, fontSize: 17, lineHeight: 1.1, whiteSpace: "nowrap" }}>You book</span>
            <span className="mono" style={{ fontSize: 12, fontWeight: 600, padding: "2px 8px", borderRadius: 999, background: "#fff", color: "#B3261E" }}>−0.0250 ETH</span>
          </span>
        </li>
        <li aria-hidden="true" style={{ color: "#D9C2B8", display: "grid", placeItems: "center" }}>
          <Icon name="arrow" size={22} sw={2.6} />
        </li>
        <li className="step">
          <span aria-hidden="true" className="step-ico" style={{ background: "#1C1A1A", color: "#FFD86B" }}>
            <Icon name="lock" size={20} sw={2.4} />
          </span>
          <span style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
            <span style={{ fontFamily: "var(--head)", fontWeight: 600, fontSize: 17, lineHeight: 1.1, whiteSpace: "nowrap" }}>Escrow holds it</span>
            <span className="mono" style={{ fontSize: 12, fontWeight: 600, padding: "2px 8px", borderRadius: 999, background: "#fff", color: "#4A3000" }}>0.0250 ETH</span>
          </span>
        </li>
        <li aria-hidden="true" style={{ color: "#D9C2B8", display: "grid", placeItems: "center" }}>
          <Icon name="arrow" size={22} sw={2.6} />
        </li>
        <li className="step">
          <span aria-hidden="true" className="step-ico" style={{ background: "#BDEBD3", color: "#14532D" }}>
            <Icon name="heartFill" size={20} sw={2.4} />
          </span>
          <span style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
            <span style={{ fontFamily: "var(--head)", fontWeight: 600, fontSize: 17, lineHeight: 1.1, whiteSpace: "nowrap" }}>Caregiver is paid</span>
            <span className="mono" style={{ fontSize: 12, fontWeight: 600, padding: "2px 8px", borderRadius: 999, background: "#fff", color: "#17603A" }}>+0.0250 ETH</span>
          </span>
        </li>
      </ol>
      <p style={{ margin: "8px 0 0", fontSize: 14, color: "#7E655B" }}>Full refund if you cancel early · Disputes go to an arbiter</p>
    </>
  );
}

export default function Landing({ choose = false }) {
  const { hasMM, account, connect, saveMe } = useApp();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pick = async (role) => {
    await saveMe({ role });
    nav(role === "owner" ? "/owner" : "/caregiver/profile");
  };

  return (
    <div className="page" style={{ overflow: "hidden" }}>
      <span aria-hidden="true" className="blob blob-lavender" style={{ width: 150, height: 140, background: "#E9E0FB", left: 90, top: 150 }} />
      <span aria-hidden="true" className="blob blob-yellow" style={{ width: 240, height: 230, background: "#FCE3A2", right: 80, top: 70 }} />
      <span aria-hidden="true" className="blob blob-pink" style={{ width: 230, height: 215, background: "#FFC8D9", left: 50, bottom: 60 }} />
      <span aria-hidden="true" className="blob blob-mint" style={{ width: 170, height: 160, background: "#BDEBD3", right: 110, bottom: 120 }} />
      <TopBar minimal />
      <main style={{ flex: 1, position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 40px 48px" }}>
        <section style={{ width: "100%", maxWidth: 900, padding: "20px 56px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 22 }}>
          <h1 style={{ fontSize: 80, lineHeight: 1.02 }}>
            Pet care,
            <br />
            paid{" "}
            <span style={{ position: "relative", display: "inline-block" }}>
              safely.
              <svg aria-hidden="true" viewBox="0 0 300 24" preserveAspectRatio="none" style={{ position: "absolute", left: "2%", bottom: -16, width: "92%", height: 20 }}>
                <path d="M4 16 C 50 4, 90 4, 140 13 S 240 22, 296 8" fill="none" stroke="#F4A27A" strokeWidth="9" strokeLinecap="round" />
              </svg>
            </span>
          </h1>
          <p style={{ margin: "10px 0 0", fontSize: 21, color: "var(--muted)", maxWidth: 500 }}>
            The caregiver only gets paid once you confirm
            <br />
            your pet was cared for.
          </p>

          {!account && hasMM && (
            <>
              <p style={{ margin: "6px 0 -12px", fontSize: 14, fontWeight: 700, color: "#7E655B" }}>Sign in with your wallet</p>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await connect();
                  } catch (e) {
                    setError(e?.code === 4001 ? "Connection request cancelled in MetaMask." : "Couldn’t connect to MetaMask.");
                  } finally {
                    setBusy(false);
                  }
                }}
                style={{
                  marginTop: 6,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 10,
                  minHeight: 60,
                  padding: "0 34px",
                  border: 0,
                  borderRadius: 999,
                  background: "#1C1A1A",
                  color: "#fff",
                  font: "inherit",
                  fontWeight: 700,
                  fontSize: 18,
                  cursor: "pointer",
                  boxShadow: "0 4px 0 #F4A27A",
                }}
              >
                <Icon name="wallet" size={20} sw={2.2} />
                {busy ? "Opening MetaMask…" : "Connect MetaMask"}
              </button>
              {error && <span className="err">{error}</span>}
            </>
          )}

          {!hasMM && (
            <div role="alert" style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 14, padding: "10px 10px 10px 22px", borderRadius: 999, background: "#fff", boxShadow: "0 0 0 1.5px #F0DDD5, 0 5px 0 #F0DDD5" }}>
              <span style={{ fontWeight: 700 }}>You need MetaMask to use PawPay.</span>
              <a href="https://metamask.io/download/" target="_blank" rel="noopener noreferrer" className="btn btn-primary" style={{ minHeight: 44, boxShadow: "none" }}>
                Install MetaMask
              </a>
            </div>
          )}

          {account && choose && (
            <div style={{ width: "100%", maxWidth: 780, display: "flex", flexDirection: "column", gap: 16, marginTop: 28 }}>
              <h2 style={{ fontSize: 26 }}>How will you use PawPay?</h2>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 18 }}>
                <button type="button" className="role" onClick={() => pick("owner")}>
                  <span aria-hidden="true" className="blobby" style={{ width: 56, height: 56, flex: "none", background: "#F2B94B", display: "grid", placeItems: "center" }}>
                    <PawMark size={28} color="#1C1A1A" />
                  </span>
                  <span style={{ display: "flex", flexDirection: "column" }}>
                    <span style={{ fontFamily: "var(--head)", fontWeight: 600, fontSize: 24 }}>I’m a pet owner</span>
                    <span style={{ color: "var(--muted)", fontSize: 15 }}>Book care and pay safely.</span>
                  </span>
                </button>
                <button type="button" className="role" onClick={() => pick("caregiver")}>
                  <span aria-hidden="true" className="blobby" style={{ width: 56, height: 56, flex: "none", background: "#BDEBD3", color: "#14532D", display: "grid", placeItems: "center" }}>
                    <Icon name="heartFill" size={26} sw={2.2} />
                  </span>
                  <span style={{ display: "flex", flexDirection: "column" }}>
                    <span style={{ fontFamily: "var(--head)", fontWeight: 600, fontSize: 24 }}>I’m a caregiver</span>
                    <span style={{ color: "var(--muted)", fontSize: 15 }}>Set up your profile, then take jobs.</span>
                  </span>
                </button>
              </div>
            </div>
          )}

          {!choose && <Flow />}
        </section>
      </main>
    </div>
  );
}
