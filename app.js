"use strict";
const $=i=>document.getElementById(i),START=ChessGame.START_FEN,F="abcdefgh";
const G={p:"♟",n:"♞",b:"♝",r:"♜",q:"♛",k:"♚"},V={p:1,n:3,b:3,r:5,q:9,k:0};
let start=START,moves=[],redo=[],view=0,sel=null,flip=false,arrows=true,sound=true,human="w",pos=[],cache={};
let eng,ready=false,job=null,err="";

const turn=f=>f.split(" ")[1];
function rebuild(){const g=new ChessGame(start),snap=()=>({fen:g.fen(),legal:g.legal_uci(),check:g.in_check(),over:g.game_over()});pos=[snap()];for(const m of moves){g.make_uci(m.uci);pos.push(snap());}}
function piece(f,sq){const r=f.split(" ")[0].split("/")[8-sq[1]];let x=0;for(const c of r){if(c>0)x+=+c;else{if(x===F.indexOf(sq[0]))return c;x++;}}return null;}
/* Results are stored per FEN, so an old search can never show up on a new position. */
function info(i){const p=pos[i];if(p.over){const m=/mate/i.test(p.over.reason)&&p.check;return{cp:m?(turn(p.fen)==="w"?-10000:10000):0,done:99,end:p.over};}return cache[p.fen];}
const depth=()=>+$("dp").value;
const compTurn=()=>$("mode").value==="c"&&view===moves.length&&!pos[view].over&&turn(pos[view].fen)!==human;
function wanted(){
 const need=i=>!pos[i].over&&!(cache[pos[i].fen]?.done>=depth());
 if(need(view))return{fen:pos[view].fen,i:view};
 if(compTurn())return{fen:pos[view].fen,i:view,play:true};
 const i=pos.findIndex((_,k)=>need(k));return i<0?null:{fen:pos[i].fen,i};
}
function pump(){
 if(!ready)return;const w=wanted();
 if(job){if(!w||w.fen!==job.fen||!!w.play!==!!job.play||(!w.play&&depth()!==job.depth)){job.cancel=true;eng.postMessage("stop");}return;}
 if(!w)return;job={...w,depth:depth(),lines:{}};
 const l=+$("lvl").value;
 eng.postMessage("setoption name Skill Level value "+(w.play?[0,4,8,14,20][l]:20));
 eng.postMessage("setoption name MultiPV value "+(w.play?1:2));
 /* history is sent so repetition is seen */
 eng.postMessage("position fen "+start+(w.i?" moves "+moves.slice(0,w.i).map(m=>m.uci).join(" "):""));
 eng.postMessage("go depth "+(w.play?[1,3,6,10,16][l]:job.depth));
}
function onLine(s){
 if(s==="uciok"){ready=true;pump();render();return;}
 if(!job)return;const t=s.split(" ");
 if(t[0]==="info"&&!job.play&&!job.cancel&&t.includes("pv")&&!/bound/.test(s)){
  const n=k=>+t[t.indexOf(k)+1],sign=turn(job.fen)==="w"?1:-1,k=t.includes("multipv")?n("multipv"):1;
  const mate=t.includes("mate")?n("mate"):null;
  job.lines[k]={cp:sign*(mate===null?n("cp"):Math.sign(mate)*(10000-Math.abs(mate))),mate,d:n("depth"),pv:t.slice(t.indexOf("pv")+1)};
  if(k===1){cache[job.fen]={...job.lines[1],second:job.lines[2]?.cp,done:0};render();}
 }else if(t[0]==="bestmove"){
  const j=job;job=null;
  if(!j.cancel){
   if(j.play){if(compTurn()&&pos[view].fen===j.fen)play(t[1]);}
   else cache[j.fen]={...(cache[j.fen]||{cp:0,pv:[t[1]],d:j.depth}),second:j.lines[2]?.cp,done:j.depth};
  }
  render();pump();
 }
}
const win=(cp,c)=>100/(1+Math.exp(-.00368*(c==="w"?cp:-cp)));
function classify(i){
 const a=info(i),b=info(i+1);if(!(a?.done&&b?.done))return null;
 const m=moves[i],p=pos[i],c=turn(p.fen),before=win(a.cp,c),after=win(b.cp,c),loss=Math.max(0,before-after);
 const best=a.pv?.[0]===m.uci,to=m.uci.slice(2,4);
 const moved=piece(p.fen,m.uci),got=piece(p.fen,to);
 const sac=V[moved.toLowerCase()]-(got?V[got.toLowerCase()]:0)>=2&&pos[i+1].legal.some(u=>u.slice(2,4)===to);
 const only=a.second!==undefined&&before-win(a.second,c)>=12;
 let r;
 if(p.legal.length===1)r=["○","Good","Forced: the only legal move."];
 else if(sac&&loss<=2&&after>=45&&before<90)r=["!!","Brilliant","A sound material sacrifice."];
 else if(best&&only)r=["!","Great","The only move that keeps the evaluation."];
 else if(best)r=["★","Best","Matches the engine's first choice."];
 else if(loss<=2)r=["✓","Excellent","Almost as strong as the best move."];
 else if(loss<=5)r=["○","Good","A small concession."];
 else r=loss<=10?["?!","Inaccuracy"]:loss<=20?["?","Mistake"]:["??","Blunder"];
 if(loss>5)r[2]=(before>80&&after<65?"Missed a winning chance. ":"")+`Winning chances fell ${loss.toFixed(0)}%.`;
 const cpl=Math.min(1000,Math.max(0,(a.cp-b.cp)*(c==="w"?1:-1)));
 return{icon:r[0],name:r[1],why:r[2],loss,cpl,c,best:a.pv?.[0]};
}
const san=(f,u)=>u?new ChessGame(f).san_of(u):"";
function line(f,pv){const g=new ChessGame(f),out=[];for(const u of pv.slice(0,8)){const x=g.make_uci(u);if(!x)break;out.push(x.san);}return out.join(" ");}
function beep(){if(!sound)return;const a=beep.a||=new AudioContext(),o=a.createOscillator(),g=a.createGain();o.connect(g).connect(a.destination);o.frequency.value=330;g.gain.value=.08;o.start();o.stop(a.currentTime+.06);}
function play(uci){
 const g=new ChessGame(pos[view].fen),x=g.make_uci(uci);if(!x)return;
 moves=moves.slice(0,view);moves.push({uci,san:x.san});redo=[];view=moves.length;sel=null;rebuild();beep();render();pump();
 $("bd").querySelector(`[data-q="${uci.slice(2,4)}"] span`)?.animate([{transform:"scale(1.3)"},{transform:"none"}],180);
 if(pos[view].over)$("rv").open=true;
}
function tryMove(from,to){
 const l=pos[view].legal.filter(u=>u.startsWith(from+to));if(!l.length)return false;
 if(l.length>1){$("pro").showModal();$("pro").onclick=e=>{if(e.target.dataset.p){$("pro").close();play(from+to+e.target.dataset.p);}};}else play(l[0]);
 return true;
}
const xy=q=>{let x=F.indexOf(q[0]),y=8-q[1];return flip?[7-x,7-y]:[x,y];};
function render(){
 const p=pos[view],d=info(view),last=view?moves[view-1].uci:"",best=!p.over&&d?.pv?.[0];
 [...$("bd").children].forEach((el,k)=>{
  const x=k%8,y=k>>3,q=flip?F[7-x]+(y+1):F[x]+(8-y),c=piece(p.fen,q);
  el.dataset.q=q;
  el.className="s"+((x+y)%2?" d":"")+(last.includes(q)&&last?" last":"")+(sel===q?" sel":"")+(sel&&p.legal.some(u=>u.startsWith(sel+q))?" to":"")+(sel&&piece(p.fen,q)&&p.legal.some(u=>u.startsWith(sel+q))?" capture":"")+(p.check&&c===(turn(p.fen)==="w"?"K":"k")?" chk":"");
  el.innerHTML=(c?`<span class="${c<"a"?"wp":"bp"}">${G[c.toLowerCase()]}\uFE0E</span>`:"")+(y===7||x===0?`<small>${x===0?q[1]:""}${y===7?q[0]:""}</small>`:"");
 });
 const show=arrows&&best,a=$("ar"),h=$("hd");a.style.display=h.style.display=show?"":"none";
 $("info").style.display=arrows?"":"none";
 if(show){const[s,t]=[xy(best.slice(0,2)),xy(best.slice(2,4))];a.setAttribute("x1",s[0]+.5);a.setAttribute("y1",s[1]+.5);a.setAttribute("x2",t[0]+.5);a.setAttribute("y2",t[1]+.5);h.setAttribute("cx",t[0]+.5);h.setAttribute("cy",t[1]+.5);}
 $("b").classList.toggle("flip",flip);
 let ev="…";
 if(d){ev=Math.abs(d.cp)>9000?(d.end?(d.cp>0?"1-0":"0-1"):(d.cp>0?"":"-")+"M"+Math.abs(d.mate)):(d.cp>0?"+":"")+(d.cp/100).toFixed(1);$("fill").style.height=win(d.cp,"w")+"%";}
 $("ev").textContent=ev;
 $("st").textContent=err||(p.over?`${p.over.result}, ${p.over.reason}`:`${turn(p.fen)==="w"?"White":"Black"} to move${p.check?", check":""}. ${!ready?"Loading engine…":job?"Calculating…":"Analysis ready."}`);
 $("info").innerHTML=best?`Best move: <b>${san(p.fen,best)}</b> (depth ${d.d})<br>Continuation: ${line(p.fen,d.pv)}`:"";
 const c=view?classify(view-1):null;
 $("cls").innerHTML=c?`<b>${c.icon} ${moves[view-1].san}: ${c.name}.</b> ${c.why}${c.name!=="Best"&&c.best!==moves[view-1].uci?" Best was "+san(pos[view-1].fen,c.best)+".":""}`:view?"Classifying last move…":"";
 const all=moves.map((_,i)=>classify(i));
 $("hist").innerHTML=moves.map((m,i)=>`<button data-v="${i+1}" class="${view===i+1?"cur":""}">${turn(pos[i].fen)==="w"?pos[i].fen.split(" ")[5]+".":"…"} ${m.san} ${all[i]?.icon||""}</button>`).join("");
 const side=s=>all.filter(x=>x&&x.c===s),avg=(l,f)=>l.length?(l.reduce((n,x)=>n+f(x),0)/l.length).toFixed(1):"-";
 const row=(n,f)=>`<tr><td>${n}<td>${f(side("w"))}<td>${f(side("b"))}`;
 $("rev").innerHTML=`<p>${all.filter(Boolean).length}/${moves.length} moves analysed</p><table><tr><th><th>White<th>Black`+row("Accuracy %",l=>avg(l,x=>Math.max(0,Math.min(100,103.17*Math.exp(-.0435*x.loss)-3.17))))+row("Avg. centipawn loss",l=>avg(l,x=>x.cpl))+["Brilliant","Great","Best","Excellent","Good","Inaccuracy","Mistake","Blunder"].map(n=>row(n,l=>l.filter(x=>x.name===n).length)).join("")+"</table>"+all.map((x,i)=>x&&x.loss>10?`<button data-v="${i+1}">${moves[i].san}${x.icon} best ${san(pos[i].fen,x.best)}</button>`:"").join("");
 $("undo").disabled=!moves.some((_,i)=>$("mode").value==="2"||turn(pos[i].fen)===human);$("redo").disabled=!redo.length;
}
function go(v){view=Math.max(0,Math.min(moves.length,v));sel=null;render();pump();}
function undo(){const g=[moves.pop()];rebuild();if($("mode").value==="c")while(moves.length&&turn(pos.at(-1).fen)!==human){g.unshift(moves.pop());rebuild();}redo.push(g);go(moves.length);}
function reset(f=START){start=f;moves=[];redo=[];view=0;sel=null;const c=$("col").value;human=c==="r"?"wb"[Math.random()*2|0]:c;if($("mode").value==="c")flip=human==="b";rebuild();render();pump();}
for(let i=0;i<64;i++)$("bd").append(document.createElement("div"));
let down=null;
$("bd").onpointerdown=e=>{
 const el=e.target.closest(".s");if(!el||compTurn())return;const q=el.dataset.q;el.releasePointerCapture?.(e.pointerId);
 if(sel&&tryMove(sel,q))return;
 const c=piece(pos[view].fen,q);sel=c&&(c<"a"?"w":"b")===turn(pos[view].fen)?q:null;down=sel;render();
};
document.onpointerup=e=>{const q=document.elementFromPoint(e.clientX,e.clientY)?.closest(".s")?.dataset.q;if(down&&q&&q!==down)tryMove(down,q);down=null;};
$("undo").onclick=undo;
$("redo").onclick=()=>{moves.push(...redo.pop());rebuild();go(moves.length);};
$("new").onclick=$("mode").onchange=$("col").onchange=()=>reset();
$("flip").onclick=()=>{flip=!flip;render();};
$("first").onclick=()=>go(0);$("prev").onclick=()=>go(view-1);$("next").onclick=()=>go(view+1);$("end").onclick=()=>go(moves.length);
$("hist").onclick=$("rev").onclick=e=>{const v=e.target.dataset.v;if(v)go(+v);};
$("dp").onchange=()=>{pump();render();};
$("deep").onclick=()=>{const s=$("dp"),n=Math.min(30,depth()+4);s.add(new Option(n));s.value=n;pump();render();};
$("arr").onclick=e=>{arrows=!arrows;e.target.textContent="Hints: "+(arrows?"on":"off");render();};
$("fs").onclick=async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen();}catch(e){$("st").textContent="Full screen is not available in this browser.";}}
document.addEventListener("fullscreenchange",()=>{$("fs").textContent=document.fullscreenElement?"⛶ Exit full screen":"⛶ Full screen";});
$("arr").textContent="Hints: "+(arrows?"on":"off");
$("snd").onclick=e=>{sound=!sound;e.target.textContent="Sound: "+(sound?"on":"off");};
$("thm").onclick=()=>document.body.classList.toggle("light");
$("pgnx").onclick=()=>{$("io").value=(start!==START?`[SetUp "1"]\n[FEN "${start}"]\n\n`:"")+moves.map((m,i)=>(turn(pos[i].fen)==="w"?pos[i].fen.split(" ")[5]+". ":i?"":pos[i].fen.split(" ")[5]+"... ")+m.san).join(" ")+" "+(pos.at(-1).over?.result||"*");};
$("pgni").onclick=()=>{try{
 const t=$("io").value,f=t.match(/\[FEN "([^"]+)"/)?.[1]||START,g=new ChessGame(f),list=[];
 let b=t.replace(/\[[^\]]*\]|\{[^}]*\}|;.*|\$\d+/g," ");while(/\([^()]*\)/.test(b))b=b.replace(/\([^()]*\)/g," ");
 for(const s of b.replace(/\d+\.+|1-0|0-1|1\/2-1\/2|\*|[!?]/g," ").trim().split(/\s+/).filter(Boolean)){const x=g.make_san(s);if(!x)throw Error("Illegal move "+s);list.push({uci:x.uci,san:x.san});}
 $("mode").value="2";reset(f);moves=list;rebuild();go(0);
}catch(e){alert(e.message);}};
$("fenx").onclick=()=>{$("io").value=pos[view].fen;navigator.clipboard?.writeText(pos[view].fen);};
$("feni").onclick=()=>{try{const f=$("io").value.trim();new ChessGame(f);$("mode").value="2";reset(f);}catch(e){alert(e.message);}};
reset();
try{
 eng=new Worker("engine/stockfish.js");
 eng.onmessage=e=>String(e.data).split("\n").forEach(onLine);
 eng.onerror=()=>{ready=false;err="Engine not loaded. Add the files to engine/ and start the local server (see README).";render();};
 eng.postMessage("uci");
}catch(e){err="Open this app through the local server (see README).";render();}
