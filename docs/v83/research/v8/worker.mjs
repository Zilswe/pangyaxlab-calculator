import {solveNative} from './native-solver.mjs?v=8.3.3';
self.onmessage=({data:{input,player}})=>self.postMessage(solveNative(input,player));
