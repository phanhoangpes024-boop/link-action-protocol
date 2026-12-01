// Sample projects, written in the same ops an agent writes. They feed the home page, the manifest examples,
// /examples.txt and the tests (INV-9).
import { whale } from './scenes/whale.js';
import { orrery } from './scenes/orrery.js';
import { bridge } from './scenes/bridge.js';

const ti = [
  'board:name=Ti,size=480/480,bg=linear:fdf6e3/f1e3c4@180',
  'add:ellipse,name=Shadow,at=240/404,size=170/22,fill=1f2430,opacity=0.12',
  'add:group,name=Char,at=240/400',
  'add:ellipse,name=FootL,parent=Char,at=-42/-10,size=54/28,fill=1b6f66',
  'copy:FootL,name=FootR,mirror=x',
  'add:bone,name=ArmL,parent=Char,at=-98/-128,rot=24,length=64',
  'add:rect,name=ArmL_Hand,parent=ArmL,size=28/72,radius=14,offset=0/30,fill=23a091',
  'copy:ArmL,name=ArmR,mirror=x',
  'add:group,name=Antenna,parent=Char,at=0/-226',
  'add:path,name=Stalk,parent=Antenna,pts=0/6|0/-40,closed=0,stroke=1f8f83,stroke_width=6',
  'add:ellipse,name=Ball,parent=Antenna,at=0/-46,size=22/22,fill=f7c948',
  'add:ellipse,name=Body,parent=Char,at=0/-122,size=224/212,fill=linear:3fcfbd/1f8f83@180,shadow=0/10/18/1f243033',
  'add:rect,name=Gloss,parent=Body,at=-58/-56,size=30/190,rot=24,radius=15,fill=ffffff,opacity=0.22,clip=Body',
  'add:ellipse,name=Belly,parent=Body,at=0/40,size=132/104,fill=ffffff,opacity=0.35',
  'add:group,name=Face,parent=Body,at=0/-18',
  'add:group,name=Eyes,parent=Face,at=0/-12',
  'add:ellipse,name=EyeL,parent=Eyes,at=-38/0,size=46/54,fill=ffffff',
  'add:ellipse,name=EyeL_Pupil,parent=EyeL,at=3/4,size=24/28,fill=1f2430',
  'add:ellipse,name=EyeL_Shine,parent=EyeL_Pupil,at=5/-6,size=8/8,fill=ffffff',
  'copy:EyeL,name=EyeR,mirror=x',
  'add:ellipse,name=CheekL,parent=Face,at=-68/24,size=30/16,fill=f7a8b8,opacity=0.75',
  'copy:CheekL,name=CheekR,mirror=x',
  'add:path,name=Mouth,parent=Face,at=0/30,pts=-20/-2|0/9|20/-2|0/4,smooth=1,fill=7a2e3b',
  'add:group,name=Bubble,at=240/56,opacity=0',
  'add:rect,name=BubbleBox,parent=Bubble,size=320/72,radius=24,fill=ffffff,shadow=0/6/14/1f243026',
  'add:polygon,name=BubbleTail,parent=Bubble,sides=3,at=0/42,size=26/18,rot=180,fill=ffffff',
  'add:text,name=Caption,parent=Bubble,text=Xin chào!,font_size=21,wrap=290,fill=ink',
  'anim:Idle,dur=3,loop=loop',
  'preset:breathe,node=Char,anim=Idle,amount=0.025',
  'preset:sway,node=Antenna,anim=Idle,amount=7',
  'preset:blink,node=Eyes,anim=Blink,every=3.6',
  'anim:Talk,dur=0.36,loop=loop',
  'key:Talk,Mouth.pts,0=-20/-2|0/9|20/-2|0/4,0.18=-15/-4|0/17|15/-4|0/-5,0.36=-20/-2|0/9|20/-2|0/4',
  'key:Talk,Bubble.opacity,0=1,0.36=1',
  'preset:wave,node=ArmR,anim=Wave,dur=1.4',
  'event:Wave,at=0.3,name=hi',
  'preset:jump,node=Char,anim=Happy,amount=46,dur=0.9',
  'key:Happy,Mouth.pts,0=-20/-2|0/9|20/-2|0/4,0.2=-24/-4|0/20|24/-4|0/1,0.75=-24/-4|0/20|24/-4|0/1,0.9=-20/-2|0/9|20/-2|0/4',
  'machine:Main',
  'input:Main,talk,type=bool',
  'input:Main,wave,type=trigger',
  'input:Main,happy,type=trigger',
  'input:Main,lookX,type=number',
  'input:Main,lookY,type=number',
  'input:Main,caption,type=text,value=Xin chào! Mình là Tí.',
  'state:Main,Idle,anim=Idle,layer=body',
  'state:Main,Rest,layer=arm',
  'state:Main,Waving,anim=Wave,layer=arm',
  'go:Main,Rest>Waving,when=wave,fade=0.1',
  'go:Main,Waving>Rest,fade=0.2',
  'state:Main,Blinking,anim=Blink,layer=blink',
  'state:Main,Calm,layer=fun',
  'state:Main,Jumping,anim=Happy,layer=fun,enter=jump',
  'go:Main,Calm>Jumping,when=happy',
  'go:Main,Jumping>Calm,fade=0.1',
  'state:Main,Quiet,layer=mouth',
  'state:Main,Talking,anim=Talk,layer=mouth',
  'go:Main,Quiet>Talking,when=talk,fade=0.08',
  'go:Main,Talking>Quiet,when=!talk,fade=0.15',
  'on:Body,click,fire=happy',
  'on:ArmR,click,fire=wave',
  'on:board,move,follow=lookX/lookY',
  'bind:EyeL_Pupil.x,input=lookX,from=-1/1,to=-7/7,mode=add',
  'bind:EyeR_Pupil.x,input=lookX,from=-1/1,to=-7/7,mode=add',
  'bind:EyeL_Pupil.y,input=lookY,from=-1/1,to=-6/6,mode=add',
  'bind:EyeR_Pupil.y,input=lookY,from=-1/1,to=-6/6,mode=add',
  'bind:Caption.text,input=caption',
].join(';');

