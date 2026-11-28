export type ExportOptions={format:'PNG'|'JPG'|'PDF';longEdge:number;grid:'none'|'square'|'hex';gridSize:number};
export type ExportPlan={maxResolution:number;allowGrid:boolean;watermark:boolean};
export const guestPlan:ExportPlan={maxResolution:2048,allowGrid:false,watermark:true};
export function exportDimensions(width:number,height:number,options:ExportOptions,plan:ExportPlan) {
 if(!Number.isFinite(options.longEdge)||options.longEdge<256||options.longEdge>plan.maxResolution)throw new Error('اندازهٔ خروجی بیشتر از سقف طرح است.');
 if(options.grid!=='none'&&!plan.allowGrid)throw new Error('خروجی شبکه‌دار به طرح حرفه‌ای نیاز دارد.');
 if(!['PNG','JPG','PDF'].includes(options.format)||!['none','square','hex'].includes(options.grid))throw new Error('قالب خروجی نامعتبر است.');
 if(!Number.isFinite(options.gridSize)||options.gridSize<16||options.gridSize>240)throw new Error('اندازهٔ شبکه نامعتبر است.');
 const ratio=options.longEdge/Math.max(width,height);return {width:Math.round(width*ratio),height:Math.round(height*ratio),ratio};
}
