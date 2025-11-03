import axios from 'axios';
import { Pool } from 'pg';
import cron from 'node-cron';
import 'dotenv/config';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// ---- Konfigurierbar über ENV ----
const PHENOMENA = (
  process.env.PHENOMENA ??
  'temperature,humidity'
).split(',').map(s => s.trim().toLowerCase());

const BBOX = process.env.BBOX ?? '13.0,52.3,13.8,52.7';
const HOURS_BACK = Number(process.env.HOURS_BACK ?? 24);
const OSEM_BASE = process.env.OPENSENSEMAP_API ?? 'https://api.opensensemap.org/boxes';

// Aliase (en/de) - mapping available sensors to soil equivalents
const PHENOMENON_ALIASES: Record<string, string[]> = {
  'temperature': ['temperatur', 'temperature', 'temp'],
  'humidity': ['luftfeuchtigkeit', 'humidity', 'feuchte', 'moisture'],
};

// kleine Helper
const sleep = (ms:number)=> new Promise(r=>setTimeout(r, ms));
const nowIso = () => new Date().toISOString();

function matchesAnyPhenomenon(sensor: any) {
  const title = (sensor?.title ?? '').toLowerCase();
  const p = (sensor?.phenomenon ?? '').toLowerCase();
  for (const key of PHENOMENA) {
    const aliases = PHENOMENON_ALIASES[key] ?? [key];
    if (aliases.includes(p) || aliases.some(a => title.includes(a))) return key; // return canonical key
  }
  return null;
}

async function upsertSensor(s:any, p:string) {
  await pool.query(
    `INSERT INTO sensors (id, box_id, name, phenomenon, unit, lat, lon)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (id) DO UPDATE
       SET name=EXCLUDED.name,
           phenomenon=EXCLUDED.phenomenon,
           unit=EXCLUDED.unit,
           lat=EXCLUDED.lat,
           lon=EXCLUDED.lon`,
    [s._id, s.box, s.title ?? s._id, p, s.unit ?? '', s.location?.coordinates?.[1] ?? null, s.location?.coordinates?.[0] ?? null]
  );
}

async function insertMeasurement(sensorId:string, ts:string, value:number, unit:string|null) {
  await pool.query(
    `INSERT INTO measurements (sensor_id, ts, value, unit)
     VALUES ($1,$2,$3,$4)
     ON CONFLICT DO NOTHING`,
    [sensorId, new Date(ts).toISOString(), Number(value), unit]
  );
}

async function fetchLast24hForSensor(boxId:string, sensorId:string, unit:string|null) {
  const to = new Date();
  const from = new Date(to.getTime() - HOURS_BACK * 3600_000);
  const url = `${OSEM_BASE}/${boxId}/data/${sensorId}?from=${from.toISOString()}&to=${to.toISOString()}`;
  const { data } = await axios.get(url, {
    timeout: 20000,
    headers: { 'User-Agent': 'depin-water-mvp/1.0' }
  });
  let ins = 0;
  for (const m of data as any[]) {
    if (m?.createdAt != null && m?.value != null) {
      await insertMeasurement(sensorId, m.createdAt, Number(m.value), unit);
      ins++;
    }
  }
  return ins;
}

async function fetchAndStore() {
  console.log(`[ingest] start ${nowIso()} PHENOMENA=${PHENOMENA.join(',')} BBOX=${BBOX}`);
  
  let sensorCount = 0;
  let measCount = 0;

  // Fetch for each phenomenon
  for (const phenomenon of PHENOMENA) {
    const url = `${OSEM_BASE}?format=json&phenomenon=${encodeURIComponent(phenomenon)}&bbox=${BBOX}`;
    console.log(`[ingest] fetching ${phenomenon} from ${url}`);
    
    try {
      const { data: boxes } = await axios.get(url, {
        timeout: 20000,
        headers: { 'User-Agent': 'depin-water-mvp/1.0' }
      });

      for (const box of boxes as any[]) {
        const coords =
          box.currentLocation?.coordinates ??
          box.loc?.[0]?.geometry?.coordinates ?? null;

        for (const s of (box.sensors ?? [])) {
          const matchedPhenomenon = matchesAnyPhenomenon(s);
          if (!matchedPhenomenon) continue;

          sensorCount++;
          await upsertSensor({
            _id: s._id,
            box: box._id,
            title: s.title ?? s.phenomenon ?? s._id,
            unit: s.unit ?? null,
            location: { coordinates: coords ?? [] }
          }, matchedPhenomenon);

          // 1) Try lastMeasurement if available
          const last = s?.lastMeasurement;
          if (last?.createdAt && last?.value != null) {
            await insertMeasurement(s._id, last.createdAt, Number(last.value), s.unit ?? null);
            measCount++;
            continue;
          }

          // 2) Fallback: Backfill last N hours
          try {
            const added = await fetchLast24hForSensor(box._id, s._id, s.unit ?? null);
            measCount += added;
            await sleep(150); // light throttling
          } catch (e:any) {
            console.warn(`[ingest] backfill fail for sensor ${s._id}: ${e.message}`);
          }
        }
      }
    } catch (e: any) {
      console.warn(`[ingest] failed to fetch ${phenomenon}: ${e.message}`);
    }
  }

  console.log(`[ingest] done sensors=${sensorCount} measurements+${measCount}`);
}

cron.schedule('*/10 * * * *', fetchAndStore);
fetchAndStore().catch(err => {
  console.error('[ingest] fatal', err);
  process.exitCode = 1;
});