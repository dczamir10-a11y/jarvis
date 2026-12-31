'use strict';

/**
 * Small app maker for J.A.R.V.I.S.
 * Two ways to make an app:
 *   1. A fixed list of templates (notes, to-do, calculator and so on).
 *   2. A new app written by Jarvis's brain for any idea you describe.
 * Every app is one self-contained page saved under data/apps/. A new app
 * (kind "custom") is cleaned here and served in a sandbox, so it cannot
 * touch the Jarvis page or the network.
 */

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const APP_DIR = path.join(__dirname, 'data', 'apps');
const INDEX_FILE = path.join(APP_DIR, 'apps.json');
const MAX_APPS = 60;

const APP_KINDS = {
  notes: {
    title: 'Notes',
    aliases: ['notes', 'note', 'notes app', 'notepad', 'note pad', 'memo', 'memopad', 'journal', 'diary', 'take notes', 'taking notes']
  },
  todo: {
    title: 'To-Do List',
    aliases: ['to do', 'to-do', 'todo', 'to do list', 'to-do list', 'todo list', 'task list', 'tasks', 'checklist', 'shopping list']
  },
  calculator: {
    title: 'Calculator',
    aliases: ['calculator', 'calc', 'adding machine']
  },
  stopwatch: {
    title: 'Stopwatch',
    aliases: ['stopwatch', 'stop watch', 'timer for laps']
  },
  timer: {
    title: 'Countdown Timer',
    aliases: ['timer', 'countdown', 'countdown timer', 'kitchen timer', 'egg timer', 'pomodoro', 'pomodoro timer', 'focus timer']
  },
  dice: {
    title: 'Dice Roller',
    aliases: ['dice', 'die', 'dice roller', 'dice roll', 'random dice']
  },
  coin: {
    title: 'Coin Flip',
    aliases: ['coin', 'coin flip', 'coin toss', 'heads or tails', 'heads and tails']
  },
  paint: {
    title: 'Drawing Pad',
    aliases: ['drawing pad', 'drawing app', 'drawing', 'draw', 'paint', 'paint app', 'sketch pad', 'sketch', 'whiteboard', 'doodle', 'doodle pad']
  },
  formulas: {
    title: 'Formula Helper',
    aliases: ['formula', 'formulas', 'formula sheet', 'formula helper', 'equation', 'equations', 'physics formulas', 'math formulas', 'formula book', 'formula card']
  },
  suit: {
    title: 'Suit Build Plan',
    aliases: ['suit', 'suit build', 'suit builder', 'suit build plan', 'suit plan', 'armor', 'armour', 'iron man suit', 'ironman suit', 'exosuit', 'exo suit', 'costume', 'suit project']
  }
};

const BASE_CSS = `
*{box-sizing:border-box}
html,body{margin:0;min-height:100%}
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:radial-gradient(1200px 700px at 50% -10%,#0e2338 0%,#050b14 55%,#03070d 100%);color:#e8f4ff;min-height:100vh;display:flex;flex-direction:column;align-items:center;padding:24px 16px 40px}
h1{font-size:20px;font-weight:600;letter-spacing:.04em;margin:0 0 4px;color:#bfeaff;text-align:center}
.sub{font-size:12px;color:#7fa7c4;margin:0 0 18px;text-align:center}
.card{width:100%;max-width:520px;background:rgba(8,20,34,.86);border:1px solid rgba(110,220,255,.22);border-radius:16px;padding:18px;box-shadow:0 18px 50px rgba(0,0,0,.45)}
button{font:inherit;color:#e8f4ff;background:rgba(110,220,255,.1);border:1px solid rgba(110,220,255,.28);border-radius:10px;padding:9px 14px;cursor:pointer}
button:hover{background:rgba(110,220,255,.2)}
button.primary{background:#63c8ff;border-color:#63c8ff;color:#03121f;font-weight:600}
button.primary:hover{background:#8fdcff}
input,textarea{font:inherit;color:#e8f4ff;background:rgba(3,10,20,.8);border:1px solid rgba(110,220,255,.25);border-radius:10px;padding:10px 12px;outline:none}
input:focus,textarea:focus{border-color:#63c8ff}
.foot{font-size:11px;color:#5d819c;margin-top:16px;text-align:center}
`;

function page(extraCss, body, script) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Made by Jarvis</title>
<style>${BASE_CSS}${extraCss}</style>
</head>
<body>
${body}
<p class="foot">Made by Jarvis</p>
<script>${script}</script>
</body>
</html>
`;
}

const TEMPLATES = {
  notes() {
    return page(
      `.notes{width:100%;min-height:300px;resize:vertical;line-height:1.5}
