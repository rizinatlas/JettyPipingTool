(() => {
 const encoder=new TextEncoder(), enc=value=>encoder.encode(value);
 const points=mm=>(mm*72/25.4).toFixed(6);
 function imagePDF(jpeg,pixelWidth,pixelHeight,widthMm,heightMm) {
  const width=points(widthMm),height=points(heightMm);
  const draw=enc('q '+width+' 0 0 '+height+' 0 0 cm /Map Do Q\n');
  const parts=[enc('%PDF-1.4\n'),new Uint8Array([37,226,227,207,211,10])],offsets=[0];
  let offset=parts.reduce((n,p)=>n+p.length,0);
  function add(part){const bytes=typeof part==='string'?enc(part):part;parts.push(bytes);offset+=bytes.length;}
  function object(id,...items){offsets[id]=offset;add(id+' 0 obj\n');items.forEach(add);add('\nendobj\n');}
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+width+' '+height+'] /Resources << /XObject << /Map 4 0 R >> >> /Contents 5 0 R >>');
  object(4,'<< /Type /XObject /Subtype /Image /Width '+pixelWidth+' /Height '+pixelHeight+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n',jpeg,'\nendstream');
  object(5,'<< /Length '+draw.length+' >>\nstream\n',draw,'endstream');
  const xref=offset;
  add('xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
 }
 function loadImage(svg) {
  const src=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  return new Promise((resolve,reject)=>{
   const image=new Image();
   image.onload=()=>{URL.revokeObjectURL(src);resolve(image);};
   image.onerror=()=>{URL.revokeObjectURL(src);reject(new Error('PDF에 넣을 지도를 그리지 못했습니다.'));};
   image.src=src;
  });
 }
 async function save(payload,screenCanvas) {
  const {widthMm,heightMm}=payload;
  if(![widthMm,heightMm].every(n=>Number.isFinite(n)&&n>=100&&n<=5000))throw new Error('출력 용지의 너비와 높이를 각각 100~5000 mm로 지정하십시오.');
  const doc=new DOMParser().parseFromString(payload.svg,'image/svg+xml'),root=doc.documentElement, map=root.querySelector('svg');
  if(!map||doc.querySelector('parsererror'))throw new Error('PDF 지도 데이터가 올바르지 않습니다.');
  const [, ,viewWidth,viewHeight]=root.getAttribute('viewBox').trim().split(/\s+/).map(Number);
  const ratio=Math.min(144/25.4,9000/Math.max(widthMm,heightMm),Math.sqrt(54e6/(widthMm*heightMm)));
  const canvas=document.createElement('canvas'),w=Math.round(widthMm*ratio),h=Math.round(heightMm*ratio);
  canvas.width=w;canvas.height=h;
  if(screenCanvas)map.replaceChildren();
  const image=await loadImage(new XMLSerializer().serializeToString(root));
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('PDF 출력용 캔버스를 만들지 못했습니다.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
  ctx.drawImage(image,0,0,w,h);
  if(screenCanvas){
   const mx=Number(map.getAttribute('x'))*w/viewWidth,my=Number(map.getAttribute('y'))*h/viewHeight;
   const mw=Number(map.getAttribute('width'))*w/viewWidth,mh=Number(map.getAttribute('height'))*h/viewHeight;
   const fit=Math.min(mw/screenCanvas.width,mh/screenCanvas.height),sw=screenCanvas.width*fit,sh=screenCanvas.height*fit;
   ctx.drawImage(screenCanvas,mx+(mw-sw)/2,my+(mh-sh)/2,sw,sh);
  }
  const jpeg=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('PDF 이미지 압축에 실패했습니다.')),'image/jpeg',.98));
  const pdf=imagePDF(new Uint8Array(await jpeg.arrayBuffer()),w,h,widthMm,heightMm);
  canvas.width=canvas.height=1;
  const url=URL.createObjectURL(pdf),link=document.createElement('a');
  link.href=url;
  link.download=payload.filename.replace(/\.pdf$/i,'')+'_'+widthMm+'x'+heightMm+'mm.pdf';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
 }
 window.JettyDirectPDF={save};
})();
