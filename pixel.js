'use strict';

// Pixel painter and every sprite in the game. Shapes are sampled per pixel from a colour ramp (dark to light),
// so the same drawing code yields a small battle sprite or a larger portrait by changing the scale.
const Pixel=(()=>{
  const INK='#120f22';
  const RAMP={
    ember:['#3a1410','#8a3418','#d8702a','#ffc36a'],
    teal:['#0c2b38','#1a5f70','#3aa8a8','#a8f4ea'],
    moon:['#28407a','#5a86cc','#a4d0f4','#f2fbff'],
    ash:['#3a4056','#78839c','#bcc6d6','#ffffff'],
    slate:['#1c1c30','#383a56','#5c5f7c','#9498b4'],
    iron:['#101120','#262a42','#454c6a','#8a94b6'],
    violet:['#150d28','#2e1c50','#523480','#9068c4'],
    gold:['#5a3212','#b0732a','#f0b84a','#fff0b0'],
    skin:['#8a5a50','#d09a80','#f4d0b0'],
    bone:['#5a5468','#a29a9c','#dcd4c0','#fffbe8'],
    wood:['#1e1218','#3c2624','#5e4034','#8a6448'],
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

  // ── Characters ── Hooded, mostly faceless figures that read by silhouette and a few glowing pixels.
  function ringShape(a,cx,cy,r,width,ramp,edge=false){
    return a.paint(cx-r,cy-r,cx+r,cy+r,ramp,(x,y)=>{const d=Math.hypot(x-cx,y-cy);return d<=r&&d>=r-width?-((x-cx)*.5+(y-cy)*.8)/r:null;},edge);
  }
  function crescent(a,cx,cy,r,shift,ramp){
    return a.paint(cx-r,cy-r,cx+r,cy+r,ramp,(x,y)=>Math.hypot(x-cx,y-cy)<=r&&Math.hypot(x-cx-shift,y-cy+shift*.35)>r*.82?-((x-cx)*.3+(y-cy)*.6)/r:null,false);
  }
  const DRAW={
    watcher:{w:42,h:54,draw(a,pose){
      const lift=pose===1?-2:0;
      a.poly([13,24,28,24,35,49,29,52,21,50,13,52,6,49],'ember');
      a.poly([18.5,27,22.5,27,24.5,51,16.5,51],['#1c0a14','#3a1410','#5c2216'],false);
      a.limb(18,28,.6,15.8,50,.6,'gold',false).limb(23,28,.6,25.2,50,.6,'gold',false);
      a.poly([7,46,12,45,14,51.5,7,49.5],['#8a3418','#ffc36a'],false).poly([34,46,29,45,27,51.5,34,49.5],['#8a3418','#ffc36a'],false);
      a.limb(27,29,3,33,33+lift,2.2,'ember').limb(14,29,3,10.5,37,2.2,'ember').ell(10.3,38.8,1.5,1.6,'skin');
      a.poly([9,30,14,22,20.5,20,27,22,32,30,27,33.5,20.5,35.5,14,33.5],'ember');
      a.limb(11,31,.6,20.5,35,.6,'gold',false).limb(30,31,.6,20.5,35,.6,'gold',false).ell(20.5,34,1.7,1.7,['#ffc36a','#fff6d0'],false);
      a.poly([12,20,14,9,23,2,28.5,11,29,20,24,26,17,26],'ember');
      a.ell(20.5,18,5.6,6.4,['#0c0814','#1c0f1c'],false);
      a.dot(17.4,17.4,'#ffd87a',2,1.5).dot(22,17.4,'#ffd87a',2,1.5).dot(18,17.4,'#fffbe0',.9,.9).dot(22.5,17.4,'#fffbe0',.9,.9);
      a.limb(35.5,13+lift,.8,34.5,52+lift,.8,'gold').ell(34.9,34+lift,1.7,1.7,'skin');
      ringShape(a,35.6,8+lift,6,1.7,'gold').ell(35.6,8+lift,2.3,2.3,['#ffb347','#fff6d0'],false);
      for(const [x,y] of [[35.6,.8],[42,8],[29.2,8]])a.dot(x-.5,y+lift,'#ffe9a8',1,1.4);
    }},
    archer:{w:36,h:46,draw(a,pose){
      const pull=pose===1?5:0;
      a.poly([10,22,23,22,28,42,22,45,16,43,10,45,4,42],'teal');
      a.poly([14.5,26,18.5,26,20,44,13,44],['#07131c','#0c2b38'],false);
      a.limb(9,43,.5,14.5,28,.5,['#45c8c4','#c8fff4'],false);
      a.poly([6,28,11,20,16.5,18,22,20,27,28,16.5,32],'teal').ell(16.5,30,1.5,1.5,['#c8fff4'],false);
      a.poly([9,18,10,8,18,1,24,10,24.5,18,20,24,13,24],'teal');
      a.ell(17,16.4,5,5.8,['#060a14','#0c1822'],false).dot(14.2,15.8,'#9cf6ea',1.9,1.4).dot(18.6,15.8,'#9cf6ea',1.9,1.4);
      a.limb(23,27,2.2,28.4,25,1.6,'teal');
      a.curve([26,7,40,24,26,41],1,1,['#1a6a78','#8ff0e4','#ffffff'],false);
      a.limb(26,7,.35,28-pull,24,.35,['#c8fff4'],false).limb(28-pull,24,.35,26,41,.35,['#c8fff4'],false);
      if(pose!==1)a.limb(18,24,.5,35,24,.5,['#ffffff','#c8fff4'],false).poly([33,21.5,36,24,33,26.5],['#ffffff'],false);
      a.limb(11,27,2.2,19-pull*.4,25.5,1.6,'teal').ell(21-pull*.6,24.4,1.4,1.4,'skin').ell(29.6,24.4,1.4,1.4,'skin');
    }},
    priest:{w:38,h:52,draw(a,pose){
      const lift=pose===1?-2:0;
      ringShape(a,16,14,12.5,1.3,['#5a86cc','#a4d0f4','#ffffff']);
      for(let i=0;i<7;i++){const t=Math.PI*(1+i/6);a.dot(16+Math.cos(t)*12-.5,14+Math.sin(t)*12-.5,'#ffffff',1.2,1.2);}
      a.poly([10,24,22,24,29,48,22,51,16,49,10,51,3,48],'moon');
      a.poly([13.5,28,18.5,28,20,50,12,50],['#1a2450','#28407a','#456ab0'],false);
      a.limb(13.4,29,.5,11.6,49,.5,['#ffffff'],false).limb(18.6,29,.5,20.4,49,.5,['#ffffff'],false);
      crescent(a,16,38,3,1.5,['#a4d0f4','#ffffff']);
      a.poly([6,31,10,23,16,21,22,23,26,31,16,34.5],'moon');
      a.poly([9,21,10,11,16,1,22,11,23,21,19,26,13,26],'moon').limb(16,3,.6,16,12,.6,['#28407a'],false);
      a.ell(16,18.6,4.8,5.4,['#0a0c20','#141a38'],false).dot(13.2,18,'#d0f0ff',1.8,1.3).dot(17.2,18,'#d0f0ff',1.8,1.3);
      a.limb(22,30,2.2,28.4,32+lift,1.7,'moon').limb(10,30,2.2,6,36,1.7,'moon').ell(5.6,37.4,1.3,1.3,'skin');
      a.limb(30.5,14+lift,.7,29.8,50+lift,.7,['#5a86cc','#a4d0f4','#ffffff']).ell(30,33+lift,1.5,1.5,'skin');
      crescent(a,30.5,9+lift,6.2,3,['#7ab8f0','#d8f2ff','#ffffff']).ell(32.4,8+lift,1.4,1.4,['#ffffff'],false);
    }},
    fence:{w:38,h:36,draw(a){
      for(const x of [3,8.6,29.4,35])a.limb(x,11,1.05,x,33,1.05,'iron').poly([x-2.2,11,x,4.5,x+2.2,11,x,13],'iron');
      a.limb(1,16,1,37,16,1,'iron').limb(1,29,1,37,29,1,'iron');
      a.poly([12,34,12,13,14.5,8,19,5.5,23.5,8,26,13,26,34],'slate').poly([14.6,31,14.6,14,16.6,10.6,19,9.2,21.4,10.6,23.4,14,23.4,31],['#33344f','#44465f'],false);
      a.limb(19,13,.9,19,23,.9,['#8a8ca6','#c4c8dc'],false).limb(15.8,16.4,.9,22.2,16.4,.9,['#8a8ca6','#c4c8dc'],false);
      a.dot(15.4,26,'#1c1c30',7,.9).dot(16.4,28,'#1c1c30',5,.9);
      a.poly([10,35,14,31,24,32,28,35],['#1c2e24','#2f4a33','#4b6e47'],false);
      for(const [x,h] of [[6,3.6],[32,4.6]]){a.dot(x-1.2,33-h,'#d8cfae',2.6,h+1).dot(x-.6,31.2-h,'#ffb347',1.4,1.8).dot(x-.4,30-h,'#fff0b0',.9,1.6);}
    }},
    // Seen from behind: what the player sees once a figure stands on the field, facing the enemy.
    watcherBack:{w:42,h:58,draw(a,pose){
      const lift=pose===1?-3:0;
      a.limb(7.5,17+lift,.8,8.5,55+lift,.8,'gold');ringShape(a,7.4,12+lift,6,1.7,'gold').ell(7.4,12+lift,2.3,2.3,['#ffb347','#fff6d0'],false);
      for(const [x,y] of [[7.4,4.8],[13.8,12],[1,12]])a.dot(x-.5,y+lift,'#ffe9a8',1,1.4);
      a.poly([15,28,30,28,37,53,31,56,22.5,54,14,56,8,53],'ember');
      for(const [x0,x1] of [[19,14.5],[22.5,22.5],[26,30.5]])a.limb(x0,36,.6,x1,54,.6,['#3a1410','#5c2216'],false);
      a.poly([8.6,51,13,49.6,14.6,55.4,9,53.4],['#8a3418','#ffc36a'],false).poly([36.4,51,32,49.6,30.4,55.4,36,53.4],['#8a3418','#ffc36a'],false);
      a.limb(29,33,3,33,40,2.2,'ember').limb(16,33,3,10.2,37+lift,2.2,'ember').ell(8.6,38+lift,1.6,1.6,'skin');
      a.poly([11,35,15,26,22.5,24,30,26,34,35,29,39,22.5,41,16,39],'ember').curve([11.6,35.6,22.5,45,33.4,35.6],.6,.6,'gold',false);
      ringShape(a,22.5,33.4,4,1.1,['#f0b84a','#fff0b0']).ell(22.5,33.4,1.6,1.6,['#ffc36a','#fff6d0'],false);
      for(let i=0;i<8;i++){const t=i*Math.PI/4;a.dot(22.5+Math.cos(t)*5.4-.5,33.4+Math.sin(t)*5.4-.5,'#f0b84a',1,1);}
      a.poly([13,25,14.6,13,22,5,30.4,13,32,25,27.6,30,17.4,30],'ember').curve([22,6,24.4,17,22.5,29],.6,.6,['#5c2216','#8a3418'],false).curve([16,27.6,22.5,31.4,29,27.6],.6,.6,'gold',false);
    }},
    archerBack:{w:40,h:56,draw(a,pose){
      // The bow is raised toward the gate, so it shows above the hood.
      const pull=pose===1?0:7;
      a.curve([3,19,20,-7,37,19],1,1,['#1a6a78','#8ff0e4','#ffffff'],false);
      a.limb(3,19,.35,20,17+pull,.35,['#c8fff4'],false).limb(20,17+pull,.35,37,19,.35,['#c8fff4'],false);
      if(pose!==1)a.limb(20,4,.6,20,24,.6,['#ffffff','#c8fff4'],false).poly([17.4,4.6,20,0,22.6,4.6],['#ffffff'],false);
      a.limb(13,33,2.2,9.4,23,1.7,'teal').limb(27,33,2.2,27.5,23,1.7,'teal').ell(9.6,20.6,1.5,1.5,'skin').ell(26.4,21,1.5,1.5,'skin');
      a.poly([13,32,27,32,34,52,28,55,20,53,12,55,6,52],'teal');
      for(const [x0,x1] of [[16.6,12.5],[20,20],[23.4,27.5]])a.limb(x0,40,.55,x1,53,.55,['#07131c','#0c2b38'],false);
      a.limb(7.4,51.4,.5,12.6,53.8,.5,['#45c8c4','#c8fff4'],false).limb(32.6,51.4,.5,27.4,53.8,.5,['#45c8c4','#c8fff4'],false);
      a.poly([9,38,14,30,20,28,26,30,31,38,20,43.5],'teal').curve([9.6,38.4,20,46,30.4,38.4],.5,.5,['#45c8c4','#c8fff4'],false);
      a.poly([12,28,13,18,20,10,27,18,28,28,24,33,16,33],'teal').curve([20,11,22,21,20,32],.55,.55,['#0c2b38','#1a5f70'],false);
      // Quiver slung across the back.
      for(const [x,y] of [[23.6,27.6],[26,28.6],[28.4,30.4]])a.limb(x,y,.6,x-1.6,y+5,.6,['#c8fff4'],false).dot(x-.9,y-1.4,'#ffffff',2,1.8);
      a.poly([20.6,31.6,27.8,35.4,21,48,15.6,45.2],['#1e1218','#3c2624','#6e4a34']).limb(20.9,32.4,.6,27.3,35.8,.6,'gold',false).limb(16.4,44.4,.6,21.2,46.8,.6,'gold',false);
    }},
    priestBack:{w:40,h:56,draw(a,pose){
      const lift=pose===1?-3:0;
      a.limb(6.5,18+lift,.7,7.4,54+lift,.7,['#5a86cc','#a4d0f4','#ffffff']);
      crescent(a,6.8,12+lift,6.2,-3,['#7ab8f0','#d8f2ff','#ffffff']).ell(4.8,11+lift,1.4,1.4,['#ffffff'],false);
      a.poly([15,28,29,28,36,52,29,55,22,53,15,55,8,52],'moon');
      for(const [x0,x1] of [[18.6,14.5],[25.4,29.5]])a.limb(x0,40,.55,x1,53.4,.55,['#28407a','#456ab0'],false);
      a.limb(9.4,51.6,.6,15,54,.6,['#ffffff'],false).limb(34.6,51.6,.6,29,54,.6,['#ffffff'],false);
      a.limb(16,34,2.2,9.4,36+lift,1.7,'moon').limb(28,34,2.2,32.4,40,1.7,'moon').ell(7.6,37+lift,1.5,1.5,'skin').ell(32.8,41.4,1.3,1.3,'skin');
      a.poly([11.6,35,16,27,22,25,28,27,32.4,35,22,40.5],'moon').curve([12,35.6,22,43.4,32,35.6],.55,.55,['#ffffff'],false);
      a.poly([20.2,40,23.8,40,24.6,53,22,55,19.4,53],['#1a2450','#28407a','#456ab0']);crescent(a,22,45.4,2.4,1.2,['#a4d0f4','#ffffff']);
      a.poly([15,25,16,15,22,5,28,15,29,25,25,30,19,30],'moon').limb(22,7,.6,22,29,.6,['#28407a','#456ab0'],false);
      ringShape(a,22,18,12.2,1.4,['#7ab8f0','#d8f2ff','#ffffff']);
      for(let i=0;i<9;i++){const t=Math.PI*(1+i/8);a.dot(22+Math.cos(t)*12-.6,18+Math.sin(t)*12-.6,'#ffffff',1.4,1.4);}
    }},
    fenceBack:{w:38,h:36,draw(a){
      a.poly([12,34,12,13,14.5,8,19,5.5,23.5,8,26,13,26,34],'slate').limb(16,12,.5,17.6,19,.5,['#1c1c30'],false).limb(17.6,19,.5,15.6,24,.5,['#1c1c30'],false);
      a.poly([12,34,12,24,14,27,16.6,26,18.4,30,23,31,26,28,26,34],['#1c2e24','#2f4a33','#4b6e47'],false);
      for(const x of [3,8.6,14.4,23.6,29.4,35])a.limb(x,11,1.05,x,34,1.05,'iron').poly([x-2.2,11,x,4.5,x+2.2,11,x,13],'iron');
      a.limb(1,16,1.1,37,16,1.1,'iron').limb(1,29,1.1,37,29,1.1,'iron');for(const x of [3,8.6,14.4,23.6,29.4,35])a.dot(x-.7,15.3,'#8a94b6',1.4,1.4).dot(x-.7,28.3,'#8a94b6',1.4,1.4);
    }},
    wraith:{w:30,h:38,draw(a,pose){
      const k=pose===1?1.5:-1.5;
      a.poly([9,17,21,17,25,30,26+k,36,21,32.5,17.5+k,37,14,32.5,10+k,36.5,6.5,32,3+k,35,5,28],'ash');
      a.poly([13,20,17.5,20,19,33,12,33],['#1e2436','#3a4056','#5c6680'],false);
      a.limb(9.5,20,2.2,3.5,25+k,1.4,'ash').limb(20.5,20,2.2,26.5,24-k,1.4,'ash');
      for(const [x,y] of [[2,26+k],[27,25-k]])a.dot(x,y,'#e8f4ff',.9,3).dot(x+1.5,y,'#e8f4ff',.9,2.4);
      a.poly([7,15,8.5,6,16,.5,21.5,7,23,15,19,21.5,11,21.5],'ash');
      a.ell(15.2,14,4.8,5.6,['#07101a','#0f1c28'],false).dot(12,12.8,'#5cf0e0',2.2,2.4).dot(16.6,12.8,'#5cf0e0',2.2,2.4).dot(12.6,13,'#eafffb',1,1).dot(17.2,13,'#eafffb',1,1);
      a.dot(14,17,'#5cf0e0',2.6,.9);
    }},
    bones:{w:34,h:38,draw(a,pose){
      const k=pose===1?2:-2;
      a.poly([9,14,21,14,26,30,21,28,18,33,14,28,9,32,5,28],['#160e20','#2a1c38','#463256']);
      a.limb(13,26,1.1,11+k,36,1,'bone').limb(18,26,1.1,20-k,36,1,'bone').limb(15.5,16,1,15.5,26,1,'bone');
      for(const [y,r] of [[17.5,4.2],[20,3.8],[22.5,3]])a.limb(15.5-r,y+.8,.6,15.5+r,y+.8,.6,'bone',false);
      a.limb(10.5,17,1.1,6,23,1,'bone').limb(20.5,17,1.1,25.5,20,1,'bone');
      a.limb(28.5,4,.7,24.6,36,.7,'wood').curve([28.6,4.6,17,-1,9.5,8],1.5,.4,['#5c6c92','#c4d4ec','#ffffff'],false);
      a.ell(15.5,8.6,6.4,6,'bone').ell(15.5,12.8,3.8,2.4,'bone',false).ell(12.8,9,1.8,2,['#140a18'],false).ell(18.2,9,1.8,2,['#140a18'],false);
      a.dot(12.3,8.7,'#ff8a4a',1.1,1.3).dot(17.7,8.7,'#ff8a4a',1.1,1.3).dot(15,11.2,'#5a5468',1,1.2).dot(13.2,13.4,'#5a5468',.8,1.4).dot(15.2,13.4,'#5a5468',.8,1.4).dot(17.2,13.4,'#5a5468',.8,1.4);
    }},
    gargoyle:{w:52,h:46,draw(a,pose){
      const k=pose===1?1.6:-1.6;
      a.poly([20,20,8,4,2,10,4,18,0,24,7,26,10,33,20,30],'slate').poly([32,20,44,4,50,10,48,18,52,24,45,26,42,33,32,30],'slate');
      for(const [x,y] of [[8,5],[3,11],[1,24],[44,5],[49,11],[51,24]])a.limb(x<26?18:34,24,.5,x,y,.5,['#8a8ca6'],false);
      a.limb(20,36,4,18,42-Math.max(0,k),3.4,'slate').limb(32,36,4,34,42+Math.min(0,k),3.4,'slate');
      a.ell(26,29,10.5,10,'slate').limb(17,25,3.8,11,35,3.6,'slate').limb(35,25,3.8,41,35,3.6,'slate').ell(10.6,37,3.6,3.4,'slate').ell(41.4,37,3.6,3.4,'slate');
      a.curve([20,11,12,8,14,0],2,.5,'slate').curve([32,11,40,8,38,0],2,.5,'slate');
      a.ell(26,14.5,8.4,7.6,'slate').ell(26,18.6,5.2,3.6,'slate',false).dot(24,18,'#1c1c30',1.2,1).dot(27,18,'#1c1c30',1.2,1).dot(22.6,20.6,'#c8cce0',1.2,2).dot(28.4,20.6,'#c8cce0',1.2,2);
      a.poly([20,13,25,14.6,21,16.4],['#ff9a4a','#ffe08a'],false).poly([32,13,27,14.6,31,16.4],['#ff9a4a','#ffe08a'],false);
      for(const line of [[26,24,24,28,27,31],[27,31,25,35,26,38],[14,28,12,31,13,34],[38,28,40,31,39,34]])a.curve(line,.7,.5,['#ff7a3a','#ffc46a'],false);
    }},
    bishop:{w:74,h:88,draw(a,pose){
      const sway=pose===1?1.5:0;
      for(let i=0;i<20;i++){const t=i/20*Math.PI*2,r=i%2?22:26;a.poly([37+Math.cos(t-.09)*18,25+Math.sin(t-.09)*18,37+Math.cos(t)*r,25+Math.sin(t)*r,37+Math.cos(t+.09)*18,25+Math.sin(t+.09)*18],['#e0702a','#ffc46a','#fff0b8'],false);}
      a.ell(37,25,19,19,['#ff8a3a','#ffc46a','#fff0b8'],false).ell(37,25,16.8,16.8,['#07050f','#0d0a1a','#150f26'],false);
      a.poly([27,42,47,42,61,80,52,86,44,82,37,87,30,82,22,86,13,80],'violet');
      a.poly([33,46,41,46,45,85,29,85],['#0c0818','#1e1238','#2c1a50'],false);
      a.limb(33,47,.8,28.4,84,.8,'gold',false).limb(41,47,.8,45.6,84,.8,'gold',false);
      for(const y of [54,63,72])crescent(a,37,y,2.8,1.4,'gold');
      a.limb(27,46,4.4,15,55+sway,3.6,'violet').limb(47,46,4.4,59,53-sway,3.6,'violet');
      a.poly([9,53,18,51,17,64,12,61,8,66],'violet').poly([56,50,65,51,66,64,61,60,57,64],'violet');
      a.poly([19,50,25,39,37,35,49,39,55,50,47,54,37,58,27,54],'violet').limb(20,50,.8,37,57,.8,'gold',false).limb(54,50,.8,37,57,.8,'gold',false);
      a.poly([27,34,28,19,37,5,46,19,47,34,42,42,32,42],'violet').limb(37,7,.8,37,20,.8,'gold',false);
      a.poly([31,27,37,22,43,27,42,36,37,41,32,36],['#8f8aa8','#d0ccdf','#ffffff']).limb(37,24,.5,37,38,.5,['#4a4460'],false);
      a.poly([32.2,29.6,36,31,33,32.4],['#ff4a2a'],false).poly([41.8,29.6,38,31,41,32.4],['#ff4a2a'],false);
      a.limb(63,20-sway,1.1,60.5,86-sway,1.1,'gold').ell(61.8,53-sway,2.3,2.3,'bone');ringShape(a,63.4,14-sway,7.4,2,'gold').ell(63.4,14-sway,3,3,['#07050f'],false);
      for(const dx of [0,1.8,3.6])a.limb(11+dx,63+sway,.6,10.4+dx*1.3,68+sway,.4,'bone');
    }},
    candle:{w:22,h:24,draw(a){
      a.ell(11,20.5,7.5,2.6,'gold').poly([7,20,7.4,10,14.6,10,15,20],['#8f8262','#d8cfae','#fff8dc']).dot(8,12,'#fff8dc',1.4,5).dot(13,11,'#8f8262',1.2,4);
      a.poly([11,0,14,5.4,13.4,8.4,11,10,8.6,8.4,8,5.4],['#e0702a','#ffb347','#ffe08a'],false).ell(11,7,1.4,2,['#fffbe0'],false);
    }},
    vial:{w:22,h:24,draw(a){
      a.poly([8.6,8,13.4,8,18,18,16,22.4,6,22.4,4,18],['#28407a','#4a7ae0','#8fc4ff','#f2fbff']).limb(9.4,3.4,1.1,9.4,8,1.1,'moon').limb(12.6,3.4,1.1,12.6,8,1.1,'moon');
      a.dot(8.6,1,'#8f5a32',5,2.6).dot(7,16,'#ffffff',1.4,3).dot(12.6,14,'#ffffff',1,1).dot(13.6,18,'#ffffff',1,1);
    }},
    coin:{w:14,h:14,draw(a){a.ell(7,7,6,6,'gold').ell(7,7,3.6,3.6,['#3a1410','#6b3a12'],false);crescent(a,7,7,3,1.6,['#fff0a0']);}},
    dust:{w:16,h:16,draw(a){a.poly([8,0,10,6,16,8,10,10,8,16,6,10,0,8,6,6],['#45c8c4','#a8f4ea','#ffffff']);}},
    skull:{w:16,h:15,draw(a){a.ell(8,6.4,6.8,6,'bone').ell(8,11,4,3,'bone',false).ell(5.3,7,1.7,1.9,['#140a18'],false).ell(10.7,7,1.7,1.9,['#140a18'],false).dot(6.4,11.6,'#5a5468',.9,1.6).dot(8.8,11.6,'#5a5468',.9,1.6);}},
    // Omens: plain white glyphs that sit on stained glass.
    mana:{w:24,h:24,draw(a){a.poly([12,1,19.5,13,17.5,20,12,23,6.5,20,4.5,13],['#ffffff'],false);a.ell(12,16,3.6,4,['#1c3a5a'],false);}},
    haste:{w:24,h:24,draw(a){for(const x of [2,9,16])a.limb(x,4,1.3,x+5.4,12,1.3,['#ffffff'],false).limb(x+5.4,12,1.3,x,20,1.3,['#ffffff'],false);}},
    power:{w:24,h:24,draw(a){a.ell(16,16,5.6,5.6,['#ffffff'],false).ell(16,16,2.2,2.2,['#5a1c14'],false).limb(2,4,1.1,10,12,1.5,['#ffffff'],false).limb(8,2,1,14,8.6,1.4,['#ffffff'],false).limb(2,11,1,8.4,16,1.4,['#ffffff'],false);}},
    guard:{w:24,h:24,draw(a){a.poly([12,1,21,4.6,20,14,12,23,4,14,3,4.6],['#ffffff'],false).poly([12,5,17.6,7.2,17,13,12,18.6,7,13,6.4,7.2],['#3c3210'],false).limb(12,6,1,12,17,1,['#ffffff'],false).limb(8,10.4,1,16,10.4,1,['#ffffff'],false);}},
    drop:{w:24,h:24,draw(a){a.poly([12,1,14.4,9.6,23,12,14.4,14.4,12,23,9.6,14.4,1,12,9.6,9.6],['#ffffff'],false);for(const [x,y] of [[4,4],[19,4],[4,19],[19,19]])a.dot(x,y,'#ffffff',1.6,1.6);}},
    wisdom:{w:24,h:24,draw(a){a.poly([1,12,7,6,12,4.4,17,6,23,12,17,18,12,19.6,7,18],['#ffffff'],false).ell(12,12,5,5,['#2a1848'],false).ell(12,12,2.2,2.2,['#ffffff'],false);}},
  };
  const cache=new Map();
  function sprite(name,pose=0,scale=1){
    const key=name+'/'+pose+'/'+scale;let c=cache.get(key);
    if(!c){const def=DRAW[name],a=new Art(def.w,def.h,scale);def.draw(a,pose);c=a.canvas();cache.set(key,c);}
    return c;
  }
  // Low plinth the summoned units stand on.
  function plinth(){
    let c=cache.get('plinth');
    if(!c){
      const a=new Art(38,20);
      a.poly([0,9,19,0,38,9,38,12,19,20,0,12],['#17152a','#26233c','#38344f']).poly([2,8.6,19,1.2,36,8.6,19,16],['#4a4666','#5e5a7e','#7a769c'],false);
      a.poly([7,8.6,19,3.4,31,8.6,19,13.8],['#38344f','#4a4666'],false);c=a.canvas();cache.set('plinth',c);
    }
    return c;
  }
  // Pointed-arch stained glass: irregular panes in shades of one hue, joined by dark lead.
  const GLASS={
    green:['#0c4a34','#128a52','#2cc070','#7af0a0'],blue:['#123a7a','#1a68c0','#38a0ec','#a0dcff'],amber:['#6a300c','#b8601a','#ec9a2c','#ffd878'],
    red:['#5a0f1c','#a01e2a','#e0442c','#ff9a6a'],violet:['#2c1458','#5a2ca0','#9058e0','#d0acff'],teal:['#0c3c4a','#14788a','#2cc0c4','#a0fff0'],slate:['#15162a','#22243c','#30334e','#454a6a'],
  };
  function arch(x,y,w,h){
    if(x<0||x>=w||y<0||y>=h)return false;
    const spring=w*.82;if(y>=spring)return true;
    const v=(spring-y)/spring*.866,half=Math.sqrt(1-v*v)-.5;return Math.abs(x-(w-1)/2)<=half*w;
  }
  function glass(hue,w,h,seed=1){
    const key=['glass',hue,w,h,seed].join('/');let c=cache.get(key);
    if(c)return c;
    const random=n=>{const v=Math.sin(n*127.1+seed*311.7)*43758.5453;return v-Math.floor(v);},cells=[],step=Math.max(6,w/5.5),colors=GLASS[hue];
    for(let j=-1;j*step<h+step;j++)for(let i=-1;i*step<w+step;i++){const n=cells.length;cells.push([(i+.15+random(n)*.8)*step,(j+.15+random(n+500)*.8)*step,random(n+900)]);}
    c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(!arch(x,y,w,h))continue;
      const rim=!arch(x-2,y,w,h)||!arch(x+2,y,w,h)||!arch(x,y-2,w,h)||y>h-3;
      let best=1e9,next=1e9,shade=0;
      for(const cell of cells){const d=Math.hypot(x-cell[0],y-cell[1]);if(d<best){next=best;best=d;shade=cell[2];}else if(d<next)next=d;}
      const tone=Math.floor(shade*3+((x+y)&1?.2:0)+(1-y/h)*.8);
      g.fillStyle=rim?(!arch(x-1,y,w,h)||!arch(x+1,y,w,h)||!arch(x,y-1,w,h)||y===h-1?'#0a0914':'#3c3a58'):next-best<1.1?'#0f0d1c':colors[Math.min(3,tone)];
      g.fillRect(x,y,1,1);
    }
    cache.set(key,c);return c;
  }
  // Swirling sphere, prepared as a loop of frames.
  const SWIRL={
    mana:['#0a0c34','#1428a0','#2f5cf0','#7ab4ff','#eaf6ff'],sun:['#5a120c','#c83a14','#ff8a24','#ffd060','#fff8d8'],ghost:['#05202c','#0c5a68','#1fa8b0','#7af0e8','#f0fffc'],
  };
  function swirl(kind,r,time){
    const frames=24,frame=((Math.floor(time*frames)%frames)+frames)%frames,key=['swirl',kind,r,frame].join('/');let c=cache.get(key);
    if(c)return c;
    const size=r*2+1,colors=SWIRL[kind],turn=frame/frames*Math.PI*2;c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const u=(x-r)/r,v=(y-r)/r,d=Math.hypot(u,v);if(d>1)continue;
      const z=Math.sqrt(1-d*d),lat=v*.86-z*.5,lon=Math.atan2(u,z*.86+v*.5);
      const band=Math.sin(lat*9+Math.sin(lon*2+turn)*1.1+Math.sin(lon*3-turn*2+lat*4)*.55)+Math.sin(lat*21+lon*2+turn)*.42;
      const level=(band*.27+.46)*(.55+z*.62)+(-u*.12-v*.2);
      g.fillStyle=d>.94?colors[0]:colors[Math.max(0,Math.min(4,Math.floor(level*5+((x+y)&1?.13:-.13))))];g.fillRect(x,y,1,1);
    }
    cache.set(key,c);return c;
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
  return {Art,RAMP,INK,sprite,plinth,glass,arch,swirl,tint,number,darken};
})();
