import React, { Suspense, lazy } from 'react';
import { useState, useEffect, useRef, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useParams, useLocation } from 'react-router-dom';
import { EmailComposerProvider } from './components/admin/EmailComposer';
import WelcomeLoader, { rememberSession, forgetSession } from './components/ui/WelcomeLoader';
import { motion, AnimatePresence } from 'framer-motion';
import { Toaster, toast } from 'react-hot-toast';

// ── API ──────────────────────────────────────────────────────
import { api, setToken, getToken, onUnauthorized } from './api/api';

// ── Layout ───────────────────────────────────────────────────
import AnimatedBackground from './components/layout/AnimatedBackground';
import AppSidebar         from './components/layout/AppSidebar';
import { Spinner }        from './components/ui/index';

// ── Auth (kept eager — needed immediately on first load, before login) ──
import Login    from './components/auth/Login';
import Register from './components/auth/Register';
import AcceptInvite from './components/auth/AcceptInvite';
import Home     from './components/marketing/Home';
import About    from './components/marketing/About';
import Contact  from './components/marketing/Contact';
import Partner  from './components/marketing/Partner';

// ── Animations ───────────────────────────────────────────────
import WelcomeAnimation from './animations/WelcomeAnimation';

// ── User (lazy — only fetched once a session exists) ───────────
const UserDashboard   = lazy(() => import('./components/user/UserDashboard'));
const CarSelection    = lazy(() => import('./components/user/CarSelection'));
const BookingsPage    = lazy(() => import('./components/user/BookingsPage'));
const InvoicesPage    = lazy(() => import('./components/user/InvoicesPage'));
const ProfilePage     = lazy(() => import('./components/user/ProfilePage'));
const LiveSessionPage = lazy(() => import('./components/user/LiveSessionPage'));
const WalletPage      = lazy(() => import('./components/user/WalletPage'));
const SupportPage     = lazy(() => import('./components/user/SupportPage'));

// ── Vehicle ──────────────────────────────────────────────────
const FleetHub = lazy(() => import('./components/fleet/FleetHub'));
const TripPlanner = lazy(() => import('./components/fleet/TripPlanner'));
const VehicleManager = lazy(() => import('./components/vehicle/VehicleManager'));

// ── Stations ─────────────────────────────────────────────────
const FindStations  = lazy(() => import('./components/stations/FindStations'));
const StationLayout = lazy(() => import('./components/stations/StationLayout'));

// ── Manager ──────────────────────────────────────────────────
const ManagerDashboard = lazy(() => import('./components/manager/ManagerDashboard'));
const Franchise = lazy(() => import('./components/marketing/Franchise'));
const FindChargers = lazy(() => import('./components/marketing/FindChargers'));
const HowToCharge = lazy(() => import('./components/marketing/HowToCharge'));
const SetUpCharger = lazy(() => import('./components/marketing/SetUpCharger'));
const Legal = lazy(() => import('./components/marketing/Legal'));
const BlogIndex = lazy(() => import('./components/marketing/Blog').then(m => ({ default: m.BlogIndex })));
const BlogPost = lazy(() => import('./components/marketing/Blog').then(m => ({ default: m.BlogPost })));
const PartnerHome = lazy(() => import('./components/partner/PartnerDashboards'));
const ManagerAnalytics = lazy(() => import('./components/insights/ManagerInsights'));

// ── Admin ────────────────────────────────────────────────────
const AdminDashboard = lazy(() => import('./components/admin/AdminDashboard'));
const AdminUsers     = lazy(() => import('./components/admin/AdminUsers'));
const AdminStations  = lazy(() => import('./components/admin/AdminStations'));
const AdminFranchiseLeads = lazy(() => import('./components/admin/AdminFranchiseLeads'));
const AdminAuditLog = lazy(() => import('./components/admin/AdminAuditLog'));
const AdminSettlements = lazy(() => import('./components/admin/AdminSettlements'));
const ManagerPlans = lazy(() => import('./components/manager/ManagerPlans'));
const Pricing = lazy(() => import('./components/marketing/Pricing'));
const AdminFleetPlans = lazy(() => import('./components/admin/AdminFleetPlans'));
const AdminAgreements = lazy(() => import('./components/admin/AdminAgreements'));
const FleetOptimizer = lazy(() => import('./components/manager/FleetOptimizer'));
const AdminPlatformSettings = lazy(() => import('./components/admin/AdminPlatformSettings'));
const AnalyticsView  = lazy(() => import('./components/insights/AdminInsights'));
const AdminEmailLog  = lazy(() => import('./components/admin/AdminEmailLog'));

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

