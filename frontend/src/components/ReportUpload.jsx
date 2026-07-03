import React, { useRef, useState } from "react";
import api, { formatErr } from "@/lib/api";
import { Camera, MapPin, Upload, X, Sparkles, Loader2 } from "lucide-react";

export default function ReportUpload({ onCreated }) {
  const fileRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [b64, setB64] = useState(null);
  const [coords, setCoords] = useState(null);
  const [address, setAddress] = useState("");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const pickFile = () => fileRef.current?.click();
  const onFile = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const reader = new FileReader();
    reader.onload = () => { setPreview(reader.result); setB64(reader.result); };
    reader.readAsDataURL(f);
  };

  const detectLocation = () => {
    setError("");
    if (!navigator.geolocation) { setError("Geolocation not supported"); return; }
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const lat = pos.coords.latitude, lng = pos.coords.longitude;
      setCoords({ lat, lng });
      // reverse geocode via nominatim (best-effort)
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
        const j = await r.json();
        setAddress(j.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      } catch {
        setAddress(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      }
    }, (err) => { setError("Location denied. Enter manually below."); }, { enableHighAccuracy: true, timeout: 10000 });
  };

  const submit = async () => {
    setError("");
    if (!b64) { setError("Please add a photo"); return; }
    if (!coords) { setError("Please detect location"); return; }
    setBusy(true);
    try {
      const { data } = await api.post("/reports", {
        image_base64: b64, latitude: coords.lat, longitude: coords.lng,
        address, description: desc,
      });
      setResult(data);
      onCreated?.(data);
    } catch (e) {
      setError(formatErr(e.response?.data?.detail) || e.message);
    } finally { setBusy(false); }
  };

  const reset = () => { setPreview(null); setB64(null); setCoords(null); setAddress(""); setDesc(""); setResult(null); setError(""); };

  return (
    <div className="rounded-3xl bg-card border p-6" data-testid="report-upload-card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-heading text-xl font-bold">New Report</h3>
        {result && <button onClick={reset} data-testid="new-report-btn" className="text-sm px-3 py-1.5 rounded-full bg-secondary">+ New</button>}
      </div>

      {!result ? (
        <>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={onFile} className="hidden" data-testid="report-file-input"/>
              {preview ? (
                <div className="relative rounded-2xl overflow-hidden aspect-square bg-secondary">
                  <img src={preview} alt="" className="w-full h-full object-cover"/>
                  <button onClick={()=>{setPreview(null); setB64(null);}} data-testid="clear-image-btn"
                    className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 text-white grid place-items-center"><X className="w-4 h-4"/></button>
                </div>
              ) : (
                <button onClick={pickFile} data-testid="pick-photo-btn"
                  className="aspect-square w-full rounded-2xl border-2 border-dashed hover:border-primary hover:bg-primary/5 transition flex flex-col items-center justify-center gap-2 text-muted-foreground">
                  <Camera className="w-8 h-8"/>
                  <span className="text-sm font-medium">Tap to capture / upload</span>
                </button>
              )}
            </div>

            <div className="space-y-3">
              <button onClick={detectLocation} data-testid="detect-location-btn"
                className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-primary/10 text-primary font-semibold hover:bg-primary/20 transition">
                <MapPin className="w-4 h-4"/> {coords ? "Location detected" : "Detect location"}
              </button>
              {coords && (
                <div className="text-xs font-mono text-muted-foreground p-3 bg-secondary rounded-xl" data-testid="location-display">
                  {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}<br/>
                  <span className="text-foreground">{address}</span>
                </div>
              )}
              <textarea rows={3} value={desc} onChange={e=>setDesc(e.target.value)} placeholder="Optional description..."
                data-testid="description-input"
                className="w-full p-3 rounded-2xl border bg-card text-sm outline-none focus:ring-2 focus:ring-primary resize-none"/>
              {error && <div className="text-sm text-destructive" data-testid="upload-error">{error}</div>}
              <button onClick={submit} disabled={busy || !b64 || !coords}
                data-testid="submit-report-btn"
                className="w-full py-3 rounded-full bg-primary text-primary-foreground font-semibold hover:-translate-y-0.5 transition disabled:opacity-60 flex items-center justify-center gap-2">
                {busy ? <><Loader2 className="w-4 h-4 animate-spin"/> Analyzing with AI...</> : <><Upload className="w-4 h-4"/> Submit report</>}
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="p-4 rounded-2xl border-2 border-primary/30 bg-primary/5" data-testid="report-result">
          <div className="flex items-center gap-2 text-primary font-semibold mb-3">
            <Sparkles className="w-5 h-5"/> AI Analysis Complete
          </div>
          {result.ai?.is_garbage ? (
            <>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div className="p-3 bg-card rounded-xl border">
                  <div className="text-xs uppercase font-mono text-muted-foreground">Type</div>
                  <div className="font-heading font-bold capitalize" data-testid="ai-waste-type">{result.ai.waste_type}</div>
                </div>
                <div className="p-3 bg-card rounded-xl border">
                  <div className="text-xs uppercase font-mono text-muted-foreground">Confidence</div>
                  <div className="font-heading font-bold" data-testid="ai-confidence">{Math.round(result.ai.confidence*100)}%</div>
                </div>
                <div className="p-3 bg-card rounded-xl border">
                  <div className="text-xs uppercase font-mono text-muted-foreground">Size</div>
                  <div className="font-heading font-bold capitalize" data-testid="ai-size">{result.ai.estimated_size}</div>
                </div>
              </div>
              <div className="mt-3 text-sm">
                <span className="text-xs uppercase font-mono text-muted-foreground">Priority: </span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold capitalize
                  ${result.priority==="high"?"bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400":
                    result.priority==="medium"?"bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400":
                    "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"}`} data-testid="ai-priority">{result.priority}</span>
              </div>
              <p className="mt-3 text-sm italic">"{result.ai.summary}"</p>
              <div className="mt-3 text-sm text-primary font-semibold">+10 Eco Points earned!</div>
            </>
          ) : (
            <div className="text-sm">
              <div className="font-semibold text-destructive">Report rejected</div>
              <p className="mt-1 text-muted-foreground">{result.ai?.summary || "AI did not detect garbage."}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
