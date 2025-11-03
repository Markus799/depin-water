'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer,
  ReferenceLine
} from 'recharts';

type Row = { ts: string; value: number; unit?: string };

const fmtHM = (ms: number) =>
  new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

const fmtExact = (ms: number) =>
  new Date(ms).toLocaleTimeString('de-DE', {
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  });

export default function SensorDetail() {
  const { id } = useParams<{ id: string }>();
  const [rows, setRows] = useState<Row[]>([]);
  const [unit, setUnit] = useState<string>('');
  const [name, setName] = useState<string>(String(id)); // fallback: id
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // 1) Daten laden (24h)
  useEffect(() => {
    if (!id) return;
    const now = new Date();
    const from = new Date(now.getTime() - 24 * 3600e3).toISOString();
    const to = now.toISOString();

    // Zeitreihe
    fetch(`${process.env.NEXT_PUBLIC_API_BASE}/timeseries/${id}?from=${from}&to=${to}`)
      .then(r => r.json())
      .then((data: any[]) => {
        const mapped = data.map(d => ({
          ts: d.ts,
          value: Number(d.value),
          unit: d.unit || ''
        }));
        setRows(mapped);
        setUnit(mapped[0]?.unit || '');
      })
      .catch(e => setErr(e.message))
      .finally(() => setLoading(false));

    // Sensorname besorgen (versuche /sensors/:id; fallback: /sensors -> find)
    const base = process.env.NEXT_PUBLIC_API_BASE;
    fetch(`${base}/sensors/${id}`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then((s: any) => setName(s?.name || s?.id || String(id)))
      .catch(() =>
        fetch(`${base}/sensors`)
          .then(r => r.json())
          .then((list: any[]) => {
            const s = list.find(x => String(x.id) === String(id));
            setName(s?.name || String(id));
          })
          .catch(() => setName(String(id)))
      );
  }, [id]);

  // 2) Chart-Daten: numerische Zeit (ms) → volle Achsenkontrolle
  const chartData = useMemo(
    () => rows.map(d => ({ t: Date.parse(d.ts), value: d.value })),
    [rows]
  );

  // 3) Y-Skala mit Puffer
  const [yMin, yMax] = useMemo(() => {
    if (!rows.length) return [0, 1];
    const vals = rows.map(r => r.value);
    const min = Math.min(...vals), max = Math.max(...vals);
    const pad = Math.max(0.5, (max - min) * 0.1);
    return [Math.floor((min - pad) * 10) / 10, Math.ceil((max + pad) * 10) / 10];
  }, [rows]);

  // 4) X-Ticks alle 30 Minuten
  const ticks = useMemo(() => {
    if (!chartData.length) return [] as number[];
    const minMs = chartData[0].t;
    const maxMs = chartData[chartData.length - 1].t;
    const halfHour = 30 * 60 * 1000;

    // auf halbe Stunde runden: start abwärts, ende aufwärts
    const start = Math.floor(minMs / halfHour) * halfHour;
    const end = Math.ceil(maxMs / halfHour) * halfHour;

    const t: number[] = [];
    for (let ms = start; ms <= end; ms += halfHour) t.push(ms);
    return t;
  }, [chartData]);

  // 5) Durchschnittslinie
  const avg = useMemo(() => {
    if (!rows.length) return undefined;
    return rows.reduce((s, r) => s + r.value, 0) / rows.length;
  }, [rows]);

  return (
    <main className="p-6 space-y-4">
      <h1 className="text-xl font-semibold">{name}</h1>

      {loading && <p>Lade Messwerte…</p>}
      {err && <p className="text-red-600">Fehler: {err}</p>}

      {!loading && rows.length > 0 && (
        <div className="w-full h-[420px] bg-white border rounded-2xl p-3 shadow-sm">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 24, left: 8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="t"
                type="number"
                domain={['dataMin', 'dataMax']}
                ticks={ticks}
                tickFormatter={fmtHM}          // 12:00, 12:30, …
                tick={{ fontSize: 11 }}
              />
              <YAxis
                domain={[yMin, yMax]}
                tick={{ fontSize: 11 }}
                label={{ value: unit || '', angle: -90, position: 'insideLeft', offset: 8 }}
              />
              <Tooltip
                labelFormatter={(ms: any) => `Zeit: ${fmtExact(Number(ms))}`} // exakte Uhrzeit
                formatter={(val: any) => [`${Number(val).toFixed(2)} ${unit || ''}`, 'Wert']}
              />

              <Line
                type="monotone"
                dataKey="value"
                stroke="#2563eb"
                strokeWidth={2.25}
                dot={{ r: 3, strokeWidth: 1 }}
                activeDot={{ r: 5 }}
              />

              {avg !== undefined && (
                <ReferenceLine
                  y={avg}
                  stroke="#9ca3af"
                  strokeDasharray="4 4"
                  label={{
                    value: `Ø ${avg.toFixed(2)}${unit ? ' ' + unit : ''}`,
                    position: 'insideTopRight',
                    fill: '#6b7280',
                    fontSize: 11
                  }}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {!loading && rows.length === 0 && (
        <p className="text-gray-500">Keine Daten im gewählten Zeitraum.</p>
      )}
    </main>
  );
}