// Maps the app's internal "view id" vocabulary (used by AppSidebar's nav
// and every page's setActiveView calls) to real URLs. Keeping this map
// means none of the leaf page components need to change — only the
// navigation plumbing here does.
const VIEW_TO_PATH = {
  main:          "/dashboard",
  findstations:  "/stations",
  livesession:   "/live-session",
  bookings:      "/bookings",
  vehicles:      "/vehicles",
  fleethub:      "/fleet",
  tripplanner:   "/trip-planner",
  invoices:      "/invoices",
  wallet:        "/wallet",
  profile:       "/profile",
  support:       "/support",
  analytics:     "/analytics",
  adminUsers:    "/admin/users",
  adminStations: "/admin/stations",
  franchiseLeads: "/admin/franchise-leads",
  auditLog: "/admin/audit-log",
  emailLog: "/admin/email-log",
  settlements: "/admin/settlements",
  agreements: "/admin/agreements",
  fleetPlans: "/admin/fleet-plans",
  fleetOptimizer: "/fleet-optimizer",
  plans: "/plans",
  platformSettings: "/admin/platform-settings",
};

const pathToView = (pathname) => {
  if (pathname.startsWith("/stations")) return "findstations";
  const found = Object.entries(VIEW_TO_PATH).find(([, path]) => pathname === path);
  return found ? found[0] : "main";
};

// Small wrapper so StationLayout (which takes a stationId prop) can read
// the :stationId URL param and turn "back" into real browser navigation.
function StationDetailRoute({ user, onConfirmBooking, activeBooking }) {
  const { stationId } = useParams();
  const navigate = useNavigate();
  return (
    <StationLayout stationId={stationId} onBack={() => navigate("/stations")}
      user={user} onConfirmBooking={onConfirmBooking} activeBooking={activeBooking} />
  );
}

// Shown while the session is being restored. If the API is asleep (free hosting) this can
// take a while, so say so instead of leaving people staring at a spinner.
function RestoringSpinner() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 6000); return () => clearTimeout(t); }, []);
  return <WelcomeLoader slowNote={slow} />;
}

