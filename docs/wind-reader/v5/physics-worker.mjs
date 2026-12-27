import {solveRobustShot, clubAlternatives, rankAlternatives} from './advanced-solver.mjs';

self.onmessage = ({data}) => {
  try {
    if (data.type === 'best') {
      const alternatives = clubAlternatives(data.profiles, data.input);
      alternatives.forEach((alternative, index) => {
        if (alternative.input) alternative.result = solveRobustShot(alternative.input);
        self.postMessage({type:'progress', done:index + 1, total:alternatives.length});
      });
      self.postMessage({type:'best', results:rankAlternatives(alternatives)});
    } else {
      self.postMessage({type:'shot', result:solveRobustShot(data.input, data.excel)});
    }
  } catch (error) {
    self.postMessage({type:'error', reason:error.message});
  }
};
