import { excel } from '../v4/calculator-v1.5/excel.mjs';
import { sourceScreenToBase, workbookHwi } from './units.mjs';
const sourceFunctions = {
  INDEX(rows, row, column = 1) {
    if (!Number.isInteger(row) || !Number.isInteger(column) || !rows[row - 1] ||
        column < 1 || column > rows[row - 1].length) throw new RangeError('INDEX');
    return rows[row - 1][column - 1];
  },
  LOOKUP(value, rows, results) {
    const match = rows.flat().findLastIndex(entry => entry <= value);
    if (match < 0) throw new RangeError('LOOKUP');
    return results.flat()[match];
  },
  MATCH(value, range, mode) {
    if (mode !== 0) throw new Error('Unsupported approximate MATCH');
    const index = range.flat().indexOf(value);
    if (index < 0) throw new Error('MATCH: value outside source lookup table');
    return index + 1;
  },
  MIN: (...values) => Math.min(...values.flat(2)),
  MEDIAN(...values) {
    const sorted = values.flat(2).sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  },
};
// new300 Home!D13 = SUM(B11:B19) / (61.55 / 2) * COS(RADIANS(D11)).
export function slopeFromNew300Pixels(pixels, direction) {
  if (!Array.isArray(pixels) || pixels.length !== 9 || !pixels.every(Number.isFinite) ||
      !Number.isFinite(direction)) throw new TypeError('Slope.PX needs nine finite values and an angle');
  return pixels.reduce((sum, value) => sum + value, 0) / (61.55 / 2) *
    Math.cos(direction * Math.PI / 180);
}

// new300 E34/E36 and 320-8 E30/E32 (G columns for headwind)
// route directly to B23/B25 or B28/B30 in the top power band.
function topDunkSpinEquation(model, read, output) {
 const match = /^(?:dunk300-s11|1-5)-(tail|head)$/.exec(model.id);
 if (!match || output.percent <= 80) return null;
 const head = match[1] === 'head';
 const sheet = '1w s11!';
 const powerCell = sheet+(head?'B28':'B23');
 const spinCell = sheet+(head?'B30':'B25');
 const power = read(powerCell), spin = read(spinCell);
 if (power !== output.percent || spin !== output.spin) return null;
 const flag = read(sheet+'B12');
 const gain = (flag-read(sheet+'B19'))/(flag-read(sheet+'B20'));
 return Number.isFinite(gain) ? {power, gain, group:11, powerFloor:80, powerCell, spinCell} : null;
}

