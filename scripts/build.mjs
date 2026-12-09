import { build } from 'esbuild';

const url = process.env.SUPABASE_URL?.trim() || '';
const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || '';
const companyDomain = process.env.SANTA_COMPANY_DOMAIN?.trim().toLowerCase() || '';
if (url || key || companyDomain) {
  if (!url || !key || !companyDomain) throw Error('Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and SANTA_COMPANY_DOMAIN together.');
  const endpoint = new URL(url);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash)
    throw Error('SUPABASE_URL must be an HTTPS project origin.');
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))
    throw Error('Only a Supabase publishable key may be included in the browser bundle.');
  if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(companyDomain))
    throw Error('SANTA_COMPANY_DOMAIN must be a domain without an @ sign.');
}
await build({
  entryPoints: ['src/app.js'], bundle: true, minify: true, target: 'es2022',
  outfile: 'dist/app.js',
  define: { __SANTA_CONFIG__: JSON.stringify({ url, key, companyDomain }) },
});
