import {solveV7} from './solver.mjs';

self.onmessage = ({data:{input,tilt,seed}}) => self.postMessage(solveV7(input,tilt,seed));
