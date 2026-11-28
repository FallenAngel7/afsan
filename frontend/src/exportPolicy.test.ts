import { expect,it } from 'vitest';
import { exportDimensions,guestPlan } from './exportPolicy';
it('fits resolution to the long edge independently of viewport size',()=>{
 expect(exportDimensions(1200,720,{format:'PNG',longEdge:2048,grid:'none',gridSize:60},guestPlan)).toMatchObject({width:2048,height:1229});
 expect(exportDimensions(720,1200,{format:'PDF',longEdge:2048,grid:'none',gridSize:60},guestPlan)).toMatchObject({width:1229,height:2048});
});
it('rejects excessive resolution and free-tier grids',()=>{
 expect(()=>exportDimensions(1200,720,{format:'PNG',longEdge:4096,grid:'none',gridSize:60},guestPlan)).toThrow();
 expect(()=>exportDimensions(1200,720,{format:'PNG',longEdge:2048,grid:'hex',gridSize:60},guestPlan)).toThrow();
 expect(exportDimensions(1200,720,{format:'PNG',longEdge:4096,grid:'square',gridSize:60},{maxResolution:4096,allowGrid:true,watermark:false}).width).toBe(4096);
});
