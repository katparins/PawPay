import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApp } from "../state/AppContext";
import { statsFor, useCaregiverStats } from "../state/hooks";
import { api, AVATAR_COLORS, PET_TYPES } from "../lib/offchain";
import TopBar from "../components/TopBar";
import { Avatar } from "../components/Bits";
import { CaregiverCard } from "./FindCaregiver";

const MAX_BIO = 120;
const COLORS = Object.keys(AVATAR_COLORS);

export default function CaregiverProfile() {
  const { account, profileOf, loadCaregivers, toast, saveMe } = useApp();
  const stats = useCaregiverStats();
  const existing = profileOf(account);
  const nav = useNavigate();
  const fileRef = useRef(null);

  const [f, setF] = useState(() => ({
    name: "",
    bio: "",
    photo: "",
    petTypes: ["Dogs"],
    ratePerVisit: "0.0050",
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  }));
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (existing && !loaded) {
      setF({
        name: existing.name || "",
        bio: existing.bio || "",
        photo: existing.photo || "",
        petTypes: existing.petTypes || [],
        ratePerVisit: String(existing.ratePerVisit ?? ""),
        color: existing.color || COLORS[0],
      });
      setLoaded(true);
    }
  }, [existing, loaded]);

  const set = (k, v) => {
    setF((x) => ({ ...x, [k]: v }));
    setSaved(false);
  };
  const rate = Number(f.ratePerVisit);
  const errors = {
    name: !f.name.trim() ? "Add your name." : "",
    rate: !(rate > 0) ? "Rate must be more than 0." : "",
    pets: f.petTypes.length === 0 ? "Pick at least one pet type." : "",
  };
  const ok = !Object.values(errors).some(Boolean);

  const onFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(png|jpe?g)$/.test(file.type)) return setError("Use a JPG or PNG image.");
    if (file.size > 5 * 1024 * 1024) return setError("That photo is over 5 MB.");
    // Shrink to 256px so the off-chain record stays small.
    const img = new Image();
    img.onload = () => {
      const s = 256;
      const canvas = document.createElement("canvas");
      canvas.width = s;
      canvas.height = s;
      const ctx = canvas.getContext("2d");
      const m = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s);
      set("photo", canvas.toDataURL("image/jpeg", 0.85));
      setError("");
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
  };

  const save = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (!ok) return;
    setSaving(true);
    setError("");
    const isNew = !existing;
    try {
      await api.saveCaregiver(account, {
        name: f.name.trim(),
        bio: f.bio.trim().slice(0, MAX_BIO),
        photo: f.photo,
        petTypes: f.petTypes,
        ratePerVisit: rate,
        color: f.color,
      });
      await loadCaregivers();
      setSaved(true);
      if (isNew) {
        // Just became a caregiver: switch to the caregiver side.
        saveMe({ role: "caregiver", lastView: "/caregiver" });
        toast("You're set up as a caregiver ✓");
        nav("/caregiver");
      } else {
        toast("Profile saved");
      }
    } catch (err) {
      setError(err?.message || "Couldn’t save. Is the API running (npm run api)?");
    } finally {
      setSaving(false);
    }
  };

  const preview = { ...f, wallet: account, ratePerVisit: rate || 0 };

  return (
    <div className="page">
      <TopBar viewAs="caregiver" />
      <main className="main">
        <Link to="/caregiver" className="back">
          ← My jobs
        </Link>
        <h1 className="h-page" style={{ display: "flex", alignItems: "center", gap: 12 }}>
          My caregiver profile
        </h1>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 28 }}>
          <form className="card" onSubmit={save} style={{ flex: "999 1 520px", minWidth: 0, padding: 28, display: "flex", flexDirection: "column", gap: 22 }}>
            <div style={{ padding: "14px 16px", borderRadius: 18, background: "var(--bg)", display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="lab">YOUR WALLET</span>
              <span className="mono" style={{ fontSize: 15, wordBreak: "break-all" }}>
                {account}
              </span>
              <span style={{ fontSize: 14, color: "var(--muted)" }}>Payments go to this wallet. It can’t be changed here.</span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
              <Avatar name={f.name || "?"} wallet={account} color={f.color} photo={f.photo} size={84} blob />
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", gap: 10 }}>
                  <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()} style={{ minHeight: 42 }}>
                    Upload photo
                  </button>
                  {f.photo && (
                    <button type="button" className="btn btn-ghost" onClick={() => set("photo", "")} style={{ minHeight: 42 }}>
                      Remove
                    </button>
                  )}
                </div>
                <span className="hint">JPG or PNG, up to 5 MB</span>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={onFile} />
              </div>
            </div>
            {!f.photo && (
              <div className="field">
                <span style={{ fontWeight: 700 }}>Avatar colour <span className="optional-tag">Optional</span></span>
                <div style={{ display: "flex", gap: 8 }}>
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={c}
                      aria-pressed={f.color === c}
                      onClick={() => set("color", c)}
                      style={{ width: 32, height: 32, borderRadius: "50%", border: 0, cursor: "pointer", background: AVATAR_COLORS[c][0], boxShadow: f.color === c ? "0 0 0 3px #1C1A1A" : "0 0 0 1.5px #F0DDD5" }}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="name">Name <span className="required" aria-hidden="true">*</span></label>
              <input id="name" value={f.name} maxLength={60} className={touched && errors.name ? "bad" : ""} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Sam Lee" />
              {touched && errors.name && <span className="err">{errors.name}</span>}
            </div>

            <div className="field">
              <label htmlFor="bio">Short bio <span className="optional-tag">Optional</span></label>
              <textarea id="bio" rows={3} value={f.bio} maxLength={MAX_BIO} onChange={(e) => set("bio", e.target.value.slice(0, MAX_BIO))} placeholder="Tell owners about your experience." />
              <span className="hint" style={{ color: f.bio.length >= MAX_BIO ? "#A3242C" : undefined }}>
                {f.bio.length} / {MAX_BIO} characters
              </span>
            </div>

            <fieldset style={{ border: 0, margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              <legend style={{ fontWeight: 700, padding: 0, marginBottom: 10 }}>Pet types you care for <span className="required" aria-hidden="true">*</span></legend>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 9 }}>
                {PET_TYPES.map((p) => {
                  const on = f.petTypes.includes(p);
                  return (
                    <button key={p} type="button" className="pchip" aria-pressed={on} onClick={() => set("petTypes", on ? f.petTypes.filter((x) => x !== p) : [...f.petTypes, p])}>
                      {p}
                    </button>
                  );
                })}
              </div>
              {touched && errors.pets && <span className="err">{errors.pets}</span>}
            </fieldset>

            <div className="field" style={{ maxWidth: 280 }}>
              <label htmlFor="rate">Rate per visit <span className="required" aria-hidden="true">*</span></label>
              <div style={{ position: "relative" }}>
                <input id="rate" inputMode="decimal" value={f.ratePerVisit} className={touched && errors.rate ? "bad" : ""} style={{ paddingRight: 64 }} onChange={(e) => set("ratePerVisit", e.target.value)} />
                <span style={{ position: "absolute", right: 16, top: 15, fontWeight: 700, color: "var(--muted-2)" }}>ETH</span>
              </div>
              {touched && errors.rate && <span className="err">{errors.rate}</span>}
            </div>

            {error && (
              <div role="alert" className="alert">
                {error}
              </div>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <button type="submit" className="btn btn-primary" disabled={saving} style={{ minHeight: 54, fontSize: 17 }}>
                {saving ? "Saving…" : "Save profile"}
              </button>
              {saved && <span style={{ fontWeight: 800, color: "var(--in)" }}>Profile saved ✓</span>}
            </div>
          </form>

          <aside style={{ flex: "1 1 340px", position: "sticky", top: 24, display: "flex", flexDirection: "column", gap: 12 }}>
            <span className="lab" style={{ fontSize: 13 }}>
              LIVE PREVIEW · HOW OWNERS SEE YOU
            </span>
            <CaregiverCard c={preview} stats={statsFor(stats, account)} preview />
            <span style={{ fontSize: 14, color: "var(--muted)" }}>Jobs and disputes are counted by the contract, so you can’t edit them.</span>
          </aside>
        </div>
      </main>
    </div>
  );
}
