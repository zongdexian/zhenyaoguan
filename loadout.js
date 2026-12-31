'use strict';

// The same six silhouettes are used in equipment slots, inventory and detail cards.
const EQUIPMENT_ICON_PATHS={
  weapon:'<path d="m28 5 5 1-1 5-14 16-6-6Z" fill="#c8e8ea"/><path d="m28 5-12 19m-7-6 12 12M6 31l8-8"/><path d="m5 30 3-3 5 5-3 3Z" fill="#b58a5c"/>',
  gloves:'<path d="M13 30 9 21l-3-7q0-4 3-3l4 6V8q0-4 3-3l1 10V5q3-3 4 1l1 10V8q3-3 4 1v9l2-5q3-3 4 1l-2 10-5 7Z" fill="#bb9c80"/><path d="M13 28h14v7H13Z" fill="#779fa3"/><path d="M17 19v5m5-5v5"/>',
  ring:'<ellipse cx="20" cy="25" rx="10" ry="10" fill="none" stroke="#e2bd78" stroke-width="5"/><path d="m13 9 4-5h6l4 5-7 9Z" fill="#9be0cf"/><path d="m13 9 7 9 7-9M13 9h14m-7-5v14" stroke="#e0fff0" stroke-width="1"/>',
  helmet:'<path d="M8 28V17a12 12 0 0 1 24 0v11l-8 5h-8Z" fill="#98b8c1"/><path d="M20 5v25M9 17l9 4v6l-9-3m22-7-9 4v6l9-3"/><path d="M18 5V2h4v3" stroke="#e3c78c" stroke-width="3"/>',
  armor:'<path d="m12 6 8 4 8-4 9 7-5 9-5-3 2 16H11l2-16-5 3-5-9Z" fill="#789ca8"/><path d="m12 6 8 9 8-9M20 15v19m-8-6h16"/><path d="m17 17 3-2 3 2v6l-3 3-3-3Z" fill="#e0c58b"/>',
  boots:'<path d="M10 5h16l-1 17 9 5v7H8l-2-7 5-7Z" fill="#a98d73"/><path d="M10 5h17v7H10Z" fill="#8cb6b2"/><path d="M8 30h25M16 16h8m-8 5h7"/><path d="m27 26 5 3" stroke="#e7d3a8"/>',
};
function equipmentIcon(slot){
  return `<svg class="gear-icon" viewBox="0 0 40 40" fill="none" stroke="#263440" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${EQUIPMENT_ICON_PATHS[slot]||EQUIPMENT_ICON_PATHS.ring}</svg>`;
}

function migrateEquipmentSave(data){
  const oldEquips=data.equips||{},oldInventory=Array.isArray(data.inventory)?data.inventory:[];
  const allItems=[...Object.values(oldEquips),...oldInventory].filter(item=>item&&typeof item==='object');
  _equipUid=Math.max(1000,...allItems.map(item=>Number.isSafeInteger(item.uid)?item.uid:0));
  const usedIds=new Set(),equips=Object.fromEntries(Object.keys(EQUIP_SLOTS).map(slot=>[slot,null])),inventory=[];
  function normalize(item,fallback){
    if(!item||typeof item!=='object') return null;
    const oldSlot=item.slotType||fallback;
    let slot={pants:'boots',cape:'ring'}[oldSlot]||oldSlot;
    if(!EQUIP_SLOTS[slot]) slot={damage:'weapon',maxHp:'helmet',armor:'armor',speed:'boots',regen:'ring'}[Object.keys(item.stats||{})[0]]||'ring';
    const eq={...item,slotType:slot,icon:EQUIP_SLOTS[slot].icon,stats:{...item.stats}};
    if(!EQUIP_RARITIES[eq.rarity]) eq.rarity='common';
    if(slot!==oldSlot||!eq.name) eq.name=EQUIP_NAMES[slot][{common:0,rare:1,epic:2,legend:3}[eq.rarity]];
    if(!Number.isSafeInteger(eq.uid)||usedIds.has(eq.uid)) eq.uid=++_equipUid;
    usedIds.add(eq.uid);
    normalizeEquipmentProgression(eq);
    return eq;
  }
  // Keep an already equipped modern item in place; move a converted spare to the bag.
  const slots=[...Object.keys(EQUIP_SLOTS),...Object.keys(oldEquips).filter(slot=>!EQUIP_SLOTS[slot])];
  for(const slot of slots){
    const eq=normalize(oldEquips[slot],slot);if(!eq)continue;
    if(!equips[eq.slotType])equips[eq.slotType]=eq;else inventory.push(eq);
  }
  for(const item of oldInventory){const eq=normalize(item);if(eq)inventory.push(eq);}
  data.equips=equips;data.inventory=inventory;data.equipmentVersion=4;
  data.gold=normalizeResourceCount(data.gold);
  const materials=emptyUpgradeMaterials();
  for(const slot in materials) materials[slot]=normalizeResourceCount(data.upgradeMaterials?.[slot]);
  data.upgradeMaterials=materials;
  data.dungeonClears=Number.isFinite(data.dungeonClears)?Math.max(0,Math.floor(data.dungeonClears)):0;
  delete data.blueprints;
}
