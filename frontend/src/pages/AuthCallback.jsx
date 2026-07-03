import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import api from "@/lib/api";
import { Loader2 } from "lucide-react";

export default function AuthCallback() {
  const nav = useNavigate();
  const { refreshUser } = useAuth();
  const hasProcessed = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (hasProcessed.current) return;
    hasProcessed.current = true;
    (async () => {
      const hash = window.location.hash || "";
      const m = hash.match(/session_id=([^&]+)/);
      if (!m) { setError("No session_id in URL"); return; }
      const session_id = decodeURIComponent(m[1]);
      try {
        const { data } = await api.post("/auth/google-session", { session_id });
        localStorage.setItem("ec_token", data.token);
        // clear hash
        window.history.replaceState({}, document.title, window.location.pathname);
        await refreshUser();
        const u = data.user;
        if (u.role === "admin") nav("/admin", { replace: true });
        else if (u.role === "collector") nav("/collector", { replace: true });
        else nav("/citizen", { replace: true });
      } catch (e) {
        setError(e.response?.data?.detail || "Google auth failed");
      }
    })();
  }, [nav, refreshUser]);

  return (
    <div className="min-h-screen grid place-items-center">
      <div className="text-center">
        {error ? (
          <>
            <div className="text-destructive font-semibold">{error}</div>
            <button onClick={()=>nav("/login")} className="mt-4 px-5 py-2 rounded-full bg-primary text-primary-foreground">Back to login</button>
          </>
        ) : (
          <>
            <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto"/>
            <div className="mt-4 text-muted-foreground text-sm">Completing sign-in with Google...</div>
          </>
        )}
      </div>
    </div>
  );
}
