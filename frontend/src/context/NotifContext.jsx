import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

const NotifContext = createContext({ count: 0, refresh: ()=>{} });

const WS_URL = (() => {
  const url = process.env.REACT_APP_BACKEND_URL || "";
  // https:// -> wss://, http:// -> ws://
  return url.replace(/^http/, "ws") + "/api/ws/notifications";
})();

function emojiFor(type) {
  switch (type) {
    case "emergency": return "🚨";
    case "achievement": return "🏆";
    case "completed": return "✅";
    case "assigned": return "🚚";
    case "report_rejected": return "❌";
    default: return "🌱";
  }
}

export function NotifProvider({ children }) {
  const { user } = useAuth();
  const [count, setCount] = useState(0);
  const wsRef = useRef(null);
  const pollRef = useRef(null);
  const backoffRef = useRef(1000);

  const refreshCount = async () => {
    if (!user) return;
    try {
      const { data } = await api.get("/notifications/unread-count");
      setCount(data.count || 0);
    } catch {}
  };

  const refresh = refreshCount;

  const connect = () => {
    if (!user) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
    const token = localStorage.getItem("ec_token");
    if (!token) return;
    try {
      const ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(token)}`);
      wsRef.current = ws;
      ws.onopen = () => {
        backoffRef.current = 1000;
        refreshCount();
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.event === "notification" && msg.data) {
            const n = msg.data;
            toast(`${emojiFor(n.type)} ${n.message}`, { duration: 5000 });
            setCount(c => c + 1);
          } else if (msg.event === "hello") {
            setCount(msg.unread || 0);
          }
        } catch {}
      };
      ws.onclose = () => {
        wsRef.current = null;
        // Reconnect with backoff (only if tab visible & user still logged in)
        if (!user) return;
        if (document.visibilityState === "hidden") return;
        const delay = Math.min(backoffRef.current, 30000);
        backoffRef.current = delay * 2;
        setTimeout(() => connect(), delay);
      };
      ws.onerror = () => { try { ws.close(); } catch {} };
    } catch (e) {
      // Fall back to polling only
    }
  };

  const startPolling = () => {
    if (pollRef.current) return;
    pollRef.current = setInterval(() => {
      if (document.visibilityState === "visible") refreshCount();
    }, 60000); // 60s fallback poll
  };
  const stopPolling = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  };

  useEffect(() => {
    if (!user) {
      setCount(0);
      if (wsRef.current) { try { wsRef.current.close(); } catch {} wsRef.current = null; }
      stopPolling();
      return;
    }
    connect();
    startPolling();
    refreshCount();

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        refreshCount();
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) connect();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      stopPolling();
      if (wsRef.current) { try { wsRef.current.close(); } catch {} wsRef.current = null; }
    };
    // eslint-disable-next-line
  }, [user?.id]);

  return <NotifContext.Provider value={{ count, refresh }}>{children}</NotifContext.Provider>;
}

export const useNotif = () => useContext(NotifContext);
