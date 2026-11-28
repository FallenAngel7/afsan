import { describe, expect, it } from 'vitest';
import { canEdit, sampleSpline, organicPoints, sortStamps, spacedPoints } from './geometry';
describe('drawing geometry',()=>{
 it('fills gaps in fast scatter strokes and preserves spacing',()=>{
  expect(spacedPoints({x:0,y:0},{x:100,y:0},25)).toEqual([{x:25,y:0},{x:50,y:0},{x:75,y:0},{x:100,y:0}]);
  expect(spacedPoints({x:0,y:0},{x:0,y:0},25)).toEqual([]);
 });
 it('prevents editing hidden and locked target layers',()=>{
  expect(canEdit([{id:'land',visible:true,locked:false}],'land')).toBe(true);
  expect(canEdit([{id:'land',visible:false,locked:false}],'land')).toBe(false);
  expect(canEdit([{id:'land',visible:true,locked:true}],'land')).toBe(false);
  expect(canEdit([],'land')).toBe(false);
 });
 it('sorts foreground stamps by their bottom edge without mutating data',()=>{
  const input=[{y:100,scale:3},{y:110,scale:1}];
  expect(sortStamps(input)).toEqual([input[1],input[0]]);expect(input[0].y).toBe(100);
 });
 it('keeps organic coast jitter repeatable and bounded',()=>{
  const points=[10,20,40,50];expect(organicPoints(points,0)).toEqual(points);
  expect(organicPoints(points,4)).toEqual(organicPoints(points,4));
  organicPoints(points,4).forEach((v,i)=>expect(Math.abs(v-points[i])).toBeLessThanOrEqual(4));
 });
});

it('preserves river endpoints while interpolating a smooth path',()=>{
 const samples=sampleSpline([10,20,50,80,100,40]);
 expect(samples[0]).toEqual([10,20]);expect(samples.at(-1)).toEqual([100,40]);
 expect(samples.length).toBeGreaterThan(3);expect(samples.flat().every(Number.isFinite)).toBe(true);
});
