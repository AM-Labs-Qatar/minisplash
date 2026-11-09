import type { NextConfig } from 'next';
import os from 'os';

const lanHosts = Object.values(os.networkInterfaces())
  .flat()
  .filter((iface): iface is NonNullable<typeof iface> => Boolean(iface) && !iface.internal && iface.family === 'IPv4')
  .map((iface) => iface.address);

const nextConfig: NextConfig = {
  agentRules: false,
  allowedDevOrigins: ['127.0.0.1', 'localhost', ...lanHosts],
  devIndicators: false,
};

export default nextConfig;
