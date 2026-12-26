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

export const breachPeriod = 17;
export const impactTime = 2.25;
export const landing = [-21, 311] as const;
