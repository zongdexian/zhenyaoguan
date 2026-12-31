'use strict';

const MAX_EQUIPMENT_LEVEL=100;
const EQUIPMENT_LEVEL_GROWTH=.05;
const EQUIPMENT_QUALITY_ORDER=['common','rare','epic','legend'];
const UPGRADE_MATERIAL_NAMES={weapon:'武器图纸',gloves:'手套图纸',ring:'戒指图纸',helmet:'头盔图纸',armor:'衣服图纸',boots:'鞋子图纸'};
const EQUIPMENT_STAT_NAMES={damage:'伤害加成',maxHp:'城墙生命',armor:'城墙减伤',speed:'攻击速度',regen:'城墙修复'};
function emptyUpgradeMaterials(){return Object.fromEntries(Object.keys(UPGRADE_MATERIAL_NAMES).map(slot=>[slot,0]));}
function normalizeResourceCount(value){return Number.isFinite(value)?Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,Math.floor(value))):0;}
function formatResourceCount(value){return value>=10000?(value/10000).toFixed(1)+'万':String(value);}
function equipmentLevelFactor(level){return 1+(level-1)*EQUIPMENT_LEVEL_GROWTH;}
function equipmentStatsAtLevel(eq,level=eq.level||1){
  const factor=equipmentLevelFactor(level);
  return Object.fromEntries(Object.entries(eq.baseStats||eq.stats).map(([key,value])=>[key,Math.round(value*factor*1e6)/1e6]));
}
function normalizeEquipmentProgression(eq){
  eq.level=Number.isFinite(eq.level)?Math.max(1,Math.min(MAX_EQUIPMENT_LEVEL,Math.floor(eq.level))):1;
  const source=eq.baseStats||eq.stats||{};
  eq.baseStats=Object.fromEntries(Object.entries(source).filter(([,value])=>Number.isFinite(value)&&value>=0));
  eq.stats=equipmentStatsAtLevel(eq);
}
function formatEquipmentStat(key,value){
  const n=(value,digits)=>Number(value.toFixed(digits)).toLocaleString('zh-CN',{maximumFractionDigits:digits});
  if(['damage','armor','speed'].includes(key))return '+'+n(value*100,2)+'%';
  if(key==='maxHp')return '+'+n(value,2)+' 生命';
  if(key==='regen')return '+'+n(value,2)+' /秒';
  return '+'+n(value,2);
}
function findOwnedEquipment(uid){return save.inventory.find(eq=>eq.uid===uid)||Object.values(save.equips).find(eq=>eq&&eq.uid===uid)||null;}
function getEquipmentUpgradeCost(eq){
  if(eq.level>=MAX_EQUIPMENT_LEVEL)return null;
  return {gold:40+eq.level*10+Math.floor(eq.level*eq.level*.2),materials:2+Math.floor((eq.level-1)/10),slot:eq.slotType};
}
function updateGoldDisplay(){
  const gold=document.getElementById('resGold');gold.textContent=formatResourceCount(save.gold);gold.parentElement.title='金币 '+save.gold;
}
function renderInventoryMaterials(grid){
  const resources=[{id:'gold',name:'金币',amount:save.gold},...Object.entries(UPGRADE_MATERIAL_NAMES).map(([id,name])=>({id,name,amount:save.upgradeMaterials[id]}))];
  for(const resource of resources){
    const cell=document.createElement('button');
    cell.className='inv-item inventory-material'+(resource.id==='gold'?' inventory-gold':'')+(resource.amount===0?' empty-stack':'');
    cell.dataset.material=resource.id;
    cell.setAttribute('aria-label',`${resource.name}，数量 ${resource.amount}`);
    cell.title=`${resource.name} × ${resource.amount}`;
    cell.innerHTML=(resource.id==='gold'?'<span class="inventory-coin" aria-hidden="true">✦</span>':`<span class="blueprint-icon">${equipmentIcon(resource.id)}</span>`)+`<b class="inventory-stack-count">${formatResourceCount(resource.amount)}</b>`;
    cell.onclick=()=>showInventoryMaterial(resource.id);
    grid.appendChild(cell);
  }
  return resources.length;
}
function showInventoryMaterial(id){
  if(gState!=='lobby'||(id!=='gold'&&!UPGRADE_MATERIAL_NAMES[id]))return;
  const isGold=id==='gold',name=isGold?'金币':UPGRADE_MATERIAL_NAMES[id],amount=isGold?save.gold:save.upgradeMaterials[id];
  const card=document.getElementById('equipModalCard');card.classList.remove('equipment-detail');
  card.innerHTML=`<div class="forge-eyebrow">INVENTORY / MATERIAL</div><div class="material-detail-icon">${isGold?'<span class="inventory-coin">✦</span>':`<span class="blueprint-icon">${equipmentIcon(id)}</span>`}</div><h2 class="material-detail-title">${name}</h2><div class="material-detail-count">拥有 <b>${amount.toLocaleString('zh-CN')}</b></div><p class="material-detail-description">${isGold?'用于装备升级。击败敌人、拾取金币和完成副本均可获得。':`用于升级${EQUIP_SLOTS[id].name}装备。<br>小怪有 5% 概率掉落 1 张随机图纸；Boss 必定掉落 1–5 张随机部位图纸。`}<br>战斗所得需在结算页提取。</p><button class="btn-close-modal" onclick="closeEquipModal()">关闭</button>`;
  const modal=document.getElementById('equipModal');modal.setAttribute('aria-label',name+'详情');modal.style.display='flex';
}
function renderEquipmentDetail(eq){
  document.getElementById('equipModal').setAttribute('aria-label','装备详情');
  const rarity=EQUIP_RARITIES[eq.rarity],isEquipped=Object.values(save.equips).some(item=>item&&item.uid===eq.uid);
  const cost=getEquipmentUpgradeCost(eq),nextStats=cost?equipmentStatsAtLevel(eq,eq.level+1):null;
  const goldEnough=cost&&save.gold>=cost.gold,materialEnough=cost&&save.upgradeMaterials[cost.slot]>=cost.materials;
  const canUpgrade=goldEnough&&materialEnough;
  const statRows=Object.entries(eq.stats).map(([key,value])=>`<div class="upgrade-stat-row"><span>${EQUIPMENT_STAT_NAMES[key]||key}</span><b>${formatEquipmentStat(key,value)}</b>${cost?`<i>→</i><strong>${formatEquipmentStat(key,nextStats[key])}</strong>`:''}</div>`).join('');
  const status=!cost?'等级已满，属性已达到该品质的等级上限':canUpgrade?'升级后立即提升装备属性':!goldEnough&&!materialEnough?'金币和对应图纸不足':!goldEnough?'金币不足':'对应部位图纸不足';
  const card=document.getElementById('equipModalCard');
  card.classList.add('equipment-detail');
  card.innerHTML=`
    <div class="forge-eyebrow">EQUIPMENT / UPGRADE</div>
    <div class="equipment-hero"><div class="modal-ico" style="--rarity:${rarity.color}">${equipmentIcon(eq.slotType)}</div><div><div class="modal-name" style="color:${rarity.color}">${eq.name}</div><div class="modal-rar">${rarity.name} · ${EQUIP_SLOTS[eq.slotType].name}${isEquipped?' · 已装备':''}</div><div class="equipment-level">Lv.<b>${eq.level}</b><span> / ${MAX_EQUIPMENT_LEVEL}</span>${cost?`<i>→ Lv.${eq.level+1}</i>`:'<i>MAX</i>'}</div></div></div>
    <div class="equipment-level-track"><span style="width:${eq.level}%"></span></div>
    <div class="upgrade-stats">${statRows}</div>
    ${cost?`<div class="upgrade-costs"><div class="${goldEnough?'':'insufficient'}"><span>◉ 金币</span><b>${cost.gold}</b><small>拥有 ${save.gold.toLocaleString('zh-CN')}</small></div><div class="${materialEnough?'':'insufficient'}"><span>${UPGRADE_MATERIAL_NAMES[eq.slotType]}</span><b>${cost.materials}</b><small>拥有 ${save.upgradeMaterials[eq.slotType]}</small></div></div>`:'<div class="max-level-message">✦ Lv.100 · 满级装备</div>'}
    <p class="upgrade-status" role="status">${status}</p>
    <button class="upgrade-equipment-button" id="upgradeEquipmentButton" ${canUpgrade?'':'disabled'} onclick="upgradeEquipment(${eq.uid})">${cost?'升级装备 · Lv.'+(eq.level+1):'已达最高等级'}</button>
    <p class="upgrade-explain">每级增加基础属性的 5% · 图纸通过守关获取</p>
    <div class="modal-btns">${isEquipped?`<button class="btn-unequip" onclick="unequipItem('${eq.slotType}')">卸下装备</button>`:`<button class="btn-equip" onclick="equipItem(${eq.uid})">装备</button>`}<button class="btn-discard" onclick="discardItem(${eq.uid})" aria-label="丢弃装备">丢弃</button></div>
    <button class="btn-close-modal" onclick="closeEquipModal()">关闭</button>`;
}

