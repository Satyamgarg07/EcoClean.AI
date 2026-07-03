import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import Navbar from "@/components/Navbar";
import api from "@/lib/api";

const makeIcon = (color) => L.divIcon({
  className: "",
  html: `<div class="marker-pin" style="background:${color}"></div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 30],
});
const icons = {
  pending: makeIcon("#EF4444"),
  assigned: makeIcon("#F59E0B"),
  completed: makeIcon("#10B981"),
  rejected: makeIcon("#6B7280"),
};

export default function MapView() {
  const [reports, setReports] = useState([]);
  const [filters, setFilters] = useState({ status: "", type: "", priority: "" });
  const [center, setCenter] = useState([20.5937, 78.9629]); // India center default

  useEffect(() => {
    (async () => {
      const q = new URLSearchParams();
      if (filters.status) q.set("status", filters.status);
      if (filters.type) q.set("waste_type", filters.type);
      if (filters.priority) q.set("priority", filters.priority);
      const { data } = await api.get(`/reports?${q}`);
      setReports(data);
      if (data.length) setCenter([data[0].latitude, data[0].longitude]);
    })();
  }, [filters]);

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(p => setCenter([p.coords.latitude, p.coords.longitude]), ()=>{});
  }, []);

  return (
    <div className="min-h-screen">
      <Navbar/>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <h1 className="font-heading text-3xl font-bold tracking-tight">Live cleanup map</h1>
          <div className="flex flex-wrap gap-2" data-testid="map-filters">
            <select value={filters.status} onChange={e=>setFilters({...filters, status:e.target.value})}
              data-testid="filter-status"
              className="px-4 py-2 rounded-full border bg-card text-sm outline-none">
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="assigned">Assigned</option>
              <option value="completed">Cleaned</option>
            </select>
            <select value={filters.type} onChange={e=>setFilters({...filters, type:e.target.value})}
              data-testid="filter-type"
              className="px-4 py-2 rounded-full border bg-card text-sm outline-none">
              <option value="">All types</option>
              {["plastic","organic","metal","glass","paper","electronic","mixed"].map(t=><option key={t} value={t}>{t}</option>)}
            </select>
            <select value={filters.priority} onChange={e=>setFilters({...filters, priority:e.target.value})}
              data-testid="filter-priority"
              className="px-4 py-2 rounded-full border bg-card text-sm outline-none">
              <option value="">All priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>

        <div className="rounded-3xl overflow-hidden border" style={{height: "70vh"}} data-testid="leaflet-map">
          <MapContainer center={center} zoom={5} style={{height: "100%", width:"100%"}}>
            <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
            {reports.map(r => (
              <Marker key={r.id} position={[r.latitude, r.longitude]} icon={icons[r.status] || icons.pending}>
                <Popup>
                  <div className="text-sm">
                    <div className="font-bold capitalize">{r.ai?.waste_type} · {r.priority}</div>
                    <div className="text-xs mt-1">{r.address?.slice(0,80)}</div>
                    <div className="text-xs italic mt-1">{r.ai?.summary}</div>
                    <Link to={`/reports/${r.id}`} className="text-primary font-semibold text-xs mt-2 block">View →</Link>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-xs">
          <Legend color="#EF4444" label="Pending"/>
          <Legend color="#F59E0B" label="Assigned"/>
          <Legend color="#10B981" label="Cleaned"/>
        </div>
      </div>
    </div>
  );
}
function Legend({color, label}) {
  return (
    <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full inline-block" style={{background:color}}></span>{label}</div>
  );
}
