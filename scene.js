'use strict';

// Pixel scenery shared by the battlefield and the lobby. One art pixel covers PX logical pixels.
const Scene=(()=>{
  const PX=1.5,W=260,H=436,TAU=Math.PI*2;
  const FLOOR=['#33405f','#435175','#52628a','#64769f','#7c8fb6'],GAP='#1d2440',MOSS=['#2f5a48','#447a4c','#68a257'];
  const SEAL={x:130,y:Math.round((GRID.y+GRID.cell*4)/PX),r:72};
  const WALL_TOP=Math.round(WALL_Y/PX)-2;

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
  // Vector shapes are drawn once and then hardened, so curves keep crisp pixel edges.
  function harden(c,cut=110){
    const g=c.getContext('2d'),image=g.getImageData(0,0,c.width,c.height),d=image.data;
    for(let i=3;i<d.length;i+=4)d[i]=d[i]>cut?255:0;
    g.putImageData(image,0,0);return c;
  }

  function paintSlabs(g,y0,y1,seed=1){
    const unit=12,cols=Math.ceil(W/unit),rows=Math.ceil((y1-y0)/unit),used=new Set();
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      if(used.has(i+','+j))continue;
      const r=hash(i,j,seed);let w=r<.4?2:1,h=r>.22&&r<.62?2:1;
      if(used.has((i+1)+','+j))w=1;
      for(let a=0;a<w;a++)for(let b=0;b<h;b++)used.add((i+a)+','+(j+b));
      const x=i*unit,y=y0+j*unit,sw=w*unit,sh=h*unit,shade=1+Math.floor(hash(i,j,seed+1)*2.4);
      for(let py=0;py<sh;py++)for(let px=0;px<sw;px++){
        const gx=x+px,gy=y+py;if(gx>=W||gy>=y1)continue;
        const grain=noise(gx/5,gy/4,seed+2)*1.5+hash(gx,gy,seed+3)*.55-1;
        let level=shade+Math.round(grain);
        if(px===0||py===0)level++;if(px===sw-2||py===sh-2)level--;
        let color=px===sw-1||py===sh-1?GAP:FLOOR[Math.max(0,Math.min(4,level))];
        const moss=noise(gx/26,gy/26,seed+7)+(Math.abs(gx-W/2)/W)*.55,rim=px<2||py<2||px>sw-4||py>sh-4;
        if(moss+(rim?.13:0)+hash(gx,gy,seed+9)*.13>.98)color=MOSS[Math.min(2,Math.floor(hash(gx,gy,seed+8)*1.7+(py<sh/2?.9:0)))];
        g.fillStyle=color;g.fillRect(gx,gy,1,1);
      }
      if(hash(i,j,seed+4)<.17){
        let cx=x+3+hash(i,j,seed+5)*(sw-6),cy=y+1;
        for(let k=0;k<sh*1.1&&cy<y+sh-1;k++){g.fillStyle=GAP;g.fillRect(Math.round(cx),Math.round(cy),1,1);cx+=hash(i+k,j,seed+6)*2.4-1.2;cy+=.9;}
      }
    }
  }

  // Bagua seal carved into the courtyard.
  function sealArt(color,radius=SEAL.r){
    const size=radius*2+4,c=canvas(size,size),g=c.getContext('2d'),m=size/2;
    g.translate(m,m);g.strokeStyle=g.fillStyle=color;
    for(const [r,w] of [[radius,1.6],[radius-4,.9],[radius*.62,1.2],[radius*.32,1.3]]){g.lineWidth=w;g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();}
    const trigrams=[7,3,5,1,0,4,2,6];
    trigrams.forEach((bits,i)=>{
      g.save();g.rotate(i*TAU/8);
      for(let k=0;k<3;k++){
        const y=-radius*.88+k*5;
        if(bits>>k&1)g.fillRect(-8,y,16,2.4);else{g.fillRect(-8,y,6.4,2.4);g.fillRect(1.6,y,6.4,2.4);}
      }
      g.restore();g.save();g.rotate((i+.5)*TAU/8);g.fillRect(-.6,-radius*.6,1.2,radius*.24);g.beginPath();g.arc(0,-radius*.8,1.8,0,TAU);g.fill();g.restore();
    });
    const r=radius*.29;
    g.beginPath();g.arc(0,0,r,-Math.PI/2,Math.PI/2);g.arc(0,r/2,r/2,Math.PI/2,-Math.PI/2,true);g.arc(0,-r/2,r/2,Math.PI/2,-Math.PI/2);g.fill();
    g.beginPath();g.arc(0,r/2,r*.15,0,TAU);g.fill();
    g.globalCompositeOperation='destination-out';g.beginPath();g.arc(0,-r/2,r*.15,0,TAU);g.fill();
    return harden(c);
  }

  function brazier(){
    const a=new Pixel.Art(20,24);
    a.limb(5,15,1.4,3.5,22,1.2,'gold').limb(15,15,1.4,16.5,22,1.2,'gold').limb(10,16,1.4,10,22.6,1.2,'gold');
    a.ell(10,12.5,8,5.5,'gold').ell(10,8.6,8,2.6,['#3a1a10','#8a3a14']).ell(2.4,6.6,1.6,2.4,'gold').ell(17.6,6.6,1.6,2.4,'gold');
    a.dot(6,13,'#6b3a12',2,1.4).dot(9,14,'#6b3a12',2,1.4).dot(12,13,'#6b3a12',2,1.4);
    return a.canvas();
  }
  function bush(seed){
    const a=new Pixel.Art(34,24);
    for(let i=0;i<7;i++)a.ell(8+hash(i,1,seed)*18,18-hash(i,2,seed)*9,4+hash(i,3,seed)*3.4,3.4+hash(i,4,seed)*2.6,['#17362e','#2c5c40','#4b8a4c','#86bf62'],i%2===0);
    return a.canvas();
  }
  function lion(){
    const a=new Pixel.Art(30,34);
    a.poly([3,27,27,27,29,33,1,33],'stone').ell(15,21,8,7.4,'stone').limb(10,22,2.6,9,27,2.6,'stone').limb(20,22,2.6,21,27,2.6,'stone');
    for(const [x,y] of [[6,8],[24,8],[5,13],[25,13],[8,17],[22,17],[15,4],[10,5],[20,5]])a.ell(x,y,3.4,3.4,'stone');
    a.ell(15,11.5,8,7.4,'stone').ell(15,15,4.8,3,'stone').dot(10.4,10,'#1d2440',2,2).dot(17.6,10,'#1d2440',2,2).dot(13.6,13,'#1d2440',2.8,1).dot(12,16.4,'#1d2440',6,1);
    return a.canvas();
  }
  function lantern(){
    const a=new Pixel.Art(14,24);
    a.limb(7,0,.5,7,5,.5,'wood').ell(7,11,6,6,'red').dot(3.5,5,'#f0b52e',7,1.4).dot(3.5,16,'#f0b52e',7,1.4).dot(6,18,'#d8352f',2,5).dot(4,7,'#ff7a4d',1,8).dot(9,7,'#94182a',1,8);
    return a.canvas();
  }
  // Curled-eave gate roof, reused in the lobby.
  function roof(g,x,y,w,h){
    const a=new Pixel.Art(w,h);
    a.poly([w*.16,2,w*.84,2,w*.9,h*.62,w-1,h*.38,w-5,h*.86,5,h*.86,1,h*.38,w*.1,h*.62],['#101f38','#1d3c56','#2f6272','#58988e']);
    for(let i=0;i<w;i+=5)for(let j=4;j<h*.8;j++)if(a.get(i,j))a.put(i,j,'#14283f');
    a.limb(w*.15,2,1.6,w*.85,2,1.6,'gold').limb(6,h*.86,1.3,w-6,h*.86,1.3,'red');
    a.ell(w*.15,2,2.4,2.4,'gold').ell(w*.85,2,2.4,2.4,'gold');
    g.drawImage(a.canvas(),x,y);
  }

  function rampart(g,top){
    const brick=['#2b334f','#3b4668','#4b587e','#5f6e96'];
    g.fillStyle='#0f1326';g.fillRect(0,top-1,W,H-top+1);
    // Parapet facing the enemy, walkway, then the inner face with a lacquered rail.
    for(let y=top+9;y<top+27;y++)for(let x=0;x<W;x++){
      const row=Math.floor((y-top-9)/6),shift=row%2*9,edge=(y-top-9)%6===5||(x+shift)%18===17;
      g.fillStyle=edge?'#6d5a4e':['#8c7663','#9c8670','#ae987e'][Math.min(2,Math.floor(noise(x/6,y/5,31)*3))];g.fillRect(x,y,1,1);
    }
    for(let x=-4;x<W;x+=20){
      for(let y=0;y<13;y++)for(let i=0;i<15;i++){
        if(x+i<0||x+i>=W)continue;
        g.fillStyle=y===0?'#93a4c8':i===0?brick[3]:i===14||y===12?'#1a2038':brick[1+Math.min(2,Math.floor(noise((x+i)/4,y/3,33)*2.4))];g.fillRect(x+i,top-2+y,1,1);
      }
    }
    g.fillStyle='#1a2038';g.fillRect(0,top+11,W,2);
    for(let x=0;x<W;x++)for(let y=0;y<4;y++){g.fillStyle=['#ff7a4d','#d8352f','#94182a','#4c0d1e'][y];g.fillRect(x,top+28+y,1,1);}
    for(let x=6;x<W;x+=14){g.fillStyle='#6b3a12';g.fillRect(x-1,top+27,5,6);g.fillStyle='#f0b52e';g.fillRect(x,top+28,3,4);g.fillStyle='#fff0a0';g.fillRect(x,top+28,1,1);}
    for(let y=top+33;y<H;y++)for(let x=0;x<W;x++){
      const row=Math.floor((y-top-33)/6),edge=(y-top-33)%6===5||(x+row%2*8)%16===15;
      g.fillStyle=edge?'#141a30':brick[Math.min(2,Math.floor(noise(x/5,y/4,35)*3))];g.fillRect(x,y,1,1);
    }
  }

  // Everything that never moves is painted into one image when a battle starts.
  function battlefield(){
    const c=canvas(W,H),g=c.getContext('2d'),horizon=Math.round(GRID.y/PX)-6;
    paintSlabs(g,horizon,WALL_TOP,4);
    const carved=sealArt('#1f2947'),lit=sealArt('#8598bf');
    g.globalAlpha=.75;g.drawImage(carved,SEAL.x-carved.width/2,SEAL.y-carved.height/2+1);
    g.globalAlpha=.5;g.drawImage(lit,SEAL.x-lit.width/2,SEAL.y-lit.height/2);g.globalAlpha=1;
    // Mountain gate the demons come through.
    g.fillStyle='#0b0c1c';g.fillRect(0,0,W,horizon);
    for(let x=0;x<W;x++){
      const ridge=horizon-10-noise(x/22,1,51)*26-Math.abs(x-W/2)*.16;
      for(let y=Math.round(ridge);y<horizon;y++){g.fillStyle=y<ridge+2?'#33345c':['#191a35','#20213f','#282a4d'][Math.floor(noise(x/6,y/5,52)*2.9)];g.fillRect(x,y,1,1);}
    }
    for(const x of [82,172]){
      for(let i=0;i<7;i++){g.fillStyle=['#ff7a4d','#d8352f','#b4242c','#94182a','#94182a','#6a1222','#4c0d1e'][i];g.fillRect(x+i,54,1,horizon-52);}
      g.fillStyle='#5b6786';g.fillRect(x-2,horizon-4,11,6);g.fillStyle='#8793ae';g.fillRect(x-2,horizon-4,11,1);
    }
    g.fillStyle='#07060f';g.fillRect(89,62,83,horizon-62);roof(g,66,44,128,26);
    for(const [x,y,k] of [[-9,128,1],[244,176,2],[-12,232,3],[240,268,4],[-10,340,5],[242,346,6],[-14,98,7],[238,104,8]])g.drawImage(bush(k),x,y);
    const guard=lion();g.drawImage(guard,20,horizon-12);g.drawImage(guard,210,horizon-12);
    rampart(g,WALL_TOP);
    return c;
  }
  const BRAZIERS=[[11,158],[249,206],[11,300],[249,318]];
  const LANTERNS=[[24,WALL_TOP+25],[236,WALL_TOP+25]];

  // ── Moving scenery ──
  const FLAME=['#fff3b0','#ffd23e','#ff8a2a','#d8352f','#7a1a2c'];
  function flame(g,x,y,time,seed,size=1){
    for(let i=0;i<20;i++){
      const life=(time*1.7+hash(i,seed,71))%1,sway=Math.sin(time*7+i*2+seed)*life*3;
      const px=x+(hash(i,seed,72)-.5)*11*size*(1-life*.75)+sway*size,py=y-life*17*size,w=Math.max(1,Math.round((1-life)*4.4*size));
      g.fillStyle=FLAME[Math.min(4,Math.floor(life*4.6+hash(i,seed,73)*.8))];g.fillRect(Math.round(px-w/2),Math.round(py-w/2),w,w);
    }
  }
  const glows=new Map();
  function glow(color){
    let c=glows.get(color);
    if(!c){
      c=canvas(64,64);const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);
      r.addColorStop(0,color);r.addColorStop(.35,color+'88');r.addColorStop(.7,color+'22');r.addColorStop(1,color+'00');
      g.fillStyle=r;g.fillRect(0,0,64,64);glows.set(color,c);
    }
    return c;
  }

  // ── Lobby backdrop ──
  let lobbyBase=null;
  function lobby(g,time){
    const w=W,h=510;
    if(!lobbyBase){
      lobbyBase=canvas(w,h);const b=lobbyBase.getContext('2d');
      const sky=['#0d1030','#141845','#1f2260','#352c78','#55388a','#7d4a92','#ad6290'];
      for(let y=0;y<330;y++)for(let x=0;x<w;x++){
        const v=y/330*6.4+((x+y)&1?.22:-.22);b.fillStyle=sky[Math.max(0,Math.min(6,Math.floor(v)))];b.fillRect(x,y,1,1);
      }
      for(let i=0;i<90;i++){b.fillStyle=i%5?'#8f97d8':'#fff3d0';b.fillRect(Math.floor(hash(i,1,81)*w),Math.floor(hash(i,2,81)*190),1,1);}
      const moon=new Pixel.Art(94,94);moon.ell(47,47,45,45,['#d8a85a','#f2cf84','#ffe9b0','#fff7d8']).ell(32,34,9,7,['#e2ba6c'],false).ell(60,58,12,9,['#e2ba6c'],false).ell(56,26,5,4,['#e2ba6c'],false);
      b.drawImage(moon.canvas(null),83,104);
      for(const [base,amp,scale,seed,dark,light] of [[226,72,34,91,'#3a2f6c','#5a4690'],[262,56,24,92,'#262653','#3f3b78'],[292,34,17,93,'#171a3c','#2c3260']]){
        for(let x=0;x<w;x++){
          const top=Math.round(base-noise(x/scale,1,seed)*amp-noise(x/6,2,seed)*7);
          for(let y=top;y<h;y++){b.fillStyle=y<top+2+noise(x/3,y/9,seed)*7?light:dark;b.fillRect(x,y,1,1);}
        }
      }
      // Temple on the far ridge.
      roof(b,14,180,58,16);roof(b,8,196,70,18);b.fillStyle='#94182a';b.fillRect(22,212,42,22);b.fillStyle='#ffce6a';for(const x of [27,36,45,54])b.fillRect(x,218,5,9);
      for(let y=233;y<252;y++)for(let x=16-(y-233);x<70+(y-233);x++){b.fillStyle=y<235?'#5a5788':'#262653';b.fillRect(x,y,1,1);}
      paintSlabs(b,302,h,14);
      const seal=sealArt('#8598bf',58);b.globalAlpha=.55;b.drawImage(seal,130-seal.width/2,322,seal.width,seal.height*.5);b.globalAlpha=1;
      for(let x=0;x<w;x++){b.fillStyle='#93a4c8';b.fillRect(x,300,1,1);b.fillStyle='#10142a';b.fillRect(x,301,1,2);}
      const guard=lion();b.drawImage(guard,6,284);b.drawImage(guard,222,284);
      for(const [x,y,k] of [[-10,350,3],[238,342,4],[230,392,6],[-6,410,2]])b.drawImage(bush(k),x,y);
    }
    g.imageSmoothingEnabled=false;g.drawImage(lobbyBase,0,0);
    for(let i=0;i<4;i++){
      const x=((time*(3+i)+i*97)%(w+120))-90,y=206+i*20;g.globalAlpha=.16;g.fillStyle='#d9c8ff';
      for(let k=0;k<5;k++)g.fillRect(Math.round(x+k*13),y-k%3*3,34,4+k%2*3);
    }
    g.globalAlpha=1;
    const pot=brazier();
    for(const x of [52,208]){g.drawImage(pot,x-11,312);flame(g,x,320,time,x,1);}
    const bob=Math.round(Math.sin(time*2.2)*1.2),hero=Pixel.sprite('hero',0,2),pet=Pixel.sprite('dragon',Math.sin(time*.9)>.93?1:0,1.6);
    g.fillStyle='#0a0c1e';g.globalAlpha=.45;g.beginPath();g.ellipse(130,356,40,8,0,0,TAU);g.fill();g.beginPath();g.ellipse(190,364,17,4,0,0,TAU);g.fill();g.globalAlpha=1;
    g.drawImage(hero,130-hero.width/2,358-hero.height+bob,hero.width,hero.height-bob);
    g.drawImage(pet,190-pet.width/2,366-pet.height+Math.round(Math.sin(time*3)*1.5));
    g.globalCompositeOperation='lighter';
    for(const x of [52,208]){g.globalAlpha=.5+.08*Math.sin(time*9+x);g.drawImage(glow('#ff8a2a'),x-46,268,92,92);}
    for(let i=0;i<16;i++){
      const life=(time*.11+hash(i,5,85))%1;g.globalAlpha=Math.sin(life*Math.PI)*.9;g.fillStyle='#ffce6a';
      g.fillRect(Math.round(hash(i,6,85)*w+Math.sin(time+i)*6),Math.round(380-life*200),1,1);
    }
    g.globalAlpha=1;g.globalCompositeOperation='source-over';
  }

  return {PX,W,H,SEAL,WALL_TOP,BRAZIERS,LANTERNS,canvas,hash,noise,battlefield,sealArt,brazier,lantern,flame,glow,lobby};
})();
