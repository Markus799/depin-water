import { parseAbi } from 'viem';
export { REGISTRY_ABI } from './registryAbi';

export const WATER_TOKEN = '0x4612357B7884a2087F33E6920c3e8B4730B7aC76' as const;
export const REGISTRY = '0xb818D43FE1AdcBa978d084c54F3e72102ea51449' as const;

export const ERC20_ABI = parseAbi([
  'function balanceOf(address) view returns (uint256)',
  'function decimals() view returns (uint8)',
]);