const SUPABASE_URL = 'https://geopvieetgkrpkdoevgb.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_S1ulnXySvGSRXitn3QAdsg_Bfe6Q1xX';

async function callSupabaseRpc(fnName, params = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`
    },
    body: JSON.stringify(params)
  });

  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export default {
  // Runs automatically every 1 minute via Cloudflare Cron Trigger (* * * * *)
  async scheduled(event, env, ctx) {
    const pingTask = (async () => {
      const result = await callSupabaseRpc('va_ping', { p_source: 'cloudflare-cron' });
      console.log('[Cron Keep-Alive]', event.cron, result.status, JSON.stringify(result.data));
    })();
    ctx.waitUntil(pingTask);
  },

  // Serves static site assets + manual health/cron status endpoints
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/ping') {
      const result = await callSupabaseRpc('va_ping', { p_source: 'manual-http' });
      return new Response(JSON.stringify(result.data), {
        status: result.ok ? 200 : 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    if (url.pathname === '/api/cron-status') {
      const result = await callSupabaseRpc('va_ping_status');
      return new Response(JSON.stringify(result.data), {
        status: result.ok ? 200 : 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    // Serve static frontend files (index.html, login.html, videos.html, permissions.html, css/, js/)
    return env.ASSETS.fetch(request);
  }
};
