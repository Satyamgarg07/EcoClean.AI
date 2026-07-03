import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { formatErr } from "@/lib/api";
import { Leaf, Mail, Lock } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      const u = await login(email, password);
      if (u.role === "admin") nav("/admin");
      else if (u.role === "collector") nav("/collector");
      else nav("/citizen");
    } catch (e) {
      setError(formatErr(e.response?.data?.detail) || e.message);
    } finally { setBusy(false); }
  };

  const demo = (r) => {
    if (r === "admin") { setEmail("admin@ecoclean.ai"); setPassword("Admin@123"); }
    if (r === "collector") { setEmail("collector@ecoclean.ai"); setPassword("Collector@123"); }
    if (r === "citizen") { setEmail("citizen@ecoclean.ai"); setPassword("Citizen@123"); }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 relative grain">
      <div className="hidden lg:block relative overflow-hidden bg-primary">
        <div className="aurora"></div>
        <img alt="" src="https://images.unsplash.com/photo-1600399507991-c9f51bc7cc2f?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NjZ8MHwxfHNlYXJjaHwyfHxjbGVhbiUyMHBhcmslMjBuYXR1cmUlMjBzdW5zZXR8ZW58MHx8fHwxNzgzMDYzNDIxfDA&ixlib=rb-4.1.0&q=85" className="absolute inset-0 w-full h-full object-cover opacity-40" />
        <div className="relative z-10 p-12 h-full flex flex-col justify-between text-white">
          <Link to="/" className="flex items-center gap-2 w-fit">
            <div className="w-10 h-10 rounded-full bg-white grid place-items-center text-primary"><Leaf className="w-5 h-5"/></div>
            <span className="font-heading font-bold text-xl">EcoClean.AI</span>
          </Link>
          <div>
            <h2 className="font-heading text-4xl font-bold tracking-tight">Welcome back.</h2>
            <p className="mt-3 text-white/80 max-w-md">Continue building a cleaner community, one report at a time.</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-12">
        <form onSubmit={submit} className="w-full max-w-md" data-testid="login-form">
          <h1 className="font-heading text-3xl font-bold tracking-tight">Log in</h1>
          <p className="mt-2 text-muted-foreground text-sm">Access your dashboard.</p>

          {error && <div className="mt-4 px-4 py-3 rounded-xl bg-destructive/10 text-destructive text-sm" data-testid="login-error">{error}</div>}

          <label className="block mt-6">
            <span className="text-sm font-medium">Email</span>
            <div className="mt-1 flex items-center gap-2 border rounded-2xl px-4 py-3 bg-card focus-within:ring-2 focus-within:ring-primary">
              <Mail className="w-4 h-4 text-muted-foreground"/>
              <input required type="email" value={email} onChange={e=>setEmail(e.target.value)}
                data-testid="login-email"
                className="flex-1 bg-transparent outline-none text-sm" placeholder="you@example.com"/>
            </div>
          </label>
          <label className="block mt-4">
            <span className="text-sm font-medium">Password</span>
            <div className="mt-1 flex items-center gap-2 border rounded-2xl px-4 py-3 bg-card focus-within:ring-2 focus-within:ring-primary">
              <Lock className="w-4 h-4 text-muted-foreground"/>
              <input required type="password" value={password} onChange={e=>setPassword(e.target.value)}
                data-testid="login-password"
                className="flex-1 bg-transparent outline-none text-sm" placeholder="••••••••"/>
            </div>
          </label>

          <button type="submit" disabled={busy}
            data-testid="login-submit"
            className="mt-6 w-full py-3 rounded-full bg-primary text-primary-foreground font-semibold hover:-translate-y-0.5 transition disabled:opacity-60">
            {busy ? "Signing in..." : "Log in"}
          </button>

          {/* REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH */}
          <button type="button" onClick={()=>{
            const redirectUrl = window.location.origin + "/dashboard";
            window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
          }} data-testid="google-signin"
            className="mt-3 w-full py-3 rounded-full bg-card border font-semibold hover:bg-secondary transition flex items-center justify-center gap-2">
            <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            Continue with Google
          </button>

          <div className="mt-6 rounded-2xl border bg-secondary/40 p-4">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Try a demo account</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={()=>demo("citizen")} data-testid="demo-citizen"
                className="px-3 py-1.5 rounded-full text-xs bg-card border hover:bg-primary hover:text-primary-foreground transition">Citizen</button>
              <button type="button" onClick={()=>demo("collector")} data-testid="demo-collector"
                className="px-3 py-1.5 rounded-full text-xs bg-card border hover:bg-primary hover:text-primary-foreground transition">Collector</button>
              <button type="button" onClick={()=>demo("admin")} data-testid="demo-admin"
                className="px-3 py-1.5 rounded-full text-xs bg-card border hover:bg-primary hover:text-primary-foreground transition">Admin</button>
            </div>
          </div>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            No account? <Link to="/register" data-testid="signup-link" className="text-primary font-semibold">Sign up</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
