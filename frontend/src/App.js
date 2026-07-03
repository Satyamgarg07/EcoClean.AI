import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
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

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/dashboard" element={<DashboardRouter />} />
          <Route path="/citizen" element={<Protected roles={["citizen", "admin"]}><CitizenDashboard /></Protected>} />
          <Route path="/collector" element={<Protected roles={["collector", "admin"]}><CollectorDashboard /></Protected>} />
          <Route path="/admin" element={<Protected roles={["admin"]}><AdminDashboard /></Protected>} />
          <Route path="/map" element={<Protected><MapView /></Protected>} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/notifications" element={<Protected><Notifications /></Protected>} />
          <Route path="/reports/:id" element={<Protected><ReportDetail /></Protected>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
