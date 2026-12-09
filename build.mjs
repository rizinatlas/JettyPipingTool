import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
let html = readFileSync('index.html', 'utf8');
function replace(oldText, newText) {
  if (html.split(oldText).length !== 2) throw new Error('Unexpected Jetty source: ' + oldText);
  html = html.replace(oldText, () => newText);
}
if (html.includes('ticket=analysisTicket,maxPages=WEB_DRAWING_LIMIT')) {
  replace('ticket=analysisTicket,maxPages=WEB_DRAWING_LIMIT', 'ticket=analysisTicket');
  replace("if(pdf.numPages>maxPages)throw new Error(`도면은 PDF 페이지 기준으로 최대 5장까지 등록할 수 있습니다. 남은 자리: ${maxPages}장.`);", "if(pdf.numPages>300)throw new Error('PDF 한 파일은 최대 300페이지까지 분석할 수 있습니다.');");
  replace("const remaining=WEB_DRAWING_LIMIT-drawingPageCount(project.documents.filter(d=>d.id!==id));", "");
  replace("if(remaining<=0)throw Error('등록 도면이 5장입니다. Import Control에서 기존 도면을 해제한 뒤 추가하십시오.');", "if(project.documents.length>=WEB_DRAWING_LIMIT&&!project.documents.some(d=>d.id===id))throw Error('PDF 파일이 5개 등록되어 있습니다. 기존 파일을 해제한 뒤 추가하십시오.');");
  replace('++analysisTicket,remaining', '++analysisTicket');
  replace('drawingPageCount(next.documents)', 'next.documents.length');
  replace('웹 버전은 최대 5장의 도면만 복원할 수 있습니다.', '웹 버전은 PDF 파일을 최대 5개까지 복원할 수 있습니다.');
  replace('도면 업로드 (최대 5장)', '도면 업로드 (PDF 최대 5개)');
  replace('도면 최대 5장 · ALLJOINT는 이 브라우저에 저장됩니다.', '도면 PDF 최대 5개 · 여러 페이지 PDF 지원 · ALLJOINT는 이 브라우저에 저장됩니다.');
  html = html.replace(/function drawingPageCount\(documents\)\{[^}]*\}\r?\n/, '');
}
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
copyFileSync('_headers', 'dist/_headers');
