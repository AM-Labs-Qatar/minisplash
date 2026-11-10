import type { NextConfig } from 'next';
import os from 'os';

let interfaces:ReturnType<typeof os.networkInterfaces>={};
try{interfaces=os.networkInterfaces();}catch{}
const lanHosts = Object.values(interfaces)
  .flat()
  .filter((iface): iface is NonNullable<typeof iface> => Boolean(iface) && !iface?.internal && iface?.family === 'IPv4')
  .map((iface) => iface.address);

const nextConfig: NextConfig = {
  agentRules: false,
  allowedDevOrigins: ['127.0.0.1', 'localhost', ...lanHosts],
  devIndicators: false,
};

export default nextConfig;
