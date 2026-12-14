import type { NextConfig } from 'next';
import os from 'os';

let interfaces:ReturnType<typeof os.networkInterfaces>={};
try{interfaces=os.networkInterfaces();}catch{}
const lanHosts = Object.values(interfaces)
  .flat()
  .filter((iface): iface is NonNullable<typeof iface> => Boolean(iface) && !iface?.internal && iface?.family === 'IPv4')
  .map((iface) => iface.address);

const invoiceAssets = ['./node_modules/@fontsource/noto-sans-arabic/files/*arabic-400-normal.woff', './public/assets/brand-logo.png'];

const nextConfig: NextConfig = {
  agentRules: false,
  serverExternalPackages: ['pdfkit', 'exceljs'],
  outputFileTracingIncludes: {
    '/staff/pdf-worker': ['./node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'],
    '/staff/invoices/*/pdf': invoiceAssets,
    '/book/invoice/*': invoiceAssets,
  },
  allowedDevOrigins: ['127.0.0.1', 'localhost', ...lanHosts],
  devIndicators: false,
};

export default nextConfig;
