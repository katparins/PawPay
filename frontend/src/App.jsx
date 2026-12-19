import { useEffect, useRef } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AppProvider, useApp } from "./state/AppContext";
import { Toast } from "./components/Bits";
import Landing from "./pages/Landing";
import OwnerDashboard from "./pages/OwnerDashboard";
import FindCaregiver from "./pages/FindCaregiver";
import NewBooking from "./pages/NewBooking";
import BookingDetail from "./pages/BookingDetail";
import CaregiverProfile from "./pages/CaregiverProfile";
import CaregiverDashboard from "./pages/CaregiverDashboard";
import Disputes from "./pages/Disputes";
import DisputeDetail from "./pages/DisputeDetail";

/** The arbiter skips the "How will you use PawPay?" choice. */
function Welcome() {
  const { isArbiter } = useApp();
  if (isArbiter) return <Navigate to="/arbiter" replace />;
  return <Landing choose />;
}

/** Owner and caregiver pages: the arbiter is sent back to the disputes. */
function NotForArbiter({ children }) {
  const { isArbiter } = useApp();
  if (isArbiter) return <Navigate to="/arbiter" replace />;
  return children;
}

/** Signed-out users only ever see the landing page. */
function RequireWallet({ children }) {
  const { account } = useApp();
  if (!account) return <Navigate to="/" replace />;
  return children;
}

/** Remembers the last screen so returning users go straight back to it. */
function RememberView() {
  const { account, me, saveMe } = useApp();
  const loc = useLocation();
  const nav = useNavigate();
  const timer = useRef(null);
  const lastAccount = useRef(account);
  useEffect(() => {
    // Switched wallets in MetaMask: start over from home, which opens the new
    // wallet's own last screen, instead of saving the old wallet's page for it.
    if (account && lastAccount.current && account !== lastAccount.current) {
      lastAccount.current = account;
      clearTimeout(timer.current);
      if (loc.pathname !== "/") nav("/", { replace: true });
      return;
    }
    if (account) lastAccount.current = account;
    if (!account || !me || me.wallet !== account) return;
    const path = loc.pathname;
    if (path === "/" || path === "/welcome" || me.lastView === path) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => saveMe({ lastView: path }), 600);
  }, [loc.pathname, account, me, saveMe]);
  return null;
}

function Home() {
  const { account, me, cfg, isArbiter, wrongNetwork, chainError } = useApp();
  if (!account) return <Landing />;
  if (!me) return <div className="page" />; // loading the off-chain user record
  if (!cfg && !wrongNetwork && !chainError) return <div className="page" />; // loading who the arbiter is
  // The arbiter only resolves disputes: it never books or takes jobs.
  if (isArbiter) return <Navigate to={me.lastView?.startsWith("/arbiter") ? me.lastView : "/arbiter"} replace />;
  if (!me.role) return <Navigate to="/welcome" replace />;
  return <Navigate to={me.lastView || (me.role === "caregiver" ? "/caregiver" : "/owner")} replace />;
}

function Shell() {
  const { ready } = useApp();
  if (!ready) return <div className="page" />;
  const guard = (el) => <RequireWallet>{el}</RequireWallet>;
  const side = (el) => guard(<NotForArbiter>{el}</NotForArbiter>);
  return (
    <>
      <RememberView />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/welcome" element={guard(<Welcome />)} />
        <Route path="/owner" element={side(<OwnerDashboard />)} />
        <Route path="/owner/caregivers" element={side(<FindCaregiver />)} />
        <Route path="/owner/book/:wallet" element={side(<NewBooking />)} />
        <Route path="/booking/:id" element={guard(<BookingDetail />)} />
        <Route path="/caregiver" element={side(<CaregiverDashboard />)} />
        <Route path="/caregiver/profile" element={side(<CaregiverProfile />)} />
        <Route path="/arbiter" element={guard(<Disputes />)} />
        <Route path="/arbiter/:id" element={guard(<DisputeDetail />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toast />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </AppProvider>
  );
}
