import {quantizedOptions} from './quantized-solver.mjs';
import {sourceQuantization,sourceIntegerPhase,relaxedSpinCaliper} from './source-quantization.mjs';
import {integerSpinOptions,caliperConsistency} from './precision-engine.mjs';
import {resolveHybrid,precisionPhysics} from './hybrid-selection.mjs';
import {solveRobustShot, clubAlternatives, rankAlternatives} from './advanced-solver.mjs';

self.onmessage = ({data}) => {
  try {
    if (data.type === 'hybrid') {
      const selection=resolveHybrid(data.input,data.excelBaseline);
      if(selection.precision)attachSourcePhase(selection.precision,data,selection.result);
      self.postMessage({type:'hybrid', selection});
    } else if (data.type === 'best') {
      const alternatives = clubAlternatives(data.profiles, data.input);
      alternatives.forEach((alternative, index) => {
        if (alternative.input) alternative.result = solveRobustShot(alternative.input);
        self.postMessage({type:'progress', done:index + 1, total:alternatives.length});
      });
      self.postMessage({type:'best', results:rankAlternatives(alternatives)});
    } else {
      const precision={consistency:caliperConsistency(data.excel,data.input.range),options:integerSpinOptions(data.input,data.excel)};
      const result = data.type === 'comparison' ? null : precisionPhysics(data.input,data.excel);
      attachSourcePhase(precision,data,result);
      self.postMessage({type:data.type, result, precision});
    }
  } catch (error) {
    self.postMessage({type:'error', reason:error.message});
  }
};

function attachSourcePhase(precision,data,selected) {
  const roots = new Map();
  for (const {result} of precision.options ?? []) roots.set(result.spin,result);
  if (selected?.status === 'Experimental') roots.set(selected.spin,selected);
  if (data.input.spin != null) {
    for (const spin of roots.keys()) if (spin !== data.input.spin) roots.delete(spin);
  }
  precision.quantized = [...roots.values()].flatMap(root=>quantizedOptions(data.input,root));
  precision.sourceQuantization=sourceQuantization(data.sourceModel,data.input,data.excel);
  precision.relaxedSourceOptions=(precision.options??[]).map(option=>({...relaxedSpinCaliper(precision.sourceQuantization,option.spin),requested:option.spin}));
  precision.sourcePhaseOptions=(precision.options??[]).map(option=>({...sourceIntegerPhase(precision.sourceQuantization,option.spin),requested:option.spin}));
}