.row{display:flex;gap:8px;align-items:center;justify-content:space-between;margin-top:12px}
.status{font-size:12px;color:#7fa7c4}`,
      `<h1>Notes</h1>
<p class="sub">Your notes save in this browser by themselves.</p>
<div class="card">
  <textarea id="note" class="notes" placeholder="Write your notes here…" aria-label="Notes"></textarea>
  <div class="row"><span id="status" class="status">Saved</span><button id="clear" type="button">Clear notes</button></div>
</div>`,
      `(function(){
  var box=document.getElementById('note'),status=document.getElementById('status');
  var key='jarvis-notes-v1';
  try{box.value=localStorage.getItem(key)||'';}catch(e){}
  var t=0;
  box.addEventListener('input',function(){
    status.textContent='Saving…';
    clearTimeout(t);
    t=setTimeout(function(){
      try{localStorage.setItem(key,box.value);status.textContent='Saved';}catch(e){status.textContent='Cannot save in this browser.';}
    },250);
  });
  document.getElementById('clear').addEventListener('click',function(){
    if(!box.value||confirm('Clear all notes?')){box.value='';try{localStorage.removeItem(key);}catch(e){}status.textContent='Saved';box.focus();}
  });
})();`
    );
  },

  todo() {
    return page(
      `.add{display:flex;gap:8px}
.add input{flex:1;min-width:0}
ul{list-style:none;margin:14px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
li{display:flex;align-items:center;gap:10px;background:rgba(110,220,255,.07);border:1px solid rgba(110,220,255,.16);border-radius:10px;padding:9px 10px}
li label{flex:1;min-width:0;word-break:break-word;cursor:pointer}
li.done label{opacity:.5;text-decoration:line-through}
li .del{padding:4px 9px;background:none;border-color:transparent;color:#ff9c9c}
li .del:hover{background:rgba(255,120,120,.14)}
.empty{font-size:13px;color:#7fa7c4;margin:14px 0 0;text-align:center}
.count{font-size:12px;color:#7fa7c4;margin:12px 0 0}`,
      `<h1>To-Do List</h1>
<p class="sub">Tick a task when it is done. Your list saves in this browser.</p>
<div class="card">
  <div class="add"><input id="text" type="text" placeholder="Add a task…" aria-label="New task" maxlength="160"><button id="add" class="primary" type="button">Add</button></div>
  <ul id="list"></ul>
  <p id="empty" class="empty">No tasks yet.</p>
  <p id="count" class="count"></p>
</div>`,
      `(function(){
  var key='jarvis-todo-v1';
  var items=[];
  try{items=JSON.parse(localStorage.getItem(key)||'[]')||[];}catch(e){items=[];}
  if(!Array.isArray(items))items=[];
  var list=document.getElementById('list'),input=document.getElementById('text'),empty=document.getElementById('empty'),count=document.getElementById('count');
  function save(){try{localStorage.setItem(key,JSON.stringify(items));}catch(e){}}
  function draw(){
    list.innerHTML='';
    items.forEach(function(it,i){
      var li=document.createElement('li');if(it.done)li.className='done';
      var cb=document.createElement('input');cb.type='checkbox';cb.checked=!!it.done;cb.setAttribute('aria-label','Task done');
      cb.addEventListener('change',function(){items[i].done=cb.checked;save();draw();});
      var label=document.createElement('label');label.textContent=it.text;
      var del=document.createElement('button');del.type='button';del.className='del';del.textContent='×';del.setAttribute('aria-label','Remove task');
      del.addEventListener('click',function(){items.splice(i,1);save();draw();});
      li.appendChild(cb);li.appendChild(label);li.appendChild(del);list.appendChild(li);
    });
    empty.hidden=items.length>0;
    var left=items.filter(function(x){return !x.done;}).length;
    count.textContent=items.length?left+' left · '+items.length+' total':'';
  }
  function add(){
    var v=input.value.trim();if(!v)return;
    items.push({text:v,done:false});input.value='';save();draw();input.focus();
  }
  document.getElementById('add').addEventListener('click',add);
  input.addEventListener('keydown',function(e){if(e.key==='Enter')add();});
  draw();
})();`
    );
  },

  calculator() {
    const keys = [
      ['C', 'clear'], ['⌫', 'back'], ['%', 'percent'], ['÷', 'op'],
      ['7', 'num'], ['8', 'num'], ['9', 'num'], ['×', 'op'],
      ['4', 'num'], ['5', 'num'], ['6', 'num'], ['−', 'op'],
      ['1', 'num'], ['2', 'num'], ['3', 'num'], ['+', 'op'],
      ['0', 'num'], ['.', 'num'], ['±', 'sign'], ['=', 'eq']
    ];
    const buttons = keys.map(([label, act]) => {
      const cls = act === 'eq' ? 'primary eq' : act === 'op' ? 'op' : '';
      return `<button type="button" class="${cls}" data-act="${act}" data-val="${label}">${label}</button>`;
    }).join('\n    ');
    return page(
      `.calc{width:100%;max-width:340px}
.screen{background:rgba(2,8,16,.9);border:1px solid rgba(110,220,255,.25);border-radius:12px;padding:14px;text-align:right;margin-bottom:12px;overflow:hidden}
.small{font-size:12px;color:#7fa7c4;height:16px;white-space:nowrap;overflow:hidden}
.out{font-size:34px;font-weight:600;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pad{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.pad button{padding:14px 0;font-size:18px;border-radius:12px}
.pad .op{background:rgba(110,220,255,.16)}
.pad .eq{font-size:20px}`,
      `<h1>Calculator</h1>
<p class="sub">Tap the keys or use your keyboard.</p>
<div class="card calc">
  <div class="screen"><div id="small" class="small"></div><div id="out" class="out" aria-live="polite">0</div></div>
  <div class="pad" id="pad">
    ${buttons}
  </div>
</div>`,
      `(function(){
  var out=document.getElementById('out'),small=document.getElementById('small');
  var cur='0',prev=null,op=null,fresh=true;
  var ops={'+':function(a,b){return a+b;},'−':function(a,b){return a-b;},'×':function(a,b){return a*b;},'÷':function(a,b){return b===0?NaN:a/b;}};
  function fmt(n){
    if(!isFinite(n))return 'Error';
    var r=Math.round(n*1e10)/1e10;
    var s=String(r);
    return s.length>14?String(Number(r.toPrecision(10))):s;
  }
  function show(){
    out.textContent=cur==='Error'?cur:(cur.length>14?String(Number(Number(cur).toPrecision(10))):cur);
    small.textContent=prev===null?'':fmt(prev)+' '+(op||'');
  }
  function digit(d){
    if(cur==='Error'){cur='0';fresh=true;}
    if(fresh){cur=d==='.'?'0.':d;fresh=false;}
    else if(d==='.'){if(cur.indexOf('.')<0)cur+='.';}
    else{cur=cur==='0'?d:cur+d;}
    show();
  }
  function doOp(next){
    if(cur==='Error')return;
    var v=Number(cur);
    if(op!==null&&prev!==null&&!fresh){
      v=ops[op](prev,v);cur=fmt(v);prev=null;
      if(cur==='Error'){op=null;small.textContent='';show();return;}
    }
    prev=op===null?Number(cur):(prev===null?Number(cur):prev);
    if(op===null&&fresh===false)prev=Number(cur);
    op=next;fresh=true;show();
  }
  function equals(){
    if(op===null||prev===null||cur==='Error')return;
    var v=ops[op](prev,Number(cur));
    cur=fmt(v);prev=null;op=null;fresh=true;show();
  }
  function press(act,val){
    if(act==='num')digit(val);
    else if(act==='clear'){cur='0';prev=null;op=null;fresh=true;show();}
    else if(act==='back'){if(cur!=='Error'){cur=cur.length>1?cur.slice(0,-1):'0';if(cur==='0')fresh=true;}show();}
    else if(act==='sign'){if(cur!=='Error'&&cur!=='0'){cur=cur.charAt(0)==='-'?cur.slice(1):'-'+cur;show();}}
    else if(act==='percent'){if(cur!=='Error'){cur=fmt(Number(cur)/100);fresh=true;show();}}
    else if(act==='op'){doOp(val);}
    else if(act==='eq'){equals();}
  }
  document.getElementById('pad').addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b)return;press(b.dataset.act,b.dataset.val);
  });
  document.addEventListener('keydown',function(e){
    var k=e.key;
    if(/^[0-9.]$/.test(k))press('num',k);
    else if(k==='+'||k==='-')press('op',k==='-'?'−':'+');
    else if(k==='*')press('op','×');
    else if(k==='/'){e.preventDefault();press('op','÷');}
    else if(k==='Enter'||k==='=')press('eq','=');
    else if(k==='Backspace')press('back','');
    else if(k==='Escape')press('clear','');
    else if(k==='%')press('percent','%');
  });
  show();
})();`
    );
  },

  stopwatch() {
    return page(
      `.time{font-size:56px;font-weight:600;text-align:center;font-variant-numeric:tabular-nums;letter-spacing:.02em;margin:10px 0 18px;color:#eaf7ff}
.controls{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.laps{list-style:none;margin:18px 0 0;padding:0;max-height:220px;overflow:auto;font-variant-numeric:tabular-nums}
.laps li{display:flex;justify-content:space-between;padding:7px 4px;border-bottom:1px solid rgba(110,220,255,.12);font-size:14px}
.laps li span:first-child{color:#7fa7c4}`,
      `<h1>Stopwatch</h1>
<p class="sub">Measures time up. Press Lap to record a split.</p>
<div class="card">
  <div id="time" class="time" aria-live="off">00:00.00</div>
  <div class="controls">
    <button id="start" class="primary" type="button">Start</button>
    <button id="lap" type="button" disabled>Lap</button>
    <button id="reset" type="button">Reset</button>
  </div>
  <ul id="laps" class="laps"></ul>
</div>`,
      `(function(){
  var el=document.getElementById('time'),startBtn=document.getElementById('start'),lapBtn=document.getElementById('lap'),resetBtn=document.getElementById('reset'),lapsEl=document.getElementById('laps');
  var running=false,startAt=0,elapsed=0,timer=0,laps=[],lastLap=0;
  function now(){return Date.now();}
  function fmt(ms){
    ms=Math.max(0,ms);
    var m=Math.floor(ms/60000),s=Math.floor(ms%60000/1000),cs=Math.floor(ms%1000/10);
    return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+'.'+String(cs).padStart(2,'0');
  }
  function total(){return elapsed+(running?now()-startAt:0);}
  function tick(){el.textContent=fmt(total());}
  function drawLaps(){
    lapsEl.innerHTML='';
    laps.forEach(function(ms,i){
      var li=document.createElement('li');
      var a=document.createElement('span');a.textContent='Lap '+(laps.length-i);
      var b=document.createElement('span');b.textContent=fmt(ms);
      li.appendChild(a);li.appendChild(b);lapsEl.appendChild(li);
    });
  }
  startBtn.addEventListener('click',function(){
    if(running){elapsed=total();running=false;clearInterval(timer);startBtn.textContent='Start';lapBtn.disabled=true;}
    else{startAt=now();running=true;timer=setInterval(tick,16);startBtn.textContent='Stop';lapBtn.disabled=false;}
    tick();
  });
  lapBtn.addEventListener('click',function(){
    if(!running)return;
    var t=total();laps.unshift(t-lastLap);lastLap=t;drawLaps();
  });
  resetBtn.addEventListener('click',function(){
    running=false;clearInterval(timer);elapsed=0;lastLap=0;laps=[];
    startBtn.textContent='Start';lapBtn.disabled=true;drawLaps();el.textContent='00:00.00';
  });
})();`
    );
  },

  timer() {
    return page(
      `.time{font-size:60px;font-weight:600;text-align:center;font-variant-numeric:tabular-nums;margin:8px 0 16px;color:#eaf7ff}
.presets{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-bottom:14px}
.row{display:flex;gap:8px;justify-content:center;align-items:center;flex-wrap:wrap}
.row input{width:88px;text-align:center}
.hint{font-size:12px;color:#7fa7c4;text-align:center;margin:12px 0 0}
.done .time{color:#ffcf7a}`,
      `<h1>Countdown Timer</h1>
<p class="sub">Pick a time. Jarvis will sound a beep when it reaches zero.</p>
<div class="card" id="card">
  <div id="time" class="time" aria-live="polite">05:00</div>
  <div class="presets">
    <button type="button" data-min="1">1 min</button>
    <button type="button" data-min="5">5 min</button>
    <button type="button" data-min="10">10 min</button>
    <button type="button" data-min="25">25 min</button>
  </div>
  <div class="row">
    <input id="mins" type="number" min="0" max="600" value="5" aria-label="Minutes"><span>min</span>
    <input id="secs" type="number" min="0" max="59" value="0" aria-label="Seconds"><span>sec</span>
    <button id="set" type="button">Set</button>
  </div>
  <div class="row" style="margin-top:12px">
    <button id="start" class="primary" type="button">Start</button>
    <button id="reset" type="button">Reset</button>
  </div>
  <p id="hint" class="hint">Keep this tab open while the timer runs.</p>
</div>`,
      `(function(){
  var el=document.getElementById('time'),card=document.getElementById('card'),mins=document.getElementById('mins'),secs=document.getElementById('secs');
  var startBtn=document.getElementById('start'),resetBtn=document.getElementById('reset'),setBtn=document.getElementById('set');
  var total=300,left=300,running=false,startAt=0,timer=0;
  function fmt(ms){
    var s=Math.max(0,Math.ceil(ms/1000));
    return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
  }
  function draw(){el.textContent=fmt(left);}
  function beep(){
    try{
      var C=window.AudioContext||window.webkitAudioContext;if(!C)return;
      var ctx=new C();
      [0,0.28,0.56].forEach(function(t){
        var o=ctx.createOscillator(),g=ctx.createGain();
        o.type='sine';o.frequency.value=880;g.gain.value=0.18;
        o.connect(g);g.connect(ctx.destination);o.start(ctx.currentTime+t);o.stop(ctx.currentTime+t+0.2);
      });
    }catch(e){}
  }
  function finish(){
    running=false;clearInterval(timer);left=0;draw();card.classList.add('done');
    startBtn.textContent='Start';document.getElementById('hint').textContent='Time is up!';beep();
  }
  function tick(){
    left=Math.max(0,total-(Date.now()-startAt));draw();
    if(left<=0)finish();
  }
  function readInputs(){
    var m=Math.max(0,Math.min(600,parseInt(mins.value,10)||0));
    var s=Math.max(0,Math.min(59,parseInt(secs.value,10)||0));
    total=m*60+s;
    if(total<=0){total=60;m=1;s=0;}
    left=total*1000;card.classList.remove('done');document.getElementById('hint').textContent='Keep this tab open while the timer runs.';
    draw();
  }
  startBtn.addEventListener('click',function(){
    if(running){total=left;running=false;clearInterval(timer);startBtn.textContent='Start';return;}
    if(left<=0)readInputs();
    startAt=Date.now();running=true;startBtn.textContent='Pause';card.classList.remove('done');timer=setInterval(tick,250);
  });
  resetBtn.addEventListener('click',function(){running=false;clearInterval(timer);readInputs();startBtn.textContent='Start';});
  setBtn.addEventListener('click',function(){running=false;clearInterval(timer);readInputs();startBtn.textContent='Start';});
  document.querySelectorAll('.presets button').forEach(function(b){
    b.addEventListener('click',function(){mins.value=b.dataset.min;secs.value=0;running=false;clearInterval(timer);readInputs();startBtn.textContent='Start';});
  });
  draw();
})();`
    );
  },

  dice() {
    return page(
      `.dice{display:flex;gap:18px;justify-content:center;flex-wrap:wrap;margin:22px 0;min-height:100px;align-items:center}
.die{font-size:86px;line-height:1;color:#8fdcff;text-shadow:0 0 26px rgba(99,200,255,.55);user-select:none}
.row{display:flex;gap:10px;justify-content:center;align-items:center;flex-wrap:wrap}
.total{text-align:center;font-size:14px;color:#7fa7c4;min-height:20px}
select{font:inherit;color:#e8f4ff;background:rgba(3,10,20,.8);border:1px solid rgba(110,220,255,.25);border-radius:10px;padding:9px 10px}`,
      `<h1>Dice Roller</h1>
<p class="sub">Roll one to three dice.</p>
<div class="card">
  <div id="dice" class="dice" aria-live="polite"></div>
  <div class="row">
    <select id="count" aria-label="Number of dice"><option value="1">1 die</option><option value="2" selected>2 dice</option><option value="3">3 dice</option></select>
    <button id="roll" class="primary" type="button">Roll</button>
  </div>
  <p id="total" class="total"></p>
</div>`,
      `(function(){
  var faces=['⚀','⚁','⚂','⚃','⚄','⚅'];
  var box=document.getElementById('dice'),totalEl=document.getElementById('total'),count=document.getElementById('count');
  function roll(){
    var n=parseInt(count.value,10)||1,sum=0;box.innerHTML='';
    for(var i=0;i<n;i++){
      var v=1+Math.floor(Math.random()*6);sum+=v;
      var d=document.createElement('span');d.className='die';d.textContent=faces[v-1];d.setAttribute('aria-label',v);box.appendChild(d);
    }
    totalEl.textContent=n>1?('Total: '+sum):('You rolled '+sum);
  }
  document.getElementById('roll').addEventListener('click',roll);
  roll();
})();`
    );
  },

  coin() {
    return page(
      `.coin{width:150px;height:150px;border-radius:50%;margin:16px auto 18px;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:700;letter-spacing:.06em;color:#04131f;background:radial-gradient(circle at 35% 30%,#ffe9a8,#f0b53c 60%,#b97a12);box-shadow:0 0 34px rgba(240,181,60,.35);transition:transform .25s}
.coin.flip{animation:spin .55s ease-in-out}
@keyframes spin{0%{transform:rotateY(0)}50%{transform:rotateY(180deg) scale(1.06)}100%{transform:rotateY(360deg)}}
.row{display:flex;gap:10px;justify-content:center}
.count{text-align:center;font-size:13px;color:#7fa7c4;margin:14px 0 0;min-height:18px}`,
      `<h1>Coin Flip</h1>
<p class="sub">Heads or tails? Let the coin decide.</p>
<div class="card">
  <div id="coin" class="coin" aria-live="polite">HEADS</div>
  <div class="row"><button id="flip" class="primary" type="button">Flip the coin</button></div>
  <p id="count" class="count"></p>
</div>`,
      `(function(){
  var coin=document.getElementById('coin'),btn=document.getElementById('flip'),countEl=document.getElementById('count');
  var h=0,t=0,busy=false;
  function flip(){
    if(busy)return;busy=true;
    coin.classList.remove('flip');void coin.offsetWidth;coin.classList.add('flip');
    setTimeout(function(){
      var heads=Math.random()<0.5;
      if(heads)h++;else t++;
      coin.textContent=heads?'HEADS':'TAILS';
      countEl.textContent='Heads: '+h+' · Tails: '+t;
      busy=false;
    },280);
  }
  btn.addEventListener('click',flip);
})();`
    );
  },

  paint() {
    return page(
      `body{padding:16px 12px 24px}
.wrap{width:100%;max-width:900px}
.tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 10px;justify-content:center}
.tools label{font-size:13px;color:#9fc4dd;display:flex;align-items:center;gap:6px}
input[type=color]{padding:2px;width:44px;height:36px;background:none}
input[type=range]{padding:0;width:110px}
canvas{display:block;width:100%;height:auto;aspect-ratio:16/10;background:#f7fbff;border-radius:12px;border:1px solid rgba(110,220,255,.25);touch-action:none;cursor:crosshair}`,
      `<div class="wrap">
  <h1>Drawing Pad</h1>
  <p class="sub">Draw with the mouse, finger or stylus.</p>
  <div class="tools">
    <label>Colour <input id="color" type="color" value="#63c8ff" aria-label="Colour"></label>
    <label>Size <input id="size" type="range" min="1" max="40" value="6" aria-label="Brush size"></label>
    <button id="eraser" type="button">Eraser</button>
    <button id="clear" type="button">Clear</button>
    <button id="save" class="primary" type="button">Save picture</button>
  </div>
  <canvas id="pad" width="1280" height="800" aria-label="Drawing area"></canvas>
</div>`,
      `(function(){
  var c=document.getElementById('pad'),g=c.getContext('2d');
  var color=document.getElementById('color'),size=document.getElementById('size'),eraser=document.getElementById('eraser');
  g.fillStyle='#f7fbff';g.fillRect(0,0,c.width,c.height);
  g.lineCap='round';g.lineJoin='round';
  var drawing=false,last=null,erase=false;
  function pos(e){
    var r=c.getBoundingClientRect();
    return {x:(e.clientX-r.left)*c.width/r.width,y:(e.clientY-r.top)*c.height/r.height};
  }
  function strokeStyle(){g.strokeStyle=erase?'#f7fbff':color.value;g.lineWidth=parseInt(size.value,10)*(erase?2:1);}
  c.addEventListener('pointerdown',function(e){
    drawing=true;last=pos(e);c.setPointerCapture(e.pointerId);
    strokeStyle();g.beginPath();g.arc(last.x,last.y,g.lineWidth/2,0,Math.PI*2);g.fillStyle=g.strokeStyle;g.fill();
  });
  c.addEventListener('pointermove',function(e){
    if(!drawing)return;var p=pos(e);strokeStyle();
    g.beginPath();g.moveTo(last.x,last.y);g.lineTo(p.x,p.y);g.stroke();last=p;
  });
  function stop(){drawing=false;last=null;}
  c.addEventListener('pointerup',stop);c.addEventListener('pointercancel',stop);c.addEventListener('pointerleave',stop);
  eraser.addEventListener('click',function(){erase=!erase;eraser.textContent=erase?'Pen':'Eraser';eraser.classList.toggle('primary',erase);});
  document.getElementById('clear').addEventListener('click',function(){
    if(!confirm('Clear the whole drawing?'))return;
    g.fillStyle='#f7fbff';g.fillRect(0,0,c.width,c.height);
  });
  document.getElementById('save').addEventListener('click',function(){
    var a=document.createElement('a');a.download='jarvis-drawing.png';a.href=c.toDataURL('image/png');a.click();
  });
})();`
    );
  },

  formulas() {
    return page(
      `select{width:100%;font:inherit;color:#e8f4ff;background:rgba(3,10,20,.8);border:1px solid rgba(110,220,255,.25);border-radius:10px;padding:10px 12px}
.fields{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}
.fld{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#9fc4dd}
.fld input{width:100%;min-width:0}
.res{margin-top:16px;text-align:center}
.big{font-size:30px;font-weight:600;color:#eaf7ff;word-break:break-word;min-height:38px}
.eq{font-size:13px;color:#7fa7c4;margin-top:6px}`,
      `<h1>Formula Helper</h1>
<p class="sub">Pick a formula, type your numbers, and read the answer.</p>
<div class="card">
  <select id="pick" aria-label="Choose a formula"></select>
  <div id="fields" class="fields"></div>
  <div class="res"><div id="out" class="big" aria-live="polite">Enter the numbers</div><div id="formula" class="eq"></div></div>
</div>`,
      `(function(){
  var F=[
    {g:'Mechanics',n:'Force (F = m × a)',f:'F = m × a',v:[['Mass (kg)'],['Acceleration (m/s²)']],u:'N',c:function(a){return a[0]*a[1];}},
    {g:'Mechanics',n:'Mass from force (m = F ÷ a)',f:'m = F ÷ a',v:[['Force (N)'],['Acceleration (m/s²)']],u:'kg',c:function(a){return a[0]/a[1];}},
    {g:'Mechanics',n:'Weight (W = m × g)',f:'W = m × g, g = 9.81',v:[['Mass (kg)']],u:'N',c:function(a){return a[0]*9.81;}},
    {g:'Mechanics',n:'Speed (v = d ÷ t)',f:'v = d ÷ t',v:[['Distance (m)'],['Time (s)']],u:'m/s',c:function(a){return a[0]/a[1];}},
    {g:'Mechanics',n:'Distance (d = v × t)',f:'d = v × t',v:[['Speed (m/s)'],['Time (s)']],u:'m',c:function(a){return a[0]*a[1];}},
    {g:'Mechanics',n:'Acceleration (a = (v − u) ÷ t)',f:'a = (v − u) ÷ t',v:[['Final speed (m/s)'],['Start speed (m/s)'],['Time (s)']],u:'m/s²',c:function(a){return (a[0]-a[1])/a[2];}},
    {g:'Mechanics',n:'Kinetic energy (KE = ½ × m × v²)',f:'KE = ½ × m × v²',v:[['Mass (kg)'],['Speed (m/s)']],u:'J',c:function(a){return 0.5*a[0]*a[1]*a[1];}},
    {g:'Mechanics',n:'Potential energy (PE = m × g × h)',f:'PE = m × g × h, g = 9.81',v:[['Mass (kg)'],['Height (m)']],u:'J',c:function(a){return a[0]*9.81*a[1];}},
    {g:'Mechanics',n:'Work (W = F × d)',f:'W = F × d',v:[['Force (N)'],['Distance (m)']],u:'J',c:function(a){return a[0]*a[1];}},
    {g:'Mechanics',n:'Power (P = W ÷ t)',f:'P = W ÷ t',v:[['Work (J)'],['Time (s)']],u:'W',c:function(a){return a[0]/a[1];}},
    {g:'Mechanics',n:'Torque (τ = F × r)',f:'τ = F × r',v:[['Force (N)'],['Lever arm (m)']],u:'N·m',c:function(a){return a[0]*a[1];}},
    {g:'Mechanics',n:'Pressure (P = F ÷ A)',f:'P = F ÷ A',v:[['Force (N)'],['Area (m²)']],u:'Pa',c:function(a){return a[0]/a[1];}},
    {g:'Mechanics',n:'Density (ρ = m ÷ V)',f:'ρ = m ÷ V',v:[['Mass (kg)'],['Volume (m³)']],u:'kg/m³',c:function(a){return a[0]/a[1];}},
    {g:'Mechanics',n:'Stress (σ = F ÷ A)',f:'σ = F ÷ A',v:[['Force (N)'],['Area (mm²)']],u:'N/mm²',c:function(a){return a[0]/a[1];}},
    {g:'Mechanics',n:'Momentum (p = m × v)',f:'p = m × v',v:[['Mass (kg)'],['Speed (m/s)']],u:'kg·m/s',c:function(a){return a[0]*a[1];}},
    {g:'Electricity',n:"Ohm's law: voltage (V = I × R)",f:'V = I × R',v:[['Current (A)'],['Resistance (Ω)']],u:'V',c:function(a){return a[0]*a[1];}},
    {g:'Electricity',n:"Ohm's law: current (I = V ÷ R)",f:'I = V ÷ R',v:[['Voltage (V)'],['Resistance (Ω)']],u:'A',c:function(a){return a[0]/a[1];}},
    {g:'Electricity',n:"Ohm's law: resistance (R = V ÷ I)",f:'R = V ÷ I',v:[['Voltage (V)'],['Current (A)']],u:'Ω',c:function(a){return a[0]/a[1];}},
    {g:'Electricity',n:'Power (P = V × I)',f:'P = V × I',v:[['Voltage (V)'],['Current (A)']],u:'W',c:function(a){return a[0]*a[1];}},
    {g:'Electricity',n:'Energy used (E = P × t)',f:'E = P × t',v:[['Power (W)'],['Time (hours)']],u:'Wh',c:function(a){return a[0]*a[1];}},
    {g:'Electricity',n:'Battery life (t = E ÷ P)',f:'t = E ÷ P',v:[['Battery energy (Wh)'],['Load (W)']],u:'hours',c:function(a){return a[0]/a[1];}},
    {g:'Electricity',n:'Resistors in series (R = R1 + R2)',f:'R = R1 + R2',v:[['R1 (Ω)'],['R2 (Ω)']],u:'Ω',c:function(a){return a[0]+a[1];}},
    {g:'Electricity',n:'Resistors in parallel',f:'R = R1 × R2 ÷ (R1 + R2)',v:[['R1 (Ω)'],['R2 (Ω)']],u:'Ω',c:function(a){return a[0]*a[1]/(a[0]+a[1]);}},
    {g:'Electricity',n:'Voltage divider (Vout = Vin × R2 ÷ (R1 + R2))',f:'Vout = Vin × R2 ÷ (R1 + R2)',v:[['Vin (V)'],['R1 (Ω)'],['R2 (Ω)']],u:'V',c:function(a){return a[0]*a[2]/(a[1]+a[2]);}}
  ];
  var sel=document.getElementById('pick'),fields=document.getElementById('fields'),out=document.getElementById('out'),fl=document.getElementById('formula');
  var groups=[];
  F.forEach(function(it){if(groups.indexOf(it.g)<0)groups.push(it.g);});
  groups.forEach(function(g){
    var og=document.createElement('optgroup');og.label=g;
    F.forEach(function(it,i){
      if(it.g!==g)return;
      var o=document.createElement('option');o.value=String(i);o.textContent=it.n;og.appendChild(o);
    });
    sel.appendChild(og);
  });
  function fmt(r){
    if(!isFinite(r))return 'Check the numbers';
    var x=Math.abs(r);
    if(x!==0&&(x>=1e9||x<1e-4))return r.toExponential(4);
    return String(Math.round(r*1e6)/1e6);
  }
  function calc(){
    var it=F[Number(sel.value)||0];
    var ins=fields.querySelectorAll('input');
    if(ins.length!==it.v.length)return;
    var vals=[];
    for(var k=0;k<ins.length;k++){
      var raw=ins[k].value.trim();
      if(raw===''){out.textContent='Enter the numbers';return;}
      var num=Number(raw);
      if(!isFinite(num)){out.textContent='Enter the numbers';return;}
      vals.push(num);
    }
    var r=it.c(vals);
    out.textContent=isFinite(r)?fmt(r)+' '+it.u:'Check the numbers';
  }
  function build(){
    var it=F[Number(sel.value)||0];
    fields.innerHTML='';fl.textContent=it.f;
    it.v.forEach(function(vv){
      var wrap=document.createElement('label');wrap.className='fld';
      var s=document.createElement('span');s.textContent=vv[0];
      var inp=document.createElement('input');inp.type='number';inp.step='any';inp.inputMode='decimal';
      wrap.appendChild(s);wrap.appendChild(inp);fields.appendChild(wrap);
    });
    calc();
  }
  sel.addEventListener('change',build);
  fields.addEventListener('input',calc);
  build();
})();`
    );
  },

  suit() {
    return page(
      `.h2{font-size:16px;margin:22px 0 2px}
.prog{height:10px;border-radius:99px;background:rgba(110,220,255,.12);overflow:hidden;margin-bottom:8px}
.bar{height:100%;width:0;background:linear-gradient(90deg,#2b8fd6,#8fdcff);transition:width .25s}
.cnt{font-size:12px;color:#7fa7c4;margin:0 0 4px}
.steps{list-style:none;margin:10px 0 0;padding:0;display:flex;flex-direction:column;gap:7px}
.steps li{display:flex;align-items:center;gap:10px;background:rgba(110,220,255,.07);border:1px solid rgba(110,220,255,.16);border-radius:10px;padding:8px 10px}
.steps label{flex:1;min-width:0;word-break:break-word;cursor:pointer;font-size:14px}
.steps li.done label{opacity:.5;text-decoration:line-through}
.steps .del{padding:3px 9px;background:none;border-color:transparent;color:#ff9c9c}
.steps .del:hover{background:rgba(255,120,120,.14)}
.add{display:flex;gap:8px;flex-wrap:wrap}
.add #pname{flex:1;min-width:120px}
.add #pcost{width:96px}
.safe{font-size:12px;color:#e8c07a;margin:16px 0 0;max-width:520px;text-align:center;line-height:1.5}`,
      `<h1>Suit Build Plan</h1>
<p class="sub">Tick each step as you finish it. Your progress saves in this browser.</p>
<div class="card">
  <div class="prog"><div id="bar" class="bar"></div></div>
  <p id="count" class="cnt"></p>
  <ul id="steps" class="steps"></ul>
</div>
<h1 class="h2">Parts and costs</h1>
<div class="card">
  <div class="add">
    <input id="pname" type="text" placeholder="Part name…" aria-label="Part name" maxlength="80">
    <input id="pcost" type="number" min="0" step="0.01" placeholder="Cost" aria-label="Cost">
    <button id="padd" class="primary" type="button">Add</button>
  </div>
  <ul id="parts" class="steps"></ul>
  <p id="total" class="cnt" style="margin-top:10px"></p>
</div>
<p class="safe">A real flying or powered suit is science fiction. This plan is for a costume or a learning project. Keep to low voltage. Ask a trained person about cutting tools, batteries, welding and mains power.</p>`,
      `(function(){
  var STEPS=['Plan and sketch the suit','Write the parts list and budget','Choose safe materials','Make the helmet and visor','Build the chest and back piece','Build the arms and hands','Build the legs and boots','Fit the frame and straps','Add low-voltage lights and screen','Add sounds and voice lines','Test fit, movement and range','Do a safety check and paint'];
  var key='jarvis-suit-v1';
  var state={done:[],parts:[]};
  try{
    var raw=JSON.parse(localStorage.getItem(key)||'null');
    if(raw&&Array.isArray(raw.done))state.done=raw.done;
    if(raw&&Array.isArray(raw.parts))state.parts=raw.parts;
  }catch(e){}
  while(state.done.length<STEPS.length)state.done.push(false);
  var stepsEl=document.getElementById('steps'),bar=document.getElementById('bar'),count=document.getElementById('count');
  var partsEl=document.getElementById('parts'),total=document.getElementById('total'),pname=document.getElementById('pname'),pcost=document.getElementById('pcost');
  function save(){try{localStorage.setItem(key,JSON.stringify(state));}catch(e){}}
  function drawSteps(){
    stepsEl.innerHTML='';
    var n=0;
    STEPS.forEach(function(txt,i){
      var li=document.createElement('li');if(state.done[i]){li.className='done';n++;}
      var cb=document.createElement('input');cb.type='checkbox';cb.checked=!!state.done[i];cb.setAttribute('aria-label','Step done');
      cb.addEventListener('change',function(){state.done[i]=cb.checked;save();drawSteps();});
      var lab=document.createElement('label');lab.textContent=(i+1)+'. '+txt;
      li.appendChild(cb);li.appendChild(lab);stepsEl.appendChild(li);
    });
    count.textContent=n+' of '+STEPS.length+' steps done';
    bar.style.width=Math.round(n/STEPS.length*100)+'%';
  }
  function drawParts(){
    partsEl.innerHTML='';
    var sum=0;
    state.parts.forEach(function(p,i){
      sum+=Number(p.c)||0;
      var li=document.createElement('li');
      var lab=document.createElement('label');lab.textContent=p.n;
      var c=document.createElement('span');c.textContent=(Number(p.c)||0).toFixed(2);
      var del=document.createElement('button');del.type='button';del.className='del';del.textContent='×';del.setAttribute('aria-label','Remove part');
      del.addEventListener('click',function(){state.parts.splice(i,1);save();drawParts();});
      li.appendChild(lab);li.appendChild(c);li.appendChild(del);partsEl.appendChild(li);
    });
    total.textContent=state.parts.length?('Total: '+sum.toFixed(2)):'No parts yet.';
  }
  function addPart(){
    var n=pname.value.trim();if(!n)return;
    var c=Number(pcost.value);
    state.parts.push({n:n.slice(0,80),c:isFinite(c)&&c>0?c:0});
    pname.value='';pcost.value='';save();drawParts();pname.focus();
  }
  document.getElementById('padd').addEventListener('click',addPart);
  pname.addEventListener('keydown',function(e){if(e.key==='Enter')addPart();});
  pcost.addEventListener('keydown',function(e){if(e.key==='Enter')addPart();});
  drawSteps();drawParts();
})();`
    );
  }
};