// Source Index outputs retain their screen-dependent units; no legacy corrections.
export function calculateModel(model,input){
 if(model.status!=='compiled')return {status:'Unsupported',reason:model.reason};
 const {distance,height,wind,angle,lie=100,screenMultiplier=1}=input;
 let slope = input.slope ?? 0;
 if (input.slopePixels !== undefined) {
   if (model.sheet !== 'Home' || model.rangeInput || input.slope !== undefined) {
     return { status: 'Unsupported', reason: 'Slope.PX is supported only for new300 without a manual slope' };
   }
   try {
     slope = slopeFromNew300Pixels(input.slopePixels.values, input.slopePixels.direction);
   } catch (error) {
     return { status: 'Unsupported', reason: error.message };
   }
 }
 const invalid = [
   [!Number.isFinite(distance)||distance<=0,'distance','ระยะหลุมต้องมากกว่า 0y'],
   [!Number.isFinite(height)||height< -80||height>20,'height','ความสูงต้องอยู่ในช่วง −80 ถึง +20m'],
   [!Number.isFinite(wind)||wind<0||wind>9,'wind','แรงลมต้องอยู่ในช่วง 0–9m'],
   [!Number.isFinite(angle),'angle','มุม Excel ต้องเป็นตัวเลข'],
   [!Number.isFinite(slope),'slope','Slope ต้องเป็นตัวเลข'],
   [!Number.isFinite(lie)||lie<75||lie>100,'lie','Lie ต้องอยู่ในช่วง 75–100%'],
   [!Number.isFinite(screenMultiplier)||screenMultiplier<=0,'screenMultiplier','Screen Multiplier ต้องมากกว่า 0'],
 ].find(([failed])=>failed);
 if(invalid) return {status:'Unsupported',field:invalid[1],reason:invalid[2]};
 try{
 const sheet = model.sheet ?? 'Index';
 const iron = model.id?.startsWith('6i-');
 const fixedRanges = model.clubDistances ?? (iron ? [158,160] : []);
 const nativeIronRange = iron && Number.isInteger(input.clubDistance) && input.clubDistance>=140 && input.clubDistance<=156;
 if (input.spin !== undefined && (!Number.isInteger(input.spin) || input.spin<0 || input.spin>30)) {
   return {status:'Unsupported',reason:'Spin ที่ใช้ยิงต้องเป็นจำนวนเต็ม 0–30'};
 }
 if (input.cardBonus !== undefined || input.powerShotBonus !== undefined ||
     (input.clubDistance !== undefined && !fixedRanges.includes(input.clubDistance) && !nativeIronRange)) {
   return {status:'Unsupported',reason:'No source model for requested club distance or bonus'};
 }
 const entries = { B1: distance, B2: height, B3: wind, B4: angle, B5: slope, B6: lie / 100 };
 if (sheet === 'Home') entries[model.screenInput ?? 'B25'] = screenMultiplier;
 else if (!iron) Object.assign(entries, { B7: 45, B9: screenMultiplier });
 if (model.rangeInput && input.clubDistance !== undefined) entries[model.rangeInput] = input.clubDistance;
 if (iron && input.clubDistance !== undefined) entries.B11 = input.clubDistance;
 if (iron && screenMultiplier !== 1) {
   return { status: 'Unsupported', reason: '6I source has a fixed PB scale' };
 }
 const read = excel(model.cells, Object.fromEntries(Object.entries(entries).map(([cell,value]) => [sheet+'!'+cell,value])), iron ? sourceFunctions : model.rangeInput ? { PI: () => Math.PI } : undefined);
 const output = Object.fromEntries(Object.entries(model.roots).map(([name,cell]) => {
   const ref = sheet + '!' + cell;
   const expression = model.cells[ref];
   return [name, expression?.[0] === 'value' && expression[1] == null ? null : read(ref)];
 }));
 const nonnumeric = Object.keys(output).find(key=>key!=='hwi'&&!Number.isFinite(output[key]));
 if(nonnumeric) return {status:'Unsupported',field:nonnumeric,source:model.source,model:model.id,
   reason:'Excel ('+height+'m): '+sheet+'!'+model.roots[nonnumeric]+' คืนค่าว่าง, FALSE หรือค่าที่ไม่ใช่ตัวเลข'};
 if (input.spin !== undefined && input.spin !== output.spin) {
   return { status: 'Unsupported', reason: 'สูตร Excel ไม่มีผลที่ยืนยันได้สำหรับ Spin ที่เลือก' };
 }
 if(output.percent<0||output.percent>100)return {status:'Unsupported',field:'percent',reason:'Power จากสูตร Excel อยู่นอกช่วง 0–100%'};
 return {status:'Unverified',...output,source:model.source,model:model.id,
   spinEquation:topDunkSpinEquation(model,read,output),
   hwiCoefficient:workbookHwi(model,output.hwi,screenMultiplier),
   sourceScale:output.aimScreen===undefined ? null : sourceScreenToBase({...output,screenMultiplier}),
   playableSpin:Number.isInteger(output.spin)&&output.spin>=0&&output.spin<=30 ? output.spin : null,
   warning:'Excel screen units; conversion to the game grid and Aim units remains unverified'};
 }catch(e){return {status:'Unsupported',source:model.source,model:model.id,reason:'Excel ('+height+'m): '+e.message};}
}
