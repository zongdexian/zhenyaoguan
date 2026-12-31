'use strict';

// Lobby shell around the battle: chapter page, comfort settings, starting a run and storing its loot.
const comfort={sound:true,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches};
try{Object.assign(comfort,JSON.parse(localStorage.getItem('shell_survivor_comfort')||'{}'));}catch{}
function saveComfort(){try{localStorage.setItem('shell_survivor_comfort',JSON.stringify(comfort));}catch{}}
function toggleSound(){comfort.sound=!comfort.sound;Audio.setMuted(!comfort.sound);saveComfort();}
function toggleMotion(){comfort.motion=!comfort.motion;saveComfort();}

const TABS={character:renderCharacterTab,mission:renderMissionTab,agent:renderAgentTab};
function switchTab(tab){
  if(!TABS[tab])return;
  document.querySelectorAll('.tab-page').forEach(page=>page.classList.toggle('active',page.id==='tab-'+tab));
  document.querySelectorAll('.nav-btn').forEach(button=>button.classList.toggle('active',button.id==='nav-'+tab));
  renderLobby();TABS[tab]();
}
function renderLobby(){
  updateGoldDisplay();
  document.getElementById('resFragments').textContent=formatResourceCount(save.fragments);
  document.getElementById('lobbyLvNum').textContent='Lv.'+agentLevel();
  document.getElementById('agentStars').textContent=agentStars();
  document.getElementById('agentLevel').textContent=agentLevel();
  renderMissionTab();
}
function renderMissionTab(){
  document.getElementById('chapterName').textContent=CHAPTER.name;
  document.getElementById('chapterRecord').textContent=save.chapterClears?`已通关 ${save.chapterClears} 次`:save.bestWave?`最远守到第 ${save.bestWave} 波`:`共 ${CHAPTER.waves.length} 波 · 首领 蚀日主教`;
}
// Static pixel portraits: <canvas data-sprite="watcher" data-scale="2">.
function paintPortraits(){
  for(const element of document.querySelectorAll('canvas[data-sprite]')){
    const img=Pixel.sprite(element.dataset.sprite,0,Number(element.dataset.scale)||1);
    element.width=img.width;element.height=element.dataset.crop?Math.round(img.height*element.dataset.crop):img.height;
    element.getContext('2d').drawImage(img,0,0);
  }
}
const lobbyBackdrop=Scene.canvas(260,510);
function animateLobby(now){
  const view=document.getElementById('missionMapCanvas');
  if(gState==='lobby'&&document.getElementById('tab-mission').classList.contains('active')){
    Scene.lobby(lobbyBackdrop.getContext('2d'),now/1000);
    const g=view.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(lobbyBackdrop,0,0,view.width,view.height);
  }
  requestAnimationFrame(animateLobby);
}

// ── Runs ──
let runSettled=false;
const BATTLE_OPTIONS={
  comfort,toggleSound,toggleMotion,loot:null,
  sound:(name,...args)=>Audio[name]?.(...args),
  music:(track,wave)=>Audio.setMusic(track,wave),
  onPause:paused=>paused?Audio.pauseBGM():Audio.resumeBGM(),
  onFinish:finishRun,onExit:leaveBattle,
};
function startMission(){
  if(gState!=='lobby')return;
  const perm=getPermBonus(),gear=getEquipBonus();
  const bonus={
    maxHp:perm.maxHp+gear.maxHp,damage:perm.damage+gear.damage,speed:perm.speed+gear.speed,
    armor:perm.armor+gear.armor,regen:perm.regen+gear.regen,mana:perm.pickupRange,
  };
  gState='battle';runSettled=false;BATTLE_OPTIONS.loot=null;showScreen('gameScreen');
  BattleView.start(createBattle(bonus),BATTLE_OPTIONS);Audio.startBGM();
}
function rollLoot(battle,won){
  const slots=Object.keys(UPGRADE_MATERIAL_NAMES),pick=()=>slots[rngI(0,slots.length-1)];
  const loot={gold:battle.gold+(won?100:0),fragments:Math.floor(battle.kills/3)+(won?20:0),materials:emptyUpgradeMaterials(),equips:[]};
  for(const type of battle.slain){
    if(ENEMIES[type].boss){
      loot.materials[pick()]+=rngI(1,5);
      if(Math.random()<.3)loot.equips.push(generateEquip(pick(),rollEquipRarity(true)));
      if(Math.random()<.8)loot.equips.push(generateEquip(pick(),'common'));
    }else{
      if(Math.random()<.05)loot.materials[pick()]++;
      if(Math.random()<.02)loot.equips.push(generateEquip(pick(),rollEquipRarity(false)));
    }
  }
  return loot;
}
// Loot is stored the moment a run ends, so closing the page on the result screen loses nothing.
function finishRun(status){
  if(runSettled)return;runSettled=true;
  const battle=BattleView.battle,won=status==='won',loot=rollLoot(battle,won);
  save.gold+=loot.gold;save.fragments+=loot.fragments;save.totalKills+=battle.kills;save.totalRuns++;
  for(const slot in loot.materials)save.upgradeMaterials[slot]+=loot.materials[slot];
  save.inventory.push(...loot.equips);
  save.bestWave=Math.max(save.bestWave||0,battle.wave);if(won)save.chapterClears=(save.chapterClears||0)+1;
  writeSave();Audio.stopBGM();if(won)Audio.victory();else Audio.gameOver();
  BATTLE_OPTIONS.loot=[
    {name:'金币',count:loot.gold,color:'#f0b52e',sprite:'coin'},
    {name:'星尘',count:loot.fragments,color:'#3fc9a2',sprite:'dust'},
    ...loot.equips.map(eq=>({name:eq.name,count:1,color:EQUIP_RARITIES[eq.rarity].color,image:iconImage(eq.slotType)})),
    ...Object.entries(loot.materials).filter(([,count])=>count).map(([slot,count])=>({name:UPGRADE_MATERIAL_NAMES[slot],count,color:'#779eae',image:iconImage(slot)})),
  ];
}
const iconImages={};
function iconImage(slot){
  if(!iconImages[slot]){
    const image=iconImages[slot]=new Image();
    image.src='data:image/svg+xml,'+encodeURIComponent(equipmentIcon(slot).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" '));
  }
  return iconImages[slot];
}
function leaveBattle(){
  BattleView.stop();Audio.stopBGM();Audio.resumeBGM();
  gState='lobby';showScreen('lobbyScreen');switchTab('mission');
}

function initializeLobby(){
  BattleView.init(document.getElementById('gameCanvas'));
  Object.keys(EQUIP_SLOTS).forEach(iconImage);paintPortraits();renderLobby();requestAnimationFrame(animateLobby);
  const suspend=()=>{if(gState==='battle')BattleView.pause(true);Audio.pauseBGM();};
  window.addEventListener('blur',suspend);
  window.addEventListener('focus',()=>{if(gState==='battle'&&!BattleView.isPaused())Audio.resumeBGM();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
  document.addEventListener('keydown',event=>{
    if(gState==='battle'&&!event.repeat&&(event.key==='Escape'||event.key==='p'||event.key==='P'))BattleView.pause(!BattleView.isPaused());
  });
}
