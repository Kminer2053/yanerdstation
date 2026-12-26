// All distances below are in unscaled actor metres. Local forward is -Z.
// This state belongs to a renderer, never to a network presence record.
const {sin, cos, PI, max, min, hypot, exp} = Math;
const clamp = x => min(1, max(0, x));
const smooth = t => {const x=clamp(t);return x*x*(3-2*x);};
const wrap = a => Math.atan2(sin(a),cos(a));
const poses = ['wave','bow','cheer','sit'];
const support = .638;
export function actorMotion(previous,p,height,time){
  const yaw=p.yaw||0, pose=p.pose||'idle';
  const elapsed=previous?time-previous.time:0;
  const gap=previous?hypot(p.x-previous.x,p.z-previous.z):0;
  const reset=!previous||previous.floor!==p.floor||previous.character!==p.character||
    elapsed<0||elapsed>.36||gap>elapsed*13+.25;
  const dt=reset?0:elapsed;
  const r=reset?{step:.25,stance:.5,lastStance:.5,travel:0,run:0,walk:0,lag:0,look:0,talk:0,pose,at:time-1,from:{}}:previous;
  // A pose can be interrupted mid-gesture. Blend from the displayed posture.
  if(r.pose!==pose){
    for(const key of poses)r.from[key]=r[key];
    r.at=time;r.pose=pose;
  }
  const blend=smooth((time-r.at)/.32);
  for(const key of poses)r[key]=(r.from[key]||0)*(1-blend)+Number(pose===key)*blend;
  // Ease the elbow and the carried object along the same arc on pickup.
  const hasItem=Boolean(p.heldItem);
  if(reset||hasItem!==r.hasItem){
    r.pickFrom=reset?Number(hasItem):r.pick;
    r.pickAt=time;r.hasItem=hasItem;
  }
  r.pick=r.pickFrom+(Number(hasItem)-r.pickFrom)*smooth((time-r.pickAt)/.44);
  const turn=reset?0:wrap(yaw-r.yaw);
  const look=Number.isFinite(p.lookYaw)?wrap(p.lookYaw-yaw):0;
  r.look+=(max(-.62,min(.62,look))-r.look)*(reset?1:1-exp(-dt*10));
  r.talk+=(Number(!!p.talking)-r.talk)*(reset?1:1-exp(-dt*16));
  // A rolling bag follows the previous heading briefly through a turn.
  r.lag=max(-.46,min(.46,(r.lag-turn)*exp(-dt*6)));
  const stride=dt>0&&p.moving?gap/height:0;
  const walking=stride>.00001;
  if(!walking&&r.walking)r.stoppedAt=time;
  r.walking=walking;
  if(walking){
    // Choose the gait in world metres/sec. Shorter travellers take more
    // steps, but their arms should not sprint at the normal walking speed.
    const speed=gap/dt;
    const run=smooth((speed-2.65)/1.65);
    r.run+=(run-r.run)*(r.walk===0?1:1-exp(-dt*16));
    const stance=.5-r.run*(.19+.04*clamp((.96-height)/.24));
    if(!r.walk){
      r.stance=r.lastStance=stance;
      r.step=stance*.5;
    }
    r.travel+=stride;
    // Lock the distance scale from heel strike to toe-off. A speed change
    // must not move the foot already on the floor. Carry the distance past
    // each half-cycle into the next contact, including at 4x playback.
    const next=r.step<.5?.5:1;
    const remaining=(next-r.step)*support/r.stance;
    if(stride<remaining)r.step+=stride*r.stance/support;
    else{
      const after=(stride-remaining)*stance/support;
      r.lastStance=after>=.5?stance:r.stance;
      r.stance=stance;
      r.step=(next+after)%1;
    }
  }
  r.walk+=(Number(walking)-r.walk)*(1-exp(-dt*(walking?23:14)));
  if(!walking&&r.walk<.006){r.walk=0;r.step=.25;r.run=0}
  r.x=p.x;r.z=p.z;r.yaw=yaw;r.floor=p.floor;r.character=p.character;r.time=time;
  r.animating=r.pick!==Number(hasItem)||blend<1||r.walk>0||Math.abs(r.lag)>.004||
    Math.abs(r.look-max(-.62,min(.62,look)))>.004||
    Math.abs(r.talk-Number(!!p.talking))>.01||r.talk>.01||r.wave>.001||r.cheer>.001;
  return r;
}

export function footMotion(m,side){
  const phase=(m.step+(side<0?.5:0))%1;
  const stance=phase<.5?m.stance:m.lastStance;
  const pass=clamp((phase-stance)/(1-stance));
  // During stance d(footZ)/d(distance)=+1, cancelling root translation.
  // Toe-off and heel strike rotate only in swing, keeping the sole level
  // while loaded. Both the sole and its trim use the same ankle pivot.
  const z=support*(phase<stance?phase/stance-.5:.5*cos(PI*pass));
  // Lift the heel early while running and reach down for the next step.
  const lift=sin(PI*pass)**2*(.089+m.run*(.135+.068*cos(PI*pass)));
  const pitch=-(.164+.17*m.run)*sin(PI*2*pass)*sin(PI*pass);
  const weight=min(1,m.walk*1.06);
  if(!m.walk)return {z:0,lift:0,pitch:0};
  if(!m.walking&&Number.isFinite(m.stoppedAt)){
    // Settle the airborne foot first, then step the supporting foot in.
    const settle=clamp((m.time-m.stoppedAt-(phase<stance?.156:0))/.19);
    const rest=1-smooth(settle);
    return {z:z*rest,lift:lift*rest+.04*sin(PI*settle)**2,pitch:pitch*rest};
  }
  return {z:z*(pass>0?weight:1),lift:lift*weight,pitch:pitch*weight};
}
