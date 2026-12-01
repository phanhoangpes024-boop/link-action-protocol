// A screen-printed view from the Red River. The train passes behind the near truss.
const title = 'Qua cầu Long Biên';
const steps = [
  `board:name=${title},size=720/480,bg=linear:e79676/f8c58c/f8dca2@180`,
  'add:rect,name=NightSky,at=360/200,size=720/410,fill=linear:233050/685772/ac737e@180,opacity=0',
  'add:ellipse,name=Sun,at=519/122,size=116/116,fill=ffdc96',
  'add:ellipse,name=Moon,at=519/122,size=51/51,fill=f3debe,opacity=0',
  'add:path,name=Cloud,pts=-40/109|192/109|250/114|152/117|-40/116,fill=f8cba8',
  'add:path,name=CloudHigh,pts=345/72|462/70|498/73|605/74|554/77|372/77,fill=e9b59c',
  'add:group,name=Flock,at=130/100',
  ...[[0, 0], [33, -13], [58, -7]].map(([x, y], i) =>
    `add:path,name=Bird${i},parent=Flock,at=${x}/${y},pts=-8/-3|-3/-2|0/1|3/-3|8/-5,smooth=0.8,closed=0,fill=none,stroke=715f5e,stroke_width=1.5`),
  'add:path,name=FarBank,pts=-9/261|31/246|64/248|94/227|118/231|158/219|182/230|217/224|255/244|297/222|323/227|361/215|395/226|440/216|479/222|502/208|543/217|590/204|663/215|722/199|733/318|-9/318,fill=ab7973',
  'add:rect,name=River,at=360/398,size=720/198,fill=linear:729a93/477b79/275760@180',
  'add:rect,name=DarkWater,at=360/398,size=720/198,fill=linear:514d69/243957@180,opacity=0',
];
for (const [i, [y, width, x]] of [[309, 97, 522], [318, 69, 500], [331, 115, 514], [343, 56, 534], [358, 89, 501], [376, 65, 530], [394, 34, 513]].entries()) {
  steps.push(`add:ellipse,name=Glint${i},at=${x}/${y},size=${width}/3,fill=f3ca99,opacity=0.7`);
}
for (const [i, x] of [62, 311, 560].entries()) {
  steps.push(
    `add:path,name=Pier${i},at=${x}/280,pts=-16/0|16/0|12/50|20/55|18/62|-21/62|-21/55|-13/51,fill=485e62`,
    `add:path,name=PierLight${i},at=${x}/280,pts=4/0|15/0|11/50|19/55|6/56,fill=8a8a76`,
  );
}
steps.push(
  'add:group,name=Train,at=299/244',
  'add:rect,name=Coach,parent=Train,at=-82/0,size=131/34,radius=5,fill=af4e40,stroke=483f45,stroke_width=2',
  'add:path,name=Engine,parent=Train,pts=-11/-17|70/-17|90/-9|106/8|106/16|-11/16,fill=c45c42,stroke=483f45,stroke_width=2',
  'add:path,name=CabGlass,parent=Train,pts=58/-12|69/-12|88/-3|93/2|58/2,fill=ffe4a3',
  'add:rect,name=Stripe,parent=Train,at=-23/9,size=246/4,fill=eebc82',
  'add:rect,name=Chassis,parent=Train,at=-20/18,size=243/6,fill=41454c',
  'add:ellipse,name=Lamp,parent=Train,at=100/7,size=6/6,fill=ffe4a3',
  'add:path,name=Beam,parent=Train,pts=102/5|202/-1|202/24|102/9,fill=linear:ffe7a180/ffe7a100@90,opacity=0',
);
for (let i = 0; i < 10; i++) {
  steps.push(`add:rect,name=Window${i},parent=Train,at=${-135 + i * 19 + (i > 5 ? 10 : 0)}/-5,size=12/11,radius=2,fill=${i % 3 ? 'f5d897' : '876d61'}`);
}
steps.push('add:rect,name=Track,at=360/275,size=724/11,fill=384f53');
// Between piers each span dips at its ends. The diagonals meet the same joints as the upper chord.
for (let span = 0; span < 4; span++) {
  const x = 62 + (span - 1) * 249;
  const top = [250, 221, 194, 188, 194, 221, 250];
  const joints = top.map((y, i) => `${i * 41.5}/${y}`);
  const braces = top.flatMap((y, i) => [`${i * 41.5}/${y}`, `${i * 41.5}/268`]);
  steps.push(
    `add:path,name=Braces${span},at=${x}/0,pts=${braces.join('|')},closed=0,fill=none,stroke=485955,stroke_width=3.5`,
    `add:path,name=Chord${span},at=${x}/0,pts=${joints.join('|')},closed=0,fill=none,stroke=344e50,stroke_width=6`,
    `add:path,name=Edge${span},at=${x}/-2,pts=${joints.join('|')},closed=0,fill=none,stroke=ab9678,stroke_width=1.5`,
  );
}
steps.push(
  'add:group,name=Boat,at=600/398',
  'add:path,name=Hull,parent=Boat,pts=-39/-4|-15/0|20/0|41/-6|28/7|-20/8,fill=293f48',
  'add:path,name=Canopy,parent=Boat,pts=-19/-2|-13/-12|9/-12|15/-2,fill=bb785b',
  'add:path,name=Wake,parent=Boat,pts=-41/9|-85/12|-55/13,fill=a3aca0',
  'add:text,name=Heading,text=Qua cầu Long Biên,at=30/412,align=left,font_size=37,font_weight=800,fill=ffebc5',
  'add:text,name=Subtitle,text=Sông Hồng · Hà Nội,at=32/449,align=left,font_size=15,fill=e1daba',
  'anim:Journey,dur=12,loop=loop',
  'key:Journey,Train.x,0=299~linear,6.55=910~hold,6.56=-210~linear,12=299',
  'key:Journey,Flock.x,0=130,6=174,12=130',
  'key:Journey,Flock.y,0=100,6=91,12=100',
  'key:Journey,Boat.x,0=600,6=633,12=600',
  'key:Journey,Boat.rotation,0=-2,3=2,6=-2,9=2,12=-2',
  ...[0, 1, 2, 3, 4, 5, 6].map(i => `key:Journey,Glint${i}.scale_x,0=1,3=${i % 2 ? 0.55 : 1.28},6=1,9=${i % 2 ? 1.28 : 0.55},12=1`),
  'anim:Night,dur=1.4,loop=once',
  ...[['NightSky', 0, 1], ['DarkWater', 0, 1], ['Sun', 1, 0], ['Moon', 0, 1], ['Beam', 0, 1]].map(([n, a, b]) => `key:Night,${n}.opacity,0=${a},1.4=${b}`),
  'machine:Main', 'input:Main,twilight,type=trigger',
  'state:Main,Crossing,anim=Journey,layer=traffic', 'state:Main,Day,layer=light',
  'state:Main,AfterDark,anim=Night,layer=light', 'go:Main,Day>AfterDark,when=twilight',
  'go:Main,AfterDark>Day,when=twilight,fade=1.4', 'on:board,click,fire=twilight',
);

export const bridge = { id: 'bridge', title, note: 'Tàu đi qua các nhịp cầu, bên dưới là thuyền và vệt nắng trên sông Hồng. Bấm để chuyển giữa hoàng hôn và đêm có trăng.', ops: steps.join(';') };
