// Rooms for up to six players. Two ways to connect, picked automatically:
//  1. On claude.ai the page uses the built-in live room.
//  2. Anywhere else (your own site, localhost) it uses two public MQTT relays at once,
//     so a room still works if one of them is down or blocked.
// Every player simply broadcasts their own state; there is no host to lose.
export const MAX=6
const BROKERS=['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt'],ROOT='ghat-runner/v1/'
const enc=new TextEncoder(),dec=new TextDecoder(),letters='ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const newCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(5)),n=>letters[n%letters.length]).join('')
export const cleanCode=s=>String(s).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5)
export const cleanName=s=>String(s??'').replace(/[^\p{L}\p{N} _.'-]/gu,'').trim().slice(0,14)

const text=s=>{const b=enc.encode(s);return[b.length>>8,b.length&255,...b]}
function packet(type,head,body=[]){
  const out=[type];let n=head.length+body.length
  do{let b=n%128;n=Math.floor(n/128);if(n)b|=128;out.push(b)}while(n)
  const a=new Uint8Array(out.length+head.length+body.length);a.set(out);a.set(head,out.length);a.set(body,out.length+head.length);return a
}
// One connection to one relay. It reconnects by itself until closed.
function line(url,topic,{up,message}){
  let ws,ready=false,closed=false,buffer,timer,wait=1000
  function open(){
    if(closed)return
    let over=false;buffer=new Uint8Array(0)
    const end=()=>{if(over)return;over=true;ready=false;clearInterval(timer);clearTimeout(limit);try{ws.close()}catch{};if(!closed)setTimeout(open,wait=Math.min(wait*2,15000))}
    const limit=setTimeout(end,12000)
    try{ws=new WebSocket(url,'mqtt')}catch{ws=null;end();return}
    const w=ws;ws.binaryType='arraybuffer';ws.onclose=ws.onerror=end
    ws.onopen=()=>w.send(packet(0x10,[...text('MQTT'),4,2,0,40,...text('gr'+newCode()+newCode()+newCode())]))
    ws.onmessage=e=>{
      const a=new Uint8Array(e.data),all=new Uint8Array(buffer.length+a.length);all.set(buffer);all.set(a,buffer.length)
      let p=0
      for(;;){
        let size=0,k=1,i=p+1,full=false
        while(i<all.length&&i<p+5){const b=all[i++];size+=(b&127)*k;k*=128;if(b<128){full=true;break}}
        if(!full||i+size>all.length)break
        const type=all[p]>>4,d=all.subarray(i,i+size);p=i+size
        if(type===2){if(d[1]){end();return}w.send(packet(0x82,[0,1,...text(topic),0]));timer=setInterval(()=>w.readyState===1&&w.send(packet(0xC0,[])),20000)}
        else if(type===9){ready=true;wait=1000;clearTimeout(limit);up()}
        else if(type===3){let m;try{m=JSON.parse(dec.decode(d.subarray(2+(d[0]<<8|d[1]))))}catch{continue}if(m)message(m)}
      }
      buffer=all.slice(p)
    }
  }
  open()
  return {send(m){if(ready&&ws.readyState===1)ws.send(packet(0x30,text(topic),enc.encode(JSON.stringify(m))))},close(){closed=true;clearInterval(timer);try{ws?.close()}catch{}}}
}
function relay(code,{state,left}){
  const id=newCode()+newCode(),topic=ROOT+code,newest=new Map()
  return new Promise((ok,fail)=>{
    let lines=[],joined=false
    const say=m=>{for(const l of lines)l.send({i:id,...m})}
    const message=m=>{
      if(typeof m.i!=='string'||m.i===id)return
      if(m.x){if(newest.get(m.i)!==Infinity){newest.set(m.i,Infinity);left(m.i)}return} // ignore late copies from the other relay
      // The same update arrives through both relays: keep the first copy.
      if(!m.s||!(m.s.t>(newest.get(m.i)??-1)))return
      newest.set(m.i,m.s.t);state(m.i,m.s)
    }
    const up=()=>{if(joined)return;joined=true;clearTimeout(limit);ok({kind:'relay',every:80,send:s=>say({s}),leave(){say({x:1});setTimeout(()=>lines.forEach(l=>l.close()),150)}})}
    const limit=setTimeout(()=>{lines.forEach(l=>l.close());fail(new Error('offline'))},20000)
    lines=BROKERS.map(url=>line(url,topic,{up,message}))
  })
}
async function live(room,code,{state,left,lost}){
  const r=await room.join('ghat-'+code.toLowerCase()),seen=new Map()
  r.onPeers(({peers,left:gone})=>{
    for(const p of peers)if(!p.sameTab&&p.kind==='viewer'&&p.presence.s&&seen.get(p.peer)!==p.presence){seen.set(p.peer,p.presence);state(p.peer,p.presence.s)}
    for(const p of gone){seen.delete(p.peer);left(p.peer)}
  },()=>lost())
  return {kind:'live',every:50,send:s=>{r.presence({s}).catch(()=>{})},leave(){r.leave().catch(()=>{})}}
}
let hosted
export function connect(code,events){
  hosted??=window.claude?.use?Promise.race([window.claude.use('room'),new Promise(r=>setTimeout(r,9000,null))]).catch(()=>null):Promise.resolve(null)
  return hosted.then(room=>{
    if(room)return live(room,code,events)
    if(window.claude?.use)throw new Error('signin')
    return relay(code,events)
  })
}