// A two-bone arm: the outline is skinned to the bones and IK makes the hand reach the goal, which follows the pointer.
const arm = [
  'board:name=Robot arm,size=480/360,bg=linear:243042/171c28@180',
  'add:ellipse,name=Glow,at=300/170,size=130/130,fill=radial:2bb3a366/2bb3a300',
  'add:group,name=Goal,at=300/170',
  'add:star,name=GoalMark,parent=Goal,sides=4,size=30/30,inner=0.3,fill=none,stroke=f7c948,stroke_width=3',
  'add:group,name=Rig,at=120/300',
  'add:bone,name=Upper,parent=Rig,rot=-70,length=120',
  'add:bone,name=Lower,parent=Upper,at=120/0,rot=60,length=110',
  'add:ellipse,name=Elbow,parent=Lower,size=26/26,fill=f7c948',
  'add:group,name=Hand,parent=Lower,at=110/0',
  'add:rect,name=ClawA,parent=Hand,at=12/-9,size=28/9,radius=4,rot=-25,fill=ff7a59',
  'copy:ClawA,name=ClawB,mirror=y',
  'add:ellipse,name=Palm,parent=Hand,size=28/28,fill=ff7a59',
  'add:path,name=Limb,parent=Rig,pts=15/5.5|34.6/-51.3|50/-102|97.3/-110.5|151.5/-120.1|163.2/-134.3|147.3/-143.7|93.1/-134.2|32/-123.5|6.4/-61.5|-15/-5.5|-5.5/15,smooth=1,fill=linear:3fcfbd/1f8f83@90,shadow=0/8/14/00000055,skin=Upper/Lower',
  'order:Limb,to=back',
  'add:rect,name=Base,parent=Rig,at=0/16,size=110/30,radius=10,fill=9aa5b1,shadow=0/6/12/00000066',
  'add:ellipse,name=Shoulder,parent=Rig,size=32/32,fill=f7c948',
  'constrain:Lower,type=ik,target=Goal',
  'anim:Spin,dur=4,loop=loop',
  'key:Spin,GoalMark.rotation,0=0~linear,4=360',
  'anim:Grab,dur=0.5,loop=once',
  'key:Grab,ClawA.rotation,0=-25,0.2=8,0.5=-25',
  'key:Grab,ClawB.rotation,0=25,0.2=-8,0.5=25',
  'event:Grab,at=0.2,name=grabbed',
  'machine:Main',
  'input:Main,gx,type=number,value=0.25',
  'input:Main,gy,type=number,value=-0.0556',
  'input:Main,grab,type=trigger',
  'state:Main,Turning,anim=Spin,layer=goal',
  'state:Main,Open,layer=claw',
  'state:Main,Grabbing,anim=Grab,layer=claw',
  'go:Main,Open>Grabbing,when=grab',
  'go:Main,Grabbing>Open',
  'on:board,move,follow=gx/gy',
  'on:board,click,fire=grab',
  'bind:Goal.x,input=gx,from=-1/1,to=0/480',
  'bind:Goal.y,input=gy,from=-1/1,to=0/360',
  'bind:Glow.x,input=gx,from=-1/1,to=0/480',
  'bind:Glow.y,input=gy,from=-1/1,to=0/360',
].join(';');

