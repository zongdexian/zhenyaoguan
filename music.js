'use strict';

// Electronic arrangements of public-domain classics, synthesised live so there is nothing to download:
// Grieg, "In the Hall of the Mountain King" (1875) for the waves, speeding up as the night goes on like the original;
// Bach, Toccata and Fugue in D minor for the boss.
const Music=(()=>{
  const SEMITONE={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
  function pitch(name){
    const [,letter,sharp,octave]=/^([A-G])(#?)(\d)$/.exec(name);
    return 440*2**((SEMITONE[letter]+(sharp?1:0)+(Number(octave)+1)*12-69)/12);
  }
  // One bar per string, sixteen steps: a note name starts a note, "-" holds it, "." rests.
  const bars=text=>text.trim().split('|').map(bar=>bar.trim().split(/\s+/));
  // Eighth-note themes only write eight entries per bar.
  const eighths=text=>bars(text).map(bar=>bar.flatMap(note=>[note,'-']));
  const KING_A=eighths(`B3 C#4 D4 E4 F#4 D4 F#4 - | F4 C#4 F4 - E4 C4 E4 - | B3 C#4 D4 E4 F#4 D4 F#4 B4 | A4 F#4 D4 F#4 A4 - - -`);
  const KING_B=eighths(`F#4 G#4 A#4 B4 C#5 A#4 C#5 - | D5 A#4 D5 - C#5 A#4 C#5 - | F#4 G#4 A#4 B4 C#5 A#4 C#5 - | D5 A#4 D5 - C#5 - - -`);
  const KING_A_ROOTS=[['B1','B1'],['C#2','C2'],['B1','B1'],['D2','D2']],KING_B_ROOTS=[['F#1','F#1'],['F#1','F#1'],['F#1','F#1'],['F#1','F#1']];
  const KING_A_CHORDS=[[['B3','D4','F#4'],['B3','D4','F#4']],[['C#4','F4'],['C4','E4']],[['B3','D4','F#4'],['B3','D4','F#4']],[['A3','D4','F#4'],['A3','D4','F#4']]];
  const KING_B_CHORDS=KING_B.map(()=>[['A#3','C#4','F#4'],['A#3','C#4','F#4']]);
  const TOCCATA=bars(`A5 G5 A5 - - - - - - - - - . . . . | G5 F5 E5 D5 C#5 - D5 - - - - - . . . . | A4 G4 A4 - - - - - - - - - . . . . | G4 F4 E4 D4 C#4 - D4 - - - - - . . . .`);
  const FUGUE=bars(`. A4 G4 A4 F4 A4 E4 A4 D4 A4 C#4 A4 D4 A4 E4 A4 | F4 A4 A3 A4 B3 A4 C#4 A4 D4 A4 C#4 A4 D4 A4 E4 A4 | F4 A4 G4 A4 F4 A4 E4 A4 D4 A4 C#4 A4 D4 A4 E4 A4 | F4 A4 A3 A4 B3 A4 C#4 A4 D4 - - - D5 - - -`);
  const TOCCATA_ROOTS=[['D2','D2'],['A1','D2'],['D2','D2'],['A1','D2']],FUGUE_ROOTS=[['D2','A1'],['D2','D2'],['D2','A1'],['A1','D2']];
  const DM=['A3','D4','F4'],A7=['A3','C#4','G4'];
  const TOCCATA_CHORDS=[[DM,DM],[A7,DM],[DM,DM],[A7,DM]],FUGUE_CHORDS=[[DM,A7],[DM,DM],[DM,A7],[A7,DM]];
  const part=(melody,roots,chords,mode,octave=1)=>melody.map((notes,i)=>({notes,roots:roots[i],chords:chords[i],mode,octave,last:i===melody.length-1}));
  const TRACKS={
    waves:{bpm:124,bars:[
      ...part(KING_A,KING_A_ROOTS,KING_A_CHORDS,'pluck'),...part(KING_B,KING_B_ROOTS,KING_B_CHORDS,'build'),
      ...part(KING_A,KING_A_ROOTS,KING_A_CHORDS,'drop',2),...part(KING_A,KING_A_ROOTS,KING_A_CHORDS,'drop',2),
      ...part(KING_B,KING_B_ROOTS,KING_B_CHORDS,'drop'),...part(KING_A,KING_A_ROOTS,KING_A_CHORDS,'drop',2),
    ]},
    boss:{bpm:140,bars:[
      ...part(TOCCATA,TOCCATA_ROOTS,TOCCATA_CHORDS,'build'),
      ...part(FUGUE,FUGUE_ROOTS,FUGUE_CHORDS,'drop',2),...part(FUGUE,FUGUE_ROOTS,FUGUE_CHORDS,'drop',2),
      ...part(TOCCATA,TOCCATA_ROOTS,TOCCATA_CHORDS,'drop'),...part(FUGUE,FUGUE_ROOTS,FUGUE_CHORDS,'drop',2),
    ]},
  };

  let ctx=null,out=null,pumped=null,echo=null,noise=null;
  let timer=0,track=TRACKS.waves,queued=null,bar=0,step=0,nextTime=0,wave=1;

  function connect(context,destination){
    ctx=context;
    const squash=ctx.createDynamicsCompressor();squash.threshold.value=-12;squash.ratio.value=4;squash.attack.value=.004;squash.release.value=.14;
    out=ctx.createGain();out.gain.value=.62;const makeup=ctx.createGain();makeup.gain.value=1.9;out.connect(squash);squash.connect(makeup);makeup.connect(destination);
    // Bass, chords and lead run through a gain that ducks on every kick.
    pumped=ctx.createGain();pumped.connect(out);
    echo=ctx.createDelay(1);echo.delayTime.value=.34;const feedback=ctx.createGain(),wet=ctx.createGain();feedback.gain.value=.36;wet.gain.value=.3;
    echo.connect(feedback);feedback.connect(echo);echo.connect(wet);wet.connect(pumped);
    noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  }
  function envelope(at,peak,length,attack=.004){
    const gain=ctx.createGain();gain.gain.setValueAtTime(.0001,at);gain.gain.linearRampToValueAtTime(peak,at+attack);gain.gain.setValueAtTime(peak,at+Math.max(attack,length*.45));gain.gain.exponentialRampToValueAtTime(.0008,at+length);
    return gain;
  }
  function filter(type,frequency,q=.7){const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=q;return f;}
  function saw(at,frequency,length,peak,{type='sawtooth',spread=[0],from=2400,to=900,send=false,attack}={}){
    const gain=envelope(at,peak,length,attack),low=filter('lowpass',from,1.4);
    low.frequency.setValueAtTime(from,at);low.frequency.exponentialRampToValueAtTime(to,at+length);low.connect(gain);gain.connect(pumped);if(send)gain.connect(echo);
    for(const cents of spread){const osc=ctx.createOscillator();osc.type=type;osc.frequency.value=frequency;osc.detune.value=cents;osc.connect(low);osc.start(at);osc.stop(at+length+.02);}
  }
  function hiss(at,length,peak,type,frequency){
    const source=ctx.createBufferSource(),f=filter(type,frequency),gain=ctx.createGain();source.buffer=noise;
    gain.gain.setValueAtTime(peak,at);gain.gain.exponentialRampToValueAtTime(.0008,at+length);source.connect(f);f.connect(gain);gain.connect(out);source.start(at,Math.random()*.4,length+.02);
    return {f,gain};
  }
  function kick(at,soft){
    const osc=ctx.createOscillator(),gain=ctx.createGain();osc.frequency.setValueAtTime(soft?120:170,at);osc.frequency.exponentialRampToValueAtTime(44,at+.09);
    gain.gain.setValueAtTime(soft?.55:.95,at);gain.gain.exponentialRampToValueAtTime(.001,at+.3);osc.connect(gain);gain.connect(out);osc.start(at);osc.stop(at+.32);
    if(!soft){hiss(at,.012,.25,'highpass',3000);pumped.gain.cancelScheduledValues(at);pumped.gain.setValueAtTime(.28,at);pumped.gain.linearRampToValueAtTime(1,at+.2);}
  }
  function clap(at,peak=.34){for(const late of [0,.011,.023])hiss(at+late,late===.023?.17:.02,peak,'bandpass',1700);}

  function playStep(section,index,at,sixteenth){
    const {notes,roots,chords,mode,octave,last}=section,drop=mode==='drop',build=mode==='build',half=index<8?0:1;
    const name=notes[index];
    if(name!=='-'&&name!=='.'){
      let hold=1;while(index+hold<16&&notes[index+hold]==='-')hold++;
      const base=pitch(name),length=hold*sixteenth;
      if(drop){
        saw(at,base*octave,Math.max(.14,length*.96),.15,{spread:[-14,0,14],from:5200,to:2000,send:true});
        saw(at,base*octave/2,Math.max(.12,length*.8),.09,{type:'square',from:2200,to:700});
      }else saw(at,base*(build?octave:1),Math.max(.16,length*1.1),build?.17:.2,{type:build?'sawtooth':'triangle',spread:build?[-8,8]:[0],from:build?1500+index*90:2600,to:700,send:true});
    }
    // Drums: four on the floor, claps on two and four, open hats between the kicks.
    if(index%4===0&&!(build&&last))kick(at,!drop&&mode==='pluck');
    if(index%8===4&&mode!=='pluck'&&!(build&&last))clap(at);
    if(index%4===2)hiss(at,drop?.12:.05,drop?.17:.09,'highpass',7600);
    if(drop&&index%2===1)hiss(at,.028,.06,'highpass',9500);
    // Rolling bass on the off-beats leaves room for the kick.
    if(mode!=='pluck'&&index%4!==0)saw(at,pitch(roots[half]),sixteenth*.92,drop?.3:.17,{from:drop?760:380,to:130});
    else if(mode==='pluck'&&index%8===0)saw(at,pitch(roots[half]),sixteenth*6,.2,{type:'triangle',from:500,to:200});
    if(index%8===0)for(const note of chords[half])saw(at,pitch(note),sixteenth*7.8,drop?.045:.032,{spread:[-9,9],from:drop?2300:900,to:drop?1300:600,attack:.03});
    // The last bar of a build: snare roll and a rising sweep into the drop.
    if(build&&last){
      if(index%2===0||index>=8)clap(at,.1+index*.016);
      if(index===0){const sweep=hiss(at,sixteenth*16,.001,'bandpass',500);sweep.gain.gain.cancelScheduledValues(at);sweep.gain.gain.setValueAtTime(.01,at);sweep.gain.gain.linearRampToValueAtTime(.24,at+sixteenth*15.5);sweep.gain.gain.linearRampToValueAtTime(.0008,at+sixteenth*16);sweep.f.frequency.setValueAtTime(500,at);sweep.f.frequency.exponentialRampToValueAtTime(7500,at+sixteenth*16);}
    }
    if(drop&&index===0&&bar&&track.bars[bar-1].mode!=='drop')hiss(at,1.5,.26,'highpass',4200);
  }
  function advance(until){
    while(nextTime<until){
      if(step===0&&queued){track=queued;queued=null;bar=0;}
      const sixteenth=60/(track.bpm+(track===TRACKS.waves?(wave-1)*4:0))/4;
      playStep(track.bars[bar],step,nextTime,sixteenth);nextTime+=sixteenth;
      if(++step===16){step=0;bar=(bar+1)%track.bars.length;}
    }
  }
  function begin(at){track=TRACKS.waves;queued=null;bar=step=0;wave=1;nextTime=at;pumped.gain.cancelScheduledValues(0);pumped.gain.value=1;out.gain.cancelScheduledValues(0);out.gain.setValueAtTime(.62,at);}
  function start(context,destination){
    if(timer)return;
    if(ctx!==context)connect(context,destination);
    begin(ctx.currentTime+.06);
    // After a stall (locked phone, hidden tab) carry on from now instead of rushing through the missed beats.
    const tick=()=>{if(ctx.state==='running'){if(nextTime<ctx.currentTime-.1)nextTime=ctx.currentTime+.05;advance(ctx.currentTime+.16);}};
    timer=setInterval(tick,40);tick();
  }
  function stop(){
    if(!timer)return;clearInterval(timer);timer=0;
    out.gain.cancelScheduledValues(ctx.currentTime);out.gain.setTargetAtTime(0,ctx.currentTime,.08);
  }
  // Changes land on the next bar line.
  function setTrack(name){if(TRACKS[name]!==track)queued=TRACKS[name];else queued=null;}
  function setWave(value){wave=value;}
  // Offline rendering, used to check levels.
  function render(context,destination,seconds,name='waves'){connect(context,destination);begin(0);track=TRACKS[name];advance(seconds);}
  return {start,stop,setTrack,setWave,render};
})();
