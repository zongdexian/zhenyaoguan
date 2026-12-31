'use strict';

// Wall-defence simulation. It knows nothing about the canvas: the view reads this state and drains `events`.
function createBattle(bonus={},random=Math.random){
  const HERO={x:189,y:WALL_Y+14},PET={x:232,y:WALL_Y+8},SPAWN_Y=GRID.y-34,ARMED_Y=GRID.y-22;
  const STARTING_OFFERS=[['archer'],['mana']];
  const wallMax=Math.round(200+(bonus.maxHp||0));
  let uid=0,spawns=[],waveClock=0,heroClock=.6,petClock=1.1;
  const b={
    status:'play',time:0,wave:0,waves:CHAPTER.waves.length,kills:0,gold:0,
    mana:6,maxMana:20,wallHp:wallMax,wallMax,
    level:1,xp:0,xpNeed:3,pendingUpgrades:0,offer:null,rerolls:1,
    deck:{},omens:{},cooldowns:{},items:{candle:0,vial:0},
    units:[],enemies:[],shots:[],suns:[],events:[],slain:[],
    hero:HERO,pet:PET,
  };
  const emit=(type,data={})=>b.events.push({type,...data});
  const total=(id,key)=>CARDS[id].levels.slice(0,b.deck[id]||1).reduce((sum,level)=>sum+(level?.[key]||0),0);
  const omen=id=>OMENS[id].levels.slice(0,b.omens[id]||0).reduce((sum,value)=>sum+value,0);
  const power=()=>(1+(bonus.damage||0))*(1+omen('power'));
  const haste=()=>(1+(bonus.speed||0))*(1+omen('haste'));
  const manaRate=()=>(1+(bonus.mana||0))*(1+omen('mana'));
  const cellCenter=(col,row)=>({x:GRID.x+(col+.5)*GRID.cell,y:GRID.y+(row+.5)*GRID.cell});
  const unitAt=(col,row)=>b.units.find(unit=>unit.col===col&&unit.row===row);
  const cooldownOf=id=>CARDS[id].cooldown*(1-total(id,'cooldown'));
  const unitMaxHp=id=>Math.round(CARDS[id].hp*(1+total(id,'hp'))*(1+omen('guard')));

  // The area a card would cover, used both for targeting and for the drag preview.
  function reach(id,col,row){
    const card=CARDS[id];
    if(card.kind==='spell')return {x0:GRID.x+col*GRID.cell,x1:GRID.x+(col+1)*GRID.cell,y0:GRID.y,y1:WALL_Y};
    if(!card.range)return null;
    return {
      x0:GRID.x+Math.max(0,col-card.range.side)*GRID.cell,x1:GRID.x+Math.min(GRID.cols,col+card.range.side+1)*GRID.cell,
      y0:GRID.y,y1:GRID.y+Math.min(GRID.rows,row+card.range.back+1)*GRID.cell,
    };
  }

  // ── Cards ──
  const ready=id=>(b.cooldowns[id]||0)<=0;
  const affordable=id=>b.mana>=CARDS[id].cost;
  function canPlay(id,col,row){
    if(!b.deck[id]||!ready(id)||!affordable(id)||b.status!=='play')return false;
    if(col<0||col>=GRID.cols||row<0||row>=GRID.rows)return false;
    return CARDS[id].kind==='spell'||!unitAt(col,row);
  }
  function play(id,col,row){
    if(!canPlay(id,col,row))return false;
    b.mana-=CARDS[id].cost;b.cooldowns[id]=cooldownOf(id);
    const {x,y}=cellCenter(col,row);
    if(CARDS[id].kind==='spell'){
      b.suns.push({x,y:WALL_Y-6,damage:CARDS[id].damage*(1+total(id,'damage'))*power(),hit:new Set()});
      emit('cast',{id,x});
    }else{
      const hp=unitMaxHp(id);
      b.units.push({uid:++uid,id,col,row,x,y,hp,maxHp:hp,clock:.35,attack:0,hurt:0,born:0});
      emit('place',{id,x,y});
      // Anyone already standing in the cell is pushed back in front of it.
      for(const enemy of b.enemies)if(Math.abs(enemy.x-x)<GRID.cell/2&&Math.abs(enemy.y-y)<GRID.cell/2)enemy.y=y-GRID.cell/2-4;
    }
    return true;
  }

  // ── Upgrades ──
  function upgradeOptions(){
    const options=[];
    for(const [group,defs,owned] of [['card',CARDS,b.deck],['omen',OMENS,b.omens]]){
      const full=Object.keys(owned).length>=MAX_DECK;
      for(const id in defs){
        const stars=owned[id]||0;
        if(stars<MAX_STARS&&(stars||!full))options.push({group,id,stars:stars+1});
      }
    }
    return options;
  }
  function rollOffer(){
    const pool=upgradeOptions(),picked=[];
    const take=list=>{
      const option=list[Math.floor(random()*list.length)];
      if(option){picked.push(option);pool.splice(pool.indexOf(option),1);}
    };
    // Unowned battle cards come up more often early on so the deck fills out.
    const fresh=pool.filter(option=>option.group==='card'&&option.stars===1);
    if(fresh.length&&random()<.75)take(fresh);else take(pool.filter(option=>option.group==='card'));
    while(picked.length<3&&pool.length)take(pool);
    return picked.sort(()=>random()-.5);
  }
  function openUpgrade(){
    if(b.offer||b.status!=='play'||!b.pendingUpgrades)return false;
    b.pendingUpgrades--;
    const starter=STARTING_OFFERS.shift();
    const options=starter?starter.map(id=>({group:CARDS[id]?'card':'omen',id,stars:1})):rollOffer();
    if(!options.length){b.gold+=30;return false;}
    b.offer={options,starter:!!starter};emit('offer');return true;
  }
  function reroll(){
    if(!b.offer||b.offer.starter||b.rerolls<=0)return false;
    b.rerolls--;b.offer={options:rollOffer(),starter:false};emit('offer');return true;
  }
  function choose(index){
    const option=b.offer?.options[index];if(!option)return false;
    b.offer=null;
    const owned=option.group==='card'?b.deck:b.omens;owned[option.id]=option.stars;
    if(option.group==='card')b.cooldowns[option.id]=b.cooldowns[option.id]||0;
    if(option.id==='guard'){
      const max=Math.round(wallMax*(1+omen('guard')));b.wallHp+=max-b.wallMax;b.wallMax=max;
    }
    for(const unit of b.units){
      const max=unitMaxHp(unit.id);if(max>unit.maxHp){unit.hp+=max-unit.maxHp;unit.maxHp=max;}
    }
    emit('upgrade',option);
    if(STARTING_OFFERS.length)openUpgrade();
    return true;
  }
  function gainXp(amount){
    b.xp+=amount*(1+omen('wisdom'));
    while(b.xp>=b.xpNeed){
      b.xp-=b.xpNeed;b.level++;b.xpNeed=3+(b.level-1)*3;b.pendingUpgrades++;emit('level');
    }
  }

  // ── Items ──
  function useItem(id){
    if(!b.items[id]||b.status!=='play')return false;
    if(id==='candle'){if(b.wallHp>=b.wallMax)return false;b.wallHp=Math.min(b.wallMax,b.wallHp+b.wallMax*.3);}
    else{if(b.mana>=b.maxMana)return false;b.mana=Math.min(b.maxMana,b.mana+6);}
    b.items[id]--;emit('item',{id});return true;
  }

  // ── Enemies ──
  function startWave(){
    const wave=CHAPTER.waves[b.wave++];waveClock=wave.time;spawns=[];
    for(const group of wave.groups)for(let i=0;i<group.count;i++){
      const at=group.count>1?group.from+(group.to-group.from)*i/(group.count-1):group.from;
      spawns.push({type:group.type,at:b.time+at+(group.count>1?random()*.6:0)});
    }
    spawns.sort((p,q)=>p.at-q.at);emit('wave',{wave:b.wave,final:b.wave===b.waves});
  }
  function spawn(type){
    const def=ENEMIES[type],margin=GRID.x+def.radius+4;
    const x=def.boss?GRID.x+GRID.cell*GRID.cols/2:margin+random()*(GRID.cell*GRID.cols+GRID.x*2-margin*2);
    const hp=def.hp*(def.boss?1:1+CHAPTER.growth*(b.wave-1));
    b.enemies.push({uid:++uid,type,x,y:SPAWN_Y,hp,maxHp:hp,speed:def.speed*(.92+random()*.16),radius:def.radius,clock:.3,slow:0,frozen:0,flash:0,attack:0,push:0,phase:random()*6,boss:!!def.boss});
    if(def.boss)emit('boss',{enemy:type});
  }
  function damageEnemy(enemy,amount,kind){
    if(enemy.dead)return;
    enemy.hp-=amount;enemy.flash=.1;
    emit('hit',{x:enemy.x,y:enemy.y,amount:Math.round(amount),kind,enemy});
    if(enemy.hp>0)return;
    enemy.dead=true;b.kills++;b.slain.push(enemy.type);b.gold+=ENEMIES[enemy.type].gold;
    emit('kill',{x:enemy.x,y:enemy.y,enemy,kind});gainXp(ENEMIES[enemy.type].xp);
    const chance=enemy.boss?1:(enemy.type==='gargoyle'?.12:.025)+omen('drop');
    if(random()<chance){
      const id=random()<.5?'candle':'vial';b.items[id]++;emit('drop',{x:enemy.x,y:enemy.y,id});
    }
  }
  function blockerFor(enemy){
    let found=null;
    for(const unit of b.units){
      if(unit.y<enemy.y-6||Math.abs(unit.x-enemy.x)>GRID.cell/2+enemy.radius*.35)continue;
      if(unit.y-enemy.y<GRID.cell*.42+enemy.radius*.8&&(!found||unit.y<found.y))found=unit;
    }
    return found;
  }
  function moveEnemy(enemy,dt){
    const def=ENEMIES[enemy.type];
    enemy.flash=Math.max(0,enemy.flash-dt);enemy.attack=Math.max(0,enemy.attack-dt*3);enemy.slow=Math.max(0,enemy.slow-dt);
    if(enemy.push>0){const step=Math.min(enemy.push,90*dt);enemy.push-=step;enemy.y=Math.max(SPAWN_Y,enemy.y-step);}
    if(enemy.frozen>0){enemy.frozen=Math.max(0,enemy.frozen-dt);return;}
    const pace=enemy.slow>0?.5:1,target=blockerFor(enemy),atWall=enemy.y>=WALL_Y-enemy.radius*.6;
    enemy.moving=!target&&!atWall;
    if(enemy.moving){enemy.y+=enemy.speed*pace*dt;enemy.phase+=enemy.speed*pace*dt*.22;return;}
    enemy.clock-=dt*pace;if(enemy.clock>0)return;
    enemy.clock=def.interval;enemy.attack=1;
    if(target){
      target.hp-=def.damage;target.hurt=.18;emit('bite',{x:target.x,y:target.y-8});
      if(target.hp<=0){b.units.splice(b.units.indexOf(target),1);emit('lost',{id:target.id,x:target.x,y:target.y});}
    }else{
      b.wallHp=Math.max(0,b.wallHp-def.damage*(1-Math.min(.85,bonus.armor||0)));
      emit('wall',{x:enemy.x,y:WALL_Y});
      if(b.wallHp<=0)finish('lost');
    }
  }
  function spreadEnemies(dt){
    for(let i=0;i<b.enemies.length;i++)for(let j=i+1;j<b.enemies.length;j++){
      const p=b.enemies[i],q=b.enemies[j],gap=(p.radius+q.radius)*.72,dx=q.x-p.x,dy=q.y-p.y;
      if(Math.abs(dx)>=gap||Math.abs(dy)>=gap*.6)continue;
      const shove=Math.min(gap-Math.abs(dx),26*dt)*(dx<0||(dx===0&&i%2)?-1:1);
      if(!p.boss)p.x-=shove*.5;if(!q.boss)q.x+=shove*.5;
    }
    for(const enemy of b.enemies)enemy.x=Math.max(GRID.x+enemy.radius,Math.min(GRID.x+GRID.cell*GRID.cols-enemy.radius,enemy.x));
  }

  // ── Attacks ──
  function frontEnemy(area){
    let best=null;
    for(const enemy of b.enemies){
      if(enemy.dead||enemy.y<ARMED_Y)continue;
      if(area&&(enemy.x<area.x0||enemy.x>area.x1||enemy.y>area.y1))continue;
      if(!best||enemy.y>best.y)best=enemy;
    }
    return best;
  }
  function shoot(kind,x,y,target,damage,speed,extra={}){
    const d=Math.hypot(target.x-x,target.y-10-y)||1;
    b.shots.push({kind,x,y,vx:(target.x-x)/d*speed,vy:(target.y-10-y)/d*speed,speed,damage,target,life:3,...extra});
    emit('shoot',{kind,x,y});
  }
  function updateHero(dt){
    heroClock-=dt*(1+(bonus.speed||0));petClock-=dt*(1+(bonus.speed||0));
    const target=frontEnemy();if(!target)return;
    if(heroClock<=0){heroClock=.8;shoot('crescent',HERO.x+20,HERO.y-50,target,10*power(),430);}
    if(petClock<=0){petClock=1.6;shoot('moon',PET.x,PET.y-20,target,13*power(),330);}
  }
  function updateUnits(dt){
    for(const unit of b.units){
      unit.born+=dt;unit.attack=Math.max(0,unit.attack-dt*3.5);unit.hurt=Math.max(0,unit.hurt-dt);
      const card=CARDS[unit.id];if(!card.range)continue;
      unit.clock-=dt*haste()*(1+total(unit.id,'rate'));if(unit.clock>0)continue;
      const target=frontEnemy(reach(unit.id,unit.col,unit.row));if(!target){unit.clock=0;continue;}
      unit.clock=card.interval;unit.attack=1;
      const damage=card.damage*(1+total(unit.id,'damage'))*power();
      if(unit.id==='archer')shoot('arrow',unit.x+16,unit.y-24,target,damage,520);
      else shoot('frost',unit.x+20,unit.y-44,target,damage,360,{freeze:card.freeze+total(unit.id,'freeze')});
    }
  }
  function updateShots(dt){
    for(const shot of b.shots){
      shot.life-=dt;
      if(shot.target&&!shot.target.dead){
        const dx=shot.target.x-shot.x,dy=shot.target.y-10-shot.y,d=Math.hypot(dx,dy)||1;
        shot.vx=dx/d*shot.speed;shot.vy=dy/d*shot.speed;
      }
      shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;
      const enemy=b.enemies.find(e=>!e.dead&&Math.hypot(e.x-shot.x,e.y-10-shot.y)<e.radius+3);
      if(enemy){
        shot.life=0;
        if(shot.kind==='frost'){
          enemy.slow=2.2;
          if(random()<shot.freeze*(enemy.boss?.35:1)){enemy.frozen=1.2;emit('freeze',{x:enemy.x,y:enemy.y});}
        }
        damageEnemy(enemy,shot.damage,shot.kind);
      }
      if(shot.y<SPAWN_Y-20||shot.x<-20||shot.x>410)shot.life=0;
    }
    b.shots=b.shots.filter(shot=>shot.life>0);
  }
  function updateSuns(dt){
    for(const sun of b.suns){
      sun.y-=300*dt;
      for(const enemy of b.enemies){
        if(enemy.dead||sun.hit.has(enemy.uid)||Math.abs(enemy.x-sun.x)>GRID.cell/2+enemy.radius*.6||Math.abs(enemy.y-sun.y)>26)continue;
        sun.hit.add(enemy.uid);if(!enemy.boss)enemy.push=16;damageEnemy(enemy,sun.damage,'sun');
      }
    }
    b.suns=b.suns.filter(sun=>sun.y>SPAWN_Y);
  }

  function finish(status){if(b.status==='play'){b.status=status;emit('finish',{status});}}
  function update(dt){
    if(b.status!=='play'||b.offer)return;
    if(!b.wave){
      b.pendingUpgrades=1;openUpgrade();startWave();return;
    }
    b.time+=dt;waveClock-=dt;
    b.mana=Math.min(b.maxMana,b.mana+.32*manaRate()*dt);
    b.wallHp=Math.min(b.wallMax,b.wallHp+(bonus.regen||0)*dt);
    for(const id in b.cooldowns)b.cooldowns[id]=Math.max(0,b.cooldowns[id]-dt);
    while(spawns.length&&spawns[0].at<=b.time)spawn(spawns.shift().type);
    updateHero(dt);updateUnits(dt);updateShots(dt);updateSuns(dt);
    for(const enemy of b.enemies)if(!enemy.dead)moveEnemy(enemy,dt);
    b.enemies=b.enemies.filter(enemy=>!enemy.dead);spreadEnemies(dt);
    if(b.status!=='play')return;
    if(b.wave<b.waves&&(waveClock<=0||(!spawns.length&&!b.enemies.length)))startWave();
    else if(b.wave===b.waves&&!spawns.length&&!b.enemies.length)finish('won');
  }
  Object.assign(b,{update,play,canPlay,ready,affordable,reach,cellCenter,cooldownOf,openUpgrade,reroll,choose,useItem,manaRate});
  return b;
}