const ball = [
  'board:name=Ball,size=400/300,bg=sky',
  'add:ellipse,name=Shadow,at=200/262,size=70/12,fill=1f2430,opacity=0.15',
  'add:ellipse,name=Ball,at=200/230,size=60/60,fill=orange',
  'preset:jump,node=Ball,anim=Bounce,amount=140',
  'anim:Bounce,loop=loop',
].join(';');

const button = [
  'board:name=Button,size=360/200,bg=ffffff',
  'add:group,name=Btn,at=180/100',
  'add:rect,name=Face,parent=Btn,size=200/64,radius=32,fill=3b82f6',
  'add:text,name=Label,parent=Btn,text=Like,font_size=26,fill=ffffff',
  'anim:Hover,dur=0.2,loop=once',
  'key:Hover,Btn.scale,0=1,0.2=1.06',
  'key:Hover,Face.fill,0=3b82f6,0.2=1e3a8a',
  'anim:Press,dur=0.15,loop=once',
  'key:Press,Btn.scale,0=1.06,0.15=0.94',
  'key:Press,Face.fill,0=1e3a8a,0.15=1e3a8a',
  'machine:Main',
  'input:Main,hover,type=bool',
  'input:Main,down,type=bool',
  'state:Main,Normal',
  'state:Main,Hovered,anim=Hover',
  'state:Main,Pressed,anim=Press',
  'go:Main,Normal>Hovered,when=hover',
  'go:Main,Hovered>Normal,when=!hover,fade=0.15',
  'go:Main,Hovered>Pressed,when=down',
  'go:Main,Pressed>Hovered,when=!down,fade=0.1',
  'on:Btn,enter,set=hover:1',
  'on:Btn,leave,set=hover:0',
  'on:Btn,down,set=down:1',
  'on:Btn,up,set=down:0',
].join(';');

// Built skeleton first: the bones of an animal, a part drawn on each bone, layers for depth (far legs and ears
// behind), a walk with planted feet and a tail that swings after the body.
const cat = [
  'board:name=Mèo Mun,size=640/420,bg=fdf6e3',
  'skeleton:animal,at=330/392,height=300',
  'layer:Ears,below=Head',
  'part:Tail1,name=TailA,thick=26,fill=f2994a,stroke=ink,stroke_width=4',
  'part:Tail2,name=TailB,thick=22,fill=f2994a,stroke=ink,stroke_width=4',
  'part:Tail3,name=TailC,thick=18,fill=fff3e0,stroke=ink,stroke_width=4',
  'part:ShoulderR,name=LegFR,thick=30,fill=d9822b,stroke=ink,stroke_width=4',
  'part:ElbowR,name=PawFR,thick=26,fill=d9822b,stroke=ink,stroke_width=4',
  'part:HipR,name=LegBR,thick=38,fill=d9822b,stroke=ink,stroke_width=4',
  'part:KneeR,name=PawBR,thick=26,fill=d9822b,stroke=ink,stroke_width=4',
  'part:Spine,name=Body,shape=ellipse,thick=118,over=44,fill=f2994a,stroke=ink,stroke_width=4',
  'part:Spine,name=Belly,shape=ellipse,thick=50,over=-10,fill=fff3e0,at=110/26',
  'part:ShoulderL,name=LegFL,thick=30,fill=f2994a,stroke=ink,stroke_width=4',
  'part:ElbowL,name=PawFL,thick=26,fill=f2994a,stroke=ink,stroke_width=4',
  'part:HipL,name=LegBL,thick=38,fill=f2994a,stroke=ink,stroke_width=4',
  'part:KneeL,name=PawBL,thick=26,fill=f2994a,stroke=ink,stroke_width=4',
  'part:Neck,name=Head,shape=ellipse,thick=124,over=14,fill=f2994a,stroke=ink,stroke_width=4',
  'add:group,name=Face,parent=Neck,at=58/0,rot=60',
  'add:polygon,name=EarB,parent=Face,sides=3,at=-26/-50,size=46/52,rot=-12,fill=d9822b,stroke=ink,stroke_width=4,layer=Ears',
  'add:polygon,name=EarF,parent=Face,sides=3,at=18/-56,size=46/52,rot=14,fill=f2994a,stroke=ink,stroke_width=4,layer=Ears',
  'add:ellipse,name=Muzzle,parent=Face,at=34/18,size=50/36,fill=fff3e0',
  'add:group,name=Eyes,parent=Face',
  'add:ellipse,name=EyeB,parent=Eyes,at=8/-8,size=13/19,fill=ink',
  'add:ellipse,name=EyeF,parent=Eyes,at=38/-10,size=15/21,fill=ink',
  'add:ellipse,name=Nose,parent=Face,at=54/10,size=12/9,fill=e5484d',
  'add:path,name=Mouth,parent=Face,pts=40/22|46/27|52/22,closed=0,stroke=ink,stroke_width=3,fill=none',
  'preset:blink,node=Eyes,anim=Blink,every=3.5',
  'gait:Walk,type=walk,dur=0.9',
  'spring:Walk,node=Tail1,stiff=0.35',
  'anim:Idle,dur=2.4,loop=loop',
  'key:Idle,Tail1.rotation,0=-160,1.2=-140,2.4=-160',
  'key:Idle,Spine.scale_y,0=1,1.2=1.04,2.4=1',
  'spring:Idle,node=Tail2,stiff=0.3',
  'machine:Main',
  'input:Main,walk,type=bool',
  'state:Main,Sitting,anim=Idle,layer=body',
  'state:Main,Walking,anim=Walk,layer=body',
  'go:Main,Sitting>Walking,when=walk,fade=0.2',
  'go:Main,Walking>Sitting,when=!walk,fade=0.3',
  'state:Main,Blinking,anim=Blink,layer=eyes',
  'on:Char,enter,set=walk:1',
  'on:Char,leave,set=walk:0',
].join(';');

