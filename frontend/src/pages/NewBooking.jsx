import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { parseEther } from "ethers";
import { useApp, useNow } from "../state/AppContext";
import { statsFor, useCaregiverStats } from "../state/hooks";
import { iface, writeContract } from "../lib/contract";
import { eth, fromLocalInput, sameAddr, short } from "../lib/format";
import { api, PET_SINGULAR, PET_TYPES } from "../lib/offchain";
import TopBar from "../components/TopBar";
import { Avatar, EmptyState } from "../components/Bits";
import { useTx } from "../components/TxProgress";
import Icon from "../components/Icon";

function parsePrice(v) {
  try {
    if (!v || !/^\d*\.?\d+$/.test(v.trim())) return 0n;
    return parseEther(v.trim());
  } catch {
    return 0n;
  }
}

export default function NewBooking() {
  const { wallet } = useParams();
  const { account, profileOf, caregivers, walletProvider, readProvider, toast, wrongNetwork, cfg } = useApp();
  const now = useNow();
  const nav = useNavigate();
  const stats = useCaregiverStats();
  const { run, modal, busy } = useTx();
  const c = profileOf(wallet);

  const [pet, setPet] = useState("");
  const [ptype, setPtype] = useState("");
  const [notes, setNotes] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [price, setPrice] = useState("");
  const [priceEdited, setPriceEdited] = useState(false);
  const [touched, setTouched] = useState(false);
  const [fee, setFee] = useState(null);

  const allowed = (c?.petTypes || []).map((p) => PET_SINGULAR[p]);
  useEffect(() => {
    if (!ptype && allowed.length) setPtype(allowed[0]);
  }, [allowed.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = fromLocalInput(start);
  const e = fromLocalInput(end);

  // Price = the caregiver's rate per visit, until the owner edits it.
  const rate = c?.ratePerVisit;
  useEffect(() => {
    if (rate === undefined || priceEdited) return;
    setPrice(Number(rate).toFixed(4));
  }, [rate, priceEdited]);

  const value = parsePrice(price);
  const errors = {
    pet: !pet.trim() ? "Give your pet’s name." : "",
    start: !s ? "Pick a start time." : s <= now ? "Start time is in the past." : "",
    end: !e ? "Pick an end time." : e <= s ? "End must be after the start." : "",
    price: value <= 0n ? "Price must be more than 0." : "",
    self: sameAddr(wallet, account) ? "You can’t book yourself." : cfg && sameAddr(wallet, cfg.arbiter) ? "The arbiter can’t be booked." : "",
  };
  const errorList = Object.values(errors).filter(Boolean);
  const ok = errorList.length === 0;
  const show = (k) => (touched || k === "self") && errors[k];

  // Estimated network fee: estimateGas × gas price.
  useEffect(() => {
    if (!ok || !walletProvider || wrongNetwork) return;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const signer = await walletProvider.getSigner();
        const cc = writeContract(signer);
        const [gas, feeData] = await Promise.all([
          cc.createBooking.estimateGas(wallet, s, e, pet.trim(), { value }),
          (readProvider || walletProvider).getFeeData(),
        ]);
        const gp = feeData.maxFeePerGas ?? feeData.gasPrice ?? 0n;
        if (alive) setFee(gas * gp);
      } catch {
        if (alive) setFee(null);
      }
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [ok, wallet, s, e, pet, value, walletProvider, readProvider, wrongNetwork]);



  const submit = async () => {
    setTouched(true);
    if (!ok || busy) return;
    const notesBody = { notes, petType: ptype };
    await run("createBooking", (cc) => cc.createBooking(wallet, s, e, pet.trim(), { value }), {
      after: async (receipt) => {
        const log = receipt.logs
          .map((l) => {
            try {
              return iface.parseLog(l);
            } catch {
              return null;
            }
          })
          .find((l) => l?.name === "BookingCreated");
        const id = Number(log.args.id);
        await api.saveNotes(id, notesBody).catch(() => {});
        toast("Booked. Your payment is held in escrow");
        setTimeout(() => nav(`/booking/${id}`), 1100);
      },
    });
  };

  if (!c) {
    return (
      <div className="page">
        <TopBar viewAs="owner" />
        <main className="main">
          <Link to="/owner/caregivers" className="back">
            ← Find a caregiver
          </Link>
          {caregivers.length === 0 ? (
            <span className="sk" style={{ height: 200 }} />
          ) : (
            <EmptyState title="Caregiver not found" text={`No caregiver profile for ${short(wallet)}.`} h={2}>
              <Link to="/owner/caregivers" className="btn btn-primary">
                Find a caregiver
              </Link>
            </EmptyState>
          )}
        </main>
      </div>
    );
  }

  const st = statsFor(stats, c.wallet);
  const first = c.name.split(" ")[0];

  return (
    <div className="page">
      <TopBar viewAs="owner" />
      <main className="main">
        <Link to="/owner/caregivers" className="back">
          ← Find a caregiver
        </Link>
        <h1 className="h-page">New booking</h1>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 28 }}>
          <form
            className="card"
            onSubmit={(ev) => {
              ev.preventDefault();
              submit();
            }}
            style={{ flex: "999 1 560px", minWidth: 0, padding: 28, display: "flex", flexDirection: "column", gap: 22 }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", borderRadius: 18, background: "var(--bg)" }}>
              <Avatar name={c.name} wallet={c.wallet} color={c.color} photo={c.photo} size={52} blob />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 800, fontSize: 17 }}>{c.name}</div>
                <div style={{ fontSize: 14, color: "var(--muted-2)" }}>
                  <span className="mono">{short(c.wallet)}</span> · {Number(rate).toFixed(4)} ETH / visit · {st.jobs} jobs, {st.disputes} disputes
                </div>
              </div>
              <Link to="/owner/caregivers" style={{ fontWeight: 700, fontSize: 15 }}>
                Change
              </Link>
            </div>
            {errors.self && (
              <span className="err">
                <Icon name="alert" size={16} sw={2.4} />
                {errors.self}
              </span>
            )}

            <div className="field">
              <label htmlFor="pet">Pet name <span className="required" aria-hidden="true">*</span></label>
              <input id="pet" type="text" value={pet} maxLength={40} placeholder="e.g. Mochi" className={show("pet") ? "bad" : ""} onChange={(ev) => setPet(ev.target.value)} />
              {show("pet") && <span className="err">{errors.pet}</span>}
            </div>

            <fieldset style={{ border: 0, margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              <legend style={{ fontWeight: 700, padding: 0, marginBottom: 10, display: "flex", alignItems: "center", gap: 8 }}>
                <span>Type of pet <span className="required" aria-hidden="true">*</span></span>
              </legend>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "14px 9px" }}>
                {PET_TYPES.map((p) => {
                  const label = PET_SINGULAR[p];
                  const on = allowed.includes(label);
                  return on ? (
                    <button key={p} type="button" className="pchip" aria-pressed={ptype === label} onClick={() => setPtype(label)}>
                      {label}
                    </button>
                  ) : (
                    <span key={p} className="pchip pchip-off" aria-disabled="true">
                      {label}
                    </span>
                  );
                })}
              </div>
              <span className="hint">
                {first} cares for {(c.petTypes || []).map((p) => p.toLowerCase()).join(" and ") || "—"}.
              </span>
            </fieldset>

            <div className="field">
              <label htmlFor="notes">
                Care notes <span className="optional-tag">Optional</span>
              </label>
              <textarea id="notes" rows={4} value={notes} maxLength={2000} onChange={(ev) => setNotes(ev.target.value)} style={{ minHeight: 120 }} placeholder="Anything the caregiver should know?" />
              <span className="hint">Feeding, walks, medication, and vet contact. The caregiver sees these first.</span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <span style={{ fontWeight: 700 }}>When</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16 }}>
                <div className="field">
                  <label htmlFor="start" style={{ fontWeight: 600, fontSize: 14, color: "var(--muted)" }}>
                    Start <span className="required" aria-hidden="true">*</span>
                  </label>
                  <input id="start" type="datetime-local" value={start} className={show("start") ? "bad" : ""} onChange={(ev) => setStart(ev.target.value)} />
                  {show("start") && (
                    <span className="err">
                      <Icon name="alert" size={16} sw={2.4} />
                      {errors.start}
                    </span>
                  )}
                </div>
                <div className="field">
                  <label htmlFor="end" style={{ fontWeight: 600, fontSize: 14, color: "var(--muted)" }}>
                    End <span className="required" aria-hidden="true">*</span>
                  </label>
                  <input id="end" type="datetime-local" value={end} className={show("end") ? "bad" : ""} onChange={(ev) => setEnd(ev.target.value)} />
                  {show("end") && (
                    <span className="err">
                      <Icon name="alert" size={16} sw={2.4} />
                      {errors.end}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="field" style={{ maxWidth: 280 }}>
              <label htmlFor="price">Price <span className="required" aria-hidden="true">*</span></label>
              <div style={{ position: "relative" }}>
                <input id="price" type="text" inputMode="decimal" value={price} className={show("price") ? "bad" : ""} style={{ paddingRight: 64 }} onChange={(ev) => { setPrice(ev.target.value); setPriceEdited(true); }} />
                <span style={{ position: "absolute", right: 16, top: 15, fontWeight: 700, color: "var(--muted-2)" }}>ETH</span>
              </div>
              {show("price") ? (
                <span className="err">
                  <Icon name="alert" size={16} sw={2.4} />
                  {errors.price}
                </span>
              ) : (
                <span className="hint">{priceEdited ? "Your price." : `Filled in from ${first}’s rate. You can change it.`}</span>
              )}
            </div>
          </form>

          <aside aria-labelledby="sum-h" className="card card-ink" style={{ flex: "1 1 360px", position: "sticky", top: 24, padding: 26, display: "flex", flexDirection: "column", gap: 18 }}>
            <h2 id="sum-h" style={{ fontSize: 24 }}>
              Summary
            </h2>
            <p style={{ margin: 0, fontSize: 18 }}>
              You’ll pay <b>{eth(value)} ETH</b> into escrow.
            </p>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, color: "var(--muted)" }}>
              <span>Estimated network fee</span>
              <span style={{ fontWeight: 700 }}>{fee === null ? "—" : `~${eth(fee)} ETH`}</span>
            </div>
            <ul style={{ margin: 0, padding: "14px 16px", listStyle: "none", borderRadius: 16, background: "var(--bg)", display: "flex", flexDirection: "column", gap: 10, fontSize: 14, color: "var(--muted)" }}>
              {[
                "Cancel before the start for a full refund.",
                `${first} is paid when you confirm, or can claim payment if you don’t respond in time.`,
                `If ${first} doesn’t show, you can claim a refund.`,
                "Disagreements go to an arbiter.",
              ].map((rule) => (
                <li key={rule} style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                  <Icon name="check" size={18} sw={2.8} color="#1E9A57" style={{ flex: "none", marginTop: 1 }} />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
            {ok ? (
              <button type="button" className="btn btn-primary" disabled={busy || wrongNetwork} onClick={submit} style={{ minHeight: 56, fontSize: 17 }}>
                Book &amp; pay {eth(value)} ETH
              </button>
            ) : (
              <>
                <button type="button" className="btn" aria-disabled="true" onClick={() => setTouched(true)} style={{ minHeight: 56, fontSize: 17 }}>
                  Book &amp; pay
                </button>
                {touched && (
                  <span style={{ fontSize: 14, color: "#A3242C", fontWeight: 700, textAlign: "center" }}>
                    Fix the {errorList.length} error{errorList.length === 1 ? "" : "s"} above to continue.
                  </span>
                )}
              </>
            )}
          </aside>
        </div>
      </main>
      {modal}
    </div>
  );
}
