import React, { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import api, { formatErr } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Calendar, MapPin, Plus, Trash2 } from "lucide-react";

export default function Schedules() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ title:"", location:"", date:"", description:"" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = async () => { const { data } = await api.get("/schedules"); setItems(data); };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault(); setBusy(true); setError("");
    try {
      await api.post("/schedules", form);
      setForm({ title:"", location:"", date:"", description:"" });
      load();
    } catch (e) { setError(formatErr(e.response?.data?.detail) || e.message); }
    finally { setBusy(false); }
  };
  const del = async (id) => { await api.delete(`/schedules/${id}`); load(); };

  return (
    <div className="min-h-screen pb-16">
      <Navbar/>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-10">
        <div className="mb-6">
          <div className="text-primary font-mono text-sm uppercase tracking-widest mb-1">Community events</div>
          <h1 className="font-heading text-4xl font-bold tracking-tight">Cleanup schedule</h1>
        </div>

        {user?.role === "admin" && (
          <form onSubmit={create} className="rounded-3xl bg-card border p-6 mb-6" data-testid="schedule-form">
            <div className="font-heading font-bold mb-4 flex items-center gap-2"><Plus className="w-5 h-5"/>Create event</div>
            {error && <div className="mb-3 px-3 py-2 rounded-xl bg-destructive/10 text-destructive text-sm">{error}</div>}
            <div className="grid sm:grid-cols-2 gap-3">
              <input required placeholder="Title (e.g. Yamuna River Cleanup)" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}
                data-testid="sched-title"
                className="p-3 rounded-2xl border bg-card text-sm outline-none focus:ring-2 focus:ring-primary"/>
              <input required placeholder="Location" value={form.location} onChange={e=>setForm({...form,location:e.target.value})}
                data-testid="sched-location"
                className="p-3 rounded-2xl border bg-card text-sm outline-none focus:ring-2 focus:ring-primary"/>
              <input required type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}
                data-testid="sched-date"
                className="p-3 rounded-2xl border bg-card text-sm outline-none focus:ring-2 focus:ring-primary"/>
              <input placeholder="Short description" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}
                data-testid="sched-desc"
                className="p-3 rounded-2xl border bg-card text-sm outline-none focus:ring-2 focus:ring-primary"/>
            </div>
            <button type="submit" disabled={busy}
              data-testid="sched-submit"
              className="mt-4 px-6 py-2.5 rounded-full bg-primary text-primary-foreground font-semibold hover:-translate-y-0.5 transition disabled:opacity-60">
              {busy ? "Creating..." : "Publish event"}
            </button>
          </form>
        )}

        <div className="space-y-3" data-testid="schedule-list">
          {items.length === 0 && <div className="p-8 text-center text-muted-foreground rounded-3xl border">No upcoming events yet.</div>}
          {items.map(s => (
            <div key={s.id} className="rounded-2xl bg-card border p-5 flex items-start gap-4" data-testid={`sched-${s.id}`}>
              <div className="w-14 h-14 rounded-2xl bg-primary/10 grid place-items-center text-primary flex-shrink-0">
                <Calendar className="w-6 h-6"/>
              </div>
              <div className="flex-1">
                <div className="font-heading font-bold text-lg">{s.title}</div>
                <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1"><MapPin className="w-3 h-3"/>{s.location} · {new Date(s.date).toLocaleDateString(undefined, { weekday:'short', month:'short', day:'numeric', year:'numeric'})}</div>
                {s.description && <p className="mt-2 text-sm text-muted-foreground">{s.description}</p>}
              </div>
              {user?.role==="admin" && (
                <button onClick={()=>del(s.id)} data-testid={`del-sched-${s.id}`}
                  className="w-9 h-9 rounded-full hover:bg-destructive/10 text-destructive grid place-items-center">
                  <Trash2 className="w-4 h-4"/>
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
