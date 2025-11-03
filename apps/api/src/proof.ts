import 'dotenv/config';
import { Pool } from 'pg';
import { keccak256, toBytes, stringToHex } from 'viem';
import fetch from 'node-fetch';
import * as FormData from 'form-data';

function readEnv(name: string, required = false, def?: string) {
  const v = process.env[name] ?? def;
  if (required && !v) throw new Error(`Missing env ${name}`);
  return v!;
}

// JSON-Pfad wie "data.cid" auflösen
function pick(obj: any, path: string) {
  if (!path) return undefined;
  return path.split('.').reduce((acc, key) => (acc && key in acc ? acc[key] : undefined), obj);
}


async function uploadJsonToPinata(jsonPayload: string): Promise<string> {
  const url = process.env.PINATA_UPLOAD_URL!;
  const jwt = process.env.PINATA_JWT!;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${jwt}`,
      'Content-Type': 'application/json'
    },
    body: jsonPayload
  });

  const raw = await res.text();
  if (!res.ok) throw new Error(`Pinata HTTP ${res.status}: ${raw.slice(0,300)}`);
  const out = JSON.parse(raw);

  // Pinata gibt die CID unter "IpfsHash" zurück
  const cid = out.IpfsHash;
  if (!cid) throw new Error(`Pinata-Antwort ohne IpfsHash: ${raw.slice(0,300)}`);
  return String(cid);
}


export function cidToHttpUrl(cid: string): string {
  const base = (process.env.IPFS_PUBLIC_GATEWAY || 'https://ipfs.io/ipfs/').replace(/\/+$/, '/');
  return `${base}${cid}`;
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function buildAndUploadDailySnapshot() {
  const end = new Date();
  const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);

  const { rows } = await pool.query(
    `SELECT sensor_id,
            date_trunc('hour', ts) AS hour_bucket,
            avg(value) AS avg,
            min(value) AS min,
            max(value) AS max,
            count(*) AS n
       FROM measurements
      WHERE ts BETWEEN $1 AND $2
   GROUP BY sensor_id, hour_bucket
   ORDER BY sensor_id, hour_bucket`,
    [start.toISOString(), end.toISOString()]
  );

  const payload = {
    meta: { generator: 'depin-water-mvp', version: 1,
      period: { start: start.toISOString(), end: end.toISOString() },
      createdAt: new Date().toISOString() },
    data: rows,
  };

  const json = JSON.stringify(payload);
  const root = keccak256(toBytes(stringToHex(json)));

  const cid = await uploadJsonToPinata(json);
  return { cid, root, start: payload.meta.period.start, end: payload.meta.period.end, url: cidToHttpUrl(cid) };
}

if (require.main === module) {
  buildAndUploadDailySnapshot().then(console.log).catch((e) => { console.error(e); process.exit(1); });
}
