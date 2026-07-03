import React from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { NotifProvider } from "@/context/NotifContext";
import Landing from "@/pages/Landing";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import CitizenDashboard from "@/pages/CitizenDashboard";
import CollectorDashboard from "@/pages/CollectorDashboard";
import AdminDashboard from "@/pages/AdminDashboard";
import MapView from "@/pages/MapView";
import Leaderboard from "@/pages/Leaderboard";
import Notifications from "@/pages/Notifications";
import ReportDetail from "@/pages/ReportDetail";
import Volunteer from "@/pages/Volunteer";
import Schedules from "@/pages/Schedules";
import AuthCallback from "@/pages/AuthCallback";
import Achievements from "@/pages/Achievements";
import ImpactCard from "@/pages/ImpactCard";
import Settings from "@/pages/Settings";
import "@/index.css";

function Protected({ children, roles }) {
  const { user } = useAuth();
  if (user === null) return <div className="min-h-screen grid place-items-center"><div className="animate-pulse text-muted-foreground">Loading...</div></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function DashboardRouter() {
  const { user } = useAuth();
  if (user === null) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "admin") return <Navigate to="/admin" replace />;
  if (user.role === "collector") return <Navigate to="/collector" replace />;
  return <Navigate to="/citizen" replace />;
}

function AppRouter() {
  const loc = useLocation();
  // Emergent OAuth returns with #session_id=... — handle it first before other routes
  if (loc.hash && loc.hash.includes("session_id=")) {
    return <AuthCallback />;
  }
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/volunteer" element={<Volunteer />} />
      <Route path="/schedules" element={<Schedules />} />
      <Route path="/impact/:id" element={<ImpactCard />} />
      <Route path="/dashboard" element={<DashboardRouter />} />
      <Route path="/citizen" element={<Protected roles={["citizen", "admin"]}><CitizenDashboard /></Protected>} />
      <Route path="/collector" element={<Protected roles={["collector", "admin"]}><CollectorDashboard /></Protected>} />
      <Route path="/admin" element={<Protected roles={["admin"]}><AdminDashboard /></Protected>} />
      <Route path="/map" element={<Protected><MapView /></Protected>} />
      <Route path="/achievements" element={<Protected><Achievements /></Protected>} />
      <Route path="/settings" element={<Protected><Settings /></Protected>} />
      <Route path="/leaderboard" element={<Leaderboard />} />
      <Route path="/notifications" element={<Protected><Notifications /></Protected>} />
      <Route path="/reports/:id" element={<Protected><ReportDetail /></Protected>} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <NotifProvider>
        <BrowserRouter>
          <AppRouter />
          <Toaster position="top-right" richColors closeButton />
        </BrowserRouter>
      </NotifProvider>
    </AuthProvider>
  );
}
