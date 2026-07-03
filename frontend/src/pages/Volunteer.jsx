import React, { useState } from "react";
import Navbar from "@/components/Navbar";
import api, { formatErr } from "@/lib/api";
import { Users, CheckCircle2 } from "lucide-react";

export default function Volunteer() {
  const [form, setForm] = useState({ name:"", email:"", phone:"", city:"", availability:"weekends", ngo:"", message:"" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await api.post("/volunteers", form);
      setDone(true);
    } catch (e) { setError(formatErr(e.response?.data?.detail) || e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen pb-16">
      <Navbar />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 mt-10">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary text-sm font-medium mb-4">
            <Users className="w-4 h-4"/> Join the movement
          </div>
          <h1 className="font-heading text-4xl font-bold tracking-tight">Become a volunteer</h1>
          <p className="mt-3 text-muted-foreground max-w-lg mx-auto">NGOs and citizens partnering to organize community cleanups. Sign up and we'll match you with local events.</p>
        </div>

        {done ? (
          <div className="rounded-3xl bg-primary/10 border-2 border-primary/30 p-8 text-center" data-testid="volunteer-success">
            <CheckCircle2 className="w-14 h-14 text-primary mx-auto mb-3"/>
            <h2 className="font-heading text-2xl font-bold">Welcome aboard!</h2>
            <p className="mt-2 text-sm text-muted-foreground">We'll reach out with upcoming events in your city.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="rounded-3xl bg-card border p-6 grid gap-4" data-testid="volunteer-form">
            {error && <div className="px-4 py-3 rounded-xl bg-destructive/10 text-destructive text-sm">{error}</div>}
            <div className="grid sm:grid-cols-2 gap-4">
              <Input label="Full name" value={form.name} onChange={v=>setForm({...form,name:v})} required testid="vol-name"/>
              <Input label="Email" type="email" value={form.email} onChange={v=>setForm({...form,email:v})} required testid="vol-email"/>
              <Input label="Phone" value={form.phone} onChange={v=>setForm({...form,phone:v})} required testid="vol-phone"/>
              <Input label="City" value={form.city} onChange={v=>setForm({...form,city:v})} required testid="vol-city"/>
              <div className="sm:col-span-2">
                <label className="text-sm font-medium">Availability</label>
                <select value={form.availability} onChange={e=>setForm({...form, availability:e.target.value})}
                  data-testid="vol-availability"
                  className="mt-1 w-full p-3 rounded-2xl border bg-card text-sm outline-none focus:ring-2 focus:ring-primary">
                  <option value="weekdays">Weekdays</option>
                  <option value="weekends">Weekends</option>
                  <option value="both">Both</option>
                </select>
              </div>
              <Input label="NGO / Organization (optional)" value={form.ngo} onChange={v=>setForm({...form,ngo:v})} testid="vol-ngo"/>
            </div>
            <div>
              <label className="text-sm font-medium">Why do you want to volunteer?</label>
              <textarea rows={3} value={form.message} onChange={e=>setForm({...form,message:e.target.value})}
                data-testid="vol-message"
                className="mt-1 w-full p-3 rounded-2xl border bg-card text-sm outline-none focus:ring-2 focus:ring-primary resize-none"/>
            </div>
            <button type="submit" disabled={busy}
              data-testid="vol-submit"
              className="py-3 rounded-full bg-primary text-primary-foreground font-semibold hover:-translate-y-0.5 transition disabled:opacity-60">
              {busy ? "Submitting..." : "Sign me up"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function Input({label, value, onChange, type="text", required=false, testid}) {
  return (
    <div>
      <label className="text-sm font-medium">{label}</label>
      <input type={type} required={required} value={value} onChange={e=>onChange(e.target.value)}
        data-testid={testid}
        className="mt-1 w-full p-3 rounded-2xl border bg-card text-sm outline-none focus:ring-2 focus:ring-primary"/>
    </div>
  );
}
