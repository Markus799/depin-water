import 'dotenv/config';
import { createWalletClient, createPublicClient, http, parseAbi, Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { polygonAmoy } from 'viem/chains';

const abi = parseAbi([
  'function submitReport(bytes32 root, string cid, uint64 startTs, uint64 endTs) external',
  'function latestReport() view returns (bytes32,string,uint64,uint64,uint256)',
]);

async function debugContract() {
  console.log('🔍 Contract Debug Tool');
  console.log('====================');

  // 1. Check environment variables
  console.log('\n1️⃣ Environment Variables:');
  const envVars = {
    PRIVATE_KEY: process.env.PRIVATE_KEY ? '✅ Set' : '❌ Missing',
    RPC_URL: process.env.RPC_URL ? '✅ Set' : '❌ Missing',
    CONTRACT_ADDRESS: process.env.CONTRACT_ADDRESS ? '✅ Set' : '❌ Missing',
    API_PROOF_URL: process.env.API_PROOF_URL ? '✅ Set' : '❌ Missing',
  };
  
  Object.entries(envVars).forEach(([key, status]) => {
    console.log(`  ${key}: ${status}`);
  });

  // Check for missing required vars
  const missing = Object.entries(envVars).filter(([_, status]) => status.includes('❌'));
  if (missing.length > 0) {
    console.log('\n❌ Missing required environment variables:', missing.map(([key]) => key).join(', '));
    return;
  }

  // 2. Test wallet connection
  console.log('\n2️⃣ Wallet Connection:');
  try {
    const formattedPrivateKey = process.env.PRIVATE_KEY!.startsWith('0x') 
      ? process.env.PRIVATE_KEY! 
      : `0x${process.env.PRIVATE_KEY!}`;
    const account = privateKeyToAccount(formattedPrivateKey as Hex);
    const walletClient = createWalletClient({ 
      account, 
      chain: polygonAmoy, 
      transport: http(process.env.RPC_URL) 
    });
    const publicClient = createPublicClient({ 
      chain: polygonAmoy, 
      transport: http(process.env.RPC_URL) 
    });

    console.log(`  Address: ${account.address}`);
    
    const chainId = await walletClient.getChainId();
    console.log(`  Chain ID: ${chainId} (expected: ${polygonAmoy.id})`);
    
    if (chainId !== polygonAmoy.id) {
      console.log('  ⚠️ Warning: Chain ID mismatch!');
    }

    const balance = await publicClient.getBalance({ address: account.address });
    console.log(`  Balance: ${balance.toString()} wei`);
    
    if (balance === 0n) {
      console.log('  ❌ Error: Wallet has no funds!');
      return;
    }

  } catch (error) {
    console.log('  ❌ Wallet connection failed:', error);
    return;
  }

  // 3. Test contract connection
  console.log('\n3️⃣ Contract Connection:');
  try {
    const publicClient = createPublicClient({ 
      chain: polygonAmoy, 
      transport: http(process.env.RPC_URL) 
    });

    const contractAddress = process.env.CONTRACT_ADDRESS as `0x${string}`;
    console.log(`  Contract Address: ${contractAddress}`);

    // Try to read from contract
    const latestReport = await publicClient.readContract({
      address: contractAddress,
      abi,
      functionName: 'latestReport'
    });
    
    console.log('  ✅ Contract is readable');
    console.log('  Latest Report:', latestReport);

  } catch (error) {
    console.log('  ❌ Contract read failed:', error);
    console.log('  This might indicate:');
    console.log('    - Contract address is incorrect');
    console.log('    - Contract is not deployed');
    console.log('    - Contract ABI is incorrect');
    console.log('    - Network/RPC issues');
    return;
  }

  // 4. Test API connection
  console.log('\n4️⃣ API Connection:');
  try {
    const resp = await fetch(`${process.env.API_PROOF_URL}/__buildSnapshot`, { 
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    
    if (resp.ok) {
      const data = await resp.json();
      console.log('  ✅ API is accessible');
      if (typeof data === 'object' && data !== null) {
        console.log('  Sample data:', {
          hasRoot: !!(data as any).root,
          hasCid: !!(data as any).cid,
          hasStart: !!(data as any).start,
          hasEnd: !!(data as any).end
        });
      } else {
        console.log('  Sample data: (unexpected response type)', data);
      }
    } else {
      console.log(`  ❌ API returned ${resp.status}: ${resp.statusText}`);
    }
  } catch (error) {
    console.log('  ❌ API connection failed:', error);
  }

  console.log('\n🎯 Debug Summary:');
  console.log('================');
  console.log('If all checks pass, the issue might be:');
  console.log('• Gas estimation problems');
  console.log('• Contract function logic errors');
  console.log('• Parameter validation in contract');
  console.log('• Network congestion');
  console.log('\nTry running the oracle again with the enhanced logging.');
}

debugContract().catch(console.error);
