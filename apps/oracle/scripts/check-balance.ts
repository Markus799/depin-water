/// <reference types="node" />
import 'dotenv/config';
import { createWalletClient, createPublicClient, http, formatEther } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { polygonAmoy } from 'viem/chains';

async function main() {
  if (!process.env.PRIVATE_KEY || !process.env.RPC_URL) {
    throw new Error('Bitte PRIVATE_KEY und RPC_URL in .env setzen');
  }
  const account = privateKeyToAccount(process.env.PRIVATE_KEY as `0x${string}`);
  const walletClient = createWalletClient({ chain: polygonAmoy, transport: http(process.env.RPC_URL) });
  const publicClient = createPublicClient({ chain: polygonAmoy, transport: http(process.env.RPC_URL) });

  const [chainId, balance] = await Promise.all([
    walletClient.getChainId(),
    publicClient.getBalance({ address: account.address }),
  ]);

  console.log('ChainId:', chainId);
  console.log('Address:', account.address);
  console.log('Balance (POL):', formatEther(balance));
}

main().catch((e) => { console.error(e); process.exit(1); });
