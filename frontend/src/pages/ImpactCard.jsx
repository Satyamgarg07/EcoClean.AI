import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import api from "@/lib/api";
import { Leaf, Share2, Copy, CheckCircle2, Recycle, TreePine, Sparkles } from "lucide-react";

// Public shareable impact card — no auth required
export default function ImpactCard() {
  const { id } = useParams();
  const [r, setR] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/impact/${id}`);
        setR(data);
      } catch {
        setNotFound(true);
      }
    })();
  }, [id]);

  const share = async () => {
    const url = window.location.href;
    const text = `${r.citizen_name} just helped clean ${(r.ai?.estimated_size||'').toString()} ${r.ai?.waste_type} waste with EcoClean.AI 🌱`;
    if (navigator.share) {
      try { await navigator.share({ title: "EcoClean.AI · Impact", text, url }); } catch {}
    } else {
      await navigator.clipboard.writeText(url); setCopied(true); setTimeout(()=>setCopied(false), 2000);
    }
  };
  const copy = async () => { await navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(()=>setCopied(false), 2000); };

  if (notFound) return (
    <div className="min-h-screen grid place-items-center text-center p-8">
      <div>
        <div className="text-6xl mb-4">🌱</div>
        <h1 className="font-heading text-2xl font-bold">Impact card not found</h1>
        <p className="mt-2 text-muted-foreground">This cleanup may not be completed yet.</p>
        <Link to="/" className="inline-block mt-4 px-5 py-2 rounded-full bg-primary text-primary-foreground text-sm font-semibold">Explore EcoClean.AI</Link>
      </div>
    </div>
  );
  if (!r) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading impact...</div>;

  const kg = 12.5;
  const co2 = (kg * 2.3).toFixed(1);

  return (
    <div className="min-h-screen relative grain">
      <div className="aurora"></div>
      <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-primary grid place-items-center text-white"><Leaf className="w-5 h-5"/></div>
            <span className="font-heading font-bold text-lg">EcoClean<span className="text-primary">.AI</span></span>
          </Link>
          <Link to="/register" data-testid="join-cta" className="px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm font-semibold">Join the mission</Link>
        </div>

        <div className="rounded-3xl bg-card border overflow-hidden shadow-xl" data-testid="impact-card">
          <div className="p-6 sm:p-8 bg-gradient-to-br from-primary to-emerald-700 text-white">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-xs font-mono uppercase tracking-widest mb-4">
              <Sparkles className="w-3 h-3"/> Verified cleanup
            </div>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight leading-tight" data-testid="impact-headline">
              {r.citizen_name} helped clean their community 🌍
            </h1>
            <p className="mt-3 text-white/85 text-sm sm:text-base">
              AI-verified · {r.ai?.waste_type} waste · {r.ai?.estimated_size} size
            </p>
          </div>

          <div className="grid grid-cols-2 gap-0 border-b">
            <div>
              <div className="p-3 text-xs uppercase font-mono text-muted-foreground text-center bg-secondary/30">Before</div>
              <img src={r.image_base64} alt="before" className="w-full aspect-square object-cover" data-testid="impact-before"/>
            </div>
            <div>
              <div className="p-3 text-xs uppercase font-mono text-muted-foreground text-center bg-secondary/30">After</div>
              <img src={r.after_image_base64} alt="after" className="w-full aspect-square object-cover" data-testid="impact-after"/>
            </div>
          </div>

          <div className="p-6 sm:p-8 grid grid-cols-3 gap-4 text-center">
            <div>
              <Recycle className="w-6 h-6 text-primary mx-auto mb-1"/>
              <div className="font-mono font-bold text-2xl">{kg}kg</div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider">Diverted</div>
            </div>
            <div>
              <TreePine className="w-6 h-6 text-primary mx-auto mb-1"/>
              <div className="font-mono font-bold text-2xl">{co2}kg</div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider">CO₂ saved</div>
            </div>
            <div>
              <Sparkles className="w-6 h-6 text-primary mx-auto mb-1"/>
              <div className="font-mono font-bold text-2xl">{Math.round((r.ai?.confidence||0)*100)}%</div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider">AI confidence</div>
            </div>
          </div>

          <div className="p-6 sm:p-8 pt-0">
            <p className="text-sm italic text-muted-foreground" data-testid="impact-summary">"{r.ai?.summary}"</p>
            {r.address && <div className="mt-2 text-xs text-muted-foreground">📍 {r.address}</div>}
          </div>

          <div className="p-6 sm:p-8 pt-0 flex flex-wrap gap-3">
            <button onClick={share} data-testid="share-btn"
              className="flex-1 min-w-[140px] py-3 rounded-full bg-primary text-primary-foreground font-semibold hover:-translate-y-0.5 transition inline-flex items-center justify-center gap-2">
              <Share2 className="w-4 h-4"/> Share the impact
            </button>
            <button onClick={copy} data-testid="copy-link-btn"
              className="flex-1 min-w-[140px] py-3 rounded-full bg-secondary hover:bg-secondary/70 font-semibold inline-flex items-center justify-center gap-2">
              {copied ? <><CheckCircle2 className="w-4 h-4 text-primary"/> Copied!</> : <><Copy className="w-4 h-4"/> Copy link</>}
            </button>
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Every report saves a piece of the planet. <Link to="/register" className="text-primary font-semibold">Start reporting →</Link>
        </p>
      </div>
    </div>
  );
}
