import {solveNative} from './native-solver.mjs';
self.onmessage=({data:{input,player}})=>self.postMessage(solveNative(input,player));
