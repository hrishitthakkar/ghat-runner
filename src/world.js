// The valley: terrain, the ghat road, lake, tea terraces, trees and town.
// Units are metres. Everything is generated from code, so there are no model files.
import * as T from 'three'

export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
export const mix=(a,b,t)=>a+(b-a)*t
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
export function random(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const hash=(x,z)=>{let h=Math.imul(x,374761393)+Math.imul(z,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296}
function noise(x,z){
  const X=Math.floor(x),Z=Math.floor(z),u=smooth(0,1,x-X),v=smooth(0,1,z-Z)
  return mix(mix(hash(X,Z),hash(X+1,Z),u),mix(hash(X,Z+1),hash(X+1,Z+1),u),v)*2-1
}
const fbm=(x,z,n=4)=>{let s=0,a=.5;for(let i=0;i<n;i++){s+=a*noise(x,z);x=x*2.03+17;z=z*2.03-9;a*=.5}return s}

export const LAKE={x:200,z:-60,r:360},TOWN={x:720,z:60},HALF=1700
function natural(x,z){
  const r=Math.hypot(x,z)
  let h=20+smooth(150,-800,x)*78+fbm(x/330,z/330)*62+fbm(x/90,z/90,2)*7
  h+=smooth(1060,1650,r)*(190+fbm(x/260+40,z/260)*230)
  h=mix(h,14+fbm(x/120,z/120,2)*4,smooth(330,120,Math.hypot(x-TOWN.x,z-TOWN.z)))
  return mix(-16,h,smooth(LAKE.r*.72,LAKE.r*1.25,Math.hypot((x-LAKE.x)*.92,z-LAKE.z)+fbm(x/110,z/110,2)*55))
}

// ---- Road: a closed loop, sampled every few metres ------------------------
const CONTROL=[[720,60],[725,-300],[570,-610],[190,-770],[-190,-640],[-510,-720],[-770,-550],[-560,-390],[-830,-250],
  [-590,-110],[-860,50],[-640,190],[-770,420],[-430,530],[-120,430],[190,490],[470,640],[700,410]]
export const ROAD_HALF=5
function makeRoad(){
  const curve=new T.CatmullRomCurve3(CONTROL.map(([x,z])=>new T.Vector3(x,0,z)),true,'centripetal')
  curve.arcLengthDivisions=3000
  const n=Math.round(curve.getLength()/4),step=curve.getLength()/n
  const pts=curve.getSpacedPoints(n).slice(0,n).map(p=>({x:p.x,z:p.z,y:0}))
  let y=pts.map(p=>Math.max(natural(p.x,p.z),7))
  for(let pass=0;pass<3;pass++){
    const w=26
    y=y.map((_,i)=>{let s=0,k=0;for(let j=-w;j<=w;j++){const g=1-Math.abs(j)/(w+1);s+=g*y[(i+j+n)%n];k+=g}return s/k})
  }
  pts.forEach((p,i)=>{
    const a=pts[(i+n-1)%n],b=pts[(i+1)%n],l=Math.hypot(b.x-a.x,b.z-a.z)
    p.y=y[i];p.tx=(b.x-a.x)/l;p.tz=(b.z-a.z)/l
  })
  return {pts,n,step,length:n*step}
}
export const road=makeRoad()
const CELL=32,cells=new Map(),key=(a,b)=>a*4096+b
road.pts.forEach((p,i)=>{
  const r=3
  for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){
    const k=key(Math.floor(p.x/CELL)+a+2048,Math.floor(p.z/CELL)+b)
    let list=cells.get(k);if(!list)cells.set(k,list=[]);list.push(i)
  }
})
const near={d:1e9,y:0,s:0,side:0,i:0}
export function nearRoad(x,z){
  const list=cells.get(key(Math.floor(x/CELL)+2048,Math.floor(z/CELL)))
  near.d=1e9
  if(!list)return near
  let best=1e12,at=0,sum=0,total=0
  for(const i of list){
    const p=road.pts[i],d=(p.x-x)**2+(p.z-z)**2
    if(d<best){best=d;at=i}
    const w=1/(d*d+60);sum+=w*p.y;total+=w
  }
  const p=road.pts[at],along=(x-p.x)*p.tx+(z-p.z)*p.tz,q=road.pts[(at+(along>0?1:road.n-1))%road.n]
  near.i=at;near.side=(x-p.x)*-p.tz+(z-p.z)*p.tx;near.d=Math.abs(near.side)
  if(Math.abs(along)>road.step)near.d=Math.sqrt(best)
  near.s=at*road.step+along
  const exact=mix(p.y,q.y,clamp(Math.abs(along)/road.step,0,1))
  near.y=mix(exact,sum/total,smooth(6,30,near.d))
  return near
}
// Terrain height without the paved surface.
function land(x,z){
  const q=nearRoad(x,z),h=natural(x,z)
  if(q.d>90)return h
  return mix(q.y,h,smooth(13,88,q.d))-.32*smooth(10,7.4,q.d)
}
export function ground(x,z){
  const q=nearRoad(x,z)
  return q.d<7.4?q.y+.02:land(x,z)
}
export const surface=(x,z)=>{const q=nearRoad(x,z);return q.d<ROAD_HALF+.3?'road':q.d<8?'dirt':'grass'}
export function roadPoint(s,offset=0,out={}){
  s=(s%road.length+road.length)%road.length
  const f=s/road.step,i=Math.floor(f)%road.n,t=f-Math.floor(f),a=road.pts[i],b=road.pts[(i+1)%road.n]
  const tx=mix(a.tx,b.tx,t),tz=mix(a.tz,b.tz,t)
  out.x=mix(a.x,b.x,t)-tz*offset;out.z=mix(a.z,b.z,t)+tx*offset;out.y=mix(a.y,b.y,t)
  out.yaw=Math.atan2(-tx,-tz)
  return out
}

// ---- Colliders --------------------------------------------------------------
const SOLID=16,solids=new Map()
function addSolid(o,r){
  for(let a=Math.floor((o.x-r)/SOLID);a<=Math.floor((o.x+r)/SOLID);a++)for(let b=Math.floor((o.z-r)/SOLID);b<=Math.floor((o.z+r)/SOLID);b++){
    const k=key(a+2048,b);let list=solids.get(k);if(!list)solids.set(k,list=[]);list.push(o)
  }
}
// Deepest contact between a circle and the scenery, or null.
export function hitScenery(x,z,r){
  let best=null,depth=0
  for(const o of solids.get(key(Math.floor(x/SOLID)+2048,Math.floor(z/SOLID)))||[]){
    if(o.r){
      const dx=x-o.x,dz=z-o.z,d=Math.hypot(dx,dz),p=r+o.r-d
      if(p>depth){depth=p;best={nx:dx/(d||1),nz:dz/(d||1),depth:p,soft:o.soft}}
    }else{
      const dx=x-o.x,dz=z-o.z,u=dx*o.c-dz*o.s,v=dx*o.s+dz*o.c
      const a=clamp(u,-o.w,o.w),b=clamp(v,-o.l,o.l);let nu=u-a,nv=v-b,d=Math.hypot(nu,nv),p=r-d
      if(d<1e-4){p=r+Math.min(o.w-Math.abs(u),o.l-Math.abs(v));if(o.w-Math.abs(u)<o.l-Math.abs(v)){nu=Math.sign(u)||1;nv=0}else{nu=0;nv=Math.sign(v)||1};d=1}
      if(p>depth){depth=p;nu/=d;nv/=d;best={nx:nu*o.c+nv*o.s,nz:-nu*o.s+nv*o.c,depth:p}}
    }
  }
  return best
}

// ---- Geometry helpers ---------------------------------------------------------
// Merge coloured parts into one mesh. A part is [geometry, colour, matrix].
export function bake(parts){
  let count=0
  const flat=parts.map(([g,c,m])=>{let q=g.index?g.toNonIndexed():g.clone();if(m)q.applyMatrix4(m);count+=q.attributes.position.count;return[q,new T.Color(c)]})
  const P=new Float32Array(count*3),N=new Float32Array(count*3),C=new Float32Array(count*3);let o=0
  for(const[g,c]of flat){
    P.set(g.attributes.position.array,o);N.set(g.attributes.normal.array,o)
    for(let i=0;i<g.attributes.position.count;i++)c.toArray(C,o+i*3)
    o+=g.attributes.position.count*3
  }
  const out=new T.BufferGeometry()
  out.setAttribute('position',new T.BufferAttribute(P,3));out.setAttribute('normal',new T.BufferAttribute(N,3));out.setAttribute('color',new T.BufferAttribute(C,3))
  return out
}
export function at(x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx){
  return new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')),new T.Vector3(sx,sy,sz))
}
const box=(w,h,l)=>new T.BoxGeometry(w,h,l)
function lumpy(r,detail,seed,flat=.8){
  const g=new T.IcosahedronGeometry(r,detail),p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=1+.22*noise(x*1.7/r+seed,y*1.7/r+z*2.3/r)
    p.setXYZ(i,x*k,y*k*flat,z*k)
  }
  g.computeVertexNormals();return g
}
function canvas(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}

