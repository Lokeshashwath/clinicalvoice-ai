export async function downloadDocument(title:string, content:string, mode:string) {
  const {default:PDFDocument}=await import('pdfkit/js/pdfkit.standalone.js');
  const pdf=new PDFDocument({size:'A4',margin:52,info:{Title:title}});
  const parts:Uint8Array<ArrayBuffer>[]=[];
  const finished=new Promise<Blob>((resolve,reject)=>{
    pdf.on('data',(chunk:Uint8Array)=>parts.push(new Uint8Array(chunk)));
    pdf.on('end',()=>resolve(new Blob(parts,{type:'application/pdf'})));
    pdf.on('error',reject);
  });
  pdf.font('Helvetica-Bold').fontSize(20).fillColor('#0F172A').text(title).moveDown(.5);
  pdf.fontSize(10).fillColor('#9A3412').text('DEMONSTRATION DRAFT | Synthetic data | '+mode);
  pdf.text('Reviewed for demonstration only. Invalid for clinical use.').moveDown(1.5);
  pdf.font('Helvetica').fontSize(11).fillColor('#0F172A').text(content,{lineGap:4});
  pdf.end();
  const url=URL.createObjectURL(await finished);
  const link=document.createElement('a');
  link.href=url;
  link.download=title.toLowerCase().replace(/[^a-z]+/g,'-')+'.pdf';
  link.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
