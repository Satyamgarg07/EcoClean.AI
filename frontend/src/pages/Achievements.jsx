import React from "react";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import { Lock, Trophy } from "lucide-react";

const BADGES = [
  { threshold: 10,   name: "First Report",   emoji: "🌱", desc: "Your first eco action.", tone: "from-green-400 to-emerald-500" },
  { threshold: 50,   name: "Eco Sprout",     emoji: "🌿", desc: "5+ reports validated.", tone: "from-emerald-400 to-teal-500" },
  { threshold: 100,  name: "Green Guardian", emoji: "🌳", desc: "Serious impact.",         tone: "from-teal-400 to-cyan-500" },
  { threshold: 250,  name: "Waste Warrior",  emoji: "♻️", desc: "A pillar of the movement.", tone: "from-cyan-400 to-sky-500" },
  { threshold: 500,  name: "Planet Hero",    emoji: "🌍", desc: "Half a thousand points!",  tone: "from-sky-400 to-blue-500" },
  { threshold: 1000, name: "Legend",         emoji: "🏆", desc: "Legendary contributor.",   tone: "from-amber-400 to-orange-500" },
];

export default function Achievements() {
  const { user } = useAuth();
  const pts = user?.eco_points ?? 0;
  const have = new Set((user?.badges) || []);

  const unlocked = BADGES.filter(b => have.has(`${b.emoji} ${b.name}`) || pts >= b.threshold);
  const next = BADGES.find(b => pts < b.threshold);

  return (
    <div className="min-h-screen pb-16">
      <Navbar />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 mt-10">
        <div className="text-center mb-10">
          <Trophy className="w-14 h-14 text-amber-500 mx-auto mb-3"/>
          <h1 className="font-heading text-4xl font-bold tracking-tight">Achievements</h1>
          <p className="mt-2 text-muted-foreground text-sm">Every valid report and verified cleanup earns points — level up your badge collection.</p>
        </div>

        {user && (
          <div className="rounded-3xl bg-card border p-6 mb-8" data-testid="progress-card">
            <div className="flex items-end justify-between mb-3">
              <div>
                <div className="text-xs uppercase tracking-widest font-mono text-muted-foreground">Current</div>
                <div className="font-heading text-3xl font-bold text-primary" data-testid="my-points">{pts} pts</div>
              </div>
              {next && (
                <div className="text-right">
                  <div className="text-xs uppercase tracking-widest font-mono text-muted-foreground">Next: {next.emoji} {next.name}</div>
                  <div className="font-mono text-sm font-semibold">{next.threshold - pts} pts to go</div>
                </div>
              )}
            </div>
            <div className="h-3 rounded-full bg-secondary overflow-hidden">
              <div className="h-full bg-gradient-to-r from-primary to-emerald-500 transition-all"
                style={{ width: `${next ? Math.min(100, (pts / next.threshold) * 100) : 100}%` }}/>
            </div>
            <div className="mt-3 text-xs text-muted-foreground">
              {unlocked.length} of {BADGES.length} unlocked
            </div>
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5" data-testid="badges-grid">
          {BADGES.map((b, i) => {
            const isUnlocked = pts >= b.threshold;
            return (
              <div key={i} data-testid={`badge-${b.name.toLowerCase().replace(/\s/g,'-')}`}
                className={`rounded-3xl border p-6 relative overflow-hidden transition
                  ${isUnlocked ? "bg-card shadow-md hover:-translate-y-1" : "bg-card/50 opacity-70"}`}>
                <div className={`w-16 h-16 rounded-2xl grid place-items-center text-4xl mb-4
                  ${isUnlocked ? `bg-gradient-to-br ${b.tone}` : "bg-secondary grayscale"}`}>
                  {b.emoji}
                </div>
                <div className="flex items-center gap-2">
                  <h3 className="font-heading font-bold text-xl">{b.name}</h3>
                  {!isUnlocked && <Lock className="w-4 h-4 text-muted-foreground"/>}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{b.desc}</p>
                <div className="mt-4 flex items-center justify-between">
                  <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Requires</span>
                  <span className="font-mono font-bold">{b.threshold} pts</span>
                </div>
                {isUnlocked && (
                  <div className="mt-3 inline-block px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold uppercase tracking-widest">
                    Unlocked
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
