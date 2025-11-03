CREATE TABLE IF NOT EXISTS sensors (
  id TEXT PRIMARY KEY,
  box_id TEXT,
  name TEXT,
  phenomenon TEXT,
  unit TEXT,
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION
);

CREATE TABLE IF NOT EXISTS measurements (
  sensor_id TEXT,
  ts TIMESTAMPTZ NOT NULL,
  value DOUBLE PRECISION,
  unit TEXT,
  PRIMARY KEY (sensor_id, ts)
);
-- Hypertable
SELECT create_hypertable('measurements', 'ts', if_not_exists => TRUE);

-- Optional: stündliche Aggregation pro Sensor
CREATE MATERIALIZED VIEW IF NOT EXISTS measurements_hourly
WITH (timescaledb.continuous) AS
SELECT sensor_id,
       time_bucket('1 hour', ts) AS bucket,
       avg(value) AS avg_value,
       min(value) AS min_value,
       max(value) AS max_value,
       count(*)  AS n
FROM measurements
GROUP BY sensor_id, bucket;
