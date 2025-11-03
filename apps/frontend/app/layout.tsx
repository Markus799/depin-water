import './globals.css';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import type { Metadata } from 'next';
import Providers from './providers';

export const metadata: Metadata = {
  title: 'DePIN Water',
  description: 'MVP Dashboard',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body className="min-h-screen antialiased">
        <Providers>
        <div className="p-4 border-b flex justify-between items-center">
            <h1 className="font-semibold text-lg">DePIN Water</h1>
            <ConnectButton /> 
          </div>
          {children}
        </Providers>
      </body>
    </html>
  );
}
