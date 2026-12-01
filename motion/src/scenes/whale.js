// A paper marionette. The keel, flukes and moving flipper share the whale's pivot.
const title = 'Rạp cá voi';
const steps = [
  `board:name=${title},size=720/480,bg=f6eacb`,
  'add:ellipse,name=Sun,at=468/176,size=255/255,fill=f5af56',
  'add:ellipse,name=SunRim,at=468/176,size=271/271,fill=none,stroke=d79760,stroke_width=1',
  'add:text,name=Heading,text=RẠP CÁ VOI,at=30/48,align=left,font_size=35,font_weight=900,fill=1d4651',
  'add:text,name=Subtitle,text=Sân khấu giấy,at=32/81,align=left,font_size=16,fill=5f7067',
  'add:group,name=Puppet,at=355/228',
  'add:path,name=HeadString,parent=Puppet,pts=-102/-42|-102/-360,closed=0,fill=none,stroke=877b69,stroke_width=1.3',
  'add:path,name=TailString,parent=Puppet,pts=155/-29|155/-360,closed=0,fill=none,stroke=877b69,stroke_width=1.3',
  'add:path,name=Flukes,parent=Puppet,at=134/-12,pts=-19/12|6/-8|18/-37|50/-70|78/-68|65/-43|43/-22|77/-31|106/-25|82/-6|46/3|18/5|-5/25,smooth=0.72,fill=287680,stroke=194e59,stroke_width=3',
  'add:path,name=Body,parent=Puppet,pts=-176/-12|-156/-45|-116/-63|-65/-65|-20/-55|26/-36|71/-11|108/-7|149/-25|148/-5|118/21|66/47|3/63|-69/65|-124/53|-163/32,smooth=0.86,fill=linear:53aaa8/276976@175,stroke=194e59,stroke_width=3',
  'add:path,name=BackHighlight,parent=Puppet,pts=-102/-55|-77/-56|-49/-52|-36/-48,closed=0,smooth=1,fill=none,stroke=8cc6ad,stroke_width=2.5',
  ...[[-53,-36],[-41,-39],[-32,-32],[-19,-34],[-10,-26]].map(([x,y], i) =>
    `add:ellipse,name=Freckle${i},parent=Puppet,at=${x}/${y},size=4/2.7,rot=14,fill=add0ac`),
  'add:path,name=Belly,parent=Puppet,pts=-174/1|-142/17|-107/17|-67/11|-26/21|4/39|50/48|8/62|-65/64|-126/51|-162/30,smooth=0.82,fill=f7dfac',
  ...Array.from({ length: 6 }, (_, i) => {
    const x = -153 + i * 19;
    return `add:path,name=Pleat${i},parent=Puppet,pts=${x}/19|${x + 13}/34|${x + 29}/44,closed=0,smooth=1,fill=none,stroke=b19972,stroke_width=1.5,clip=Belly`;
  }),
  'add:path,name=Flipper,parent=Puppet,at=-13/15,pts=-10/-9|10/-12|35/2|68/35|75/52|59/52|26/35|4/18,smooth=0.85,fill=226271,stroke=194e59,stroke_width=3',
  'add:ellipse,name=Eye,parent=Puppet,at=-117/-17,size=11/11,fill=193f4b',
  'add:ellipse,name=Catchlight,parent=Eye,at=-1.4/-2,size=3/3,fill=fff5d7',
  'add:path,name=Brow,parent=Puppet,pts=-131/-27|-122/-32|-114/-32,closed=0,smooth=1,fill=none,stroke=194e59,stroke_width=2.3',
  'add:group,name=Spray,parent=Puppet,at=-72/-65,opacity=0',
  ...[-44, -26, -10, 12, 28, 47].map((x, i) =>
    `add:path,name=Jet${i},parent=Spray,pts=0/0|${Math.round(x * 0.35)}/-29|${x}/${-54 + Math.abs(x) * 0.5},closed=0,smooth=1,fill=none,stroke=368c95,stroke_width=3`),
  'add:group,name=Drops,parent=Spray',
  ...[-51, -25, 6, 34, 55].map((x, i) =>
    `add:ellipse,name=Drop${i},parent=Drops,at=${x}/${-73 + Math.abs(x) * 0.6},size=5/10,rot=${x},fill=398d94`),
];

// Each strip overhangs both sides so its scalloped edge can shift without exposing a seam.
for (const [i, [y, fill]] of [[313, '9fc6af'], [347, '62a398'], [390, '347d80'], [432, '205461']].entries()) {
  const crest = Array.from({ length: 24 }, (_, j) => `${-110 + j * 44}/${j % 2 ? -9 - i : 8}`);
  steps.push(`add:path,name=Sea${i},at=0/${y},pts=${crest.join('|')}|946/240|-110/240,smooth=0.8,fill=${fill}`);
  for (const [j, x] of [76 + i * 23, 460 - i * 47].entries()) {
    steps.push(`add:path,name=Ripple${i}_${j},parent=Sea${i},pts=${x}/17|${x + 12}/14|${x + 26}/17|${x + 38}/16,closed=0,smooth=1,fill=none,stroke=f6eacb,opacity=0.45,stroke_width=1.5`);
  }
}
steps.push(
  'anim:Tide,dur=5,loop=loop',
  'key:Tide,Puppet.y,0=228,2.5=209,5=228',
  'key:Tide,Puppet.rotation,0=-2,2.5=2,5=-2',
  'key:Tide,Flukes.rotation,0=-8,2.1=8,5=-8',
  'key:Tide,Flipper.rotation,0=3,2.8=-14,5=3',
  ...[-18, 22, -31, 37].map((x, i) => `key:Tide,Sea${i}.x,0=0,2.5=${x},5=0`),
  'anim:Spout,dur=1.65,loop=once',
  'key:Spout,Spray.opacity,0=0,0.12=1,0.96=1,1.65=0',
  'key:Spout,Spray.scale_y,0=0.05,0.52=1.24,1=0.9,1.65=0.35',
  'key:Spout,Drops.y,0=17,0.55=-14,1.65=56',
  'event:Spout,at=0.18,name=spout',
  'machine:Main', 'input:Main,spout,type=trigger',
  'state:Main,Swimming,anim=Tide,layer=sea', 'state:Main,Quiet,layer=breath',
  'state:Main,Breathing,anim=Spout,layer=breath', 'go:Main,Quiet>Breathing,when=spout',
  'go:Main,Breathing>Quiet', 'on:board,click,fire=spout',
);

export const whale = { id: 'whale', title, note: 'Một con rối cá voi bơi giữa bốn lớp sóng giấy. Bấm vào sân khấu để cá phun nước.', ops: steps.join(';') };
