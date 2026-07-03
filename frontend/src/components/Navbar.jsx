import React from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useNotif } from "@/context/NotifContext";
import { Leaf, Sun, Moon, Bell, LogOut, Menu, X } from "lucide-react";

export default function Navbar() {
  const { user, logout, theme, toggleTheme } = useAuth();
  const { count } = useNotif();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = React.useState(false);

  const links = [];
  if (user && user.role === "citizen") links.push({ to: "/citizen", label: "My Reports" });
  if (user && user.role === "collector") links.push({ to: "/collector", label: "Tasks" });
  if (user && user.role === "admin") links.push({ to: "/admin", label: "Admin" });
  if (user) links.push({ to: "/map", label: "Map" });
  if (user) links.push({ to: "/achievements", label: "Achievements" });
  links.push({ to: "/leaderboard", label: "Leaderboard" });
  links.push({ to: "/schedules", label: "Events" });
  if (!user) links.push({ to: "/volunteer", label: "Volunteer" });

  return (
    <header className="sticky top-4 z-40 mx-auto max-w-7xl px-4 sm:px-6">
      <nav className="glass rounded-full flex items-center justify-between px-5 py-3" data-testid="main-navbar">
        <Link to="/" data-testid="logo-link" className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-full bg-primary grid place-items-center text-primary-foreground">
            <Leaf className="w-5 h-5" />
          </div>
          <span className="font-heading font-bold text-lg tracking-tight">EcoClean<span className="text-primary">.AI</span></span>
        </Link>

        <div className="hidden md:flex items-center gap-1">
          {links.map(l => (
            <Link key={l.to} to={l.to}
              data-testid={`nav-${l.label.toLowerCase().replace(/\s/g,'-')}`}
              className={`px-4 py-2 rounded-full text-sm font-medium transition ${loc.pathname===l.to ? "bg-primary/10 text-primary" : "hover:bg-secondary"}`}>
              {l.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button onClick={toggleTheme} data-testid="theme-toggle-btn"
            className="w-9 h-9 rounded-full hover:bg-secondary grid place-items-center">
            {theme==="dark" ? <Sun className="w-4 h-4"/> : <Moon className="w-4 h-4"/>}
          </button>
          {user ? (
            <>
              <Link to="/notifications" data-testid="nav-notifications"
                className="w-9 h-9 rounded-full hover:bg-secondary grid place-items-center relative">
                <Bell className="w-4 h-4" />
                {count > 0 && (
                  <span data-testid="unread-badge"
                    className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold grid place-items-center leading-none">
                    {count > 9 ? "9+" : count}
                  </span>
                )}
              </Link>
              <div className="hidden sm:flex items-center gap-2 pl-2 pr-1 border-l ml-1">
                <Link to="/settings" data-testid="nav-settings" className="text-right group">
                  <div className="text-xs font-semibold group-hover:text-primary transition" data-testid="user-name">{user.name}</div>
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wider" data-testid="user-role">{user.role}</div>
                </Link>
                <button onClick={async ()=>{await logout(); nav("/");}}
                  data-testid="logout-btn"
                  className="w-9 h-9 rounded-full hover:bg-secondary grid place-items-center">
                  <LogOut className="w-4 h-4"/>
                </button>
              </div>
            </>
          ) : (
            <>
              <Link to="/login" data-testid="nav-login" className="px-4 py-2 rounded-full text-sm hover:bg-secondary">Log in</Link>
              <Link to="/register" data-testid="nav-signup" className="px-4 py-2 rounded-full text-sm bg-primary text-primary-foreground hover:bg-primary/90">Get started</Link>
            </>
          )}
          <button className="md:hidden w-9 h-9 grid place-items-center" onClick={()=>setOpen(!open)} data-testid="mobile-menu-btn">
            {open ? <X className="w-4 h-4"/> : <Menu className="w-4 h-4"/>}
          </button>
        </div>
      </nav>
      {open && (
        <div className="md:hidden glass rounded-2xl mt-2 p-3 flex flex-col gap-1" data-testid="mobile-menu">
          {links.map(l => (
            <Link key={l.to} to={l.to} onClick={()=>setOpen(false)}
              className="px-4 py-2 rounded-full text-sm hover:bg-secondary">{l.label}</Link>
          ))}
        </div>
      )}
    </header>
  );
}
