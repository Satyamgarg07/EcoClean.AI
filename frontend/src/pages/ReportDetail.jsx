import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import api from "@/lib/api";
import { ArrowLeft, MapPin, Sparkles, CheckCircle2, Share2 } from "lucide-react";

export default function ReportDetail() {
  const { id } = useParams();
  const [r, setR] = useState(null);
  useEffect(()=>{ api.get(`/reports/${id}`).then(res=>setR(res.data)); }, [id]);

  if (!r) return <div><Navbar/><div className="p-8 text-center text-muted-foreground">Loading...</div></div>;

  return (
    <div className="min-h-screen pb-16">
      <Navbar/>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-8">
        <Link to="/dashboard" className="text-sm text-primary font-semibold inline-flex items-center gap-1 mb-4"><ArrowLeft className="w-4 h-4"/>Back</Link>

        <div className="rounded-3xl bg-card border overflow-hidden">
          <div className="grid md:grid-cols-2 gap-0">
            <div>
              <div className="p-3 text-xs uppercase font-mono text-muted-foreground text-center">Before</div>
              <img src={r.image_base64} alt="" className="w-full aspect-square object-cover"/>
            </div>
            <div>
              <div className="p-3 text-xs uppercase font-mono text-muted-foreground text-center">After</div>
              {r.after_image_base64 ? (
                <img src={r.after_image_base64} alt="" className="w-full aspect-square object-cover"/>
              ) : (
                <div className="w-full aspect-square bg-secondary grid place-items-center text-muted-foreground text-sm">Pending cleanup</div>
              )}
            </div>
          </div>
          <div className="p-6">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className={`px-3 py-1 rounded-full text-xs font-bold capitalize
                ${r.status==="pending"?"bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400":
                  r.status==="assigned"?"bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400":
                  r.status==="completed"?"bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400":
                  "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"}`}>{r.status}</span>
              <span className={`px-3 py-1 rounded-full text-xs font-bold capitalize
                ${r.priority==="high"?"bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400":
                  r.priority==="medium"?"bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400":
                  "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"}`}>{r.priority} priority</span>
            </div>
            <h1 className="font-heading text-2xl font-bold capitalize">{r.ai?.waste_type} · {r.ai?.estimated_size}</h1>
            <div className="mt-2 text-sm text-muted-foreground flex items-center gap-1"><MapPin className="w-4 h-4"/>{r.address || `${r.latitude?.toFixed(4)}, ${r.longitude?.toFixed(4)}`}</div>

            <div className="mt-4 p-4 rounded-2xl bg-primary/5 border border-primary/20">
              <div className="flex items-center gap-2 text-primary font-semibold text-sm mb-1"><Sparkles className="w-4 h-4"/>AI summary</div>
              <p className="text-sm italic">"{r.ai?.summary}"</p>
              <div className="mt-2 text-xs text-muted-foreground">Confidence: {Math.round((r.ai?.confidence||0)*100)}%</div>
            </div>

            {r.verification && (
              <div className="mt-4 p-4 rounded-2xl bg-green-500/5 border border-green-500/20">
                <div className="flex items-center gap-2 text-green-600 font-semibold text-sm mb-1"><CheckCircle2 className="w-4 h-4"/>Cleanup verified</div>
                <p className="text-sm">{r.verification.notes}</p>
              </div>
            )}
            {r.description && <p className="mt-4 text-sm">{r.description}</p>}
            {r.assigned_to_name && <div className="mt-3 text-xs text-muted-foreground">Assigned to: <span className="text-foreground font-semibold">{r.assigned_to_name}</span></div>}

            {r.status === "completed" && r.after_image_base64 && (
              <Link to={`/impact/${r.id}`} target="_blank" rel="noopener"
                data-testid="share-impact-btn"
                className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-primary-foreground font-semibold hover:-translate-y-0.5 transition text-sm">
                <Share2 className="w-4 h-4"/> Open shareable impact card
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
