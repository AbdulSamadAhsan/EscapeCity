/** Original procedural electronic background score; no third-party music used. */
const fs=require('node:fs');
const filename=process.argv[2]||'trailer-output/music.wav';
const SR=22050, LENGTH=240, N=SR*LENGTH, b=Buffer.allocUnsafe(44+N*2);
b.write('RIFF',0,'ascii');b.writeUInt32LE(36+N*2,4);b.write('WAVE',8,'ascii');
b.write('fmt ',12,'ascii');b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
b.writeUInt32LE(SR,24);b.writeUInt32LE(SR*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);
b.write('data',36,'ascii');b.writeUInt32LE(N*2,40);
const midi=n=>440*Math.pow(2,(n-69)/12), TAU=2*Math.PI;
const chords=[[45,52,57],[41,48,53],[48,55,60],[43,50,55]];
const melody=[69,72,76,72,67,69,72,64,65,69,72,69,64,67,69,72];
for(let i=0;i<N;i++){
 const t=i/SR, c=chords[Math.floor(t/8)%4], beat=t%0.5;
 let sample=0;
 for(const key of c){const f=midi(key);sample+=.034*(Math.sin(TAU*f*t)+.25*Math.sin(TAU*2*f*t));}
 sample+=.17*Math.exp(-5*beat)*Math.sin(TAU*midi(c[0]-12)*t);
 const step=Math.floor(t*2)%16, sec=(t*2)%1, freq=midi(melody[step]);
 sample+=.078*Math.exp(-3.4*sec)*Math.sin(TAU*freq*t);
 sample+=.095*Math.exp(-28*beat)*Math.sin(TAU*64*t);
 const fade=Math.max(0,Math.min(1,t/2,(LENGTH-t)/3));
 b.writeInt16LE(Math.max(-32767,Math.min(32767,Math.round(sample*27000*fade))),44+i*2);
}
fs.writeFileSync(filename,b);console.log('Generated original music:',filename);
