export class Soundscape {
  constructor(settings, onStatus) {
    this.settings = settings; this.onStatus = onStatus;
    this.tracks = ['ward', 'tension'].map(name => {
      const track = new Audio(`assets/audio/${name}.mp3`);
      track.loop = true; track.preload = 'auto'; track.volume = 0;
      for (const event of ['playing','pause','error','waiting']) track.addEventListener(event, () => this.report());
      return track;
    });
    this.mix = 0; this.duck = 1; this.active = false; this.pending = false; this.ctx = null; this.fx = null;
    this.samples={};this.sources=new Set();
    this.sampleFiles={glass:'glass.wav',scream:'scream.mp3'};
    this.sampleData={};
    if(typeof window.fetch==='function')for(const [id,file] of Object.entries(this.sampleFiles))this.sampleData[id]=window.fetch(`assets/audio/${file}`).then(r=>{if(!r.ok)throw new Error('audio');return r.arrayBuffer()}).catch(()=>null);
  }
  report() {
    const target = this.tracks[this.mix > .5 ? 1 : 0];
    const muted = !this.settings.sound || this.settings.master === 0;
    const playing = this.active && !target.paused && !target.ended && target.readyState >= 2;
    this.onStatus(muted ? 'muted' : playing ? 'playing' : this.pending ? 'loading' : 'blocked');
  }
  initFX() {
    if (this.ctx) return;
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      this.ctx = new Context(); this.fx = this.ctx.createGain();
      const limiter = this.ctx.createDynamicsCompressor(); limiter.threshold.value = -10; limiter.ratio.value = 8;
      this.fx.connect(limiter).connect(this.ctx.destination);
      const length = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      this.decoded=Promise.all(Object.entries(this.sampleData).map(([id,data])=>data.then(bytes=>bytes?this.ctx.decodeAudioData(bytes.slice(0)):null).then(buffer=>{if(buffer)this.samples[id]=buffer}).catch(()=>{})));
    } catch { this.ctx = null; }
  }
  // Call from the user gesture, before awaiting images or scene transitions.
  start() {
    if (!this.settings.sound) { this.report(); return; }
    this.active = true; this.pending = true; this.initFX();
    if (this.ctx?.state !== 'running') this.ctx?.resume().catch(() => {});
    this.apply(false);
    const plays = this.tracks.map(track => { try { return Promise.resolve(track.play()); } catch (e) { return Promise.reject(e); } });
    Promise.allSettled(plays).then(() => { this.pending = false; this.report(); });
  }
  apply(fade = true) {
    const volume = this.settings.sound ? this.settings.master * this.settings.music * this.duck : 0;
    const target = [volume * (1-this.mix), volume*this.mix];
    clearInterval(this.fadeTimer);
    if (!fade) this.tracks.forEach((track,i) => track.volume = Math.max(0,Math.min(1,target[i])));
    else {
      let n=0;
      this.fadeTimer=setInterval(() => {
        this.tracks.forEach((track,i) => track.volume=Math.max(0,Math.min(1,track.volume+(target[i]-track.volume)*.12)));
        if (++n>30) {clearInterval(this.fadeTimer);this.tracks.forEach((track,i)=>track.volume=Math.max(0,Math.min(1,target[i])));}
      },30);
    }
    if (this.ctx && this.fx) this.fx.gain.setTargetAtTime(this.settings.sound ? this.settings.master*this.settings.effects*.6 : 0,this.ctx.currentTime,.04);
    this.report();
  }
  setScene(id) { this.mix=['pursuit','hallBad','photo','monitor','voice','floor5','trunk','floor4','gameover','gameover2'].includes(id) ? .85 : .08; this.apply(); }
  pause() { this.active=false;this.tracks.forEach(track=>track.pause());this.stopEffects();this.ctx?.suspend().catch(()=>{});this.report(); }
  stopEffects(){for(const source of this.sources){try{source.stop()}catch{}}this.sources.clear()}
  async audition(id){
    this.start();if(!this.ctx)return false;
    try{await this.ctx.resume();await this.decoded;return this.sample(id,id==='scream'?.78:1)}catch{return false}
  }
  sample(id,rate=1){
    if(!this.settings.sound||!this.ctx||this.ctx.state!=='running'||!this.samples[id])return false;
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();source.buffer=this.samples[id];source.playbackRate.value=rate;gain.gain.value=id==='scream'?.72:.9;
    source.connect(gain).connect(this.fx);this.sources.add(source);source.onended=()=>{this.sources.delete(source);source.disconnect();gain.disconnect()};source.start();return true;
  }
  setDuck(value) {this.duck=value;this.apply();}
  tone(freq,duration,level,type='sine',delay=0,endFreq=freq,pan=0) {
    if (!this.settings.sound || !this.ctx || this.ctx.state!=='running') return;
    const at=this.ctx.currentTime+delay,oscillator=this.ctx.createOscillator(),env=this.ctx.createGain();
    oscillator.type=type;oscillator.frequency.setValueAtTime(freq,at);oscillator.frequency.exponentialRampToValueAtTime(Math.max(1,endFreq),at+duration);
    env.gain.setValueAtTime(.0001,at);env.gain.exponentialRampToValueAtTime(Math.max(.0002,level),at+.009);env.gain.exponentialRampToValueAtTime(.0001,at+duration);
    oscillator.connect(env);
    if (this.ctx.createStereoPanner) {const p=this.ctx.createStereoPanner();p.pan.value=pan;env.connect(p).connect(this.fx);}else env.connect(this.fx);
    oscillator.onended=()=>{oscillator.disconnect();env.disconnect();};oscillator.start(at);oscillator.stop(at+duration+.02);
  }
  noise(duration,level,freq=1000,delay=0) {
    if (!this.settings.sound || !this.ctx || this.ctx.state!=='running') return;
    const at=this.ctx.currentTime+delay,source=this.ctx.createBufferSource(),filter=this.ctx.createBiquadFilter(),env=this.ctx.createGain();
    source.buffer=this.noiseBuffer;filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=.7;
    env.gain.setValueAtTime(.0001,at);env.gain.exponentialRampToValueAtTime(level,at+.012);env.gain.exponentialRampToValueAtTime(.0001,at+duration);
    source.connect(filter).connect(env).connect(this.fx);source.onended=()=>{source.disconnect();filter.disconnect();env.disconnect();};source.start(at);source.stop(at+duration+.02);
  }
  play(type,pan=0) {
    if(type==='glass'){this.sample('glass');return}
    if(type==='scream'){this.sample('scream',.78);return}
    if(type==='step'){this.noise(.09,.09,380);this.tone(78,.11,.08);return}
    if(type==='pursuitStep'){this.noise(.32,.2,310);this.tone(64,.38,.24,'sine',0,42,pan);this.tone(137,.18,.07,'triangle',.08,80,pan);return}
    if(type==='tap')this.tone(390,.08,.09,'sine',0,270);
    if(type==='paper')this.noise(.24,.2,1800);
    if(type==='key'){this.tone(1568,.35,.18);this.tone(2093,.4,.08,'sine',.07);}
    if(type==='door'){this.noise(.8,.22,430);this.tone(190,.8,.14,'triangle',0,62);}
    if(type==='knock'){this.tone(155,.24,.65,'sine',0,92,pan);this.noise(.11,.4,700);}
    if(type==='heart'){this.tone(103,.16,.48);this.tone(94,.19,.3,'sine',.19);}
    if(type==='phone'){this.tone(440,.5,.1,'triangle');this.tone(480,.5,.07);}
    if(type==='static')this.noise(.75,.42,1700);
    if(type==='scare'){this.noise(1.4,.46,620);this.tone(233,1.8,.27,'sawtooth',0,73);this.tone(932,.8,.15,'sine',0,370);}
    if(type==='crash'){this.noise(1.5,.6,650);this.tone(80,1.7,.38,'triangle',0,28);}
    if(type==='test'){this.tone(523,.4,.2);this.tone(659,.4,.2,'sine',.35);}
  }
}
