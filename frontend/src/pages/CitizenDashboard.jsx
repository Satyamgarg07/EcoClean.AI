import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import ReportUpload from "@/components/ReportUpload";
import { useAuth } from "@/context/AuthContext";
import api from "@/lib/api";
import { Trophy, Award, TrendingUp, MapPin, Sparkles } from "lucide-react";

const statusColors = {
  pending: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
  assigned: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  completed: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  rejected: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
};

export default function CitizenDashboard() {
  const { user, refreshUser } = useAuth();
  const [reports, setReports] = useState([]);
  const [leaders, setLeaders] = useState([]);

  const load = async () => {
    const [{ data: r }, { data: l }] = await Promise.all([
      api.get("/reports?mine=true"),
      api.get("/leaderboard"),
    ]);
    setReports(r); setLeaders(l);
  };
  useEffect(()=>{ load(); }, []);

  const onCreated = async () => { await load(); refreshUser(); };

  return (
    <div className="min-h-screen pb-16">
      <Navbar />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <div className="text-primary font-mono text-sm uppercase tracking-widest mb-1">Citizen dashboard</div>
            <h1 className="font-heading text-4xl font-bold tracking-tight">Hello, {user?.name?.split(' ')[0]} 👋</h1>
          </div>
          <div className="flex gap-4">
            <StatCard icon={Trophy} label="Eco Points" value={user?.eco_points ?? 0} tone="primary" testid="stat-points"/>
            <StatCard icon={Award} label="Badges" value={(user?.badges||[]).length} tone="amber" testid="stat-badges"/>
            <StatCard icon={TrendingUp} label="Reports" value={reports.length} tone="secondary" testid="stat-reports"/>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <ReportUpload onCreated={onCreated}/>

            <div className="rounded-3xl bg-card border p-6" data-testid="my-reports-section">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-heading text-xl font-bold">My reports</h3>
                <Link to="/map" className="text-sm text-primary font-semibold">View on map →</Link>
              </div>
              {reports.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground text-sm">No reports yet. Submit your first above!</div>
              ) : (
                <div className="grid md:grid-cols-2 gap-3">
                  {reports.map(r => (
                    <Link to={`/reports/${r.id}`} key={r.id} data-testid={`report-${r.id}`}
                      className="p-4 rounded-2xl border hover:shadow-md hover:-translate-y-0.5 transition bg-card">
                      <div className="flex items-start justify-between mb-2">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold capitalize ${statusColors[r.status] || "bg-secondary"}`}>{r.status}</span>
                        <span className="text-[10px] font-mono text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</span>
                      </div>
                      <div className="font-semibold text-sm capitalize">{r.ai?.waste_type || "Waste"} · {r.ai?.estimated_size}</div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                        <MapPin className="w-3 h-3"/>{r.address?.slice(0,50) || `${r.latitude?.toFixed(3)}, ${r.longitude?.toFixed(3)}`}
                      </div>
                      <div className="mt-2 flex items-center gap-1 text-xs">
                        <Sparkles className="w-3 h-3 text-primary"/>
                        <span className="text-muted-foreground line-clamp-1">{r.ai?.summary}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-3xl bg-gradient-to-br from-primary to-emerald-700 p-6 text-white">
              <Trophy className="w-8 h-8 mb-2 opacity-80"/>
              <div className="font-heading text-3xl font-bold" data-testid="user-points-display">{user?.eco_points ?? 0} pts</div>
              <div className="text-white/80 text-sm mt-1">Keep reporting to level up!</div>
              {(user?.badges || []).length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2" data-testid="user-badges">
                  {(user.badges || []).map((b, i) => (
                    <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-white/20 backdrop-blur">{b}</span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-card border p-6" data-testid="emergency-card">
              <div className="flex items-center gap-2 text-red-500 mb-2">
                <span className="text-lg">🚨</span>
                <div className="font-heading font-bold">Emergency cleanup</div>
              </div>
              <p className="text-sm text-muted-foreground">Spot something urgent? Flag your latest report as emergency to alert all nearby collectors instantly.</p>
              {reports.filter(r=>r.status==="pending").slice(0,1).map(r => (
                <button key={r.id}
                  onClick={async()=>{ await import("@/lib/api").then(m=>m.default.post(`/reports/${r.id}/emergency`)); load(); }}
                  data-testid={`emergency-btn-${r.id}`}
                  className="mt-3 w-full py-2.5 rounded-full bg-red-500 text-white font-semibold hover:bg-red-600 transition">
                  Flag as emergency
                </button>
              ))}
            </div>

            <div className="rounded-3xl bg-card border p-6" data-testid="leaderboard-preview">
              <h3 className="font-heading text-lg font-bold mb-4">Top eco warriors</h3>
              <div className="space-y-3">
                {leaders.slice(0,5).map((u,i) => (
                  <div key={u.id} className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-full grid place-items-center font-mono font-bold text-sm
                      ${i===0?"bg-amber-400 text-white":i===1?"bg-slate-300 text-white":i===2?"bg-amber-700 text-white":"bg-secondary"}`}>{i+1}</div>
                    <div className="flex-1 truncate text-sm font-medium">{u.name}</div>
                    <div className="font-mono font-bold text-primary text-sm">{u.eco_points}</div>
                  </div>
                ))}
                {leaders.length===0 && <div className="text-sm text-muted-foreground text-center py-4">No entries yet.</div>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({icon:Icon, label, value, tone, testid}) {
  return (
    <div className="rounded-2xl bg-card border px-5 py-3 flex items-center gap-3" data-testid={testid}>
      <div className={`w-10 h-10 rounded-xl grid place-items-center 
        ${tone==="primary"?"bg-primary/10 text-primary":tone==="amber"?"bg-amber-500/10 text-amber-500":"bg-secondary text-foreground"}`}>
        <Icon className="w-5 h-5"/>
      </div>
      <div>
        <div className="font-mono font-bold text-xl leading-none">{value}</div>
        <div className="text-xs text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}
