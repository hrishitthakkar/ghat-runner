// All sound is synthesised, so there are no audio files.
import {clamp,mix} from './world.js'
export function makeAudio(){
  let ctx,master,parts
  function start(){
    if(ctx){ctx.resume();return}
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return
    ctx=new AC();master=ctx.createGain();master.gain.value=.5;master.connect(ctx.destination)
    const len=ctx.sampleRate*2,buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1
    const gain=(v,to)=>{const g=ctx.createGain();g.gain.value=v;g.connect(to);return g}
    const filter=(type,f,q,to)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.connect(to);return b}
    const hiss=(type,f,q)=>{const g=gain(0,master),b=filter(type,f,q,g),s=ctx.createBufferSource();s.buffer=buf;s.loop=true;s.connect(b);s.start();return{g,b}}
    const eg=gain(0,master),ef=filter('lowpass',600,1.5,eg),osc=[['sawtooth',1,.5],['square',.5,.32],['sawtooth',1.503,.16]].map(([t,m,v])=>{const o=ctx.createOscillator();o.type=t;o.connect(gain(v,ef));o.start();return{o,m}})
    parts={eg,ef,osc,skid:hiss('bandpass',1500,3),wind:hiss('lowpass',500,.5),rain:hiss('highpass',2500,.4),boost:hiss('bandpass',900,1),gain}
  }
  const to=(p,v,t=.06)=>p.setTargetAtTime(v,ctx.currentTime,t)
  return {start,
    update(s){
      if(!parts)return
      const on=s.playing?1:0,f=mix(38,s.small?190:145,s.rpm)
      for(const{o,m}of parts.osc)to(o.frequency,f*m*(s.small?1.35:1),.04)
      to(parts.ef.frequency,mix(320,2600,s.rpm)*(s.gas?1:.6));to(parts.eg.gain,on*(s.gas?.2:.11))
      to(parts.skid.g.gain,on*clamp(s.skid,0,1)*.16);to(parts.wind.g.gain,on*clamp(s.speed/75,0,1)*.24);to(parts.rain.g.gain,s.rain*.05,.4);to(parts.boost.g.gain,on*(s.nitro?.17:0))
    },
    horn(v=1){if(!ctx)return;const g=parts.gain(0,master),t=ctx.currentTime;for(const f of[392,494]){const o=ctx.createOscillator();o.type='square';o.frequency.value=f;o.connect(g);o.start(t);o.stop(t+.5)}g.gain.setTargetAtTime(.09*v,t,.01);g.gain.setTargetAtTime(0,t+.32,.03)},
    beep(f=600,l=.14){if(!ctx)return;const g=parts.gain(.14,master),o=ctx.createOscillator(),t=ctx.currentTime;o.frequency.value=f;o.connect(g);o.start(t);g.gain.setTargetAtTime(0,t+l,.03);o.stop(t+l+.3)},
    thud(v){if(!ctx)return;const g=parts.gain(clamp(v/18,.08,.6),master),o=ctx.createOscillator(),t=ctx.currentTime;o.frequency.setValueAtTime(120,t);o.frequency.exponentialRampToValueAtTime(32,t+.2);o.connect(g);o.start(t);g.gain.setTargetAtTime(0,t+.05,.06);o.stop(t+.5)}
  }
}
