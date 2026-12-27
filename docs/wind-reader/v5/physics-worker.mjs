import {integerSpinOptions,caliperConsistency} from './precision-engine.mjs';
import {resolveHybrid} from './hybrid-selection.mjs';
import {solveRobustShot, clubAlternatives, rankAlternatives} from './advanced-solver.mjs';

self.onmessage = ({data}) => {
  try {
    if (data.type === 'hybrid') {
      self.postMessage({type:'hybrid', selection:resolveHybrid(data.input,data.excelBaseline)});
    } else if (data.type === 'best') {
      const alternatives = clubAlternatives(data.profiles, data.input);
      alternatives.forEach((alternative, index) => {
        if (alternative.input) alternative.result = solveRobustShot(alternative.input);
        self.postMessage({type:'progress', done:index + 1, total:alternatives.length});
      });
      self.postMessage({type:'best', results:rankAlternatives(alternatives)});
    } else {
      self.postMessage({type:'shot', result:solveRobustShot(data.input, data.excel),precision:{consistency:caliperConsistency(data.excel,data.input.range),options:integerSpinOptions(data.input,data.excel)}});
    }
  } catch (error) {
    self.postMessage({type:'error', reason:error.message});
  }
};
