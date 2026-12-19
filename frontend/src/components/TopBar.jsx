import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useApp } from "../state/AppContext";
import { EXPECTED_NAME, addrUrl, networkName } from "../lib/contract";
import { eth, short } from "../lib/format";
import Icon, { PawMark } from "./Icon";

export function Logo({ to = "/", arbiter = false }) {
  return (
    <Link to={to} className="logo">
      <span aria-hidden="true" className="logo-mark">
        <PawMark />
      </span>
      PawPay
      {arbiter && <span className="admin-badge">Arbiter</span>}
    </Link>
  );
}

function NetworkBadge() {
  const { chainId, wrongNetwork } = useApp();
  if (wrongNetwork)
    return (
      <span className="net net-bad">
        <Icon name="bang" size={16} sw={2.8} />
        {networkName(chainId)}
      </span>
    );
  return (
    <span className="net">
      <span aria-hidden="true" className="net-dot" />
      {EXPECTED_NAME}
    </span>
  );
}

function WalletMenu({ side }) {
  const { account, balance, wrongNetwork, isArbiter, disconnect, me, saveMe, profileOf } = useApp();
  const ref = useRef(null);
  const nav = useNavigate();
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState(me?.displayName || "");
  const [nameSaved, setNameSaved] = useState(false);
  const savedName = me?.displayName || "";
  const nameChanged = name.trim() !== savedName;
  useEffect(() => setName(me?.displayName || ""), [me?.displayName]);

  // close on outside click
  useEffect(() => {
    const h = (e) => {
      if (ref.current && !ref.current.contains(e.target)) ref.current.open = false;
    };
    document.addEventListener("click", h);
    return () => document.removeEventListener("click", h);
  }, []);

  const close = () => ref.current && (ref.current.open = false);
  const url = addrUrl(account);
  const go = (to, role) => {
    close();
    if (role) saveMe({ role, lastView: to });
    nav(to);
  };

  return (
    <details className="wmenu" ref={ref}>
      <summary title="Account menu" className="wchip">
        <span className="mono">{short(account)}</span>
        <span style={{ opacity: 0.5 }}>·</span>
        {wrongNetwork || balance === null ? "—" : eth(balance)} ETH
        <Icon name="chevron" size={14} sw={2.6} style={{ opacity: 0.7 }} />
      </summary>
      <div className="wmenu-pop" role="menu">
        <div className="wmenu-addr">
          <span>{short(account)}</span>
          <button
            type="button"
            className="wmenu-copy"
            title="Copy address"
            aria-label="Copy address"
            onClick={async () => {
              await navigator.clipboard.writeText(account);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? "Copied ✓" : <Icon name="copy" size={16} />}
          </button>
        </div>
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" onClick={close}>
            <Icon name="external" />
            View on Etherscan
          </a>
        )}
        {side && <hr />}
        {side === "caregiver" && (
          <button type="button" onClick={() => go("/owner", "owner")}>
            <Icon name="swap" />
            Switch to pet owner
          </button>
        )}
        {side === "owner" && profileOf(account) && (
          <button type="button" onClick={() => go("/caregiver", "caregiver")}>
            <Icon name="swap" />
            Switch to caregiver
          </button>
        )}
        {side === "owner" && !profileOf(account) && (
          <button type="button" onClick={() => go("/caregiver/profile")}>
            <Icon name="heartFill" color="#14532D" style={{ color: "#14532D" }} />
            Become a caregiver
          </button>
        )}
        {side === "owner" && (
          <>
        <hr />
        <form
          className="wmenu-name"
          onSubmit={(e) => {
            e.preventDefault();
            if (!nameChanged) return;
            saveMe({ displayName: name.trim() });
            setNameSaved(true);
            setTimeout(() => setNameSaved(false), 2000);
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 700, color: "var(--muted-2)", display: "flex", gap: 6, alignItems: "center" }}>
            My display name <span className="optional-tag">Optional</span>
          </span>
          <div className="wmenu-name-row">
            <input value={name} maxLength={60} placeholder="e.g. Kat W." onChange={(e) => setName(e.target.value)} aria-label="Display name" />
            <button type="submit" className="btn btn-primary" disabled={!nameChanged}>
              {nameSaved && !nameChanged ? "Saved ✓" : "Save"}
            </button>
          </div>
        </form>
          </>
        )}
        <hr />
        <button
          type="button"
          className="danger"
          onClick={async () => {
            close();
            await disconnect();
            nav("/");
          }}
        >
          <Icon name="logout" />
          Disconnect
        </button>
      </div>
    </details>
  );
}

export default function TopBar({ viewAs, minimal }) {
  const { account, isArbiter, wrongNetwork, switchNetwork, chainError, apiDown, me } = useApp();
  const loc = useLocation();
  const onDisputes = loc.pathname.startsWith("/arbiter");
  // Which side you're on: decides what the wallet menu's switch offers.
  // The arbiter has no owner or caregiver side.
  const side = onDisputes || isArbiter ? null : viewAs || (loc.pathname.startsWith("/caregiver") ? "caregiver" : "owner");

  return (
    <>
      <header className="topbar">
        <div style={{ justifySelf: "start" }}>
          <Logo to={!account ? "/" : side ? `/${side}` : isArbiter ? "/arbiter" : me?.role === "caregiver" ? "/caregiver" : "/owner"} arbiter={isArbiter} />
        </div>
        <span />
        <div className="bar-right">
          <NetworkBadge />
          {account && <WalletMenu side={minimal ? null : side} />}
        </div>
      </header>
      {wrongNetwork && (
        <div className="banner" role="alert">
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Icon name="warn" size={20} sw={2.4} />
            PawPay runs on {EXPECTED_NAME}. Your wallet is on another network.
          </span>
          <button type="button" className="btn" onClick={() => switchNetwork().catch(() => {})}>
            Switch network
          </button>
        </div>
      )}
      {!wrongNetwork && chainError && (
        <div className="banner banner-soft" role="alert">
          <span>{chainError}</span>
        </div>
      )}
      {apiDown && (
        <div className="banner banner-soft" role="alert">
          <span>
            The off-chain API isn’t running, so caregiver profiles, care notes, and dispute notes can’t load. Start it with{" "}
            <code>npm run api</code>.
          </span>
        </div>
      )}
    </>
  );
}
