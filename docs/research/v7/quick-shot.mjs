const $=id=>document.getElementById(id);
const summary=$('shot-summary'), status=$('v7-candidate'), results=$('v7-cards');
const reading=$('final-slope-angle'), readingStatus=$('ball-tilt-status');
let active, fingerprint;

function renderCard(result) {
  const card=document.createElement('article');
  card.className='shot-card';
  const fields=[['h3',`Spin ${result.spin}`],['p',`Caliper ${result.caliper.toFixed(1)}y`,'quick-caliper'],
    ['p',`Power ${(100*result.power).toFixed(2)}%`],['p',`Final Aim ${Math.abs(result.aimDegrees).toFixed(4)}° ${result.aimDegrees<0?'← ซ้าย':result.aimDegrees>0?'ขวา →':'ตรง'}`,'quick-final'],
    ['p',`Experimental · residual ${result.miss.toFixed(4)}y`,'shot-basis']];
  for (const [tag,text,css] of fields) {
    const node=document.createElement(tag);
    node.textContent=text;
    if (css) node.className=css;
    card.append(node);
  }
  return card;
}

function refresh() {
  const cards=[...summary.querySelectorAll('[data-tilt-experiment]')].filter(card=>!card.closest('[hidden]'));
  const raw=reading.value.trim();
  const degrees=raw===''?null:Number(reading.dataset.preciseAngle??raw);
  const confirmed=readingStatus.dataset.stage!=='main' && ['manual','image'].includes(readingStatus.dataset.readState);
  const slope=$('physics-slope').value.trim();
  const state=JSON.stringify([cards.map(card=>[card.dataset.tiltExperiment,card.dataset.cardTilt]),degrees,confirmed,slope]);
  if (state===fingerprint) return;
  fingerprint=state;
  active?.terminate();
  active=undefined;
  results.replaceChildren();
  if (!confirmed || degrees!==0 || (slope!=='' && Number(slope)!==0)) {
    status.textContent=confirmed && degrees!==0?'V7 · มุมลูกเอียงยังแปลงเป็น Slope ไม่ได้ ใช้ Wind Aim เดิม':
      'V7 · ใช้ Wind Aim เดิมจนยืนยันพื้นราบและไม่มี Slope ซ้ำ';
    return;
  }
  const pending=cards.map(card=>({...JSON.parse(card.dataset.tiltExperiment),...JSON.parse(card.dataset.cardTilt)}))
    .filter(({input})=>input && input.slope===0 && ((input.shot==='dunk' && input.ps===0) || (input.shot==='tomahawk' && input.ps===1)));
  if (!pending.length) {status.textContent='V7 · รอการ์ด Physics ของ Dunk Normal หรือ Tomahawk PS1';return;}
  status.textContent='V7 · กำลังเปรียบเทียบกับ Wind Aim เดิม';
  const worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
  active=worker;
  worker.onmessage=({data})=>{
    worker.terminate();
    if (state!==fingerprint) return;
    results.replaceChildren(...data.filter(row=>row?.status==='Experimental').map(renderCard));
    status.textContent=results.childElementCount?'V7 · ผลทดลองพื้นราบ แยกจาก Wind Aim เดิม':'V7 · หาคำตอบไม่ได้ ใช้ Wind Aim เดิม';
  };
  worker.onerror=()=>{
    worker.terminate();
    if (state===fingerprint) status.textContent='V7 · เปิดตัวจำลองไม่ได้ ใช้ Wind Aim เดิม';
  };
  worker.postMessage({batch:pending.map(({input,spin,power,yards})=>({input:{...input,spin},
    tilt:{kind:'hud',value:0,frame:'post-wind'},seed:{power:power/100,aim:-Math.atan2(yards,input.distance)}}))});
}

const schedule=()=>queueMicrotask(refresh);
summary.addEventListener('tilt-cards',schedule);
reading.addEventListener('tilt-reading',schedule);
$('physics-slope').addEventListener('input',schedule);
schedule();
