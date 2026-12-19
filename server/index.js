// PawPay off-chain API.
// Stores data the contract doesn't hold (caregiver profiles, care notes, dispute
// reasons, display names and roles) in a single JSON file, so every browser
// profile in the demo sees the same data. Demo only: there is no authentication.

const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");

const PORT = Number(process.env.API_PORT || 8787);
const DATA_FILE = path.join(__dirname, "data.json");
const SEED_FILE = path.join(__dirname, "caregivers.seed.json");

const PET_TYPES = ["Dogs", "Cats", "Birds", "Small pets"];
const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

function emptyData() {
  return { caregivers: {}, notes: {}, disputeReasons: {}, users: {} };
}

function load() {
  if (fs.existsSync(DATA_FILE)) {
    return { ...emptyData(), ...JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) };
  }
  const data = emptyData();
  const seed = JSON.parse(fs.readFileSync(SEED_FILE, "utf8"));
  for (const c of seed.caregivers) {
    data.caregivers[c.wallet.toLowerCase()] = { ...c, updatedAt: Date.now() };
  }
  save(data);
  console.log(`Seeded ${seed.caregivers.length} caregivers into server/data.json`);
  return data;
}

function save(data) {
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

let data = load();
// Older profiles stored a daily rate; the app now prices per visit.
for (const c of Object.values(data.caregivers || {})) {
  if (c.ratePerVisit === undefined && c.ratePerDay !== undefined) c.ratePerVisit = c.ratePerDay;
  delete c.ratePerDay;
}

const app = express();
app.use(cors());
app.use(express.json({ limit: "8mb" })); // photos are sent as data URLs

const walletParam = (req, res) => {
  const w = req.params.wallet;
  if (!ADDRESS_RE.test(w)) {
    res.status(400).json({ error: "Invalid wallet address" });
    return null;
  }
  return w.toLowerCase();
};

const idParam = (req, res) => {
  const id = req.params.id;
  if (!/^\d+$/.test(id)) {
    res.status(400).json({ error: "Invalid booking id" });
    return null;
  }
  return id;
};

const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

app.get("/health", (_req, res) => res.json({ ok: true }));

// ---- caregivers ----------------------------------------------------------

app.get("/caregivers", (_req, res) => {
  res.json(Object.values(data.caregivers));
});

app.get("/caregivers/:wallet", (req, res) => {
  const w = walletParam(req, res);
  if (!w) return;
  const c = data.caregivers[w];
  if (!c) return res.status(404).json({ error: "No caregiver profile" });
  res.json(c);
});

app.put("/caregivers/:wallet", (req, res) => {
  const w = walletParam(req, res);
  if (!w) return;
  const b = req.body || {};
  const name = str(b.name, 60).trim();
  if (!name) return res.status(400).json({ error: "Name is required" });
  const rate = Number(b.ratePerVisit);
  if (!Number.isFinite(rate) || rate <= 0) return res.status(400).json({ error: "Rate must be more than 0" });
  const petTypes = Array.isArray(b.petTypes) ? b.petTypes.filter((p) => PET_TYPES.includes(p)) : [];
  const photo = str(b.photo, 7_000_000);

  const prev = data.caregivers[w] || {};
  data.caregivers[w] = {
    wallet: req.params.wallet,
    name,
    bio: str(b.bio, 120),
    petTypes,
    ratePerVisit: String(b.ratePerVisit),
    photo,
    color: str(b.color, 20) || prev.color || "orange",
    updatedAt: Date.now(),
  };
  save(data);
  res.json(data.caregivers[w]);
});

// ---- booking notes (care notes + pet type) -------------------------------

app.get("/bookings/:id/notes", (req, res) => {
  const id = idParam(req, res);
  if (!id) return;
  res.json(data.notes[id] || { notes: "", petType: "" });
});

app.put("/bookings/:id/notes", (req, res) => {
  const id = idParam(req, res);
  if (!id) return;
  const b = req.body || {};
  data.notes[id] = { notes: str(b.notes, 2000), petType: str(b.petType, 30), updatedAt: Date.now() };
  save(data);
  res.json(data.notes[id]);
});

// ---- dispute reasons ----------------------------------------------------

app.get("/bookings/:id/dispute-reason", (req, res) => {
  const id = idParam(req, res);
  if (!id) return;
  res.json(data.disputeReasons[id] || { reason: "", by: "" });
});

app.put("/bookings/:id/dispute-reason", (req, res) => {
  const id = idParam(req, res);
  if (!id) return;
  const b = req.body || {};
  data.disputeReasons[id] = {
    reason: str(b.reason, 1000),
    by: ADDRESS_RE.test(b.by || "") ? b.by : "",
    updatedAt: Date.now(),
  };
  save(data);
  res.json(data.disputeReasons[id]);
});

// ---- users (display name + chosen role) ---------------------------------

app.get("/users/:wallet", (req, res) => {
  const w = walletParam(req, res);
  if (!w) return;
  res.json(data.users[w] || { displayName: "", role: "", lastView: "" });
});

app.put("/users/:wallet", (req, res) => {
  const w = walletParam(req, res);
  if (!w) return;
  const b = req.body || {};
  const prev = data.users[w] || {};
  data.users[w] = {
    displayName: b.displayName !== undefined ? str(b.displayName, 60) : prev.displayName || "",
    role: ["owner", "caregiver"].includes(b.role) ? b.role : prev.role || "",
    lastView: b.lastView !== undefined ? str(b.lastView, 200) : prev.lastView || "",
    updatedAt: Date.now(),
  };
  save(data);
  res.json(data.users[w]);
});

app.listen(PORT, () => {
  console.log(`PawPay API listening on http://localhost:${PORT}`);
});
