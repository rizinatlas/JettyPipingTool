(() => {
 const selections = new WeakMap(), labelHits = new WeakMap(), overviewLayouts = new WeakMap(), badges = new WeakMap();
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
   const badge=document.createElement('span');
   badge.hidden=true;badge.setAttribute('role','status');
   badge.style.cssText='font-size:12px;line-height:1.3;padding:3px 7px;border:1px solid #c79b28;border-radius:4px;background:#fff6ce;color:#57410b;white-space:nowrap';
   host.append(badge);badges.set(map,badge);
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
 function crossesBox(a,b,box,pad){
  let from=0,to=1;
  for(const [start,end,low,high] of [[a.x,b.x,box.x-pad,box.x+box.w+pad],[a.y,b.y,box.y-pad,box.y+box.h+pad]]){
   const delta=end-start;
   if(Math.abs(delta)<1e-8){if(start<low||start>high)return false;continue;}
   const first=(low-start)/delta,last=(high-start)/delta;
   from=Math.max(from,Math.min(first,last));
   to=Math.min(to,Math.max(first,last));
   if(from>to)return false;
  }
  return true;
 }
 function drawOverview(map) {
  if(map.mode!=='model'||map.width<180||map.height<120)return;
  const scale=pixelScale(map);
  if(scale<=2.5)return;
  const visibility=Math.min(1,(scale-2.5)/4), growth=Math.min(1,(scale-2.5)/10);
  const anchors=new Map(),segments=[],W=map.width,H=map.height;
  let layout=overviewLayouts.get(map);
  if(!layout||Math.abs(layout.scale-scale)>.000001||layout.w!==W||layout.h!==H||layout.edges!==state.routeEdges){
   layout={scale,w:W,h:H,edges:state.routeEdges,positions:new Map()};
   overviewLayouts.set(map,layout);
  }
  for(const edge of state.routeEdges){
   if(!visible(map,edge))continue;
   const pts=edge.points||[];
   for(let i=1;i<pts.length;i++){
    const p=pts[i-1],q=pts[i];
    if(![p.e,p.n,q.e,q.n].every(Number.isFinite))continue;
    const a=map.screen(p),b=map.screen(q),x=(a.x+b.x)/2,y=(a.y+b.y)/2,length=Math.hypot(a.x-b.x,a.y-b.y);
    if(Math.max(a.x,b.x)>=0&&Math.min(a.x,b.x)<=W&&Math.max(a.y,b.y)>=0&&Math.min(a.y,b.y)<=H)segments.push([a,b]);
    if(x<20||x>W-20||y<24||y>H-24||length<6||length<=(anchors.get(edge.page)?.length||0))continue;
    anchors.set(edge.page,{x,y,length,item:{edge,hit:{i,t:.5,d:0}}});
   }
  }
  const c=map.ctx,placed=[],reserved=[],size=9+(Math.max(13,Math.min(17,W*.013))-9)*growth,pad=3+3*growth,height=size+2*pad,leader=Math.min(235,Math.max(64,H*(.12+.12*growth)));
  c.save();c.globalAlpha=visibility;c.font='bold '+size+'px Arial, Malgun Gothic, sans-serif';c.textBaseline='middle';
  const inside=r=>r.x>=8&&r.x+r.w<=W-8&&r.y>=8&&r.y+r.h<=H-8;
  const overlaps=(a,b,gap)=>a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y;
  function leaderEnd(box,p){
   return {x:Math.max(box.x,Math.min(box.x+box.w,p.x)),y:Math.max(box.y,Math.min(box.y+box.h,p.y))};
  }
  function intersectsLeader(a,b){
   const cross=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
   const ap=cross(a.anchor,a.end,b.anchor),aq=cross(a.anchor,a.end,b.end);
   const bp=cross(b.anchor,b.end,a.anchor),bq=cross(b.anchor,b.end,a.end);
   return ap*aq<0&&bp*bq<0;
  }
  // Reproject previously positioned labels without changing their offset at this scale.
  for(const saved of layout.positions.values()){
   const {item}=saved,{edge,hit}=item;
   if(!visible(map,edge))continue;
   const a=map.screen(edge.points[hit.i-1]),b=map.screen(edge.points[hit.i]);
   const p={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
   const box={x:p.x+saved.dx,y:p.y+saved.dy,w:saved.w,h:saved.h,item,anchor:p,label:saved.label};
   box.end=leaderEnd(box,p);reserved.push(box);
   if(inside(box)&&p.x>=0&&p.x<=W&&p.y>=0&&p.y<=H)placed.push(box);
  }
  for(const id of state.pageIdentities){
   if(placed.length>=8)break;
   const p=anchors.get(id.pdfPage);if(!p||!id.isoNo||layout.positions.has(id.pdfPage))continue;
   const label=id.isoNo+(id.sheetNo==null?'':' · SHT '+String(id.sheetNo).padStart(2,'0'));
   const width=c.measureText(label).width+2*pad;
   if(width>W-20)continue;
   const fits=r=>inside(r)&&
    !reserved.some(b=>overlaps(r,b,9)||crossesBox(b.anchor,b.end,r,4)||crossesBox(r.anchor,r.end,b,4)||intersectsLeader(r,b))&&
    !segments.some(([a,b])=>crossesBox(a,b,r,22))&&
    !(map.hitTargets||[]).some(t=>t.visible!==false&&(
      (t.rect&&overlaps(r,{x:t.rect.left,y:t.rect.top,w:t.rect.right-t.rect.left,h:t.rect.bottom-t.rect.top},8))||
      (Number.isFinite(t.x)&&Number.isFinite(t.y)&&overlaps(r,{x:t.x-6,y:t.y-6,w:12,h:12},8))));
   const options=[];
   for(const range of [leader,leader*.72,Math.max(46,leader*.49)]){
    options.push([p.x+13,p.y-height-range],[p.x-width-13,p.y-height-range],
     [p.x+13,p.y+range],[p.x-width-13,p.y+range],
     [p.x+range,p.y-height/2],[p.x-width-range,p.y-height/2]);
   }
   const box=options.map(([x,y])=>{
    const rect={x,y,w:width,h:height,item:p.item,anchor:p,label};
    rect.end=leaderEnd(rect,p);return rect;
   }).find(fits);
   if(!box)continue;
   layout.positions.set(id.pdfPage,{item:p.item,dx:box.x-p.x,dy:box.y-p.y,w:width,h:height,label});
   placed.push(box);reserved.push(box);
  }
  for(const box of placed){
   c.strokeStyle='#456d92';c.lineWidth=1.2;c.beginPath();c.moveTo(box.anchor.x,box.anchor.y);c.lineTo(box.end.x,box.end.y);c.stroke();
   c.fillStyle='#f5faff';c.fillRect(box.x,box.y,box.w,box.h);c.strokeRect(box.x,box.y,box.w,box.h);
   c.fillStyle='#173a5c';c.fillText(box.label,box.x+pad,box.y+box.h/2);
  }
  c.restore();
  labelHits.set(map,placed);
 }
 function setBadge(map,text=''){
  const badge=badges.get(map);
  if(!badge)return;
  if(badge.textContent!==text)badge.textContent=text;
  badge.hidden=!text;
 }
 function drawCornerBadge(map,selection,text){
  const c=map.ctx,width=map.width,height=map.height,inset=12,h=24;
  if(width<180||height<90)return false;
  c.save();c.font='600 12px Arial, Malgun Gothic, sans-serif';c.textBaseline='middle';
  let label=text;
  while(label.length>1&&c.measureText(label).width>width-2*inset-20)label=label.slice(0,-1);
  if(label!==text)label=label.slice(0,-1)+'…';
  const w=c.measureText(label).width+18;
  const corners=[[width-inset-w,inset],[inset,inset],[width-inset-w,height-inset-h],[inset,height-inset-h]];
  function available(index){
   const [x,y]=corners[index],pad=8,top=y-pad,bottom=y+h+pad,left=x-pad,right=x+w+pad;
   const overlaps=(a,b,d,e)=>a<=right&&b>=left&&d<=bottom&&e>=top;
   for(const target of map.hitTargets||[]){
    if(target.visible===false)continue;
    const r=target.rect;
    if(r&&overlaps(r.left,r.right,r.top,r.bottom))return false;
    if(Number.isFinite(target.x)&&Number.isFinite(target.y)&&overlaps(target.x-8,target.x+8,target.y-8,target.y+8))return false;
   }
   for(const route of state.routeEdges){
    if(!visible(map,route))continue;
    let previous=null;
    for(const point of route.points||[]){
     if(!Number.isFinite(point.e)||!Number.isFinite(point.n)){previous=null;continue;}
     const p=map.screen(point);
     if(previous&&overlaps(Math.min(previous.x,p.x),Math.max(previous.x,p.x),Math.min(previous.y,p.y),Math.max(previous.y,p.y)))return false;
     previous=p;
    }
   }
   return true;
  }
  if(selection.badgeCorner===undefined)selection.badgeCorner=corners.findIndex((_,i)=>available(i));
  const index=selection.badgeCorner;
  if(index<0||!available(index)){c.restore();return false;}
  const [x,y]=corners[index];
  c.fillStyle='#fff9e3';c.strokeStyle='#c79b28';c.lineWidth=1;
  c.fillRect(x,y,w,h);c.strokeRect(x,y,w,h);
  c.fillStyle='#57410b';c.fillText(label,x+9,y+h/2);c.restore();
  return true;
 }
 function draw(map) {
  if(map._pdfLayers)return;
  labelHits.delete(map);
  const selection=selections.get(map);
  if(!showSheets||!selection){
   setBadge(map);
   if(showSheets)drawOverview(map);
   return;
  }
  const {edge}=selection.items[selection.index],scale=pixelScale(map);
  if((selection.scale>0&&scale/selection.scale<.6)||!state.routeEdges.includes(edge)||!visible(map,edge)){
   selections.delete(map);setBadge(map);drawOverview(map);return;
  }
  const identity=state.pageIdentities.find(id=>id.pdfPage===edge.page);
  const drawing=identity?.isoNo||edge.isoNo||identity?.drawingInfo?.values?.dwg||'도면번호 미확인';
  const sheet=identity?.sheetNo==null?'SHT 미확인':'SHT '+String(identity.sheetNo).padStart(2,'0');
  const cycle=selection.items.length>1?' · '+(selection.index+1)+'/'+selection.items.length:'';
  const label=drawing+' · '+sheet+cycle;
  setBadge(map,drawCornerBadge(map,selection,label)?'':label);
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
 function drawHighlight(map){
  if(map._pdfLayers||!showSheets)return;
  const selection=selections.get(map);
  if(!selection)return;
  const {edge}=selection.items[selection.index];
  if((selection.scale>0&&pixelScale(map)/selection.scale<.6)||!state.routeEdges.includes(edge)||!visible(map,edge))return;
  highlightSheet(map,edge.page);
 }
 window.JettyLineInspection={pick,draw,drawHighlight,clear:map=>selections.delete(map)};
})();
