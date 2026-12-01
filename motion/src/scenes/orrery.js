// A brass orrery. Each carrier turns around the same spindle at its own rate.
const title = 'Đồng hồ thiên thực';
const steps = [
  `board:name=${title},size=720/480,bg=linear:182d38/0d1b27@140`,
  'add:text,name=Heading,text=Đồng hồ,at=30/49,align=left,font_size=39,font_weight=800,fill=f5dfaa',
  'add:text,name=Subheading,text=thiên thực,at=30/91,align=left,font_size=39,font_weight=800,fill=f5dfaa',
  'add:group,name=Gearbox,at=106/219',
  'add:ellipse,name=Housing,parent=Gearbox,size=143/143,fill=none,stroke=6d7164,stroke_width=1',
  'add:ellipse,name=HousingLip,parent=Gearbox,size=135/135,fill=122530,stroke=445955,stroke_width=1',
  'add:group,name=Dial,at=453/239',
  'add:ellipse,name=Case,parent=Dial,size=420/420,fill=linear:aa8852/e5c98e/816545@120,shadow=4/6/10/00000044',
  'add:ellipse,name=Face,parent=Dial,size=413/413,fill=radial:243f4b/122533',
  'add:ellipse,name=Rim,parent=Dial,size=391/391,fill=none,stroke=a48a62,stroke_width=1',
];
// Alternating tooth tips and roots make a visible gear mesh. Opposite rotation
// and inverse tooth counts keep the smaller wheel moving faster.
for (const [i, [x, teeth, r]] of [[-19, 16, 33], [30, 10, 20.625]].entries()) {
  const rim = [];
  for (let t = 0; t < teeth; t++) {
    for (const [phase, scale] of [[0, 0.88], [0.18, 1], [0.52, 1], [0.7, 0.88]]) {
      const a = (t + phase) * 2 * Math.PI / teeth;
      rim.push(`${Math.round(Math.cos(a) * r)}/${Math.round(Math.sin(a) * r)}`);
    }
  }
  steps.push(
    `add:group,name=Gear${i},parent=Gearbox,at=${x}/0`,
    `add:path,name=Teeth${i},parent=Gear${i},pts=${rim.join('|')},fill=${i ? 'b59662' : '867c60'}`,
    `add:ellipse,name=Bore${i},parent=Gear${i},size=${r * 1.32}/${r * 1.32},fill=152a34`,
    ...[0, 60, 120].map((a, j) => `add:rect,name=Spoke${i}_${j},parent=Gear${i},size=${r * 1.5}/3,rot=${a},fill=b3a077`),
    `add:ellipse,name=Pin${i},parent=Gear${i},size=8/8,fill=e0c794`,
  );
}
// Two concentric graduated scales and four engraved cardinal marks.
for (const [i, [diameter, dash, colour, weight]] of [[401, '1/8', 'b8a37b', 4], [380, '1/24', 'd1b780', 6]].entries()) {
  steps.push(`add:ellipse,name=Scale${i},parent=Dial,size=${diameter}/${diameter},fill=none,stroke=${colour},stroke_width=${weight},dash=${dash}`);
}
for (const [i, [x, y, label]] of [[0, -171, 'B'], [171, 0, 'Đ'], [0, 171, 'N'], [-171, 0, 'T']].entries()) {
  steps.push(`add:text,name=Compass${i},parent=Dial,at=${x}/${y},text=${label},font_size=11,fill=e8cd95`);
}
for (const [i, [x, y, size]] of [[-142,-68,5],[-72,-112,3],[46,-141,7],[108,-88,3],[125,73,5],[54,124,3],[-107,92,6],[-59,81,3],[31,66,4],[12,-79,5]].entries()) {
  steps.push(`add:star,name=Star${i},parent=Dial,at=${x}/${y},size=${size}/${size},sides=4,inner=0.23,fill=c5bc98`);
}
for (const [i, [radius, angle, colour, size]] of [[149, -39, 'e6805f', 33], [109, 121, '70c1bb', 24], [68, -119, 'ccb079', 13]].entries()) {
  steps.push(
    `add:ellipse,name=Track${i},parent=Dial,size=${radius * 2}/${radius * 2},fill=none,stroke=666f68,stroke_width=1`,
    `add:group,name=Carrier${i},parent=Dial,rot=${angle}`,
    `add:path,name=Arm${i},parent=Carrier${i},pts=-16/0|${radius}/0,closed=0,stroke=b39562,stroke_width=${3 - 0.5 * i}`,
    `add:ellipse,name=Socket${i},parent=Carrier${i},at=${radius}/0,size=${size + 6}/${size + 6},fill=0d1b27,stroke=b39562,stroke_width=1`,
    `add:ellipse,name=Planet${i},parent=Carrier${i},at=${radius}/0,size=${size}/${size},fill=linear:${colour}/${colour}/495657@145`,
  );
}
steps.push(
  'add:ellipse,name=SaturnRing,parent=Planet0,size=55/13,rot=12,fill=none,stroke=edce9b,stroke_width=2',
  'add:ellipse,name=Corona,parent=Dial,size=130/130,fill=radial:ffd07c99/f7bb6444/f7bb6400,opacity=0',
  'add:ellipse,name=SunRays,parent=Dial,size=85/85,fill=none,stroke=d7af64,stroke_width=7,dash=1/6',
  'add:ellipse,name=Sun,parent=Dial,size=65/65,fill=linear:ffe2a2/f1b85f@145,stroke=fadd91,stroke_width=2',
  'add:ellipse,name=Occulter,parent=Dial,at=-70/0,size=63/63,fill=1b303c,clip=Sun',
  'add:path,name=Rule,pts=32/330|188/330,closed=0,stroke=a99169,stroke_width=1',
  'add:text,name=Legend,text=Chu kỳ quỹ đạo,at=32/350,align=left,font_size=15,fill=d8c8a6',
);
for (const [i, [colour, duration]] of [['e6805f', 24], ['70c1bb', 12], ['ccb079', 8]].entries()) {
  steps.push(
    `add:ellipse,name=Swatch${i},at=39/${380 + i * 23},size=9/9,fill=${colour}`,
    `add:text,name=Period${i},at=56/${380 + i * 23},text=${duration} giây,align=left,font_size=13,fill=abbaae`,
  );
}
steps.push(
  'anim:Clockwork,dur=24,loop=loop',
  'key:Clockwork,Gear0.rotation,0=0~linear,24=1800',
  'key:Clockwork,Gear1.rotation,0=0~linear,24=-2880',
  'key:Clockwork,Carrier0.rotation,0=-39~linear,24=321',
  'key:Clockwork,Carrier1.rotation,0=121~linear,24=-599',
  'key:Clockwork,Carrier2.rotation,0=-119~linear,24=961',
  'anim:Eclipse,dur=4.5,loop=once',
  'key:Eclipse,Occulter.x,0=-70,1.7=0,2.7=0,4.5=70',
  'key:Eclipse,Corona.opacity,0=0,1.7=1,2.7=1,4.5=0',
  'key:Eclipse,SunRays.scale,0=1,1.7=1.18,2.7=1.18,4.5=1',
  'event:Eclipse,at=1.7,name=totality',
  'machine:Main', 'input:Main,eclipse,type=trigger',
  'state:Main,Turning,anim=Clockwork,layer=orbits', 'state:Main,Clear,layer=sun',
  'state:Main,Transit,anim=Eclipse,layer=sun', 'go:Main,Clear>Transit,when=eclipse',
  'go:Main,Transit>Clear', 'on:board,click,fire=eclipse',
);

export const orrery = { id: 'orrery', title, note: 'Ba hành tinh quay quanh mặt số bằng đồng theo ba chu kỳ. Bấm để xem đĩa tối đi qua Mặt Trời và vành nhật hoa hiện ra.', ops: steps.join(';') };
