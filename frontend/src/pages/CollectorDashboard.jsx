import React, { useEffect, useRef, useState } from "react";
import Navbar from "@/components/Navbar";
import api, { formatErr } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { MapPin, Camera, Loader2, CheckCircle2, Navigation, Sparkles } from "lucide-react";

const statusColors = {
  pending: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
  assigned: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  completed: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
};

export default function CollectorDashboard() {
  const { user } = useAuth();
  const [reports, setReports] = useState([]);
  const [tab, setTab] = useState("pending");

  const load = async () => {
    const { data } = await api.get("/reports?nearby_collector=true");
    setReports(data);
  };
  useEffect(()=>{ load(); }, []);

  const accept = async (id) => { await api.post(`/reports/${id}/accept`); load(); };

  const filtered = reports.filter(r => {
    if (tab === "pending") return r.status === "pending";
    if (tab === "accepted") return r.status === "assigned" && r.assigned_to === user?.id;
    if (tab === "completed") return r.status === "completed" && r.assigned_to === user?.id;
    return true;
  });

  const stats = {
    pending: reports.filter(r=>r.status==="pending").length,
    accepted: reports.filter(r=>r.status==="assigned" && r.assigned_to===user?.id).length,
    completed: reports.filter(r=>r.status==="completed" && r.assigned_to===user?.id).length,
  };

  return (
    <div className="min-h-screen pb-16">
      <Navbar />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <div className="text-primary font-mono text-sm uppercase tracking-widest mb-1">Collector dashboard</div>
            <h1 className="font-heading text-4xl font-bold tracking-tight">Ready to clean, {user?.name?.split(' ')[0]}?</h1>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-6">
          <TabCard active={tab==="pending"} onClick={()=>setTab("pending")} label="Pending" value={stats.pending} tone="orange" testid="tab-pending"/>
          <TabCard active={tab==="accepted"} onClick={()=>setTab("accepted")} label="Accepted" value={stats.accepted} tone="blue" testid="tab-accepted"/>
          <TabCard active={tab==="completed"} onClick={()=>setTab("completed")} label="Completed" value={stats.completed} tone="green" testid="tab-completed"/>
        </div>

        <div className="grid md:grid-cols-2 gap-4" data-testid="task-list">
          {filtered.length === 0 && (
            <div className="col-span-full text-center py-16 text-muted-foreground rounded-3xl border bg-card">
              No tasks in this tab.
            </div>
          )}
          {filtered.map(r => (
            <TaskCard key={r.id} report={r} onAccept={()=>accept(r.id)} onDone={load} tab={tab}/>
          ))}
        </div>
      </div>
    </div>
  );
}

function TabCard({active, onClick, label, value, tone, testid}) {
  const tones = {orange:"text-orange-500", blue:"text-blue-500", green:"text-green-500"};
  return (
    <button onClick={onClick} data-testid={testid}
      className={`p-4 rounded-2xl border text-left transition ${active ? "bg-primary/5 border-primary ring-2 ring-primary" : "bg-card hover:bg-secondary"}`}>
      <div className={`text-3xl font-heading font-bold ${tones[tone]}`}>{value}</div>
      <div className="text-xs uppercase tracking-widest text-muted-foreground mt-1">{label}</div>
    </button>
  );
}

function TaskCard({ report, onAccept, onDone, tab }) {
  const fileRef = useRef(null);
  const [afterB64, setAfterB64] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [detail, setDetail] = useState(null);

  const load = async () => {
    const { data } = await api.get(`/reports/${report.id}`);
    setDetail(data);
  };
  useEffect(()=>{ load(); }, [report.id]);

  const onFile = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const reader = new FileReader();
    reader.onload = () => { setPreview(reader.result); setAfterB64(reader.result); };
    reader.readAsDataURL(f);
  };

  const complete = async () => {
    setErr(""); setBusy(true);
    try {
      const { data } = await api.post(`/reports/${report.id}/complete`, { after_image_base64: afterB64 });
      if (data.status === "completed") onDone();
      else setErr(`AI verification failed. ${data.verification?.notes || "Try a clearer after-photo."}`);
    } catch (e) {
      setErr(formatErr(e.response?.data?.detail) || e.message);
    } finally { setBusy(false); }
  };

  const priority = report.priority;
  return (
    <div className="rounded-3xl border bg-card overflow-hidden" data-testid={`task-${report.id}`}>
      {detail?.image_base64 && (
        <div className="aspect-video bg-secondary">
          <img src={detail.image_base64} alt="" className="w-full h-full object-cover"/>
        </div>
      )}
      <div className="p-4">
        <div className="flex items-center justify-between mb-2">
          <span className={`px-2 py-0.5 rounded-full text-xs font-bold capitalize ${statusColors[report.status] || "bg-secondary"}`}>{report.status}</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-bold capitalize
            ${priority==="high"?"bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400":
              priority==="medium"?"bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400":
              "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"}`}>{priority} priority</span>
        </div>
        <div className="font-heading font-bold capitalize">{report.ai?.waste_type} · {report.ai?.estimated_size}</div>
        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
          <MapPin className="w-3 h-3"/>{report.address?.slice(0,60) || `${report.latitude?.toFixed(3)}, ${report.longitude?.toFixed(3)}`}
        </div>
        <p className="mt-2 text-xs italic text-muted-foreground line-clamp-2"><Sparkles className="w-3 h-3 inline text-primary"/> {report.ai?.summary}</p>

        {tab === "pending" && (
          <button onClick={onAccept} data-testid={`accept-${report.id}`}
            className="mt-3 w-full py-2.5 rounded-full bg-primary text-primary-foreground font-semibold hover:-translate-y-0.5 transition text-sm">
            Accept task
          </button>
        )}
        {tab === "accepted" && (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a href={`https://www.openstreetmap.org/directions?to=${report.latitude},${report.longitude}`} target="_blank" rel="noopener"
                data-testid={`nav-${report.id}`}
                className="text-center py-2 rounded-full bg-secondary text-sm font-semibold flex items-center justify-center gap-1"><Navigation className="w-3 h-3"/>Navigate</a>
              <button onClick={()=>fileRef.current?.click()} data-testid={`upload-after-${report.id}`}
                className="py-2 rounded-full bg-primary/10 text-primary text-sm font-semibold flex items-center justify-center gap-1"><Camera className="w-3 h-3"/>After photo</button>
            </div>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={onFile} className="hidden"/>
            {preview && (
              <div className="mt-3">
                <img src={preview} className="rounded-xl w-full aspect-video object-cover" alt=""/>
                <button onClick={complete} disabled={busy} data-testid={`complete-${report.id}`}
                  className="mt-2 w-full py-2.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
                  {busy ? <><Loader2 className="w-4 h-4 animate-spin"/>Verifying...</> : <><CheckCircle2 className="w-4 h-4"/>Complete task</>}
                </button>
                {err && <div className="mt-2 text-xs text-destructive">{err}</div>}
              </div>
            )}
          </>
        )}
        {tab === "completed" && detail?.after_image_base64 && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="text-[10px] uppercase font-mono text-muted-foreground text-center">Before</div>
            <div className="text-[10px] uppercase font-mono text-muted-foreground text-center">After</div>
            <img src={detail.image_base64} className="rounded-xl aspect-square object-cover" alt=""/>
            <img src={detail.after_image_base64} className="rounded-xl aspect-square object-cover" alt=""/>
          </div>
        )}
      </div>
    </div>
  );
}
