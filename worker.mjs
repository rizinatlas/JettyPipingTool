const KEY = 'alljoint/latest';
const PATH = '/api/shared-alljoint';
const MAX_BYTES = 50 * 1024 * 1024;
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
const MAX_ROWS = 300000;
function checkRow(row) {
  if (!row || Object.keys(row).some(key => !fields.includes(key)) ||
      typeof row.iso !== 'string' || !Number.isInteger(row.sheet) || row.sheet < 1 ||
      typeof row.joint !== 'string' || row.key !== [row.iso, 'SHT'+row.sheet, row.joint].join('|') ||
      typeof row.done !== 'boolean' || (row.done && (row.dateState !== 'VALID' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)))) {
    throw new Error('조인트 식별 값 또는 날짜가 유효하지 않습니다.');
  }
  for (const value of Object.values(row)) {
    if (!['string','number','boolean'].includes(typeof value) || (typeof value === 'string' && value.length > 255)) {
      throw new Error('행 데이터가 유효하지 않습니다.');
    }
  }
}
function partKey(version, part) {return 'alljoint/version/' + version + '/' + part;}
async function removeParts(kv, manifest) {
  if (!manifest?.version || !Number.isInteger(manifest.parts)) return;
  await Promise.allSettled(Array.from({length:manifest.parts}, (_,i)=>kv.delete(partKey(manifest.version,i))));
}
const MAX_PARTS=600, MAX_PART_BYTES=384*1024;
const manifestKey=version=>'alljoint/version/'+version+'/';
async function listParts(kv,version){
 const page=await kv.list({prefix:manifestKey(version),limit:MAX_PARTS+1});
 return page.list_complete?page.keys:[];
}
async function stage(request,kv,version,part) {
 if(part<0||part>=MAX_PARTS||!Number.isInteger(part))return json({error:'잘못된 조각 번호입니다.'},400);
 if(!request.body)return json({error:'업로드 데이터가 비어 있습니다.'},400);
 const reader=request.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true}), chunks=[];let bytes=0;
 while(true){
  const {value,done}=await reader.read();if(done)break;
  bytes+=value.byteLength;
  if(bytes>MAX_PART_BYTES){await reader.cancel();return json({error:'업로드 조각 한도를 초과했습니다.'},413);}
  chunks.push(value);
 }
 let records, text;
 try{
  text=chunks.map(chunk=>decoder.decode(chunk,{stream:true})).join('')+decoder.decode();records=JSON.parse(text);
  if(!Array.isArray(records)||!records.length||records.length>1500)throw new Error('잘못된 조각 행 수입니다.');
  for(const item of records)checkRow(item);
 }catch(error){return json({error:error.message},400);}
 await kv.put(partKey(version,part),text,{metadata:{bytes,rows:records.length}});
 return json({ok:true});
}
function uploadFilename(value) {
 if(!value || value.length>2048)return '';
 try{
  const name=decodeURIComponent(value).trim();
  return name.length<=255 && !name.includes(String.fromCharCode(92)) && !/[\/\x00-\x1f\x7f]/u.test(name) && /\.xlsx$/i.test(name)?name:'';
 }catch{return '';}
}
async function publish(kv,version,parts,filename) {
 if(!Number.isInteger(parts)||parts<1||parts>MAX_PARTS)return json({error:'잘못된 업로드 조각 수입니다.'},400);
 const existing=await kv.get(KEY,'json');
 if(existing?.version===version)return json({updatedAt:existing.updatedAt,rows:existing.rows});
 const staged=await listParts(kv,version);
 const byKey=new Map(staged.map(item=>[item.name,item.metadata]));
 let bytes=0,rows=0;
 for(let i=0;i<parts;i++){
  const entry=byKey.get(partKey(version,i));
  if(!entry)return json({error:'저장된 조각 확인 중입니다. 잠시 후 다시 시도하십시오.'},409);
  bytes+=entry.bytes;rows+=entry.rows;
 }
 if(bytes>MAX_BYTES)return json({error:'공용 데이터 한도인 50 MiB를 초과했습니다.'},413);
 if(rows>MAX_ROWS)return json({error:'공용 ALLJOINT는 최대 300,000행을 지원합니다.'},400);
 const updatedAt=new Date().toISOString();
 const previous=existing?.version?{version:existing.version,parts:existing.parts}:null;
 await kv.put(KEY,JSON.stringify({version,parts,rows,updatedAt,filename,previous}));
 await removeParts(kv,existing?.previous);
 return json({updatedAt,rows});
}
async function current(kv, version, part) {
 const data=await kv.get(KEY,'json');
 if(!data)return json({error:'공용 ALLJOINT 미등록'},404);
 if(!version){
  if(!data.version)return json(data);
  const {rows,updatedAt,filename,parts}=data;
  return json({version:data.version,parts,stats:{rows},updatedAt,filename,sourceName:'공용 ALLJOINT',sheets:[],rejected:[]});
 }
 const allowed=data.version===version?data:data.previous?.version===version?data.previous:null;
 if(!allowed||!Number.isInteger(part)||part<0||part>=allowed.parts)return json({error:'공용 ALLJOINT 조각을 찾을 수 없습니다.'},404);
 const chunk=await kv.get(partKey(version,part),'stream');
 return chunk?new Response(chunk,{headers}):json({error:'공용 데이터 전파 중입니다. 다시 시도하십시오.'},503);
}
export default {
  async fetch(request, env) {
    const url=new URL(request.url);
    if (url.pathname !== PATH) return env.ASSETS.fetch(request);
    if (!env.SHARED_ALLJOINT) return json({error:'공용 저장소 설정이 필요합니다.'}, 503);
    const version=url.searchParams.get('version'),index=url.searchParams.get('part'),kv=env.SHARED_ALLJOINT;
    if(request.method==='GET')return current(kv,version,index===null?-1:Number(index));
    if(!['PUT','POST','DELETE'].includes(request.method))return json({error:'지원하지 않는 요청입니다.'},405);
    if(!env.ALLJOINT_ADMIN_SECRET)return json({error:'관리자 암호가 아직 설정되지 않았습니다.'},503);
    if(!await authorized(request,env.ALLJOINT_ADMIN_SECRET))return json({error:'관리자 암호를 확인하십시오.'},401);
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(version||''))return json({error:'페이지를 새로고침하고 다시 시도하십시오.'},400);
    if(request.method==='PUT')return stage(request,kv,version,index===null?-1:Number(index));
    if(request.method==='POST'){
      const filename=uploadFilename(request.headers.get('X-Alljoint-Filename'));
      if(!filename)return json({error:'파일명을 저장할 수 없습니다. 웹앱을 새로고침한 뒤 ALLJOINT를 다시 선택하십시오.'},400);
      return publish(kv,version,Number(url.searchParams.get('parts')),filename);
    }
    const active=await kv.get(KEY,'json');
    if(active?.version!==version&&active?.previous?.version!==version){
      const items=await listParts(kv,version);
      await Promise.allSettled(items.map(item=>kv.delete(item.name)));
    }
    return json({ok:true});
  }
};
