import * as T from 'three'
import {buildWorld,road,roadPoint,nearRoad,ground,surface,hitScenery,clamp,mix,smooth,random,HALF,LAKE,TOWN} from './world.js'
import {garage,makeCar,makeTruck,poseCar} from './cars.js'
import {connect,newCode,cleanCode,cleanName,MAX} from './net.js'
import {makeAudio} from './audio.js'

const $=id=>document.getElementById(id),{sin,cos,abs,hypot,PI,min,max,sign}=Math
const angle=(a,b)=>{const d=b-a;return Math.atan2(sin(d),cos(d))}
const store={get(k,d){try{return JSON.parse(localStorage.getItem('ghat.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('ghat.'+k,JSON.stringify(v))}catch{}}}
const touch=matchMedia('(pointer:coarse)').matches
const paints=[0xb3121d,0xf2a900,0xe85a12,0x4c5b3a,0x0f4a3c,0x1b57c4,0x0e1b33,0xe9ecee,0x8d9499,0x1a1c20]

// ---- Stage ------------------------------------------------------------------
const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,powerPreference:'high-performance'})
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,5200)
let scale=1
function resize(){renderer.setPixelRatio(min(devicePixelRatio,touch?1.25:1.6)*scale);renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()}
addEventListener('resize',resize);resize()
scene.fog=new T.FogExp2(0xffffff,.001)
const sun=new T.DirectionalLight(0xffffff,3),sky=new T.HemisphereLight(0xffffff,0x556633,1)
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0004;sun.shadow.normalBias=.06
Object.assign(sun.shadow.camera,{left:-75,right:75,top:75,bottom:-75,near:10,far:460});scene.add(sun,sun.target,sky)
const beam=new T.SpotLight(0xfff0d2,0,95,.5,.6,1.1);scene.add(beam,beam.target)
const dome=new T.Mesh(new T.SphereGeometry(4600,32,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,toneMapped:true,
  uniforms:{top:{value:new T.Color()},low:{value:new T.Color()},glow:{value:new T.Color()},dir:{value:new T.Vector3()},cloud:{value:.4},stars:{value:0},t:{value:0}},
  vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 v;uniform vec3 top,low,glow,dir;uniform float cloud,stars,t;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  float f(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.1+7.;a*=.5;}return s;}
  void main(){vec3 d=normalize(v);float y=max(d.y,0.);vec3 c=mix(low,top,pow(smoothstep(0.,.62,y),.7));
  float s=max(dot(d,dir),0.);c+=glow*(pow(s,6.)*.28+pow(s,60.)*.5+smoothstep(.9994,.9997,s)*5.);
  if(d.y>.01){vec2 p=d.xz/(d.y+.16)*1.5+t*.004;float k=smoothstep(1.-cloud,1.25-cloud*.6,f(p))*smoothstep(.01,.16,d.y);c=mix(c,mix(low*1.08,glow*.9+low*.5,.35+.4*f(p*2.+3.)),k*.8);
  c+=stars*step(.9975,h(floor(d.xz/(d.y+.3)*240.)))*(1.-k);}
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`}))
dome.frustumCulled=false;dome.renderOrder=-1;scene.add(dome)
const pmrem=new T.PMREMGenerator(renderer),envScene=new T.Scene();let env

const skies=[
  {name:'Golden hour',top:0x3f7fb8,low:0xf6c98d,glow:0xffa64d,sun:0xffc98a,power:3.7,fill:1.05,el:.3,az:2.35,fog:.00085,cloud:.5,wet:0,rain:0,night:0,exposure:.95},
  {name:'Clear noon',top:0x2470bd,low:0xbfdcea,glow:0xfff2d6,sun:0xfff4e2,power:4.1,fill:1.35,el:.98,az:2.7,fog:.00055,cloud:.42,wet:0,rain:0,night:0,exposure:.88},
  {name:'Monsoon',top:0x56656d,low:0x9fb0b1,glow:0x9aa7a8,sun:0xcfdbe0,power:1.1,fill:1.9,el:.8,az:2.2,fog:.0034,cloud:.95,wet:1,rain:1,night:.25,exposure:.95},
  {name:'Night',top:0x070d22,low:0x1b2b48,glow:0x3b5279,sun:0x8fb0ff,power:1.1,fill:1.5,el:.7,az:2.2,fog:.0011,cloud:.3,wet:.25,rain:0,night:1,exposure:1.5}
]
const C=h=>new T.Color(h),sunDir=new T.Vector3()
let mood=skies[0],weather=0
function setWeather(i){
  weather=i;mood=skies[i];const u=dome.material.uniforms
  sunDir.set(cos(mood.el)*sin(mood.az),sin(mood.el),cos(mood.el)*cos(mood.az)).normalize()
  u.top.value=C(mood.top);u.low.value=C(mood.low);u.glow.value=C(mood.glow);u.dir.value=sunDir;u.cloud.value=mood.cloud;u.stars.value=mood.night===1?.8:0
  scene.fog.color=C(mood.low).lerp(C(mood.top),.12);scene.fog.density=mood.fog
  sun.color=C(mood.sun);sun.intensity=mood.power;sky.color=C(mood.low).lerp(C(mood.top),.4);sky.groundColor=C(0x5c5a33);sky.intensity=mood.fill
  renderer.toneMappingExposure=mood.exposure
  world.setNight(mood.night,mood.wet);rain.visible=!!mood.rain
  scene.remove(dome);envScene.add(dome);const old=env;env=pmrem.fromScene(envScene,.02,1,5000);scene.environment=env.texture;scene.environmentIntensity=mood.night===1?.6:1;old?.dispose();scene.add(dome)
  document.querySelectorAll('#weather button').forEach((b,n)=>b.setAttribute('aria-pressed',n===i))
  store.set('weather',i)
}
const world=buildWorld(scene)

// Rain, smoke and tyre marks
const drops=1400,rainPos=new Float32Array(drops*6),rainSeed=Array.from({length:drops},()=>[Math.random()*50,Math.random()*24,Math.random()*50])
const rain=new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(rainPos,3)),new T.LineBasicMaterial({color:0xd5e4e8,transparent:true,opacity:.38,fog:false}));rain.frustumCulled=false;scene.add(rain)
const PUFFS=170,puff={p:new Float32Array(PUFFS*3),a:new Float32Array(PUFFS*2),c:new Float32Array(PUFFS*3),v:[],n:0};for(let i=0;i<PUFFS;i++)puff.v.push({life:0,x:0,y:0,z:0,s:1,fade:1})
const smokeGeo=new T.BufferGeometry();smokeGeo.setAttribute('position',new T.BufferAttribute(puff.p,3));smokeGeo.setAttribute('a',new T.BufferAttribute(puff.a,2));smokeGeo.setAttribute('color',new T.BufferAttribute(puff.c,3))
const smoke=new T.Points(smokeGeo,new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:'attribute vec2 a;attribute vec3 color;varying float o;varying vec3 c;void main(){o=a.x;c=color;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=min(420.,a.y*720./-p.z);gl_Position=projectionMatrix*p;}',fragmentShader:'varying float o;varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c,o*pow(max(0.,1.-d),1.4));\n#include <colorspace_fragment>\n}'}));smoke.frustumCulled=false;scene.add(smoke)
function emit(x,y,z,color,size=1,alpha=.4){const i=puff.n++%PUFFS,q=puff.v[i];Object.assign(q,{life:1,x:(Math.random()-.5)*1.4,y:.5+Math.random()*.8,z:(Math.random()-.5)*1.4,s:size,fade:alpha});puff.p.set([x,y,z],i*3);puff.c.set(C(color).toArray(),i*3)}
const MARKS=700,markPos=new Float32Array(MARKS*12),markGeo=new T.BufferGeometry(),markIndex=[];for(let i=0;i<MARKS;i++)markIndex.push(i*4,i*4+1,i*4+2,i*4+2,i*4+1,i*4+3)
markGeo.setAttribute('position',new T.BufferAttribute(markPos,3));markGeo.setIndex(markIndex)
const marks=new T.Mesh(markGeo,new T.MeshBasicMaterial({color:0x0c0c0d,transparent:true,opacity:.42,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3}));marks.frustumCulled=false;scene.add(marks);let markN=0
function mark(a,x,z,w=.11){
  const y=ground(x,z)+.055;if(!a.on){Object.assign(a,{on:1,x,y,z});return}
  const dx=x-a.x,dz=z-a.z,l=hypot(dx,dz);if(l<.35)return;if(l<4){const nx=-dz/l*w,nz=dx/l*w;markPos.set([a.x-nx,a.y,a.z-nz,a.x+nx,a.y,a.z+nz,x-nx,y,z-nz,x+nx,y,z+nz],markN++%MARKS*12);markGeo.attributes.position.needsUpdate=true}
  Object.assign(a,{x,y,z})
}

// ---- Player ---------------------------------------------------------------
const audio=makeAudio(),keys=new Set(),pad={turn:0,gas:0,brake:0,hand:0,nitro:0}
const me={x:0,y:0,z:0,yaw:0,vx:0,vz:0,vy:0,speed:0,slip:0,steer:0,turn:0,yawRate:0,drift:false,driftTime:0,nitro:1,boost:false,gear:1,rpm:.2,gas:0,brake:false,lights:false,horn:false,air:false,pitch:0,roll:0,lean:0,dive:0,draft:0}
let carIndex=clamp(store.get('car',0)|0,0,garage.length-1),paint=store.get('paint',null),body,spec
function chooseCar(i,c=null){carIndex=(i+garage.length)%garage.length;paint=c;if(body)scene.remove(body);spec=garage[carIndex];body=makeCar(carIndex,c??undefined);scene.add(body);store.set('car',carIndex);store.set('paint',c);showCar()}
function place(s,offset=-2.5){const p=roadPoint(s,offset);Object.assign(me,{x:p.x,z:p.z,y:p.y,yaw:p.yaw,vx:0,vz:0,vy:0,yawRate:0,drift:false,steer:0,slip:0,speed:0,floor:undefined,air:false});tracks.forEach(t=>t.on=0);lap.last=nearRoad(p.x,p.z).s;cam.snap=true
  for(const t of lanes)if(hypot(t.x-p.x,t.z-p.z)<26){t.kick=null;t.lag+=60}}
const tracks=[{on:0},{on:0}],score={now:0,total:0,mult:1,idle:0}
const rule={v:0,laps:clamp(store.get('laps',2)|0,1,5),rivals:clamp(store.get('rivals',2)|0,0,3)}
const lap={mode:null,laps:1,rivals:0,wrong:0,dnf:false,t0:0,shown:false,clock:0,time:0,dist:0,last:0,wait:0,done:false,beep:0}

function input(){
  const k=(...a)=>a.some(c=>keys.has(c))?1:0;let turn=k('KeyA','ArrowLeft')-k('KeyD','ArrowRight'),gas=k('KeyW','ArrowUp'),brake=k('KeyS','ArrowDown'),hand=k('Space'),nitro=k('ShiftLeft','ShiftRight')
  const g=[...(navigator.getGamepads?.()||[])].find(p=>p?.mapping==='standard')
  if(g){const x=g.axes[0];if(abs(x)>.12)turn=-x;gas=max(gas,g.buttons[7].value);brake=max(brake,g.buttons[6].value);hand=max(hand,g.buttons[0].value);nitro=max(nitro,g.buttons[1].value)}
  return {turn:turn||pad.turn,gas:max(gas,pad.gas),brake:max(brake,pad.brake),hand:hand||pad.hand,nitro:nitro||pad.nitro}
}
function drive(dt,i){
  const s=sin(me.yaw),c=cos(me.yaw),ground0=surface(me.x,me.z),off=ground0==='grass',wet=mood.wet
  let vf=-me.vx*s-me.vz*c,vl=me.vx*c-me.vz*s
  const top=spec.top/3.6*(off?(spec.offroad?.72:.42):1),grip=spec.grip*(1-.24*wet)*(off?(spec.offroad?.85:.62):1)
  me.turn+=clamp(i.turn-me.turn,-dt*(abs(i.turn)>.01?4.5:7),dt*(abs(i.turn)>.01?4.5:7))
  me.gas=i.gas;me.brake=!!i.brake&&vf>.5||!!i.hand
  me.boost=!!i.nitro&&me.nitro>.02&&vf>2&&!i.brake
  me.nitro=clamp(me.nitro+(me.boost?-.24:.03+(me.drift?.17:0))*dt,0,1)
  let a=0
  if(!me.air){
    if(i.gas||me.boost)a+=spec.power*max(i.gas,me.boost?1:0)*(1-clamp(vf/top,0,1.2)**1.7)
    if(me.boost)a+=6.5*(1-clamp(vf/(top*1.22),0,1)**3)
    a+=me.draft*2.6*(1-clamp(vf/(top*1.12),0,1)**4)
    if(i.brake)a-=vf>.6?14*(1-.25*wet):6*clamp((8+vf)/3,0,1)
    a-=vf*.045+vf*abs(vf)*.0004+(off?vf*(spec.offroad?.12:.38):0)
    if(!i.gas&&!i.brake)a-=sign(vf)*min(abs(vf)*2,1)
    if(i.hand)a-=sign(vf)*min(abs(vf)*3,5)
    const e=1.2;a-=9.8*clamp((ground(me.x-s*e,me.z-c*e)-ground(me.x+s*e,me.z+c*e))/(2*e),-.6,.6)*(i.gas||i.brake?.7:abs(vf)>.8?1:0)
  }
  vf+=a*dt
  if(i.hand&&abs(vf)>7&&!me.air){if(!me.drift)me.yawRate+=me.turn*.55;me.drift=true;me.driftTime=0}
  if(me.drift){me.driftTime+=dt;if(vf<5||!i.hand&&me.driftTime>.35&&abs(vl)<1.5)me.drift=false}
  me.steer=me.turn*mix(.56,.075,smooth(3,62,abs(vf)))
  const limit=13.5*grip/max(abs(vf),5)*(me.drift?1.75:1)
  const want=clamp(vf*Math.tan(me.steer)/2.55*(me.drift?2.4:1),-limit,limit)
  if(!me.air)me.yawRate+=(want-me.yawRate)*(1-Math.exp(-dt*(me.drift?4.2:10)))
  if(!me.air)vl*=Math.exp(-dt*(me.drift?1.25:8*grip))
  me.vx=-s*vf+c*vl;me.vz=-c*vf-s*vl
  me.yaw+=me.yawRate*dt;me.x+=me.vx*dt;me.z+=me.vz*dt
  me.speed=vf;me.slip=vl
  me.lean+=(clamp(me.yawRate*vf*.0055,-.07,.07)-me.lean)*dt*7;me.dive+=(clamp(a*.0032,-.04,.04)-me.dive)*dt*7
  // Suspension: follow the ground, but let crests throw the car into the air
  const y=ground(me.x,me.z),rate=clamp((y-(me.floor??y))/dt,-14,14);me.floor=y;me.vy-=17*dt;me.y+=me.vy*dt;me.air=me.y>y+.14
  if(me.y<=y){if(me.vy<rate-6)audio.thud(rate-me.vy);me.y=y;me.vy=mix(me.vy,rate,.3)}else if(me.y<y+.06)me.vy=mix(me.vy,min(me.vy,rate),.3)
  // Scenery
  const r=spec.W*.5,e=spec.L*.5-r
  for(const k of[-1,1]){
    const px=me.x+k*e*sin(me.yaw),pz=me.z+k*e*cos(me.yaw),h=hitScenery(px,pz,r);if(!h)continue
    me.x+=h.nx*h.depth;me.z+=h.nz*h.depth;bounce(h.nx,h.nz,k,.22)
  }
  const edge=hypot(me.x,me.z);if(edge>1420){me.x*=1420/edge;me.z*=1420/edge;me.vx*=.5;me.vz*=.5}
  if(me.y<-.5&&ground(me.x,me.z)<-.55){notice('Splash! Back on the road');recover()}
}
let lastThud=0
function bounce(nx,nz,k,back,vx=0,vz=0){
  const into=(me.vx-vx)*nx+(me.vz-vz)*nz;if(into>=0)return 0
  me.vx-=into*nx*(1+back);me.vz-=into*nz*(1+back)
  me.yawRate=clamp(me.yawRate+k*(nx*cos(me.yaw)-nz*sin(me.yaw))*-into*.07,-3,3)
  if(into<-3&&clock-lastThud>.3){audio.thud(-into);lastThud=clock;cam.shake=min(1,-into/20);if(score.now>50)notice('Drift lost');score.now=0;for(let i=0;i<4;i++)emit(me.x-nx,me.y+.5,me.z-nz,0xc9a982,.8,.5)}
  return -into
}
function recover(){place(nearRoad(me.x,me.z).d<1e8?nearRoad(me.x,me.z).s:lap.last)}
function effects(dt){
  const v=abs(me.speed),skid=!me.air&&(abs(me.slip)>2.2||me.brake&&v>16),where=surface(me.x,me.z),s=sin(me.yaw),c=cos(me.yaw)
  ;[-1,1].forEach((k,i)=>{
    const x=me.x+k*c*(spec.W/2-.15)+s*(spec.rear),z=me.z-k*s*(spec.W/2-.15)+c*(spec.rear)
    if(skid&&where==='road')mark(tracks[i],x,z);else tracks[i].on=0
    if(skid&&where==='road'&&!mood.wet&&Math.random()<dt*24)emit(x,me.y+.2,z,0xe9e6df,1.5,.3)
    if(where!=='road'&&v>6&&!me.air&&Math.random()<dt*v*.8)emit(x,me.y+.15,z,where==='dirt'?0xc08455:0x9a9a5a,1.2,.34)
    if(mood.wet>.6&&v>10&&Math.random()<dt*v*.7)emit(x,me.y+.2,z,0xc9d5d8,1.2,.2)
    if(me.boost&&Math.random()<dt*60)emit(me.x+s*spec.L/2+k*c*.4,me.y+.35,me.z+c*spec.L/2-k*s*.4,0x59d8ff,.42,.9)
  })
  if(me.drift&&abs(me.slip)>2.5&&v>7){score.idle=0;score.mult=min(5,1+Math.floor(me.driftTime/2));score.now+=dt*abs(me.slip)*v*.55*score.mult}
  else if(score.now&&(score.idle+=dt)>1.1){score.total+=Math.round(score.now);if(score.now>80)notice('Drift banked +'+Math.round(score.now).toLocaleString('en-IN'));score.now=0}
  return skid
}

// ---- Traffic: keeps left, follows the road, brakes for you ---------------------
const lanes=[],rng=random(9)
for(let i=0;i<16;i++){const kind=[7,'truck',6,4,7,5,'truck',1][i%8],truck=kind==='truck',root=truck?makeTruck([0xc8321f,0x1f5fa8][i%2]):makeCar(kind,paints[Math.floor(rng()*paints.length)]);scene.add(root);lanes.push({root,spec:root.userData.spec,dir:i%2?1:-1,base:rng()*40+i*road.length/16,cruise:truck?9:12+rng()*4,v:10,lag:0,kick:null,x:0,z:0,y:0,yaw:0,brake:0})}
const tmp={}
function pathOf(t){
  // Everyone's traffic runs on the same wall clock, so friends see it in the same places.
  const s=(t.base+t.dir*(Date.now()/1000%86400*t.cruise-t.lag))%road.length;return roadPoint(s,-2.55*t.dir,tmp)
}
function traffic(dt){
  if(lap.mode==='race'){for(const t of lanes)t.root.visible=false;return}
  for(const t of lanes){
    if(t.kick){
      const k=t.kick;k.t+=dt;t.x+=k.vx*dt;t.z+=k.vz*dt;t.yaw+=k.spin*dt;const f=Math.exp(-2.2*dt);k.vx*=f;k.vz*=f;k.spin*=f;t.y=ground(t.x,t.z);t.v=0
      if(k.t>4&&hypot(t.x-me.x,t.z-me.z)>60)t.kick=null
    }else{
      const p=pathOf(t),yaw=p.yaw+(t.dir<0?PI:0),fx=-sin(yaw),fz=-cos(yaw);let gap=99
      for(const o of[me,...friends.values()].map(o=>o.view||o)){if(o.x===undefined)continue;const dx=o.x-p.x,dz=o.z-p.z,a=dx*fx+dz*fz,b=abs(dx*fz-dz*fx);if(a>0&&a<34&&b<2.3)gap=min(gap,a-t.spec.L/2-3)}
      const v=gap<28?t.cruise*clamp((gap-2)/18,0,1):min(t.cruise*1.35,t.cruise+(t.lag>1?3:0))
      t.v+=clamp(v-t.v,-14*dt,5*dt);t.lag=max(0,t.lag+(t.cruise-t.v)*dt);t.brake=v<t.v-.5
      t.x=p.x;t.z=p.z;t.y=p.y+.03;t.yaw=yaw
    }
    t.root.visible=hypot(t.x-camera.position.x,t.z-camera.position.z)<520;if(!t.root.visible)continue
    const e=1.4,g=t.kick?0:(ground(t.x-sin(t.yaw)*e,t.z-cos(t.yaw)*e)-ground(t.x+sin(t.yaw)*e,t.z+cos(t.yaw)*e))/(2*e)
    t.root.position.set(t.x,t.y,t.z);t.root.rotation.set(Math.atan(g),t.yaw,0,'YXZ');poseCar(t.root,dt,{speed:t.v,brake:t.brake,lights:mood.night>0})
    touchCar(t,t.spec,h=>{t.kick={vx:-h.nx*h.hit*.8-sin(t.yaw)*t.v*.6,vz:-h.nz*h.hit*.8-cos(t.yaw)*t.v*.6,spin:(Math.random()-.5)*h.hit*.3,t:0}},t.kick?t.kick.vx:-sin(t.yaw)*t.v,t.kick?t.kick.vz:-cos(t.yaw)*t.v,.7)
  }
}
function touchCar(o,sp,hit,vx,vz,share){
  if(hypot(o.x-me.x,o.z-me.z)>(sp.L+spec.L)/2+1||abs(o.y-me.y)>2.5)return
  const r1=spec.W/2,r2=sp.W/2,e1=spec.L/2-r1,e2=sp.L/2-r2;let best=0,nx=0,nz=0,k=0
  for(const a of[-1,0,1])for(const b of[-1,-.5,0,.5,1]){const dx=me.x+a*e1*sin(me.yaw)-o.x-b*e2*sin(o.yaw),dz=me.z+a*e1*cos(me.yaw)-o.z-b*e2*cos(o.yaw),d=hypot(dx,dz)||.01,p=r1+r2-d;if(p>best){best=p;nx=dx/d;nz=dz/d;k=a}}
  if(!best)return
  me.x+=nx*best*share;me.z+=nz*best*share
  // A vehicle you have already knocked gives way instead of blocking the road
  if(o.kick){o.x-=nx*best*.6;o.z-=nz*best*.6;o.kick.vx-=nx*1.2;o.kick.vz-=nz*1.2}else if(o.root&&abs(me.speed)<2&&me.gas)o.kick={vx:-nx*3,vz:-nz*3,spin:0,t:0}
  const into=bounce(nx,nz,k,-.35,vx,vz);if(into>1.5)hit?.({nx,nz,hit:into})
}

// ---- Friends --------------------------------------------------------------------
const friends=new Map(),myKey=Math.floor(Math.random()*1e9);let link=null,code='',sendAt=0,raceId=0,ready=false,joining=false,joinRun=0
let nick=cleanName(store.get('name',''))
const r2=v=>Math.round(v*100)/100
const pack=()=>({n:nick||'Driver',k:myKey,t:Math.round(performance.now()),c:carIndex,p:paint??spec.color,q:[r2(me.x),r2(me.y),r2(me.z),Math.round(me.yaw*1000)/1000,r2(me.speed),r2(me.steer)],f:(me.brake?1:0)|(me.lights?2:0)|(me.horn?4:0)|(playing?8:0)|(lap.mode==='race'?16:0)|(ready?32:0)|(lap.dnf?64:0),r:raceId,o:[rule.laps,rule.rivals,rule.v],l:[Math.round(lap.dist),lap.mode==='race'&&lap.done?r2(lap.time):0]})
function heard(id,s){
  if(!s||!Array.isArray(s.q)||s.q.length!==6||!Array.isArray(s.l)||![...s.q,...s.l,s.t,s.k,s.p,s.f,s.r].every(Number.isFinite)||!garage[s.c]||s.q.some(v=>abs(v)>1e4))return
  let f=friends.get(id)
  if(!f){
    if(friends.size>=MAX-1)return
    const tag=document.createElement('div');tag.className='tag';tag.append(document.createElement('b'),document.createElement('span'));$('tags').append(tag)
    friends.set(id,f={snaps:[],late:0,delay:150,off:null,tag,body:null});raceId=max(raceId,s.r);f.seen=s.r;notice((cleanName(s.n)||'A friend')+' joined');setTimeout(drawRoom)
  }
  f.name=cleanName(s.n)||'Driver';f.tag.firstChild.textContent=f.name;f.heard=performance.now();f.key=s.k;f.dist=s.l[0];f.finish=s.l[1];f.racing=!!(s.f&16);f.out=!!(s.f&64);if(f.ready!==!!(s.f&32)){f.ready=!!(s.f&32);setTimeout(drawRoom)}
  if(!f.body||f.car!==s.c||f.paint!==s.p){if(f.body)scene.remove(f.body);f.car=s.c;f.paint=s.p;f.body=makeCar(s.c,s.p&0xffffff);scene.add(f.body);drawRoom()}
  const off=f.heard-s.t;f.off=f.off===null?off:min(off,f.off+.05);f.late=max(off-f.off,f.late*.985)
  if(!f.snaps.length||s.t>f.snaps.at(-1).t)f.snaps.push({t:s.t,x:s.q[0],y:s.q[1],z:s.q[2],yaw:s.q[3],v:s.q[4],steer:clamp(s.q[5],-.6,.6),f:s.f})
  if(f.snaps.length>40)f.snaps.shift()
  if(s.f&4&&!f.horn&&f.view)audio.horn(clamp(1-hypot(f.view.x-me.x,f.view.z-me.z)/150,0,1));f.horn=s.f&4
  if(Array.isArray(s.o)&&s.o[2]>rule.v){rule.laps=clamp(s.o[0]|0,1,5);rule.rivals=clamp(s.o[1]|0,0,3);rule.v=s.o[2];drawRules()} // newest choice wins
  if(s.r>raceId&&s.r<Date.now()+864e5){raceId=s.r;beginRace()}
  autoStart()
}
function gone(id){const f=friends.get(id);if(!f)return;if(f.body)scene.remove(f.body);f.tag.remove();friends.delete(id);notice(f.name+' left');drawRoom();autoStart()}
function friendsStep(dt){
  for(const[id,f]of friends){
    if(performance.now()-f.heard>20000){gone(id);continue}
    f.delay+=(clamp(f.late+(link?.kind==='relay'?120:80),100,900)-f.delay)*min(1,dt*1.5)
    const at=performance.now()-f.off-f.delay,q=f.snaps;while(q.length>2&&q[1].t<=at)q.shift()
    const a=q[0],b=q[1];let v
    if(b&&at>a.t&&at<b.t&&hypot(b.x-a.x,b.z-a.z)<45){const k=(at-a.t)/(b.t-a.t);v={...b,x:mix(a.x,b.x,k),y:mix(a.y,b.y,k),z:mix(a.z,b.z,k),yaw:a.yaw+angle(a.yaw,b.yaw)*k,v:mix(a.v,b.v,k)}}
    else{const l=b&&at>=b.t?b:a,h=clamp(at-l.t,0,250)/1000;v={...l,x:l.x-sin(l.yaw)*l.v*h,z:l.z-cos(l.yaw)*l.v*h}}
    f.view=v;const show=!!(v.f&8);f.body.visible=show
    const e=1.4,g=(ground(v.x-sin(v.yaw)*e,v.z-cos(v.yaw)*e)-ground(v.x+sin(v.yaw)*e,v.z+cos(v.yaw)*e))/(2*e)
    f.body.position.set(v.x,v.y,v.z);f.body.rotation.set(Math.atan(g),v.yaw,0,'YXZ');poseCar(f.body,dt,{speed:v.v,steer:v.steer,brake:v.f&1,lights:v.f&2})
    if(show&&playing&&!lap.wait&&!(lap.mode==='race'&&!f.racing))touchCar(v,garage[f.car],null,-sin(v.yaw)*v.v,-cos(v.yaw)*v.v,.5)
  }
  if(link&&performance.now()>sendAt){sendAt=performance.now()+link.every;link.send(pack())}
}
setInterval(()=>{if(link&&document.hidden)link.send(pack())},1000)
async function enter(c){
  leave();const run=++joinRun;code=c;joining=true;drawRoom()
  try{
    const l=await connect(c,{state:heard,left:gone,lost(){if(run===joinRun){leave();$('roomNote').textContent='Connection lost. Join again with the same code.'}}})
    if(run!==joinRun){l.leave();return}
    link=l;joining=false;drawRoom()
  }catch(e){if(run!==joinRun)return;joining=false;code='';drawRoom();$('roomNote').textContent=e?.message==='signin'?'This Claude page only lets signed-in people the owner has invited join a room. With a public link you can still race the computer. To race friends, use the website version of the game.':'Could not connect. Check your internet, then try again.'}
}
function leave(){joinRun++;ready=false;if(link&&lap.mode==='race')endRace();link?.leave();link=null;joining=false;code='';for(const id of[...friends.keys()])gone(id);drawRoom()}

// ---- Racing --------------------------------------------------------------------------
const RIVALS=[['Meera',2,0xe9ecee],['Kabir',0,0x1b57c4],['Zoya',3,0xe85a12],['Dev',4,0xf2a900],['Tara',1,0x8d9499]],GRID=6
let bots=[],plan=null
// The quickest sensible speed along the road, as distance covered against time.
function makePlan(laps,skill){
  const n=road.n,grip=[0,8.5,11.5,14.5][skill],vmax=[0,43,53,64][skill],pull=[0,6,7.6,9.2][skill],v=new Float32Array(n)
  for(let i=0;i<n;i++){const a=road.pts[(i+n-3)%n],b=road.pts[(i+3)%n],turn=abs(angle(Math.atan2(a.tx,a.tz),Math.atan2(b.tx,b.tz)));v[i]=min(vmax,Math.sqrt(grip*6*road.step/max(turn,1e-4)))}
  for(let k=2*n;k>=0;k--){const i=k%n;v[i]=min(v[i],Math.sqrt(v[(i+1)%n]**2+2*10*road.step))}
  const count=laps*n+260,time=new Float32Array(count);let now=0,t=0
  for(let i=1;i<count;i++){const next=min(v[i%n],Math.sqrt(now*now+2*pull*(1-(now/(vmax*1.08))**2)*road.step));t+=road.step/max(1,(now+next)/2);now=next;time[i]=t}
  return time
}
function planAt(t){
  if(t<=0)return 0
  let lo=0,hi=plan.length-1;if(t>=plan[hi])return hi*road.step
  while(lo+1<hi){const m=(lo+hi)>>1;plan[m]<=t?lo=m:hi=m}
  return (lo+(t-plan[lo])/(plan[hi]-plan[lo]))*road.step
}
const gridSpot=i=>[-(9+Math.floor(i/2)*9+(i%2)*3.5),i%2?2.4:-2.4]
function clearBots(){for(const b of bots)scene.remove(b.mesh);bots=[]}
function endRace(){lap.mode=null;lap.wait=0;lap.shown=false;clearBots();$('results').hidden=true;for(const t of lanes)if(hypot(t.x-me.x,t.z-me.z)<60){t.kick=null;t.lag+=90}}
function beginLap(){endRace();Object.assign(lap,{mode:'lap',laps:1,time:0,wait:3.2,done:false,dnf:false,beep:4,wrong:0});place(-6);lap.dist=-6;play()}
function startRace(){raceId=max(Date.now(),raceId+1);if(link)link.send(pack());beginRace()}
function beginRace(){
  endRace();ready=false
  const humans=[myKey,...[...friends.values()].map(f=>f.key)].sort((a,b)=>(a*7+raceId)%9973-(b*7+raceId)%9973||a-b),n=rule.rivals?max(0,GRID-humans.length):0
  Object.assign(lap,{mode:'race',clock:0,laps:rule.laps,rivals:rule.rivals,time:0,wait:5.2,done:false,dnf:false,beep:6,wrong:0,t0:performance.now()+5200})
  if(n)plan=makePlan(rule.laps,rule.rivals)
  bots=RIVALS.slice(0,n).map(([name,car,color],i)=>{const[s0,side]=gridSpot(i),mesh=makeCar(car,color);scene.add(mesh);return{name,car,color,mesh,s0,grid:side,lane:[-2.9,1.5,0,-1.4,2.9][i],pace:1-i*.013,t:0,d:s0,v:0,finish:0,dodge:0,x:0,y:0,z:0,yaw:0,steer:0}})
  const[s0,side]=gridSpot(n+humans.indexOf(myKey));place(s0,side);lap.dist=s0;score.now=score.total=0;me.nitro=1;play();drawRoom()
}
function autoStart(){
  // When everyone in the room is ready, one player (lowest key) starts it for all.
  if(!link||!ready||!friends.size)return
  const all=[...friends.values()];if(all.every(f=>f.ready)&&all.every(f=>f.key>myKey))startRace()
}
function setReady(on){ready=on;drawRoom();if(link)link.send(pack());autoStart()}
function rivals(dt){
  if(lap.mode!=='race')return
  if(!lap.wait)lap.clock=link?max(0,(performance.now()-lap.t0)/1000):lap.clock+dt // keeps running after you finish
  for(const b of bots){
    if(!lap.wait){
      // Alone, rivals ease off or push a little to keep it close. Online they are the same for everyone.
      b.t=link?lap.clock*b.pace:b.t+dt*b.pace*(1+clamp((lap.dist-b.d)/500,-.07,.09)*(lap.done?0:1))
      const d=b.s0+planAt(b.t-.12-(b.lane+3)*.05);b.v=dt?max(0,(d-b.d)/dt):b.v;b.d=d
      if(!b.finish&&d>=lap.laps*road.length)b.finish=max(lap.clock,.01)
      const gap=lap.dist-b.d,side=nearRoad(me.x,me.z).side,want=gap>0&&gap<20&&abs(side-(b.lane+b.dodge))<2.3?(side>0?-3:3)-b.lane:0;b.dodge+=clamp(want-b.dodge,-3.2*dt,3.2*dt)
    }
    const off=clamp(mix(b.grid,b.lane+b.dodge+sin(b.d/83+b.lane)*.35,smooth(5,130,b.d-b.s0)),-3.9,3.9),p=roadPoint(b.d,off,tmp),turn=clamp(angle(b.yaw||p.yaw,p.yaw)/max(dt,.008)*.12,-.35,.35)
    b.steer+=(turn-b.steer)*min(1,dt*8);b.x=p.x;b.z=p.z;b.y=p.y+.02;b.yaw=p.yaw
    const e=1.4,g=(ground(b.x-sin(b.yaw)*e,b.z-cos(b.yaw)*e)-ground(b.x+sin(b.yaw)*e,b.z+cos(b.yaw)*e))/(2*e)
    b.mesh.position.set(b.x,b.y,b.z);b.mesh.rotation.set(Math.atan(g),b.yaw,0,'YXZ');poseCar(b.mesh,dt,{speed:b.v,steer:b.steer,lean:b.steer*.15,lights:mood.night>0})
    if(playing&&!lap.wait)touchCar(b,garage[b.car],null,-sin(b.yaw)*b.v,-cos(b.yaw)*b.v,1)
  }
}
// Everyone in this race, leader first.
function standings(){
  return [{name:nick||'You',d:lap.dist,finish:lap.done&&!lap.dnf?lap.time:0,out:lap.dnf,me:true,color:hex(paint??spec.color)},
    ...[...friends.values()].filter(f=>f.racing).map(f=>({name:f.name,d:f.dist,finish:f.finish,out:f.out,color:nameColor(f),v:f.view?.v})),
    ...bots.map(b=>({name:b.name,d:b.d,finish:b.finish,color:hex(b.color),v:b.v}))]
    .sort((a,b)=>(a.finish||1e9)-(b.finish||1e9)||(a.out?1:0)-(b.out?1:0)||b.d-a.d)
}
function slipstream(dt){
  let pull=0
  if(lap.mode==='race'&&me.speed>20)for(const o of[...bots,...[...friends.values()].filter(f=>f.racing&&f.view).map(f=>f.view)]){const dx=o.x-me.x,dz=o.z-me.z,a=-dx*sin(me.yaw)-dz*cos(me.yaw),b=abs(dx*cos(me.yaw)-dz*sin(me.yaw));if(a>4&&a<24&&b<1.7)pull=1}
  me.draft+=(pull-me.draft)*min(1,dt*2.2)
}
function lapStep(dt){
  const q=nearRoad(me.x,me.z),p=road.pts[q.i];let d=0
  if(q.d<60){d=q.s-lap.last;if(d>road.length/2)d-=road.length;if(d<-road.length/2)d+=road.length;lap.last=q.s}
  if(!lap.mode)return
  const online=link&&lap.mode==='race'
  if(lap.wait>0){lap.wait=online?max(0,(lap.t0-performance.now())/1000):max(0,lap.wait-dt);const n=Math.ceil(lap.wait);if(n<lap.beep&&n<=3){lap.beep=n;audio.beep(n?520:980,n?.12:.4)}if(!lap.wait)notice('Go!');return}
  if(lap.done)return
  const before=Math.floor(max(0,lap.dist)/road.length)
  lap.time=online?(performance.now()-lap.t0)/1000:lap.time+dt;if(abs(d)<60)lap.dist+=d
  lap.wrong=me.vx*p.tx+me.vz*p.tz<-3&&me.speed>3?lap.wrong+dt:0
  const now=Math.floor(max(0,lap.dist)/road.length);if(lap.laps>1&&now>before&&now<lap.laps)notice(now===lap.laps-1?'Final lap':'Lap '+(now+1)+' of '+lap.laps)
  if(lap.mode==='race'){
    // The race closes 90 seconds after the winner
    const first=min(...standings().map(r=>r.me||!r.finish?1e9:r.finish));if(lap.time>first+90){lap.done=lap.dnf=true;notice('Race over');setTimeout(showResults,900);return}
  }
  if(lap.dist>=lap.laps*road.length){
    lap.done=true;audio.beep(1200,.5)
    if(lap.mode==='race'){const i=standings().findIndex(r=>r.me);notice(i?'You finished '+nth(i+1):'You won the race!');setTimeout(showResults,2200);return}
    const best=store.get('best',null)
    if(best===null||lap.time<best){store.set('best',lap.time);notice('New best lap: '+clockText(lap.time))}else notice('Lap done: '+clockText(lap.time))
    setTimeout(()=>{if(lap.mode==='lap'&&lap.done)lap.mode=null},6000)
  }
}
const nth=n=>n+(['th','st','nd','rd'][n%100>10&&n%100<14?0:n%10]||'th')
function showResults(){if(lap.mode!=='race'||!lap.done)return;lap.shown=true;keys.clear();drawResults()}
function drawResults(){
  const list=standings(),win=list.find(r=>r.finish)?.finish,i=list.findIndex(r=>r.me)
  $('results').hidden=false;$('place').textContent=lap.dnf?'Out of time':i?'You finished '+nth(i+1):'You won!'
  $('table').replaceChildren(...list.map((r,k)=>{const li=document.createElement('li'),a=document.createElement('b'),n=document.createElement('span'),t=document.createElement('em');a.textContent=k+1;n.textContent=r.name+(r.me&&nick?' (you)':'');t.textContent=r.finish?(r.finish===win?clockText(r.finish):'+'+(r.finish-win).toFixed(2)+' s'):r.out?'Did not finish':'Still racing';li.style.setProperty('--c',r.color);if(r.me)li.className='me';li.append(a,n,t);return li}))
  const set=[...friends.values()].filter(f=>f.ready).length+(ready?1:0);$('again').textContent=link&&friends.size?(ready?'Waiting: '+set+' of '+(friends.size+1)+' ready':'Ready for a rematch'):'Race again'
}
const clockText=t=>Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0')

// ---- Camera -------------------------------------------------------------------------
const cam={mode:0,snap:true,shake:0,yaw:0,look:new T.Vector3(),orbit:.6};const views=['Chase','Far','Bonnet']
function camera3(dt){
  const v=abs(me.speed)
  if(!playing){
    cam.orbit+=dt*.09;const wide=innerWidth>820,r=wide?6.1:8.2,a=me.yaw+2.55+sin(cam.orbit)*.38,h=me.y+1.35
    camera.position.set(me.x+sin(a)*r,max(h,ground(me.x+sin(a)*r,me.z+cos(a)*r)+.7),me.z+cos(a)*r);camera.lookAt(me.x,me.y+.72,me.z);camera.fov=42
    if(wide)camera.setViewOffset(innerWidth,innerHeight,-min(210,innerWidth*.16),0,innerWidth,innerHeight);else camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*.24,innerWidth,innerHeight)
    camera.updateProjectionMatrix();cam.snap=true;return
  }
  if(camera.view)camera.clearViewOffset()
  const back=keys.has('KeyB'),travel=v>3?Math.atan2(-me.vx,-me.vz):me.yaw,aim=me.yaw+(me.speed>3?clamp(angle(me.yaw,travel),-.6,.6)*.55:0)
  cam.yaw=cam.snap?aim:cam.yaw+angle(cam.yaw,aim)*(1-Math.exp(-dt*6.5));cam.shake*=Math.exp(-dt*6)
  if(cam.mode===2){
    const s=sin(me.yaw),c=cos(me.yaw),d=back?PI:0;camera.position.set(me.x-s*.35,me.y+spec.H*.82+.12,me.z-c*.35);camera.rotation.set(me.pitch,me.yaw+d,me.roll+me.lean*.4,'YXZ')
  }else{
    const far=cam.mode===1,r=((far?9.4:5.9)+v*.018)*(camera.aspect<.8?1.45:1),h=(far?3.4:1.95)+(spec.H-1.2)*.5,y=cam.yaw+(back?PI:0),x=me.x+sin(y)*r,z=me.z+cos(y)*r
    const Y=max(me.y+h,ground(x,z)+.8);camera.position.set(x,cam.snap?Y:mix(camera.position.y,Y,1-Math.exp(-dt*11)),z)
    cam.look.set(me.x-sin(y)*3.2,me.y+1.05,me.z-cos(y)*3.2);camera.lookAt(cam.look)
  }
  camera.position.y+=(Math.random()-.5)*cam.shake*.35
  const f=60+clamp(v/80,0,1)*14+(me.boost?7:0);camera.fov=cam.snap?f:mix(camera.fov,f,1-Math.exp(-dt*5));camera.updateProjectionMatrix();cam.snap=false
}

// ---- Screens --------------------------------------------------------------------------
let playing=false,noticeTimer
function notice(t){const n=$('notice');n.textContent=t;n.classList.add('up');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.classList.remove('up'),2400)}
function play(){playing=true;audio.start();document.body.className='driving';$('map').hidden=true;document.activeElement?.blur()}
function menu(){playing=false;keys.clear();document.body.className='menu';$('drive').textContent=lap.mode==='race'?'Back to the race':'Free drive';$('results').hidden=true;$('map').hidden=true;drawRoom()}
function showCar(){
  $('carName').textContent=spec.name;$('carKind').textContent=spec.kind
  $('stats').replaceChildren(...[['Top speed',spec.top/355,spec.top+' km/h'],['Pull',spec.power/14.6,''],['Grip',spec.grip/1.18,spec.offroad?'Best off road':'']].map(([n,v,t])=>{const r=document.createElement('div'),b=document.createElement('i'),s=document.createElement('span'),m=document.createElement('em');s.textContent=n;b.style.setProperty('--v',v*100+'%');m.textContent=t;r.append(s,b,m);return r}))
  document.querySelectorAll('#paints button').forEach((b,i)=>b.setAttribute('aria-pressed',paints[i]===(paint??spec.color)))
}
const hex=n=>'#'+n.toString(16).padStart(6,'0'),nameColor=f=>hex(f.paint===0x1a1c20||f.paint===0x0e1b33?0xf3efe4:f.paint&0xffffff)
function drawRoom(){
  const on=!!link;$('lobby').hidden=on||joining;$('room').hidden=!on&&!joining;$('code').textContent=code;$('roomNote').textContent=joining?'Connecting…':on?(friends.size?'':(window.claude?.use?'Only friends you invited to this Claude page can join, not people using a public link. ':'')+'Send friends this code. The race starts when everyone is ready.'):''
  $('race1').hidden=on;$('raceAll').hidden=$('ready').hidden=!on;$('ready').textContent=ready?'Ready ✓':"I'm ready";$('ready').setAttribute('aria-pressed',ready);$('crew').replaceChildren(...[...friends.values()].map(f=>{const b=document.createElement('button'),n=document.createElement('b'),g=document.createElement('span');n.textContent=f.name;g.textContent=(f.ready?'Ready ✓':'Not ready')+' · '+garage[f.car].name;b.style.setProperty('--c',nameColor(f));b.append(n,g);b.onclick=()=>{if(!f.view)return;const q=nearRoad(f.view.x,f.view.z);endRace();place(q.s-16);play()};return b}))
  $('friendsTitle').textContent=on?'In the room: '+(friends.size+1):'Race your friends'
}
function drawRules(){
  const group=(id,key,names,from)=>$(id).replaceChildren(...names.map((n,i)=>{const b=document.createElement('button');b.textContent=n;b.setAttribute('aria-pressed',rule[key]===i+from);b.onclick=()=>{rule[key]=i+from;rule.v=Date.now();store.set(key,i+from);drawRules()};return b}))
  group('laps','laps',['1 lap','2 laps','3 laps'],1);group('rivals','rivals',['No rivals','Easy','Medium','Hard'],0)
}
drawRules()
$('weather').replaceChildren(...skies.map((s,i)=>{const b=document.createElement('button');b.textContent=s.name;b.onclick=()=>setWeather(i);return b}))
$('paints').replaceChildren(...paints.map(p=>{const b=document.createElement('button');b.style.background=hex(p);b.ariaLabel='Paint '+hex(p);b.onclick=()=>chooseCar(carIndex,p);return b}))
$('prev').onclick=()=>chooseCar(carIndex-1);$('next').onclick=()=>chooseCar(carIndex+1)
$('race1').onclick=startRace;$('drive').onclick=()=>{if(lap.done)endRace();play()};$('lap').onclick=beginLap
$('again').onclick=()=>{if(link&&friends.size)setReady(!ready);else startRace()};$('toMenu').onclick=()=>{endRace();menu()};$('look').onclick=()=>{endRace();play()}
$('create').onclick=()=>{rule.v=Date.now();enter(newCode())};$('join').onclick=()=>{const c=cleanCode($('joinCode').value);c.length===5?(rule.v=0,enter(c).then(()=>setTimeout(()=>{if(link&&code===c&&!friends.size)$('roomNote').textContent='Connected, but nobody else is in room '+c+' yet. Check the code, and that you both opened the game from the same link.'},7000))):$('roomNote').textContent='Enter the 5-character code.'}
$('leave').onclick=leave;$('raceAll').onclick=startRace;$('ready').onclick=()=>setReady(!ready)
$('copy').onclick=async()=>{const self=!window.claude?.use,t=self?location.origin+location.pathname+'#room-'+code.toLowerCase():code;try{await navigator.clipboard.writeText(t);$('copy').textContent='Copied'}catch{$('copy').textContent=code}setTimeout(()=>$('copy').textContent=self?'Copy invite link':'Copy code',1600)}
if(!window.claude?.use)$('copy').textContent='Copy invite link'
$('name').value=nick;$('name').oninput=e=>{nick=cleanName(e.target.value);store.set('name',nick)}
$('joinCode').onkeydown=e=>{if(e.key==='Enter')$('join').click()}
$('menuBtn').onclick=menu;$('mapBtn').onclick=()=>toggleMap();$('closeMap').onclick=()=>toggleMap()
const typing=e=>/INPUT/.test(e.target.tagName)
addEventListener('keydown',e=>{
  if(!$('results').hidden){if(e.code==='Escape')$('toMenu').click();else if(e.code==='Enter'&&e.target.tagName!=='BUTTON')$('again').click();return}
  if(typing(e)||e.ctrlKey||e.metaKey||e.altKey)return
  if(!playing){if(e.code==='Escape')play();else if(e.code==='ArrowLeft')chooseCar(carIndex-1);else if(e.code==='ArrowRight')chooseCar(carIndex+1);return}
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()
  if(e.repeat)return;keys.add(e.code)
  if(e.code==='Escape')$('map').hidden?menu():toggleMap()
  else if(e.code==='KeyC'){cam.mode=(cam.mode+1)%3;cam.snap=true;notice(views[cam.mode]+' camera')}
  else if(e.code==='KeyR')recover();else if(e.code==='KeyM')toggleMap()
  else if(e.code==='KeyL'){lights=!me.lights}else if(e.code==='KeyH')audio.horn()
})
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear())
let lights=null
// Touch controls
document.querySelectorAll('[data-pad]').forEach(b=>{const[k,v]=b.dataset.pad.split(':'),set=on=>{pad[k]=on?+v:0;b.classList.toggle('on',on)};b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);set(true)};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>set(false)})
$('camBtn').onclick=()=>{cam.mode=(cam.mode+1)%3;cam.snap=true};$('fixBtn').onclick=recover
if(touch)document.documentElement.classList.add('touch')

// ---- Maps -----------------------------------------------------------------------------
const chart=document.createElement('canvas'),CH=1000,K=CH/2400;chart.width=chart.height=CH
{
  const a=chart.getContext('2d'),X=v=>(v+1200)*K,im=a.createImageData(CH/4,CH/4),small=document.createElement('canvas');small.width=small.height=CH/4
  for(let y=0;y<CH/4;y++)for(let x=0;x<CH/4;x++){const wx=x*4/K-1200,wz=y*4/K-1200,h=ground(wx,wz),l=ground(wx-14,wz-14),s=clamp((h-l)*.045,-.35,.35),c=h<.2?[34,120,130]:[mix(58,150,clamp(h/200,0,1))+s*150,mix(118,160,clamp(h/200,0,1))+s*150,mix(62,104,clamp(h/200,0,1))+s*110];im.data.set([...c,255],(y*CH/4+x)*4)}
  small.getContext('2d').putImageData(im,0,0);a.imageSmoothingEnabled=true;a.drawImage(small,0,0,CH,CH)
  for(const[w,c]of[[11,'#3a2417'],[7,'#fff1cc']]){a.lineWidth=w;a.strokeStyle=c;a.lineJoin='round';a.beginPath();for(const p of road.pts)a.lineTo(X(p.x),X(p.z));a.closePath();a.stroke()}
}
const mini=$('mini'),mctx=mini.getContext('2d'),big=$('chart'),bctx=big.getContext('2d')
function arrow(a,x,y,yaw,c,r){a.save();a.translate(x,y);a.rotate(-yaw);a.beginPath();a.moveTo(0,-r*1.3);a.lineTo(r*.85,r);a.lineTo(0,r*.5);a.lineTo(-r*.85,r);a.closePath();a.fillStyle=c;a.strokeStyle='#1b120c';a.lineWidth=r*.28;a.stroke();a.fill();a.restore()}
function drawMini(){
  const w=mini.width,z=1.9;mctx.save();mctx.fillStyle='#2c6b4d';mctx.fillRect(0,0,w,w);mctx.translate(w/2,w/2);mctx.rotate(me.yaw);mctx.scale(z,z);mctx.translate(-(me.x+1200)*K,-(me.z+1200)*K);mctx.drawImage(chart,0,0)
  for(const f of friends.values())if(f.view)arrow(mctx,(f.view.x+1200)*K,(f.view.z+1200)*K,f.view.yaw,nameColor(f),5)
  for(const b of bots)arrow(mctx,(b.x+1200)*K,(b.z+1200)*K,b.yaw,hex(b.color),4.5)
  mctx.restore();arrow(mctx,w/2,w/2,0,'#ffc21a',11)
}
function drawBig(){
  bctx.drawImage(chart,0,0);bctx.font='600 26px Mukta,sans-serif';bctx.textAlign='center'
  for(const[n,x,z]of[['Lakeside town',TOWN.x+190,TOWN.z-20],['Moti Lake',LAKE.x,LAKE.z],['Tea hills',-720,-110],['Start',road.pts[0].x-90,road.pts[0].z+30]]){bctx.lineWidth=6;bctx.strokeStyle='#10261ccc';bctx.strokeText(n,(x+1200)*K,(z+1200)*K);bctx.fillStyle='#fff6df';bctx.fillText(n,(x+1200)*K,(z+1200)*K)}
  for(const f of friends.values())if(f.view)arrow(bctx,(f.view.x+1200)*K,(f.view.z+1200)*K,f.view.yaw,nameColor(f),12)
  arrow(bctx,(me.x+1200)*K,(me.z+1200)*K,me.yaw,'#ffc21a',14)
}
function toggleMap(){$('map').hidden=!$('map').hidden;if(!$('map').hidden)drawBig()}
big.onclick=e=>{const b=big.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*2400-1200,z=(e.clientY-b.top)/b.height*2400-1200;let best=1e9,at=0;road.pts.forEach((p,i)=>{const d=hypot(p.x-x,p.z-z);if(d<best){best=d;at=i}});if(best<120){endRace();place(at*road.step);$('map').hidden=true}else notice('Pick a spot on the road')}

// ---- HUD -----------------------------------------------------------------------------------
const v3=new T.Vector3(),set=(id,t)=>{const e=$(id);if(e.textContent!==t)e.textContent=t}
function hud(){
  for(const f of friends.values()){
    const v=f.view;if(!playing||!v||!(v.f&8)){f.tag.hidden=true;continue}
    v3.set(v.x,v.y+garage[f.car].H+.75,v.z).project(camera);const behind=v3.z>1;let x=behind?-v3.x:v3.x,y=behind?-.6:v3.y;if(behind)x=x<0?-1:1
    f.tag.hidden=false;f.tag.style.setProperty('--c',nameColor(f));f.tag.lastChild.textContent=Math.round(hypot(v.x-me.x,v.z-me.z))+' m'
    f.tag.style.transform=`translate(-50%,-100%) translate(${((clamp(x,-.9,.9)*.5+.5)*innerWidth).toFixed(1)}px,${((.5-clamp(y,-.6,.8)*.5)*innerHeight).toFixed(1)}px)`
  }
  if(!playing)return
  set('speed',String(Math.round(abs(me.speed)*3.6)));set('gear',me.speed<-.5?'R':abs(me.speed)<.5?'N':String(me.gear));$('nitro').style.setProperty('--v',me.nitro*100+'%')
  const drifting=score.now>20;$('drift').hidden=!drifting;if(drifting){set('driftNow',Math.round(score.now).toLocaleString('en-IN'));set('driftMult','×'+score.mult)}
  set('total','Drift score '+score.total.toLocaleString('en-IN'))
  const mode=lap.mode;$('race').hidden=!mode||lap.shown;$('board').hidden=mode!=='race'||lap.shown;$('lights').hidden=!mode||!(lap.wait||lap.time<1.1)||lap.wait>3.05
  $('wrong').hidden=!(mode&&!lap.done&&lap.wrong>1.2);$('draft').hidden=me.draft<.4
  if(!mode)return
  const n=Math.ceil(lap.wait);if(!$('lights').hidden)[...$('lights').children].forEach((c,i)=>{c.className=lap.wait?(i<=3-n?'red':''):'green'})
  set('raceTime',clockText(lap.wait?0:lap.time));const best=store.get('best',null)
  if(mode==='race'){
    if(frames%6)return
    const all=standings(),i=all.findIndex(r=>r.me),mine=all[i]
    set('raceInfo',nth(i+1)+' of '+all.length+'  ·  Lap '+clamp(Math.floor(max(0,lap.dist)/road.length)+1,1,lap.laps)+' of '+lap.laps);set('pos',String(i+1));set('posOf',nth(i+1).slice(String(i+1).length))
    const board=$('list');while(board.children.length<all.length){const li=document.createElement('li');li.append(document.createElement('span'),document.createElement('em'));board.append(li)}while(board.children.length>all.length)board.lastChild.remove()
    all.forEach((r,k)=>{const li=board.children[k],gap=r.d-mine.d;li.style.setProperty('--c',r.color);li.className=r.me?'me':'';const t=r.me?'':r.finish?'Finished':r.out?'Out':(gap>0?'+':'−')+Math.round(abs(gap))+' m';if(li.firstChild.textContent!==r.name)li.firstChild.textContent=r.name;if(li.lastChild.textContent!==t)li.lastChild.textContent=t})
    if(lap.shown)drawResults()
  }else set('raceInfo',clamp(Math.round(lap.dist/road.length*100),0,100)+'% of the lap'+(best?'\nBest '+clockText(best):''))
}

// ---- Loop ----------------------------------------------------------------------------------
let last=0,clock=0,acc=0,slow=0,frames=0
function step(dt){
  clock+=dt
  if(playing){
    const i=lap.wait||lap.shown?{turn:0,gas:0,brake:lap.shown&&me.speed>1?1:0,hand:0,nitro:0}:input();acc=min(acc+dt,.1)
    while(acc>=1/120){drive(1/120,i);acc-=1/120}
    const v=abs(me.speed),gears=[0,13,23,35,49,64,200];while(me.gear<6&&v>gears[me.gear])me.gear++;while(me.gear>1&&v<gears[me.gear-1]*.86)me.gear--
    const want=clamp((v-gears[me.gear-1]*.7)/(min(gears[me.gear],98)-gears[me.gear-1]*.7),.12,1);me.rpm+=((lap.wait&&keys.has('KeyW')?.6:want)-me.rpm)*min(1,dt*9)
    lapStep(dt)
  }
  me.lights=lights??mood.night>0;me.horn=keys.has('KeyH')
  const skid=playing?effects(dt):false
  traffic(playing?dt:0);rivals(playing||link?dt:0);slipstream(dt);friendsStep(dt)
  const e=spec.L*.3,s=sin(me.yaw),c=cos(me.yaw),w=spec.W*.45
  if(!me.air){const p=Math.atan((ground(me.x-s*e,me.z-c*e)-ground(me.x+s*e,me.z+c*e))/(2*e)),r=Math.atan((ground(me.x+c*w,me.z-s*w)-ground(me.x-c*w,me.z+s*w))/(2*w)),k=min(1,dt*14||1);me.pitch+=(p-me.pitch)*k;me.roll+=(r-me.roll)*k}
  body.position.set(me.x,me.y,me.z);body.rotation.set(me.pitch,me.yaw,me.roll,'YXZ');body.visible=!(playing&&cam.mode===2)
  poseCar(body,playing?dt:0,{speed:me.speed,steer:playing?me.steer:.32,lean:me.lean,pitch:me.dive,brake:me.brake&&playing,lights:me.lights})
  camera3(dt)
  sun.target.position.set(Math.round(me.x-s*22),me.y,Math.round(me.z-c*22));sun.position.copy(sun.target.position).addScaledVector(sunDir,220)
  beam.intensity=me.lights?(mood.night===1?900:260):0;beam.position.set(me.x-s*1.9,me.y+.85,me.z-c*1.9);beam.target.position.set(me.x-s*24,me.y+me.pitch*24-.6,me.z-c*24)
  dome.position.set(camera.position.x,0,camera.position.z);dome.material.uniforms.t.value=clock
  world.update(camera,dt)
  if(rain.visible){const cx=camera.position.x,cy=camera.position.y,cz=camera.position.z,vx=playing?me.vx*.022:0,vz=playing?me.vz*.022:0;for(let i=0;i<drops;i++){const q=rainSeed[i],x=((q[0]-cx)%50+50)%50-25+cx,z=((q[2]-cz)%50+50)%50-25+cz,y=cy-10+((q[1]-clock*21-cy)%24+24)%24;rainPos.set([x,y,z,x-vx,y+.62,z-vz],i*6)}rain.geometry.attributes.position.needsUpdate=true}
  for(let i=0;i<PUFFS;i++){const q=puff.v[i];if(q.life>0){q.life-=dt*.95;puff.p[i*3]+=q.x*dt;puff.p[i*3+1]+=q.y*dt;puff.p[i*3+2]+=q.z*dt}puff.a[i*2]=max(0,q.life)*q.fade;puff.a[i*2+1]=q.s*(1.9-q.life)}
  for(const a of['position','a','color'])smokeGeo.attributes[a].needsUpdate=true
  audio.update({playing,rpm:me.rpm,gas:me.gas||me.boost,skid:skid?abs(me.slip)/8+.2:0,speed:abs(me.speed),rain:mood.rain,nitro:me.boost,small:carIndex===7||carIndex===4})
  hud();if(playing&&frames++%3===0)drawMini()
}
function frame(now){
  requestAnimationFrame(frame);const raw=(now-last)/1000;last=now;if(document.hidden)return
  step(clamp(raw,0,.08));renderer.render(scene,camera)
  // Lower the resolution a little if the device cannot keep up
  if(playing&&raw<.2){slow+=(raw>1/42?1:raw<1/56?-.4:0);if(slow>90&&scale>.55){scale-=.12;slow=0;resize()}slow=max(-60,slow)}
}
chooseCar(carIndex,paint);place(0);setWeather(clamp(store.get('weather',0)|0,0,3));drawRoom()
document.body.className='menu';$('loading').remove()
requestAnimationFrame(t=>{last=t;frame(t)})
const invite=location.hash.match(/^#room-([a-z0-9]{5})$/i);if(invite&&!window.claude?.use)enter(cleanCode(invite[1]))
window.ghat={rule,standings,startRace,setReady,get bots(){return bots},me,lap,friends,step,setWeather,place,play,menu,enter,leave,render:()=>renderer.render(scene,camera),chooseCar,camera,scene,keys,lanes,cam,road,renderer,get link(){return link},get code(){return code}}
