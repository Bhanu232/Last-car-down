import os
import tempfile
import asyncio, json, wave
import numpy as np
from drive import *

WALK = """async()=>{ const g=game,S=g.story; document.getElementById('title').hidden=true; const res=[]; g.render=()=>{}; let seed=99; const R=()=>(seed=(seed*16807)%2147483647)/2147483647; const Z={}; let bad=[];
 for(let run=0;run<36;run++){ S.reset(); Object.assign(S.f,{key:'pell',brake:1}); S.f.met={a:1}; S.stage(run%2?3:2); g.shedOpen=run%2===1; const st=[[-9.3,1.4],[-9,-6.5],[0,6.5],[-14.5,-7],[3,1.2],[-8.3,-9.8]][run%6]; if(run%2===0&&st[1]<-5&&st[0]>-10.8) st[1]=-4; S.start(st[0],st[1],0); let dir=0; for(let i=0;i<1500;i++){ if(i%22===0){ dir=R()*6.28; g.keys={shift:R()<.6?1:0}; } g.cy=dir; g.keys.w=1; g.step(1/25); const z=g.zone(g.me.pos); Z[z]=(Z[z]||0)+1; const p=g.me.pos; if(z==='out'||p.x<-17.1||p.x>7.1||p.z>8.5||p.z<-11.3||g.hit(p.x,p.z,.18)) { bad.push([run,z,+p.x.toFixed(2),+p.z.toFixed(2)]); break; } } g.keys={}; }
 return {Z,bad}; }"""
CAM = """async()=>{ const g=game,S=g.story,V=g.V; S.stage(3); let n=0,inside=0; for(const [x,z] of [[-6.6,-4],[6.6,-1.6],[6.4,3.6],[-6.6,3.6],[2,-3.9],[-16.6,-4.6],[-7.7,-4.6],[-16.6,4.4],[-16.5,-10.2],[-11.4,-10.2],[-10.2,-6],[-3,-10.8],[-6.4,8],[6.8,8],[0,-3.5]]) for(let a=0;a<12;a++){ S.start(x,z,a/12*6.283); for(let i=0;i<8;i++) g.step(1/20); const p=g.view.p; n++; for(const c of g.walls){ if(c.off) continue; if(p.x>c.a[0]&&p.x<c.b[0]&&p.y>c.a[1]&&p.y<c.b[1]&&p.z>c.a[2]&&p.z<c.b[2]) {inside++; break;} } } return {n,inside}; }"""
AUD = """async(mood)=>{ const {Sound}=await import('./js/audio.js'); const SR=32000,T=26; let clk=0; class OC extends OfflineAudioContext{ constructor(){super(2,SR*T,SR);} get state(){return 'running'} resume(){} get currentTime(){return clk} } const w=window.AudioContext; window.AudioContext=OC; const s=new Sound(); s.vol=.8; s.start(); clearInterval(s.tick); s.setMood(mood); if(mood==='fx'){ s.mood='none'; s.punch(); clk=1; s.bell(3); clk=5; s.step('wood'); clk=5.5; s.step('snow'); clk=6; s.clunk(); clk=7.5; s.door(); clk=9; s.radio(); clk=10; s.phrase(11,0,.2); clk=20; s.murmur('Anselm'); s.lampOff(); } else for(clk=0;clk<T-1;clk+=.09) s.sched(); clk=0; window.AudioContext=w; const b=await OfflineAudioContext.prototype.startRendering.call(s.c); const L=b.getChannelData(0); const out=new Int16Array(L.length); let pk=0,sq=0; for(let i=0;i<L.length;i++){pk=Math.max(pk,Math.abs(L[i]));sq+=L[i]*L[i];out[i]=Math.max(-1,Math.min(1,L[i]))*32767;} let bin=''; const u=new Uint8Array(out.buffer); for(let i=0;i<u.length;i+=8192) bin+=String.fromCharCode(...u.subarray(i,i+8192)); return {pk,rms:Math.sqrt(sq/L.length),wav:btoa(bin)}; }"""


async def main():
    async with async_playwright() as p:
        b, pg = await open_page(p, 480, 270)
        print("walk", await pg.evaluate(WALK))
        print("camera", await pg.evaluate(CAM))
        for m in ("title", "hall", "tense", "fx"):
            r = await pg.evaluate(AUD, m)
            d = base64.b64decode(r["wav"])
            w = wave.open(os.path.join(tempfile.gettempdir(), f"a_{m}.wav"), "wb")
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(32000)
            w.writeframes(d)
            w.close()
            print(m, "peak %.2f rms %.3f" % (r["pk"], r["rms"]))
        import numpy as np

        x = np.frombuffer(open(os.path.join(tempfile.gettempdir(), "a_title.wav"), "rb").read()[44:], np.int16).astype(float)
        SR = 32000
        q = 0.66

        def f0(seg, lo, hi):
            w = seg * np.hanning(len(seg))
            S = np.abs(np.fft.rfft(w, 1 << 18))
            fr = np.fft.rfftfreq(1 << 18, 1 / SR)
            m = (fr > lo) & (fr < hi)
            return fr[m][S[m].argmax()]

        for beat, midi in ((3, 71), (6, 69), (12, 74), (15, 68), (18, 69), (24, 78)):
            t = 0.3 + beat * q + 0.12
            seg = x[int(t * SR) : int((t + 0.5) * SR)]
            e = 440 * 2 ** ((midi - 69) / 12)
            g = f0(seg, e * 0.94, e * 1.06)
            print(
                "melody beat", beat, "expected %.1f got %.1f Hz (%+.0f cents)" % (e, g, 1200 * np.log2(g / e))
            )
        await b.close()


asyncio.run(main())
