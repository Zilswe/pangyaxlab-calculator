import {solveNative} from './native-solver.mjs?v=8.4.1';
self.onmessage=({data:{input,player}})=>self.postMessage(solveNative(input,player));
