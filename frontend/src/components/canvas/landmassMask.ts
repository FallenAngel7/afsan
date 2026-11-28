import type { LandmassBrushStroke } from './Landmass25DLayer';
export function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function stampOrganicBlob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  roughness: number,
  seed: number,
  erase: boolean
) {
  const segments = Math.max(18, Math.floor(radius * 0.7));
  ctx.save();
  ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
  ctx.fillStyle = '#000000';
  ctx.beginPath();

  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const nx = Math.cos(angle);
    const ny = Math.sin(angle);
    const noise = hash2D(Math.round(cx + nx * 10), Math.round(cy + ny * 10), seed) * 2 - 1;
    const r = radius * (1 + noise * roughness);
    const px = cx + nx * r;
    const py = cy + ny * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }

  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function createParchmentPattern(): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const tctx = tile.getContext('2d')!;
  const imgData = tctx.createImageData(256, 256);
  const data = imgData.data;

  for (let i = 0; i < data.length; i += 4) {
    const grain = 228 + Math.floor(hash2D(i % 256, Math.floor(i / 1024), 41) * 27);
    data[i] = grain;
    data[i + 1] = grain - 8;
    data[i + 2] = grain - 22;
    data[i + 3] = 255;
  }
  tctx.putImageData(imgData, 0, 0);
  return tile;
}


export function paintLandmassStrokes(ctx:CanvasRenderingContext2D,strokes:LandmassBrushStroke[]) {
 for(const stroke of strokes) {
  const step=Math.max(4,stroke.radius*.28);
  for(let i=0;i<stroke.points.length;i++){
   const p1=stroke.points[i],p2=stroke.points[i+1]??p1;
   const dx=p2.x-p1.x,dy=p2.y-p1.y,count=Math.max(1,Math.ceil(Math.hypot(dx,dy)/step));
   for(let s=0;s<count;s++)stampOrganicBlob(ctx,p1.x+dx*s/count,p1.y+dy*s/count,stroke.radius,stroke.roughness,stroke.seed+i*.13+s*.07,stroke.mode==='erase');
  }
 }
}
export { createParchmentPattern };
