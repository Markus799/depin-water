## depin-water

Decentralized water sensing MVP that ingests open sensor data, aggregates and proves daily snapshots to IPFS, and publishes a verifiable report hash on-chain. A Next.js frontend visualizes live and historical measurements and interacts with the on-chain registry.

### Monorepo layout
- `apps/api`: Fastify API server, data ingestion, snapshot/proof builder
- `apps/oracle`: On-chain publisher that submits daily report metadata to the registry contract
- `apps/frontend`: Next.js app with maps, charts and wallet connectivity
- `infra/`: Local services via Docker (TimescaleDB/Postgres, Redis, Adminer)
- `sql/`: Database schema and TimescaleDB continuous aggregation

### Quick start
1) Prerequisites
- Node.js 20+ and pnpm
- Docker (for TimescaleDB, Redis, Adminer)

2) Install dependencies
```bash
pnpm install
```

3) Configure environment variables
- Create `.env` files as needed (see Environment variables below).

4) Start the full stack (infra + API + ingest + oracle + web)
```bash
pnpm dev
```
- Frontend: http://localhost:3000
- API: http://localhost:3001
- Adminer: http://localhost:8080 (system: PostgreSQL, server: timescaledb, user: postgres, password: postgres, db: depin)

For a lighter dev cycle without the oracle, use:
```bash
pnpm dev:lite
```

### Architecture overview
- Ingestion pulls sensor data from OpenSenseMap on a cron schedule, normalizes and stores into TimescaleDB.
- API exposes endpoints for sensors, raw timeseries, and hourly aggregations. It can also build a 24h snapshot, upload it to IPFS (Pinata), and compute a Keccak-256 root over the JSON payload.
- Oracle triggers the snapshot build (via API or local fallback) and writes `(root, cid, start, end)` to the on-chain registry contract using `viem`.
- Frontend reads from the API for visualizations and from the blockchain/IPFS for latest report info; wallet connectivity via RainbowKit/Wagmi.

### Blockchain & Smart Contracts
- Authoring: Contracts were authored and deployed with Remix (`Remix-Files/`).
- Language/Compiler: Solidity ^0.8.20; uses OpenZeppelin contracts.
- Network: Polygon Amoy testnet (used by the oracle and frontend).

Contracts
- `WaterToken.sol` (ERC20)
  - Based on OpenZeppelin `ERC20` + `AccessControl`.
  - Symbol: `WATER`. Initial supply minted to admin in constructor.
  - `MINTER_ROLE` gated `mint(address to, uint256 amount)` for controlled emissions.
- `WaterReportRegistry.sol`
  - Based on OpenZeppelin `Ownable`.
  - Stores reports `{ id, root, cid, startTs, endTs, blockNo, confirmations }`.
  - `submitReport(bytes32 root, string cid, uint64 startTs, uint64 endTs)` — onlyOwner, increments `latestReportId` and records the report.
  - `confirmReport(uint256 reportId)` — allows a user to confirm once per report; mints `rewardAmount` WATER through the `token.mint` hook until `maxRewardsPerReport` is reached.
  - Admin parameters: `setRewardAmount`, `setMaxRewardsPerReport`.

On-chain integration
- The oracle writes reports via `submitReport` using `viem` with `CONTRACT_ADDRESS` on Polygon Amoy.
- The frontend reads `latestReport` and allows users to call `confirmReport` (see `apps/frontend/app/constants.ts` and `registryAbi.ts`).
- Token and registry addresses are configured in the frontend constants; ensure they match deployments.

### Tech stack and libraries

Frontend (`apps/frontend`)
- Framework: Next.js 15 (Turbopack), React 19, TypeScript
- Wallets/Web3: Wagmi, RainbowKit, Viem
- Data fetching/state: TanStack React Query
- Maps: Leaflet, React-Leaflet
- Charts: Recharts
- Styling: Tailwind CSS v4 (`@tailwindcss/postcss`), global CSS
- Tooling: ESLint (flat config via `eslint-config-next`), SVGR for inline SVG via Next webpack rule

API/Backend (`apps/api`)
- Runtime: Node.js + TypeScript (`ts-node`/`tsx` for dev)
- Web server: Fastify 5 with `@fastify/cors`
- Scheduling: `node-cron`
- HTTP: `axios`, `node-fetch`
- Validation/types: `zod`
- Database client: `pg`
- Crypto/encoding: `viem` (keccak256, bytes helpers), `multiformats`
- Env: `dotenv`

Oracle (`apps/oracle`)
- Web3: `viem` (wallet client, public client, `privateKeyToAccount`, chains)
- Network: `node-fetch`
- DB/encoding: `pg`, `multiformats`
- Upload helpers: `form-data` (if/when needed)
- Env: `dotenv`

