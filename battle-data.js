'use strict';

// Battle balance. Distances are logical pixels on the 390 × 844 screen, times are seconds.
const GRID={x:6,y:156,cell:54,cols:7,rows:8};
const WALL_Y=GRID.y+GRID.cell*GRID.rows;
const MAX_STARS=5;
const MAX_DECK=6;

// levels[n] is what the card gains when it reaches star n + 1.
// range: columns each side, and rows below the unit that it can still reach.
const CARDS={
  archer:{name:'星弓手',kind:'unit',cost:4,cooldown:12,hp:90,damage:14,interval:.95,range:{side:1,back:1},glass:'teal',
    desc:'以星光为箭，射击前方三列',levels:[null,{rate:.1},{rate:.2},{damage:.5},{rate:.4}]},
  priest:{name:'霜月祭司',kind:'unit',cost:6,cooldown:14,hp:90,damage:18,interval:1.45,range:{side:2,back:0},glass:'blue',freeze:.18,
    desc:'降下月霜，减速并可能冻结敌人',levels:[null,{rate:.1},{damage:.4},{freeze:.17},{damage:.8}]},
  fence:{name:'墓园铁栅',kind:'unit',cost:2,cooldown:12,hp:260,glass:'green',
    desc:'立起铁栅与墓碑，拦住去路',levels:[null,{hp:.3},{hp:.5},{hp:.7},{hp:1}]},
  sun:{name:'坠日',kind:'spell',cost:2,cooldown:20,damage:75,glass:'amber',
    desc:'一轮烈日沿整列滚过，灼烧沿途敌人',levels:[null,{damage:.5},{damage:1},{cooldown:.2},{damage:1}]},
};
const EFFECT_TEXT={rate:'攻击频率',damage:'攻击伤害',hp:'耐久',freeze:'冻结几率',cooldown:'冷却缩短'};

const OMENS={
  mana:{name:'潮汐',glass:'green',desc:'星辉恢复加快',levels:[.2,.15,.15,.2,.25],label:'星辉恢复'},
  haste:{name:'疾影',glass:'violet',desc:'所有守卫攻击更快',levels:[.1,.1,.15,.2,.25],label:'全体攻速'},
  power:{name:'灼痕',glass:'red',desc:'所有攻击造成更多伤害',levels:[.1,.15,.15,.2,.25],label:'全体伤害'},
  guard:{name:'不朽',glass:'amber',desc:'守卫与圣坛更坚固',levels:[.15,.15,.2,.25,.3],label:'耐久与圣坛'},
  drop:{name:'微光',glass:'blue',desc:'敌人更常掉落烛火与月露',levels:[.02,.02,.03,.03,.04],label:'补给掉率'},
  wisdom:{name:'窥秘',glass:'teal',desc:'获得更多经验',levels:[.12,.12,.15,.18,.2],label:'经验'},
};

const ENEMIES={
  wraith:{name:'游魂',hp:26,speed:25,damage:7,interval:1,xp:1,gold:4,radius:13},
  bones:{name:'拾骨者',hp:20,speed:40,damage:6,interval:.8,xp:1,gold:4,radius:13},
  gargoyle:{name:'石像鬼',hp:135,speed:17,damage:20,interval:1.4,xp:4,gold:12,radius:19},
  bishop:{name:'蚀日主教',hp:1300,speed:11,damage:40,interval:1.7,xp:16,gold:100,radius:28,boss:true},
};

// Each group spreads its count evenly between from and to within the wave.
const CHAPTER={
  name:'第一夜 · 无光墓园',
  growth:.22,
  waves:[
    {time:16,groups:[{type:'wraith',count:8,from:0,to:14}]},
    {time:18,groups:[{type:'wraith',count:11,from:0,to:16},{type:'bones',count:4,from:7,to:15}]},
    {time:20,groups:[{type:'wraith',count:12,from:0,to:18},{type:'bones',count:8,from:3,to:18}]},
    {time:22,groups:[{type:'wraith',count:13,from:0,to:20},{type:'bones',count:8,from:4,to:19},{type:'gargoyle',count:3,from:6,to:18}]},
    {time:30,groups:[{type:'bishop',count:1,from:3,to:3},{type:'wraith',count:16,from:0,to:26},{type:'bones',count:10,from:5,to:26},{type:'gargoyle',count:2,from:12,to:22}]},
  ],
};
