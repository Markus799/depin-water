import 'dotenv/config';
import { createWalletClient, createPublicClient, http, parseAbi, Hex, toHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { polygonAmoy } from 'viem/chains';

// Define the expected data structure
interface SnapshotData {
  root: string;
  cid: string;
  start: string;
  end: string;
  url?: string;
}

const abi = parseAbi([
  'function submitReport(bytes32 root, string cid, uint64 startTs, uint64 endTs) external',
]);

async function main() {
  console.log('🚀 Starting oracle execution...');
  
  // Validate environment variables first
  const requiredEnvVars = ['PRIVATE_KEY', 'RPC_URL', 'CONTRACT_ADDRESS'];
  const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);
  if (missingVars.length > 0) {
    throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
  }

  // 1) Snapshot bauen (via API-Script lokal aufrufen)
  let data: SnapshotData | undefined;
  
  // Retry logic for API connection
  const maxRetries = 3;
  let apiSuccess = false;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`📊 Building snapshot via API (attempt ${attempt}/${maxRetries})...`);
      
      // Wait a bit longer on retry attempts
      if (attempt > 1) {
        console.log(`⏳ Waiting ${attempt * 2} seconds before retry...`);
        await new Promise(resolve => setTimeout(resolve, attempt * 2000));
      }
      
      const resp = await fetch(`${process.env.API_PROOF_URL}/__buildSnapshot`, { 
        method: 'POST'
      });
      
      if (!resp.ok) {
        throw new Error(`API call failed: ${resp.status} ${resp.statusText}`);
      }
      
      data = await resp.json() as SnapshotData;
      console.log('✅ API response received:', data);
      apiSuccess = true;
      break;
      
    } catch (error) {
      console.error(`⚠️ API call attempt ${attempt} failed:`, error);
      
      if (attempt === maxRetries) {
        console.error('❌ All API attempts failed, using fallback...');
        break;
      }
    }
  }
  
  // Use fallback if API failed
  if (!apiSuccess) {
    try {
      console.log('🔄 Using local fallback snapshot builder...');
      const { buildAndUploadDailySnapshot } = await import('../api/src/proof');
      data = await buildAndUploadDailySnapshot() as SnapshotData;
      console.log('✅ Fallback snapshot built:', data);
    } catch (fallbackError) {
      console.error('❌ Fallback also failed:', fallbackError);
      throw new Error('Both API and fallback snapshot building failed');
    }
  }

  // Guard: Ensure data is an object and has required properties
  if (
    !data ||
    typeof data !== 'object' ||
    data === null ||
    typeof data.start !== 'string' ||
    typeof data.end !== 'string'
  ) {
    throw new Error('Invalid data received from snapshot builder. Missing start/end dates.');
  }

  const chain = polygonAmoy; // oder baseSepolia
  const privateKey = process.env.PRIVATE_KEY;
  if (!privateKey) {
    throw new Error('PRIVATE_KEY environment variable is required');
  }
  
  // Ensure private key is properly formatted as hex
  const formattedPrivateKey = privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`;
  const account = privateKeyToAccount(formattedPrivateKey as Hex);
  const walletClient = createWalletClient({ account, chain, transport: http(process.env.RPC_URL) });
  const publicClient = createPublicClient({ chain, transport: http(process.env.RPC_URL) });

  // Debug wallet connection
  console.log('🔗 Wallet details:');
  console.log('  Address:', account.address);
  console.log('  Chain ID:', chain.id);
  console.log('  RPC URL:', process.env.RPC_URL);

  // Check balance before transaction
  try {
    const balance = await publicClient.getBalance({ address: account.address });
    console.log('💰 Balance:', balance.toString(), 'wei');
    if (balance === 0n) {
      throw new Error('Insufficient balance: wallet has 0 wei');
    }
  } catch (error) {
    console.error('❌ Balance check failed:', error);
    throw error;
  }

  const startTs = Math.floor(new Date(data.start).getTime()/1000);
  const endTs = Math.floor(new Date(data.end).getTime()/1000);

  // Debug contract call parameters
  console.log('📋 Contract call parameters:');
  console.log('  Contract Address:', process.env.CONTRACT_ADDRESS);
  console.log('  Root:', data.root);
  console.log('  CID:', data.cid);
  console.log('  Start Timestamp:', startTs);
  console.log('  End Timestamp:', endTs);

  // Validate parameters
  if (!data.root || typeof data.root !== 'string') {
    throw new Error('Invalid root parameter');
  }
  if (!data.cid || typeof data.cid !== 'string') {
    throw new Error('Invalid CID parameter');
  }
  if (startTs <= 0 || endTs <= 0) {
    throw new Error('Invalid timestamp parameters');
  }

  try {
    console.log('📝 Submitting contract transaction...');
    const hash = await walletClient.writeContract({
      address: process.env.CONTRACT_ADDRESS as `0x${string}`,
      abi, 
      functionName: 'submitReport',
      args: [data.root as Hex, data.cid, BigInt(startTs), BigInt(endTs)]
    });
    console.log('✅ Transaction submitted successfully!');
    console.log('📄 Transaction hash:', hash);
    
    // Wait for transaction to be mined and get block number
    console.log('⏳ Waiting for transaction to be mined...');
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    console.log('✅ Transaction mined!');
    console.log('📦 Block number:', receipt.blockNumber);
  } catch (error) {
    console.error('❌ Contract execution failed:', error);
    
    // Enhanced error debugging
    if (error instanceof Error) {
      console.error('Error message:', error.message);
      console.error('Error stack:', error.stack);
      
      // Check for common issues
      if (error.message.includes('insufficient funds')) {
        console.error('💡 Solution: Add more funds to your wallet');
      } else if (error.message.includes('nonce')) {
        console.error('💡 Solution: Wait for pending transactions or reset nonce');
      } else if (error.message.includes('gas')) {
        console.error('💡 Solution: Increase gas limit or gas price');
      } else if (error.message.includes('revert')) {
        console.error('💡 Solution: Check contract logic and parameters');
      }
    }
    throw error;
  }

  console.log('🎉 Successfully submitted:', data);
}

main().catch(console.error);
