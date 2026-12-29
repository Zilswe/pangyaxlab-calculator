import {solveNative} from './native-solver.mjs';
import {compareTomahawkSlope} from './slope-comparison.mjs';
self.onmessage=({data:{input,player,flat,reading}})=>self.postMessage(reading?
  compareTomahawkSlope(input,player,flat,reading):solveNative(input,player));
