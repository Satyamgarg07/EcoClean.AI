import React, { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import api, { formatErr } from "@/lib/api";
import { Shield, User, CheckCircle2 } from "lucide-react";

export default function Settings() {
  const { user, refreshUser } = useAuth();
  const [share, setShare] = useState(true);
  const [emailOn, setEmailOn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) {
      setShare(user.share_name_publicly !== false);
      setEmailOn(user.email_notifications !== false);
    }
  }, [user?.id]);

  const save = async () => {
    setBusy(true); setError(""); setSaved(false);
    try {
      await api.post("/users/me/privacy", { share_name_publicly: share, email_notifications: emailOn });
      await refreshUser();
      setSaved(true); setTimeout(()=>setSaved(false), 2500);
    } catch (e) {
      setError(formatErr(e.response?.data?.detail) || e.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen pb-16">
      <Navbar/>
      <div className="max-w-2xl mx-auto px-4 sm:px-6 mt-10">
        <div className="mb-8">
          <div className="text-primary font-mono text-sm uppercase tracking-widest mb-1">Account</div>
          <h1 className="font-heading text-4xl font-bold tracking-tight">Settings</h1>
        </div>

        <div className="rounded-3xl bg-card border p-6 mb-6" data-testid="privacy-card">
          <div className="flex items-start gap-3 mb-5">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary grid place-items-center flex-shrink-0">
              <Shield className="w-5 h-5"/>
            </div>
            <div>
              <h2 className="font-heading font-bold text-lg">Public impact cards</h2>
              <p className="text-sm text-muted-foreground mt-1">Choose whether your name appears on shareable impact cards for your reports.</p>
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 p-4 rounded-2xl border cursor-pointer hover:bg-secondary/40 transition">
            <div>
              <div className="font-semibold text-sm">Show my name publicly</div>
              <div className="text-xs text-muted-foreground">If off, cards display "An eco warrior" instead.</div>
            </div>
            <input type="checkbox" checked={share} onChange={e=>setShare(e.target.checked)}
              data-testid="privacy-toggle"
              className="w-5 h-5 accent-primary"/>
          </label>

          <label className="mt-3 flex items-center justify-between gap-4 p-4 rounded-2xl border cursor-pointer hover:bg-secondary/40 transition">
            <div>
              <div className="font-semibold text-sm">Weekly digest email</div>
              <div className="text-xs text-muted-foreground">Get a beautifully-formatted recap of your impact every Sunday.</div>
            </div>
            <input type="checkbox" checked={emailOn} onChange={e=>setEmailOn(e.target.checked)}
              data-testid="email-toggle"
              className="w-5 h-5 accent-primary"/>
          </label>

          {error && <div className="mt-3 px-3 py-2 rounded-xl bg-destructive/10 text-destructive text-sm">{error}</div>}

          <button onClick={save} disabled={busy}
            data-testid="save-privacy-btn"
            className="mt-4 px-6 py-2.5 rounded-full bg-primary text-primary-foreground font-semibold hover:-translate-y-0.5 transition disabled:opacity-60 inline-flex items-center gap-2">
            {busy ? "Saving..." : saved ? <><CheckCircle2 className="w-4 h-4"/> Saved</> : "Save changes"}
          </button>
        </div>

        <div className="rounded-3xl bg-card border p-6">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-secondary text-foreground grid place-items-center flex-shrink-0">
              <User className="w-5 h-5"/>
            </div>
            <div>
              <h2 className="font-heading font-bold text-lg">Account</h2>
              <p className="text-sm text-muted-foreground mt-1">{user?.email}</p>
              <p className="text-xs text-muted-foreground mt-1 uppercase tracking-widest font-mono">{user?.role}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
