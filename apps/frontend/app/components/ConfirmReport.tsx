'use client';
import { useAccount, useReadContract, useWriteContract } from 'wagmi';
import { formatUnits } from 'viem';
import { WATER_TOKEN, REGISTRY, ERC20_ABI, REGISTRY_ABI } from '../constants';

export default function ConfirmReport() {
  const { address } = useAccount();

  const { data: latest } = useReadContract({
    address: REGISTRY,
    abi: REGISTRY_ABI,
    functionName: 'latestReport'
  });

  const { data: bal } = useReadContract({
    address: WATER_TOKEN,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: address ? [address] : undefined
  });

  const { data: dec } = useReadContract({
    address: WATER_TOKEN,
    abi: ERC20_ABI,
    functionName: 'decimals'
  });

  const { writeContract, isPending } = useWriteContract();

  if (!latest) return null;
  const reportId = (latest as any).id as bigint;

  return (
    <div className="border rounded-xl p-4 space-y-3">
      <div className="text-sm">Letzter Report: ID {reportId?.toString?.() ?? '-'}</div>
      <button
        className="px-4 py-2 rounded bg-black text-white disabled:opacity-50"
        disabled={!address || isPending}
        onClick={() => writeContract({
          address: REGISTRY,
          abi: REGISTRY_ABI,
          functionName: 'confirmReport',
          args: [reportId],
        })}
      >
        Report bestätigen & WATER verdienen
      </button>
      {address && bal != null && dec != null && (
        <div className="text-sm opacity-80">
          Dein WATER: {formatUnits(bal as bigint, Number(dec))} WATER
        </div>
      )}
    </div>
  );
}
