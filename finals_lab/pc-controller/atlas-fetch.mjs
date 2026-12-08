import {setTimeout as delay} from 'node:timers/promises';

const cooldowns = new Map();
const submissions = new Map();

// Serialize submissions of the same task type so an older room keeps its
// place during a cooldown. Accepted operations can still run concurrently.
export async function fetchAtlas(url, options) {
  const endpoint = options.method === 'POST' ? new URL(url).pathname : 'operation reads';
  if(options.method !== 'POST')return request(url,options,endpoint);
  const prior=submissions.get(endpoint) ?? Promise.resolve();
  const next=prior.catch(()=>{}).then(()=>request(url,options,endpoint));
  submissions.set(endpoint,next);
  try { return await next; }
  finally { if(submissions.get(endpoint)===next)submissions.delete(endpoint); }
}

async function request(url, options, endpoint) {
  for (let attempt = 0; ; attempt++) {
    const wait = (cooldowns.get(endpoint) || 0) - Date.now();
    if (wait > 0) await delay(wait, undefined, {signal:options.signal});
    const timeout = AbortSignal.timeout(45000);
    const signal = options.signal ? AbortSignal.any([options.signal,timeout]) : timeout;
    const response = await fetch(url,{...options,signal});
    if (![429,502,503,504].includes(response.status) || attempt >= 6) return response;
    const header = response.headers.get('retry-after');
    const seconds = Number(header);
    const retryAfter = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now();
    const fallback = Math.min(60000,5000 * 2 ** attempt);
    const pause = Math.max(retryAfter || 0,fallback) + Math.round(Math.random()*900);
    cooldowns.set(endpoint,Math.max(cooldowns.get(endpoint) || 0,Date.now()+pause));
    console.log('Atlas',endpoint,response.status,'· retry in',Math.ceil(pause/1000),'seconds');
    await response.body?.cancel();
  }
}