// Persist before replacing live state so a storage failure cannot consume materials.
function commitEquipmentProgression(next){
  try{localStorage.setItem(SAVE_KEY,JSON.stringify(next));}
  catch{showToast('保存失败，请释放浏览器存储空间后重试');return false;}
  save=next;return true;
}
function upgradeEquipment(uid){
  if(gState!=='lobby')return false;
  const eq=findOwnedEquipment(uid);if(!eq)return false;
  const cost=getEquipmentUpgradeCost(eq);if(!cost)return false;
  if(save.gold<cost.gold||save.upgradeMaterials[cost.slot]<cost.materials){showToast('金币或对应部位图纸不足');return false;}
  const upgraded={...eq,level:eq.level+1,stats:equipmentStatsAtLevel(eq,eq.level+1)};
  const next={...save,gold:save.gold-cost.gold,upgradeMaterials:{...save.upgradeMaterials,[cost.slot]:save.upgradeMaterials[cost.slot]-cost.materials},inventory:save.inventory.map(item=>item.uid===uid?upgraded:item),equips:{...save.equips}};
  for(const slot in next.equips)if(next.equips[slot]?.uid===uid)next.equips[slot]=upgraded;
  if(!commitEquipmentProgression(next))return false;
  updateGoldDisplay();renderCharacterTab();openEquipDetail(upgraded);
  showToast(`${upgraded.name}已升至 Lv.${upgraded.level}`);return true;
}

