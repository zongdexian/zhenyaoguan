'use strict';

// Pixel painter and every sprite in the game. Shapes are sampled per pixel from a colour ramp (dark to light),
// so the same drawing code yields a small battle sprite or a larger portrait by changing the scale.
const Pixel=(()=>{
  const INK='#120f22';
  const RAMP={
    fur:['#4a2418','#8a4a1e','#c47a2c','#eeb04e'],
    skin:['#b8694a','#e79c6c','#ffc995','#ffe2b8'],
    gold:['#6b3a12','#b8751c','#f0b52e','#fff0a0'],
    red:['#4c0d1e','#94182a','#d8352f','#ff7a4d'],
    steel:['#2c3450','#5c6c92','#9fb2d0','#e8f2ff'],
    jade:['#0d4048','#1c7f78','#3fc9a2','#b8ffdc'],
    ice:['#1d3f86','#3b82d6','#7cd0ff','#e8fbff'],
    white:['#7d86b0','#bcc6e2','#eef3ff','#ffffff'],
    stone:['#262d46','#424d6c','#64708f','#929eb8'],
    wood:['#2e1a18','#5c3322','#8f5a32','#c58c4e'],
    green:['#1c3a24','#3a6d32','#6aa344','#a9d866'],
    bone:['#5a5468','#a29a9c','#dcd4c0','#fffbe8'],
    bull:['#2a1a30','#5c3648','#93584f','#c88b6c'],
    bear:['#12132a','#262845','#414469','#6f74a0'],
    dark:['#15142a','#262442','#3b3960','#5a5788'],
    pink:['#7a2450','#c04a7c','#f28cae','#ffd0dc'],
    paper:['#a8742a','#d9a63c','#f7d566','#fff2a8'],
    tiger:['#7a3410','#c4641a','#f29a34','#ffd070'],
  };

  class Art{
    constructor(w,h,scale=1){
      this.scale=scale;this.w=Math.ceil(w*scale);this.h=Math.ceil(h*scale);
      this.pixels=new Array(this.w*this.h).fill(null);
    }
    get(x,y){return x<0||y<0||x>=this.w||y>=this.h?null:this.pixels[y*this.w+x];}
    put(x,y,color){if(x>=0&&y>=0&&x<this.w&&y<this.h)this.pixels[y*this.w+x]=color;}
    // sample(x,y) returns null outside the shape, otherwise brightness from -1 to 1.
    paint(x0,y0,x1,y1,ramp,sample,edge=true){
      const s=this.scale,colors=Array.isArray(ramp)?ramp:RAMP[ramp]||[ramp];
      const left=Math.max(0,Math.floor(x0*s)-1),right=Math.min(this.w-1,Math.ceil(x1*s)+1);
      const top=Math.max(0,Math.floor(y0*s)-1),bottom=Math.min(this.h-1,Math.ceil(y1*s)+1);
      const width=right-left+1,mask=new Array(Math.max(0,width*(bottom-top+1))).fill(null);
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)mask[(y-top)*width+x-left]=sample((x+.5)/s,(y+.5)/s);
      const inside=(x,y)=>x>=left&&x<=right&&y>=top&&y<=bottom&&mask[(y-top)*width+x-left]!==null;
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
        const v=mask[(y-top)*width+x-left];
        if(v===null){
          if(edge&&this.get(x,y)&&(inside(x-1,y)||inside(x+1,y)||inside(x,y-1)||inside(x,y+1)))this.put(x,y,darken(this.get(x,y),.5));
          continue;
        }
        const level=(v*.5+.5)*colors.length+((x+y)&1?.14:-.14);
        this.put(x,y,colors[Math.max(0,Math.min(colors.length-1,Math.floor(level)))]);
      }
      return this;
    }
    ell(cx,cy,rx,ry,ramp,edge){
      return this.paint(cx-rx,cy-ry,cx+rx,cy+ry,ramp,(x,y)=>{
        const u=(x-cx)/rx,v=(y-cy)/ry;return u*u+v*v>1?null:-(u*.55+v*.85);
      },edge);
    }
    limb(x0,y0,r0,x1,y1,r1,ramp,edge){
      const dx=x1-x0,dy=y1-y0,length=dx*dx+dy*dy||1,r=Math.max(r0,r1);
      return this.paint(Math.min(x0,x1)-r,Math.min(y0,y1)-r,Math.max(x0,x1)+r,Math.max(y0,y1)+r,ramp,(x,y)=>{
        const t=Math.max(0,Math.min(1,((x-x0)*dx+(y-y0)*dy)/length)),u=x-x0-dx*t,v=y-y0-dy*t,radius=r0+(r1-r0)*t;
        return u*u+v*v>radius*radius?null:-(u*.55+v*.85)/radius;
      },edge);
    }
    curve(points,r0,r1,ramp,edge){
      const [ax,ay,bx,by,cx,cy]=points,n=14;let px=ax,py=ay;
      for(let i=1;i<=n;i++){
        const t=i/n,x=(1-t)*(1-t)*ax+2*(1-t)*t*bx+t*t*cx,y=(1-t)*(1-t)*ay+2*(1-t)*t*by+t*t*cy;
        this.limb(px,py,r0+(r1-r0)*(i-1)/n,x,y,r0+(r1-r0)*t,ramp,edge&&i===1);px=x;py=y;
      }
      return this;
    }
    poly(points,ramp,edge){
      const xs=points.filter((_,i)=>i%2===0),ys=points.filter((_,i)=>i%2===1);
      const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),n=xs.length;
      return this.paint(x0,y0,x1,y1,ramp,(x,y)=>{
        let hit=false;
        for(let i=0,j=n-1;i<n;j=i++)if((ys[i]>y)!==(ys[j]>y)&&x<(xs[j]-xs[i])*(y-ys[i])/(ys[j]-ys[i])+xs[i])hit=!hit;
        return hit?.75-1.5*((x-x0)/(x1-x0||1)*.35+(y-y0)/(y1-y0||1)*.65):null;
      },edge);
    }
    dot(x,y,color,w=1,h=1){
      const s=this.scale;
      for(let j=Math.round(y*s);j<Math.round((y+h)*s);j++)for(let i=Math.round(x*s);i<Math.round((x+w)*s);i++)this.put(i,j,color);
      return this;
    }
    canvas(outline=INK){
      const c=document.createElement('canvas');c.width=this.w+2;c.height=this.h+2;
      const g=c.getContext('2d');
      for(let y=-1;y<=this.h;y++)for(let x=-1;x<=this.w;x++){
        let color=this.get(x,y);
        if(!color&&outline&&(this.get(x-1,y)||this.get(x+1,y)||this.get(x,y-1)||this.get(x,y+1)))color=outline;
        if(color){g.fillStyle=color;g.fillRect(x+1,y+1,1,1);}
      }
      return c;
    }
  }
  function darken(color,k){
    const n=parseInt(color.slice(1),16);
    return '#'+[n>>16,n>>8&255,n&255].map(v=>Math.round(v*k).toString(16).padStart(2,'0')).join('');
  }

  // ── Characters ── The pose moves limbs; the renderer adds bobbing and lunges.
  function eyes(a,x0,x1,y,iris,size=1){
    for(const x of [x0,x1])a.ell(x,y,1.7*size,2.1*size,['#ffffff'],false).dot(x-.6*size,y-1*size,iris,1.4*size,2.4*size).dot(x-.3*size,y-.6*size,'#1a0d18',1*size,1.5*size);
  }
  const DRAW={
    hero:{w:52,h:56,draw(a,pose){
      const swing=pose===1;
      a.curve([23,11,12,-4,3,12],1.1,.7,'red').curve([29,11,40,-4,49,12],1.1,.7,'red');
      a.ell(3.5,12,1.4,2.6,'gold').ell(48.5,12,1.4,2.6,'gold');
      a.poly([17,31,35,31,42,50,34,48,29,52,22,49,16,52,10,49],'red');
      a.curve([33,46,45,50,44,38],1.5,1.1,'fur');
      a.limb(22,45,2.6,21,51,2.3,'dark').limb(30,45,2.6,31,51,2.3,'dark');
      a.ell(20.5,52.5,3.4,2,'gold').ell(31.5,52.5,3.4,2,'gold');
      a.ell(26,38,7.6,8,'gold');
      a.poly([18.5,41,33.5,41,36,48,30,46.5,26,49.5,22,46.5,16,48],'tiger');
      for(const x of [20,24,28.5,32])a.dot(x,43,'#4a1d10',1,2.6);
      a.ell(26,41,7.4,1.3,'red',false).dot(25,40,'#fff0a0',2,2);
      a.dot(22,35,'#b8751c',8,.9).dot(23,37.4,'#b8751c',6,.9);
      if(swing){
        a.limb(33,34,2.6,40,27,2.2,'red').limb(9,25,1.1,48,20,1.1,'red');
        a.limb(9,25,1.7,14,24.3,1.7,'gold').limb(43,20.7,1.7,48,20,1.7,'gold').ell(40.5,23,2.4,2.4,'fur');
        a.limb(19,34,2.6,13.5,28,2.2,'red').ell(13.5,25.5,2.4,2.4,'fur');
      }else{
        a.limb(33,34,2.6,39,38,2.2,'red');
        a.limb(42,12,1.1,40,53,1.1,'red').limb(42.1,11,1.7,41.8,17,1.7,'gold').limb(40.3,48,1.7,40,54,1.7,'gold').ell(40.7,37.5,2.4,2.4,'fur');
        a.limb(19,34,2.6,14,40,2.2,'red').ell(14.5,41.5,2.3,2.3,'fur');
      }
      a.ell(26,31.5,8.5,2.8,'red').ell(18.5,33,3.4,2.6,'gold').ell(33.5,33,3.4,2.6,'gold');
      a.ell(14.8,21.5,3.4,3.8,'fur').ell(37.2,21.5,3.4,3.8,'fur').ell(14.8,21.8,1.7,2.2,['#e79c6c'],false).ell(37.2,21.8,1.7,2.2,['#e79c6c'],false);
      a.ell(26,20,11,10,'fur');
      a.poly([15.5,24,13,29,19,27.5],'fur',false).poly([36.5,24,39,29,33,27.5],'fur',false);
      a.ell(21.8,20.5,5,5,'skin',false).ell(30.2,20.5,5,5,'skin',false).ell(26,24.8,6.6,4.4,'skin',false);
      eyes(a,21.8,30.2,21,'#e8941a',1.1);
      a.limb(18.5,17.6,.55,23.8,18.8,.55,['#4a2418'],false).limb(33.5,17.6,.55,28.2,18.8,.55,['#4a2418'],false);
      a.dot(25.2,24,'#b8694a',.8,.8).dot(26.6,24,'#b8694a',.8,.8).curve([22.6,26.2,26,28.4,29.6,25.8],.5,.5,['#8c3a34'],false);
      a.curve([15.6,17.5,26,10.5,36.4,17.5],1.2,1.2,'gold').ell(26,13.6,2,2,'red');
      a.poly([20.5,12.5,18,6.5,23.3,9,26,3,28.7,9,34,6.5,31.5,12.5],'gold').ell(26,9.6,1.3,1.6,'jade',false);
    }},
    dragon:{w:28,h:30,draw(a,pose){
      a.curve([15,24,28,29,23,17],3,1,'white').ell(22.6,15.5,2.2,2.2,'jade');
      a.ell(13,22.5,5.8,5.4,'white').ell(12.4,23.6,3.4,3.8,'jade',false);
      a.limb(9,27,1.6,8.5,28.5,1.6,'white').limb(16,27,1.6,16.5,28.5,1.6,'white');
      a.curve([8,7,4,3,6,0],1.1,.5,'gold').curve([17,7,21,3,19,0],1.1,.5,'gold');
      a.ell(4.4,11,2.6,2,'jade').ell(20.6,11,2.6,2,'jade');
      a.ell(12.5,11.5,7.4,6.4,'white').ell(12.5,15.6,5.2,3.4,'white',false);
      a.poly([9,6.5,12.5,2.5,16,6.5],'jade',false);
      eyes(a,9.3,15.7,11.2,'#25b18e',.95);
      if(pose===1)a.ell(12.5,16.8,2.4,1.9,['#b0283c'],false);else a.dot(10.8,15,'#7d86b0').dot(13.8,15,'#7d86b0');
      a.curve([6.5,15.5,2,17,1.5,21],.6,.4,'gold',false).curve([18.5,15.5,23,17,23.5,20],.6,.4,'gold',false);
    }},
    archer:{w:36,h:36,draw(a,pose){
      a.curve([18,6,25,-3,30,6],1.7,.8,'red');
      a.poly([11,22,25,22,28,34,8,34],'red');
      a.ell(18,27,6.4,7,'steel').dot(17,23,'#f0b52e',2,9).dot(13,28,'#b8751c',10,1.2);
      a.ell(11.5,23,3.2,2.6,'gold').ell(24.5,23,3.2,2.6,'gold');
      a.ell(18,14,8,7.4,'skin');
      a.paint(9,3,27,13,'steel',(x,y)=>{const u=(x-18)/8.8,v=(y-12.6)/8.6;return y<12.4&&u*u+v*v<1?-(u*.55+v*.85):null;});
      a.limb(9.5,12.4,1.1,26.5,12.4,1.1,'gold').ell(18,11,1.7,2,'red').limb(9.6,13,1.6,10.5,18.5,1.1,'steel').limb(26.4,13,1.6,25.5,18.5,1.1,'steel');
      eyes(a,14.8,21.2,15.2,'#5b3a22',.85);
      a.dot(17,18.8,'#b8694a',2,.8);
      const pull=pose===1?4:0;
      a.limb(25,25,1.8,29,22,1.6,'red');
      a.curve([26,8,37,20,26,33],1.1,1.1,'gold');
      a.limb(26,8,.4,27-pull,20.5,.4,['#eef3ff'],false).limb(27-pull,20.5,.4,26,33,.4,['#eef3ff'],false);
      if(pose!==1)a.limb(20,20.5,.5,34,20.5,.5,['#c58c4e'],false).poly([33,18.5,36,20.5,33,22.5],'steel');
      a.ell(29.8,20.8,1.7,1.7,'skin').limb(12,25,1.8,20-pull/2,22,1.6,'red').ell(22-pull,21,1.7,1.7,'skin');
    }},
    rabbit:{w:36,h:38,draw(a,pose){
      a.limb(13,11,2.6,9.5,1.5,1.9,'white').limb(22,11,2.6,25,1.5,1.9,'white');
      a.limb(12.6,9.5,1,10,2.6,.8,['#f28cae'],false).limb(22.3,9.5,1,24.5,2.6,.8,['#f28cae'],false);
      a.poly([12,24,23,24,28,36,7,36],'ice');
      a.ell(17.5,28,5.6,6.4,'jade').dot(16.6,24,'#e8fbff',1.8,11).ell(17.5,24,6.4,2.2,'white');
      a.dot(12.5,30.5,'#f0b52e',10,1.2);
      a.ell(17.5,16.5,8.8,7.8,'white').ell(12,19.6,1.7,1,['#f7a9c0'],false).ell(23,19.6,1.7,1,['#f7a9c0'],false);
      eyes(a,14,21,16.8,'#d63a5c',.95);
      a.dot(16.9,19,'#e06a8c',1.3,1).dot(17,20.4,'#7d86b0',1.1,.9);
      a.poly([14.5,9.5,17.5,6,20.5,9.5],'gold').ell(17.5,9.6,1.2,1.2,'red',false);
      a.limb(11,26,2,6.5,29,1.8,'ice').ell(6,30,1.8,1.8,'white');
      const lift=pose===1?-4:0;
      a.limb(24,26,2,28.5,26+lift,1.8,'ice').limb(30,12+lift,.9,29.4,36+lift,.9,'gold').ell(29.6,26+lift,1.8,1.8,'white');
      a.paint(23,0,36,15,'ice',(x,y)=>{
        const u=x-30,v=y-8-lift,p=x-32.6,q=y-6.4-lift;
        return u*u+v*v<30&&p*p+q*q>17?-(u*.1+v*.14):null;
      });
      a.poly([31.5,3.6+lift,34,7+lift,31.5,10.4+lift,29.6,7+lift],['#7cd0ff','#e8fbff']);
    }},
    fence:{w:36,h:32,draw(a){
      for(const [x,top] of [[4,6],[11,2],[18,5],[25,1],[32,5]]){
        a.poly([x-3.2,top+7,x,top,x+3.2,top+7,x+3.2,31,x-3.2,31],'wood');
        a.poly([x-3,top+6.5,x,top,x+3,top+6.5],'steel');
      }
      a.limb(1.5,15,1.7,34.5,15,1.7,'wood').limb(1.5,25,1.7,34.5,25,1.7,'wood');
      for(const x of [4,11,25,32])a.dot(x-.8,14,'#f0b52e',1.6,1.6).dot(x-.8,24,'#f0b52e',1.6,1.6);
      a.poly([14.6,10,21.4,10,21.4,23.5,14.6,23.5],'paper');
      a.dot(16,12,'#c02a2a',4,1).dot(17.5,12,'#c02a2a',1,9).dot(16,15,'#c02a2a',4,1).dot(16,18,'#c02a2a',1.2,2).dot(18.8,18,'#c02a2a',1.2,2);
    }},
    imp:{w:28,h:30,draw(a,pose){
      const k=pose===1?1.6:-1.6;
      a.limb(11,24,2,10+k*.4,27.5-Math.max(0,k),1.9,'green').limb(17,24,2,18+k*.4,27.5+Math.min(0,k),1.9,'green');
      a.ell(14,21.5,5.4,5,'green').poly([8.5,22,19.5,22,20.5,27,14,25.5,7.5,27],'wood');
      a.limb(9,20,1.7,5,23,1.5,'green').limb(19,20,1.7,23.5,18,1.5,'green');
      a.limb(24,19,1.2,26,8.5,2.3,'wood').dot(24.4,9,'#e8f2ff',1,1).dot(26.4,11,'#e8f2ff',1,1);
      a.poly([4.5,12,0.5,6.5,8,8.5],'green').poly([23.5,12,27,7,20,8.5],'green');
      a.curve([8.5,6,5.5,3.5,7,.5],1.2,.5,'bone').curve([19.5,6,22.5,3.5,21,.5],1.2,.5,'bone');
      a.ell(14,11.8,8.6,7.6,'green');
      a.ell(10.2,11.6,2.5,2.4,['#ffd83a'],false).ell(17.8,11.6,2.5,2.4,['#ffd83a'],false).dot(10,10.8,'#2a0f12',1.2,2.2).dot(17,10.8,'#2a0f12',1.2,2.2);
      a.limb(7.4,8.6,.6,12.4,10,.6,['#1c3a24'],false).limb(20.6,8.6,.6,15.6,10,.6,['#1c3a24'],false);
      a.ell(14,16,3.6,1.5,['#5a1622'],false).dot(11.4,14.8,'#fffbe8',1,1.7).dot(15.8,14.8,'#fffbe8',1,1.7);
    }},
    skeleton:{w:30,h:32,draw(a,pose){
      const k=pose===1?1.8:-1.8;
      a.limb(12,24,1.1,11+k,30,1,'bone').limb(17,24,1.1,18-k,30,1,'bone');
      a.poly([9,17,20,17,22,26,17,24,14.5,27,12,24,7,26],'dark');
      a.limb(14.5,17,1,14.5,24,1,'bone');
      for(const y of [18,20.4,22.8])a.limb(11.4,y,.7,17.6,y,.7,'bone',false);
      a.limb(9.5,18,1.1,6,23,1,'bone').limb(19.5,18,1.1,24,19,1,'bone');
      a.poly([22.6,20,24.2,8,28.8,3.4,28,11,25.8,20.6],'steel').limb(22.3,20.4,.9,27,21,.9,'gold');
      a.ell(14.5,9.5,8,7.4,'bone').ell(14.5,14.4,4.8,3,'bone',false);
      a.ell(11,10.6,2.3,2.5,['#1a0d2a'],false).ell(18,10.6,2.3,2.5,['#1a0d2a'],false).dot(10.6,10.2,'#c77dff',1.2,1.6).dot(17.6,10.2,'#c77dff',1.2,1.6);
      a.dot(14,13,'#5a5468',1.1,1.3).dot(11.7,15.6,'#5a5468',1,1.5).dot(14,15.6,'#5a5468',1,1.5).dot(16.3,15.6,'#5a5468',1,1.5);
      a.limb(7,6.6,1.1,22,6.6,1.1,'red').poly([21.5,6,27,8.5,25,10,28,13,21.5,9],'red');
    }},
    bull:{w:42,h:42,draw(a,pose){
      const k=pose===1?1.6:-1.6;
      a.limb(15,34,3.2,14,39-Math.max(0,k),3,'bull').limb(26,34,3.2,27,39+Math.min(0,k),3,'bull');
      a.ell(20.5,28,10.4,9.4,'bull').ell(20.5,30,6.4,6,['#93584f','#c88b6c','#e8b08a'],false);
      a.poly([11,33,30,33,32,39,20.5,37,9,39],'dark').limb(11,33.4,1.2,30,33.4,1.2,'gold');
      a.limb(11,24,3.4,6,31,3,'bull').limb(30,24,3.4,35,27,3,'bull');
      a.limb(35.5,12,1.1,34.5,39,1.1,'wood');
      a.paint(28,5,42,24,'steel',(x,y)=>{const u=x-35,v=y-14;return u*u+v*v*.8<46&&Math.abs(u)>1&&Math.abs(v)<7.5-Math.abs(u)*-.2?-(u*.1+v*.1):null;});
      a.ell(35,27.5,2.6,2.6,'bull');
      a.ell(11,23,4,3,'steel').ell(30,23,4,3,'steel').dot(10.4,20,'#e8f2ff',1.2,1.6).dot(29.4,20,'#e8f2ff',1.2,1.6);
      a.curve([13,9,2,10,3.5,1.5],2.4,.7,'bone').curve([28,9,39,10,37.5,1.5],2.4,.7,'bone');
      a.ell(9.5,14,3,1.8,'bull').ell(31.5,14,3,1.8,'bull');
      a.ell(20.5,14,9.6,8.6,'bull').ell(20.5,19.4,6.6,4.4,['#93584f','#c88b6c','#e8b08a']);
      a.ell(16.3,13.4,2,1.8,['#ffce3a'],false).ell(24.7,13.4,2,1.8,['#ffce3a'],false).dot(16,12.6,'#3a0a12',1.2,1.9).dot(24.2,12.6,'#3a0a12',1.2,1.9);
      a.limb(13.2,10.4,.8,18.6,12.2,.8,['#2a1a30'],false).limb(27.8,10.4,.8,22.4,12.2,.8,['#2a1a30'],false);
      a.dot(17.6,18.6,'#2a1a30',1.6,1.4).dot(21.9,18.6,'#2a1a30',1.6,1.4).curve([18.4,20.4,20.5,25,22.6,20.4],.7,.7,'gold',false);
    }},
    bear:{w:62,h:62,draw(a,pose){
      const k=pose===1?2:-2;
      a.limb(22,50,5,21,57-Math.max(0,k),4.6,'bear').limb(39,50,5,40,57+Math.min(0,k),4.6,'bear');
      a.poly([14,28,47,28,55,54,42,50,31,55,19,50,7,54],'red');
      a.ell(30.5,40,15,14,'bear');
      a.poly([20,28,29,28,40,52,30,54],'red').limb(21,29,1.2,32,53,1.2,'gold').limb(29.5,29,1.2,40.5,51,1.2,'gold');
      for(const [x,y] of [[26,34],[29.5,41],[33,48]])a.ell(x,y,1.7,1.7,'gold',false).ell(x,y,.8,.8,['#3fc9a2'],false);
      a.limb(16,34,5,9,44,4.4,'bear').limb(45,34,5,52,40,4.4,'bear');
      for(const x of [6,8.6,11.2])a.dot(x,47,'#fffbe8',1.2,2.4);
      a.limb(55,10,1.4,51,59,1.4,'wood').poly([52,13,55.4,1,59,13,55.5,17],'steel').ell(55,17,2.8,1.8,'red').ell(51.6,40.5,3.6,3.6,'bear');
      a.ell(30.5,29.5,14,3.6,'gold');
      for(const x of [19.5,25,30.5,36,41.5])a.ell(x,31,2.2,2.2,'red');
      a.ell(18,8.5,4.8,4.8,'bear').ell(43,8.5,4.8,4.8,'bear').ell(18,8.8,2.4,2.4,['#93584f'],false).ell(43,8.8,2.4,2.4,['#93584f'],false);
      a.ell(30.5,17,15,12.4,'bear').ell(30.5,22.4,8,5.6,['#93584f','#c88b6c','#e8b08a']);
      a.ell(24,16,2.8,2.4,['#ff5a3a'],false).ell(37,16,2.8,2.4,['#ff5a3a'],false).dot(23.6,15,'#ffe27a',1.4,2).dot(36.4,15,'#ffe27a',1.4,2);
      a.limb(19.6,11.8,1,27,14.4,1,['#12132a'],false).limb(41.4,11.8,1,34,14.4,1,['#12132a'],false);
      a.ell(30.5,19.6,3,2,['#12132a','#414469'],false).ell(30.5,25.2,4.6,2,['#5a1622'],false).dot(27,23.8,'#fffbe8',1.4,2.4).dot(32.8,23.8,'#fffbe8',1.4,2.4);
      a.poly([26.5,8,30.5,3,34.5,8,30.5,11],'gold').ell(30.5,7.6,1.5,1.5,'red',false);
    }},
    peach:{w:22,h:22,draw(a){
      a.poly([11,3,18,0,20,5,13,6],'green').ell(8,12.5,6.4,7,'pink').ell(14,12.5,6.4,7,'pink',false).curve([11,6,8.6,12,11,19],.5,.4,['#c04a7c'],false);
      a.poly([7,17,11,21.4,15,17],'pink',false);
    }},
    spring:{w:22,h:24,draw(a){
      a.ell(11,15,7.6,7.4,['#2c2a7a','#5a4ad8','#a78bff','#efe4ff']).ell(11,6.6,4,4,['#2c2a7a','#5a4ad8','#a78bff','#efe4ff']);
      a.limb(8,10,.9,14,10,.9,'red').poly([14,10,18,13,15.5,14.5],'red').ell(11,2.4,1.9,1.7,'wood').ell(8.4,13,1.5,2,['#ffffff'],false);
    }},
    ember:{w:26,h:28,draw(a){
      a.poly([13,0,18,8,24,12,24,20,13,27,2,20,2,11,7,12,8,5],['#8a1520','#d8352f','#ff7a2d']);
      a.poly([13,8,18,14,20,20,13,25,6,20,7,15,10,16],['#ff7a2d','#ffb52e','#ffe27a']).ell(13,20.4,3.4,3.6,['#ffe27a','#fffbe0'],false);
    }},
    fireball:{w:32,h:44,draw(a,pose){
      const k=pose?2.4:-2.4;
      a.poly([4,15,28,15,25,27,20+k,31,17,43,13+k,32,8,29],['#7a1420','#b8242a','#e0442a'],false);
      a.poly([7,17,25,17,21,27,17-k*.5,37,12,28],['#e0442a','#ff7a2d','#ffa52e'],false);
      a.poly([11,18,21,18,17+k*.3,30],['#ffb52e','#ffe27a'],false);
      a.ell(16,14,12.5,12.5,['#a81c24','#e0442a','#ff8a2a','#ffb52e'],false).ell(15.5,12.5,9,9,['#ff8a2a','#ffc23e','#ffe27a'],false).ell(14.5,10.5,5,4.6,['#ffe27a','#fffbe0'],false);
      a.curve([7,18,13,24,22,20],1,.6,['#c8322a'],false).curve([24,8,27,14,23,19],.9,.5,['#c8322a'],false);
    }},
    coin:{w:14,h:14,draw(a){a.ell(7,7,6,6,'gold').dot(5,5,'#6b3a12',4,4).dot(6,6,'#fff0a0',2,2);}},
    gem:{w:16,h:16,draw(a){a.poly([8,1,14.5,5,14.5,11,8,15.5,1.5,11,1.5,5],'jade').poly([8,4,11.5,6,11.5,10,8,12.4,4.5,10,4.5,6],['#3fc9a2','#7cf0c8','#e0fff2'],false);}},
    skull:{w:16,h:15,draw(a){a.ell(8,6.4,6.8,6,'bone').ell(8,11,4,3,'bone',false).ell(5.3,7,1.7,1.9,['#1a0d2a'],false).ell(10.7,7,1.7,1.9,['#1a0d2a'],false).dot(6.4,11.6,'#5a5468',.9,1.6).dot(8.8,11.6,'#5a5468',.9,1.6);}},
  };
  const cache=new Map();
  function sprite(name,pose=0,scale=1){
    const key=name+'/'+pose+'/'+scale;let c=cache.get(key);
    if(!c){const def=DRAW[name],a=new Art(def.w,def.h,scale);def.draw(a,pose);c=a.canvas();cache.set(key,c);}
    return c;
  }
  function pedestal(ramp){
    const key='pedestal/'+ramp;let c=cache.get(key);
    if(!c){
      const a=new Art(36,20);
      a.ell(18,13.5,15.5,6,'stone').ell(18,11,15,5.4,'stone');
      for(const [x,y,r] of [[5,9,3.4],[31,9,3.4],[10,11.6,4],[26,11.6,4],[18,12.6,4.6]])a.poly([x-r,y-3.4,x,y-5.5,x+r,y-3.4,x+r*.7,y+2.6,x,y+4.6,x-r*.7,y+2.6],ramp);
      a.ell(18,6.6,12.6,3.6,'stone').ell(18,6.2,9.6,2.4,ramp,false);
      c=a.canvas();cache.set(key,c);
    }
    return c;
  }
  const tints=new WeakMap();
  function tint(img,color){
    let set=tints.get(img);if(!set)tints.set(img,set={});
    if(!set[color]){
      const c=set[color]=document.createElement('canvas');c.width=img.width;c.height=img.height;
      const g=c.getContext('2d');g.drawImage(img,0,0);g.globalCompositeOperation='source-in';g.fillStyle=color;g.fillRect(0,0,c.width,c.height);
    }
    return set[color];
  }

  // ── Damage numbers ──
  const DIGITS={0:'01110110011100111001110011100101110',1:'00100011000010000100001000010001110',2:'01110100010000100110010001000011111',3:'11110000010000101110000010000111110',4:'00010001100101010010111110001000010',5:'11111100001111000001000011000101110',6:'01110100001000011110100011000101110',7:'11111000010001000100010000100001000',8:'01110100011000101110100011000101110',9:'01110100011000101111000010000101110'};
  function number(value,color){
    const text=String(value),key='number/'+text+color;let c=cache.get(key);
    if(!c){
      if(cache.size>900)for(const k of cache.keys())if(k.startsWith('number/'))cache.delete(k);
      const a=new Art(text.length*6,7);
      [...text].forEach((ch,i)=>[...DIGITS[ch]].forEach((bit,k)=>{if(bit==='1')a.put(i*6+k%5,Math.floor(k/5),color);}));
      c=a.canvas();cache.set(key,c);
    }
    return c;
  }
  return {Art,RAMP,INK,sprite,pedestal,tint,number,darken};
})();
