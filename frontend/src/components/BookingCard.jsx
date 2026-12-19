import { useNavigate } from "react-router-dom";
import { fmtRange } from "../lib/format";
import { Avatar, StatusChip } from "./Bits";
import Icon from "./Icon";
import { AVATAR_COLORS } from "../lib/offchain";

const PET_COLORS = Object.keys(AVATAR_COLORS).filter((k) => k !== "gold");

/** card = cardFor(...) result; other = { name, wallet, color, photo } */
export default function BookingCard({ b, status, card, other, viewer }) {
  const nav = useNavigate();
  const go = () => nav(`/booking/${b.id}`);
  const outline =
    status === "completed"
      ? "0 0 0 2px #F2B94B, 0 5px 0 #F2B94B"
      : status === "disputed"
      ? "0 0 0 2px #E8A3A0, 0 5px 0 #E8A3A0"
      : status === "overdue"
      ? "0 0 0 2px #F0B6CF, 0 5px 0 #F0B6CF"
      : undefined;
  const noteColor =
    card.tone === "urgent" ? "#A3242C" : card.tone === "good" ? "#17603A" : card.tone === "amber" ? "#6B4500" : "var(--muted)";
  return (
    <li
      className="card"
      onClick={go}
      style={{ padding: "20px 24px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 18, cursor: "pointer", boxShadow: outline }}
    >
      {viewer === "sitter" ? (
        <Avatar name={b.petName} color={PET_COLORS[Number(b.id) % PET_COLORS.length]} size={56} />
      ) : (
        <Avatar name={other.name} wallet={other.wallet} color={other.color} photo={other.photo} size={56} />
      )}
      <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <h3 style={{ fontSize: 24 }}>{b.petName}</h3>
          <StatusChip status={status} />
          <span style={{ fontSize: 13, color: "#8A6F64", fontWeight: 700 }}>#{b.id}</span>
        </div>
        <span style={{ color: "var(--muted)", fontSize: 15 }}>
          {viewer === "owner" ? "with" : "for"} <b>{other.name}</b> · {fmtRange(b.startTime, b.endTime)}
        </span>
        {card.note && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 4, fontSize: 14, fontWeight: 700, color: noteColor }}>
            {viewer === "owner" && <Icon name="clock" size={16} sw={2.4} />}
            {card.note}
          </span>
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2, minWidth: 120 }}>
        <span style={{ fontFamily: "var(--head)", fontSize: 24, fontWeight: 600, color: String(card.price).startsWith("+") ? "var(--in)" : undefined }}>{card.price}</span>
        <span style={{ fontSize: 13, color: "var(--muted-2)" }}>{card.priceNote}</span>
      </div>
      <button
        type="button"
        className={card.main ? "btn btn-primary" : "btn btn-ghost"}
        onClick={(e) => {
          e.stopPropagation();
          go();
        }}
      >
        {card.cta}
      </button>
    </li>
  );
}