let synthesisSelection=[],synthesisResultUid=null;
function nextEquipmentQuality(rarity){const index=EQUIPMENT_QUALITY_ORDER.indexOf(rarity);return index<0?null:EQUIPMENT_QUALITY_ORDER[index+1]||null;}
function openSynthesis(){
  if(gState!=='lobby')return;
  closeEquipModal();synthesisSelection=[];synthesisResultUid=null;
  document.getElementById('synthesisModal').hidden=false;renderSynthesis();
}
function closeSynthesis(){document.getElementById('synthesisModal').hidden=true;synthesisSelection=[];synthesisResultUid=null;}
function selectSynthesisItem(uid){
  if(gState!=='lobby'||document.getElementById('synthesisModal').hidden)return;
  const index=synthesisSelection.indexOf(uid);
  if(index>=0){synthesisSelection.splice(index,1);renderSynthesis();return;}
  const item=save.inventory.find(eq=>eq.uid===uid),primary=save.inventory.find(eq=>eq.uid===synthesisSelection[0]);
  if(!item||!nextEquipmentQuality(item.rarity)||synthesisSelection.length>=3||(primary&&item.rarity!==primary.rarity))return;
  synthesisSelection.push(uid);renderSynthesis();
}
function synthesisPreview(items,uid=0){
  const primary=items[0],rarity=nextEquipmentQuality(primary.rarity);
  if(!rarity)return null;
  const factor=EQUIP_RARITIES[rarity].mult/EQUIP_RARITIES[primary.rarity].mult;
  const baseStats=Object.fromEntries(Object.entries(primary.baseStats).map(([key,value])=>[key,Math.round(value*factor*1e6)/1e6]));
  const result={uid,slotType:primary.slotType,rarity,name:EQUIP_NAMES[primary.slotType][EQUIPMENT_QUALITY_ORDER.indexOf(rarity)],icon:EQUIP_SLOTS[primary.slotType].icon,baseStats,level:Math.max(...items.map(eq=>eq.level))};
  result.stats=equipmentStatsAtLevel(result);return result;
}
function renderSynthesis(){
  const card=document.getElementById('synthesisCard');
  const result=synthesisResultUid&&save.inventory.find(eq=>eq.uid===synthesisResultUid);
  if(result){
    const rarity=EQUIP_RARITIES[result.rarity];
    card.innerHTML=`<div class="forge-eyebrow">SYNTHESIS COMPLETE</div><h2 id="synthesisTitle">合成成功</h2><div class="synthesis-result" style="--rarity:${rarity.color}">${equipmentIcon(result.slotType)}<strong>${result.name}</strong><span>${rarity.name} · Lv.${result.level}</span></div><div class="synthesis-result-stats">${Object.entries(result.stats).map(([key,value])=>`<p>${EQUIPMENT_STAT_NAMES[key]} <b>${formatEquipmentStat(key,value)}</b></p>`).join('')}</div><p class="synthesis-note">已存入背包，继承材料中的最高等级。</p><button class="upgrade-equipment-button" onclick="inspectSynthesisResult()">查看装备</button><button class="btn-close-modal" onclick="openSynthesis()">继续合成</button><button class="btn-close-modal" onclick="closeSynthesis()">返回背包</button>`;
    return;
  }
  synthesisSelection=synthesisSelection.filter(uid=>save.inventory.some(eq=>eq.uid===uid));
  const items=synthesisSelection.map(uid=>save.inventory.find(eq=>eq.uid===uid)),primary=items[0],preview=primary?synthesisPreview(items):null;
  const slots=Array.from({length:3},(_,i)=>{
    const item=items[i];return `<button class="synthesis-input ${item?'occupied':''}" ${item?`onclick="selectSynthesisItem(${item.uid})" style="--rarity:${EQUIP_RARITIES[item.rarity].color}" aria-label="移除${item.name}"`:'disabled'}>${item?equipmentIcon(item.slotType):'<span>＋</span>'}<small>${i===0?'主体装备':'材料 '+i}</small></button>`;
  }).join('');
  const candidates=save.inventory.map(item=>{
    const selected=synthesisSelection.indexOf(item.uid),unavailable=!nextEquipmentQuality(item.rarity)||(selected<0&&(items.length===3||(primary&&primary.rarity!==item.rarity)));
    return `<button class="synthesis-option ${selected>=0?'selected':''}" data-uid="${item.uid}" style="--rarity:${EQUIP_RARITIES[item.rarity].color}" ${unavailable?'disabled':''} aria-pressed="${selected>=0}" aria-label="${item.name}，${EQUIP_RARITIES[item.rarity].name}，等级${item.level}" onclick="selectSynthesisItem(${item.uid})">${equipmentIcon(item.slotType)}<small>Lv.${item.level}</small>${selected>=0?`<i>${selected+1}</i>`:''}</button>`;
  }).join('');
  card.innerHTML=`<div class="synthesis-heading"><div><div class="forge-eyebrow">EQUIPMENT / SYNTHESIS</div><h2 id="synthesisTitle">装备合成</h2></div><button class="synthesis-close" onclick="closeSynthesis()" aria-label="关闭合成">×</button></div>
    <p class="synthesis-note">3 件同品质装备 → 1 件更高品质装备</p><div class="synthesis-inputs">${slots}</div>
    <div class="synthesis-arrow">↓</div>
    <div class="synthesis-preview" ${preview?`style="--rarity:${EQUIP_RARITIES[preview.rarity].color}"`:''}>${preview?`${equipmentIcon(preview.slotType)}<div><strong>${preview.name}</strong><span>${EQUIP_RARITIES[preview.rarity].name} · Lv.${preview.level}</span></div><b>${items.length} / 3</b>`:'<span>选择第一件装备，预览合成结果</span>'}</div>
    <div class="synthesis-rules">部位以第一件为准，可混合部位；继承最高等级。<br>合成消耗所选 3 件装备，不额外消耗金币或图纸。<br>普通 → 稀有 → 史诗 → 传说（最高品质）</div>
    <div class="synthesis-list-heading">选择背包装备 <span>${items.length} / 3</span></div>
    <div class="synthesis-candidates">${candidates||'<p class="synthesis-empty">背包暂无装备，守关即可获得。</p>'}</div>
    <button class="upgrade-equipment-button synthesis-confirm" id="synthesisConfirm" ${items.length===3?'':'disabled'} onclick="performSynthesis()">${items.length===3?'合成 · '+EQUIP_RARITIES[preview.rarity].name+'装备':'选择 3 件同品质装备'}</button>`;
}
function performSynthesis(){
  if(gState!=='lobby'||document.getElementById('synthesisModal').hidden||synthesisSelection.length!==3||new Set(synthesisSelection).size!==3)return false;
  const items=synthesisSelection.map(uid=>save.inventory.find(eq=>eq.uid===uid));
  if(items.some(eq=>!eq)||!nextEquipmentQuality(items[0].rarity)||items.some(eq=>eq.rarity!==items[0].rarity))return false;
  const result=synthesisPreview(items,++_equipUid),consumed=new Set(synthesisSelection);
  const next={...save,inventory:[...save.inventory.filter(eq=>!consumed.has(eq.uid)),result]};
  if(!commitEquipmentProgression(next))return false;
  synthesisSelection=[];synthesisResultUid=result.uid;
  renderCharacterTab();renderSynthesis();return true;
}
function inspectSynthesisResult(){
  const result=findOwnedEquipment(synthesisResultUid);closeSynthesis();if(result)openEquipDetail(result);
}

document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||typeof gState==='undefined'||gState!=='lobby')return;
  if(!document.getElementById('synthesisModal').hidden)closeSynthesis();else closeEquipModal();
});
