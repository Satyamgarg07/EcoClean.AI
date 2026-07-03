import React, { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import api from "@/lib/api";
import { Trophy, Medal, Award } from "lucide-react";

export default function Leaderboard() {
  const [leaders, setLeaders] = useState([]);
  useEffect(()=>{ api.get("/leaderboard").then(r=>setLeaders(r.data)); }, []);

  return (
    <div className="min-h-screen pb-16">
      <Navbar/>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-10">
        <div className="text-center mb-10">
          <Trophy className="w-16 h-16 text-amber-500 mx-auto mb-4"/>
          <h1 className="font-heading text-5xl font-bold tracking-tight">Top eco warriors</h1>
          <p className="mt-3 text-muted-foreground">Ranked by Eco Points earned from valid reports.</p>
        </div>

        <div className="rounded-3xl bg-card border overflow-hidden" data-testid="leaderboard-table">
          {leaders.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground">No entries yet.</div>
          ) : leaders.map((u, i) => (
            <div key={u.id} className={`flex items-center gap-4 p-4 border-b last:border-0 ${i<3?"bg-gradient-to-r from-amber-500/5 to-transparent":""}`} data-testid={`leader-${i+1}`}>
              <div className={`w-12 h-12 rounded-full grid place-items-center font-heading font-bold text-lg flex-shrink-0
                ${i===0?"bg-amber-400 text-white":i===1?"bg-slate-300 text-white":i===2?"bg-amber-700 text-white":"bg-secondary"}`}>
                {i<3 ? (i===0?<Trophy className="w-6 h-6"/>:i===1?<Medal className="w-6 h-6"/>:<Award className="w-6 h-6"/>) : i+1}
              </div>
              <div className="flex-1">
                <div className="font-heading font-bold">{u.name}</div>
                <div className="text-xs text-muted-foreground">{(u.badges||[]).length} badges</div>
              </div>
              <div className="text-right">
                <div className="font-mono font-bold text-2xl text-primary">{u.eco_points}</div>
                <div className="text-xs text-muted-foreground uppercase tracking-widest">points</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
