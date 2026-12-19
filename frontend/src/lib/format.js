import { formatEther } from "ethers";

const MINUS = "−"; // real minus sign

/** "0.0050" from wei (bigint). Always 4 decimals. */
export function eth(wei, dp = 4) {
  if (wei === null || wei === undefined) return "—";
  const n = Number(formatEther(BigInt(wei)));
  return n.toFixed(dp);
}

/** "+0.0050 ETH" / "−0.0050 ETH" */
export function signedEth(wei, { unit = true } = {}) {
  const v = BigInt(wei);
  const s = (v < 0n ? MINUS : "+") + eth(v < 0n ? -v : v);
  return unit ? `${s} ETH` : s;
}

export const minus = (s) => `${MINUS}${s}`;

/** 0x7099…79C8 */
export function short(addr) {
  if (!addr) return "";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export const sameAddr = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

export function initials(name) {
  if (!name) return "?";
  if (/^0x[0-9a-f]/i.test(name)) return name.slice(2, 4).toUpperCase();
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });

export const fmtDate = (sec) => dateFmt.format(new Date(Number(sec) * 1000));
export const fmtTime = (sec) => timeFmt.format(new Date(Number(sec) * 1000));
export const fmtDateTime = (sec) => `${fmtDate(sec)}, ${fmtTime(sec)}`;

/** "Dec 16, 12:40 – 12:43 PM" or "Dec 18, 9:00 AM – Dec 20, 6:00 PM" */
export function fmtRange(start, end) {
  const s = new Date(Number(start) * 1000);
  const e = new Date(Number(end) * 1000);
  const sameDay = s.toDateString() === e.toDateString();
  if (sameDay) {
    const st = timeFmt.format(s);
    const et = timeFmt.format(e);
    const sp = st.slice(-2);
    const ep = et.slice(-2);
    return `${dateFmt.format(s)}, ${sp === ep ? st.slice(0, -3) : st} – ${et}`;
  }
  return `${dateFmt.format(s)}, ${timeFmt.format(s)} – ${dateFmt.format(e)}, ${timeFmt.format(e)}`;
}

/** Countdown text: "0:45", "1:30", "2h 05m", "3 days" */
export function countdown(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  if (s >= 2 * 86400) return `${Math.floor(s / 86400)} days`;
  if (s >= 3600) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${h}h ${String(m).padStart(2, "0")}m`;
  }
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

/** "4 min ago", "2 hours ago", "Dec 14" */
export function ago(sec, nowSec) {
  const d = Math.max(0, nowSec - Number(sec));
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) {
    const h = Math.floor(d / 3600);
    return `${h} hour${h === 1 ? "" : "s"} ago`;
  }
  return fmtDate(sec);
}

/** value for <input type="datetime-local"> from unix seconds */
export function toLocalInput(sec) {
  const d = new Date(sec * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const fromLocalInput = (v) => (v ? Math.floor(new Date(v).getTime() / 1000) : 0);
