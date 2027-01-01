// Polite fetching for city sources: we say who we are, pause between requests, and retry a request that
// fails on the network (some sites run several servers and one may be misconfigured: USC's calendar
// sometimes answers from a server that leaves a certificate out of its chain). HTTP errors such as
// 404 or 403 are not retried: they're the site's answer, and a blocked site is left alone.
export const AGENT = 'BrokeAndBored/1.0 (free events listings)';
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function get(url, { fetchImpl = fetch, tries = 3, as = 'text', headers = {} } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetchImpl(url, { headers: { 'User-Agent': AGENT, ...headers } });
      if (!res.ok) throw Object.assign(new Error(`${new URL(url).host}: HTTP ${res.status}`), { http: true });
      return as === 'json' ? await res.json() : await res.text();
    } catch (e) {
      if (e.http) throw e;
      last = e;
      await sleep(1000 * (i + 1));
    }
  }
  throw new Error(`${new URL(url).host}: ${last?.cause?.code || last?.message || 'network error'}`);
}
