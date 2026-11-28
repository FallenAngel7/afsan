import Konva from 'konva';
import type { MapDocument } from './model';
import { exportDimensions, guestPlan, type ExportOptions, type ExportPlan } from './exportPolicy';

export function finalizeRaster(rendered: HTMLCanvasElement, dimensions: {width:number;height:number}, grayscale: boolean) {
  if (!grayscale && rendered.width === dimensions.width && rendered.height === dimensions.height) return rendered;
  const output = document.createElement('canvas');
  output.width = dimensions.width;
  output.height = dimensions.height;
  const ctx = output.getContext('2d');
  if (!ctx) throw new Error('مرورگر نتوانست تصویر را بسازد.');
  if (grayscale) ctx.filter = 'grayscale(1)';
  ctx.drawImage(rendered, 0, 0, output.width, output.height);
  return output;
}

export async function renderMapCanvas(stage: Konva.Stage, doc: MapDocument, options: ExportOptions, plan: ExportPlan = guestPlan) {
  const dimensions = exportDimensions(doc.width, doc.height, options, plan);
  await document.fonts.ready;
  await Promise.all(stage.find('Image').map(async node => {
    if (node.hasName('editorOnly')) return;
    const img = (node as Konva.Image).image();
    if (img instanceof HTMLImageElement) await img.decode();
    else if (!img) throw new Error('مهرها هنوز بارگذاری نشده‌اند.');
  }));
  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;left:-20000px;top:0';
  document.body.append(container);
  let clone: Konva.Stage | undefined;
  try {
    clone = stage.clone({ container, width: doc.width, height: doc.height, scaleX: 1, scaleY: 1 });
    clone.find('.editorOnly').forEach(node => node.destroy());
    const backdrop = new Konva.Layer();
    backdrop.add(new Konva.Rect({ width: doc.width, height: doc.height, fill: '#f4eddb' }));
    clone.add(backdrop);
    backdrop.moveToBottom();
    const overlay = new Konva.Layer();
    clone.add(overlay);
    const size = options.gridSize;
    if (options.grid === 'square') {
      for (let x = 0; x <= doc.width; x += size) overlay.add(new Konva.Line({ points: [x, 0, x, doc.height], stroke: '#f8edce', opacity: .35, strokeWidth: 1 }));
      for (let y = 0; y <= doc.height; y += size) overlay.add(new Konva.Line({ points: [0, y, doc.width, y], stroke: '#f8edce', opacity: .35, strokeWidth: 1 }));
    }
    if (options.grid === 'hex') {
      for (let col = 0; col * size * 1.5 < doc.width + size; col++) {
        for (let row = -1; row * size * Math.sqrt(3) < doc.height + size; row++) {
          const x = col * size * 1.5;
          const y = (row + (col % 2) * .5) * size * Math.sqrt(3);
          const points = Array.from({ length: 6 }, (_, i) => [x + size * Math.cos(i * Math.PI / 3), y + size * Math.sin(i * Math.PI / 3)]).flat();
          overlay.add(new Konva.Line({ points, closed: true, stroke: '#f8edce', opacity: .3, strokeWidth: 1 }));
        }
      }
    }
    if (plan.watermark) overlay.add(new Konva.Text({
      x: 16, y: doc.height - 52, width: doc.width - 32, text: 'افسان · نسخهٔ رایگان', fontFamily: 'Vazirmatn', fontSize: 22,
      direction: 'rtl', align: 'right', fill: '#fff3d3', stroke: '#243d36', strokeWidth: 1, fillAfterStrokeEnabled: true,
    }));
    const rendered = clone.toCanvas({ pixelRatio: dimensions.ratio });
    return finalizeRaster(rendered, dimensions, doc.themeId === 'ink');
  } finally {
    clone?.destroy();
    container.remove();
  }
}

export async function exportMap(stage: Konva.Stage, doc: MapDocument, options: ExportOptions, plan: ExportPlan = guestPlan) {
  const dimensions = exportDimensions(doc.width, doc.height, options, plan);
  const output = await renderMapCanvas(stage, doc, options, plan);
  const png = output.toDataURL(options.format === 'JPG' ? 'image/jpeg' : 'image/png', .95);
  if (png === 'data:,') throw new Error('مرورگر نتوانست تصویر را بسازد. اندازهٔ کوچک‌تری انتخاب کنید.');
  const filename = doc.title.replace(/[<>:"/\\|?*]/g, '-').slice(0, 100) || 'afsan-map';
  if (options.format === 'PDF') {
    const { createPrintPdf } = await import('./printPdf');
    createPrintPdf(png, dimensions.width, dimensions.height).save(filename + '.pdf');
  } else {
    const a = document.createElement('a');
    a.href = png;
    a.download = filename + '.' + options.format.toLowerCase();
    a.click();
  }
}

export async function captureReference(stage: Konva.Stage, doc: MapDocument) {
  const canvas = await renderMapCanvas(stage, doc, { format: 'PNG', longEdge: 1024, grid: 'none', gridSize: 60 }, { maxResolution: 1024, allowGrid: false, watermark: false });
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob || blob.size < 32) throw new Error('تصویر نقشه ساخته نشد.');
  if (blob.size > 4_500_000) throw new Error('تصویر نقشه برای نگاره بزرگ است.');
  return blob;
}