export const SAMPLES = [
  { id: 'ti', title: 'Tí, nhân vật biết nói', note: 'Thở, chớp mắt, nhìn theo chuột, nói kèm bong bóng thoại, vẫy tay, nhảy. State machine 5 lớp, sự kiện, đổ bóng, mặt nạ.', ops: ti },
  whale, orrery, bridge,
  { id: 'arm', title: 'Tay máy theo chuột', note: 'Hai xương với IK: bàn tay với tới chỗ con trỏ, thân tay uốn theo xương (skin). Bấm để kẹp.', ops: arm },
  { id: 'ball', title: 'Quả bóng nảy', note: 'Một chuyển động có sẵn: nén, bật, rơi.', ops: ball },
  { id: 'button', title: 'Nút bấm có trạng thái', note: 'Rê chuột thì phồng lên, bấm thì lún xuống.', ops: button },
  { id: 'cat', title: 'Mèo Mun, dựng xương trước', note: 'Bộ xương thú 4 chân, vẽ từng phần lên xương, chia lớp cho chân xa và tai, dáng đi chân bám đất, đuôi lắc theo quán tính. Rê chuột vào để mèo đi.', ops: cat },
];
export const SAMPLE = Object.fromEntries(SAMPLES.map((s) => [s.id, s]));

// Each sample is also a read-only project at a fixed id, so the manifest examples and the home page open a real
// project page. Editing a sample makes a copy.
import { apply, emptyDoc } from './core/ops.js';
for (const s of SAMPLES) {
  const r = apply(emptyDoc(), s.ops);
  if (r.issues.length) throw new Error(`sample ${s.id}: ${r.issues[0].message}`);
  s.doc = r.doc;
  s.pid = ('sample' + s.id).padEnd(12, '2').slice(0, 12);
  s.w = r.doc.board.w;
  s.h = r.doc.board.h;
}
// Characters drawn by an image model and rigged by rig.js from the sheet the import page offers. Their ops are far
// longer than a link, so they are projects only (no create link in the manifest).
import { readFileSync } from 'node:fs';
import { traceLineArt } from './core/trace.js';
import { autoRig } from './core/rig.js';
import { decodePng } from './images.js';
export const SHEET_SAMPLE = '/img/sheet-sample.png', SHEET_BODY = '/img/sheet-body.png', SHEET_CLOTHES = '/img/sheet-clothes.png';
const traced = (file) => traceLineArt(decodePng(readFileSync(new URL(`../public${file}`, import.meta.url))));
export const DRAWN = [
  { id: 'bi', title: 'Bi, vẽ bằng AI', note: 'Hai bảng: thân trần và quần áo. LAP Motion dựng xương, gắn thân, bọc da, mặc bộ đồ và làm sẵn 10 hoạt ảnh: nói, đi, nhảy, vẫy tay, suy nghĩ, chỉ tay...', ops: autoRig(traced(SHEET_BODY), { name: 'Bi', clothes: [traced(SHEET_CLOTHES)] }).ops, sheet: SHEET_BODY, clothes: SHEET_CLOTHES },
];
for (const s of DRAWN) {
  const r = apply(emptyDoc(), s.ops, { post: true });
  if (r.issues.length) throw new Error(`sample ${s.id}: ${r.issues[0].message}`);
  s.doc = r.doc;
  s.pid = ('sample' + s.id).padEnd(12, '2').slice(0, 12);
  s.w = r.doc.board.w;
  s.h = r.doc.board.h;
}
export const SAMPLE_BY_PID = Object.fromEntries([...SAMPLES, ...DRAWN].map((s) => [s.pid, s]));
