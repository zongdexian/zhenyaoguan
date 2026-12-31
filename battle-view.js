'use strict';

// Draws a battle and turns touches into battle commands. All UI lives on the canvas so it can move to a
// platform without a DOM later.
const BattleView=(()=>{
  const CW=390,CH=844,DENSITY=2,TAU=Math.PI*2,{PX,W,H}=Scene;
  const TEXT='"PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif',TITLE='"Songti SC","STSong","Noto Serif SC","SimSun",serif';
  const HAND_Y=664,CARD_W=54,CARD_H=78,FLAT=.5;
  const SHOT_COLOR={crescent:'#ffc46a',moon:'#a4d0f4',arrow:'#6ff0e0',frost:'#9cd4ff',sun:'#ff8a24'};
  const HIT_COLOR={crescent:'#ffe2a0',moon:'#d8f2ff',arrow:'#c8fff4',frost:'#b8e4ff',sun:'#ffb04a'};
  let canvas,g,world,p,shade,l,glowing,e,blur,b,scene,shafts,sigils,small,spirals,lamp;
  let battle=null,options={},frame=0,last=0,clock=0,carry=0,speed=1,paused=false,offerAge=0,resultAge=0;
  let particles=[],effects=[],numbers=[],lights=[],zones=[],drag=null,selected=null,pressed=null;
  let shake=0,hurt=0,eclipse=0,streak={count:0,age:9},banner=null,notice=null,cast={hero:0,pet:0},lastSound={};
  const rand=(a,z)=>a+Math.random()*(z-a),clamp=(v,a,z)=>Math.max(a,Math.min(z,v)),mix=(a,z,t)=>a+(z-a)*t;
  const ax=x=>Math.round(x/PX);

  function init(element){
    canvas=element;canvas.width=CW*DENSITY;canvas.height=CH*DENSITY;g=canvas.getContext('2d');
    world=Scene.canvas(W,H);p=world.getContext('2d');shade=Scene.canvas(W,H);l=shade.getContext('2d');
    glowing=Scene.canvas(W,H);e=glowing.getContext('2d');blur=Scene.canvas(Math.round(W/4),Math.round(H/4));b=blur.getContext('2d');
    canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);
    canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',()=>{drag=null;pressed=null;});
  }
  function prepare(){
    if(scene)return;
    scene=Scene.battlefield();lamp=Scene.candles();
    shafts=[Scene.shaft('teal',{x:54,y:98,w:20,bend:16},{x:92,y:235,w:60},137),Scene.shaft('amber',{x:206,y:98,w:20,bend:-16},{x:150,y:250,w:66},152)];
    sigils={teal:Scene.sigil('#45e0d4'),gold:Scene.sigil('#ffb347',1),blue:Scene.sigil('#7ab8ff',1),red:Scene.sigil('#ff4a2a'),white:Scene.sigil('#d8e8ff',1),green:Scene.sigil('#5cd890')};
    small=new Map(Object.entries({teal:'#45e0d4',gold:'#ffb347',blue:'#7ab8ff',red:'#ff4a2a',white:'#d8e8ff',green:'#5cd890'}).map(([name,color],i)=>[sigils[name],Scene.rune(color,i%2)]));
    spirals={frost:Scene.galaxy(['#ffffff','#b8e4ff','#4a8cf0']),sun:Scene.galaxy(['#fff8d8','#ffc46a','#e0502a'])};
  }
  function start(state,settings){
    prepare();battle=state;options=settings;particles=[];effects=[];numbers=[];drag=selected=pressed=banner=notice=null;
    shake=hurt=eclipse=carry=last=offerAge=resultAge=0;paused=false;cast={hero:0,pet:0};streak={count:0,age:9};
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
  function mote(x,y,vx,vy,color,life,size=1,rise=0){if(particles.length<620)particles.push({x,y,vx,vy,color,life,max:life,size,rise});}
  function burst(x,y,colors,count,power,life=.5,rise=0){
    for(let i=0;i<count;i++){const a=rand(0,TAU),v=rand(.2,1)*power;mote(x,y,Math.cos(a)*v,Math.sin(a)*v*.7,colors[i%colors.length],rand(.5,1)*life,Math.random()<.35?2:1,rise);}
  }
  const effect=(type,x,y,life,extra={})=>effects.push({type,x,y,age:0,life,...extra});
  const circle=(x,y,size,color,life=.8,extra={})=>effect('circle',x,y,life,{size,color,...extra});
  const beam=(x,y,color,width=16,life=.7,height=190)=>effect('beam',x,y,life,{color,width,height});
  function say(text){notice={text,age:0};}

  // The dead come apart: their own pixels lift off as ash.
  const outlines=new Map();
  function dissolve(enemy){
    const img=Pixel.sprite(enemy.type);let points=outlines.get(img);
    if(!points){
      points=[];const d=img.getContext('2d').getImageData(0,0,img.width,img.height).data;
      for(let y=0;y<img.height;y++)for(let x=0;x<img.width;x++)if(d[(y*img.width+x)*4+3])points.push([x-img.width/2,y-img.height]);
      outlines.set(img,points);
    }
    const count=enemy.boss?230:46,left=enemy.x,foot=enemy.y+enemy.radius*.7;
    for(let i=0;i<count;i++){
      const q=points[Math.floor(Math.random()*points.length)];
      mote(left+q[0]*PX,foot+q[1]*PX,rand(-16,26),rand(-26,8),['#ffffff','#c4d4ec','#8ff4ea','#78839c'][i%4],rand(.45,enemy.boss?1.9:1.15),Math.random()<.4?2:1,-46);
    }
  }
  function drainEvents(){
    for(const v of battle.events){
      if(v.type==='shoot'){
        if(v.kind==='crescent')cast.hero=1;if(v.kind==='moon')cast.pet=1;
        burst(v.x,v.y,[SHOT_COLOR[v.kind],'#ffffff'],5,46,.26);sound('shoot',{crescent:'staff',moon:'orb',arrow:'arrow',frost:'ice'}[v.kind]);
      }else if(v.type==='hit'){
        const color=SHOT_COLOR[v.kind];burst(v.x,v.y-14,[color,'#ffffff'],v.kind==='sun'?14:7,100,.36);effect('spark',v.x,v.y-14,.18,{color});
        if(v.kind==='crescent')effect('slash',v.x,v.y-12,.24,{color,angle:rand(-.7,.7)});
        numbers.push({value:v.amount,x:v.x+rand(-9,9),y:v.y-34-(v.enemy.boss?46:0),age:0,color:HIT_COLOR[v.kind],big:v.kind==='sun'});
        if(numbers.length>30)numbers.shift();sound('hit');
      }else if(v.type==='kill'){
        streak.count++;streak.age=0;dissolve(v.enemy);circle(v.x,v.y+8,v.enemy.boss?120:27,v.enemy.boss?'gold':'teal',v.enemy.boss?1.6:.7);
        effect('soul',v.x,v.y-14,.8,{bend:rand(-60,60)});
        if(v.enemy.boss){shake=10;beam(v.x,v.y,'#ffc46a',70,1.5,420);effect('nova',v.x,v.y-10,1,{size:200,color:'#ffd87a'});sound('bossKill');}else sound('kill');
      }else if(v.type==='place'){
        const color=UNIT_LIGHT[v.id];circle(v.x,v.y+14,54,color.sigil,1);beam(v.x,v.y+14,color.light,30,.75);burst(v.x,v.y+14,[color.light,'#ffffff'],22,70,.9,-60);sound('pickup');
      }else if(v.type==='cast'){shake=Math.max(shake,3);circle(v.x,WALL_Y-10,64,'gold',.9);effect('nova',v.x,WALL_Y-10,.5,{size:70,color:'#ffb347'});sound('shoot','grenade');
      }else if(v.type==='freeze'){effect('spiral',v.x,v.y+6,1.1,{size:46,kind:'frost'});burst(v.x,v.y-12,['#ffffff','#9cd4ff'],12,60,.7,-20);
      }else if(v.type==='bite'){burst(v.x,v.y,['#ff9a5a','#9498b4'],7,70,.3);sound('hit');
      }else if(v.type==='lost'){burst(v.x,v.y,['#5c5f7c','#9498b4','#ffb347'],30,120,.7);shake=Math.max(shake,3);sound('playerHurt');
      }else if(v.type==='wall'){hurt=.5;shake=Math.max(shake,4);effect('nova',v.x,v.y,.4,{size:34,color:'#ff5a3a'});sound('playerHurt');
      }else if(v.type==='wave')banner={text:v.final?'最后一波':`第${numeral(v.wave)}波`,age:0,life:2.2};
      else if(v.type==='boss'){
        banner={text:'日 蚀',sub:ENEMIES[v.enemy].name+' 降临',age:0,life:3.4};shake=7;sound('bossAppear');
        for(let i=0;i<5;i++)effect('bolt',60+i*68,rand(210,420),.5+i*.13,{delay:i*.12,seed:i});circle(195,GRID.y+40,170,'red',2.6);
      }else if(v.type==='drop')effect('item',v.x,v.y-14,1.1,{id:v.id});
      else if(v.type==='item'){const heal=v.id==='candle';effect('nova',heal?195:44,heal?WALL_Y+16:776,.6,{size:heal?170:60,color:heal?'#ffb347':'#7ab4ff'});if(heal)beam(battle.hero.x,battle.hero.y+18,'#ffc46a',60,.8);sound('pickup');
      }else if(v.type==='upgrade'){
        for(const unit of battle.units)if(v.group==='omen'||unit.id===v.id){circle(unit.x,unit.y+14,46,'gold',.9);beam(unit.x,unit.y+14,'#ffc46a',24,.7,130);}
        beam(battle.hero.x,battle.hero.y+18,'#ffc46a',34,.9);circle(battle.hero.x,battle.hero.y+18,60,'gold',1.1);sound('levelUp');
      }else if(v.type==='level')sound('levelUp');
      else if(v.type==='finish'){drag=selected=null;options.onFinish?.(v.status);}
    }
    battle.events.length=0;
  }
  function numeral(n){return '零一二三四五六七八九十'[n]||n;}
  function animate(dt){
    shake*=Math.exp(-9*dt);hurt=Math.max(0,hurt-dt);cast.hero=Math.max(0,cast.hero-dt*4);cast.pet=Math.max(0,cast.pet-dt*3.4);
    eclipse+=((battle.enemies.some(enemy=>enemy.boss)?1:0)-eclipse)*Math.min(1,dt*2.2);
    streak.age+=dt;if(streak.age>3)streak.count=0;
    for(const q of particles){const keep=Math.max(0,1-2.6*dt);q.life-=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx=q.vx*keep+Math.sin(clock*3+q.y*.05)*14*dt;q.vy=q.vy*keep+q.rise*dt;}
    particles=particles.filter(q=>q.life>0);
    for(const list of [effects,numbers])for(const v of list)v.age+=dt;
    effects=effects.filter(v=>v.age<v.life+(v.delay||0));numbers=numbers.filter(n=>n.age<.75);
    if(banner&&(banner.age+=dt)>banner.life)banner=null;
    if(notice&&(notice.age+=dt)>1.3)notice=null;
    for(const shot of battle.shots)if(Math.random()<.8)mote(shot.x,shot.y,rand(-9,9),rand(-9,9),SHOT_COLOR[shot.kind],.34,Math.random()<.4?2:1);
    for(const sun of battle.suns){
      for(let i=0;i<4;i++)mote(sun.x+rand(-22,22),sun.y+rand(2,20),rand(-20,20),rand(-10,30),['#fff8d8','#ffc46a','#ff7a24','#c8401e'][i],rand(.3,.9),2,-40);
      if(Math.random()<.3)circle(sun.x,sun.y+16,34,'gold',.9);
    }
    if(dt&&Math.random()<.5)mote(rand(0,CW),rand(140,640),rand(-4,4),rand(-12,-3),eclipse>.5?'#ff8a4a':Math.random()<.5?'#8ff4ea':'#c9c2e6',rand(1.4,3),1,-2);
  }

  // ── World ──
  const UNIT_LIGHT={archer:{light:'#45e0d4',sigil:'teal'},priest:{light:'#7ab8ff',sigil:'blue'},fence:{light:'#5cd890',sigil:'green'}};
  function put(img,x,footY,{alpha=1,sx=1,sy=1,to=p}={}){
    const w=Math.round(img.width*sx),h=Math.round(img.height*sy);
    to.globalAlpha=alpha;to.drawImage(img,Math.round(x/PX-w/2),Math.round(footY/PX)-h,w,h);to.globalAlpha=1;
  }
  function shadow(x,y,r,alpha=.5){
    p.globalAlpha=alpha;p.fillStyle='#04030a';const cx=ax(x),cy=ax(y),w=r/PX,h=w*.42;
    for(let j=-Math.floor(h);j<=h;j++){const s=Math.round(w*Math.sqrt(1-(j/(h+.5))**2));p.fillRect(cx-s,cy+j,s*2,1);}
    p.globalAlpha=1;
  }
  const light=(x,y,r,color,strength=1)=>lights.push({x:x/PX,y:y/PX,r:r/PX,color,strength});
  // Circles lie on the floor: rotate first, then flatten.
  function decal(img,x,y,r,turn,alpha,to=e){
    if(alpha<=0||r<=0)return;
    if(r<60&&small.has(img))img=small.get(img);
    to.save();to.imageSmoothingEnabled=true;to.globalAlpha=Math.min(1,alpha);to.translate(x/PX,y/PX);to.scale(1,FLAT);to.rotate(turn);const s=r/PX;to.drawImage(img,-s,-s,s*2,s*2);to.restore();
  }
  function halo(x,y,r,color,alpha,to=e,flat=1){to.globalAlpha=Math.min(1,alpha);const s=r/PX;to.drawImage(Scene.glow(color),x/PX-s,y/PX-s*flat,s*2,s*2*flat);to.globalAlpha=1;}
  function miniBar(x,y,w,value,color){
    p.fillStyle='#07060f';p.fillRect(ax(x)-w/2-1,ax(y)-1,w+2,3);p.fillStyle=color;p.fillRect(ax(x)-w/2,ax(y),Math.max(1,Math.round(w*clamp(value,0,1))),1);
  }
  function drawUnit(unit){
    const fence=unit.id==='fence',pop=unit.born<.3?1+Math.sin(unit.born/.3*Math.PI)*.2:1,jolt=unit.hurt>0?Math.sin(clock*70)*2:0,tone=UNIT_LIGHT[unit.id];
    shadow(unit.x,unit.y+18,fence?28:22);
    if(!fence){put(Pixel.plinth(),unit.x+jolt,unit.y+29);decal(sigils[tone.sigil],unit.x,unit.y+14,29+unit.attack*7,clock*.6+unit.uid,.3+unit.attack*.6);}
    const img=Pixel.sprite(unit.id,unit.attack>.45?1:0),foot=fence?unit.y+27:unit.y+19-(Math.sin(clock*2+unit.uid)>.2?PX:0)+unit.attack*2;
    put(img,unit.x+jolt+(fence?0:2),foot,{sx:2-pop,sy:pop});
    if(unit.born<.45||unit.hurt>0)put(Pixel.tint(img,'#ffffff'),unit.x+jolt+(fence?0:2),foot,{alpha:unit.hurt>0?.5:1-unit.born/.45,sx:2-pop,sy:pop});
    light(unit.x,unit.y-6,fence?52:82,fence?'#ffb347':tone.light,fence?.5:.8+unit.attack*.5);
    if(!fence)halo(unit.x+20,unit.y-28,15,tone.light,.35+unit.attack*.5);
    if(unit.hp<unit.maxHp)miniBar(unit.x,unit.y+27,24,unit.hp/unit.maxHp,'#7af0a0');
  }
  function drawEnemy(enemy){
    const img=Pixel.sprite(enemy.type,enemy.moving&&Math.sin(enemy.phase)>0?1:0),floats=enemy.type==='wraith'||enemy.boss;
    const bob=enemy.frozen?0:floats?3+Math.sin(clock*3+enemy.uid)*2.4:enemy.moving?Math.abs(Math.sin(enemy.phase))*2.4:0;
    const foot=enemy.y+enemy.radius*.7-bob+Math.sin(enemy.attack*Math.PI)*6,rise=clamp((enemy.y-(GRID.y-34))/30,0,1);
    shadow(enemy.x,enemy.y+enemy.radius*.6,enemy.radius*(enemy.boss?1.3:.95),.45*rise);
    if(enemy.boss){decal(sigils.red,enemy.x,enemy.y+18,84+Math.sin(clock*2)*4,-clock*.5,.55);light(enemy.x,enemy.y-46,190,'#ffa070',1.3);halo(enemy.x,enemy.y-78,54,'#ff8a3a',.2);}
    else if(rise<1)decal(sigils.white,enemy.x,enemy.y+8,24,clock*2,(1-rise)*.8);
    put(img,enemy.x,foot,{alpha:rise});
    if(enemy.flash>0)put(Pixel.tint(img,'#ffffff'),enemy.x,foot,{alpha:.8});
    else if(enemy.frozen>0){put(Pixel.tint(img,'#9cd4ff'),enemy.x,foot,{alpha:.7});light(enemy.x,enemy.y,60,'#7ab8ff',.9);}
    else if(enemy.slow>0)put(Pixel.tint(img,'#7ab8ff'),enemy.x,foot,{alpha:.3});
    if(enemy.type==='wraith')light(enemy.x,enemy.y-10,42,'#5cf0e0',.55);else if(enemy.type==='gargoyle')light(enemy.x,enemy.y-10,56,'#ff7a3a',.6);
    if(!enemy.boss&&enemy.hp<enemy.maxHp&&rise===1)miniBar(enemy.x,foot-img.height*PX-4,enemy.type==='gargoyle'?22:14,enemy.hp/enemy.maxHp,'#ff6a4a');
  }
  function drawWorld(){
    lights=[];e.globalCompositeOperation='source-over';e.globalAlpha=1;e.fillStyle='#000';e.fillRect(0,0,W,H);e.globalCompositeOperation='lighter';
    p.globalAlpha=1;p.globalCompositeOperation='source-over';p.drawImage(scene,0,0);
    const flicker=i=>Math.sin(clock*8+i*2.3)*.1,calm=1-eclipse;
    Scene.FIRES.forEach(([x,y,kind],i)=>{
      if(y>Scene.LINE-20)p.drawImage(lamp,x-10,y-6);
      light(x*PX,y*PX,kind==='teal'?92:100,kind==='teal'&&eclipse<.5?'#2cc0c4':'#ff9a3a',.95+flicker(i));
    });
    e.globalAlpha=(.8+Math.sin(clock*.7)*.12)*(1-eclipse*.6);e.drawImage(shafts[0],0,0);e.globalAlpha=(.85+Math.sin(clock*.6+2)*.1)*(1-eclipse*.3);e.drawImage(shafts[1],0,0);e.globalAlpha=1;
    light(81,150,95,'#2cc0c4',.9*calm);light(120,270,130,'#2c9ac4',.7*calm);light(309,150,95,'#ffb347',1);light(260,270,130,'#ff9a4a',.8);
    light(195,GRID.y+12,150,eclipse>.5?'#ff4a24':'#ffb86a',.75);
    const sealX=Scene.SEAL.x*PX,sealY=Scene.SEAL.y*PX,sealR=Scene.SEAL.r*PX;
    decal(sigils.teal,sealX,sealY,sealR,clock*.06,(.26+.1*Math.sin(clock*1.3))*calm);decal(sigils.red,sealX,sealY,sealR,-clock*.12,.75*eclipse);light(sealX,sealY,190,eclipse>.5?'#ff4a2a':'#4a90c8',.55);
    const sunX=130,sunY=GRID.y/PX-34,sunR=19+eclipse*4;
    Scene.blackSun(p,sunX,sunY,sunR,clock,eclipse>.5?['#fff0d0','#ff9a4a','#ff4a1e','#8a141c']:['#fff8d8','#ffd87a','#ff9a3a','#c8401e']);light(195,sunY*PX,85,'#ffd8a0',1.1);
    halo(195,sunY*PX,62+eclipse*34,eclipse>.5?'#ff4a1e':'#ff9a3a',.5+eclipse*.15);e.globalCompositeOperation='source-over';e.fillStyle='#000';e.beginPath();e.arc(sunX,sunY,sunR,0,TAU);e.fill();e.globalCompositeOperation='lighter';
    for(const v of effects)if(v.type==='circle')drawCircle(v);
    const actors=[...battle.units.map(unit=>({y:unit.y+16,draw:()=>drawUnit(unit)})),...battle.enemies.map(enemy=>({y:enemy.y,draw:()=>drawEnemy(enemy)}))];
    actors.sort((q,z)=>q.y-z.y);for(const actor of actors)actor.draw();
    const {hero,pet}=battle,bob=Math.sin(clock*2)>0?PX:0,hover=Math.sin(clock*1.9)*4;
    shadow(hero.x,hero.y+17,24);shadow(pet.x,pet.y+20,10,.35);decal(sigils.gold,hero.x,hero.y+16,44+cast.hero*8,clock*.5,.42+cast.hero*.4);
    put(Pixel.sprite('watcher',cast.hero>.35?1:0),hero.x,hero.y+21-bob);put(Pixel.sprite('wisp',cast.pet>.35?1:0),pet.x,pet.y+4+hover);
    light(hero.x+18,hero.y-34,150,'#ffb347',1.15+cast.hero*.5);halo(hero.x+22,hero.y-48,30,'#ffb347',.5+cast.hero*.4);light(pet.x,pet.y-10,60,'#7ab8ff',.8);halo(pet.x,pet.y-14+hover,22,'#9cd4ff',.35);
    for(const shot of battle.shots)light(shot.x,shot.y,62,SHOT_COLOR[shot.kind],1);
    for(const sun of battle.suns){light(sun.x,sun.y,210,'#ff8a24',1.7);p.drawImage(Pixel.swirl('sun',14,clock*1.6),ax(sun.x)-14,ax(sun.y)-14);}

    // Light the floor, then let everything that glows burn through on top.
    l.globalCompositeOperation='source-over';l.globalAlpha=1;l.fillStyle='#4c4a74';l.fillRect(0,0,W,H);if(eclipse>.01){l.globalAlpha=eclipse;l.fillStyle='#54343f';l.fillRect(0,0,W,H);}
    l.globalCompositeOperation='lighter';
    for(const q of lights){l.globalAlpha=clamp(q.strength*.72,0,1);l.drawImage(Scene.glow(q.color),q.x-q.r,q.y-q.r*.8,q.r*2,q.r*1.6);}
    if(eclipse>.01){p.globalCompositeOperation='saturation';p.globalAlpha=eclipse*.5;p.fillStyle='#808080';p.fillRect(0,0,W,H);p.globalAlpha=1;}
    p.globalCompositeOperation='multiply';p.drawImage(shade,0,0);p.globalCompositeOperation='source-over';
    Scene.FIRES.forEach(([x,y,kind],i)=>{
      if(y>Scene.LINE-20)for(const [dx,dy] of [[-6,-1],[-1,-5],[4,-2]])Scene.flame(p,x+dx,y+dy,clock,i*3+dx,.32);
      else Scene.flame(p,x,y,clock,i+1,kind==='teal'?.95:.6,eclipse>.5&&kind==='teal'?'red':kind);
      halo(x*PX,y*PX-6,24,kind==='teal'&&eclipse<.5?'#2cc0c4':'#ff9a3a',.26+flicker(i));
    });
    for(const shot of battle.shots)drawShot(shot);
    for(const sun of battle.suns){decal(spirals.sun,sun.x,sun.y+18,56,clock*7,.95);halo(sun.x,sun.y,52,'#ff8a24',.85);}
    for(const v of effects)drawEffect(v);
    for(const q of particles){const c=q.max>1.3?p:e;c.globalAlpha=Math.min(1,q.life/q.max*1.7);c.fillStyle=q.color;c.fillRect(ax(q.x),ax(q.y),q.size,q.size);}
    e.globalAlpha=1;p.globalAlpha=1;p.globalCompositeOperation='lighter';p.drawImage(glowing,0,0);
    if(eclipse>.01){halo(20,700,330,'#a81424',eclipse*.34,p);halo(380,60,300,'#a81424',eclipse*.3,p);}
    p.globalCompositeOperation='source-over';
    b.globalCompositeOperation='source-over';b.imageSmoothingEnabled=true;b.drawImage(glowing,0,0,blur.width,blur.height);
  }
  function drawCircle(v){
    const t=v.age/v.life,grow=1-(1-Math.min(1,t*2.4))**3,fade=t<.45?1:1-(t-.45)/.55;
    decal(sigils[v.color],v.x,v.y,v.size*grow,v.age*1.6,fade*1.1);
    halo(v.x,v.y,v.size*1.1*grow,{teal:'#2cc0c4',gold:'#ffa040',blue:'#4a90ff',red:'#ff3a24',green:'#3cc878',white:'#a8c0ff'}[v.color],fade*.42,e,FLAT);light(v.x,v.y,v.size*1.7,{teal:'#2cc0c4',gold:'#ffa040',blue:'#4a90ff',red:'#ff3a24',green:'#3cc878',white:'#a8c0ff'}[v.color],fade);
  }
  function ray(x,y,dx,dy,length,color,size=1){e.fillStyle=color;for(let i=0;i<length;i++)e.fillRect(Math.round(x-dx*i-size/2),Math.round(y-dy*i-size/2),size,size);}
  function arc(x,y,r,angle,spread,width,color){
    e.strokeStyle=color;e.lineCap='round';
    for(let i=0;i<9;i++){const a=(i-4)/4;e.lineWidth=Math.max(.6,width*(1-Math.abs(a)));e.beginPath();e.arc(x,y,r,angle+a*spread-.12,angle+a*spread+.12);e.stroke();}
  }
  function drawShot(shot){
    const x=shot.x/PX,y=shot.y/PX,dx=shot.vx/shot.speed,dy=shot.vy/shot.speed,a=Math.atan2(dy,dx);e.globalAlpha=1;
    if(shot.kind==='arrow'){ray(x,y,dx,dy,22,'#0c4a50');ray(x,y,dx,dy,13,'#2cc0b4');ray(x,y,dx,dy,6,'#eafffb');}
    else if(shot.kind==='frost'){ray(x,y,dx,dy,12,'#1c4a90',2);ray(x,y,dx,dy,6,'#7ab8ff',3);ray(x,y,dx,dy,3,'#ffffff',3);halo(shot.x,shot.y,17,'#7ab8ff',.6);}
    else if(shot.kind==='crescent'){arc(x-dx*5,y-dy*5,8,a,1.15,3.4,'#c8501e');arc(x-dx*5,y-dy*5,8.4,a,1,2,'#ffe2a0');halo(shot.x,shot.y,22,'#ff9a3a',.5);}
    else{e.fillStyle='#d8f2ff';e.fillRect(Math.round(x)-1,Math.round(y)-2,3,5);e.fillRect(Math.round(x)-2,Math.round(y)-1,5,3);halo(shot.x,shot.y,18,'#7ab8ff',.75);}
  }
  function drawEffect(v){
    const age=v.age-(v.delay||0);if(age<0)return;
    const t=clamp(age/v.life,0,1),x=v.x/PX,y=v.y/PX,fade=1-t;e.globalAlpha=1;
    if(v.type==='beam'){
      const w=v.width/PX*(t<.18?t/.18:1-t*.72),h=v.height/PX,k=e.createLinearGradient(0,y-h,0,y);k.addColorStop(0,v.color+'00');k.addColorStop(.7,v.color+'66');k.addColorStop(1,v.color+'cc');
      e.globalAlpha=fade;e.fillStyle=k;e.fillRect(x-w/2,y-h,w,h);e.globalAlpha=fade*.8;e.fillRect(x-w/5,y-h,w/2.5,h);
      for(let i=0;i<9;i++){const q=(t*1.5+Scene.hash(i,1,9))%1;e.globalAlpha=fade;e.fillStyle='#ffffff';e.fillRect(Math.round(x+(Scene.hash(i,2,9)-.5)*w*1.5),Math.round(y-q*h*.8),1,3);}
      light(v.x,v.y-20,v.width*4,v.color,fade*1.3);
    }else if(v.type==='nova'){
      const r=v.size/PX*(1-fade**3);e.globalAlpha=fade;e.strokeStyle=v.color;e.lineWidth=1+fade*3;e.beginPath();e.ellipse(x,y,r,r*FLAT,0,0,TAU);e.stroke();e.globalAlpha=fade*.5;e.lineWidth=1;e.beginPath();e.ellipse(x,y,r*.8,r*.8*FLAT,0,0,TAU);e.stroke();
    }else if(v.type==='spark'){
      const r=3+t*10;e.fillStyle=t<.5?'#ffffff':v.color;for(let i=0;i<4;i++){const a=i*TAU/4+.4;for(let k=r*.3;k<r;k++)e.fillRect(Math.round(x+Math.cos(a)*k),Math.round(y+Math.sin(a)*k),1,1);}halo(v.x,v.y,26,v.color,fade*.8);
    }else if(v.type==='slash'){e.globalAlpha=fade;arc(x,y+2,10+t*7,-Math.PI/2+v.angle+t*1.2,1.4,3.6*fade,v.color);arc(x,y+2,10+t*7,-Math.PI/2+v.angle+t*1.2,1.1,1.8*fade,'#fff8d8');
    }else if(v.type==='spiral'){decal(spirals[v.kind],v.x,v.y,v.size*(.5+t*.6),v.age*4,fade*1.3);halo(v.x,v.y,v.size,'#4a90ff',fade*.4,e,FLAT);
    }else if(v.type==='soul'){
      const k=t*t,sx=mix(v.x,195,k)+Math.sin(t*Math.PI)*v.bend,sy=mix(v.y,86,k);e.fillStyle='#eafffb';e.fillRect(ax(sx),ax(sy),2,2);halo(sx,sy,10,'#45e0d4',.6);
    }else if(v.type==='bolt'){
      let bx=x;e.globalAlpha=fade*(Math.sin(age*70)>-.4?1:.35);
      for(let k=0;k<y;k+=2){bx+=(Scene.hash(k,Math.floor(age*18)+v.seed*7,55)-.5)*5+(x-bx)*.08;e.fillStyle='#ff7a3a';e.fillRect(Math.round(bx)-1,k,3,2);e.fillStyle='#fff0c8';e.fillRect(Math.round(bx),k,1,2);}
      halo(v.x,v.y,60,'#ff7a3a',fade,e,FLAT);light(v.x,v.y-60,150,'#ff8a4a',fade);
    }
    e.globalAlpha=1;
  }

  // ── Interface primitives ── Thin lines, serif titles and very little chrome.
  function text(value,x,y,size,color='#e8e4f4',{align='center',font=TEXT,weight=600,stroke='#07060fcc',width=3,max,space=0}={}){
    g.font=`${weight} ${size}px ${font}`;g.textAlign=align;g.textBaseline='middle';g.lineJoin='round';
    if(space){g.textAlign='left';const chars=[...String(value)],widths=chars.map(ch=>g.measureText(ch).width),total=widths.reduce((q,z)=>q+z,0)+space*(chars.length-1);let at=x-total/2;chars.forEach((ch,i)=>{if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.strokeText(ch,at,y);}g.fillStyle=color;g.fillText(ch,at,y);at+=widths[i]+space;});return;}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.strokeText(value,x,y,max);}
    g.fillStyle=color;g.fillText(value,x,y,max);
  }
  function title(value,x,y,size,space=size*.35){
    const k=g.createLinearGradient(0,y-size*.6,0,y+size*.6);k.addColorStop(0,'#fff6dc');k.addColorStop(.5,'#ffd9a0');k.addColorStop(1,'#c87a4a');
    g.save();g.shadowColor='#ff8a3a99';g.shadowBlur=18;text(value,x,y,size,k,{font:TITLE,weight:700,space,stroke:null});g.restore();
  }
  function wrap(value,x,y,width,size,color,line=size*1.45){
    g.font=`500 ${size}px ${TEXT}`;let row='';
    for(const ch of value){if(row&&g.measureText(row+ch).width>width){text(row,x,y,size,color,{weight:500,stroke:null});y+=line;row='';}row+=ch;}
    if(row)text(row,x,y,size,color,{weight:500,stroke:null});return y+line;
  }
  function panel(x,y,w,h,{fill='#0d0c1af0',edge='#5a5478'}={}){
    g.fillStyle='#04030a';g.fillRect(x-1,y-1,w+2,h+2);g.fillStyle=fill;g.fillRect(x,y,w,h);g.strokeStyle=edge;g.lineWidth=1;g.strokeRect(x+.5,y+.5,w-1,h-1);
    g.fillStyle=edge;for(const [cx,cy] of [[x,y],[x+w,y],[x,y+h],[x+w,y+h]]){g.save();g.translate(cx,cy);g.rotate(Math.PI/4);g.fillRect(-2.5,-2.5,5,5);g.restore();}
  }
  function zone(x,y,w,h,action,data){zones.push({x,y,w,h,action,data});}
  function button(label,x,y,w,h,action,{lit=false,size=15,enabled=true}={}){
    const held=pressed&&pressed.action===action&&pressed.x===x,edge=!enabled?'#38344f':lit?'#ffb866':'#6a648c';
    if(lit&&enabled){g.save();g.globalCompositeOperation='lighter';g.globalAlpha=.34+.12*Math.sin(clock*4);g.drawImage(Scene.glow('#ff8a3a'),x-w*.3,y-h,w*1.6,h*3);g.restore();}
    panel(x,y,w,h,{fill:held?'#3a2a3cf5':lit?'#2a1a24f5':'#14122af0',edge});text(label,x+w/2,y+h/2+.5,size,enabled?lit?'#ffe2b0':'#d8d2ec':'#5e5a7e',{font:TITLE,weight:700});
    if(enabled)zone(x-4,y-7,w+8,h+14,action);
  }
  function image(img,x,y,scale,alpha=1){g.globalAlpha*=alpha;g.drawImage(img,x-img.width*scale/2,y-img.height*scale/2,img.width*scale,img.height*scale);g.globalAlpha/=alpha||1;}
  function pips(count,x,y,size=5,total=0){
    const n=total||count;for(let i=0;i<n;i++){g.save();g.translate(x+(i-(n-1)/2)*size*1.9,y);g.rotate(Math.PI/4);g.fillStyle='#07060f';g.fillRect(-size/2-1,-size/2-1,size+2,size+2);g.fillStyle=i<count?'#ffd98a':'#3a3654';g.fillRect(-size/2,-size/2,size,size);g.restore();}
  }
  function cost(x,y,value,enough=true){image(Pixel.swirl('mana',8,clock*.2),x,y,1.25,enough?1:.4);text(value,x,y+.5,13,enough?'#fff':'#a8a4c0',{weight:800});}
  const glyph=(group,id)=>group==='omen'?Pixel.sprite(id):id==='sun'?Pixel.swirl('sun',13,clock*.35):Pixel.sprite(id);
  const hueOf=(group,id)=>group==='omen'?OMENS[id].glass:CARDS[id].glass;
  function pane(group,id,x,y,w,h,{dim=0,seed=7}={}){
    const scale=1.5,glass=Pixel.glass(hueOf(group,id),Math.round(w/scale),Math.round(h/scale),seed),img=glyph(group,id),fit=Math.min(w*.86/img.width,h*.62/img.height);
    g.drawImage(glass,x-w/2,y,w,h);
    if(group==='card'){g.save();g.globalAlpha*=.62;g.drawImage(Scene.glow('#07060f'),x-w*.62,y+h*.02,w*1.24,h*.92);g.restore();}
    image(img,x,y+h*(group==='omen'?.42:.44),fit);
    if(dim){g.globalAlpha=dim;g.drawImage(Pixel.tint(glass,'#07060f'),x-w/2,y,w,h);g.globalAlpha=1;}
  }

  // ── HUD ──
  function drawHud(){
    const veil=g.createLinearGradient(0,0,0,112);veil.addColorStop(0,'#04030aee');veil.addColorStop(.6,'#04030a99');veil.addColorStop(1,'#04030a00');g.fillStyle=veil;g.fillRect(0,0,CW,112);
    const boss=battle.enemies.find(enemy=>enemy.boss),minutes=Math.floor(battle.time/60),seconds=Math.floor(battle.time%60);
    image(Pixel.sprite('skull'),24,50,1.1);text(battle.kills,37,50.5,13,'#d8d2ec',{align:'left'});image(Pixel.sprite('coin'),82,50,1.1);text(battle.gold,94,50.5,13,'#ffd98a',{align:'left'});
    text(`${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`,195,50,17,'#f4ecd8',{font:TITLE,weight:700});
    button(speed===2?'×2':'×1',300,38,32,25,toggleSpeed,{lit:speed===2,size:13});
    button('',344,38,32,25,()=>pause());g.fillStyle='#d8d2ec';g.fillRect(355,45,3,11);g.fillRect(362,45,3,11);
    const x=62,w=266,y=76,value=clamp(boss?boss.hp/boss.maxHp:battle.xp/battle.xpNeed,0,1),color=boss?'#e0442c':battle.pendingUpgrades?'#ffb347':'#45c8c4';
    g.fillStyle='#04030a';g.fillRect(x-2,y-2,w+4,8);g.fillStyle='#24213a';g.fillRect(x,y,w,4);g.fillStyle=color;g.fillRect(x,y,w*value,4);g.fillStyle='#ffffff66';g.fillRect(x,y,w*value,1);g.fillStyle='#fff';g.fillRect(x+w*value-1,y-1,2,6);
    pips(1,x-6,y+2,6);pips(1,x+w+6,y+2,6);
    text(boss?ENEMIES[boss.type].name:`${numeral(battle.level)}阶`,boss?195:32,boss?92:78,boss?15:13,boss?'#ffb09a':'#a8f4ea',{font:TITLE,weight:700,space:boss?5:0});
    pips(battle.wave,357,78,4.4,battle.waves);
    if(streak.count>4){
      const k=clamp((3-streak.age)*2,0,1),pop=streak.age<.12?1.2:1;g.globalAlpha=k;text(streak.count,364,214,29*pop,streak.count>19?'#ff8a5a':'#ffd98a',{font:TITLE,weight:700});text('连斩',364,238,11,'#c9c2e6',{font:TITLE});g.fillStyle='#ffb866';g.fillRect(349,248,30*clamp(1-streak.age/3,0,1),1.5);g.globalAlpha=1;
    }
  }
  function toggleSpeed(){speed=speed===1?2:1;}
  function handIds(){return Object.keys(battle.deck).filter(id=>drag?.id!==id||!drag.moved);}
  function handSlot(index,count){return CW/2+(index-(count-1)/2)*(count>5?61:65);}
  function drawCard(id,x,y,{lift=false,plain=false}={}){
    const wait=battle.cooldowns[id]||0,short=!battle.affordable(id);
    if(lift||(!plain&&!wait&&!short)){g.save();g.globalCompositeOperation='lighter';g.globalAlpha=lift?.75:.26+.08*Math.sin(clock*2.4+x);g.drawImage(Scene.glow({teal:'#2cc0c4',blue:'#4a90ff',green:'#3cc878',amber:'#ff9a3a'}[CARDS[id].glass]),x-52,y-20,104,122);g.restore();}
    pane('card',id,x,y,CARD_W,CARD_H,{dim:plain?0:wait>0?.72:short?.5:0});
    if(!plain&&wait>0){const k=wait/battle.cooldownOf(id);g.save();g.beginPath();g.rect(x-CARD_W/2,y,CARD_W,CARD_H*k);g.clip();g.globalAlpha=.55;g.drawImage(Pixel.tint(Pixel.glass(CARDS[id].glass,36,52,7),'#07060f'),x-CARD_W/2,y,CARD_W,CARD_H);g.restore();text(Math.ceil(wait),x,y+34,20,'#e8e4f4',{font:TITLE,weight:700});}
    pips(battle.deck[id],x,y+CARD_H-15,4.4);cost(x,y+CARD_H+1,CARDS[id].cost,!short);
  }
  function orb(x,y,r,draw){
    g.fillStyle='#04030a';g.beginPath();g.arc(x,y,r+4,0,TAU);g.fill();draw();
    g.strokeStyle='#5a5478';g.lineWidth=2;g.beginPath();g.arc(x,y,r+2,0,TAU);g.stroke();g.strokeStyle='#a49cc4';g.lineWidth=1;g.beginPath();g.arc(x,y,r+3.4,-2.4,-.7);g.stroke();for(let i=0;i<4;i++)pips(1,x+Math.cos(i*TAU/4)*(r+3),y+Math.sin(i*TAU/4)*(r+3),4);
  }
  function drawBottom(){
    const veil=g.createLinearGradient(0,636,0,700);veil.addColorStop(0,'#05050e00');veil.addColorStop(1,'#05050ecc');g.fillStyle=veil;g.fillRect(0,636,CW,CH-636);
    const ids=handIds();
    ids.forEach((id,i)=>{const x=handSlot(i,ids.length),chosen=selected===id;drawCard(id,x,HAND_Y-(chosen?9:0),{lift:chosen});zone(x-31,HAND_Y-8,62,CARD_H+20,'card',id);});
    orb(42,790,24,()=>{image(Pixel.swirl('mana',20,clock*.25),42,790,1.2);text(Math.floor(battle.mana),42,790.5,22,'#fff',{font:TITLE,weight:700});});
    // The sun over the altar goes dark as the altar takes damage.
    const life=clamp(battle.wallHp/battle.wallMax,0,1);
    orb(348,790,24,()=>{
      image(Pixel.swirl('sun',20,clock*.2),348,790,1.2);g.save();g.beginPath();g.arc(348,790,24.6,0,TAU);g.clip();g.fillStyle='#07050f';g.beginPath();g.arc(348+life*50,790-life*8,25,0,TAU);g.fill();g.restore();
      if(life<1)text(Math.ceil(battle.wallHp),348,790.5,16,'#fff',{font:TITLE,weight:700});
    });
    const cell=216/battle.maxMana;
    for(let i=0;i<battle.maxMana;i++){const fill=clamp(battle.mana-i,0,1);g.fillStyle='#04030a';g.fillRect(87+i*cell-1,781,cell,9);g.fillStyle='#221f38';g.fillRect(87+i*cell,782,cell-2,7);g.fillStyle=fill===1?'#5a8cff':'#2f4aa8';g.fillRect(87+i*cell,782,(cell-2)*fill,7);if(fill===1){g.fillStyle='#d0e0ff';g.fillRect(87+i*cell,782,cell-2,1.5);}}
    text(`星辉 ×${battle.manaRate().toFixed(2)}`,87,803,11,'#9cb8f4',{align:'left',font:TITLE});text(`圣坛 ${Math.ceil(battle.wallHp)}/${battle.wallMax}`,302,803,11,life<.3?'#ff8a6a':'#ffcf90',{align:'right',font:TITLE});
    ['candle','vial'].forEach((id,i)=>{
      const count=battle.items[id];if(!count)return;const x=27+i*42,y=622;
      g.save();g.globalCompositeOperation='lighter';g.globalAlpha=.4;g.drawImage(Scene.glow(i?'#4a90ff':'#ff9a3a'),x-30,y-30,60,60);g.restore();
      panel(x-16,y-17,32,34,{fill:'#0d0c1ae8',edge:i?'#6a94e0':'#c88a4a'});image(Pixel.sprite(id),x,y-1,1.05);text('×'+count,x+9,y+12,11);zone(x-21,y-22,42,44,'item',id);
    });
  }
  function drawOverField(){
    const target=drag?.moved?{id:drag.id,cell:drag.cell}:selected?{id:selected,cell:null}:null;
    if(target){
      g.fillStyle='#bcb4e81c';
      for(let i=0;i<=GRID.cols;i++)g.fillRect(GRID.x+i*GRID.cell-.5,GRID.y,1,GRID.cell*GRID.rows);
      for(let i=0;i<=GRID.rows;i++)g.fillRect(GRID.x,GRID.y+i*GRID.cell-.5,GRID.cell*GRID.cols,1);
      if(target.cell){
        const {col,row}=target.cell,spell=CARDS[target.id].kind==='spell',ok=battle.canPlay(target.id,col,row),area=battle.reach(target.id,col,row),{x,y}=battle.cellCenter(col,row),tone=ok?spell?'#ffa040':'#45e0d4':'#ff4a3a';
        if(area){
          const k=g.createLinearGradient(0,area.y0,0,area.y1);k.addColorStop(0,tone+'14');k.addColorStop(1,tone+'48');g.fillStyle=k;g.fillRect(area.x0,area.y0,area.x1-area.x0,area.y1-area.y0);
          g.strokeStyle=tone;g.lineWidth=1.2;g.setLineDash([3,5]);g.lineDashOffset=-clock*14;g.strokeRect(area.x0,area.y0,area.x1-area.x0,area.y1-area.y0);g.setLineDash([]);
        }
        g.save();g.globalCompositeOperation='lighter';
        g.save();g.translate(x,spell?WALL_Y-10:y+14);g.scale(1,FLAT);g.rotate(clock);g.imageSmoothingEnabled=true;g.drawImage(sigils[ok?spell?'gold':UNIT_LIGHT[target.id].sigil:'red'],-36,-36,72,72);g.restore();
        g.globalAlpha=.5;g.drawImage(Scene.glow(tone),x-42,(spell?WALL_Y-10:y+10)-30,84,60);g.restore();
        if(spell)image(Pixel.swirl('sun',14,clock),x,WALL_Y-22,PX,.92);
        else{const img=Pixel.sprite(target.id);if(target.id!=='fence')image(Pixel.plinth(),x,y+15,PX,.75);image(img,x+(target.id==='fence'?0:2),(target.id==='fence'?y+27:y+19)-img.height*PX/2,PX,ok?.88:.5);}
      }
    }
    for(const n of numbers){const img=Pixel.number(n.value,n.color);image(img,n.x,n.y-n.age*32,(n.big?2.3:1.7)*(n.age<.08?1.35:1),clamp((.75-n.age)*4,0.001,1));}
    for(const v of effects)if(v.type==='item'){const t=clamp((v.age-.45)/.65,0,1),k=t*t;image(Pixel.sprite(v.id),mix(v.x,v.id==='candle'?27:69,k),mix(v.y-Math.sin(Math.min(1,v.age/.45)*Math.PI)*22,622,k),1.6);}
    if(battle.pendingUpgrades&&!battle.offer&&battle.status==='play')button(battle.pendingUpgrades>1?`解读预兆 ×${battle.pendingUpgrades}`:'解读预兆',battle.hero.x-62,484+Math.sin(clock*3)*2,124,30,()=>{selected=null;battle.openUpgrade();},{lit:true,size:16});
    if(!battle.units.length&&battle.status==='play'&&!battle.offer&&!drag&&battle.deck.archer&&battle.time<25){
      const t=clock*.55%1,k=t<.75?t/.75:1,y=mix(700,440,k*k*(3-2*k));image(Pixel.sprite('archer'),195,y,1.5,t<.75?.8:Math.max(.01,.8*(1-(t-.75)*4)));
      text(selected?'点一处空地放下':'按住卡牌，拖到庭院中',195,350,17,'#ffe2b0',{font:TITLE,weight:700,width:4});
    }
    if(banner){g.globalAlpha=clamp(Math.min(banner.age*3,(banner.life-banner.age)*2),0,1);title(banner.text,195,300,banner.sub?46:25,banner.sub?10:12);if(banner.sub)text(banner.sub,195,340,15,'#ffb09a',{font:TITLE,space:5});g.globalAlpha=1;}
    if(notice){g.globalAlpha=clamp((1.3-notice.age)*3,0,1);text(notice.text,195,646-notice.age*8,14,'#ffb09a',{width:4,font:TITLE});g.globalAlpha=1;}
  }

  // ── Overlays ──
  function dim(alpha=.8){g.fillStyle=`rgba(4,3,12,${alpha})`;g.fillRect(0,0,CW,CH);zones=[];}
  function effectLines(option){
    if(option.group==='omen')return {desc:OMENS[option.id].desc,gain:`${OMENS[option.id].label} +${Math.round(OMENS[option.id].levels[option.stars-1]*100)}%`};
    const card=CARDS[option.id],gain=card.levels[option.stars-1];
    return gain?{desc:'',gain:Object.entries(gain).map(([key,value])=>`${EFFECT_TEXT[key]} +${Math.round(value*100)}%`).join('　')}:{desc:card.desc,gain:''};
  }
  const HUE={green:'#2cc070',blue:'#38a0ec',amber:'#ec9a2c',red:'#e0442c',violet:'#9058e0',teal:'#2cc0c4'};
  function drawOffer(){
    dim(.86);title('解读预兆',195,150,30,9);
    const {options:list,starter}=battle.offer,w=114,h=256,y=196;
    list.forEach((option,i)=>{
      const pop=clamp(offerAge*4-i*.45,0,1),x=195+(i-(list.length-1)/2)*122,top=y+(1-pop)*26,omen=option.group==='omen',def=omen?OMENS[option.id]:CARDS[option.id],hue=hueOf(option.group,option.id);if(!pop)return;
      g.save();g.globalAlpha=pop;
      g.save();g.globalCompositeOperation='lighter';g.globalAlpha=pop*(.5+.12*Math.sin(clock*2+i*1.7));g.drawImage(Scene.glow(HUE[hue]),x-105,top-46,210,h+92);g.restore();
      g.drawImage(Pixel.glass(hue,76,171,i+3),x-w/2,top,w,h);
      if(!omen){g.save();g.globalAlpha=pop*.7;g.drawImage(Scene.glow('#07060f'),x-66,top+4,132,150);g.restore();}
      const img=glyph(option.group,option.id);image(img,x,top+(omen?80:82),omen?2.4:Math.min(2.4,92/img.height,92/img.width));
      g.fillStyle='#08070fee';g.fillRect(x-w/2+9,top+134,w-18,h-145);g.strokeStyle='#000';g.strokeRect(x-w/2+9.5,top+134.5,w-19,h-146);
      text(def.name,x,top+152,17,'#fff2d8',{font:TITLE,weight:700});pips(option.stars,x,top+171,5,MAX_STARS);
      const {desc,gain}=effectLines(option);let line=top+191;if(desc)line=wrap(desc,x,line,w-32,11.5,'#c9c2e6',16);if(gain)wrap(gain,x,line,w-28,12,'#a0f0c0',16);
      if(!omen)cost(x+w/2-13,top+130,def.cost);if(option.stars===1)text('新',x-w/2+18,top+124,13,'#ffe2a0',{font:TITLE,weight:700});
      g.restore();zone(x-w/2,y,w,h,'offer',i);
    });
    if(starter)text('点亮彩窗，收入卡组',195,488,15,'#c9c2e6',{font:TITLE,space:3});
    else button(`重新占卜 ×${battle.rerolls}`,131,474,128,30,()=>{if(battle.reroll())offerAge=0;},{enabled:battle.rerolls>0});
    [['card',battle.deck],['omen',battle.omens]].forEach(([group,owned],row)=>{
      const ids=Object.keys(owned);
      for(let i=0;i<MAX_DECK;i++){
        const x=45+i*60,top=546+row*86;
        if(ids[i]){pane(group,ids[i],x,top,45,66);pips(owned[ids[i]],x,top+57,3.8);}else{g.globalAlpha=.75;g.drawImage(Pixel.glass('slate',30,44,7),x-22.5,top,45,66);g.globalAlpha=1;}
      }
    });
    text('守卫',195,534,12,'#8f88b4',{font:TITLE,space:6});text('预兆',195,622,12,'#8f88b4',{font:TITLE,space:6});
  }
  function drawPause(){
    dim(.8);title('暂停',195,216,32,14);panel(60,262,270,262);
    [['波次',`${battle.wave} / ${battle.waves}`],['击杀',battle.kills],['阶位',battle.level]].forEach(([label,value],i)=>{text(label,82,290+i*28,14,'#9d96bc',{align:'left',font:TITLE});text(value,308,290+i*28,15,'#ffe2b0',{align:'right',font:TITLE});});
    const comfort=options.comfort;
    button(comfort.sound?'声音 开':'声音 关',80,374,110,32,options.toggleSound,{size:14});button(comfort.motion?'震动 开':'震动 关',200,374,110,32,options.toggleMotion,{size:14});
    button('继续守夜',80,426,230,36,()=>pause(false),{lit:true,size:17});button('离开',80,476,230,30,()=>options.onExit?.(),{size:14});
  }
  function drawResult(){
    const won=battle.status==='won';if(resultAge<1.3)return;
    dim(clamp((resultAge-1.3)*2,0,.86));title(won?'长夜已过':'圣坛熄灭',195,172,36,10);text(won?'蚀日散去，天光重临':'余烬尚温，还能再燃一次',195,212,14,'#c9c2e6',{font:TITLE,space:2});
    panel(38,242,314,366);text(CHAPTER.name,195,268,14,'#9d96bc',{font:TITLE,space:2});
    [['时长',`${Math.floor(battle.time/60)}:${String(Math.floor(battle.time%60)).padStart(2,'0')}`],['击杀',battle.kills],['波次',`${battle.wave}/${battle.waves}`]].forEach(([label,value],i)=>{const x=97+i*98;text(value,x,304,23,'#ffe2b0',{font:TITLE,weight:700});text(label,x,328,11,'#8f88b4',{font:TITLE});});
    g.fillStyle='#5a547866';g.fillRect(62,346,266,1);text('战利品已存入背包',195,366,13,'#d8d2ec',{font:TITLE});
    (options.loot||[]).slice(0,10).forEach((item,i)=>{
      const x=75+i%5*60,y=406+Math.floor(i/5)*74;panel(x-22,y-22,44,44,{fill:'#14122a',edge:item.color});
      if(item.sprite)image(Pixel.sprite(item.sprite),x,y,1.8);else if(item.image?.complete&&item.image.naturalWidth)g.drawImage(item.image,x-16,y-16,32,32);
      if(item.count>1)text('×'+item.count,x+20,y+16,12,'#fff',{align:'right'});text(item.name,x,y+34,10,'#c9c2e6',{weight:500,width:2,max:58});
    });
    button('归去',125,558,140,34,()=>options.onExit?.(),{lit:true,size:17});
  }

  function draw(){
    zones=[];drawWorld();
    const jolt=options.comfort?.motion?shake:0,ox=jolt>.3?Math.round(rand(-1,1)*jolt):0,oy=jolt>.3?Math.round(rand(-1,1)*jolt):0;
    g.setTransform(DENSITY,0,0,DENSITY,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.imageSmoothingEnabled=false;
    g.fillStyle='#05050e';g.fillRect(0,0,CW,CH);g.drawImage(world,ox,oy,W*PX,H*PX);
    // Bloom: the blurred glow layer laid back over the sharp picture.
    g.globalCompositeOperation='lighter';g.imageSmoothingEnabled=true;g.globalAlpha=.62;g.drawImage(blur,ox,oy,W*PX,H*PX);
    for(const q of lights){g.globalAlpha=clamp(q.strength*.12,0,1);const r=q.r*PX*.8;g.drawImage(Scene.glow(q.color),q.x*PX-r+ox,q.y*PX-r*.8+oy,r*2,r*1.6);}
    g.globalAlpha=1;g.globalCompositeOperation='source-over';g.imageSmoothingEnabled=false;
    const danger=battle.wallHp<battle.wallMax*.3?.18+.08*Math.sin(clock*5):0;
    if(hurt>0||danger){const red=g.createLinearGradient(0,440,0,660);red.addColorStop(0,'#ff302000');red.addColorStop(1,'#ff3020');g.globalAlpha=Math.max(hurt*.6,danger);g.fillStyle=red;g.fillRect(0,440,CW,220);g.globalAlpha=1;}
    drawBottom();drawOverField();drawHud();
    if(drag?.moved&&!drag.cell)drawCard(drag.id,drag.x,drag.y-CARD_H/2,{lift:true,plain:true});
    if(battle.offer)drawOffer();else if(battle.status!=='play')drawResult();else if(paused)drawPause();
  }

  // ── Input ── Dragging a card aims above the finger so the target cell stays visible.
  function point(event){const r=canvas.getBoundingClientRect();return {x:(event.clientX-r.left)*CW/r.width,y:(event.clientY-r.top)*CH/r.height};}
  function cellAt(x,y){
    const col=Math.floor((x-GRID.x)/GRID.cell),row=Math.floor((y-GRID.y)/GRID.cell);
    return col<0||col>=GRID.cols||row<0||row>=GRID.rows?null:{col,row};
  }
  function refuse(id){
    if(!battle.ready(id))say(`${CARDS[id].name} 冷却中`);else if(!battle.affordable(id))say('星辉不足');else return false;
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
      if(cell){if(battle.play(selected,cell.col,cell.row))selected=null;else if(!refuse(selected))say('这里已有守卫');}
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
      if(!moved)selected=id;else if(cell&&!battle.play(id,cell.col,cell.row))say(battle.affordable(id)?'这里已有守卫':'星辉不足');
      return;
    }
    if(!pressed||pressed.pointer!==event.pointerId)return;
    const hit=pressed,{x,y}=point(event);pressed=null;
    if(x<hit.x-12||x>hit.x+hit.w+12||y<hit.y-12||y>hit.y+hit.h+12)return;
    if(typeof hit.action==='function')hit.action();
    else if(hit.action==='offer'){if(offerAge>.3)battle.choose(hit.data);}
    else if(hit.action==='item'&&!battle.useItem(hit.data))say(hit.data==='candle'?'圣坛完好，先留着烛火':'星辉已满');
  }
  return {init,start,stop,pause,isPaused:()=>paused,get battle(){return battle;}};
})();
