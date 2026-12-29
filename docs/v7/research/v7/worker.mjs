import {solveV7} from './solver.mjs';

self.onmessage = ({data}) => {
  const solve=({input,tilt,seed})=>solveV7(input,tilt,seed);
  if (Array.isArray(data.batch)) self.postMessage(data.batch.map(solve));
  else self.postMessage(solve(data));
};
