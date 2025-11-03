'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useReadContract } from 'wagmi';
import { REGISTRY, REGISTRY_ABI } from './constants';
import ConfirmReport from './components/ConfirmReport';
import MapView from './components/MapView';

// --- Dynamische Leaflet-Komponenten (SSR-kompatibel) ---
const MapContainer = dynamic(() => import('react-leaflet').then(m => m.MapContainer), { ssr: false });
const TileLayer = dynamic(() => import('react-leaflet').then(m => m.TileLayer), { ssr: false });
const Marker = dynamic(() => import('react-leaflet').then(m => m.Marker), { ssr: false });
const Popup = dynamic(() => import('react-leaflet').then(m => m.Popup), { ssr: false });

// --- Typen ---
interface ReportData {
  id?: number;
  root?: string;
  cid?: string;
  startTs?: number;
  endTs?: number;
  blockNo?: number;
  confirmations?: number;
}

interface Sensor {
  id: string;
  name: string;
  lat: number;
  lon: number;
  phenomenon: string;
  unit: string;
  box_id?: string;
}

interface SensorBox {
  box_id: string;
  lat: number;
  lon: number;
  sensors: Sensor[];
}

// --- Komponente ---
export default function Page() {
  const [sensorBoxes, setSensorBoxes] = useState<SensorBox[]>([]);
  const [report, setReport] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);

  // --- Blockchain-Report aus Registry lesen ---
  const { data, error: readError } = useReadContract({
    address: REGISTRY,
    abi: REGISTRY_ABI,
    functionName: 'latestReport',
  });

  useEffect(() => {
    if (readError) {
      setError(readError.message);
    } else if (data) {
      try {
        // Abhängig von ABI-Struktur (tuple oder array)
        const r: any = data as any;
        const parsed: ReportData = Array.isArray(r)
          ? {
              id: Number(r[0]),
              root: r[1],
              cid: r[2],
              startTs: Number(r[3]),
              endTs: Number(r[4]),
              blockNo: Number(r[5]),
              confirmations: Number(r[6]),
            }
          : {
              id: Number(r.id),
              root: r.root,
              cid: r.cid,
              startTs: Number(r.startTs),
              endTs: Number(r.endTs),
              blockNo: Number(r.blockNo),
              confirmations: Number(r.confirmations),
            };
        setReport(parsed);
      } catch (err: any) {
        setError(err.message);
      }
    }
  }, [data, readError]);

  // --- Sensors von API holen ---
  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_BASE}/sensors`)
      .then(res => res.json())
      .then((data: any[]) => {
        // Filter soil-related sensors
        const soilSensors: Sensor[] = data
          .filter(sensor => sensor.lat != null && sensor.lon != null)
          .filter(sensor => {
            const phenomenon = (sensor.phenomenon ?? '').toLowerCase();
            const title = (sensor.name ?? '').toLowerCase();
            return phenomenon.includes('soil moisture') ||
                   phenomenon.includes('temperature') ||
                   title.includes('soil temperature') ||
                   title.includes('bodenfeuchte') ||
                   title.includes('soil moisture');
          })
          .map(sensor => ({
            id: sensor.id,
            name: sensor.name,
            lat: sensor.lat,
            lon: sensor.lon,
            phenomenon: sensor.phenomenon,
            unit: sensor.unit,
            box_id: sensor.box_id,
          }));

        // Group sensors by box_id
        const boxMap = new Map<string, SensorBox>();
        
        soilSensors.forEach(sensor => {
          if (!sensor.box_id) return;
          
          if (!boxMap.has(sensor.box_id)) {
            boxMap.set(sensor.box_id, {
              box_id: sensor.box_id,
              lat: sensor.lat,
              lon: sensor.lon,
              sensors: []
            });
          }
          
          boxMap.get(sensor.box_id)!.sensors.push(sensor);
        });

        const boxes = Array.from(boxMap.values());
        setSensorBoxes(boxes);
      })
      .catch(err => console.error('API error:', err));
  }, []);

  return (
    <main className="p-6 space-y-8">
      <h1 className="text-2xl font-semibold">DePIN Water Dashboard - Boden-Sensoren</h1>

      {/* ---- Aktueller On-Chain Proof ---- */}
      <section className="border rounded-xl p-4 bg-gray-50">
        <h2 className="font-semibold mb-2">Aktueller On-Chain Proof</h2>
        {error ? (
          <div className="p-3 text-sm bg-red-100 border border-red-400 rounded">
            <p className="font-medium text-red-700">❌ Fehler beim Laden der Blockchain-Daten:</p>
            <pre className="text-xs text-red-600 mt-1">{error}</pre>
            <p className="text-xs mt-2">Mögliche Lösungen:</p>
            <ul className="text-xs list-disc pl-5 text-gray-700">
              <li>Stellen Sie sicher, dass der Oracle läuft</li>
              <li>Überprüfen Sie die Netzwerkverbindung</li>
              <li>Kontrakt-Adresse: {REGISTRY}</li>
            </ul>
          </div>
        ) : report ? (
          <div className="space-y-1 text-sm">
            {report.id && <p>Report-ID: {report.id}</p>}
            <p>Root-Hash: {report.root}</p>
            <p>IPFS-CID: <a href={`https://w3s.link/ipfs/${report.cid}`} target="_blank" className="text-blue-600 underline">{report.cid}</a></p>
            <p>Blocknummer: {report.blockNo}</p>
            <p>Zeitraum: {report.startTs} – {report.endTs}</p>
            {report.confirmations !== undefined && <p>Bestätigungen: {report.confirmations}</p>}
          </div>
        ) : (
          <p className="text-sm text-gray-500">Lade On-Chain-Daten...</p>
        )}
      </section>

      {/* ---- Report Bestätigung ---- */}
      <section className="border rounded-xl p-4">
        <h2 className="font-semibold mb-2">Report Bestätigung</h2>
        <ConfirmReport />
      </section>
      <p className="text-sm text-gray-600">
        Tipp: Klicke auf „📍 Mein Standort“, wähle Radius und öffne einen Sensor über das Karten-Popup, um die Zeitreihe zu sehen.
      </p>
      {/* ---- Sensor-Karte ---- */}
      <MapView />
    </main>
  );
}
