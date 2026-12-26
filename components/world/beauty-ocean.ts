import { DataTexture, LinearFilter, RepeatWrapping } from "three";

// A periodic 96 m patch. The real part of the inverse transform sums
// travelling waves with deep-water dispersion and a wind-biased spectrum.
export function oceanField(n: 32 | 64) {
  const count = n*n, tau = 2*Math.PI;
  const re = new Float32Array(count), im = re.slice(), phase = re.slice(), rate = re.slice(), amp = re.slice();
  const bytes = new Uint8Array(count*4), texture = new DataTexture(bytes,n,n);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  const rev = new Uint16Array(n), cos = new Float32Array(n), sin = cos.slice();
  let energy = 0;
  for (let i=0; i<n; i++) {
    rev[i] = (rev[i>>1]>>1) | ((i&1)*n/2);
    cos[i] = Math.cos(tau*i/n); sin[i] = Math.sin(tau*i/n);
    for (let j=0; j<n; j++) {
      const k = i*n+j, x = j<n/2 ? j : j-n, z = i<n/2 ? i : i-n;
      const m = Math.hypot(x,z), f = tau*m/96;
      if (!m || m >= n/2) continue;
      phase[k] = 1234*Math.sin(k*43.127);
      rate[k] = Math.sqrt(9.81*f);
      const wind = Math.max(0,(.6*x-.8*z)/m);
      amp[k] = Math.exp(-.5*(.22/f)**2)*(.12+wind*wind)/(f*f);
      energy += amp[k]**2;
    }
  }
  const scale = .34*Math.sqrt(2/energy);
  function transform(base: number, stride: number) {
    for (let i=0; i<n; i++) if (rev[i]>i) {
      const a=base+i*stride,b=base+rev[i]*stride,r=re[a],v=im[a];
      re[a]=re[b]; im[a]=im[b]; re[b]=r; im[b]=v;
    }
    for (let h=1; h<n; h*=2) for (let i=0; i<n; i+=2*h) for (let j=0; j<h; j++) {
      const a=base+(i+j)*stride,b=a+h*stride,w=j*n/(2*h);
      const r=re[b]*cos[w]-im[b]*sin[w], v=re[b]*sin[w]+im[b]*cos[w];
      re[b]=re[a]-r; im[b]=im[a]-v; re[a]+=r; im[a]+=v;
    }
  }
  const pack = (v: number) => Math.round(Math.max(0,Math.min(255,127.5+127.5*v)));
  function update(time: number) {
    for (let k=0; k<count; k++) {
      const angle=phase[k]-rate[k]*time;
      re[k]=amp[k]*scale*Math.cos(angle); im[k]=amp[k]*scale*Math.sin(angle);
    }
    for (let i=0; i<n; i++) transform(i*n,1);
    for (let i=0; i<n; i++) transform(i,n);
    for (let k=0; k<count; k++) {
      const row=k&~(n-1);
      bytes[k*4]=pack(re[k]/1.5);
      bytes[k*4+1]=pack((re[row+((k+1)&(n-1))]-re[row+((k-1)&(n-1))])*n/96);
      bytes[k*4+2]=pack((re[(k+n)%count]-re[(k+count-n)%count])*n/96);
      bytes[k*4+3]=255;
    }
    texture.needsUpdate=true;
  }
  update(0);
  return {texture,update};
}

// The clear channel runs between the pier head, the western islet and
// the sailboat lane. Pick a new turn point and depth on every crossing.
export function whaleMotion(random = Math.random) {
  const w = { x:-26, z:310, yaw:0, pitch:0, roll:0, depth:0, phase:0, effort:0,
    impactX:0, impactZ:0, impactYaw:0, age:12, strength:1, trail:0 };
  let time=0, speed=2.2, heading=0, turn=17+random()*13, sign=1;
  let bend=0, radius=6, startZ=310, startX=0;
  let next=3+random()*1.25, jump=-10, duration=2, side=1, dive=0;
  const smooth = (x:number) => { const u=Math.max(0,Math.min(1,x)); return u*u*(3-2*u); };
  function step(dt:number, boat:{x:number;z:number}) {
    time+=dt;
    w.age+=dt;
    const clearance=Math.hypot(w.x-boat.x,w.z-boat.z);
    const remaining=(turn-w.x)*sign;
    if (time>=next && !bend && remaining>14 && clearance>16) {
      jump=time;
      duration=1.78+.46*random();
      side=random()<.5 ? -1 : 1;
      next=time+10+random()*14;
    }
    const t=time-jump, u=t/duration;
    const effort=smooth(t/.55)*(1-smooth((t-duration)/1.2));
    speed+=((time<4 ? 1.85 : 2.65)+.65*Math.sin(time*.52)+1.5*effort-speed)*dt*1.4;
    if (!bend && remaining<=0) {
      startZ=w.z; startX=w.x;
      radius=5.4+random()*1.1;
      bend=.00001;
    }
    if (bend) {
      bend=Math.min(Math.PI,bend+dt*speed/radius);
      heading=(sign===1 ? 0 : Math.PI)+bend;
      w.x=startX+sign*radius*Math.sin(bend);
      w.z=startZ+sign*radius*(1-Math.cos(bend));
      if (bend===Math.PI) {
        sign=-sign;
        turn=sign===1 ? 8+random()*24 : -8-random()*13;
        bend=0;
      }
    } else {
      const target=(sign===1 ? 310 : 321)+1.2*Math.sin(time*.44);
      const vz=Math.max(-.85,Math.min(.85,(target-w.z)*.47));
      heading=Math.atan2(vz,sign*speed);
      w.x+=sign*speed*dt;
      w.z+=vz*dt;
    }
    w.yaw+=Math.atan2(Math.sin(heading-w.yaw),Math.cos(heading-w.yaw))*Math.min(1,dt*4);
    w.phase+=dt*(2.15+speed*.36+effort);
    w.effort=effort;
    dive+=((clearance<12 ? 3.8 : 0)-dive)*dt*2;
    const swim=-1.08+.52*Math.sin(time*1.03)+.18*Math.sin(w.phase)-dive;
    const arch=4.905*t*(duration-t);
    const enter=smooth(t/.45), exit=smooth((t-duration)/.85);
    const weight=enter*(1-exit);
    w.depth=swim*(1-weight)+Math.max(-3.4,arch-1.65)*weight;
    w.pitch=.085*Math.cos(w.phase)*(1-weight)+weight*(1.02-1.6*u);
    w.roll=.09*Math.sin(time*1.2)+side*.95*weight*smooth(u);
    w.trail=smooth((w.depth+2)/1.4)*(1-smooth((w.depth-.4)/1.4));
    if (t>=duration-.34 && t-dt<duration-.34) {
      w.impactYaw=w.yaw;
      w.impactX=w.x+2.8*Math.cos(w.yaw);
      w.impactZ=w.z+2.8*Math.sin(w.yaw);
      w.age=0;
      w.strength=duration/2;
    }
  }
  return { w, step };
}