function listKinds() {
  return Object.keys(APP_KINDS).map((k) => ({ kind: k, title: APP_KINDS[k].title }));
}

function readIndex() {
  try {
    const parsed = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed.filter((a) => a && typeof a.id === 'string' && (TEMPLATES[a.kind] || a.kind === 'custom')) : [];
  } catch {
    return [];
  }
}

function writeIndex(list) {
  fs.mkdirSync(APP_DIR, { recursive: true });
  fs.writeFileSync(INDEX_FILE, JSON.stringify(list.slice(-MAX_APPS), null, 2));
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function cleanTitle(title) {
  const t = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return t || '';
}

function makeApp(kind, title) {
  const key = String(kind || '').toLowerCase().trim();
  if (!TEMPLATES[key]) return null;
  const text = cleanTitle(title) || APP_KINDS[key].title;
  const id = crypto.randomBytes(6).toString('hex');
  const app = { id, kind: key, title: text, createdAt: Date.now() };
  const html = TEMPLATES[key]().replace(/<title>[\s\S]*?<\/title>/, () => '<title>' + escapeHtml(text) + ' — made by Jarvis</title>');
  fs.mkdirSync(APP_DIR, { recursive: true });
  fs.writeFileSync(path.join(APP_DIR, id + '.html'), html);
  const list = readIndex();
  list.push(app);
  writeIndex(list);
  return app;
}

// Small in-memory storage for new apps. A sandboxed page has no localStorage,
// so this keeps code that uses it working (data lasts until the page is closed).
const CUSTOM_SHIM = '<script>(function(){try{window.localStorage.getItem("x");}catch(e){var m={};var s={getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null;},setItem:function(k,v){m[k]=String(v);},removeItem:function(k){delete m[k];},clear:function(){m={};},key:function(i){var ks=Object.keys(m);return i<ks.length?ks[i]:null;},get length(){return Object.keys(m).length;}};try{Object.defineProperty(window,"localStorage",{value:s,configurable:true});}catch(e2){}try{Object.defineProperty(window,"sessionStorage",{value:s,configurable:true});}catch(e2){}}})();</script>';

const MAX_CUSTOM_HTML = 200000;

// Small 3D engine (plain WebGL, no library, no network) put into 3D games.
// Jarvis's game code calls window.J3D.create(canvas), then w.box/w.sphere/w.render.
const THREE_D_ENGINE = `<script>(function(){
if (window.J3D) return;
function mul(a,b){var o=new Float32Array(16);for(var c=0;c<4;c++){for(var r=0;r<4;r++){o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];}}return o;}
function persp(fov,asp){var t=1/Math.tan(fov*Math.PI/360),o=new Float32Array(16);o[0]=t/asp;o[5]=t;o[10]=-1.002;o[11]=-1;o[14]=-0.2002;return o;}
function look(e,c){var zx=e[0]-c[0],zy=e[1]-c[1],zz=e[2]-c[2],l=Math.sqrt(zx*zx+zy*zy+zz*zz)||1;zx/=l;zy/=l;zz/=l;var xx=zz,xz=-zx;l=Math.sqrt(xx*xx+xz*xz);if(l<0.0001){xx=1;xz=0;l=1;}xx/=l;xz/=l;var yx=zy*xz,yy=zz*xx-zx*xz,yz=-zy*xx;var o=new Float32Array(16);o[0]=xx;o[4]=0;o[8]=xz;o[12]=-(xx*e[0]+xz*e[2]);o[1]=yx;o[5]=yy;o[9]=yz;o[13]=-(yx*e[0]+yy*e[1]+yz*e[2]);o[2]=zx;o[6]=zy;o[10]=zz;o[14]=-(zx*e[0]+zy*e[1]+zz*e[2]);o[15]=1;return o;}
function model(p,r,s){var cx=Math.cos(r[0]),sx=Math.sin(r[0]),cy=Math.cos(r[1]),sy=Math.sin(r[1]),cz=Math.cos(r[2]),sz=Math.sin(r[2]);var o=new Float32Array(16);var r00=cz*cy,r01=cz*sy*sx-sz*cx,r02=cz*sy*cx+sz*sx;var r10=sz*cy,r11=sz*sy*sx+cz*cx,r12=sz*sy*cx-cz*sx;var r20=-sy,r21=cy*sx,r22=cy*cx;o[0]=r00*s[0];o[1]=r10*s[0];o[2]=r20*s[0];o[4]=r01*s[1];o[5]=r11*s[1];o[6]=r21*s[1];o[8]=r02*s[2];o[9]=r12*s[2];o[10]=r22*s[2];o[12]=p[0];o[13]=p[1];o[14]=p[2];o[15]=1;return o;}
function rgb(c){if(typeof c==='string'&&/^#?[0-9a-fA-F]{6}$/.test(c)){c=c.replace('#','');return [parseInt(c.slice(0,2),16)/255,parseInt(c.slice(2,4),16)/255,parseInt(c.slice(4,6),16)/255];}return [0,0.9,1];}
var CUBE=(function(){var f=[[[0,0,1],[[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]],[[0,0,-1],[[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]]],[[1,0,0],[[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1]]],[[-1,0,0],[[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]]],[[0,1,0],[[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]]],[[0,-1,0],[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]]]];var p=[],n=[],ix=[];for(var i=0;i<6;i++){var nn=f[i][0],v=f[i][1],b=i*4;for(var j=0;j<4;j++){p.push(v[j][0],v[j][1],v[j][2]);n.push(nn[0],nn[1],nn[2]);}ix.push(b,b+1,b+2,b,b+2,b+3);}return {pos:new Float32Array(p),norm:new Float32Array(n),idx:new Uint16Array(ix)};})();
var BALL=(function(){var p=[],n=[],ix=[],R=8,S=6;for(var y=0;y<=S;y++){var th=Math.PI*y/S;for(var x=0;x<=R;x++){var ph=2*Math.PI*x/R;var px=Math.sin(th)*Math.cos(ph),py=Math.cos(th),pz=Math.sin(th)*Math.sin(ph);p.push(px,py,pz);n.push(px,py,pz);}}for(var y2=0;y2<S;y2++){for(var x2=0;x2<R;x2++){var a=y2*(R+1)+x2,b=a+1,c=a+R+1,d=c+1;ix.push(a,c,b,b,c,d);}}return {pos:new Float32Array(p),norm:new Float32Array(n),idx:new Uint16Array(ix)};})();
var CYL=(function(){var p=[],n=[],ix=[],S=10;for(var i=0;i<S;i++){var a=2*Math.PI*i/S,b=2*Math.PI*(i+1)/S;var ax=Math.cos(a),az=Math.sin(a),bx=Math.cos(b),bz=Math.sin(b);var v=p.length/3;p.push(ax,-1,az,bx,-1,bz,bx,1,bz,ax,1,az);n.push(ax,0,az,bx,0,bz,bx,0,bz,ax,0,az);ix.push(v,v+2,v+1,v,v+3,v+2);}for(var k=-1;k<=1;k+=2){var c=p.length/3;p.push(0,k,0);n.push(0,k,0);for(var j=0;j<=S;j++){var a2=2*Math.PI*j/S;p.push(Math.cos(a2),k,Math.sin(a2));n.push(0,k,0);}for(var j2=0;j2<S;j2++){var t=c+1+j2,u=c+2+j2;ix.push(c,t,u);}}return {pos:new Float32Array(p),norm:new Float32Array(n),idx:new Uint16Array(ix)};})();
var CONE=(function(){var p=[],n=[],ix=[],S=10;for(var i=0;i<S;i++){var a=2*Math.PI*i/S,b=2*Math.PI*(i+1)/S;var ax=Math.cos(a),az=Math.sin(a),bx=Math.cos(b),bz=Math.sin(b);var v=p.length/3;p.push(ax,-1,az,bx,-1,bz,0,1,0);n.push(ax*0.894,0.447,az*0.894,bx*0.894,0.447,bz*0.894,Math.cos((a+b)/2)*0.894,0.447,Math.sin((a+b)/2)*0.894);ix.push(v,v+2,v+1);}var c=p.length/3;p.push(0,-1,0);n.push(0,-1,0);for(var j=0;j<=S;j++){var a2=2*Math.PI*j/S;p.push(Math.cos(a2),-1,Math.sin(a2));n.push(0,-1,0);}for(var j2=0;j2<S;j2++){var t=c+1+j2,u=c+2+j2;ix.push(c,t,u);}return {pos:new Float32Array(p),norm:new Float32Array(n),idx:new Uint16Array(ix)};})();
function create(canvas){
var gl=canvas.getContext('webgl')||canvas.getContext('experimental-webgl');
if(!gl)throw new Error('3D is not available on this device');
function sh(t,src){var s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);return s;}
var vs='attribute vec3 aPos;attribute vec3 aNorm;uniform mat4 uMVP;uniform mat4 uModel;uniform mat4 uView;varying vec3 vN;varying vec3 vV;varying float vD;void main(){vec4 vp=uView*uModel*vec4(aPos,1.0);vV=-vp.xyz;vD=-vp.z;vN=mat3(uModel)*aNorm;gl_Position=uMVP*vec4(aPos,1.0);}';
var fs='precision mediump float;uniform vec3 uColor;uniform vec3 uSky;uniform vec4 uFog;uniform float uGlow;varying vec3 vN;varying vec3 vV;varying float vD;void main(){vec3 n=normalize(vN);vec3 l=normalize(vec3(0.45,0.8,0.35));vec3 v=normalize(vV);vec3 h=normalize(l+v);float d=max(dot(n,l),0.0);float hemi=0.5+0.5*n.y;float spec=pow(max(dot(n,h),0.0),24.0)*0.35;vec3 c=uColor*(0.32+0.68*d)*(0.6+0.4*hemi)+vec3(spec);c=mix(c,uColor,clamp(uGlow,0.0,1.0));float f=clamp((vD-uFog.x)/max(1.0,uFog.y-uFog.x),0.0,1.0);c=mix(c,uSky,f);gl_FragColor=vec4(c,1.0);}';
var prog=gl.createProgram();gl.attachShader(prog,sh(gl.VERTEX_SHADER,vs));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);
var aPos=gl.getAttribLocation(prog,'aPos'),aNorm=gl.getAttribLocation(prog,'aNorm'),uMVP=gl.getUniformLocation(prog,'uMVP'),uModel=gl.getUniformLocation(prog,'uModel'),uView=gl.getUniformLocation(prog,'uView'),uColor=gl.getUniformLocation(prog,'uColor'),uSky=gl.getUniformLocation(prog,'uSky'),uFog=gl.getUniformLocation(prog,'uFog'),uGlow=gl.getUniformLocation(prog,'uGlow');
function bind(g){if(!g.buf){g.buf={p:gl.createBuffer(),n:gl.createBuffer(),i:gl.createBuffer()};gl.bindBuffer(gl.ARRAY_BUFFER,g.buf.p);gl.bufferData(gl.ARRAY_BUFFER,g.pos,gl.STATIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,g.buf.n);gl.bufferData(gl.ARRAY_BUFFER,g.norm,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.buf.i);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,g.idx,gl.STATIC_DRAW);g.count=g.idx.length;}gl.bindBuffer(gl.ARRAY_BUFFER,g.buf.p);gl.enableVertexAttribArray(aPos);gl.vertexAttribPointer(aPos,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,g.buf.n);gl.enableVertexAttribArray(aNorm);gl.vertexAttribPointer(aNorm,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.buf.i);}
function Mesh(geo,s,col){this.geo=geo;this.pos=[0,0,0];this.rot=[0,0,0];this.scale=s;this.color=rgb(col);this.visible=true;this.glow=0;}
var w={gl:gl,camera:{pos:[0,4,9],target:[0,1,0],fov:60},bg:[0.02,0.04,0.08],fog:[22,85],meshes:[]};
w.box=function(a,b,c,col){var m=new Mesh(CUBE,[a,b,c],col);w.meshes.push(m);return m;};
w.sphere=function(r,col){var m=new Mesh(BALL,[r,r,r],col);w.meshes.push(m);return m;};
w.cyl=function(r,h,col){var m=new Mesh(CYL,[r,(h||1)/2,r],col);w.meshes.push(m);return m;};
w.cone=function(r,h,col){var m=new Mesh(CONE,[r,(h||1)/2,r],col);w.meshes.push(m);return m;};
w.add=function(m){if(w.meshes.indexOf(m)<0)w.meshes.push(m);return m;};
w.remove=function(m){var i=w.meshes.indexOf(m);if(i>=0)w.meshes.splice(i,1);};
w.clear=function(){w.meshes.length=0;};
w.render=function(){
if(canvas.width!==canvas.clientWidth||canvas.height!==canvas.clientHeight){canvas.width=canvas.clientWidth||640;canvas.height=canvas.clientHeight||360;}
gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(w.bg[0],w.bg[1],w.bg[2],1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.useProgram(prog);
var cam=w.camera,view=look(cam.pos,cam.target),proj=mul(persp(cam.fov||60,Math.max(0.1,canvas.width/Math.max(1,canvas.height))),view);
gl.uniformMatrix4fv(uView,false,view);gl.uniform3f(uSky,w.bg[0],w.bg[1],w.bg[2]);
var fg=w.fog===false?[1e5,1e5+1]:(w.fog||[22,85]);gl.uniform4f(uFog,fg[0],fg[1],0,0);
for(var i=0;i<w.meshes.length;i++){var m=w.meshes[i];if(!m.visible)continue;var mm=model(m.pos,m.rot,m.scale);gl.uniformMatrix4fv(uMVP,false,mul(proj,mm));gl.uniformMatrix4fv(uModel,false,mm);gl.uniform3f(uColor,m.color[0],m.color[1],m.color[2]);gl.uniform1f(uGlow,m.glow||0);bind(m.geo);gl.drawElements(gl.TRIANGLES,m.geo.count,gl.UNSIGNED_SHORT,0);}
};
return w;
}
window.J3D={create:create};
})();</script>`;

function stripCodeFences(raw) {
  let s = String(raw || '').trim();
  s = s.replace(/^```[a-zA-Z0-9_-]*\s*/, '').replace(/\s*```\s*$/, '');
  return s.trim();
}

// Clean a page written by the brain: keep only inline HTML, CSS and scripts.
// opts.threeD adds the small 3D engine to the head, before any page script.
function buildCustomHtml(raw, opts) {
  let html = stripCodeFences(raw);
  const start = html.search(/<!doctype html|<html[\s>]/i);
  if (start > 0) html = html.slice(start);
  const endAt = html.toLowerCase().lastIndexOf('</html>');
  if (endAt >= 0) html = html.slice(0, endAt + 7);
  // No outside files and no embedded pages.
  html = html
    .replace(/<script\b[^>]*\bsrc\s*=[^>]*>\s*<\/script>/gi, '')
    .replace(/<link\b[^>]*>/gi, '')
    .replace(/<(iframe|object|embed|base)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed|base)\b[^>]*\/?>/gi, '');
  if (!/<html[\s>]/i.test(html)) {
    html = '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Made by Jarvis</title>\n</head>\n<body>\n' + html + '\n</body>\n</html>';
  }
  if (!/<head[\s>]/i.test(html)) {
    html = html.replace(/<html([^>]*)>/i, '<html$1>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Made by Jarvis</title>\n</head>');
  }
  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) {
    html = html.replace(/<head([^>]*)>/i, '<head$1>\n<meta name="viewport" content="width=device-width, initial-scale=1">');
  }
  if (!/<title[\s>]/i.test(html)) {
    html = html.replace(/<head([^>]*)>/i, '<head$1>\n<title>Made by Jarvis</title>');
  }
  if (html.toLowerCase().indexOf('</html>') < 0) {
    // A reply that stopped early still becomes a whole page: close open tags.
    const openScripts = (html.match(/<script\b/gi) || []).length - (html.match(/<\/script>/gi) || []).length;
    const openStyles = (html.match(/<style\b/gi) || []).length - (html.match(/<\/style>/gi) || []).length;
    if (openStyles > 0) html += '\n</style>'.repeat(openStyles);
    if (openScripts > 0) html += '\n</script>'.repeat(openScripts);
    html += '\n</body>\n</html>';
  }
  if (!/<body[\s>]/i.test(html)) {
    html = html.replace(/<\/html>/i, '<body>\n</body>\n</html>');
  }
  if (opts && opts.threeD && !/window\.J3D/.test(html)) {
    html = html.replace(/<head([^>]*)>/i, function (m, attrs) { return '<head' + attrs + '>\n' + THREE_D_ENGINE; });
  }
  html = html.replace(/<body([^>]*)>/i, function (m, attrs) { return '<body' + attrs + '>\n' + CUSTOM_SHIM; });
  return html.slice(0, MAX_CUSTOM_HTML);
}