Data & Infra
- Database: TimescaleDB (PostgreSQL 16 base)
- Admin UI: Adminer
- Cache/Broker (reserved): Redis 7
- Orchestration: Docker Compose (`infra/docker-compose.yml`)

Repo & Tooling
- Package manager: pnpm workspaces (`pnpm-workspace.yaml`)
- Concurrency: `concurrently` for multi-process dev
- TypeScript across all packages

### Wallets
- Wallet: MetaMask was used for development (deployments via Remix and user interactions in the frontend).
- Frontend integration: RainbowKit + Wagmi auto-detect MetaMask in the browser; no WalletConnect is required for local testing.
- Network setup: Add/connect MetaMask to Polygon Amoy and fund the account with test MATIC before confirming reports or submitting transactions.

### Database schema
TimescaleDB stores sensors and measurements with a hypertable on `measurements.ts` and a continuous aggregate for hourly stats.

```startLine:endLine:sql/001_schema.sql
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
```

### API endpoints
- `GET /sensors` – list up to 1000 sensors
- `GET /timeseries/:sensorId?from=ISO&to=ISO` – raw measurements for a sensor
- `GET /aggregations/:sensorId/hourly` – last 24h hourly bucketed stats
- `POST /__buildSnapshot` – builds 24h snapshot, uploads JSON to IPFS (Pinata), returns `{ cid, root, start, end, url }`

Default server host/port: `0.0.0.0:${PORT||3001}`

### Environment variables

Common/Infra
- `DATABASE_URL` (API, Oracle): e.g. `postgres://postgres:postgres@localhost:5432/depin`

API (`apps/api`)
- `PORT` (optional): API port (default 3001)
- `PHENOMENA` (optional): comma list, default `temperature,humidity`
- `BBOX` (optional): `minLon,minLat,maxLon,maxLat`, default `13.0,52.3,13.8,52.7`
- `HOURS_BACK` (optional): lookback for backfill, default `24`
- `OPENSENSEMAP_API` (optional): default `https://api.opensensemap.org/boxes`
- `PINATA_UPLOAD_URL` (required for snapshot upload): Pinata JSON pin endpoint (e.g. `https://api.pinata.cloud/pinning/pinJSONToIPFS`)
- `PINATA_JWT` (required): Pinata JWT for authorization
- `IPFS_PUBLIC_GATEWAY` (optional): default `https://ipfs.io/ipfs/`

Oracle (`apps/oracle`)
- `API_PROOF_URL` (optional): API base URL, used to call `POST /__buildSnapshot`
- `RPC_URL` (required): chain RPC endpoint (e.g. Polygon Amoy)
- `PRIVATE_KEY` (required): hex private key (with or without `0x`)
- `CONTRACT_ADDRESS` (required): registry contract address

Frontend (`apps/frontend`)
- `NEXT_PUBLIC_RPC_URL` (optional): RPC URL for Wagmi transport (defaults to Polygon Amoy public RPC)
- Contract addresses are set in `app/constants.ts` (`REGISTRY`, `WATER_TOKEN`).

### Development scripts
Root
- `pnpm dev:infra` – start Docker services (TimescaleDB, Adminer, Redis)
- `pnpm dev:api` – run API server in watch mode
- `pnpm dev:ingest` – run ingestion scheduler
- `pnpm dev:oracle` – start oracle (delayed to allow API/DB startup)
- `pnpm dev:web` – start Next.js frontend
- `pnpm dev` – run all above concurrently
- `pnpm dev:lite` – infra + API + ingest + web

API (`apps/api`)
- `pnpm dev` – `ts-node src/index.ts`
- `pnpm ingest` – `ts-node src/ingest.ts`

Oracle (`apps/oracle`)
- `pnpm start` – run `index.ts`
- `pnpm debug` – run `debug-contract.ts`
- `pnpm check-balance` – run balance helper

Frontend (`apps/frontend`)
- `pnpm dev` – Next dev with Turbopack
- `pnpm build` – Next build (Turbopack)
- `pnpm start` – start production server
- `pnpm lint` – run ESLint

### Notable implementation details
- Next.js webpack fallback disables `fs/net/tls` in the browser bundle and enables SVGR for `*.svg` imports.
- Snapshot root is computed as `keccak256` over the serialized JSON payload of the 24h snapshot.
- Oracle uses `viem` on Polygon Amoy testnet; balance and parameter checks are logged before submission.
- TimescaleDB continuous aggregates provide hourly rollups for efficient charting.

### Troubleshooting
- API cannot connect to DB: verify `DATABASE_URL` and that TimescaleDB container is up.
- Oracle fails with insufficient funds: fund the configured wallet on the selected testnet.
- Pinata upload errors: verify `PINATA_UPLOAD_URL` and `PINATA_JWT`.
- Frontend map tiles not loading: ensure network access and Leaflet CSS is bundled (imported by React-Leaflet).

### License
ISC (see individual package manifests for details)


