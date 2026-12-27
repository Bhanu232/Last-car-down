"""Plays the whole script many times with random choices and checks nothing breaks or dead-ends."""

import os
import tempfile
import asyncio, json, sys
from drive import *

JS = """async(N)=>{ const g=game,S=g.story; g.fast=true; const out={runs:0,truth:{},last:{},key:{},errs:[],texts:{},cover:{}}; let seed=7; const R=()=>(seed=(seed*16807)%2147483647)/2147483647;
 g.ui.sheet=()=>{}; for(let i=0;i<N;i++){ try{ S.reset(); S.after=null; g.log=[]; g.ended=false; g.plan=(q,L)=>{ const o=L[Math.floor(R()*L.length)]; out.cover[o.t]=(out.cover[o.t]||0)+1; return o; };
  S.f.ch=0; await S.play(0); if(R()<.3) await S.talkPell(); await S.meetAnselm(); if(R()<.5){S.see('bells');} await S.mug(); if(S.f.ch!==2) throw new Error('not ch2'); if(R()<.4) await S.talkPell(); if(R()<.3) await S.askAnselm(); await S.wheel(); if(R()<.5) S.see('log'); if(R()<.4) S.see('bells');
  let n=0; while(!S.f.key&&n++<40){ const r=R(); if(r<.34) await S.askAnselm(); else if(r<.75) await S.talkPell(); else await S.board(); } if(!S.f.key) throw new Error('no key after 40 tries'); if(R()<.6) await S.talkPell(); await S.shedDoor(); if(S.f.ch!==3) throw new Error('not ch3');
  const acts=[()=>S.shoe(),()=>R()<.6&&S.letter(),()=>R()<.85&&S.bell()].sort(()=>R()-.5); for(const a of acts) await a(); await S.fit(); if(S.f.ch!==5) throw new Error('not ch5: '+S.f.ch); await S.mural(); if(S.f.ch!==6) throw new Error('not ch6'); if(!S.f.truth) throw new Error('no truth'); if(S.after==='anselm') await S.boardCar(); else await S.pullLever(); if(!g.ended) throw new Error('no ending');
  out.runs++; const f=S.f; for(const k of['truth','last','key']) out[k][f[k]]=(out[k][f[k]]||0)+1; for(const l of g.log) out.texts[l]=(out.texts[l]||0)+1; if(S.punches().some(p=>/undefined/.test(p[1]||''))) throw new Error('bad ticket '+JSON.stringify(S.punches())); }catch(e){ out.errs.push(String(e.stack||e).slice(0,400)); if(out.errs.length>4) break; } }
 return out; }"""


async def main():
    async with async_playwright() as p:
        b, pg = await open_page(p, 640, 360)
        r = await pg.evaluate(JS, int(sys.argv[1]) if len(sys.argv) > 1 else 300)
        print("runs", r["runs"], "truth", r["truth"], "last", r["last"], "key", r["key"])
        print("errors", r["errs"][:4])
        print("distinct lines", len(r["texts"]), "choices seen", len(r["cover"]))
        json.dump(r, open(os.path.join(tempfile.gettempdir(), "branches.json"), "w"), ensure_ascii=False, indent=0)
        lo = [k for k, v in r["texts"].items() if len(k) > 150]
        print("long lines:", lo[:12])
        await b.close()


asyncio.run(main())
