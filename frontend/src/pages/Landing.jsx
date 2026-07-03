import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import api from "@/lib/api";
import { Leaf, Camera, MapPin, Trophy, Sparkles, Recycle, Zap, ShieldCheck, ArrowRight, Droplets, TreePine, Trash2 } from "lucide-react";

export default function Landing() {
  const [stats, setStats] = useState({total:0, completed:0, kg_saved:0, co2_saved_kg:0, citizens:0});
  useEffect(()=>{ api.get("/stats").then(r=>setStats(r.data)).catch(()=>{}); }, []);

  return (
    <div className="min-h-screen relative grain">
      <Navbar />

      {/* HERO */}
      <section className="relative pt-16 pb-24 overflow-hidden">
        <div className="aurora"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} transition={{duration:0.6}}>
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6">
                <Sparkles className="w-4 h-4" />
                AI-powered civic cleanup
              </div>
              <h1 className="font-heading text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tighter leading-[1.05]">
                Cleaner cities,<br/>
                <span className="text-primary">smarter</span> action.
              </h1>
              <p className="mt-6 text-lg text-muted-foreground max-w-xl leading-relaxed">
                Report waste with a photo. Our AI verifies it, classifies the type, prioritizes cleanup, and coordinates collectors in real time.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/register" data-testid="hero-cta-primary"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-primary-foreground font-semibold hover:-translate-y-0.5 transition shadow-lg shadow-primary/20">
                  Report waste now <ArrowRight className="w-4 h-4"/>
                </Link>
                <Link to="/leaderboard" data-testid="hero-cta-secondary"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-secondary hover:bg-secondary/70 font-semibold">
                  See top contributors
                </Link>
              </div>
              {/* Impact counters */}
              <div className="mt-10 grid grid-cols-3 gap-6 max-w-md">
                <Counter icon={<Trash2 className="w-4 h-4"/>} value={stats.total} label="Reports" testid="stat-total"/>
                <Counter icon={<Recycle className="w-4 h-4"/>} value={stats.completed} label="Cleaned" testid="stat-cleaned"/>
                <Counter icon={<TreePine className="w-4 h-4"/>} value={`${stats.kg_saved}kg`} label="Waste saved" testid="stat-kg"/>
              </div>
            </motion.div>

            <motion.div initial={{opacity:0, scale:0.95}} animate={{opacity:1, scale:1}} transition={{duration:0.7, delay:0.2}}
              className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl aspect-[4/5]">
                <img alt="Clean nature" src="https://images.unsplash.com/photo-1600399507991-c9f51bc7cc2f?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NjZ8MHwxfHNlYXJjaHwyfHxjbGVhbiUyMHBhcmslMjBuYXR1cmUlMjBzdW5zZXR8ZW58MHx8fHwxNzgzMDYzNDIxfDA&ixlib=rb-4.1.0&q=85"
                  className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent"></div>
                <div className="absolute bottom-6 left-6 right-6 glass rounded-2xl p-4 flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-primary grid place-items-center text-white flex-shrink-0">
                    <Sparkles className="w-6 h-6"/>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-widest font-mono text-primary">AI Detected</div>
                    <div className="font-heading font-bold">Plastic waste · 92% confidence</div>
                    <div className="text-xs text-muted-foreground">Priority: High · Est. size: Large</div>
                  </div>
                </div>
              </div>
              <div className="absolute -bottom-6 -left-6 glass rounded-2xl p-4 hidden sm:block">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-500/20 grid place-items-center"><Droplets className="w-5 h-5 text-emerald-500"/></div>
                  <div>
                    <div className="font-mono text-xs text-muted-foreground">CO₂ SAVED</div>
                    <div className="font-heading font-bold text-lg">{stats.co2_saved_kg} kg</div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="py-24 relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="text-primary font-mono text-sm uppercase tracking-widest mb-3">How it works</div>
            <h2 className="font-heading text-4xl sm:text-5xl font-bold tracking-tight">
              From snapshot to spotless.
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Four intelligent steps turn a photo into a coordinated cleanup — with AI verifying every stage.
            </p>
          </div>

          <div className="mt-14 grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {icon:Camera, title:"Snap & report", desc:"Citizens upload a photo. GPS is auto-captured."},
              {icon:Sparkles, title:"AI verifies", desc:"Gemini 3 confirms garbage, classifies waste type & size."},
              {icon:Zap, title:"Priority engine", desc:"Duplicates merge; location context sets urgency."},
              {icon:ShieldCheck, title:"AI verifies cleanup", desc:"Collector uploads after-photo; AI confirms the fix."},
            ].map((s, i) => (
              <motion.div key={i} initial={{opacity:0, y:20}} whileInView={{opacity:1, y:0}} viewport={{once:true}} transition={{delay:i*0.1}}
                className="p-6 rounded-3xl bg-card border relative">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 grid place-items-center mb-4">
                  <s.icon className="w-6 h-6 text-primary"/>
                </div>
                <div className="font-mono text-xs text-muted-foreground mb-2">STEP {i+1}</div>
                <h3 className="font-heading font-bold text-xl mb-2">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES BENTO */}
      <section className="py-24 relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-6 gap-6">
            <div className="md:col-span-4 rounded-3xl bg-gradient-to-br from-primary to-emerald-700 p-10 text-white relative overflow-hidden min-h-[300px]">
              <div className="relative z-10 max-w-md">
                <MapPin className="w-8 h-8 mb-4"/>
                <h3 className="font-heading text-3xl font-bold mb-3">Live map of every report</h3>
                <p className="text-white/80">Filter by waste type, priority or status. See hotspots as they emerge.</p>
                <Link to="/map" data-testid="map-cta" className="inline-flex items-center gap-2 mt-6 px-5 py-2.5 rounded-full bg-white text-primary font-semibold">
                  Open map <ArrowRight className="w-4 h-4"/>
                </Link>
              </div>
              <div className="absolute right-0 top-0 w-1/2 h-full opacity-30">
                <img alt="" src="https://images.unsplash.com/photo-1586449480558-33ae22ffc60d?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA2MDV8MHwxfHNlYXJjaHwyfHxtb2Rlcm4lMjBtYXAlMjBpbnRlcmZhY2UlMjBkYXNoYm9hcmR8ZW58MHx8fHwxNzgzMDYzNDIxfDA&ixlib=rb-4.1.0&q=85" className="w-full h-full object-cover"/>
              </div>
            </div>
            <div className="md:col-span-2 rounded-3xl bg-card border p-8 flex flex-col justify-between">
              <div>
                <Trophy className="w-8 h-8 text-amber-500 mb-4"/>
                <h3 className="font-heading text-2xl font-bold mb-2">Eco Points</h3>
                <p className="text-sm text-muted-foreground">Earn points, unlock badges, climb the leaderboard.</p>
              </div>
              <div className="mt-6 grid grid-cols-3 gap-2 text-center">
                {["🌱","🌿","🌳"].map((e,i)=>(
                  <div key={i} className="aspect-square bg-secondary rounded-2xl grid place-items-center text-3xl">{e}</div>
                ))}
              </div>
            </div>

            <div className="md:col-span-2 rounded-3xl bg-card border p-8">
              <Recycle className="w-8 h-8 text-primary mb-4"/>
              <h3 className="font-heading text-2xl font-bold mb-2">Smart waste types</h3>
              <div className="flex flex-wrap gap-2 mt-4">
                {["Plastic","Organic","Metal","Glass","Paper","E-waste"].map(t=>(
                  <span key={t} className="px-3 py-1 rounded-full bg-secondary text-xs font-medium">{t}</span>
                ))}
              </div>
            </div>
            <div className="md:col-span-4 rounded-3xl bg-card border p-10 relative overflow-hidden">
              <div className="max-w-md">
                <Leaf className="w-8 h-8 text-primary mb-4"/>
                <h3 className="font-heading text-3xl font-bold mb-3">Impact you can measure</h3>
                <p className="text-muted-foreground">Every completed cleanup translates to CO₂ saved, kg diverted, and cleaner neighborhoods.</p>
                <div className="mt-6 grid grid-cols-3 gap-6">
                  <div>
                    <div className="font-mono text-3xl font-bold text-primary">{stats.completed}</div>
                    <div className="text-xs text-muted-foreground uppercase tracking-widest">Cleanups</div>
                  </div>
                  <div>
                    <div className="font-mono text-3xl font-bold text-primary">{stats.kg_saved}</div>
                    <div className="text-xs text-muted-foreground uppercase tracking-widest">Kg saved</div>
                  </div>
                  <div>
                    <div className="font-mono text-3xl font-bold text-primary">{stats.co2_saved_kg}</div>
                    <div className="text-xs text-muted-foreground uppercase tracking-widest">Kg CO₂</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 relative">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <h2 className="font-heading text-4xl sm:text-5xl font-bold tracking-tighter">
            Ready to clean your city?
          </h2>
          <p className="mt-4 text-lg text-muted-foreground max-w-xl mx-auto">
            Join citizens, collectors and NGOs building a smarter waste ecosystem — powered by AI.
          </p>
          <div className="mt-8 flex flex-wrap gap-3 justify-center">
            <Link to="/register" data-testid="footer-cta"
              className="inline-flex items-center gap-2 px-8 py-3 rounded-full bg-primary text-primary-foreground font-semibold hover:-translate-y-0.5 transition shadow-lg shadow-primary/20">
              Get started free <ArrowRight className="w-4 h-4"/>
            </Link>
            <Link to="/volunteer" data-testid="volunteer-cta"
              className="inline-flex items-center gap-2 px-8 py-3 rounded-full bg-secondary hover:bg-secondary/70 font-semibold">
              Become a volunteer
            </Link>
            <Link to="/schedules" data-testid="events-cta"
              className="inline-flex items-center gap-2 px-8 py-3 rounded-full bg-card border font-semibold hover:bg-secondary">
              Upcoming events
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center text-sm text-muted-foreground">
          <div className="font-heading font-bold text-foreground mb-2">EcoClean.AI</div>
          © 2026 · Built for cleaner cities.
        </div>
      </footer>
    </div>
  );
}

function Counter({icon, value, label, testid}) {
  return (
    <div data-testid={testid}>
      <div className="flex items-center gap-1 text-primary mb-1">{icon}</div>
      <div className="font-mono font-bold text-2xl">{value}</div>
      <div className="text-xs text-muted-foreground uppercase tracking-wider">{label}</div>
    </div>
  );
}
