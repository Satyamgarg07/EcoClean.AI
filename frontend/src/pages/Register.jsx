import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { formatErr } from "@/lib/api";
import { Leaf, User, Mail, Lock, Users, Truck } from "lucide-react";

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "citizen", share_name_publicly: true });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      const u = await register(form);
      nav(u.role === "collector" ? "/collector" : "/citizen");
    } catch (e) {
      setError(formatErr(e.response?.data?.detail) || e.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 relative grain">
      <div className="flex items-center justify-center p-6 sm:p-12 order-2 lg:order-1">
        <form onSubmit={submit} className="w-full max-w-md" data-testid="register-form">
          <h1 className="font-heading text-3xl font-bold tracking-tight">Create account</h1>
          <p className="mt-2 text-muted-foreground text-sm">Join the movement.</p>

          {error && <div className="mt-4 px-4 py-3 rounded-xl bg-destructive/10 text-destructive text-sm" data-testid="register-error">{error}</div>}

          <div className="mt-6 grid grid-cols-2 gap-3">
            <button type="button" onClick={()=>setForm({...form, role:"citizen"})}
              data-testid="role-citizen"
              className={`p-4 rounded-2xl border text-left transition ${form.role==="citizen" ? "border-primary bg-primary/5 ring-2 ring-primary" : "hover:bg-secondary"}`}>
              <Users className="w-5 h-5 text-primary mb-2"/>
              <div className="font-semibold text-sm">Citizen</div>
              <div className="text-xs text-muted-foreground">Report waste, earn points</div>
            </button>
            <button type="button" onClick={()=>setForm({...form, role:"collector"})}
              data-testid="role-collector"
              className={`p-4 rounded-2xl border text-left transition ${form.role==="collector" ? "border-primary bg-primary/5 ring-2 ring-primary" : "hover:bg-secondary"}`}>
              <Truck className="w-5 h-5 text-primary mb-2"/>
              <div className="font-semibold text-sm">Collector</div>
              <div className="text-xs text-muted-foreground">Accept & complete tasks</div>
            </button>
          </div>

          <label className="block mt-4">
            <span className="text-sm font-medium">Full name</span>
            <div className="mt-1 flex items-center gap-2 border rounded-2xl px-4 py-3 bg-card focus-within:ring-2 focus-within:ring-primary">
              <User className="w-4 h-4 text-muted-foreground"/>
              <input required value={form.name} onChange={e=>setForm({...form, name:e.target.value})}
                data-testid="register-name"
                className="flex-1 bg-transparent outline-none text-sm" placeholder="Alex Green"/>
            </div>
          </label>
          <label className="block mt-4">
            <span className="text-sm font-medium">Email</span>
            <div className="mt-1 flex items-center gap-2 border rounded-2xl px-4 py-3 bg-card focus-within:ring-2 focus-within:ring-primary">
              <Mail className="w-4 h-4 text-muted-foreground"/>
              <input required type="email" value={form.email} onChange={e=>setForm({...form, email:e.target.value})}
                data-testid="register-email"
                className="flex-1 bg-transparent outline-none text-sm" placeholder="you@example.com"/>
            </div>
          </label>
          <label className="block mt-4">
            <span className="text-sm font-medium">Password</span>
            <div className="mt-1 flex items-center gap-2 border rounded-2xl px-4 py-3 bg-card focus-within:ring-2 focus-within:ring-primary">
              <Lock className="w-4 h-4 text-muted-foreground"/>
              <input required type="password" minLength={6} value={form.password} onChange={e=>setForm({...form, password:e.target.value})}
                data-testid="register-password"
                className="flex-1 bg-transparent outline-none text-sm" placeholder="min 6 chars"/>
            </div>
          </label>

          <label className="mt-4 flex items-start gap-3 p-3 rounded-2xl border cursor-pointer hover:bg-secondary/40 transition">
            <input type="checkbox" checked={form.share_name_publicly} onChange={e=>setForm({...form, share_name_publicly:e.target.checked})}
              data-testid="register-share-name" className="mt-0.5 w-4 h-4 accent-primary"/>
            <div>
              <div className="text-sm font-medium">Show my name on shareable impact cards</div>
              <div className="text-xs text-muted-foreground">Uncheck to appear as "An eco warrior". Editable later in Settings.</div>
            </div>
          </label>

          <button type="submit" disabled={busy}
            data-testid="register-submit"
            className="mt-6 w-full py-3 rounded-full bg-primary text-primary-foreground font-semibold hover:-translate-y-0.5 transition disabled:opacity-60">
            {busy ? "Creating..." : "Create account"}
          </button>

          {/* REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH */}
          <button type="button" onClick={()=>{
            const redirectUrl = window.location.origin + "/dashboard";
            window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
          }} data-testid="google-signup"
            className="mt-3 w-full py-3 rounded-full bg-card border font-semibold hover:bg-secondary transition flex items-center justify-center gap-2">
            <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            Sign up with Google
          </button>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account? <Link to="/login" className="text-primary font-semibold">Log in</Link>
          </p>
        </form>
      </div>

      <div className="hidden lg:block relative overflow-hidden bg-primary order-1 lg:order-2">
        <div className="aurora"></div>
        <img alt="" src="https://images.pexels.com/photos/12321610/pexels-photo-12321610.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940" className="absolute inset-0 w-full h-full object-cover opacity-30" />
        <div className="relative z-10 p-12 h-full flex flex-col justify-between text-white">
          <Link to="/" className="flex items-center gap-2 w-fit">
            <div className="w-10 h-10 rounded-full bg-white grid place-items-center text-primary"><Leaf className="w-5 h-5"/></div>
            <span className="font-heading font-bold text-xl">EcoClean.AI</span>
          </Link>
          <div>
            <h2 className="font-heading text-4xl font-bold tracking-tight">Every report matters.</h2>
            <p className="mt-3 text-white/80 max-w-md">Turn a photo into real-world impact — for your city and the planet.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
