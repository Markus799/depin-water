'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import type { LatLngBoundsExpression } from 'leaflet';

type Sensor = {
  id: string;
  name: string;
  phenomenon: string;
  unit: string | null;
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

interface LeafletMapProps {
  sensorBoxes: SensorBox[];
  loading: boolean;
}

const MapContainer = dynamic(() => import('react-leaflet').then(m => m.MapContainer), { ssr: false });
const TileLayer = dynamic(() => import('react-leaflet').then(m => m.TileLayer), { ssr: false });
const Marker = dynamic(() => import('react-leaflet').then(m => m.Marker), { ssr: false });
const Popup = dynamic(() => import('react-leaflet').then(m => m.Popup), { ssr: false });
const MarkerClusterGroup = dynamic(
  () => import('react-leaflet-cluster'),
  { ssr: false }
);

export default function LeafletMap({ sensorBoxes, loading }: LeafletMapProps) {
  const [mapKey, setMapKey] = useState(0);

  useEffect(() => {
    // Fix Leaflet icons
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

  // Karte automatisch auf alle Marker zoomen
  const bounds = useMemo<LatLngBoundsExpression | undefined>(() => {
    const pts = sensorBoxes.filter(box => box.lat && box.lon && box.lat !== 0 && box.lon !== 0).map(box => [box.lat, box.lon] as [number, number]);
    if (!pts.length) return undefined;
    return pts as unknown as LatLngBoundsExpression;
  }, [sensorBoxes]);

  // Calculate center more safely
  const center: [number, number] = useMemo(() => {
    if (bounds && Array.isArray(bounds) && bounds.length > 0) {
      const firstPoint = bounds[0] as [number, number];
      if (Array.isArray(firstPoint) && firstPoint.length >= 2) {
        return [firstPoint[0], firstPoint[1]];
      }
    }
    return [52.52, 13.405]; // Berlin fallback
  }, [bounds]);

  return (
    <MapContainer
      center={center}
      zoom={12}
      bounds={bounds}
      className="w-full h-full"
      key={`map-container-${mapKey}`}
      whenReady={async () => {
        try {
          const { fixLeafletIcons } = await import('../leaflet-fix');
          fixLeafletIcons();
        } catch (error) {
          console.warn('Failed to load leaflet fix in whenReady:', error);
        }
      }}
      style={{ height: '100%', width: '100%' }}
    >
      <TileLayer
        attribution='&copy; OpenStreetMap contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MarkerClusterGroup>
        {sensorBoxes.map(box => (
          <Marker 
            key={`${box.box_id}-${mapKey}`} 
            position={[box.lat, box.lon]}
          >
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
    </MapContainer>
  );
}
