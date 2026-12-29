import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {shotPlayer} from '../docs/research/v8/player-context.mjs';
import {nativeCrossing,prepareNative} from '../docs/research/v8/native-flight.mjs';

const controls={club:'1W',shot:'tomahawk',ps:1,range:338,distance:230,height:-9,wind:4,angle:165,lie:100,slope:0,
  activeClubProfile:{base:320,card:8,ps1:10},maxSpin:18};

test('matching saved woods auto-load PS-only equipment without double counting or changing Dunk power',()=>{
  const inherited=shotPlayer(controls,{},false);
  assert.equal(inherited.psCard,8);
  assert.equal(inherited.maxSpin,18);
  assert.equal(prepareNative(controls,inherited).range,338);
  assert.equal(shotPlayer({...controls,range:340},{},false).psCard,0);
  assert.equal(shotPlayer(controls,{power:20,psCard:3,maxSpin:17},true).psCard,3);
  assert.equal(shotPlayer(controls,{power:20,psCard:3,maxSpin:17},true).maxSpin,17);
  const dunk={...controls,shot:'dunk',ps:0,range:320};
  assert.equal(shotPlayer(dunk,{},false).psCard,0);
  assert.deepEqual(nativeCrossing(prepareNative(dunk),10,.72,.017),nativeCrossing(prepareNative(dunk,shotPlayer(dunk,{},false)),10,.72,.017));
});

test('pinned upstream slope vector and reference yaw match V8.1 on both signs', {skip:!process.env.PANGYA_REFERENCE_JS},()=>{
  const source=readFileSync(process.env.PANGYA_REFERENCE_JS,'utf8');
  const upstream=vm.runInNewContext(source+`
  (cfg,name,spin,fraction,yaw)=>{
    const ball=new Ball(), club=new Club(), wind=new Wind(), tree=new QuadTree();
    club.init(CLUB_INFO['_'+name]);
    wind.wind=cfg.wind; wind.degree=(360-cfg.angle)%360;
    ball.slope=new Vector3D(cfg.nativeSlope*slope_break_to_curve_slope*-1,1,0);
    tree.initShot(ball,club,wind,{position:new Vector3D(0,0,0),distance:cfg.distance,percentShot:fraction,
      ground:cfg.lie,mira_rad:yaw,slope_mira_rad:cfg.nativeSlopeYaw,shot:SHOT_TYPE[cfg.shot.toUpperCase()],
      ps:cfg.ps,spin:spin/30,curva:cfg.curve,power:cfg.power});
    const plane=cfg.height*1.094*3.2;
    for(let i=0;i<3000;i++){
      const a=ball.position.clone();tree.ballProcess(.02);const b=ball.position;
      if(b.y<a.y&&a.y>=plane&&b.y<=plane){
        const k=(plane-a.y)/(b.y-a.y);return {x:(a.x+(b.x-a.x)*k)/3.2,z:(a.z+(b.z-a.z)*k)/3.2};
      }
    }
    return null;
  }`);
  for(const nativeSlope of [-2,0,2]) for(const nativeSlopeYaw of [-.06,0,.04]) {
    const cfg=prepareNative({...controls,nativeSlope,nativeSlopeYaw},shotPlayer(controls,{},false));
    const a=nativeCrossing(cfg,5,.67,.02), b=upstream(cfg,controls.club,5,.67,.02);
    assert.ok(a&&b);
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1e-10);
  }
});
