import React, { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import api from "@/lib/api";
import { useNotif } from "@/context/NotifContext";
import { Bell, CheckCircle2, CheckCheck } from "lucide-react";

export default function Notifications() {
  const [notifs, setNotifs] = useState([]);
  const { refresh } = useNotif();
  const load = async () => { const { data } = await api.get("/notifications"); setNotifs(data); };
  useEffect(()=>{ load(); }, []);
  const markRead = async (id) => { await api.post(`/notifications/${id}/read`); load(); refresh(); };
  const markAll = async () => { await api.post(`/notifications/read-all`); load(); refresh(); };

  const unread = notifs.filter(n => !n.read).length;

  return (
    <div className="min-h-screen pb-16">
      <Navbar/>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 mt-10">
        <div className="flex items-center justify-between mb-6">
          <h1 className="font-heading text-3xl font-bold tracking-tight">Notifications</h1>
          {unread > 0 && (
            <button onClick={markAll} data-testid="mark-all-read-btn"
              className="text-sm px-4 py-2 rounded-full bg-secondary hover:bg-secondary/70 font-semibold inline-flex items-center gap-1">
              <CheckCheck className="w-4 h-4"/> Mark all read
            </button>
          )}
        </div>
        <div className="space-y-2" data-testid="notif-list">
          {notifs.length === 0 && <div className="text-center py-12 text-muted-foreground text-sm rounded-3xl border">No notifications.</div>}
          {notifs.map(n => (
            <div key={n.id} data-testid={`notif-${n.id}`}
              className={`p-4 rounded-2xl border flex items-start gap-3 ${n.read ? "opacity-60" : "bg-card"}`}>
              <Bell className={`w-5 h-5 flex-shrink-0 ${n.read ? "text-muted-foreground" : "text-primary"}`}/>
              <div className="flex-1 text-sm">
                {n.message}
                <div className="text-xs text-muted-foreground mt-1">{new Date(n.created_at).toLocaleString()}</div>
              </div>
              {!n.read && <button onClick={()=>markRead(n.id)} className="text-primary" data-testid={`mark-read-${n.id}`}><CheckCircle2 className="w-4 h-4"/></button>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
