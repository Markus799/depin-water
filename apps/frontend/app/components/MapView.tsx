'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';

type Sensor = {
  id: string;
  name?: string;
  phenomenon?: string;
  unit?: string | null;
  lat: number | null;
  lon: number | null;
  box_id?: string;
};

type SensorBox = {
  box_id: string;
  lat: number;
  lon: number;
  sensors: Sensor[];
};

const MapContainer = dynamic(() => import('react-leaflet').then(m => m.MapContainer), { ssr:false });
const TileLayer    = dynamic(() => import('react-leaflet').then(m => m.TileLayer),    { ssr:false });
const Marker       = dynamic(() => import('react-leaflet').then(m => m.Marker),       { ssr:false });
const Popup        = dynamic(() => import('react-leaflet').then(m => m.Popup),        { ssr:false });
const Circle       = dynamic(() => import('react-leaflet').then(m => m.Circle),       { ssr:false });
const MarkerClusterGroup = dynamic(
  () => import('react-leaflet-cluster'),
  { ssr: false }
);

export default function MapView() {
  const [sensorBoxes, setSensorBoxes] = useState<SensorBox[]>([]);
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<{lat:number, lon:number} | null>(null);
  const [radiusKm, setRadiusKm] = useState(5);

  // Fix Leaflet icons
  useEffect(() => {
    const fixIcons = async () => {
      try {
        const { fixLeafletIcons } = await import('../leaflet-fix');
        fixLeafletIcons();
      } catch (error) {
        console.warn('Failed to load leaflet fix:', error);
      }
    };
    fixIcons();
  }, []);

  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_API_BASE || '';
    fetch(`${base}/sensors`)
      .then(r => r.json())
      .then((rows:any[]) => {
        // Filter soil-related sensors
        const soilSensors: Sensor[] = rows
          .filter(r => r.lat != null && r.lon != null)
          .filter(r => {
            const phenomenon = (r.phenomenon ?? '').toLowerCase();
            const title = (r.name ?? '').toLowerCase();
            return phenomenon.includes('soil moisture') ||
                   phenomenon.includes('temperature') ||
                   title.includes('soil temperature') ||
                   title.includes('bodenfeuchte') ||
                   title.includes('soil moisture');
          })
          .map((r:any) => ({
            id: String(r.id),
            name: r.name ?? String(r.id),
            phenomenon: r.phenomenon ?? '—',
            unit: r.unit ?? null,
            lat: Number(r.lat),
            lon: Number(r.lon),
            box_id: r.box_id,
          }));

        // Group sensors by box_id
        const boxMap = new Map<string, SensorBox>();
        
        soilSensors.forEach(sensor => {
          if (!sensor.box_id) return;
          
          if (!boxMap.has(sensor.box_id)) {
            boxMap.set(sensor.box_id, {
              box_id: sensor.box_id,
              lat: sensor.lat!,
              lon: sensor.lon!,
              sensors: []
            });
          }
          
          boxMap.get(sensor.box_id)!.sensors.push(sensor);
        });

        const boxes = Array.from(boxMap.values());
        setSensorBoxes(boxes);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    if (!me) return sensorBoxes;
    const R = 6371;
    const toRad = (d:number)=>d*Math.PI/180;
    const dist = (a:{lat:number,lon:number}, b:{lat:number,lon:number}) => {
      const dLat = toRad(b.lat-a.lat), dLon = toRad(b.lon-a.lon);
      const s1 = Math.sin(dLat/2)**2 + Math.cos(toRad(a.lat))*Math.cos(toRad(b.lat))*Math.sin(dLon/2)**2;
      return 2*R*Math.asin(Math.sqrt(s1));
    };
    return sensorBoxes.filter(box => dist(me, {lat: box.lat, lon: box.lon}) <= radiusKm);
  }, [me, radiusKm, sensorBoxes]);

  const center: [number, number] = me ? [me.lat, me.lon] : [52.52, 13.405];

  return (
    <div className="space-y-3">
      {/* --- Controls (hier ist der Button!) --- */}
      <div className="flex items-center gap-3 flex-wrap">
        <button
          className="px-3 py-2 rounded bg-black text-white text-sm"
          onClick={() => {
            if (!navigator.geolocation) return alert('Geolocation nicht verfügbar');
            navigator.geolocation.getCurrentPosition(
              pos => setMe({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
              err => alert('Standort abgelehnt: ' + err.message),
              { enableHighAccuracy: true, timeout: 8000 }
            );
          }}
        >
          📍 Mein Standort
        </button>
        {me && (
          <button
            className="px-3 py-2 rounded bg-gray-500 text-white text-sm hover:bg-gray-600"
            onClick={() => setMe(null)}
          >
            ❌ Filter zurücksetzen
          </button>
        )}
        <label className="text-sm">
          Radius: {radiusKm} km
          <input
            type="range" min={1} max={100} step={1}
            value={radiusKm}
            onChange={e => setRadiusKm(parseInt(e.target.value))}
            className="ml-2 align-middle"
            disabled={!me}
          />
        </label>
        <span className="text-xs text-gray-600">
          Gefiltert: {filtered.length}/{sensorBoxes.length} Boxen
        </span>
      </div>

      {/* --- Karte --- */}
      <div className="w-full h-[70vh] rounded-xl overflow-hidden border">
        <MapContainer 
          center={center} 
          zoom={me ? 12 : 9} 
          className="w-full h-full"
          whenReady={async () => {
            try {
              const { fixLeafletIcons } = await import('../leaflet-fix');
              fixLeafletIcons();
            } catch (error) {
              console.warn('Failed to load leaflet fix in whenReady:', error);
            }
          }}
        >
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url={process.env.NEXT_PUBLIC_MAP_TILE_URL as string}
          />
          {me && <Circle center={[me.lat, me.lon]} radius={radiusKm * 1000} />}
          {!loading && (
            <MarkerClusterGroup>
              {filtered.map(box => (
                <Marker key={box.box_id} position={[box.lat, box.lon]}>
                  <Popup>
                    <div className="text-sm space-y-2">
                      <div className="font-semibold">Sensor Box {box.box_id.slice(-6)}</div>
                      <div className="space-y-1">
                        {box.sensors.map(sensor => (
                          <div key={sensor.id} className="flex items-center justify-between">
                            <div className="text-green-700 font-medium">
                              {sensor.phenomenon === 'soil moisture' || sensor.name?.toLowerCase().includes('bodenfeuchte') || sensor.name?.toLowerCase().includes('soil moisture') ? '💧 Bodenfeuchte' :
                               sensor.phenomenon === 'temperature' || sensor.name?.toLowerCase().includes('soil temperature') ? '🌡️ Bodentemperatur' :
                               sensor.phenomenon}
                              {sensor.unit ? ` (${sensor.unit})` : ''}
                            </div>
                            <a
                              className="text-xs underline text-blue-600 ml-2"
                              href={`/sensor/${encodeURIComponent(sensor.id)}`}
                            >
                              Chart
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MarkerClusterGroup>
          )}
        </MapContainer>
      </div>
    </div>
  );
}