function fallbackTitle(prompt) {
  let p = String(prompt || '').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:jarvis[\s,]+)?(?:please\s+)?(?:can you\s+|could you\s+|would you\s+)?(?:make|build|create|code|program|design|write)\s+(?:me\s+|us\s+)?(?:a\s+|an\s+|the\s+|my\s+|some\s+|new\s+)?/i, '')
    .replace(/\s+(?:for me|please)$/i, '').replace(/[.?!]+$/, '').trim();
  if (!p) return 'New App';
  p = p.charAt(0).toUpperCase() + p.slice(1);
  return cleanTitle(p) || 'New App';
}

function customTitle(html, prompt) {
  const m = String(html).match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let t = m ? m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim() : '';
  t = t.replace(/\s*[—–|-]\s*(?:made by jarvis|jarvis).*$/i, '').trim();
  t = cleanTitle(t);
  return t || fallbackTitle(prompt);
}

// Save a new app whose code was written for the user's idea.
function makeCustomApp(prompt, rawHtml, opts) {
  if (!rawHtml || !String(rawHtml).trim()) return null;
  let html = buildCustomHtml(rawHtml, opts);
  if (!/<body[\s>]/i.test(html) || html.length < 120) return null;
  const title = customTitle(html, prompt);
  html = html.replace(/<title[^>]*>[\s\S]*?<\/title>/i, function () { return '<title>' + escapeHtml(title) + ' — made by Jarvis</title>'; });
  const id = crypto.randomBytes(6).toString('hex');
  const app = { id, kind: 'custom', title, prompt: String(prompt || '').replace(/\s+/g, ' ').trim().slice(0, 160), createdAt: Date.now() };
  fs.mkdirSync(APP_DIR, { recursive: true });
  fs.writeFileSync(path.join(APP_DIR, id + '.html'), html);
  const list = readIndex();
  list.push(app);
  writeIndex(list);
  return app;
}

function getApp(id) {
  const clean = String(id || '').toLowerCase();
  if (!/^[a-f0-9]{12}$/.test(clean)) return null;
  const meta = readIndex().find((a) => a.id === clean);
  if (!meta) return null;
  const file = path.join(APP_DIR, clean + '.html');
  if (!fs.existsSync(file)) return null;
  return { meta, file };
}

function listApps() {
  return readIndex().slice().reverse();
}

module.exports = { APP_KINDS, TEMPLATES, listKinds, makeApp, makeCustomApp, buildCustomHtml, getApp, listApps, escapeHtml, cleanTitle };
