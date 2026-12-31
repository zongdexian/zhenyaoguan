'use strict';

// Ruined gothic courtyard floating in the void. The floor is isometric paving, so walking straight down the
// screen follows a tile diagonal and the battle lanes stay vertical. One art pixel covers PX logical pixels.
const Scene=(()=>{
  const PX=1.5,W=260,H=563,TAU=Math.PI*2,FOLD=104,FLOOR_TOP=74,FLOOR_END=438;
  const STONE=['#2a263f','#3a3554','#4b4569','#5d567f','#756e98'],GRASS=['#14221d','#1d3128','#294535','#3d6146','#5a8258'];
  const WARM=['#33202a','#4a2e34','#64403e','#83594c','#a87a5e'],GAP='#151222';
  const SEAL={x:130,y:Math.round((GRID.y+GRID.cell*4)/PX),r:88},LINE=Math.round(WALL_Y/PX);

  function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
  function hash(x,y,s=0){
    let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(s|0,1274126177);
    h=Math.imul(h^(h>>>13),1103515245);h^=h>>>16;return (h>>>0)/4294967296;
  }
  function noise(x,y,s){
    const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    const a=hash(ix,iy,s),b=hash(ix+1,iy,s),c=hash(ix,iy+1,s),d=hash(ix+1,iy+1,s);
    return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
  }
  // Walls and island edges fold back and forth at the isometric slope.
  const fold=x=>{const m=(((x-130)%FOLD)+FOLD)%FOLD;return Math.min(m,FOLD-m)*.5;};
  const facing=x=>((((x-130)%FOLD)+FOLD)%FOLD)<FOLD/2?1:-1;

  function paintVoid(g,w,h,tint=['#05050e','#080816','#0d0c20']){
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const n=noise(x/46,y/38,3)*.7+noise(x/15,y/13,4)*.3+(hash(x,y,5)-.5)*.09;g.fillStyle=tint[n>.62?2:n>.44?1:0];g.fillRect(x,y,1,1);}
    for(let i=0;i<w*h/900;i++){g.fillStyle=i%4?'#2c2a4c':'#6a6698';g.fillRect(Math.floor(hash(i,1,6)*w),Math.floor(hash(i,2,6)*h),1,1);}
  }
  function slab(x,y,colors,seed){
    const u=x*.5+y,v=y-x*.5,row=Math.floor(u/9),shift=(row%2?7:0),col=Math.floor((v+shift)/15),fu=u-row*9,fv=v+shift-col*15;
    if(fu<1||fv<1)return GAP;
    const tone=1+hash(row,col,seed)*2.1+(noise(x/4,y/3,seed+1)-.5)*1.5+(fu<2.2||fv<2.2?.9:0)-(fu>7.6||fv>13.4?.7:0);
    if(hash(row,col,seed+2)<.12&&Math.abs(fu-4-Math.sin(fv)*1.6)<.6)return GAP;
    return colors[Math.max(0,Math.min(4,Math.floor(tone)))];
  }
  function turf(x,y,seed){
    const n=noise(x/7,y/5,seed)*2.3+hash(x,y,seed+1)*1.5;
    return GRASS[Math.max(0,Math.min(4,Math.floor(n+(hash(x,y+1,seed+1)>.9?1.2:0))))];
  }
  // grassAt(x,y) > 0 grows turf over the paving.
  function paintFloor(g,w,top,bottom,{stone=STONE,seed=20,grassAt=()=>-1}={}){
    for(let x=0;x<w;x++)for(let y=Math.round(top(x));y<bottom(x);y++){
      const wild=grassAt(x,y)+(hash(x,y,seed+5)-.5)*.13;
      g.fillStyle=wild>0?turf(x,y,seed+6):wild>-.07&&hash(x,y,seed+7)>.45?GRASS[1+Math.floor(hash(x,y,seed+8)*2)]:slab(x,y,stone,seed);g.fillRect(x,y,1,1);
    }
  }
  function paintUnderside(g,w,bottom){
    for(let x=0;x<w;x++){
      const edge=Math.round(bottom(x)),depth=20+noise(x/9,1,61)*46+noise(x/3,2,61)*12;
      for(let k=0;k<depth;k++){
        const fade=k/depth,n=noise(x/4,(edge+k)/6,62);if(fade>.55&&hash(x,k,63)<(fade-.55)*1.9)continue;
        g.fillStyle=k<2?'#6a648c':k<7?['#322e4c','#26233c'][Math.floor(n*2)]:['#1f1c33','#171528','#100f1e'][Math.min(2,Math.floor(fade*2+n*.9))];g.fillRect(x,edge+k,1,1);
      }
    }
  }
  // Brick wall standing on the folded back edge of the floor.
  function paintWalls(g,w,top,height,{stone=['#1a182c','#28253f','#363252','#474268','#5e5883'],seed=40}={}){
    for(let x=0;x<w;x++){
      const base=Math.round(top(x)),side=facing(x),broken=height-noise(x/11,1,seed)*height*.3-(hash(Math.floor(x/7),2,seed)<.3?6:0);
      for(let k=0;k<broken;k++){
        const y=base-k,row=Math.floor(k/7),brick=Math.floor((x+(row%2)*6)/12),mortar=k%7===0||(x+(row%2)*6)%12===0;
        let tone=(side>0?.5:1.4)+hash(brick,row,seed+1)*1.6+(noise(x/3,k/3,seed+2)-.5)*1.3+(k%7===6?.6:0);
        if(k>broken-3)tone+=1.4;if(k<3)tone-=1;
        g.fillStyle=mortar?'#100e1e':stone[Math.max(0,Math.min(4,Math.floor(tone)))];g.fillRect(x,y,1,1);
        if(k>broken-9&&noise(x/6,k/4,seed+3)>.62){g.fillStyle=GRASS[1+Math.floor(hash(x,k,seed+4)*2)];g.fillRect(x,y,1,1);}
      }
    }
  }
  // Glass is sheared so it sits on the slanted wall. Returned lights use art pixels.
  function paintWindow(g,cx,top,lift,w,h,hue){
    const pane=hue?Pixel.glass(hue,w,h,cx):null;
    for(let i=-3;i<w+3;i++){
      const x=Math.round(cx-w/2+i),base=Math.round(top(x))-lift;
      for(let j=-3;j<h+2;j++){
        if(!Pixel.arch(i+3,j+3,w+6,h+6))continue;
        g.fillStyle=i<-1||j<-1||i>w||j>=h?'#7a749c':'#0c0a18';g.fillRect(x,base-h+j,1,1);
      }
      if(i<0||i>=w)continue;
      if(pane)g.drawImage(pane,i,0,1,h,x,base-h,1,h);else for(let j=0;j<h;j++)if(Pixel.arch(i,j,w,h)){g.fillStyle='#04040b';g.fillRect(x,base-h+j,1,1);}
    }
  }
  // Light falling through a window: the glass pattern stretched across the floor.
  function shaft(hue,from,to,steps){
    const c=canvas(W,H),g=c.getContext('2d'),colors={amber:['#ffb347','#ffd98a','#e07a2a'],teal:['#2cc0c4','#8ff4ea','#1a7f9a'],red:['#e0442c','#ff9a5a','#b02a30'],blue:['#4a8cf0','#b4dcff','#6a5ae0']}[hue];
    for(let j=0;j<steps;j++){
      const t=j/steps,cx=from.x+(to.x-from.x)*t+Math.sin(t*1.7)*from.bend,y=from.y+(to.y-from.y)*t,half=(from.w+(to.w-from.w)*t)/2;
      for(let i=-Math.floor(half);i<=half;i++){
        const u=i/half,lead=Math.abs((u*3+t*9)%1)<.14||Math.abs((u*3-t*9+20)%1)<.14;if(Math.abs(u)>.93&&hash(i,j,71)<.6)continue;
        const cell=hash(Math.floor(u*3+t*9),Math.floor(u*3-t*9+20),72),alpha=(1-t)*(1-t*.35)*(lead?.14:.42+cell*.34)*(1-Math.abs(u)**4*.6);
        g.globalAlpha=alpha;g.fillStyle=colors[Math.floor(cell*2.99)];g.fillRect(Math.round(cx+i),Math.round(y),1,1);
      }
    }
    return c;
  }

  // ── Ritual circles ── Drawn round, then flattened to the floor when used.
  function sigil(color,style=0){
    const size=200,c=canvas(size,size),g=c.getContext('2d');g.translate(100,100);g.strokeStyle=g.fillStyle=color;
    const circle=(r,w,dash=[])=>{g.lineWidth=w;g.setLineDash(dash);g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();g.setLineDash([]);};
    circle(96,3);circle(88,1.4);circle(66,2);circle(30,2);
    const points=style===1?6:8,skip=style===1?2:3;g.lineWidth=1.6;
    for(let s=0;s<(points%skip?1:skip);s++){g.beginPath();for(let i=0;i<=points;i++){const a=(s+i*skip)*TAU/points;g.lineTo(Math.cos(a)*66,Math.sin(a)*66);}g.stroke();}
    for(let i=0;i<24;i++){
      const a=i*TAU/24;g.save();g.rotate(a);
      if(i%3===0){g.beginPath();g.arc(0,-77,5,0,TAU);g.stroke();g.beginPath();g.arc(0,-77,1.8,0,TAU);g.fill();}
      else{g.fillRect(-1,-83,2,12);if(i%3===1)g.fillRect(-4,-78,8,1.8);else g.fillRect(-3,-73,6,1.8);}
      g.restore();
    }
    circle(48,1.2,[7,5]);g.beginPath();g.arc(0,0,17,0,TAU);g.fill();g.globalCompositeOperation='destination-out';g.beginPath();g.arc(6,-3,14.5,0,TAU);g.fill();
    return c;
  }
  // Small circles use a plainer drawing at their real size; the full one would shrink into noise.
  function rune(color,style=0){
    const c=canvas(48,48),g=c.getContext('2d'),points=style===1?6:8,skip=style===1?2:3;g.translate(24,24);g.strokeStyle=g.fillStyle=color;
    for(const [r,w] of [[22,1.8],[17,1],[7,1.2]]){g.lineWidth=w;g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();}
    g.lineWidth=1;g.globalAlpha=.8;for(let s=0;s<(points%skip?1:skip);s++){g.beginPath();for(let i=0;i<=points;i++){const a=(s+i*skip)*TAU/points;g.lineTo(Math.cos(a)*17,Math.sin(a)*17);}g.stroke();}
    return c;
  }
  // Spiral arms used for frost and moonlight.
  function galaxy(colors){
    const size=160,c=canvas(size,size),g=c.getContext('2d');
    for(let y=0;y<size;y+=2)for(let x=0;x<size;x+=2){
      const u=(x-79)/80,v=(y-79)/80,d=Math.hypot(u,v);if(d>1)continue;
      const arm=Math.cos(Math.atan2(v,u)*3+Math.log(d+.05)*5.2),a=Math.max(0,arm-.05)*(1-d)**.6*(d<.16?.2:1)*1.3+Math.max(0,.13-Math.abs(d-.2))*4;
      if(a<.06)continue;g.globalAlpha=Math.min(1,a);g.fillStyle=colors[d<.32?0:d<.6?1:2];g.fillRect(x,y,2,2);
    }
    return c;
  }

  // ── Props ──
  function tomb(kind,seed){
    const a=new Pixel.Art(20,24),lean=(hash(seed,1,9)-.5)*2.6;
    a.ell(10,21,8,2.6,['#0c1512','#1d3128','#3d6146']);
    if(kind===0)a.limb(10,21,1.7,10+lean,3,1.6,'slate').limb(5+lean*.7,8,1.5,15+lean*.7,8.6,1.5,'slate');
    else if(kind===1)a.poly([5,21,5+lean,8,7+lean,4,10+lean,3,13+lean,4,15+lean,8,15,21],'slate').dot(8+lean,9,'#1c1c30',4.4,1).dot(8.6+lean,12,'#1c1c30',3.4,1);
    else a.poly([2,17,10,13,18,17,18,20,10,24,2,20],['#1c1c30','#383a56','#5c5f7c']).poly([3,16.6,10,13.4,17,16.6,10,20],['#5c5f7c','#7c80a0'],false);
    return a.canvas();
  }
  function deadTree(){
    const a=new Pixel.Art(46,60);
    a.curve([23,58,19,38,24,22],3,1.6,'wood');
    for(const b of [[23,34,14,28,8,14],[23,28,33,22,39,8],[24,22,22,12,16,3],[24,22,29,12,28,1],[12,22,6,22,2,17],[35,16,41,16,45,12]])a.curve(b,1.4,.4,'wood',false);
    return a.canvas();
  }
  function pillar(h,broken){
    const a=new Pixel.Art(20,h);
    a.poly([4,h-7,4,broken?8:10,7,broken?3:10,11,broken?9:10,16,broken?5:10,16,h-7],'slate');
    if(!broken)a.poly([2,10,2,5,10,1,18,5,18,10],'slate');
    a.poly([1,h-7,10,h-11,19,h-7,19,h-4,10,h-.4,1,h-4],'slate');for(const x of [7,10,13])a.limb(x,12,.4,x,h-10,.4,['#1c1c30'],false);
    return a.canvas();
  }
  function candles(){
    const a=new Pixel.Art(18,16);a.ell(9,13,8,2.6,['#2c2a48','#4a4666']);
    for(const [x,h] of [[4,5],[9,9],[13.6,6]])a.dot(x-1.3,13-h,'#d8cfae',2.6,h).dot(x+.5,13-h,'#8f8262',.8,h);
    return a.canvas();
  }
  // The line that must hold: a raised step with a gothic balustrade.
  function balustrade(g,y){
    for(let x=0;x<W;x++){
      for(let k=0;k<9;k++){g.fillStyle=k===0?'#a49cc4':k===1?'#746d96':k===8?'#0c0a18':['#3c3858','#474268','#524c76'][Math.floor(noise(x/6,k/3,81)*2.9)];if((x+Math.floor(k/5)*7)%19===0&&k)g.fillStyle='#1c192e';g.fillRect(x,y+k,1,1);}
    }
    for(let x=5;x<W;x+=25){
      if(x>105&&x<160)continue;
      const a=new Pixel.Art(9,20);a.poly([1.6,19,1.6,7,4.5,1,7.4,7,7.4,19],'slate').dot(3.8,8,'#0c0a18',1.6,6);g.drawImage(a.canvas(),x-5,y-13);
    }
    for(let x=0;x<W;x++){if(x>110&&x<150)continue;const m=((x-5)%25+25)%25/25,sag=Math.round(Math.sin(m*Math.PI)*3);g.fillStyle=x%3?'#8a94b6':'#454c6a';g.fillRect(x,y-6+sag,1,1);}
  }

  function battlefield(){
    const c=canvas(W,H),g=c.getContext('2d'),top=x=>FLOOR_TOP+fold(x),bottom=x=>FLOOR_END-fold(x)*.6;
    paintVoid(g,W,H);paintUnderside(g,W,bottom);
    const grassAt=(x,y)=>{
      const path=54+noise(y/26,1,90)*22+(y>LINE-26?90:0),court=Math.hypot((x-SEAL.x)/(SEAL.r+9),(y-SEAL.y)/((SEAL.r+9)*.5))<1?-1:0;
      return (Math.abs(x-130)-path)/60+noise(x/13,y/10,91)*.34-.2+court;
    };
    paintFloor(g,W,top,bottom,{grassAt});paintWalls(g,W,top,66);
    for(const [x,hue] of [[52,'teal'],[208,'amber']])paintWindow(g,x,top,13,19,42,hue);
    for(const x of [6,254])paintWindow(g,x,top,13,15,38,'violet');
    for(const [x,y,k] of [[82,102,0],[178,102,0]]){const p=pillar(46,k);g.drawImage(p,x-11,y-40);}
    // Carved circle under the glowing one.
    g.save();g.translate(SEAL.x,SEAL.y);g.scale(1,.5);g.globalAlpha=.8;g.drawImage(sigil('#17142a'),-SEAL.r,-SEAL.r+3,SEAL.r*2,SEAL.r*2);g.globalAlpha=.35;g.drawImage(sigil('#8f88b4'),-SEAL.r,-SEAL.r,SEAL.r*2,SEAL.r*2);g.restore();
    const tree=deadTree();g.drawImage(tree,-15,120);g.save();g.scale(-1,1);g.drawImage(tree,-273,262);g.restore();
    [[14,204,0],[30,226,1],[9,262,2],[24,318,0],[12,352,1],[246,150,1],[232,178,2],[250,214,0],[234,332,0],[250,372,1],[40,140,2]].forEach(([x,y,k],i)=>g.drawImage(tomb(k,i),x-11,y-22));
    balustrade(g,LINE-2);
    return c;
  }
  const FIRES=[[10,238,'teal'],[251,186,'teal'],[22,372,'teal'],[238,300,'teal'],[82,60,'gold'],[178,60,'gold'],[55,LINE-15,'gold'],[205,LINE-15,'gold'],[5,LINE-15,'gold'],[255,LINE-15,'gold']];
  const FLAME={gold:['#fff8d8','#ffd87a','#ff9a3a','#c8401e','#4a1424'],teal:['#eafffb','#8ff4ea','#2cc0c4','#14607a','#0c2440'],red:['#fff0d0','#ffb060','#ff5a2a','#b01e24','#3a0c1c']};
  function flame(g,x,y,time,seed,size=1,kind='gold'){
    for(let i=0;i<18;i++){
      const life=(time*1.5+hash(i,seed,101))%1,sway=Math.sin(time*6+i*2+seed)*life*2.6,px=x+(hash(i,seed,102)-.5)*8*size*(1-life*.8)+sway*size,py=y-life*17*size,w=Math.max(1,Math.round((1-life)*3.8*size));
      g.fillStyle=FLAME[kind][Math.min(4,Math.floor(life*4.6+hash(i,seed,103)*.8))];g.fillRect(Math.round(px-w/2),Math.round(py-w/2),w,w);
    }
  }
  const glows=new Map();
  function glow(color){
    let c=glows.get(color);
    if(!c){
      c=canvas(64,64);const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);
      r.addColorStop(0,color);r.addColorStop(.3,color+'8c');r.addColorStop(.65,color+'26');r.addColorStop(1,color+'00');g.fillStyle=r;g.fillRect(0,0,64,64);glows.set(color,c);
    }
    return c;
  }
  // Black sun with a burning rim: the gate the enemies come through.
  function blackSun(g,x,y,r,time,colors){
    g.save();g.globalCompositeOperation='lighter';g.globalAlpha=.75;g.drawImage(glow(colors[2]),x-r*3,y-r*3,r*6,r*6);g.globalAlpha=1;g.restore();
    const n=Math.round(r*9);
    for(let i=0;i<n;i++){
      const a=i/n*TAU,wave=noise(Math.cos(a)*3+9,Math.sin(a)*3+time*1.6,111)*r*.42;
      for(let k=0;k<wave+2;k++){g.fillStyle=colors[Math.min(3,Math.floor(k/(wave+2)*4))];g.globalAlpha=1-k/(wave+3)*.8;g.fillRect(Math.round(x+Math.cos(a)*(r+k)),Math.round(y+Math.sin(a)*(r+k)),1,1);}
    }
    g.globalAlpha=1;for(let j=-r;j<=r;j++){const w=Math.round(Math.sqrt(r*r-j*j));g.fillStyle=j<-r*.4?'#0b0918':'#050409';g.fillRect(Math.round(x-w),Math.round(y+j),w*2,1);}
  }

  // ── Lobby backdrop ── The same ruin seen at dusk, under a swollen sun.
  let lobbyBase=null;
  function lobby(g,time){
    const w=W,h=510,top=x=>262+fold(x)*1.1,bottom=x=>452-fold(x)*.7;
    if(!lobbyBase){
      lobbyBase=canvas(w,h);const b=lobbyBase.getContext('2d');
      paintVoid(b,w,h,['#0b0610','#150a18','#220e20']);
      const sun=new Pixel.Art(112,112);
      sun.paint(1,1,111,111,['#7a1c1c','#a82a20','#d8481e','#f47a24','#ffa838','#ffd070'],(x,y)=>{const u=(x-56)/54,v=(y-56)/54;return u*u+v*v>1?null:.95-(v+1)*.9+(noise(x/16,y/4,121)-.5)*.75;},false);
      b.save();b.globalCompositeOperation='lighter';b.globalAlpha=.8;b.drawImage(glow('#d8381e'),-10,20,280,280);b.restore();b.drawImage(sun.canvas(null),73,104);
      paintUnderside(b,w,bottom);paintFloor(b,w,top,bottom,{stone:WARM,seed:130});paintWalls(b,w,top,84,{stone:['#1c0f1a','#301a26','#462634','#603444','#85505a'],seed:140});
      for(const [x,hue] of [[52,'red'],[104,'amber'],[156,'amber'],[208,'red']])paintWindow(b,x,top,17,22,52,hue);
      b.save();b.globalCompositeOperation='lighter';
      b.globalAlpha=.8;b.drawImage(shaft('red',{x:50,y:292,w:22,bend:14},{x:62,y:420,w:54},128),0,0);b.drawImage(shaft('red',{x:210,y:292,w:22,bend:-14},{x:198,y:420,w:54},128),0,0);
      b.translate(130,356);b.scale(1,.5);b.globalAlpha=.55;b.drawImage(sigil('#ff8a3a'),-62,-62,124,124);b.restore();
      for(const [x,y] of [[24,318],[236,318]]){const p=pillar(74,x<100);b.drawImage(p,x-11,y-70);}
      const lamp=candles();for(const [x,y] of [[70,340],[190,340],[34,392],[226,392]])b.drawImage(lamp,x-10,y-14);
      const shade=b.createLinearGradient(0,380,0,h);shade.addColorStop(0,'#08040c00');shade.addColorStop(1,'#08040cdd');b.fillStyle=shade;b.fillRect(0,380,w,h-380);
    }
    g.globalAlpha=1;g.globalCompositeOperation='source-over';g.imageSmoothingEnabled=false;g.drawImage(lobbyBase,0,0);
    const hero=Pixel.sprite('watcher',0,1.5),wisp=Pixel.sprite('wisp',Math.sin(time*.8)>.9?1:0,1),bob=Math.sin(time*2)>0?1:0;
    g.fillStyle='#07040a';g.globalAlpha=.5;g.beginPath();g.ellipse(130,361,24,7,0,0,TAU);g.fill();g.globalAlpha=1;
    g.globalCompositeOperation='lighter';g.globalAlpha=.55+.06*Math.sin(time*7);g.drawImage(glow('#ff9a3a'),75,268,120,120);
    g.globalAlpha=1;g.globalCompositeOperation='source-over';
    g.drawImage(hero,130-Math.round(hero.width/2),364-hero.height+bob,hero.width,hero.height-bob);g.drawImage(wisp,166,300+Math.round(Math.sin(time*1.8)*4));
    for(const [x,y] of [[70,340],[190,340],[34,392],[226,392]])for(const [dx,dy] of [[-5,-8],[0,-12],[5,-9]])flame(g,x+dx-1,y+dy,time,x+dx,.32);
    g.globalCompositeOperation='lighter';
    for(const [x,y] of [[70,330],[190,330],[34,382],[226,382]]){g.globalAlpha=.34+.06*Math.sin(time*8+x);g.drawImage(glow('#ff8a2a'),x-34,y-34,68,68);}
    for(let i=0;i<44;i++){
      const life=(time*(.03+hash(i,5,85)*.05)+hash(i,4,85))%1;g.globalAlpha=Math.sin(life*Math.PI)*.85;g.fillStyle=i%3?'#ff9a4a':'#ffe0a0';g.fillRect(Math.round(hash(i,6,85)*w+Math.sin(time*.7+i)*8),Math.round(470-life*380),1,1);
    }
    g.globalAlpha=1;g.globalCompositeOperation='source-over';
  }

  return {PX,W,H,SEAL,LINE,FLOOR_TOP,FIRES,canvas,hash,noise,fold,battlefield,shaft,sigil,rune,galaxy,candles,flame,glow,blackSun,lobby};
})();
