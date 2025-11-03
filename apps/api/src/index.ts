import Fastify from 'fastify';
import { Pool } from 'pg';
import 'dotenv/config';
import { buildAndUploadDailySnapshot } from './proof';

const app = Fastify();

// Register CORS plugin
app.register(import('@fastify/cors'), {
  origin: ['http://localhost:3000', 'http://127.0.0.1:3000'],
  credentials: true
});

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Sensors
app.get('/sensors', async () => {
  const { rows } = await pool.query('SELECT * FROM sensors LIMIT 1000');
  return rows;
});

// Timeseries
app.get('/timeseries/:sensorId', async (req:any) => {
  const { sensorId } = req.params;
  const { from, to } = req.query as any;
  const { rows } = await pool.query(
    `SELECT ts, value, unit FROM measurements
     WHERE sensor_id=$1 AND ts BETWEEN $2::timestamptz AND $3::timestamptz
     ORDER BY ts ASC`,
    [sensorId, from ?? 'epoch', to ?? 'now']
  );
  return rows;
});

// Aggregation (stündlich, letzte 24h)
app.get('/aggregations/:sensorId/hourly', async (req:any) => {
  const { sensorId } = req.params;
  const { rows } = await pool.query(
    `SELECT bucket as ts, avg_value, min_value, max_value, n
     FROM measurements_hourly
     WHERE sensor_id=$1
       AND bucket > now() - interval '24 hours'
     ORDER BY ts ASC`,
    [sensorId]
  );
  return rows;
});

// Build snapshot endpoint for oracle
app.post('/__buildSnapshot', async () => {
  console.log('[API] /__buildSnapshot called');
  const result = await buildAndUploadDailySnapshot();
  console.log('[API] /__buildSnapshot result', result);
  return result;
});


app.listen({ port: Number(process.env.PORT) || 3001, host: '0.0.0.0' });
