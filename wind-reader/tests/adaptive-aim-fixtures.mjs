// Synthetic observations for test isolation only. The app never loads these.
import {manualWind} from '../v4/integration.mjs';

export const target = {club:'1W',normal:302,shot:'dunk',mode:'normal',distance:219.5,elevation:-6.25,wind:7,aimSide:'right'};
export const baseline = {aim:1.793488621499264,source:'My_ChoppeR 302/+8',side:'right'};
export const bearing = 102.7;
export const spin = 10;
const cases = [
  [6,94,214,-7], [8,112,225,-5], [6,114,224,-7],
  [8,96,215,-5], [7,103,220,-6], [7,100,218,-6.5],
  [6.5,98,216,-6.8], [7.5,108,223,-5.4], [7,106,221,-6.2], [7.2,105,220,-6.3],
  [6.9,102,219,-6.1], [7.1,104,220,-6.15], [7.2,107,221,-6.35], [7,102.7,219.5,-6.25],
];
export function observations() {
  return cases.map(([wind,dial,distance,elevation],i)=>{
    const residual = .12+.014*(wind-7)+.001*(dial-103)+.001*(distance-219.5);
    return {
      id:'synthetic-'+i,at:new Date(Date.UTC(2025,0,1,0,i)).toISOString(),
      input:{...target,distance,elevation,wind},wind:{...manualWind(dial),source:'manual'},
      outcome:'holed',equipment:null,
      predicted:{...baseline,percent:83.35,caliper:252.51,pb:20.62,spin,lateral:null,anchorRange:null},
      actual:{club:'1W',normal:302,aim:baseline.aim+residual,windDial:dial,side:'right',spin,caliper:null,power:null,lateral:null},
      recording:{build:null,success:1,failure:0,inputSources:Object.fromEntries(
        ['club','normal','mode','distance','elevation','wind','windAngle'].map(k=>[k,'Manual']))},
    };
  });
}
