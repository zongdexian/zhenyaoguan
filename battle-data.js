'use strict';

// Battle balance. Distances are logical pixels on the 390 × 844 screen, times are seconds.
const GRID={x:6,y:146,cell:54,cols:7,rows:8};
const WALL_Y=GRID.y+GRID.cell*GRID.rows;
const MAX_STARS=5;
const MAX_DECK=6;

// levels[n] is what the card gains when it reaches star n + 1.
// range: columns each side, and rows below the unit that it can still reach.
const CARDS={
  archer:{name:'神射天兵',kind:'unit',cost:4,cooldown:12,hp:90,damage:14,interval:.95,range:{side:1,back:1},base:'jade',
    desc:'天庭神射手，箭无虚发',levels:[null,{rate:.1},{rate:.2},{damage:.5},{rate:.4}]},
  rabbit:{name:'寒月玉兔',kind:'unit',cost:6,cooldown:14,hp:90,damage:18,interval:1.45,range:{side:2,back:0},base:'ice',freeze:.18,
    desc:'射出月华冰晶，减速并可冻住妖怪',levels:[null,{rate:.1},{damage:.4},{freeze:.17},{damage:.8}]},
  fence:{name:'降魔栅',kind:'unit',cost:2,cooldown:12,hp:260,
    desc:'贴着镇妖符的木栅，拦住妖怪',levels:[null,{hp:.3},{hp:.5},{hp:.7},{hp:1}]},
  fire:{name:'三昧真火',kind:'spell',cost:2,cooldown:20,damage:75,
    desc:'火球沿整列滚过，灼烧沿途妖怪',levels:[null,{damage:.5},{damage:1},{cooldown:.2},{damage:1}]},
};
const EFFECT_TEXT={rate:'攻击频率',damage:'攻击伤害',hp:'耐久',freeze:'冻结几率',cooldown:'冷却缩短'};

const RUNES={
  mana:{name:'聚灵符',glyph:'灵',color:'#a78bff',desc:'灵力恢复加快',levels:[.2,.15,.15,.2,.25],label:'灵力恢复'},
  haste:{name:'疾风符',glyph:'风',color:'#3fc9a2',desc:'全体守军攻速提升',levels:[.1,.1,.15,.2,.25],label:'全体攻速'},
  power:{name:'烈阳符',glyph:'阳',color:'#ff7a4d',desc:'全体伤害提升',levels:[.1,.15,.15,.2,.25],label:'全体伤害'},
  guard:{name:'金刚符',glyph:'金',color:'#f0b52e',desc:'守军与城墙更坚固',levels:[.15,.15,.2,.25,.3],label:'耐久与城墙'},
  drop:{name:'灵泉符',glyph:'泉',color:'#7cd0ff',desc:'妖怪更常掉落仙桃和灵泉',levels:[.02,.02,.03,.03,.04],label:'补给掉率'},
  wisdom:{name:'悟道符',glyph:'道',color:'#eef3ff',desc:'获得更多经验',levels:[.12,.12,.15,.18,.2],label:'经验'},
};

const ENEMIES={
  imp:{name:'小妖',hp:26,speed:25,damage:7,interval:1,xp:1,gold:4,radius:13},
  skeleton:{name:'白骨兵',hp:20,speed:40,damage:6,interval:.8,xp:1,gold:4,radius:13},
  bull:{name:'牛妖',hp:135,speed:17,damage:20,interval:1.4,xp:4,gold:12,radius:19},
  bear:{name:'黑风怪',hp:1300,speed:11,damage:40,interval:1.7,xp:16,gold:100,radius:28,boss:true},
};

// Each group spreads its count evenly between from and to within the wave.
const CHAPTER={
  name:'第一章 · 黑风山',
  growth:.22,
  waves:[
    {time:16,groups:[{type:'imp',count:8,from:0,to:14}]},
    {time:18,groups:[{type:'imp',count:11,from:0,to:16},{type:'skeleton',count:4,from:7,to:15}]},
    {time:20,groups:[{type:'imp',count:12,from:0,to:18},{type:'skeleton',count:8,from:3,to:18}]},
    {time:22,groups:[{type:'imp',count:13,from:0,to:20},{type:'skeleton',count:8,from:4,to:19},{type:'bull',count:3,from:6,to:18}]},
    {time:30,groups:[{type:'bear',count:1,from:3,to:3},{type:'imp',count:16,from:0,to:26},{type:'skeleton',count:10,from:5,to:26},{type:'bull',count:2,from:12,to:22}]},
  ],
};
