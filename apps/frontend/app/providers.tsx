'use client';

import { ReactNode, useState } from 'react';
import { WagmiProvider, createConfig, http } from 'wagmi';
import { polygonAmoy } from 'wagmi/chains';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// --- Optional (nur wenn du RainbowKit nutzt) ---
import '@rainbow-me/rainbowkit/styles.css';
import { RainbowKitProvider } from '@rainbow-me/rainbowkit';
// ------------------------------------------------

// RPC aus ENV oder Default
const RPC = process.env.NEXT_PUBLIC_RPC_URL || 'https://rpc-amoy.polygon.technology';

// Minimaler wagmi-Config (ohne WalletConnect-Projekt-ID)
const config = createConfig({
  chains: [polygonAmoy],
  transports: { [polygonAmoy.id]: http(RPC) },
});

export default function Providers({ children }: { children: ReactNode }) {
  // QueryClient einmalig pro App-Session
  const [queryClient] = useState(() => new QueryClient());

  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider>
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
