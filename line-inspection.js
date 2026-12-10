(() => {
 const selections = new WeakMap(), labelHits = new WeakMap();
 const option = (id) => document.getElementById(id);
 const preference='jetty-show-sheet-numbers';
 let showSheets=true;
 try{showSheets=localStorage.getItem(preference)!=='0';}catch{}
 const pixelScale=map=>Number(map.pixelsPerMetre)||0;
 function mount(){
  const controls=[];
  for(const [map,host] of [[navigatorMap,document.querySelector('.map-column .sub-tabs')],[routeMap,document.querySelector('.route-card .compact-map-options, .route-card .pipeline-map-tools')]]){
   if(!host||!map?.canvas)continue;
   const label=document.createElement('label'),input=document.createElement('input');
   label.className='inline-check';input.type='checkbox';input.checked=showSheets;
   label.style.whiteSpace='nowrap';label.append(input,' SHT 번호');host.append(label);
   controls.push({map,input});
   input.onchange=()=>{
    showSheets=input.checked;
    try{localStorage.setItem(preference,showSheets?'1':'0');}catch{}
    for(const entry of controls){
     entry.input.checked=showSheets;
     if(!showSheets)selections.delete(entry.map);
     entry.map.draw();
    }
   };
  }
 }
 document.addEventListener('DOMContentLoaded',()=>{if(!/^#(?:enprint|pdfview|gantt)=/.test(location.hash))mount();});
 function nearest(map, points, x, y) {
  let best;
  for (let i=1;i<points.length;i++) {
   const p=points[i-1], q=points[i];
   if (![p.e,p.n,q.e,q.n].every(Number.isFinite)) continue;
   const a=map.screen(p), b=map.screen(q), dx=b.x-a.x, dy=b.y-a.y;
   const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));
   const hit={t,i,d:Math.hypot(x-a.x-t*dx,y-a.y-t*dy)};
   if (!best || hit.d<best.d) best=hit;
  }
  return best;
 }
 function visible(map,edge) {
  return map.mode==='model' && (map.canvas.id==='route-canvas' || option('show-nav-joints')?.checked!==false) &&
   (!window.ParApp || ParApp.edgeVisible(edge)) && (!edge.review || option('show-review')?.checked!==false);
 }
 function pick(map,x,y,touch) {
  if (!showSheets || map.mode!=='model') return false;
  const label=(labelHits.get(map)||[]).find(box=>x>=box.x&&x<=box.x+box.w&&y>=box.y&&y<=box.y+box.h);
  if(label){
   map.clearSelection(false);
   selections.set(map,{x,y,items:[label.item],index:0,scale:pixelScale(map)});
   map.draw();
   return true;
  }
  if(map.hitsAt(x,y,touch).length)return false;
  const hits=state.routeEdges.filter(edge=>visible(map,edge)).map(edge=>({edge,hit:nearest(map,edge.points||[],x,y)}))
    .filter(item=>item.hit && item.hit.d<=(touch?17:10)).sort((a,b)=>a.hit.d-b.hit.d);
  if (!hits.length) return false;
  const candidates=new Map();
  for (const item of hits) if(!candidates.has(item.edge.page)) candidates.set(item.edge.page,item);
  const items=[...candidates.values()];
  const previous=selections.get(map);
  const index=previous&&Math.hypot(previous.x-x,previous.y-y)<8&&previous.items.map(item=>item.edge.page).join()===items.map(item=>item.edge.page).join()?(previous.index+1)%items.length:0;
  map.clearSelection(false);
  selections.set(map,{x,y,items,index,scale:pixelScale(map)});
  map.draw();
  return true;
 }
 function drawOverview(map) {
  if(map.mode!=='model'||map.width<180||map.height<120)return;
  const scale=pixelScale(map);
  if(scale<=2.5)return;
  const visibility=Math.min(1,(scale-2.5)/4), growth=Math.min(1,(scale-2.5)/10);
  const anchors=new Map(),W=map.width,H=map.height;
  for(const edge of state.routeEdges){
   if(!visible(map,edge))continue;
   const pts=edge.points||[];
   for(let i=1;i<pts.length;i++){
    const p=pts[i-1],q=pts[i];
    if(![p.e,p.n,q.e,q.n].every(Number.isFinite))continue;
    const a=map.screen(p),b=map.screen(q),x=(a.x+b.x)/2,y=(a.y+b.y)/2,length=Math.hypot(a.x-b.x,a.y-b.y);
    if(x<20||x>W-20||y<24||y>H-24||length<6||length<=(anchors.get(edge.page)?.length||0))continue;
    anchors.set(edge.page,{x,y,length,item:{edge,hit:{i,t:.5,d:0}}});
   }
  }
  const c=map.ctx,placed=[],size=9+(Math.max(13,Math.min(17,W*.013))-9)*growth,pad=3+3*growth,height=size+2*pad,leader=12+14*growth;
  c.save();c.globalAlpha=visibility;c.font='bold '+size+'px Arial, Malgun Gothic, sans-serif';c.textBaseline='middle';
  for(const id of state.pageIdentities){
   const p=anchors.get(id.pdfPage);if(!p||!id.isoNo)continue;
   const label=id.isoNo+(id.sheetNo==null?'':' · SHT '+String(id.sheetNo).padStart(2,'0'));
   const width=c.measureText(label).width+2*pad;
   if(width>W-20)continue;
   const fits=r=>r.x>=8&&r.x+r.w<=W-8&&r.y>=8&&r.y+r.h<=H-8&&!placed.some(b=>r.x<b.x+b.w+8&&r.x+r.w+8>b.x&&r.y<b.y+b.h+8&&r.y+r.h+8>b.y);
   const options=[[p.x+leader,p.y-height-leader],[p.x-width-leader,p.y-height-leader],[p.x+leader,p.y+leader],[p.x-width-leader,p.y+leader]];
   const box=options.map(([x,y])=>({x,y,w:width,h:height})).find(fits);if(!box)continue;
   box.item=p.item;
   placed.push(box);
   c.strokeStyle='#456d92';c.lineWidth=1.2;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(box.x<p.x?box.x+box.w:box.x,box.y+height/2);c.stroke();
   c.fillStyle='#f5faff';c.fillRect(box.x,box.y,box.w,box.h);c.strokeRect(box.x,box.y,box.w,box.h);
   c.fillStyle='#173a5c';c.fillText(label,box.x+pad,box.y+height/2);
   if(placed.length>=8)break;
  }
  c.restore();
  labelHits.set(map,placed);
 }
 function draw(map) {
  if(map._pdfLayers)return;
  labelHits.delete(map);
  if(!showSheets)return;
  const selection=selections.get(map);
  if (!selection) {drawOverview(map);return;}
  const scale=pixelScale(map), zoomRatio=selection.scale>0?Math.min(1,scale/selection.scale):1;
  if(zoomRatio<.6){selections.delete(map);drawOverview(map);return;}
  const {edge,hit}=selection.items[selection.index];
  if (!state.routeEdges.includes(edge)||!visible(map,edge)) {selections.delete(map);return;}
  highlightSheet(map,edge.page);
  const a=map.screen(edge.points[hit.i-1]),b=map.screen(edge.points[hit.i]);
  const x=a.x+(b.x-a.x)*hit.t,y=a.y+(b.y-a.y)*hit.t,W=map.width,H=map.height;
  if(x<0||x>W||y<0||y>H||W<100||H<95)return;
  const identity=state.pageIdentities.find(id=>id.pdfPage===edge.page);
  const drawing=identity?.drawingInfo?.values?.dwg||identity?.isoNo||edge.isoNo||edge.sourceDocument||'도면번호 미확인';
  const iso=identity?.isoNo;
  const sheet=identity?.sheetNo==null?'SHT 미확인':'SHT '+String(identity.sheetNo).padStart(2,'0');
  const labels=[String(drawing), (iso&&iso!==drawing?iso+'  ·  ':'')+sheet];
  if(selection.items.length>1)labels.push((selection.index+1)+' / '+selection.items.length+' 겹친 도면 · 다시 클릭');
  const c=map.ctx,size=Math.max(11,Math.max(15,Math.min(22,W*.018))*zoomRatio),pad=11*zoomRatio,maxWidth=Math.min(W-20,Math.max(268,W*.52));
  c.save();c.font='bold '+size+'px Arial, Malgun Gothic, sans-serif';
  const capWidth=(str)=>{if(c.measureText(str).width<=maxWidth-pad*2)return str;while(str.length>1&&c.measureText(str+'…').width>maxWidth-pad*2)str=str.slice(0,-1);return str+'…';};
  const lines=labels.map(capWidth),w=Math.min(maxWidth,Math.max(...lines.map(str=>c.measureText(str).width))+pad*2),lineHeight=size*1.32,h=pad*2+lines.length*lineHeight;
  const span=Math.min(130,Math.max(58,W*.12))*zoomRatio,left=Math.min(W-w-10,Math.max(10,x<W/2?x+span:x-span-w)),top=Math.min(H-h-8,Math.max(8,y+(y<H*.48?span*.62:-span*.62-h)));
  c.strokeStyle='#183f64';c.lineWidth=2.5;c.beginPath();c.moveTo(x,y);c.lineTo(left<x?left+w:left,top+h/2);c.stroke();
  c.fillStyle='#fff';c.fillRect(left,top,w,h);c.strokeRect(left,top,w,h);
  c.fillStyle='#173a5c';c.textBaseline='top';lines.forEach((str,i)=>c.fillText(str,left+pad,top+pad+i*lineHeight));c.restore();
 }
 function highlightSheet(map,page){
  const c=map.ctx;
  c.save();c.lineJoin='round';c.lineCap='round';
  c.beginPath();
  for(const route of state.routeEdges){
   if(route.page!==page||!visible(map,route))continue;
   let started=false;
   for(const point of route.points||[]){
    if(!Number.isFinite(point.e)||!Number.isFinite(point.n)){started=false;continue;}
    const p=map.screen(point);
    if(started)c.lineTo(p.x,p.y);else c.moveTo(p.x,p.y);
    started=true;
   }
  }
  c.strokeStyle='#956500';c.lineWidth=8;c.stroke();
  c.strokeStyle='#ffdc4d';c.lineWidth=5;c.stroke();
  c.fillStyle='#ffdc4d';c.strokeStyle='#956500';c.lineWidth=1.5;
  const boundaries=(state.evidence||[]).filter(item=>item.page===page).flatMap(item=>item.anchors||[]);
  for(const boundary of boundaries){
   if(boundary.kind!=='CONTINUATION'||!Number.isFinite(boundary.e)||!Number.isFinite(boundary.n))continue;
   const p=map.screen(boundary);
   if(p.x<0||p.y<0||p.x>map.width||p.y>map.height)continue;
   c.beginPath();c.arc(p.x,p.y,5,0,2*Math.PI);c.fill();c.stroke();
  }
  c.restore();
 }
 window.JettyLineInspection={pick,draw,clear:map=>selections.delete(map)};
})();
