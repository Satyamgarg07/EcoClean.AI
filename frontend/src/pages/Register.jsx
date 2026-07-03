import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { formatErr } from "@/lib/api";
import { Leaf, User, Mail, Lock, Users, Truck } from "lucide-react";

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "citizen" });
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

          <button type="submit" disabled={busy}
            data-testid="register-submit"
            className="mt-6 w-full py-3 rounded-full bg-primary text-primary-foreground font-semibold hover:-translate-y-0.5 transition disabled:opacity-60">
            {busy ? "Creating..." : "Create account"}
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
