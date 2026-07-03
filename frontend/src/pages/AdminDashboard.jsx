import React, { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import api from "@/lib/api";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Users, Truck, Trash2, CheckCircle2, AlertOctagon, XCircle } from "lucide-react";

const COLORS = ["#10B981", "#F59E0B", "#3B82F6", "#8B5CF6", "#EF4444", "#EC4899", "#6B7280"];

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [collectors, setCollectors] = useState([]);

  const load = async () => {
    const [s, a, r, u, c] = await Promise.all([
      api.get("/stats"), api.get("/admin/analytics"),
      api.get("/reports"), api.get("/users"), api.get("/collectors"),
    ]);
    setStats(s.data); setAnalytics(a.data); setReports(r.data);
    setUsers(u.data); setCollectors(c.data);
  };
  useEffect(()=>{ load(); }, []);

  const approve = async (id) => { await api.post(`/reports/${id}/approve`); load(); };
  const reject = async (id) => { await api.post(`/reports/${id}/reject`); load(); };
  const assign = async (id, cid) => { await api.post(`/reports/${id}/assign`, { collector_id: cid }); load(); };

  if (!stats) return <div className="min-h-screen"><Navbar/><div className="p-8 text-center text-muted-foreground">Loading...</div></div>;

  const byType = Object.entries(stats.by_type).map(([name, value]) => ({ name, value }));

  return (
    <div className="min-h-screen pb-16">
      <Navbar />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">
        <div className="mb-8">
          <div className="text-primary font-mono text-sm uppercase tracking-widest mb-1">Admin control</div>
          <h1 className="font-heading text-4xl font-bold tracking-tight">Operations overview</h1>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4 mb-6">
          <Stat icon={Trash2} label="Total" value={stats.total} tone="text-primary" testid="admin-stat-total"/>
          <Stat icon={AlertOctagon} label="Pending" value={stats.pending} tone="text-orange-500" testid="admin-stat-pending"/>
          <Stat icon={Truck} label="Assigned" value={stats.assigned} tone="text-blue-500" testid="admin-stat-assigned"/>
          <Stat icon={CheckCircle2} label="Completed" value={stats.completed} tone="text-green-500" testid="admin-stat-completed"/>
          <Stat icon={Users} label="Citizens" value={stats.citizens} tone="text-purple-500" testid="admin-stat-citizens"/>
          <Stat icon={XCircle} label="Rejected" value={stats.rejected} tone="text-red-500" testid="admin-stat-rejected"/>
        </div>

        <div className="grid lg:grid-cols-3 gap-6 mb-6">
          <div className="lg:col-span-2 rounded-3xl bg-card border p-6">
            <h3 className="font-heading font-bold mb-4">Reports (last 14 days)</h3>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={analytics?.daily || []}>
                <XAxis dataKey="date" tick={{fontSize:10}} tickFormatter={d=>d.slice(5)}/>
                <YAxis tick={{fontSize:10}}/>
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))' }}/>
                <Line type="monotone" dataKey="count" stroke="#10B981" strokeWidth={3} dot={{fill:"#10B981"}}/>
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="rounded-3xl bg-card border p-6">
            <h3 className="font-heading font-bold mb-4">Waste type mix</h3>
            {byType.length ? (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={byType} dataKey="value" nameKey="name" outerRadius={80} label>
                    {byType.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]}/>)}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))' }}/>
                </PieChart>
              </ResponsiveContainer>
            ) : <div className="text-sm text-muted-foreground text-center py-16">No data yet.</div>}
          </div>
        </div>

        <div className="rounded-3xl bg-card border p-6 mb-6">
          <h3 className="font-heading font-bold mb-4">Collector performance</h3>
          {analytics?.collector_performance?.length ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={analytics.collector_performance}>
                <XAxis dataKey="name" tick={{fontSize:11}}/>
                <YAxis tick={{fontSize:11}}/>
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))' }}/>
                <Bar dataKey="completed" fill="#10B981" radius={[8,8,0,0]}/>
              </BarChart>
            </ResponsiveContainer>
          ) : <div className="text-sm text-muted-foreground text-center py-8">No completions yet.</div>}
        </div>

        <div className="rounded-3xl bg-card border overflow-hidden">
          <div className="p-6 border-b">
            <h3 className="font-heading font-bold">All reports</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-secondary/50">
                <tr className="text-left">
                  <th className="p-3">Type</th><th className="p-3">Priority</th><th className="p-3">Status</th>
                  <th className="p-3">Citizen</th><th className="p-3">Location</th><th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody data-testid="admin-reports-table">
                {reports.map(r => (
                  <tr key={r.id} className="border-b last:border-0" data-testid={`admin-row-${r.id}`}>
                    <td className="p-3 capitalize font-medium">{r.ai?.waste_type}</td>
                    <td className="p-3 capitalize">{r.priority}</td>
                    <td className="p-3 capitalize">{r.status}</td>
                    <td className="p-3">{r.citizen_name}</td>
                    <td className="p-3 text-xs font-mono text-muted-foreground">{r.address?.slice(0,30) || `${r.latitude?.toFixed(2)},${r.longitude?.toFixed(2)}`}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        {r.status === "rejected" && (
                          <button onClick={()=>approve(r.id)} data-testid={`approve-${r.id}`}
                            className="px-2 py-1 rounded-full bg-green-500/10 text-green-600 text-xs font-semibold">Approve</button>
                        )}
                        {r.status === "pending" && (
                          <>
                            <button onClick={()=>reject(r.id)} data-testid={`reject-${r.id}`}
                              className="px-2 py-1 rounded-full bg-red-500/10 text-red-600 text-xs font-semibold">Reject</button>
                            <select onChange={(e)=>e.target.value && assign(r.id, e.target.value)} defaultValue=""
                              data-testid={`assign-${r.id}`}
                              className="px-2 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold border-0 outline-none">
                              <option value="">Assign...</option>
                              {collectors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {reports.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">No reports.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({icon:Icon, label, value, tone, testid}) {
  return (
    <div className="rounded-2xl bg-card border p-4" data-testid={testid}>
      <Icon className={`w-5 h-5 ${tone} mb-2`}/>
      <div className="font-heading font-bold text-2xl">{value}</div>
      <div className="text-xs text-muted-foreground uppercase tracking-widest">{label}</div>
    </div>
  );
}
