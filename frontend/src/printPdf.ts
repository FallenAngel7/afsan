import { jsPDF } from 'jspdf';
export function createPrintPdf(png:string,widthPixels:number,heightPixels:number) {
 const width=widthPixels/300*25.4,height=heightPixels/300*25.4;
 const pdf=new jsPDF({orientation:width>=height?'landscape':'portrait',unit:'mm',format:[width,height],compress:true});
 pdf.addImage(png,'PNG',0,0,width,height);return pdf;
}
