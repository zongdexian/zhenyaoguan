'use strict';

// Draws a battle and turns touches into battle commands. All UI lives on the canvas so it can move to a
// platform without a DOM later.
const BattleView=(()=>{
  const CW=390,CH=844,DENSITY=2,TAU=Math.PI*2,{PX,W,H}=Scene;
  const TEXT='"PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif',TITLE='"Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
  const HAND_Y=650,CARD_W=54,CARD_H=80;
  const SHOT_COLOR={staff:'#ffd23e',orb:'#3fc9a2',arrow:'#d8ff8a',ice:'#7cd0ff',fire:'#ff8a2a'};
  const HIT_COLOR={staff:'#ffe27a',orb:'#b8ffdc',arrow:'#ffffff',ice:'#a8e6ff',fire:'#ffb04a'};
  let canvas,g,world,p,shade,l,scene,sealGlow,pot,lamp;
  let battle=null,options={},frame=0,last=0,clock=0,carry=0,speed=1,paused=false,offerAge=0,resultAge=0;
  let particles=[],effects=[],numbers=[],lights=[],zones=[],drag=null,selected=null,pressed=null;
  let shake=0,hurt=0,banner=null,notice=null,cast={hero:0,pet:0},lastSound={};
  const rand=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const ax=x=>Math.round(x/PX),mix=(a,b,t)=>a+(b-a)*t;

  function init(element){
    canvas=element;canvas.width=CW*DENSITY;canvas.height=CH*DENSITY;g=canvas.getContext('2d');
    world=Scene.canvas(W,H);p=world.getContext('2d');shade=Scene.canvas(W,H);l=shade.getContext('2d');
    canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);
    canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',()=>{drag=null;pressed=null;});
  }
  function start(state,settings){
    scene=scene||Scene.battlefield();sealGlow=sealGlow||Scene.sealArt('#3fc9a2');pot=pot||Scene.brazier();lamp=lamp||Scene.lantern();
    battle=state;options=settings;particles=[];effects=[];numbers=[];drag=selected=pressed=banner=notice=null;
    shake=hurt=carry=last=offerAge=resultAge=0;paused=false;cast={hero:0,pet:0};
    cancelAnimationFrame(frame);frame=requestAnimationFrame(loop);
  }
  function stop(){cancelAnimationFrame(frame);frame=0;battle=null;}
  function pause(value=true){
    if(!battle||battle.status!=='play'||paused===value)return;
    paused=value;drag=pressed=null;last=0;options.onPause?.(value);
  }

  function loop(now){
    if(!battle)return;
    const dt=last?Math.min((now-last)/1000,.1):0;last=now;
    if(!paused){
      clock+=dt;carry+=dt*speed;
      while(carry>=1/60){carry-=1/60;battle.update(1/60);}
      drainEvents();animate(dt*(battle.offer?0:speed));
      offerAge=battle.offer?offerAge+dt:0;
      if(battle.status!=='play')resultAge+=dt;
    }
    draw();frame=requestAnimationFrame(loop);
  }

  // ── Feedback ──
  function sound(name,...args){
    const now=performance.now();if(now-(lastSound[name+args[0]]||0)<70)return;
    lastSound[name+args[0]]=now;options.sound?.(name,...args);
  }
  function burst(x,y,colors,count,power,life=.5,gravity=0){
    for(let i=0;i<count&&particles.length<420;i++){
      const angle=rand(0,TAU),v=rand(.25,1)*power;
      particles.push({x,y,vx:Math.cos(angle)*v,vy:Math.sin(angle)*v,color:colors[i%colors.length],life:rand(.5,1)*life,max:life,size:Math.random()<.35?2:1,gravity});
    }
  }
  function say(text){notice={text,age:0};}
  function drainEvents(){
    for(const e of battle.events){
      if(e.type==='shoot'){
        if(e.kind==='staff')cast.hero=1;if(e.kind==='orb')cast.pet=1;
        burst(e.x,e.y,[SHOT_COLOR[e.kind],'#ffffff'],4,50,.22);sound('shoot',e.kind);
      }else if(e.type==='hit'){
        burst(e.x,e.y-12,[SHOT_COLOR[e.kind],'#ffffff'],e.kind==='fire'?12:6,95,.32);
        effects.push({type:'spark',x:e.x,y:e.y-12,age:0,life:.16,color:SHOT_COLOR[e.kind]});
        numbers.push({value:e.amount,x:e.x+rand(-9,9),y:e.y-30-(e.enemy.boss?26:0),age:0,color:HIT_COLOR[e.kind],big:e.kind==='fire'});
        if(numbers.length>34)numbers.shift();sound('hit');
      }else if(e.type==='kill'){
        burst(e.x,e.y-12,['#4a3d78','#7a5cb8','#221c3e','#b99cff'],e.enemy.boss?70:14,e.enemy.boss?170:75,.65);
        effects.push({type:'ghost',x:e.x,y:e.y,age:0,life:.34,enemy:e.enemy},{type:'soul',x:e.x,y:e.y-14,age:0,life:.75,bend:rand(-70,70)});
        if(e.enemy.boss){shake=9;effects.push({type:'ring',x:e.x,y:e.y-20,age:0,life:.7,size:120,color:'#ffd23e'});sound('bossKill');}else sound('kill');
      }else if(e.type==='place'){
        burst(e.x,e.y+8,['#93a4c8','#64769f','#fff0a0'],18,90,.45);effects.push({type:'ring',x:e.x,y:e.y+10,age:0,life:.4,size:42,color:'#3fc9a2'});sound('pickup');
      }else if(e.type==='cast'){shake=Math.max(shake,3);sound('shoot','grenade');
      }else if(e.type==='freeze'){effects.push({type:'ring',x:e.x,y:e.y-8,age:0,life:.35,size:30,color:'#a8e6ff'});burst(e.x,e.y-12,['#e8fbff','#7cd0ff'],10,70,.5);
      }else if(e.type==='bite'){burst(e.x,e.y,['#ff7a4d','#c58c4e'],6,70,.3);sound('hit');
      }else if(e.type==='lost'){burst(e.x,e.y,['#64708f','#929eb8','#c58c4e'],26,120,.6);shake=Math.max(shake,3);sound('playerHurt');
      }else if(e.type==='wall'){hurt=.5;shake=Math.max(shake,4);burst(e.x,e.y,['#929eb8','#ff7a4d'],10,90,.4);sound('playerHurt');
      }else if(e.type==='wave'){banner={text:e.final?'最后一波':`第 ${numeral(e.wave)} 波`,age:0,life:2};
      }else if(e.type==='boss'){banner={text:ENEMIES[e.enemy].name+' 来袭！',age:0,life:2.6,boss:true};shake=6;sound('bossAppear');
      }else if(e.type==='drop'){effects.push({type:'item',id:e.id,x:e.x,y:e.y-14,age:0,life:1.1});
      }else if(e.type==='item'){effects.push({type:'ring',x:e.id==='peach'?195:80,y:600,age:0,life:.5,size:90,color:e.id==='peach'?'#f28cae':'#a78bff'});sound('pickup');
      }else if(e.type==='upgrade'){
        for(const unit of battle.units)if(e.group==='rune'||unit.id===e.id){effects.push({type:'rise',x:unit.x,y:unit.y,age:0,life:.8,color:'#ffd23e'});}
        effects.push({type:'rise',x:battle.hero.x,y:battle.hero.y,age:0,life:.8,color:'#ffd23e'});sound('levelUp');
      }else if(e.type==='level')sound('levelUp');
      else if(e.type==='finish'){drag=selected=null;options.onFinish?.(e.status);}
    }
    battle.events.length=0;
  }
  function numeral(n){return '零一二三四五六七八九十'[n]||n;}
  function animate(dt){
    shake*=Math.exp(-9*dt);hurt=Math.max(0,hurt-dt);cast.hero=Math.max(0,cast.hero-dt*4);cast.pet=Math.max(0,cast.pet-dt*3.4);
    for(const q of particles){q.life-=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx*=1-3*dt;q.vy=q.vy*(1-3*dt)+q.gravity*dt;}
    particles=particles.filter(q=>q.life>0);
    for(const list of [effects,numbers])for(const e of list)e.age+=dt;
    effects=effects.filter(e=>e.age<e.life);numbers=numbers.filter(n=>n.age<.7);
    if(banner&&(banner.age+=dt)>banner.life)banner=null;
    if(notice&&(notice.age+=dt)>1.3)notice=null;
    for(const shot of battle.shots){
      if(Math.random()<.75)particles.push({x:shot.x,y:shot.y,vx:rand(-8,8),vy:rand(-8,8),color:SHOT_COLOR[shot.kind],life:.24,max:.24,size:shot.kind==='arrow'?1:2,gravity:0});
    }
    for(const fire of battle.fires)burst(fire.x+rand(-14,14),fire.y+12,['#ffd23e','#ff8a2a','#d8352f'],3,46,.5,-40);
  }

  // ── World ──
  function put(img,x,footY,{alpha=1,sx=1,sy=1,to=p}={}){
    const w=Math.round(img.width*sx),h=Math.round(img.height*sy);
    to.globalAlpha=alpha;to.drawImage(img,Math.round(x/PX-w/2),Math.round(footY/PX)-h,w,h);to.globalAlpha=1;
  }
  function shadow(x,y,r){
    p.globalAlpha=.42;p.fillStyle='#070a1a';const cx=ax(x),cy=ax(y),w=r/PX,h=w*.36;
    for(let j=-Math.floor(h);j<=h;j++){const s=Math.round(w*Math.sqrt(1-(j/(h+.5))**2));p.fillRect(cx-s,cy+j,s*2,1);}
    p.globalAlpha=1;
  }
  const light=(x,y,r,color,strength=1)=>lights.push({x:x/PX,y:y/PX,r:r/PX,color,strength});
  function miniBar(x,y,w,value,color){
    p.fillStyle='#0d0f20';p.fillRect(ax(x)-w/2-1,ax(y)-1,w+2,4);p.fillStyle='#33334f';p.fillRect(ax(x)-w/2,ax(y),w,2);
    p.fillStyle=color;p.fillRect(ax(x)-w/2,ax(y),Math.max(1,Math.round(w*clamp(value,0,1))),2);
  }
  function drawUnit(unit){
    const fence=unit.id==='fence',pop=unit.born<.22?1+Math.sin(unit.born/.22*Math.PI)*.22:1,jolt=unit.hurt>0?Math.sin(clock*70)*2:0;
    shadow(unit.x,unit.y+20,25);
    if(!fence)put(Pixel.pedestal(CARDS[unit.id].base),unit.x+jolt,unit.y+28);
    const img=Pixel.sprite(unit.id,unit.attack>.45?1:0),foot=fence?unit.y+25:unit.y+13-(Math.sin(clock*2.6+unit.uid)>.2?PX:0)+unit.attack*2;
    put(img,unit.x+jolt,foot,{sx:2-pop,sy:pop});
    if(unit.hurt>0)put(Pixel.tint(img,'#ffffff'),unit.x+jolt,foot,{alpha:.55});
    if(!fence)light(unit.x,unit.y,58,unit.id==='rabbit'?'#7cd0ff':'#3fc9a2',.5);
    if(unit.hp<unit.maxHp)miniBar(unit.x,unit.y+27,24,unit.hp/unit.maxHp,'#6ee07a');
  }
  function drawEnemy(enemy){
    const img=Pixel.sprite(enemy.type,enemy.moving&&Math.sin(enemy.phase)>0?1:0);
    const bob=enemy.moving&&!enemy.frozen?Math.abs(Math.sin(enemy.phase))*2.4:0,foot=enemy.y+enemy.radius*.7-bob+Math.sin(enemy.attack*Math.PI)*6;
    const rise=clamp((enemy.y-(GRID.y-34))/26,0,1);
    shadow(enemy.x,enemy.y+enemy.radius*.6,enemy.radius*1.05);put(img,enemy.x,foot,{alpha:.25+rise*.75});
    if(enemy.flash>0)put(Pixel.tint(img,'#ffffff'),enemy.x,foot,{alpha:.75});
    else if(enemy.frozen>0){
      put(Pixel.tint(img,'#7cd0ff'),enemy.x,foot,{alpha:.6});p.fillStyle='#e8fbff';
      for(let i=0;i<6;i++){const h=5+Scene.hash(i,enemy.uid,1)*6;p.fillRect(ax(enemy.x)+Math.round((i-2.5)*enemy.radius*.28),ax(enemy.y+enemy.radius*.8)-h,2,h);}
    }else if(enemy.slow>0)put(Pixel.tint(img,'#7cd0ff'),enemy.x,foot,{alpha:.28});
    if(enemy.boss)light(enemy.x,enemy.y-10,105,'#ff5a3a',.6);
    else if(enemy.hp<enemy.maxHp)miniBar(enemy.x,enemy.y-enemy.radius*2.5,enemy.type==='bull'?22:16,enemy.hp/enemy.maxHp,'#ff5a4a');
  }
  function drawWorld(){
    lights=[];p.globalAlpha=1;p.globalCompositeOperation='source-over';p.drawImage(scene,0,0);
    Scene.BRAZIERS.forEach(([x,y],i)=>{p.drawImage(pot,x-11,y-14);Scene.flame(p,x,y-5,clock,i+1);light(x*PX,y*PX-14,128+Math.sin(clock*9+i*2)*7,'#ff9a3c',1);});
    for(const [x,y] of Scene.LANTERNS){p.drawImage(lamp,x-8+Math.round(Math.sin(clock*1.6+x)),y-16);light(x*PX,y*PX,105,'#ff7a3c',.85);}
    light(195,GRID.y-24,130,'#8a5cff',.7);light(195,GRID.y+GRID.cell*4,170,'#5f8fd8',.55);
    const actors=[...battle.units.map(unit=>({y:unit.y+(unit.id==='fence'?18:14),draw:()=>drawUnit(unit)})),...battle.enemies.map(enemy=>({y:enemy.y,draw:()=>drawEnemy(enemy)}))];
    actors.sort((a,b)=>a.y-b.y);for(const actor of actors)actor.draw();
    for(const e of effects)if(e.type==='ghost'){
      const img=Pixel.tint(Pixel.sprite(e.enemy.type),e.age<.08?'#ffffff':'#8a6cd8'),t=e.age/e.life;put(img,e.x,e.y+8-t*16,{alpha:(1-t)*.8,sx:1+t*.25,sy:1-t*.35});
    }
    const {hero,pet}=battle,bob=Math.sin(clock*2.4)>0?PX:0;
    shadow(hero.x,hero.y+18,22);shadow(pet.x,pet.y+14,13);
    put(Pixel.sprite('hero',cast.hero>.35?1:0),hero.x,hero.y+20-bob);put(Pixel.sprite('dragon',cast.pet>.35?1:0),pet.x+9,pet.y+14-(bob?0:PX)-cast.pet*3);
    light(hero.x,hero.y-6,125,'#ffce6a',.95);
    for(const shot of battle.shots)light(shot.x,shot.y,44,SHOT_COLOR[shot.kind],.85);
    for(const fire of battle.fires)light(fire.x,fire.y,130,'#ff8a2a',1.3);

    l.globalCompositeOperation='source-over';l.globalAlpha=1;l.fillStyle='#7079ae';l.fillRect(0,0,W,H);
    l.globalCompositeOperation='lighter';
    for(const q of lights){l.globalAlpha=Math.min(1,q.strength*.62);l.drawImage(Scene.glow(q.color),q.x-q.r,q.y-q.r,q.r*2,q.r*2);}
    p.globalCompositeOperation='multiply';p.drawImage(shade,0,0);p.globalCompositeOperation='lighter';
    p.globalAlpha=.13+.07*Math.sin(clock*1.5);p.drawImage(sealGlow,Scene.SEAL.x-sealGlow.width/2,Scene.SEAL.y-sealGlow.height/2);
    p.globalCompositeOperation='source-over';p.globalAlpha=1;
    // Fog rolling out of the gate hides where the demons appear.
    for(let i=0;i<30;i++){
      const x=(Scene.hash(i,3)*W+clock*(4+i%5*2)*(i%2?1:-1)%W+W*2)%W,y=80+Scene.hash(i,4)*18,w=26+Scene.hash(i,5)*34;
      p.globalAlpha=.1;p.fillStyle=i%3?'#6b57b8':'#a48be0';p.fillRect(Math.round(x-w/2),Math.round(y+Math.sin(clock+i)*2),Math.round(w),4);p.fillRect(Math.round(x-w/2+5),Math.round(y-3+Math.sin(clock+i)*2),Math.round(w-10),10);
    }
    p.globalAlpha=1;for(const shot of battle.shots)drawShot(shot);for(const fire of battle.fires)drawFire(fire);
    for(const e of effects)drawEffect(e);
    for(const q of particles){p.globalAlpha=Math.min(1,q.life/q.max*1.6);p.fillStyle=q.color;p.fillRect(ax(q.x),ax(q.y),q.size,q.size);}
    p.globalAlpha=1;
  }
  function ray(x,y,dx,dy,length,color,size=1){p.fillStyle=color;for(let i=0;i<length;i++)p.fillRect(Math.round(x-dx*i-size/2),Math.round(y-dy*i-size/2),size,size);}
  function drawShot(shot){
    const x=shot.x/PX,y=shot.y/PX,dx=shot.vx/shot.speed,dy=shot.vy/shot.speed;
    if(shot.kind==='arrow'){ray(x,y,dx,dy,13,'#7fae4a');ray(x,y,dx,dy,8,'#d8ff8a');ray(x,y,dx,dy,3,'#ffffff',2);}
    else if(shot.kind==='ice'){ray(x,y,dx,dy,10,'#2f78c8',2);ray(x,y,dx,dy,7,'#7cd0ff',4);ray(x,y,dx,dy,4,'#e8fbff',2);p.fillStyle='#e8fbff';p.fillRect(Math.round(x+dy*4),Math.round(y-dx*4),2,2);p.fillRect(Math.round(x-dy*4),Math.round(y+dx*4),2,2);}
    else if(shot.kind==='staff'){ray(x,y,dx,dy,13,'#b8541c',2);ray(x,y,dx,dy,9,'#ffd23e',3);ray(x+dx*2,y+dy*2,dx,dy,4,'#fffbe0',3);}
    else{const s=Math.sin(clock*22)>0?1:0;p.fillStyle='#1c7f78';p.fillRect(Math.round(x)-4,Math.round(y)-3,8,6);p.fillRect(Math.round(x)-3,Math.round(y)-4,6,8);p.fillStyle='#3fc9a2';p.fillRect(Math.round(x)-3,Math.round(y)-3,6,6);p.fillStyle='#eafff4';p.fillRect(Math.round(x)-2+s,Math.round(y)-2,3,3);}
  }
  function drawFire(fire){
    const img=Pixel.sprite('fireball',Math.sin(clock*24)>0?1:0);
    p.drawImage(img,ax(fire.x)-img.width/2,ax(fire.y)-14);
  }
  function drawEffect(e){
    const t=e.age/e.life,x=e.x/PX,y=e.y/PX;
    if(e.type==='ring'){
      const r=e.size/PX*(1-(1-t)**2),n=Math.max(12,Math.round(r*5));p.globalAlpha=1-t;p.fillStyle=e.color;
      for(let i=0;i<n;i++)p.fillRect(Math.round(x+Math.cos(i/n*TAU)*r),Math.round(y+Math.sin(i/n*TAU)*r*.6),t<.5?2:1,t<.5?2:1);
    }else if(e.type==='spark'){
      const r=3+t*8;p.fillStyle=t<.5?'#ffffff':e.color;
      for(let i=0;i<4;i++){const a=i*TAU/4+.78;for(let k=r*.4;k<r;k++)p.fillRect(Math.round(x+Math.cos(a)*k),Math.round(y+Math.sin(a)*k),1,1);}
    }else if(e.type==='soul'){
      // Souls drift up into the experience bar.
      const k=t*t,sx=mix(e.x,150,k)+Math.sin(t*Math.PI)*e.bend,sy=mix(e.y,88,k);p.fillStyle='#b8ffdc';p.fillRect(ax(sx),ax(sy),2,2);p.fillStyle='#3fc9a2';p.globalAlpha=.6;p.fillRect(ax(sx)-1,ax(sy)+2,1,3);
    }else if(e.type==='rise'){
      p.fillStyle=e.color;for(let i=0;i<12;i++){const k=(t+Scene.hash(i,1,9))%1;p.globalAlpha=(1-t);p.fillRect(Math.round(x+(Scene.hash(i,2,9)-.5)*30),Math.round(y+10-k*42),1,4);}
    }
    p.globalAlpha=1;
  }

  // ── Interface primitives ──
  function text(value,x,y,size,color='#fff',{align='center',font=TEXT,weight=700,stroke='#120f22',width=3,max}={}){
    g.font=`${weight} ${size}px ${font}`;g.textAlign=align;g.textBaseline='middle';g.lineJoin='round';
    if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.strokeText(value,x,y,max);}
    g.fillStyle=color;g.fillText(value,x,y,max);
  }
  function wrap(value,x,y,width,size,color,line=size*1.45){
    g.font=`500 ${size}px ${TEXT}`;let row='';
    for(const ch of value){if(row&&g.measureText(row+ch).width>width){text(row,x,y,size,color,{weight:500,stroke:null});y+=line;row='';}row+=ch;}
    if(row)text(row,x,y,size,color,{weight:500,stroke:null});return y+line;
  }
  // Notched frame: the corners are cut in steps so panels match the pixel art.
  function notch(x,y,w,h,s,color){g.fillStyle=color;g.fillRect(x+s,y,w-s*2,h);g.fillRect(x,y+s,w,h-s*2);}
  function panel(x,y,w,h,{fill='#1c1f3c',edge='#c08a34',shine='#ffe08a',s=3}={}){
    notch(x-2,y-2,w+4,h+4,s,'#0a0a18');notch(x,y,w,h,s,edge);g.fillStyle=shine;g.fillRect(x+s,y,w-s*2,1.5);notch(x+2.5,y+2.5,w-5,h-5,s,'#0f1024');notch(x+4,y+4,w-8,h-8,s-1,fill);
  }
  function zone(x,y,w,h,action,data){zones.push({x,y,w,h,action,data});}
  function button(label,x,y,w,h,action,{tone='gold',size=17,enabled=true}={}){
    const down=pressed&&pressed.action===action&&pressed.x===x,palette={gold:['#e8a62a','#ffd76a','#8a4e12'],dark:['#343a62','#5a648f','#151833']}[enabled?tone:'dark'],dy=down?2:0;
    notch(x-2,y-2,w+4,h+7,4,'#0a0a18');notch(x,y+4,w,h,4,palette[2]);notch(x,y+dy,w,h,4,palette[0]);g.fillStyle=palette[1];g.fillRect(x+4,y+dy,w-8,3);
    text(label,x+w/2,y+dy+h/2+1,size,enabled?'#fff':'#8088ac');if(enabled)zone(x,y-4,w,h+12,action);
  }
  function image(img,x,y,scale,alpha=1){g.globalAlpha=alpha;g.drawImage(img,x-img.width*scale/2,y-img.height*scale/2,img.width*scale,img.height*scale);g.globalAlpha=1;}
  function stars(count,x,y,size=9){for(let i=0;i<count;i++)text('★',x+(i-(count-1)/2)*size*.98,y,size,'#ffd23e',{width:2.4});}
  function drop(x,y,r,value,color='#7a5cf0'){
    g.beginPath();g.moveTo(x,y-r*1.5);g.quadraticCurveTo(x+r*1.25,y-r*.2,x+r,y+r*.2);g.arc(x,y+r*.15,r,.05,Math.PI-.05);g.quadraticCurveTo(x-r*1.25,y-r*.2,x,y-r*1.5);g.closePath();
    g.fillStyle=color;g.strokeStyle='#0d0b22';g.lineWidth=2.5;g.stroke();g.fill();text(value,x,y+r*.1,r*1.35,'#fff',{width:2.6});
  }
  const ART={archer:['#3c5a2c','#86b04a'],rabbit:['#1e4a86','#62b4f0'],fence:['#5a3a1c','#b8803a'],fire:['#6a1a20','#e0682a']};
  function talisman(id,x,y,size){
    const rune=RUNES[id],w=size*.62,h=size*.94;
    notch(x-w/2-2,y-h/2-2,w+4,h+4,2,'#120f22');notch(x-w/2,y-h/2,w,h,2,'#f2cd62');g.fillStyle='#d9a63c';g.fillRect(x-w/2+2,y+h/2-3,w-4,2);
    g.fillStyle='#b8282c';g.fillRect(x-w*.32,y-h*.42,w*.64,size*.045);g.fillRect(x-w*.18,y-h*.35,w*.36,size*.045);g.fillRect(x-w*.32,y+h*.36,w*.64,size*.045);
    text(rune.glyph,x,y+size*.02,size*.46,'#a81c24',{font:TITLE,stroke:null});
    g.globalAlpha=.55;g.fillStyle=rune.color;g.fillRect(x-w/2,y-h/2,w,2.5);g.globalAlpha=1;
  }
  function icon(group,id,x,y,size){
    const [dark,bright]=group==='rune'?['#26285a','#4a50a0']:ART[id];
    notch(x-size/2,y-size/2,size,size,3,dark);g.save();g.beginPath();g.rect(x-size/2+2,y-size/2+2,size-4,size-4);g.clip();
    g.fillStyle=bright;g.globalAlpha=.42;
    for(let i=0;i<8;i++){const a=i*TAU/8+.2;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*size,y+Math.sin(a)*size);g.lineTo(x+Math.cos(a+.36)*size,y+Math.sin(a+.36)*size);g.fill();}
    g.globalAlpha=1;
    if(group==='rune')talisman(id,x,y,size*.88);
    else{const img=Pixel.sprite(id==='fire'?'ember':id);image(img,x,y+size*.03,size*.9/Math.max(img.width,img.height));}
    g.restore();
  }

  // ── HUD ──
  function drawHud(){
    const shadeTop=g.createLinearGradient(0,0,0,122);shadeTop.addColorStop(0,'#0a0b1c');shadeTop.addColorStop(.72,'#0a0b1ce0');shadeTop.addColorStop(1,'#0a0b1c00');g.fillStyle=shadeTop;g.fillRect(0,0,CW,122);
    const boss=battle.enemies.find(enemy=>enemy.boss),minutes=Math.floor(battle.time/60),seconds=Math.floor(battle.time%60);
    image(Pixel.sprite('skull'),26,49,1.5);text(battle.kills,42,50,14,'#fff',{align:'left'});
    text(`${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`,195,49,20,'#ffe9b0');
    image(Pixel.sprite('coin'),318,49,1.4);text(battle.gold,332,50,14,'#ffe08a',{align:'left'});
    const x=52,y=74,w=230,h=20,value=boss?boss.hp/boss.maxHp:battle.xp/battle.xpNeed;
    panel(x-8,y,w+8,h,{fill:'#14162c'});const inner=(w-6)*clamp(value,0,1);
    const colors=boss?['#c8283a','#ff7a6a']:battle.pendingUpgrades?['#e8a62a','#ffe08a']:['#1f9c86','#7cf0c8'];
    g.fillStyle=colors[0];g.fillRect(x-1,y+5,inner,h-10);g.fillStyle=colors[1];g.fillRect(x-1,y+5,inner,3);
    text(boss?ENEMIES[boss.type].name:`第 ${battle.wave}/${battle.waves} 波`,x+w/2,y+h/2+.5,11,'#fff');
    panel(14,y-6,33,33,{fill:boss?'#5a1420':'#1a4a52'});
    if(boss)image(Pixel.sprite('skull'),30.5,y+10,1.5);else text(battle.level,30.5,y+11,17);
    button(speed===2?'×2':'×1',292,y-5,36,28,toggleSpeed,{tone:speed===2?'gold':'dark',size:14});
    button('',338,y-5,36,28,()=>pause(),{tone:'dark'});g.fillStyle='#ffe9b0';g.fillRect(350,y+2,4,14);g.fillRect(358,y+2,4,14);
  }
  function toggleSpeed(){speed=speed===1?2:1;}
  function handIds(){return Object.keys(battle.deck).filter(id=>drag?.id!==id||!drag.moved);}
  function handSlot(index,count){const gap=count>5?60:64;return CW/2+(index-(count-1)/2)*gap;}
  function drawCard(id,x,y,{lift=false,plain=false}={}){
    const card=CARDS[id],wait=battle.cooldowns[id]||0,short=!battle.affordable(id),left=x-CARD_W/2;
    panel(left,y,CARD_W,CARD_H,{fill:'#171a34',edge:lift?'#6ee07a':'#c08a34',shine:lift?'#d8ffd0':'#ffe08a'});
    icon('card',id,x,y+30,CARD_W-9);stars(battle.deck[id],x,y+58,9);
    if(!plain&&(wait>0||short)){
      g.fillStyle=short?'#10122acc':'#10122a88';g.fillRect(left+4,y+4,CARD_W-8,CARD_H-8);
      if(wait>0){const k=wait/battle.cooldownOf(id);g.fillStyle='#060714a8';g.fillRect(left+4,y+4,CARD_W-8,(CARD_H-8)*k);text(Math.ceil(wait),x,y+30,19,'#e8ecff');}
    }
    drop(x,y+CARD_H-3,10,card.cost,short?'#565a78':'#7a5cf0');
  }
  function drawBottom(){
    g.fillStyle='#12142b';g.fillRect(0,640,CW,CH-640);
    for(let x=0;x<CW;x+=26){g.fillStyle='#1a1d3a';g.fillRect(x,652+(x/26%2)*13,24,11);g.fillRect(x+13,704+(x/26%2)*13,24,11);g.fillRect(x,800+(x/26%2)*13,24,11);}
    g.fillStyle='#0a0a18';g.fillRect(0,638,CW,3);g.fillStyle='#c08a34';g.fillRect(0,641,CW,2);
    const ids=handIds();
    ids.forEach((id,i)=>{const x=handSlot(i,ids.length),chosen=selected===id;drawCard(id,x,HAND_Y-(chosen?10:0),{lift:chosen});zone(x-30,HAND_Y-8,60,CARD_H+14,'card',id);});
    // Wall health, then the mana bar.
    const wall=battle.wallHp/battle.wallMax;panel(92,748,284,14,{fill:'#14162c'});g.fillStyle=wall<.3?'#ff5a4a':'#f0a02a';g.fillRect(96,752,276*clamp(wall,0,1),6);g.fillStyle='#ffe08a';g.fillRect(96,752,276*clamp(wall,0,1),2);
    text(`城墙 ${Math.ceil(battle.wallHp)}/${battle.wallMax}`,234,755,10,'#fff',{width:2.6});
    panel(92,768,284,22,{fill:'#14162c'});const cell=276/battle.maxMana;
    for(let i=0;i<battle.maxMana;i++){
      const fill=clamp(battle.mana-i,0,1);g.fillStyle='#262a4a';g.fillRect(96+i*cell+.75,772,cell-1.5,14);
      if(fill){g.fillStyle=fill<1?'#4a3c90':'#8a66ff';g.fillRect(96+i*cell+.75,772,(cell-1.5)*fill,14);if(fill===1){g.fillStyle='#d0bcff';g.fillRect(96+i*cell+.75,772,cell-1.5,3);}}
    }
    drop(50,774,20,Math.floor(battle.mana),'#6a4ae8');text(`灵力 ×${battle.manaRate().toFixed(2)}`,50,807,10,'#c8b4ff');
    ['peach','spring'].forEach((id,i)=>{
      const count=battle.items[id];if(!count)return;const x=28+i*42,y=606;
      g.fillStyle='#0a0a18';g.beginPath();g.arc(x,y,19,0,TAU);g.fill();g.fillStyle='#c08a34';g.beginPath();g.arc(x,y,17,0,TAU);g.fill();g.fillStyle='#232648';g.beginPath();g.arc(x,y,14.5,0,TAU);g.fill();
      image(Pixel.sprite(id),x,y-1,1.05);text('×'+count,x+10,y+12,11);zone(x-20,y-20,40,40,'item',id);
    });
  }
  function drawOverField(){
    const target=drag?.moved?{id:drag.id,cell:drag.cell}:selected?{id:selected,cell:null}:null;
    if(target){
      g.fillStyle='#b8d0ff20';
      for(let i=0;i<=GRID.cols;i++)g.fillRect(GRID.x+i*GRID.cell-.5,GRID.y,1,GRID.cell*GRID.rows);
      for(let i=0;i<=GRID.rows;i++)g.fillRect(GRID.x,GRID.y+i*GRID.cell-.5,GRID.cell*GRID.cols,1);
      if(target.cell){
        const {col,row}=target.cell,spell=CARDS[target.id].kind==='spell',ok=battle.canPlay(target.id,col,row),area=battle.reach(target.id,col,row),{x,y}=battle.cellCenter(col,row);
        if(!spell){g.fillStyle='#dbe6ff24';g.fillRect(GRID.x,y-GRID.cell/2,GRID.cell*GRID.cols,GRID.cell);g.fillRect(x-GRID.cell/2,GRID.y,GRID.cell,GRID.cell*GRID.rows);}
        if(area){
          g.fillStyle=ok?'#35d06a4a':'#ff4a4a40';g.fillRect(area.x0,area.y0,area.x1-area.x0,area.y1-area.y0);
          g.strokeStyle=ok?'#8affb0':'#ff8a8a';g.lineWidth=1.5;g.setLineDash([6,4]);g.strokeRect(area.x0,area.y0,area.x1-area.x0,area.y1-area.y0);g.setLineDash([]);
        }
        if(!spell){
          g.fillStyle=ok?'#6ee07a55':'#ff4a4a66';g.fillRect(x-GRID.cell/2+2,y-GRID.cell/2+2,GRID.cell-4,GRID.cell-4);
          const img=Pixel.sprite(target.id);if(target.id!=='fence')image(Pixel.pedestal(CARDS[target.id].base),x,y+13,PX,.7);image(img,x,target.id==='fence'?y+1:y-14,PX,.85);
        }else image(Pixel.sprite('ember'),x,WALL_Y-30,1.5,.9);
      }
    }
    for(const n of numbers){
      const img=Pixel.number(n.value,n.color),scale=(n.big?2.6:1.9)*(n.age<.08?1.35:1);image(img,n.x,n.y-n.age*34,scale,clamp((.7-n.age)*4,0,1));
    }
    for(const e of effects)if(e.type==='item'){
      const t=clamp((e.age-.45)/.65,0,1),k=t*t;image(Pixel.sprite(e.id),mix(e.x,e.id==='peach'?28:70,k),mix(e.y-Math.sin(Math.min(1,e.age/.45)*Math.PI)*22,606,k),1.7);
    }
    if(battle.pendingUpgrades&&!battle.offer&&battle.status==='play'){
      const y=472+Math.sin(clock*5)*3,label=battle.pendingUpgrades>1?`升级 ×${battle.pendingUpgrades}`:'升级';
      button(label,battle.hero.x-48,y,96,32,()=>{selected=null;battle.openUpgrade();},{size:18});g.fillStyle='#8a4e12';g.beginPath();g.moveTo(battle.hero.x-7,y+37);g.lineTo(battle.hero.x+7,y+37);g.lineTo(battle.hero.x,y+45);g.fill();
    }
    if(!battle.units.length&&battle.status==='play'&&!battle.offer&&!drag&&battle.deck.archer&&battle.time<25){
      const t=clock*.55%1,k=t<.75?t/.75:1,ease=k*k*(3-2*k),y=mix(690,430,ease);
      g.globalAlpha=t<.75?.85:.85*(1-(t-.75)*4);image(Pixel.sprite('archer'),195,y,1.5,g.globalAlpha);g.globalAlpha=1;
      text(selected?'点一个格子放下':'按住卡牌，拖到战场',195,360,17,'#ffe9b0',{font:TITLE,width:4});
    }
    if(banner){
      const inOut=clamp(Math.min(banner.age*5,(banner.life-banner.age)*3),0,1);g.globalAlpha=inOut;
      if(banner.boss){const h=62;const band=g.createLinearGradient(0,0,CW,0);band.addColorStop(0,'#8a101c00');band.addColorStop(.5,'#8a101cee');band.addColorStop(1,'#8a101c00');g.fillStyle=band;g.fillRect(0,330,CW,h);}
      text(banner.text,195,361,banner.boss?31:27,banner.boss?'#ffd0b8':'#ffe9b0',{font:TITLE,width:6});g.globalAlpha=1;
    }
    if(notice){g.globalAlpha=clamp((1.3-notice.age)*3,0,1);text(notice.text,195,622-notice.age*8,14,'#ffb0a0',{width:4});g.globalAlpha=1;}
  }

  // ── Overlays ──
  function dim(alpha=.8){g.fillStyle=`rgba(7,8,22,${alpha})`;g.fillRect(0,0,CW,CH);zones=[];}
  function ribbon(label,y,color='#a8242c'){
    g.fillStyle='#0a0a18';g.beginPath();g.moveTo(26,y+10);g.lineTo(364,y+10);g.lineTo(350,y+32);g.lineTo(364,y+54);g.lineTo(26,y+54);g.lineTo(40,y+32);g.fill();
    g.fillStyle=Pixel.darken(color,.6);g.beginPath();g.moveTo(31,y+13);g.lineTo(359,y+13);g.lineTo(346,y+32);g.lineTo(359,y+51);g.lineTo(31,y+51);g.lineTo(44,y+32);g.fill();
    panel(64,y,262,46,{fill:color});text(label,195,y+24,26,'#ffe9b0',{font:TITLE,width:5});
  }
  function effectLines(option){
    if(option.group==='rune')return {desc:RUNES[option.id].desc,gain:`${RUNES[option.id].label} +${Math.round(RUNES[option.id].levels[option.stars-1]*100)}%`};
    const card=CARDS[option.id],gain=card.levels[option.stars-1];
    return gain?{desc:'',gain:Object.entries(gain).map(([key,value])=>`${EFFECT_TEXT[key]} +${Math.round(value*100)}%`).join('　')}:{desc:card.desc,gain:''};
  }
  function drawOffer(){
    dim(.8);ribbon('升级',128);
    const {options:list,starter}=battle.offer,w=114,h=232,y=206;
    list.forEach((option,i)=>{
      const pop=clamp(offerAge*6-i*.5,0,1),x=195+(i-(list.length-1)/2)*122-w/2,top=y+(1-pop)*30,rune=option.group==='rune',def=rune?RUNES[option.id]:CARDS[option.id];
      g.save();g.globalAlpha=pop;if(!pop){g.restore();return;}
      panel(x,top,w,h,{fill:'#252a50',edge:rune?'#4a8ae0':'#d89a34',shine:rune?'#b8dcff':'#ffe08a'});
      g.fillStyle=rune?'#2860a8':'#a86a18';g.fillRect(x+4,top+4,w-8,27);text(def.name,x+w/2,top+18,16);
      icon(option.group,option.id,x+w/2,top+75,74);stars(option.stars,x+w/2,top+123,14);
      if(!rune)drop(x+w/2+32,top+108,10,def.cost);
      g.fillStyle='#171a36';g.fillRect(x+8,top+138,w-16,h-148);
      const {desc,gain}=effectLines(option);let line=top+154;
      if(desc)line=wrap(desc,x+w/2,line,w-24,12,'#d0d8f4');if(gain)wrap(gain,x+w/2,line,w-22,13,'#7cf09a');
      if(option.stars===1){g.fillStyle='#d8352f';g.fillRect(x+5,top+34,24,16);text('新',x+17,top+42,11,'#fff',{stroke:null});}
      g.restore();zone(x,y,w,h,'offer',i);
    });
    if(starter)text('点击卡牌，收入卡组',195,476,15,'#ffe9b0',{font:TITLE});
    else button(`换一批 ×${battle.rerolls}`,135,462,120,36,()=>{if(battle.reroll())offerAge=0;},{enabled:battle.rerolls>0,size:15});
    text('卡组',195,532,18,'#ffe9b0',{font:TITLE});
    [['card',battle.deck],['rune',battle.runes]].forEach(([group,owned],row)=>{
      const ids=Object.keys(owned);
      for(let i=0;i<MAX_DECK;i++){
        const x=35+i*64,cy=580+row*70;
        if(ids[i]){panel(x-25,cy-27,50,58,{fill:'#171a34',edge:row?'#4a8ae0':'#d89a34',shine:row?'#b8dcff':'#ffe08a'});icon(group,ids[i],x,cy-3,40);stars(owned[ids[i]],x,cy+23,9);}
        else{notch(x-25,cy-27,50,58,3,row?'#1c3a68aa':'#5a4420aa');text(row?'符':'将',x,cy+1,22,row?'#3a68a8':'#94743a',{font:TITLE,stroke:null});}
      }
    });
  }
  function drawPause(){
    dim(.78);ribbon('暂停',190);panel(45,262,300,264,{fill:'#1c2044'});
    [['波次',`${battle.wave} / ${battle.waves}`],['击败妖怪',battle.kills],['等级',battle.level]].forEach(([label,value],i)=>{text(label,70,292+i*30,14,'#a8b4dc',{align:'left',weight:500});text(value,320,292+i*30,15,'#ffe9b0',{align:'right'});});
    const comfort=options.comfort;
    button(comfort.sound?'声音 开':'声音 关',66,380,122,34,options.toggleSound,{tone:'dark',size:14});button(comfort.motion?'震动 开':'震动 关',202,380,122,34,options.toggleMotion,{tone:'dark',size:14});
    button('继续守关',66,430,258,38,()=>pause(false));button('返回主界面',66,478,258,30,()=>options.onExit?.(),{tone:'dark',size:14});
  }
  function drawResult(){
    const won=battle.status==='won',loot=options.loot;if(resultAge<.9)return;
    dim(clamp((resultAge-.9)*2,0,.82));ribbon(won?'胜利':'城墙失守',150,won?'#a8242c':'#3c4468');panel(36,226,318,394,{fill:'#1c2044'});
    text(CHAPTER.name,195,254,15,'#a8b4dc',{font:TITLE});text(won?'妖王伏诛，山门无恙':'重整旗鼓，再来一次',195,284,21,'#ffe9b0',{font:TITLE,width:4});
    [['时长',`${Math.floor(battle.time/60)}:${String(Math.floor(battle.time%60)).padStart(2,'0')}`],['击败',battle.kills],['波次',`${battle.wave}/${battle.waves}`]].forEach(([label,value],i)=>{const x=93+i*102;panel(x-44,306,88,46,{fill:'#14172e'});text(label,x,320,11,'#8c98c4',{weight:500,stroke:null});text(value,x,338,16);});
    text('战利品（已存入背包）',195,376,14,'#ffe08a');
    (loot||[]).slice(0,10).forEach((item,i)=>{
      const x=75+i%5*60,y=414+Math.floor(i/5)*74;panel(x-25,y-25,50,50,{fill:'#171a34',edge:item.color,shine:item.color});
      if(item.sprite)image(Pixel.sprite(item.sprite),x,y,1.9);else if(item.image?.complete&&item.image.naturalWidth)g.drawImage(item.image,x-18,y-18,36,36);
      if(item.count>1)text('×'+item.count,x+22,y+18,12,'#fff',{align:'right'});text(item.name,x,y+35,10,'#c8d2f4',{weight:500,width:2,max:58});
    });
    button('确认',115,570,160,36,()=>options.onExit?.());
  }

  function draw(){
    zones=[];drawWorld();
    const jolt=options.comfort?.motion?shake:0,ox=jolt>.3?Math.round(rand(-1,1)*jolt):0,oy=jolt>.3?Math.round(rand(-1,1)*jolt):0;
    g.setTransform(DENSITY,0,0,DENSITY,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.imageSmoothingEnabled=false;
    g.fillStyle='#0a0b1c';g.fillRect(0,0,CW,CH);g.drawImage(world,ox,oy,W*PX,H*PX);
    g.globalCompositeOperation='lighter';
    for(const q of lights){g.globalAlpha=q.strength*.2;const r=q.r*PX*.8;g.drawImage(Scene.glow(q.color),q.x*PX-r+ox,q.y*PX-r+oy,r*2,r*2);}
    g.globalAlpha=1;g.globalCompositeOperation='source-over';
    if(hurt>0||battle.wallHp<battle.wallMax*.3){const a=Math.max(hurt*.6,battle.wallHp<battle.wallMax*.3?.16+.08*Math.sin(clock*5):0),red=g.createLinearGradient(0,430,0,640);red.addColorStop(0,'#ff203000');red.addColorStop(1,'#ff2030');g.globalAlpha=a;g.fillStyle=red;g.fillRect(0,430,CW,210);g.globalAlpha=1;}
    drawBottom();drawOverField();drawHud();
    if(drag?.moved&&!drag.cell){g.globalAlpha=.94;drawCard(drag.id,drag.x,drag.y-CARD_H/2,{lift:true,plain:true});g.globalAlpha=1;}
    if(battle.offer)drawOffer();else if(battle.status!=='play')drawResult();else if(paused)drawPause();
  }

  // ── Input ── Dragging a card aims above the finger so the target cell stays visible.
  function point(event){const r=canvas.getBoundingClientRect();return {x:(event.clientX-r.left)*CW/r.width,y:(event.clientY-r.top)*CH/r.height};}
  function cellAt(x,y){
    const col=Math.floor((x-GRID.x)/GRID.cell),row=Math.floor((y-GRID.y)/GRID.cell);
    return col<0||col>=GRID.cols||row<0||row>=GRID.rows?null:{col,row};
  }
  function refuse(id){
    if(!battle.ready(id))say(`${CARDS[id].name} 冷却中`);else if(!battle.affordable(id))say('灵力不足');else return false;
    sound('hit');return true;
  }
  function down(event){
    if(!battle||drag)return;event.preventDefault();canvas.setPointerCapture?.(event.pointerId);
    const {x,y}=point(event),hit=[...zones].reverse().find(q=>x>=q.x&&x<=q.x+q.w&&y>=q.y&&y<=q.y+q.h);
    if(hit?.action==='card'){
      if(selected===hit.data){selected=null;return;}
      if(!refuse(hit.data))drag={id:hit.data,x,y,startX:x,startY:y,moved:false,cell:null,pointer:event.pointerId};
      return;
    }
    if(hit){pressed=hit;pressed.pointer=event.pointerId;return;}
    if(selected&&!battle.offer&&!paused){
      const cell=cellAt(x,y);
      if(cell){if(battle.play(selected,cell.col,cell.row))selected=null;else if(!refuse(selected))say('这里已有守军');}
    }
  }
  function move(event){
    if(!drag||drag.pointer!==event.pointerId)return;
    const {x,y}=point(event);drag.x=x;drag.y=y;
    if(Math.hypot(x-drag.startX,y-drag.startY)>8){drag.moved=true;selected=null;}
    drag.cell=cellAt(x,y-40);
  }
  function up(event){
    if(drag&&drag.pointer===event.pointerId){
      const {id,cell,moved}=drag;drag=null;
      if(!moved)selected=id;else if(cell&&!battle.play(id,cell.col,cell.row))say(battle.affordable(id)?'这里已有守军':'灵力不足');
      return;
    }
    if(!pressed||pressed.pointer!==event.pointerId)return;
    const hit=pressed,{x,y}=point(event);pressed=null;
    if(x<hit.x-12||x>hit.x+hit.w+12||y<hit.y-12||y>hit.y+hit.h+12)return;
    if(typeof hit.action==='function')hit.action();
    else if(hit.action==='offer'){if(offerAge>.3)battle.choose(hit.data);}
    else if(hit.action==='item'&&!battle.useItem(hit.data))say(hit.data==='peach'?'城墙完好，先留着仙桃':'灵力已满');
  }
  return {init,start,stop,pause,isPaused:()=>paused,get battle(){return battle;}};
})();
