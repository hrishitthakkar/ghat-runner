// Eight original vehicles, built from curves. The nose points towards -Z.
import * as T from 'three'
import {clamp,mix,smooth,at,bake} from './world.js'

export const garage=[
  {name:'Kaveri GT',kind:'Sports coupe',color:0xb3121d,L:4.62,W:1.94,H:1.29,front:1.38,rear:1.36,r:.355,nose:.66,hood:.84,belt:.9,tail:.97,cab:[-.5,1.82],roof:[.27,.5],sill:.19,top:285,power:10.6,grip:1.06,lip:1},
  {name:'Sultan V8',kind:'Luxury saloon',color:0x0e1b33,L:5.18,W:1.94,H:1.46,front:1.62,rear:1.56,r:.37,nose:.78,hood:.94,belt:1.0,tail:1.05,cab:[-.78,1.86],roof:[.27,.6],sill:.21,top:262,power:9.4,grip:1,saloon:1},
  {name:'Vajra RS',kind:'Mid-engine supercar',color:0xf2a900,L:4.52,W:2.02,H:1.15,front:1.4,rear:1.32,r:.36,nose:.52,hood:.72,belt:.84,tail:.94,cab:[-1.0,1.42],roof:[.38,.5],sill:.14,top:322,power:13.2,grip:1.16,mid:1,wing:.24},
  {name:'Naga V12',kind:'Hypercar',color:0x1a1c20,L:4.7,W:2.06,H:1.12,front:1.42,rear:1.42,r:.37,nose:.5,hood:.74,belt:.82,tail:.9,cab:[-.92,1.7],roof:[.36,.46],sill:.13,top:355,power:14.6,grip:1.18,mid:1,lip:1},
  {name:'Titli 90',kind:'Hot hatch',color:0xe9ecee,L:4.08,W:1.8,H:1.44,front:1.28,rear:1.28,r:.33,nose:.76,hood:.93,belt:.97,tail:1.02,cab:[-.62,1.94],roof:[.25,.84],sill:.2,top:236,power:9,grip:1.08,hatch:1},
  {name:'Himgiri 4x4',kind:'Off-roader',color:0x4c5b3a,L:4.6,W:1.98,H:1.9,front:1.42,rear:1.44,r:.43,nose:1.1,hood:1.16,belt:1.2,tail:1.2,cab:[-.62,2.2],roof:[.14,.96],sill:.42,top:196,power:8.2,grip:.94,offroad:1,boxy:1},
  {name:'Rani 68',kind:'Classic coupe',color:0x0f4a3c,L:4.4,W:1.68,H:1.34,front:1.28,rear:1.26,r:.325,nose:.74,hood:.86,belt:.88,tail:.86,cab:[-.46,1.5],roof:[.24,.58],sill:.24,top:205,power:7.4,grip:.9,chrome:1},
  {name:'Tuk Turbo',kind:'Rickshaw',color:0x1f8a4c,L:2.75,W:1.36,H:1.74,front:.98,rear:.8,r:.25,top:128,power:6.6,grip:.84,tuk:1}
]
const quad=(verts,idx)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();return g}
// Skin a row of rounded cross-sections. section(t) gives z, half-width, bottom, top.
function loft(section,n,e,from=0,to=1,arc=0,cap=true){
  const m=14,V=[],I=[],row=2*m+1
  for(let i=0;i<=n;i++){
    const s=section(mix(from,to,i/n))
    for(let j=0;j<row;j++){
      const side=j<=m?1:-1,a=mix(arc,Math.PI/2,(j<=m?j:2*m-j)/m)
      V.push(side*s.w*Math.max(0,Math.cos(a))**e,s.low+(s.top-s.low)*Math.sin(a)**e,s.z)
    }
  }
  for(let i=0;i<n;i++)for(let j=0;j<row-1;j++){const a=i*row+j,b=a+row;I.push(a,a+1,b,b,a+1,b+1)}
  if(cap)for(const end of[0,n]){const s=section(mix(from,to,end/n)),c=V.length/3;V.push(0,(s.low+s.top)/2,s.z);for(let j=0;j<row-1;j++){const a=end*row+j;end?I.push(c,a,a+1):I.push(c,a+1,a)}}
  return quad(V,I)
}
const box=(w,h,l)=>new T.BoxGeometry(w,h,l)
let shared
function materials(){
  return shared??={
    glass:new T.MeshPhysicalMaterial({color:0x080c0f,roughness:.04,metalness:.25,clearcoat:1,side:T.DoubleSide}),
    trim0:new T.MeshStandardMaterial({color:0x0f1114,roughness:.45,side:T.DoubleSide}),gap:new T.MeshStandardMaterial({color:0x050506,roughness:.9,side:T.DoubleSide}),
    metal:new T.MeshStandardMaterial({color:0xcfd3d6,roughness:.16,metalness:1,side:T.DoubleSide}),lens:new T.MeshPhysicalMaterial({color:0x14181c,roughness:.05,metalness:.6,clearcoat:1,side:T.DoubleSide}),
    trim:new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.3,side:T.DoubleSide}),
    tyre:new T.MeshStandardMaterial({color:0x17171a,roughness:.9}),
    rim:new T.MeshStandardMaterial({color:0xc9ccd0,roughness:.25,metalness:.9}),
    disc:new T.MeshStandardMaterial({color:0x66686c,roughness:.4,metalness:.8})
  }
}
const wheels=new Map()
function wheel(r,w,classic){
  const k=r+'|'+w+'|'+classic;if(wheels.has(k))return wheels.get(k)
  const q=Math.PI/2,pts=[[r*.74,-w/2],[r*.95,-w/2],[r,-w*.36],[r,w*.36],[r*.95,w/2],[r*.74,w/2]].map(p=>new T.Vector2(...p))
  const tyre=new T.LatheGeometry(pts,28);tyre.rotateZ(q)
  const parts=[[new T.TorusGeometry(r*.73,r*.035,8,36),0xffffff,at(w*.46,0,0,0,q,0)],[new T.TorusGeometry(r*.73,r*.035,8,36),0xffffff,at(-w*.46,0,0,0,q,0)],[new T.CylinderGeometry(r*.13,r*.16,w*.9,12),0xffffff,at(0,0,0,0,0,q)]]
  if(classic)for(const s of[-1,1])parts.push([new T.SphereGeometry(r*.6,18,8),0xffffff,at(s*w*.34,0,0,0,0,0,.28,1,1)])
  else for(let i=0;i<5;i++)for(const s of[-1,1])for(const f of[-1,1])parts.push([box(w*.13,r*.6,r*.085),0xffffff,at(s*w*.38,0,0,i*Math.PI*.4,0,0).multiply(at(0,r*.36,f*r*.1,f*.16,0,0))])
  const out={tyre,rim:bake(parts),disc:new T.CylinderGeometry(r*.5,r*.5,w*.2,20).rotateZ(q)};wheels.set(k,out);return out
}
function addWheels(root,s,list){
  const m=materials(),w=s.boxy?.27:s.tuk?.13:s.chrome?.17:.24,g=wheel(s.r,w,s.chrome||s.tuk)
  root.userData.wheels=list.map(([x,z,front])=>{
    const hub=new T.Group(),spin=new T.Group();hub.position.set(x,s.r,z)
    spin.add(new T.Mesh(g.tyre,m.tyre),new T.Mesh(g.rim,m.rim),new T.Mesh(g.disc,m.disc));spin.children[0].castShadow=true
    hub.add(spin);root.add(hub);return {hub,spin,front,r:s.r}
  })
}
function lampSet(root,head,tail){
  const h=new T.MeshStandardMaterial({color:0xdfe9ee,emissive:0xfff0d0,emissiveIntensity:.5,roughness:.1,side:T.DoubleSide}),t=new T.MeshStandardMaterial({color:0x8a0d12,emissive:0xff1a10,emissiveIntensity:.35,roughness:.2,side:T.DoubleSide})
  root.add(new T.Mesh(bake(head),h),new T.Mesh(bake(tail),t));root.userData.head=h;root.userData.tail=t
}
// Side profiles, from the sill (0) up and over to the centreline (1).
const curveOf=pts=>new T.CatmullRomCurve3(pts.map(([x,y])=>new T.Vector3(x,y,0)),false,'centripetal')
const table=pts=>{const c=curveOf(pts);return Array.from({length:65},(_,i)=>{const p=c.getPoint(i/64);return[p.x,p.y]})}
const BODY=table([[.945,0],[.975,.1],[.985,.3],[.972,.5],[1,.66],[.985,.73],[.93,.85],[.82,.945],[.55,.99],[0,1]])
const BOX=table([[.965,0],[.985,.08],[.99,.45],[1,.76],[.985,.84],[.95,.95],[.86,.99],[.5,1],[0,1]])
const CABIN=table([[1,0],[.955,.3],[.895,.62],[.82,.86],[.74,.95],[.55,.99],[0,1]])
const CABOX=table([[1,0],[.985,.4],[.96,.82],[.93,.95],[.84,.995],[.5,1],[0,1]])
const pick=(t,u)=>{const f=clamp(u,0,1)*64,i=Math.min(63,Math.floor(f)),k=f-i;return[mix(t[i][0],t[i+1][0],k),mix(t[i][1],t[i+1][1],k)]}
// Skin part of a shell: along the car (z0..z1) and round its profile (u0..u1), both sides.
function skin(shell,z0,z1,u0,u1,{n=40,m=18,out=0,mirror=true,ends=false,shape}={}){
  const V=[],I=[],full=u1>=1&&mirror,row=full?2*m+1:m+1,sides=full||!mirror?[1]:[1,-1]
  for(const side of sides){
    const base=V.length/3
    for(let i=0;i<=n;i++)for(let j=0;j<row;j++){
      const v=i/n,jj=j<=m?j:2*m-j,flip=j<=m?1:-1;let u=mix(u0,u1,jj/m),z=mix(z0,z1,v);if(shape)[z,u]=shape(z,u,v,jj/m)
      const p=shell(z,u),q=out?shell(z,Math.min(1,u+.012)):0,r=out?shell(z,Math.max(0,u-.012)):0;let nx=0,ny=0
      if(out){nx=q[1]-r[1];ny=r[0]-q[0];const l=Math.hypot(nx,ny)||1;nx*=out/l;ny*=out/l}
      V.push(side*flip*(p[0]+nx),p[1]+ny,p[2])
    }
    for(let i=0;i<n;i++)for(let j=0;j<row-1;j++){const a=base+i*row+j,b=a+row;side>0?I.push(a,a+1,b,b,a+1,b+1):I.push(a,b,a+1,b,b+1,a+1)}
    if(ends)for(const e of[0,n]){let y=0;for(let j=0;j<row;j++)y+=V[(base+e*row+j)*3+1];const c=V.length/3;V.push(0,y/row,V[(base+e*row)*3+2]);for(let j=0;j<row;j++){const a=base+e*row+j,b=base+e*row+(j+1)%row;e?I.push(c,a,b):I.push(c,b,a)}}
  }
  return quad(V,I)
}
export function makeCar(index,color){
  const s=garage[index],root=new T.Group(),m=materials(),body=new T.Group(),trim=[],W=s.W/2,half=s.L/2
  const paint=new T.MeshPhysicalMaterial({color:color??s.color,roughness:.3,metalness:s.chrome?.1:.35,clearcoat:1,clearcoatRoughness:.03,side:T.DoubleSide})
  root.userData={spec:s,body,paint};root.add(body)
  const add=(g,mat,shade=true)=>{const q=new T.Mesh(g,mat);q.castShadow=shade;q.receiveShadow=shade;body.add(q);return q}
  if(s.tuk){tuk(s,add,trim,paint,m);add(bake(trim),m.trim);lampSet(body,[[new T.SphereGeometry(.13,12,8),0xffffff,at(0,.86,-1.33,0,0,0,1,1,.5)]],[-1,1].map(e=>[box(.12,.16,.05),0xffffff,at(e*.56,.72,1.17)]));addWheels(root,s,[[0,-s.front,1],[-.56,s.rear],[.56,s.rear]]);return root}
  const F=-s.front,R=s.rear,ar=s.r*1.1,P=s.boxy?BOX:BODY,[c0,c1]=s.cab
  const arch=z=>{const d=Math.min(Math.abs(z-F),Math.abs(z-R));return d<ar?s.r+Math.sqrt(ar*ar-d*d):0}
  const deck=z=>{
    let y=mix(s.nose,s.hood,smooth(-half+.12,c0+.1,z)**.8);y=mix(y,s.belt,smooth(c0,c0+.7,z));y=mix(y,s.tail,smooth(.2,R,z))
    if(!s.boxy)y+=(s.chrome?.03:.055)*Math.exp(-(((z-F)/.4)**2))+(s.saloon||s.hatch?.015:.045)*Math.exp(-(((z-R)/.48)**2))
    return y
  }
  const tip=(z,l)=>{const d=clamp((half-Math.abs(z))/l,0,1);return Math.sqrt(1-(1-d)**2)}
  function shell(z,u){
    const nose=z<0,t=tip(z,s.boxy?.1:nose?(s.mid?.34:.26):.17),plan=1-(s.boxy?.03:nose?.15:.1)*smooth(.5,1,Math.abs(z)/half)**2
    const flare=s.boxy?0:.03*(Math.exp(-(((z-F)/.42)**2))+1.25*Math.exp(-(((z-R)/.5)**2))),waist=s.boxy?0:.028
    const mid=s.sill+(deck(z)-s.sill)*(nose?.44:.56),top=mix(mid,deck(z),mix(.35,1,t)),low=Math.max(mix(mid,s.sill,mix(.45,1,t)),arch(z)),[x,y]=pick(P,u)
    return[x*W*(plan-waist+flare)*mix(s.boxy?.93:.72,1,t),low+(Math.max(top,low+.04)-low)*y,z]
  }
  add(skin(shell,-half,half,0,1,{n:150,m:26,ends:true}),paint)
  // Cabin: one glass shape, then painted roof, pillars and rails laid on top
  const[r0,r1]=s.roof,Q=s.boxy?CABOX:CABIN
  function cabin(z,u){
    const t=clamp((z-c0)/(c1-c0),0,1),rise=Math.sin(smooth(0,r0*1.12,t)*Math.PI/2)**.9*(s.boxy?1-.0*t:1-smooth(r1,1.02,t)**1.15),b=shell(z,.8)[1]-.01
    const top=mix(b+.015,s.H-(s.boxy?0:.05)*(t-.42)**2,rise),[x,y]=pick(Q,u),wide=W*(s.boxy?.93:s.chrome?.84:.86)*(1-(s.boxy?.02:s.mid?.24:.16)*smooth(.35,1,t))*(1-(s.boxy?.02:.1)*smooth(.3,0,t))
    return[x*wide,b+(top-b)*y,z]
  }
  const Z=t=>mix(c0,c1,t);add(skin(cabin,c0,c1,0,1,{n:60,m:20,ends:true}),m.glass)
  const roof=(a,b,u=.63)=>add(skin(cabin,Z(a),Z(b),u,1,{n:24,m:12,out:.012}),paint)
  roof(r0*(s.boxy?1.05:.92),s.boxy?1:Math.min(.97,r1+(s.hatch?.06:s.saloon?.08:.13)))
  const lean=(z,k)=>(q,u)=>[q+(z>0?-1:1)*k*u,u]
  const pillar=(t,w,k)=>add(skin(cabin,Z(t)-w/2,Z(t)+w/2,0,.66,{n:3,m:10,out:.012,shape:lean(k>0?-1:1,Math.abs(k))}),paint)
  pillar(.05,.07,.62*(c1-c0)*r0);pillar(s.boxy?.97:Math.min(.9,r1+.26),s.boxy?.16:s.mid?.5:.24,s.boxy?0:-.3)
  if(s.saloon||s.hatch||s.boxy)add(skin(cabin,Z(.5)-.045,Z(.5)+.045,0,.66,{n:2,m:10,out:.01}),m.trim0)
  add(skin(cabin,Z(.1),Z(s.boxy?.97:.86),0,.05,{n:30,m:2,out:.014}),s.chrome||s.saloon?m.metal:m.trim0)
  // Shut lines, sills and lamps follow the body surface exactly
  const line=(z,u0=.02,u1=.8,w=.011)=>add(skin(shell,z-w/2,z+w/2,u0,u1,{n:1,m:22,out:.0025}),m.gap,false)
  const d0=c0+.32;line(d0);line(s.saloon||s.hatch||s.boxy?Z(.5):Math.min(R-ar-.04,Z(.62)));if(s.saloon||s.hatch||s.boxy)line(R-ar-(s.boxy?.02:-.1),.3)
  add(skin(shell,c0+.02,c0+.032,.8,1,{n:1,m:14,out:.0025}),m.gap,false);add(skin(shell,-half+.36,c0+.02,.8,.808,{n:30,m:1,out:.0025}),m.gap,false)
  if(!s.hatch&&!s.boxy)add(skin(shell,c1+.03,c1+.042,.78,1,{n:1,m:14,out:.0025}),m.gap,false)
  add(skin(shell,F+ar,R-ar,0,.1,{n:30,m:3,out:.012}),m.trim0)
  for(const z of[F,R])add(skin(shell,z-ar,z+ar,0,.03,{n:40,m:2,out:.012}),s.boxy?m.trim0:paint)
  const head=[],tail=[],flat=(z0,z1,u0,u1,o=.006,shape)=>skin(shell,z0,z1,u0,u1,{n:12,m:6,out:o,shape})
  const nz=-half,tz=half
  if(s.chrome){for(const q of[-1,1]){head.push([new T.SphereGeometry(.105,20,12),0xffffff,at(q*W*.68,s.nose*.86,nz+.1,0,0,0,1,1,.6)]);trim.push([new T.TorusGeometry(.108,.016,8,24),0xd8dadd,at(q*W*.68,s.nose*.86,nz+.05)])}}
  else if(s.boxy)for(const q of[-1,1])head.push([new T.CylinderGeometry(.115,.115,.05,24),0xffffff,at(q*W*.7,.92,nz-.005,Math.PI/2,0,0)])
  else{
    const a=s.mid?.1:.05,b=s.mid?.62:s.saloon?.44:.52
    add(flat(nz+a,nz+b,s.mid?.72:.62,s.mid?.8:.76,.005,(z,u,v)=>[z,mix(u,.75,v*.75)]),m.lens,false)
    head.push([flat(nz+a+.02,nz+b-.1,s.mid?.735:.63,s.mid?.75:.655,.009,(z,u,v)=>[z,mix(u,.745,v*.6)]),0xffffff,at()],[flat(nz+a+.05,nz+a+.17,.69,.735,.009),0xffffff,at()])
  }
  if(s.boxy)for(const q of[-1,1])tail.push([box(.12,.28,.04),0xffffff,at(q*W*.82,.96,tz+.004)])
  else if(s.chrome)for(const q of[-1,1])tail.push([new T.CylinderGeometry(.052,.052,.05,18),0xffffff,at(q*W*.68,s.tail*.76,tz-.02,Math.PI/2,0,0)],[new T.CylinderGeometry(.052,.052,.05,18),0xffffff,at(q*W*.5,s.tail*.76,tz-.012,Math.PI/2,0,0)])
  else{tail.push([flat(tz-.24,tz-.03,s.hatch?.6:.66,s.hatch?.78:.74,.006),0xffffff,at()]);const y=shell(tz,.72)[1],x=shell(tz,.72)[0];tail.push([box(x*2,s.mid?.03:.045,.025),0xffffff,at(0,y,tz+.004)]);if(!s.mid)for(const q of[-1,1])tail.push([box(x*.42,.1,.022),0xffffff,at(q*x*.77,y-.01,tz+.002)])}
  lampSet(body,head,tail)
  // Nose, tail and small parts
  const k=0x101215,met=0xc4c8cc,low=s.sill,fw=shell(nz,.3)[0],fy=(shell(nz,0)[1]+shell(nz,1)[1])/2,rw=shell(tz,.3)[0]
  trim.push([box(s.W*.8,.14,s.L*.84),k,at(0,low+.09,0)]);for(const z of[F,R])trim.push([box(s.W*.8,s.r*(s.boxy?1.75:1.4),ar*1.9),k,at(0,s.r*(s.boxy?1.02:.82),z)])
  if(s.boxy){
    trim.push([box(1.02,.34,.05),k,at(0,.93,nz-.005)],[box(s.W*.97,.22,.22),0x1d2023,at(0,.62,nz-.05)],[box(s.W*.97,.22,.2),0x1d2023,at(0,.62,tz+.03)],[new T.CylinderGeometry(s.r*.92,s.r*.92,.22,28),0x18191b,at(.12,1.16,tz+.14,Math.PI/2,0,0)],[new T.CylinderGeometry(s.r*.55,s.r*.55,.24,20),met,at(.12,1.16,tz+.145,Math.PI/2,0,0)])
    for(let i=0;i<7;i++)trim.push([box(.05,.3,.03),met,at(-.36+i*.12,.93,nz-.035)]);for(const q of[-1,1]){trim.push([box(.05,.05,1.9),k,at(q*.74,s.H+.07,.7)],[box(.14,.06,1.7),k,at(q*(W+.02),.44,.02)],[new T.CylinderGeometry(.05,.05,1.5,8),k,at(q*(W*.9),s.belt+.4,c0+.02,.0,0,0,.5,.5,.5)])}for(let i=0;i<5;i++)trim.push([box(1.5,.035,.06),k,at(0,s.H+.075,-.1+i*.4)])
  }else if(s.chrome){
    trim.push([new T.CapsuleGeometry(.075,.62,6,16),k,at(0,fy+.02,nz-.0,0,0,Math.PI/2,1,1,.5)]);for(let i=0;i<9;i++)trim.push([box(.014,.13,.02),met,at(-.32+i*.08,fy+.02,nz-.035)])
    for(const[z,e]of[[nz-.05,1],[tz+.05,-1]]){trim.push([new T.CapsuleGeometry(.045,s.W*.72,6,12),met,at(0,low+.17,z,0,0,Math.PI/2)]);for(const q of[-1,1])trim.push([new T.CapsuleGeometry(.04,.18,6,10),met,at(q*W*.88,low+.17,z+e*.09,Math.PI/2,q*.5,0)])}
  }else{
    const gw=s.saloon?.42:s.mid?.0:.5,gy=fy+(s.saloon?.05:-.05)
    if(gw){trim.push([new T.CapsuleGeometry(s.saloon?.13:.085,gw,8,18),k,at(0,gy,nz+.0,0,0,Math.PI/2,1,1,.32)]);for(let i=0;i<(s.saloon?5:3);i++)trim.push([box(gw+.12,.01,.02),s.saloon?met:0x3b3f44,at(0,gy-.075+i*(s.saloon?.038:.06)+(s.saloon?0:.015),nz-.035)])}
    for(const q of[-1,1])trim.push([box(fw*(s.mid?.62:.34),s.mid?.17:.11,.12),k,at(q*fw*(s.mid?.56:.72),low+.17,nz+.07,0,q*-.22,0)])
    trim.push([box(fw*1.9,.025,.2),k,at(0,low+.035,nz+.13)],[box(rw*1.75,.17,.1),k,at(0,low+.15,tz-.025)]);for(let i=-2;i<=2;i++)trim.push([box(.02,.13,.26),k,at(i*.17,low+.09,tz-.1)])
    if(s.mid){add(skin(shell,.28,.74,.32,.62,{n:14,m:8,out:.006,shape:(z,u,v)=>[z,mix(.5,u,v**.6)]}),m.gap,false);for(let i=0;i<4;i++)trim.push([box(.8-.08*i,.018,.09),k,at(0,cabin(Z(.7+i*.055),1)[1]+.02,Z(.7+i*.055),.3,0,0)])}
  }
  if(s.wing){const y=s.tail+s.wing,z=half-.22;for(const q of[-1,1]){trim.push([box(.025,s.wing+.06,.14),k,at(q*W*.5,y-s.wing/2,z,.15,0,0)],[box(.02,.15,.32),k,at(q*W*.88,y,z+.02)])}trim.push([box(s.W*.88,.028,.27),k,at(0,y,z,-.1,0,0)])}
  if(s.lip)add(skin(shell,tz-.13,tz-.015,.76,1,{n:6,m:12,out:.02}),paint)
  if(s.hatch)add(new T.BoxGeometry(s.W*.62,.03,.24).applyMatrix4(at(0,s.H-.075,Z(.86),.1,0,0)),paint)
  const py=s.boxy?.86:s.mid?low+.33:low+.36;trim.push([box(.5,.11,.015),0xf4f1e4,at(s.boxy?-.55:0,py,tz+.012)],[box(.4,.045,.018),0x22252a,at(s.boxy?-.55:0,py,tz+.013)])
  for(const q of[-1,1]){
    const mz=c0+.52,b=cabin(mz,.02),mx=b[0];trim.push([new T.SphereGeometry(.1,14,10),s.chrome?met:k,at(q*(mx+.13),b[1]+.1,mz,0,q*.12,0,1.05,.68,.62)],[box(.12,.02,.045),k,at(q*(mx+.04),b[1]+.06,mz)])
    const h=shell(.2,.6);trim.push([box(.014,.024,.19),s.chrome||s.saloon?met:k,at(q*(h[0]+.006),h[1]+.03,s.saloon||s.hatch||s.boxy?Z(.5)-.2:.3)]);if(s.saloon||s.hatch||s.boxy)trim.push([box(.014,.024,.19),s.saloon?met:k,at(q*(h[0]+.006),h[1]+.04,R-ar-.12)])
    for(const e of s.saloon||s.chrome||s.hatch?[0]:s.boxy?[]:[-1,1])trim.push([new T.CylinderGeometry(.045,.045,.12,18,1,true),met,at(q*(rw*(s.mid?.3:.66)+e*.052),low+(s.mid?.2:.13),tz+.03,Math.PI/2,0,0)])
  }
  add(bake(trim),m.trim)
  const tw=s.boxy?.27:s.chrome?.18:.25,x=W*(s.boxy?.97:.95)-tw/2;addWheels(root,s,[[-x,F,1],[x,F,1],[-x,R],[x,R]])
  return root
}
function tuk(s,add,trim,paint,m){
  const yellow=new T.MeshStandardMaterial({color:0xf6c22d,roughness:.7})
  add(loft(t=>{const z=mix(-1.34,1.15,t),n=smooth(0,.5,t);return{z,w:mix(.2,.67,n),low:mix(.42,.24,n),top:mix(.82,.78,n)}},30,.35),paint)
  add(loft(t=>({z:mix(-.92,1.2,t),w:.68*mix(.86,1,smooth(0,.25,t)),low:1.5,top:1.5+.26*smooth(0,.22,t)*(1-.3*smooth(.85,1,t))}),20,.4),yellow)
  add(new T.PlaneGeometry(1.02,.66).applyMatrix4(at(0,1.2,-.84,-.3,Math.PI,0)),m.glass).material.side=T.DoubleSide
  add(box(1.3,.75,.05).applyMatrix4(at(0,1.16,1.13)),yellow)
  const d=0x1d1f22
  for(const q of[-1,1])trim.push([box(.045,.86,.045),d,at(q*.55,1.17,-.82,.3,0,0)],[box(.045,.76,.045),d,at(q*.65,1.15,.12)],[box(.05,.06,1.1),0xf4efe0,at(q*.68,.62,.5)],[box(.03,.12,.09),d,at(q*.7,1.12,-.72)])
  trim.push([box(1.12,.16,.44),0x7a2030,at(0,.88,.62)],[box(1.12,.5,.1),0x7a2030,at(0,1.12,.86)],[box(.42,.14,.34),0x26282c,at(0,.9,-.18)],[box(.6,.035,.035),d,at(0,1.02,-.66)],[new T.CylinderGeometry(.27,.27,.06,16,1,false,0,Math.PI),0x1b6e3d,at(0,.44,-s.front,0,Math.PI/2,Math.PI/2)],[box(.4,.1,.02),0xf4f1e4,at(0,.5,1.18)])
  for(let i=0;i<9;i++)trim.push([new T.ConeGeometry(.045,.1,4),[0xe33d6f,0xfaf3df,0xf26a1b][i%3],at(-.56+i*.14,1.45,-.88,Math.PI,0,0)])
}
// Painted lorry, used only by traffic.
export function makeTruck(color){
  const root=new T.Group(),m=materials(),body=new T.Group(),P=[],y=0xffc93c;root.userData={spec:{L:7.4,W:2.4,r:.5,H:3},body};root.add(body)
  P.push([box(2.3,.3,7),0x2b2d30,at(0,.75,0)],[box(2.34,1.75,1.7),color,at(0,1.75,-2.7)],[box(2.4,.3,1.8),y,at(0,2.75,-2.72)],[box(1.9,.72,.06),0x10171c,at(0,2.05,-3.57)],[box(2.1,.34,.16),y,at(0,.9,-3.62)],[box(2.4,1.65,4.9),color,at(0,1.85,1.2)],[box(2.46,.14,5),y,at(0,2.72,1.2)],[box(2.46,.14,5),0xf4efe0,at(0,1.08,1.2)],[box(2.2,.5,4.7),0x8c7a58,at(0,2.75,1.2)])
  for(const s of[-1,1]){for(let i=0;i<6;i++)P.push([box(.06,1.5,.1),i%2?y:0x1c9c8c,at(s*1.22,1.9,-1+i*.88)]);for(let i=0;i<4;i++)P.push([new T.CylinderGeometry(.28,.28,.05,16),[0xe33d6f,0xfaf3df][i%2],at(s*1.235,1.9,-.55+i*1.15,0,0,Math.PI/2)]);P.push([box(.05,.6,.8),0x10171c,at(s*1.18,2.05,-2.8)])}
  for(let i=0;i<3;i++)P.push([new T.CylinderGeometry(.24,.24,.04,16),[0xe33d6f,0xfaf3df,0x1c9c8c][i],at(-.7+i*.7,2,3.67,Math.PI/2,0,0)])
  const q=new T.Mesh(bake(P),new T.MeshStandardMaterial({vertexColors:true,roughness:.6}));q.castShadow=q.receiveShadow=true;body.add(q)
  lampSet(body,[-1,1].map(s=>[new T.CylinderGeometry(.13,.13,.06,14),0xffffff,at(s*.85,1.15,-3.58,Math.PI/2,0,0)]),[-1,1].map(s=>[box(.24,.16,.05),0xffffff,at(s*.95,1,3.67)]))
  addWheels(root,{r:.5,boxy:1},[[-1,-2.5,1],[1,-2.5,1],[-1,2],[1,2]]);return root
}
export function poseCar(root,dt,v){
  const u=root.userData
  for(const w of u.wheels){w.spin.rotation.x-=v.speed*dt/w.r;if(w.front)w.hub.rotation.y=v.steer||0}
  u.body.rotation.z=clamp(v.lean||0,-.09,.09);u.body.rotation.x=clamp(v.pitch||0,-.05,.05)
  if(u.tail)u.tail.emissiveIntensity=(v.brake?4:.35)+(v.lights?1:0)
  if(u.head)u.head.emissiveIntensity=v.lights?5:.5
}
