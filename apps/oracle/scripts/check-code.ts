// scripts/check-code.ts
import 'dotenv/config';
import { createPublicClient, http } from 'viem';
import { polygon } from 'viem/chains';

const addr = process.env.CONTRACT_ADDRESS as `0x${string}`;
const client = createPublicClient({ chain: polygon, transport: http(process.env.RPC_URL!) });

const run = async () => {
  const code = await client.getBytecode({ address: addr });
  console.log('Chain: 137, Address:', addr);
  console.log('Bytecode present?', !!code, code ? `length=${code.length}` : '');
};
run();