function AppRoutes() {
  const navigate = useNavigate();
  const location = useLocation();

  const [currentUser,      setCurrentUser]      = useState(null);
  const [restoringSession, setRestoringSession] = useState(true);
  const [showAnim,         setShowAnim]         = useState(false);
  const [animTotals,       setAnimTotals]       = useState(null);
  const [activeBooking,    setActiveBooking]    = useState(null);
  const [recentBookings,   setRecentBookings]   = useState([]);

  const idleTimerRef = useRef(null);
  const currentUserRef = useRef(null);
  currentUserRef.current = currentUser;

  const needsCarSetup = currentUser?.role === "User" && !currentUser?.car;

  // ── Logout ────────────────────────────────────────────────
  const handleLogout = useCallback((opts = {}) => {
    setToken(null);
    localStorage.removeItem("cw_token");
    forgetSession();
    setCurrentUser(null);
    setActiveBooking(null);
    navigate("/login", { replace: true });
    if (opts.reason) toast.error(opts.reason, { id: "session-toast" });
  }, [navigate]);

  // ── Global 401 handling ──────────────────────────────────
  useEffect(() => {
    onUnauthorized(() => {
      if (currentUserRef.current) {
        handleLogout({ reason: "Your session has expired. Please sign in again." });
      }
    });
  }, [handleLogout]);

  // ── Idle/session timeout ─────────────────────────────────
  const resetIdleTimer = useCallback(() => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    if (!currentUserRef.current) return;
    idleTimerRef.current = setTimeout(() => {
      handleLogout({ reason: "You were signed out after 30 minutes of inactivity." });
    }, IDLE_TIMEOUT_MS);
  }, [handleLogout]);

  useEffect(() => {
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach(ev => window.addEventListener(ev, resetIdleTimer));
    resetIdleTimer();
    return () => {
      events.forEach(ev => window.removeEventListener(ev, resetIdleTimer));
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [resetIdleTimer, currentUser]);

  // ── Restore session ──────────────────────────────────────
  useEffect(() => {
    const saved = localStorage.getItem("cw_token");
    if (!saved) { setRestoringSession(false); return; }

    setToken(saved);
    api.get("/auth/me").then(res => {
      if (res.ok) { setCurrentUser(res.data.user); rememberSession(res.data.user); }
      else localStorage.removeItem("cw_token");
      setRestoringSession(false);
    });
  }, []);

  // ── Handlers ──────────────────────────────────────────────
  const handleLogin = async (user) => {
    setCurrentUser(user);
    rememberSession(user);
    localStorage.setItem("cw_token", getToken());
    setShowAnim(true);                                   // show the welcome straight away…
    if (user.role === "Admin") api.get("/analytics").then(res => { if (res.ok) setAnimTotals(res.data.totals); });   // …numbers fill in when ready
  };

  const handleAnimDone = () => {
    setShowAnim(false);
    if (currentUser?.role === "User" && !currentUser?.car) navigate("/car-setup", { replace: true });
    else navigate("/dashboard", { replace: true });
  };

  const handleCarSaved = (updatedUser) => {
    setCurrentUser(updatedUser);
    navigate("/dashboard", { replace: true });
  };

  // The rider's active booking is server state. Loading it here (on login,
  // refresh, and every navigation) means "Get Directions", the one-active-
  // booking rule and Cancel keep working after a refresh, a new login, or a
  // booking that was completed/expired/checked-in elsewhere.
  const activeBookingRef = useRef(null);
  useEffect(() => { activeBookingRef.current = activeBooking; }, [activeBooking]);

  const refreshActiveBooking = useCallback(async () => {
    if (currentUserRef.current?.role !== "User") return;
    const res = await api.get("/bookings");
    if (!res.ok) return;
    const list = res.data.bookings || [];
    const next = list.find(b => b.status === "Upcoming") || null;

    // The session the rider had open just ended somewhere else (the station finished it, it expired...):
    // tell them right away, on whatever page they are on, instead of waiting for a manual refresh.
    const prev = activeBookingRef.current;
    if (prev && (!next || next._id !== prev._id)) {
      const final = list.find(b => b._id === prev._id);
      const where = final?.stationName || final?.stationId?.name || "the station";
      if (final?.status === "Completed") toast.success(`Charging complete at ${where}. Thank you!`, { duration: 7000, icon: "✅" });
      else if (final?.status === "Cancelled") toast(`Your booking at ${where} was cancelled.`, { icon: "ℹ️", duration: 6000 });
      else if (final?.status === "NoShow") toast(`Your booking at ${where} was released because you didn't arrive in time.`, { icon: "⏱️", duration: 7000 });
    }
    setActiveBooking(next);
    // Notification bell: the same list, no second request.
    setRecentBookings(list.slice(0, 5).map(b => ({
      title: `${b.status === "Upcoming" ? "Booking confirmed" : b.status === "Completed" ? "Session completed" : "Booking cancelled"} — ${b.stationName || b.stationId?.name || "Station"}`,
      sub: `${b.date} · ₹${b.totalCost}`,
    })));
  }, []);

  // Load once per sign-in. (It used to re-download every booking on EVERY page change.)
  useEffect(() => {
    if (currentUser?.role === "User") refreshActiveBooking();
  }, [currentUser?._id, refreshActiveBooking]);

  // Any screen can announce "a booking changed" (e.g. a rider paid from My Bookings).
  useEffect(() => {
    const onChanged = () => refreshActiveBooking();
    window.addEventListener("cw-bookings-changed", onChanged);
    return () => window.removeEventListener("cw-bookings-changed", onChanged);
  }, [refreshActiveBooking]);

  // ── Live updates ─────────────────────────────────────────────────────────
  // Ask the server a tiny "did anything change?" question every few seconds (faster while a session is
  // running, paused while the tab is hidden, instant when you come back to it). When the answer changes,
  // announce it, and every open page (dashboard, bookings, manager view) reloads itself.
  useEffect(() => {
    if (!currentUser?._id) return;
    let timer = null, sig = null, stopped = false, busy = false;
    const delay = () => {
      const a = activeBookingRef.current;
      if (a && (a.checkedIn || a.chargingStartedAt)) return 4000;       // charging right now
      return currentUser.role === "User" ? 12000 : 20000;
    };
    const schedule = () => { if (!stopped) timer = setTimeout(tick, delay()); };
    const tick = async () => {
      clearTimeout(timer);
      if (stopped) return;
      if (document.hidden || busy) return schedule();
      busy = true;
      const r = await api.get("/bookings/pulse");
      busy = false;
      if (r.ok) {
        if (sig !== null && r.data.sig !== sig) window.dispatchEvent(new Event("cw-bookings-changed"));
        sig = r.data.sig;
      }
      schedule();
    };
    const wake = () => { if (!document.hidden) tick(); };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    tick();
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", wake); window.removeEventListener("focus", wake); window.removeEventListener("online", wake); };
  }, [currentUser?._id, currentUser?.role]);

  const handleUserUpdate = (updatedUser) => setCurrentUser(updatedUser);
  const handleConfirmBooking = (booking) => setActiveBooking(booking);
  const handleCancelBooking = async () => {
    if (!activeBooking) return;
    const res = await api.put(`/bookings/${activeBooking._id}/cancel`, {});
    if (!res.ok) {
      toast.error(res.error || "Couldn't cancel this booking.");
      await refreshActiveBooking();                            // show the real state
      if (res.code === "SESSION_STARTED") navigate(VIEW_TO_PATH.livesession || "/live-session");
      return;
    }
    setActiveBooking(null);
  };

  const navTo = (view) => navigate(VIEW_TO_PATH[view] || "/dashboard");
  const goAuth = (view) => navigate(`/${view}`);
  const activeView = pathToView(location.pathname);

  // ── Auth-gated route wrapper ──────────────────────────────
  // allowedRoles=null means "any authenticated role"
  const protectedPage = (element, allowedRoles = null) => {
    if (restoringSession) {
      return <RestoringSpinner />;
    }
    if (!currentUser) return <Navigate to="/login" replace />;
    if (needsCarSetup && location.pathname !== "/car-setup") return <Navigate to="/car-setup" replace />;
    if (allowedRoles && !allowedRoles.includes(currentUser.role)) return <Navigate to="/dashboard" replace />;

    return (
      <AppSidebar user={currentUser} onLogout={handleLogout} activeView={activeView} setActiveView={navTo}>
        <AnimatePresence mode="wait">
          <motion.div key={location.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}>
            {element}
          </motion.div>
        </AnimatePresence>
      </AppSidebar>
    );
  };

  const dashboardForRole = () => {
    if (!currentUser) return null;
    if (currentUser.role === "User")            return <UserDashboard user={currentUser} setActiveView={navTo} activeBooking={activeBooking} onCancelBooking={handleCancelBooking} />;
    if (currentUser.role === "Station Manager")  return <PartnerHome user={currentUser} setActiveView={navTo} />;   // routes to Franchisee / Site Host / Managed dashboards, or the operator ManagerDashboard
    if (currentUser.role === "Admin")            return <AdminDashboard user={currentUser} setActiveView={navTo} />;
    return null;
  };

  if (restoringSession) {
    return <RestoringSpinner />;
  }

  if (showAnim) return <WelcomeAnimation user={currentUser} totals={animTotals} onComplete={handleAnimDone} />;

  return (
    <Suspense fallback={<WelcomeLoader compact />}>
    <Routes>
      <Route path="/pricing" element={<Pricing />} />
      <Route path="/plans" element={protectedPage(<ManagerPlans />, ["Station Manager"])} />
      <Route path="/franchise" element={<Franchise />} />
      <Route path="/chargers" element={<FindChargers />} />
      <Route path="/how-to-charge" element={<HowToCharge />} />
      <Route path="/set-up-charger" element={<SetUpCharger />} />
      <Route path="/blog" element={<BlogIndex />} />
      <Route path="/blog/:slug" element={<BlogPost />} />
      {["privacy", "terms", "refund-policy", "payment-terms", "settlement-policy"].map(k => <Route key={k} path={`/${k}`} element={<Legal page={k} />} />)}
      <Route path="/login" element={
        currentUser ? <Navigate to={needsCarSetup ? "/car-setup" : "/dashboard"} replace /> : <Login onLogin={handleLogin} onNavigate={goAuth} />
      } />
      <Route path="/register" element={
        currentUser ? <Navigate to={needsCarSetup ? "/car-setup" : "/dashboard"} replace /> : <Register onLogin={handleLogin} onNavigate={goAuth} />
      } />

      {/* Public — an invitee has no account password yet, so this must
          never be behind the auth guard. */}
      <Route path="/accept-invite" element={<AcceptInvite />} />

      <Route path="/car-setup" element={
        !currentUser ? <Navigate to="/login" replace /> :
        !needsCarSetup ? <Navigate to="/dashboard" replace /> : (
          <CarSelection user={currentUser} onCarSaved={handleCarSaved} onLogout={handleLogout} />
        )
      } />

      <Route path="/dashboard"     element={protectedPage(dashboardForRole())} />
      <Route path="/stations"      element={protectedPage(<FindStations user={currentUser} activeBooking={activeBooking} onViewStation={s => navigate(`/stations/${s._id}`)} />, ["User"])} />
      <Route path="/stations/:stationId" element={protectedPage(<StationDetailRoute user={currentUser} onConfirmBooking={handleConfirmBooking} activeBooking={activeBooking} />, ["User"])} />
      <Route path="/live-session"  element={protectedPage(<LiveSessionPage user={currentUser} onCancelBooking={handleCancelBooking} setActiveView={navTo} />, ["User"])} />
      <Route path="/bookings"      element={protectedPage(<BookingsPage user={currentUser} />, ["User"])} />
      <Route path="/vehicles"      element={protectedPage(<VehicleManager onUserUpdated={handleUserUpdate} />, ["User"])} />
      <Route path="/fleet"          element={protectedPage(<FleetHub user={currentUser} />, ["User"])} />
      <Route path="/trip-planner"   element={protectedPage(<TripPlanner user={currentUser} />, ["User"])} />
      <Route path="/invoices"      element={protectedPage(<InvoicesPage user={currentUser} />, ["User"])} />
      <Route path="/wallet"        element={protectedPage(<WalletPage user={currentUser} onUserUpdate={handleUserUpdate} />, ["User"])} />
      <Route path="/support"       element={protectedPage(<SupportPage user={currentUser} />)} />
      <Route path="/profile"       element={protectedPage(<ProfilePage user={currentUser} onUserUpdate={handleUserUpdate} setActiveView={navTo} onLogout={handleLogout} />)} />
      <Route path="/analytics"     element={protectedPage(
        currentUser?.role === "Station Manager" ? <ManagerAnalytics user={currentUser} /> : <AnalyticsView setActiveView={navTo} />,
        ["Station Manager", "Admin"]
      )} />
      <Route path="/admin/email-log" element={protectedPage(<AdminEmailLog />, ["Admin"])} />
      <Route path="/admin/users"    element={protectedPage(<AdminUsers />, ["Admin"])} />
      <Route path="/admin/stations" element={protectedPage(<AdminStations />, ["Admin"])} />
      <Route path="/admin/platform-settings" element={protectedPage(<AdminPlatformSettings />, ["Admin"])} />
      <Route path="/admin/franchise-leads" element={protectedPage(<AdminFranchiseLeads />, ["Admin"])} />
      <Route path="/admin/audit-log" element={protectedPage(<AdminAuditLog />, ["Admin"])} />
      <Route path="/admin/settlements" element={protectedPage(<AdminSettlements />, ["Admin"])} />
      <Route path="/admin/fleet-plans" element={protectedPage(<AdminFleetPlans />, ["Admin"])} />
      <Route path="/admin/agreements" element={protectedPage(<AdminAgreements />, ["Admin"])} />
      <Route path="/fleet-optimizer" element={protectedPage(<FleetOptimizer user={currentUser} />, ["Station Manager"])} />

      <Route path="/" element={currentUser ? <Navigate to="/dashboard" replace /> : <Home />} />
      <Route path="/about"   element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/partner" element={<Partner />} />
      <Route path="*" element={<Navigate to={currentUser ? "/dashboard" : "/login"} replace />} />
    </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="text-white min-h-screen" style={{ fontFamily: "inherit" }}>
        <AnimatedBackground />
        <div className="relative z-10"><EmailComposerProvider><AppRoutes /></EmailComposerProvider></div>
        <Toaster
          position="top-right"
          toastOptions={{
            style: { background: "rgba(9,16,13,0.95)", color: "#fff", border: "1px solid rgba(255,255,255,0.1)", fontSize: "14px" },
            success: { iconTheme: { primary: "#22E07A", secondary: "#07100c" } },
            error:   { iconTheme: { primary: "#ef4444", secondary: "#07100c" } },
          }}
        />
        <style>{`
          * { box-sizing: border-box }
          ::-webkit-scrollbar { width: 4px }
          ::-webkit-scrollbar-track { background: rgba(255,255,255,0.02) }
          ::-webkit-scrollbar-thumb { background: rgba(34,224,122,0.25); border-radius: 2px }
          select option { background: #0F1928; color: white }
          .leaflet-popup-content-wrapper, .leaflet-popup-tip { background: transparent !important; box-shadow: none !important }
          .cw-popup .leaflet-popup-content-wrapper { border-radius: 12px }
          input[type=range]::-webkit-slider-thumb { cursor: pointer }
        `}</style>
      </div>
    </BrowserRouter>
  );
}