export function buildWorld(scene){
  const rng=random(41),uniforms={wet:{value:0}},night=[]
  // Terrain
  const S=300,size=HALF*2,g=new T.PlaneGeometry(size,size,S,S);g.rotateX(-Math.PI/2)
  const p=g.attributes.position,color=new Float32Array(p.count*3),tea=new Float32Array(p.count),c=new T.Color(),d=new T.Color()
  for(let i=0;i<p.count;i++)p.setY(i,land(p.getX(i),p.getZ(i)))
  g.computeVertexNormals()
  const teaAt=(x,z,h,slope)=>smooth(.02,.2,fbm(x/260+7,z/260))*smooth(16,30,h)*smooth(230,170,h)*smooth(.62,.8,slope)*smooth(16,24,nearRoad(x,z).d)*smooth(260,340,Math.hypot(x-TOWN.x,z-TOWN.z))
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),slope=g.attributes.normal.getY(i),n=fbm(x/60,z/60,3)
    c.set(0x5f8b2e).lerp(d.set(0x9aa63f),clamp(.45+n,0,1)).lerp(d.set(0x2f5f2c),smooth(60,190,y)*.8)
    tea[i]=teaAt(x,z,y,slope);c.lerp(d.set(0x4f9a35),tea[i]*.7)
    c.lerp(d.set(0x94603d),smooth(.8,.62,slope)*.8).lerp(d.set(0x6d6a60),smooth(.64,.5,slope))
    c.lerp(d.set(0xb06a3c),smooth(15,8,nearRoad(x,z).d)*.75).lerp(d.set(0xc7a56b),smooth(3.5,.6,y))
    c.toArray(color,i*3)
  }
  g.setAttribute('color',new T.BufferAttribute(color,3));g.setAttribute('tea',new T.BufferAttribute(tea,1))
  const grain=canvas(256,256,(a,w,h)=>{
    const im=a.createImageData(w,h)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=205+50*(rng()-.5)+38*noise(x/16%16,y/16%16);im.data.set([v,v,v,255],(y*w+x)*4)}
    a.putImageData(im,0,0)
  });grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(190,190)
  const soil=new T.MeshStandardMaterial({vertexColors:true,map:grain,roughness:.95})
  soil.onBeforeCompile=s=>{
    s.vertexShader='attribute float tea;varying float vTea;varying vec3 vW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTea=tea;vW=position;')
    // Tea is planted along contours, so the rows are bands of equal height.
    s.fragmentShader='varying float vTea;varying vec3 vW;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float band=fract(vW.y/2.4+.12*sin(vW.x*.11)+.12*sin(vW.z*.13)),w=fwidth(vW.y/2.4);
      float row=smoothstep(.0,.22,band)*smoothstep(1.,.62,band);
      diffuseColor.rgb*=mix(1.,mix(.42,1.22,row),vTea*(1.-smoothstep(.25,.8,w)));`)
  }
  const land3=new T.Mesh(g,soil);land3.receiveShadow=true;scene.add(land3)

  // Road and dirt shoulders
  function ribbon(half,lift,edge,rep){
    const P=[],U=[],I=[],n=road.n,cols=[-half-edge,-half,0,half,half+edge]
    for(let i=0;i<=n;i++){const q=road.pts[i%n];for(const o of cols){P.push(q.x-q.tz*o,q.y+lift-(Math.abs(o)>half?edge*.7:0),q.z+q.tx*o);U.push(clamp((o+half)/(2*half),0,1),i*road.step/rep)}}
    const m=cols.length;for(let i=0;i<n;i++)for(let j=0;j<m-1;j++){const a=i*m+j;I.push(a,a+m,a+1,a+1,a+m,a+m+1)}
    const r=new T.BufferGeometry();r.setAttribute('position',new T.Float32BufferAttribute(P,3));r.setAttribute('uv',new T.Float32BufferAttribute(U,2));r.setIndex(I);r.computeVertexNormals()
    if(r.attributes.normal.getY(2)<0){for(let k=0;k<I.length;k+=3)[I[k],I[k+1]]=[I[k+1],I[k]];r.setIndex(I);r.computeVertexNormals()}
    return r
  }
  const tar=canvas(512,1024,(a,w,h)=>{
    a.fillStyle='#4b4a49';a.fillRect(0,0,w,h)
    for(let i=0;i<26000;i++){const v=50+rng()*60;a.fillStyle='rgba('+v+','+v+','+(v-3)+',.35)';a.fillRect(rng()*w,rng()*h,2,2)}
    for(const x of[.27,.73]){const s=a.createLinearGradient((x-.12)*w,0,(x+.12)*w,0);s.addColorStop(0,'#2220');s.addColorStop(.5,'#2224');s.addColorStop(1,'#2220');a.fillStyle=s;a.fillRect(0,0,w,h)}
    a.fillStyle='#e9e4d6';a.fillRect(w*.045,0,9,h);a.fillRect(w*.955-9,0,9,h)
    a.fillStyle='#f0ead8';a.fillRect(w/2-5,0,10,h*.45)
    a.globalCompositeOperation='destination-over'
  });tar.wrapT=T.RepeatWrapping
  const tarmac=new T.MeshStandardMaterial({map:tar,roughness:.86})
  const deck=new T.Mesh(ribbon(ROAD_HALF,.03,.2,12),tarmac),verge=new T.Mesh(ribbon(7.6,-.02,1.6,9),new T.MeshStandardMaterial({color:0xa8663c,roughness:1}))
  deck.receiveShadow=verge.receiveShadow=true;scene.add(verge,deck)
  // Start line
  const line=canvas(256,32,(a)=>{for(let i=0;i<32;i++)for(let j=0;j<4;j++){a.fillStyle=(i+j)%2?'#f6f1e4':'#1b1b1b';a.fillRect(i*8,j*8,8,8)}})
  const start=roadPoint(0),stripe=new T.Mesh(new T.PlaneGeometry(ROAD_HALF*2-.6,1.4),new T.MeshStandardMaterial({map:line,polygonOffset:true,polygonOffsetFactor:-2}))
  stripe.rotation.set(-Math.PI/2,0,start.yaw,'YXZ');stripe.rotation.set(-Math.PI/2,start.yaw,0,'YXZ');stripe.position.set(start.x,start.y+.06,start.z);stripe.receiveShadow=true;scene.add(stripe)

  // Lake
  const water=new T.Mesh(new T.CircleGeometry(620,48),new T.MeshStandardMaterial({color:0x1d5a63,roughness:.09,metalness:.35,transparent:true,opacity:.93}))
  const ripple=canvas(256,256,(a,w,h)=>{const im=a.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const f=(m,n)=>Math.sin((x*m+y*n)*Math.PI/64),v=128+22*(f(1,2)+f(-2,1)+f(3,1)*.6),u=128+22*(f(2,-1)+f(1,3)*.6+f(-1,2));im.data.set([v,u,255,255],(y*w+x)*4)}a.putImageData(im,0,0)})
  ripple.colorSpace=T.NoColorSpace;ripple.wrapS=ripple.wrapT=T.RepeatWrapping;ripple.repeat.set(90,90);water.material.normalMap=ripple;water.material.normalScale.set(.22,.22)
  water.rotation.x=-Math.PI/2;water.position.set(LAKE.x,0,LAKE.z);scene.add(water)

  // Plants, split into tiles so distant ones can be skipped
  const plant=new T.MeshStandardMaterial({vertexColors:true,roughness:.9}),tiles=[]
  const wood=0x5a4231
  const kinds={
    oak:{far:1500,geo:bake([[new T.CylinderGeometry(.13,.26,7,6),0x8b8272,at(0,3.5,0)],[lumpy(1.9,1,1,1.5),0x3f7a3a,at(0,6.4,0)],[lumpy(1.6,1,4,1.5),0x4d8d40,at(.4,9.2,.2)],[lumpy(1.05,1,7,1.6),0x62a048,at(0,11.9,0)]])},
    rain:{far:1500,geo:bake([[new T.CylinderGeometry(.32,.55,4.6,7),wood,at(0,2.3,0)],[new T.CylinderGeometry(.14,.24,3.6,5),wood,at(1,5.2,0,0,0,-.7)],[new T.CylinderGeometry(.14,.24,3.6,5),wood,at(-1,5.2,.3,0,0,.7)],[lumpy(3.5,1,2,.55),0x39702b,at(0,7,0)],[lumpy(2.7,1,5,.55),0x528c33,at(2.4,6.5,1)],[lumpy(2.6,1,8,.55),0x447e2e,at(-2.3,6.4,-.8)],[lumpy(2.1,1,11,.55),0x6fa23d,at(.4,8.2,.5)]])},
    palm:{far:1200,geo:bake([[new T.CylinderGeometry(.12,.22,4.6,6),0x8a745a,at(.12,2.3,0,0,0,-.05)],[new T.CylinderGeometry(.1,.13,4.6,6),0x8a745a,at(.52,6.8,0,0,0,-.13)],
      ...Array.from({length:9},(_,i)=>{const f=new T.PlaneGeometry(.95,3.7,2,4);f.translate(0,1.85,0);const q=f.attributes.position;for(let k=0;k<q.count;k++){const y=q.getY(k),x=q.getX(k);q.setXYZ(k,x*(1-y/5.2),.7*Math.sin(y*.8)-y*y*.12-Math.abs(x)*.35,y)}f.computeVertexNormals();return[f,i%2?0x4f8a35:0x6a9c3c,at(.82,9,0,0,i*.7,0)]}),
      [lumpy(.3,0,1),0x8a5a22,at(.9,8.8,.2)]])},
    bush:{far:430,geo:bake([[lumpy(1,1,3,.62),0x3f8a2c]])},
    clump:{far:420,geo:bake([[lumpy(.8,0,6,.7),0x6f9a3a],[lumpy(.55,0,9,.8),0x8aa844,at(.7,0,.3)]])}
  }
  const spots=new Map()
  function plantAt(kind,x,z,scale,collide){
    const k=kind+'|'+Math.floor(x/260)+'|'+Math.floor(z/260);let list=spots.get(k);if(!list)spots.set(k,list=[])
    list.push([x,land(x,z)-.1,z,scale,rng()*6.28]);if(collide)addSolid({x,z,r:collide*scale},collide*scale)
  }
  for(let i=0;i<15000;i++){
    const x=(rng()*2-1)*1320,z=(rng()*2-1)*1320,q=nearRoad(x,z).d;if(q<12.5||q>1e8&&rng()<.45)continue
    const h=land(x,z);if(h<1.4||h>270)continue
    const town=Math.hypot(x-TOWN.x,z-TOWN.z)
    const density=.2+.6*smooth(-.1,.3,fbm(x/170-30,z/170));if(rng()>density*(town<190?.25:1))continue
    if(h<17&&town>150&&rng()<.6)plantAt('palm',x,z,.8+rng()*.5,.3)
    else if(h>55?rng()<.78:rng()<.3)plantAt('oak',x,z,.8+rng()*.75,.32)
    else plantAt('rain',x,z,.7+rng()*.65,.62)
  }
  for(let i=0,made=0;i<260000&&made<15000;i++){
    const q0=road.pts[Math.floor(rng()*road.n)],o=(rng()<.5?-1:1)*(17+rng()*85),x=q0.x-q0.tz*o,z=q0.z+q0.tx*o
    if(nearRoad(x,z).d<16)continue
    const h=land(x,z),b=((h/2.4+.12*Math.sin(x*.11)+.12*Math.sin(z*.13))%1+1)%1;if(b<.25||b>.62)continue
    const e=2,slope=1/Math.hypot(1,(land(x+e,z)-land(x-e,z))/4,(land(x,z+e)-land(x,z-e))/4)
    if(teaAt(x,z,h,slope)<.55)continue
    plantAt('bush',x,z,.75+rng()*.35);made++
  }
  for(let i=0;i<7000;i++){const q0=road.pts[Math.floor(rng()*road.n)],o=(rng()<.5?-1:1)*(8.6+rng()**2*30),x=q0.x-q0.tz*o,z=q0.z+q0.tx*o;if(nearRoad(x,z).d>8.3&&land(x,z)>1)plantAt('clump',x,z,.35+rng()*.75)}
  const M=new T.Matrix4(),tint=new T.Color()
  for(const[k,list]of spots){
    const kind=k.split('|')[0],m=new T.InstancedMesh(kinds[kind].geo,plant,list.length)
    list.forEach(([x,y,z,s,r],i)=>{m.setMatrixAt(i,M.copy(at(x,y,z,0,r,0,s)));m.setColorAt(i,tint.setHSL(.24+.05*rng(),.12,.8+.2*rng()))})
    m.castShadow=true;m.receiveShadow=kind!=='clump';m.computeBoundingSphere();scene.add(m);tiles.push({m,far:kinds[kind].far})
  }

  // Black and white parapet stones wherever the hillside drops away
  const stones=[]
  for(let i=0;i<road.n;i++){const q=road.pts[i];for(const s of[-1,1]){const x=q.x-q.tz*s*34,z=q.z+q.tx*s*34;if(land(x,z)<q.y-5&&Math.hypot(q.x-TOWN.x,q.z-TOWN.z)>170)stones.push([q.x-q.tz*s*7.1,q.y,q.z+q.tx*s*7.1,Math.atan2(q.tx,q.tz)])}}
  const stone=new T.InstancedMesh(bake([[box(.42,.85,.85),0xf3efe2,at(0,.4,-.8)],[box(.42,.85,.8),0x22211f,at(0,.4,0)],[box(.42,.85,.85),0xf3efe2,at(0,.4,.8)]]),new T.MeshStandardMaterial({vertexColors:true,roughness:.85}),stones.length)
  stones.forEach(([x,y,z,r],i)=>{stone.setMatrixAt(i,at(x,y,z,0,r,0));for(const o of[-1,0,1])addSolid({x:x+Math.sin(r)*o*.9,z:z+Math.cos(r)*o*.9,r:.42},.5)})
  stone.castShadow=stone.receiveShadow=true;stone.frustumCulled=false;scene.add(stone)

  // Town: small shops and houses that face the road
  const walls=[],glow=[],paint=[0xf2c14e,0x3fa7a0,0xe8785a,0xf4e9d0,0x7fb0d9,0xd96a8b,0x9cc26a,0xf0d8a8],names=['CHAI & TOAST','LAKE VIEW HOTEL','TEA DEPOT','TYRE & AIR','SWEET CORNER','HILL STORES','CYCLE REPAIR','FRESH JUICE'],signs=[]
  let shop=0
  for(let i=0;i<road.n;i++){
    const q=road.pts[i],far=Math.hypot(q.x-TOWN.x,q.z-TOWN.z);if(far>185||i%5)continue
    for(const s of[-1,1]){
      if(rng()<.13)continue
      const w=7.5+rng()*7,l=8+rng()*4,floors=rng()<.45?2:1,h=floors*3.3+.4,o=s*(12+l/2+rng()*2.5),x=q.x-q.tz*o,z=q.z+q.tx*o
      if(nearRoad(x,z).d<10+l/2)continue
      const r=Math.atan2(q.tz*s,-q.tx*s),y=Math.min(land(x,z),q.y)-.2,base=at(x,y,z,0,r,0),put=(list,g,c,m)=>list.push([g,c,base.clone().multiply(m)]),wall=paint[shop%paint.length]
      put(walls,box(w,h+1,l),wall,at(0,h/2-.3,0));put(walls,box(w+.12,.9,l+.12),0x8c4a34,at(0,.35,0))
      if(rng()<.6){for(const e of[-1,1])put(walls,box(w+1.3,.16,l*.62+.7),e>0?0xb5472c:0xc25233,at(0,h+l*.13+.3,e*l*.27,e*.5,0,0));put(walls,box(w-.3,l*.24,l*.42),wall,at(0,h+.5,0))}
      else{for(const e of[-1,1]){put(walls,box(w,.7,.18),wall,at(0,h+.45,e*(l/2-.09)));put(walls,box(.18,.7,l),wall,at(e*(w/2-.09),h+.45,0))}put(walls,new T.CylinderGeometry(.8,.8,1.5,10),0x23262b,at(w*.22,h+1.1,-l*.2))}
      put(walls,box(1.15,2.3,.12),0x4b3427,at(-w*.27,1.2,l/2+.04));put(walls,box(w*.42,1.9,.1),0x2d2f33,at(w*.17,1.45,l/2+.04));put(glow,box(w*.38,1.55,.06),0xffffff,at(w*.17,1.5,l/2+.1))
      if(floors>1)for(const e of[-.28,0,.28]){put(walls,box(1.35,1.5,.1),0xf5efe0,at(w*e,5.1,l/2+.03));put(glow,box(1.1,1.25,.06),0xffffff,at(w*e,5.1,l/2+.08))}
      put(walls,box(w*.96,.1,1.9),shop%2?0xe9e2cf:0x2f7d6b,at(0,2.95,l/2+.9,.18,0,0))
      signs.push([names[shop%names.length],wall,base.clone().multiply(at(0,3.72,l/2+.12)),Math.min(w*.86,7)])
      addSolid({x,z,w:w/2+.1,l:l/2+.3,c:Math.cos(r),s:Math.sin(r)},Math.hypot(w,l)/2+1);shop++
    }
  }
  const town=new T.Mesh(bake(walls),new T.MeshStandardMaterial({vertexColors:true,roughness:.85}));town.castShadow=town.receiveShadow=true;scene.add(town)
  const windows=new T.MeshStandardMaterial({color:0x2a3338,roughness:.15,metalness:.4,emissive:0xffb14d,emissiveIntensity:0});scene.add(new T.Mesh(bake(glow),windows));night.push([windows,1.9])
  const boards=names.map((n,i)=>new T.MeshStandardMaterial({roughness:.7,emissive:0xffffff,emissiveIntensity:0,map:canvas(512,80,(a,w,h)=>{
    a.fillStyle=['#8c1c2f','#12506b','#1f6b3a','#d9480f'][i%4];a.fillRect(0,0,w,h);a.strokeStyle='#ffd766';a.lineWidth=5;a.strokeRect(7,7,w-14,h-14);a.fillStyle='#fff4d2';a.font='700 46px Mukta,Arial,sans-serif';a.textAlign='center';a.textBaseline='middle';a.fillText(n,w/2,h/2+3,w-50)})}))
  boards.forEach(b=>{b.emissiveMap=b.map;night.push([b,.75])})
  signs.forEach(([n,,m,w])=>{const q=new T.Mesh(new T.PlaneGeometry(w,w*.156),boards[names.indexOf(n)]);q.applyMatrix4(m);scene.add(q)})
  // Lamp posts, kilometre stones and bunting over the start line
  const posts=[],bulbs=[],km=[]
  for(let i=0;i<road.n;i+=8){
    const q=road.pts[i],r=Math.atan2(q.tx,q.tz),s=(i/8)%2?1:-1
    if(Math.hypot(q.x-TOWN.x,q.z-TOWN.z)<240){const x=q.x-q.tz*s*8.4,z=q.z+q.tx*s*8.4,b=at(x,q.y,z,0,r,0);posts.push([new T.CylinderGeometry(.07,.11,6.4,6),0x59636a,b.clone().multiply(at(0,3.2,0))],[box(1.9,.08,.1),0x59636a,b.clone().multiply(at(s*.85,6.35,0))]);bulbs.push([box(.7,.12,.24),0xffffff,b.clone().multiply(at(s*1.6,6.27,0))]);addSolid({x,z,r:.16},.3)}
    else if(i%40===0){const x=q.x+q.tz*8.1,z=q.z-q.tx*8.1,b=at(x,q.y-.05,z,0,r,0);km.push([box(.34,.75,.6),0xf4f0e3,b.clone().multiply(at(0,.35,0))],[new T.CylinderGeometry(.3,.3,.34,12,1,false,0,Math.PI),0xf2b705,b.clone().multiply(at(0,.72,0,0,0,Math.PI/2))])}
  }
  const b0=at(start.x,start.y,start.z,0,start.yaw,0)
  for(const s of[-1,1])posts.push([new T.CylinderGeometry(.13,.16,6.6,8),0xe2571e,b0.clone().multiply(at(s*7.2,3.3,0))])
  for(let i=0;i<=26;i++){const t=i/13-1,g3=new T.ConeGeometry(.24,.62,3);posts.push([g3,[0xf26a1b,0xffc93c,0x1c9c8c,0xe33d6f,0xfaf3df][i%5],b0.clone().multiply(at(t*7.1,5.1+t*t*1.3,0,Math.PI,0,0,1,1,.25))])}
  const street=new T.Mesh(bake([...posts,...km]),new T.MeshStandardMaterial({vertexColors:true,roughness:.7}));street.castShadow=true;scene.add(street)
  const lamp=new T.MeshStandardMaterial({color:0xfff1cf,emissive:0xffc573,emissiveIntensity:0});scene.add(new T.Mesh(bake(bulbs),lamp));night.push([lamp,5])

  return {tarmac,water,ripple,update(camera,dt){
    ripple.offset.x+=dt*.012;ripple.offset.y+=dt*.008
    for(const t of tiles){const s=t.m.boundingSphere;t.m.visible=Math.hypot(s.center.x-camera.position.x,s.center.z-camera.position.z)-s.radius<t.far}
  },setNight(n,wet){for(const[m,k]of night)m.emissiveIntensity=k*n;tarmac.roughness=mix(.86,.28,wet);tarmac.metalness=.25*wet;tarmac.color.setScalar(mix(1,.62,wet));soil.color.setScalar(mix(1,.78,wet))}}
}
