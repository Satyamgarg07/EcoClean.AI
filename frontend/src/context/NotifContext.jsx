import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

const NotifContext = createContext({ count: 0, refresh: ()=>{} });

export function NotifProvider({ children }) {
  const { user } = useAuth();
  const [count, setCount] = useState(0);
  const seenIds = useRef(new Set());
  const initialized = useRef(false);

  const refresh = async () => {
    if (!user) return;
    try {
      const [{ data: n }, { data: c }] = await Promise.all([
        api.get("/notifications"),
        api.get("/notifications/unread-count"),
      ]);
      setCount(c.count || 0);
      // Show toast for genuinely new unread notifications (skip first pass so we don't spam)
      if (initialized.current) {
        for (const item of n) {
          if (!item.read && !seenIds.current.has(item.id)) {
            const icon = item.type === "emergency" ? "🚨"
              : item.type === "achievement" ? "🏆"
              : item.type === "completed" ? "✅"
              : item.type === "assigned" ? "🚚"
              : item.type === "report_rejected" ? "❌" : "🌱";
            toast(`${icon} ${item.message}`, { duration: 5000 });
          }
        }
      }
      for (const item of n) seenIds.current.add(item.id);
      initialized.current = true;
    } catch {}
  };

  useEffect(() => {
    if (!user) {
      setCount(0); seenIds.current.clear(); initialized.current = false;
      return;
    }
    refresh();
    const t = setInterval(refresh, 20000); // poll every 20s
    return () => clearInterval(t);
    // eslint-disable-next-line
  }, [user?.id]);

  return <NotifContext.Provider value={{ count, refresh }}>{children}</NotifContext.Provider>;
}

export const useNotif = () => useContext(NotifContext);
