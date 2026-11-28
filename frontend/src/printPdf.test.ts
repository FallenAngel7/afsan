import {expect,it} from 'vitest';
import {createPrintPdf} from './printPdf';
it('sets a single landscape page to physical 300 DPI print dimensions',()=>{
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC';
 const pdf=createPrintPdf(png,2400,1200);
 expect(pdf.getNumberOfPages()).toBe(1);
 expect(pdf.internal.pageSize.getWidth()).toBeCloseTo(203.2,1);
 expect(pdf.internal.pageSize.getHeight()).toBeCloseTo(101.6,1);
 expect(pdf.output().startsWith('%PDF')).toBe(true);
});
