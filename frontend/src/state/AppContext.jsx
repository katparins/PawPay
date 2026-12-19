import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as wallet from "../lib/wallet";
import {
  CONTRACT,
  EXPECTED_CHAIN,
  makeReadProvider,
  readContract,
  readConfig,
  readAllBookings,
  fetchEvents,
} from "../lib/contract";
import { api, onApiStatus } from "../lib/offchain";
import { sameAddr, short } from "../lib/format";

const AppCtx = createContext(null);
const NowCtx = createContext(Math.floor(Date.now() / 1000));

export const useApp = () => useContext(AppCtx);
/** Current time in seconds, ticking every second (for countdowns). */
export const useNow = () => useContext(NowCtx);

export function AppProvider({ children }) {
  const [hasMM] = useState(wallet.hasMetaMask());
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [ready, setReady] = useState(false); // initial wallet check finished
  const [walletProvider, setWalletProvider] = useState(null);

  const [cfg, setCfg] = useState(null);
  const [bookings, setBookings] = useState(null); // null = loading
  const [events, setEvents] = useState([]);
  const [balance, setBalance] = useState(null);
  const [chainError, setChainError] = useState("");

  const [caregivers, setCaregivers] = useState([]);
  const [users, setUsers] = useState({});
  const [me, setMe] = useState(null); // off-chain user record
  const [apiDown, setApiDown] = useState(false);

  const [toastMsg, setToastMsg] = useState(null);
  const [tick, setTick] = useState(0); // bumps after every refresh

  const wrongNetwork = !!account && chainId !== null && chainId !== EXPECTED_CHAIN;

  // ---- wallet ------------------------------------------------------------
  useEffect(() => onApiStatus(setApiDown), []);

  useEffect(() => {
    if (!hasMM) {
      setReady(true);
      return;
    }
    setWalletProvider(wallet.browserProvider());
    (async () => {
      try {
        const forgot = localStorage.getItem("pawpay:disconnected") === "1";
        const [accs, id] = await Promise.all([wallet.getAccounts(), wallet.getChainId()]);
        setChainId(id);
        if (!forgot && accs[0]) setAccount(accs[0]);
      } finally {
        setReady(true);
      }
    })();
    return wallet.onWalletEvents({
      onAccounts: (accs) => {
        if (localStorage.getItem("pawpay:disconnected") === "1") return;
        setAccount(accs[0] || null);
      },
      onChain: (id) => {
        setChainId(id);
        setWalletProvider(wallet.browserProvider());
      },
    });
  }, [hasMM]);

  const connect = useCallback(async () => {
    localStorage.removeItem("pawpay:disconnected");
    const accs = await wallet.connect();
    setAccount(accs[0] || null);
    setChainId(await wallet.getChainId());
  }, []);

  const disconnect = useCallback(async () => {
    localStorage.setItem("pawpay:disconnected", "1");
    setAccount(null);
    setMe(null);
    await wallet.disconnect();
  }, []);

  const switchNetwork = useCallback(() => wallet.switchChain(EXPECTED_CHAIN), []);

  // ---- chain reads ---------------------------------------------------------
  const readProvider = useMemo(() => {
    if (!walletProvider) return null;
    // Reads through MetaMask only make sense on the right network.
    const p = makeReadProvider(chainId === EXPECTED_CHAIN ? walletProvider : null);
    return p || null;
  }, [walletProvider, chainId]);

  const contract = useMemo(() => (readProvider ? readContract(readProvider) : null), [readProvider]);

  const lastBlock = useRef(CONTRACT.deployBlock - 1);
  const inFlight = useRef(false);
  const again = useRef(false);

  // Event cache is per read provider.
  useEffect(() => {
    lastBlock.current = CONTRACT.deployBlock - 1;
    setEvents([]);
    setBookings(null);
  }, [readProvider]);

  const refresh = useCallback(async () => {
    if (!contract || !readProvider) return;
    if (inFlight.current) {
      again.current = true;
      return;
    }
    inFlight.current = true;
    try {
      const head = await readProvider.getBlockNumber();
      const [conf, list, newEvents, bal] = await Promise.all([
        cfg ? Promise.resolve(cfg) : readConfig(contract),
        readAllBookings(contract, head),
        head > lastBlock.current ? fetchEvents(readProvider, lastBlock.current + 1, head) : Promise.resolve([]),
        account ? readProvider.getBalance(account, head) : Promise.resolve(null),
      ]);
      if (!cfg) setCfg(conf);
      setBookings(list);
      if (newEvents.length) setEvents((prev) => [...prev, ...newEvents]);
      lastBlock.current = Math.max(lastBlock.current, head);
      setBalance(bal);
      setChainError("");
      setTick((t) => t + 1);
    } catch (err) {
      console.error(err);
      const code = await readProvider.getCode(CONTRACT.address).catch(() => null);
      setChainError(
        code === "0x"
          ? `No PawPay contract at ${short(CONTRACT.address)} on this network. Deploy it and restart the web app.`
          : "Couldn’t read from the blockchain. Retrying…"
      );
    } finally {
      inFlight.current = false;
      if (again.current) {
        again.current = false;
        refreshRef.current();
      }
    }
  }, [contract, readProvider, account, cfg]);
  // The queued re-run must use the latest closure (account may have changed).
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  // Live updates: refresh on every new block (picks up any contract event), plus a
  // 10 s fallback poll.
  useEffect(() => {
    if (!readProvider || !contract || wrongNetwork) return;
    refresh();
    const onBlock = () => refresh();
    readProvider.on("block", onBlock);
    const id = setInterval(refresh, 10_000);
    return () => {
      readProvider.off("block", onBlock);
      clearInterval(id);
    };
  }, [readProvider, contract, wrongNetwork, refresh]);

  useEffect(() => {
    if (account && readProvider && !wrongNetwork) refresh();
  }, [account]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- off-chain ------------------------------------------------------------
  const loadCaregivers = useCallback(async () => setCaregivers(await api.caregivers()), []);
  useEffect(() => {
    loadCaregivers();
    const id = setInterval(loadCaregivers, 5_000);
    return () => clearInterval(id);
  }, [loadCaregivers]);

  useEffect(() => {
    // Forget the previous wallet's record straight away, so nothing is saved
    // under the new wallet using the old wallet's data.
    setMe(null);
    if (!account) return;
    let live = true;
    api.user(account).then((u) => live && setMe({ ...u, wallet: account }));
    return () => {
      live = false;
    };
  }, [account]);

  const saveMe = useCallback(
    async (patch) => {
      if (!account) return;
      setMe((m) => ({ ...(m || {}), ...patch }));
      try {
        const saved = await api.saveUser(account, patch);
        setMe({ ...saved, wallet: account });
        setUsers((u) => ({ ...u, [account.toLowerCase()]: saved }));
      } catch {
        /* API down: keep local state */
      }
    },
    [account]
  );

  // Display names for owners (off-chain), fetched on demand.
  const requested = useRef(new Set());
  const ensureUser = useCallback((addr) => {
    if (!addr) return;
    const k = addr.toLowerCase();
    if (requested.current.has(k)) return;
    requested.current.add(k);
    api.user(addr).then((u) => setUsers((prev) => ({ ...prev, [k]: u })));
  }, []);

  const profileOf = useCallback(
    (addr) => caregivers.find((c) => sameAddr(c.wallet, addr)) || null,
    [caregivers]
  );

  const nameOf = useCallback(
    (addr) => {
      if (!addr) return "";
      const p = profileOf(addr);
      if (p?.name) return p.name;
      const u = users[addr.toLowerCase()];
      if (u?.displayName) return u.displayName;
      ensureUser(addr);
      return short(addr);
    },
    [profileOf, users, ensureUser]
  );

  // ---- toast ---------------------------------------------------------------
  const toastTimer = useRef(null);
  const toast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 5000);
  }, []);

  // ---- derived ---------------------------------------------------------------
  const isArbiter = !!account && !!cfg && sameAddr(account, cfg.arbiter);

  const value = {
    hasMM,
    ready,
    account,
    chainId,
    wrongNetwork,
    connect,
    disconnect,
    switchNetwork,
    walletProvider,
    readProvider,
    contract,
    cfg,
    bookings,
    events,
    balance,
    chainError,
    refresh,
    tick,
    caregivers,
    loadCaregivers,
    profileOf,
    nameOf,
    me,
    saveMe,
    apiDown,
    isArbiter,
    toast,
    toastMsg,
  };

  return (
    <AppCtx.Provider value={value}>
      <NowProvider>{children}</NowProvider>
    </AppCtx.Provider>
  );
}

function NowProvider({ children }) {
  const [now, setNow] = useState(Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return <NowCtx.Provider value={now}>{children}</NowCtx.Provider>;
}

// ---- selectors -------------------------------------------------------------

/** Events grouped by booking id. */
export function useEventsByBooking() {
  const { events } = useApp();
  return useMemo(() => {
    const m = new Map();
    for (const e of events) {
      if (!m.has(e.bookingId)) m.set(e.bookingId, []);
      m.get(e.bookingId).push(e);
    }
    return m;
  }, [events]);
}

/** DisputeResolved amounts per booking id. */
export function useResolutions() {
  const { events } = useApp();
  return useMemo(() => {
    const m = new Map();
    for (const e of events) {
      if (e.name === "DisputeResolved") {
        m.set(e.bookingId, { toSitter: BigInt(e.args.toSitter), toOwner: BigInt(e.args.toOwner) });
      }
    }
    return m;
  }, [events]);
}
