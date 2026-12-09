const KEY = 'alljoint/latest';
const PATH = '/api/shared-alljoint';
const MAX_BYTES = 16 * 1024 * 1024;
const fields = ['key','iso','sheet','joint','date','dateState','done','parRemark','groundWeldReference','jointStatus','nps','line','scope','spool1','spool2','row','conflictGroup'];
const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
async function authorized(request, secret) {
  if (!secret || secret.length < 16) return false;
  const token = request.headers.get('Authorization') || '';
  if (!token.startsWith('Bearer ') || token.length > 512) return false;
  const encode = new TextEncoder();
  const hash = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', encode.encode(value)));
  const [a, b] = await Promise.all([hash(token.slice(7)), hash(secret)]);
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
}
async function readLimited(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Missing upload');
  const decoder = new TextDecoder();
  let size = 0;
  const parts = [];
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error('공용 데이터 한도인 16 MiB를 초과했습니다.');
    }
    parts.push(decoder.decode(value, {stream:true}));
  }
  parts.push(decoder.decode());
  return JSON.parse(parts.join(''));
}
export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== PATH) return env.ASSETS.fetch(request);
    if (!env.SHARED_ALLJOINT) return json({error:'공용 저장소 설정이 필요합니다.'}, 503);
    if (request.method === 'GET') {
      const data = await env.SHARED_ALLJOINT.get(KEY);
      return data ? new Response(data, {headers}) : json({error:'공용 ALLJOINT 미등록'}, 404);
    }
    if (request.method !== 'PUT') return json({error:'지원하지 않는 요청입니다.'}, 405);
    if (!env.ALLJOINT_ADMIN_SECRET) return json({error:'관리자 암호가 아직 설정되지 않았습니다.'}, 503);
    if (!await authorized(request, env.ALLJOINT_ADMIN_SECRET)) return json({error:'관리자 암호를 확인하십시오.'}, 401);
    let payload;
    try {
      payload = await readLimited(request);
      if (!Array.isArray(payload.records) || !payload.records.length || payload.records.length > 150000) throw new Error('공용 ALLJOINT 행 수가 유효하지 않습니다.');
      for (const row of payload.records) {
        if (!row || Object.keys(row).some(key => !fields.includes(key)) || typeof row.iso !== 'string' || (!Number.isInteger(row.sheet) || row.sheet < 1) || typeof row.joint !== 'string' || row.key !== [row.iso,'SHT'+row.sheet,row.joint].join('|') || typeof row.done !== 'boolean' || (row.done && (row.dateState !== 'VALID' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)))) throw new Error('조인트 식별 값 또는 날짜가 유효하지 않습니다.');
        for (const value of Object.values(row)) if (!['string','number','boolean'].includes(typeof value) || (typeof value === 'string' && value.length > 255)) throw new Error('행 데이터가 유효하지 않습니다.');
      }
    } catch (error) {
      return json({error:error.message}, 400);
    }
    const updatedAt = new Date().toISOString();
    const data = {records:payload.records, rejected:[], sheets:[], stats:{rows:payload.records.length}, sourceName:'공용 ALLJOINT', updatedAt};
    await env.SHARED_ALLJOINT.put(KEY, JSON.stringify(data));
    return json({updatedAt, rows:payload.records.length});
  }
};
