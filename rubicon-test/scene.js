// Rubicon test scene: a deterministic, frame-by-frame paper theatre. window.renderFrame(t) -> JPEG data URL
import * as THREE from 'three';
import {SVGLoader} from 'three/addons/loaders/SVGLoader.js';
import {feature} from 'topojson-client';
const Q=new URLSearchParams(location.search), W=+(Q.get('w')||1920), H=Math.round(W*9/16), SAMPLES=+(Q.get('s')||12), DUR=15;
let seed=7; const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), lerp=(a,b,t)=>a+(b-a)*t;
const ss=(a,b,t)=>{t=clamp((t-a)/(b-a));return t*t*(3-2*t)};
const back=(a,d,t)=>{t=clamp((t-a)/d);const c=1.9;return t<=0?0:1+(c+1)*(t-1)**3+c*(t-1)**2};

// ---------- geography -> table units
const S=4,K=.722, X=lon=>(lon-12.3)*K*S, Z=lat=>-(lat-43.2)*S;
const B={x0:-12.4,x1:9.6,z0:-11.4,z1:9.4};
const stage=new THREE.Group(); stage.position.set(-.29,0,-3.14); stage.rotation.y=-44.2*Math.PI/180; stage.updateMatrixWorld();
const L2W=(x,y,z)=>stage.localToWorld(new THREE.Vector3(x,y,z));
const riverX=z=>.10*Math.sin(z*2.6)+.05*Math.sin(z*5.3+1)-.043;
const RZ0=1.75,RZ1=-1.12;
const ROME=[X(12.49),Z(41.89)];

// ---------- textures
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function noiseTex(size,base,amp,fib){const c=cv(size,size),g=c.getContext('2d');g.fillStyle=base;g.fillRect(0,0,size,size);
  for(let i=0;i<160;i++){const x=rnd()*size,y=rnd()*size,r=size*(.03+rnd()*.13),d=rnd()<.5;
    for(const ox of[-size,0,size])for(const oy of[-size,0,size]){const q=g.createRadialGradient(x+ox,y+oy,0,x+ox,y+oy,r);q.addColorStop(0,d?`rgba(70,35,5,${amp})`:`rgba(255,245,215,${amp})`);q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(x+ox-r,y+oy-r,2*r,2*r)}}
  for(let i=0;i<fib;i++){g.strokeStyle=rnd()<.5?'rgba(60,35,10,.10)':'rgba(255,250,230,.13)';g.lineWidth=.6+rnd();const x=rnd()*size,y=rnd()*size,a=rnd()*6.3,l=6+rnd()*22;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(a)*l,y+Math.sin(a)*l,x+Math.cos(a+.6)*l*1.6,y+Math.sin(a+.6)*l*1.6);g.stroke()}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
function woodTex(){const c=cv(2048,2048),g=c.getContext('2d');for(let p=0;p<6;p++){const x=p*342,b=26+rnd()*12;g.fillStyle=`rgb(${b*1.9|0},${b*1.08|0},${b*.6|0})`;g.fillRect(x,0,342,2048);
  for(let i=0;i<150;i++){g.strokeStyle=rnd()<.6?`rgba(12,5,2,${.08+rnd()*.25})`:`rgba(150,90,45,${rnd()*.12})`;g.lineWidth=.5+rnd()*2.5;const u=x+rnd()*342,a=rnd()*9;g.beginPath();for(let y=0;y<=2048;y+=64)g.lineTo(clamp(u+a*Math.sin(y*.003+p)+3*Math.sin(y*.011+i),x+2,x+340),y);g.stroke()}
  g.fillStyle='#080302';g.fillRect(x,0,4,2048)}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}

const land=feature(...await fetch('node_modules/world-atlas/land-10m.json').then(r=>r.json()).then(j=>[j,j.objects.land]));
const rings=[];for(const f of land.features||[land])for(const p of f.geometry.type=='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates)for(const r of p)if(r.some(([a,b])=>a>5&&a<19&&b>39&&b<48))rings.push(r);
await document.fonts.load('600 40px Cinzel');
const rivers={Po:[[7.7,45.05],[8.3,45.15],[9.0,45.08],[9.7,45.08],[10.3,44.95],[10.9,45.03],[11.5,44.92],[12.1,44.97],[12.5,44.96]],Adige:[[11.1,46.1],[10.95,45.6],[11.05,45.4],[11.6,45.15],[12.3,45.15]],Arno:[[11.7,43.82],[11.72,43.6],[11.55,43.58],[11.4,43.76],[10.9,43.7],[10.28,43.68]],Tiber:[[12.1,43.5],[12.35,43.1],[12.4,42.75],[12.2,42.6],[12.55,42.2],[12.47,41.9],[12.24,41.74]]};
const cities=[['ROMA',12.49,41.89,1.7,'r'],['RAVENNA',12.2,44.42,.8,'l'],['ARIMINVM',12.57,44.06,.8,'r'],['MEDIOLANVM',9.19,45.46,.9,'r'],['GENVA',8.93,44.41,.8,'r'],['FLORENTIA',11.25,43.77,.8,'l'],['AQVILEIA',13.37,45.77,.8,'l'],['ANCONA',13.51,43.62,.8,'l'],['NEAPOLIS',14.25,40.95,.8,'l'],['PISAE',10.4,43.72,.7,'r'],['MVTINA',10.93,44.65,.7,'r']];
const roadW=[[12.57,44.06],[13.0,43.85],[12.75,43.62],[12.75,43.2],[12.72,42.9],[12.55,42.5],[12.45,42.25],[12.49,41.89]].map(([a,b])=>[X(a),Z(b)]);
function drawInk(g,x0,z0,s,cut){ // vector ink layer in table units
  g.setTransform(s,0,0,s,-x0*s,-z0*s);g.lineJoin=g.lineCap='round';
  const coast=()=>{g.beginPath();for(const r of rings){r.forEach(([a,b],i)=>i?g.lineTo(X(a),Z(b)):g.moveTo(X(a),Z(b)));g.closePath()}};
  g.fillStyle='rgba(62,112,116,.62)';g.fillRect(B.x0,B.z0,B.x1-B.x0,B.z1-B.z0);
  for(const[w,a]of[[1.1,.10],[.8,.12],[.5,.16]]){coast();g.strokeStyle=`rgba(190,215,195,${a})`;g.lineWidth=w;g.stroke()}
  for(let i=3;i>0;i--){coast();g.strokeStyle='rgba(22,55,60,.5)';g.lineWidth=.14*i+.012;g.stroke();coast();g.strokeStyle='rgb(116,150,138)';g.lineWidth=.14*i-.012;g.stroke()}
  g.save();coast();g.clip();g.clearRect(B.x0,B.z0,30,30);coast();g.strokeStyle='rgba(120,75,25,.28)';g.lineWidth=.5;g.stroke();g.lineWidth=.22;g.stroke();
  // provinces: a warm wash south of the Rubicon, green-grey in Gaul
  g.restore();coast();g.strokeStyle='#33210f';g.lineWidth=.035;g.stroke();
  g.save();coast();g.clip();
  g.strokeStyle='rgba(45,92,104,.85)';for(const k in rivers){const r=rivers[k].map(([a,b])=>[X(a),Z(b)]);const c=new THREE.CatmullRomCurve3(r.map(p=>new THREE.Vector3(p[0],0,p[1]))).getPoints(140).map((p,i)=>[p.x+.05*Math.sin(i*.55),p.z+.05*Math.sin(i*.41+1)]);for(let i=1;i<c.length;i++){g.lineWidth=.02+.05*i/c.length;g.beginPath();g.moveTo(...c[i-1]);g.lineTo(...c[i]);g.stroke()}}
  g.restore();
  // mountains
  seed=99;const hill=(x,z,h)=>{g.fillStyle='rgba(205,176,124,.95)';g.strokeStyle='rgba(60,38,18,.85)';g.lineWidth=.022;g.beginPath();g.moveTo(x-h*.7,z);g.quadraticCurveTo(x-h*.25,z-h*.55,x-.02,z-h);g.quadraticCurveTo(x+h*.3,z-h*.5,x+h*.75,z);g.fill();g.stroke();g.lineWidth=.014;for(let i=0;i<5;i++){const u=i/5;g.beginPath();g.moveTo(x+h*.12+u*h*.42,z-h*(.85-u*.72));g.lineTo(x+h*.05+u*h*.4,z-h*(.45-u*.42));g.stroke()}};
  const range=(pts,n,sp,h)=>{const o=[];for(let i=0;i<n;i++){const u=i/(n-1)*(pts.length-1),k=Math.min(pts.length-2,u|0),f=u-k;o.push([X(lerp(pts[k][0],pts[k+1][0],f))+(rnd()-.5)*sp,Z(lerp(pts[k][1],pts[k+1][1],f))+(rnd()-.5)*sp,h*(.7+rnd()*.6)])}o.sort((a,b)=>a[1]-b[1]).forEach(a=>hill(...a))};
  range([[7.8,44.3],[8.6,44.6],[9.4,44.5],[10.2,44.3],[11,44.1],[11.45,43.98]],26,.45,.4);
  range([[12.35,43.45],[12.95,43.1],[13.25,42.6],[13.6,42.1],[14.1,41.7],[14.8,41.2]],26,.55,.45);
  range([[7.6,45.75],[8.6,46.15],[9.8,46.1],[10.9,46.05],[12.2,46.2],[13.4,46.3]],46,1.0,.62);
  // via Flaminia
  g.strokeStyle='rgba(90,40,20,.7)';g.lineWidth=.03;g.setLineDash([.12,.09]);g.beginPath();roadW.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.stroke();g.setLineDash([]);
  // Rubicon
  for(const[c,w]of[['#24424b',.10],['#3f8a9c',.065]]){g.strokeStyle=c;for(let i=0;i<60;i++){const a=lerp(RZ0,RZ1,i/60),b=lerp(RZ0,RZ1,(i+1)/60),p=L2W(riverX(a),0,a),q=L2W(riverX(b),0,b);g.lineWidth=w*(.25+.75*Math.min(1,i/35));g.beginPath();g.moveTo(p.x,p.z);g.lineTo(q.x,q.z);g.stroke()}}
  const txt=(s,x,z,h,col,al='left',sp=0,rot=0)=>{g.save();g.translate(x,z);g.rotate(rot);g.scale(.01,.01);g.font=`600 ${h*100}px Cinzel`;g.letterSpacing=sp*100+'px';g.textAlign=al;g.fillStyle=col;g.fillText(s,0,0);g.restore()};
  for(const[n,a,b,h,al]of cities){const x=X(a),z=Z(b),r=.055*h+.03;g.fillStyle='#7c2015';g.strokeStyle='#2c1a0c';g.lineWidth=.02;g.beginPath();g.arc(x,z,r,0,7);g.fill();g.stroke();if(n=='ROMA'){txt('RO',x-.12,z+1.0,.62,'#7c2015','right',.08);txt('MA',x+.24,z+1.0,.62,'#7c2015','left',.08)}else txt(n,x+(al=='r'?.16:-.16),z+.08,.25*h,'#2c1a0c',al=='r'?'left':'right',.015)}
  txt('GALLIA CISALPINA',X(9.35),Z(44.83),.36,'rgba(70,40,18,.75)','left',.16);
  txt('ITALIA',X(11.75),Z(42.95),.5,'rgba(120,32,20,.75)','center',.4,.75);
  txt('MARE HADRIATICVM',X(13.35),Z(44.5),.40,'rgba(232,226,196,.75)','left',.12,.62);
  txt('MARE TYRRHENVM',X(9.75),Z(42.2),.46,'rgba(232,226,196,.75)','left',.12,.35);
  txt('RVBICO',X(11.72),Z(44.13),.34,'#96261a','center',.06,-.79);
  g.strokeStyle='#4a2c12';for(const[o,w]of[[.3,.06],[.45,.02],[.75,.02]]){g.lineWidth=w;g.strokeRect(B.x0+o,B.z0+o,B.x1-B.x0-2*o,B.z1-B.z0-2*o)}
  // compass rose
  g.save();g.translate(-8.2,4.6);for(let i=0;i<16;i++){g.save();g.rotate(i*Math.PI/8);const l=i%4==0?1.35:i%2==0?.95:.6;for(const q of[1,-1]){g.fillStyle=q>0?'#e2cf9f':'#5a2417';g.beginPath();g.moveTo(0,0);g.lineTo(q*l*.12,-l*.25);g.lineTo(0,-l);g.fill()}g.restore()}g.strokeStyle='#e2cf9f';g.lineWidth=.02;for(const r of[.72,.8]){g.beginPath();g.arc(0,0,r,0,7);g.stroke()}g.restore();
  if(cut){g.clearRect(cut.x0,cut.z0,cut.w,cut.w)}
}
// ---------- scene
const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(W,H);document.body.append(renderer.domElement);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color('#130a06');scene.fog=new THREE.Fog('#130a06',20,42);scene.add(stage);
const paper=noiseTex(1024,'#efe3c6',.035,2600),parch=noiseTex(2048,'#d9bd86',.075,5000);
const parchBump=noiseTex(1024,'#808080',.10,3500);parchBump.colorSpace='';
const table=new THREE.Mesh(new THREE.PlaneGeometry(80,80),new THREE.MeshStandardMaterial({map:woodTex(),roughness:.55}));table.material.map.repeat.set(5,5);table.rotation.x=-Math.PI/2;table.rotation.z=.03;table.position.y=-.05;table.receiveShadow=true;table.material.color.setScalar(3.2);scene.add(table);
const plane=(x0,z0,w,h,mat,y)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);m.rotation.x=-Math.PI/2;m.position.set(x0+w/2,y,z0+h/2);m.receiveShadow=true;scene.add(m);return m};
const BW=B.x1-B.x0,BH=B.z1-B.z0;parch.repeat.set(3,3*BH/BW);parchBump.repeat.set(7,7*BH/BW);
{const m=new THREE.Mesh(new THREE.BoxGeometry(BW,.04,BH),new THREE.MeshStandardMaterial({map:parch,bumpMap:parchBump,bumpScale:2,roughness:.92}));m.position.set((B.x0+B.x1)/2,-.02,(B.z0+B.z1)/2);m.receiveShadow=m.castShadow=true;scene.add(m)}
const inkMat=(c)=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=+(Q.get("an")||6);return new THREE.MeshStandardMaterial({map:t,transparent:true,roughness:.85,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4})};
const D={x0:-3.1,z0:-6,w:5.6};
{const c=cv(8192,Math.round(8192*BH/BW));drawInk(c.getContext('2d'),B.x0,B.z0,8192/BW,D);plane(B.x0,B.z0,BW,BH,inkMat(c),.001)
 const d=cv(4096,4096);drawInk(d.getContext('2d'),D.x0,D.z0,4096/D.w);plane(D.x0,D.z0,D.w,D.w,inkMat(d),.001)}

// paper pieces cut from SVG paths
const loader=new SVGLoader();const mats={};
const mat=(col,o={})=>mats[col+JSON.stringify(o)]??=new THREE.MeshStandardMaterial({color:col,map:paper,roughness:.9,side:THREE.DoubleSide,...o});
paper.repeat.set(1/70,1/70);
function cut(d,depth=1.1){const p=loader.parse(`<svg><path d="${d}"/></svg>`).paths[0];const sh=SVGLoader.createShapes(p);
  const g=new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:false,curveSegments:10});g.scale(1,-1,1);g.translate(0,100,0);
  // y flip inverts winding
  const ix=g.index;if(!ix){const a=g.attributes;for(const k in a){const v=a[k],n=v.itemSize,r=v.array;for(let i=0;i<v.count;i+=3)for(let j=0;j<n;j++){const q=r[(i+1)*n+j];r[(i+1)*n+j]=r[(i+2)*n+j];r[(i+2)*n+j]=q}}}
  g.computeVertexNormals();return g}
const piece=(geo,col,z,o)=>{const m=new THREE.Mesh(geo,mat(col,o));m.position.z=z;m.castShadow=m.receiveShadow=true;return m};
const circ=(x,y,r)=>`M${x-r},${y} a${r},${r} 0 1,0 ${2*r},0 a${r},${r} 0 1,0 ${-2*r},0Z`;
const INK='#33241f',RED='#a32a1c',GOLD='#c9973f',DEEP='#5e1913';
// legionary
const Lg={
 body:cut('M23,17 L22,13 C21,4 30,1 35,4 C38,6 38,9 38,10 L40.5,11.2 L38,12.2 L38.3,15.5 L36.5,19 L33,20 L40,24 L41,60 L43,63 L41,80 L41,93 L47,97 L47,100 L34,100 L35,82 L33,68 L28,80 L24,93 L29,97 L29,100 L16,100 L18,90 L21,76 L21,62 L20,60 L21,34 L20,26 L27,20 L20,19 Z'),
 crest:cut('M20,12 C16,1 26,-7 38,-2 C40,-1 40,1 39,3 C32,0 25,2 24,11 Z'),
 shield:cut('M27,27 C34,24 44,24 50,27 C52,42 52,60 50,75 C44,78 33,78 27,75 C25,60 25,42 27,27 Z'),
 trim:cut('M37.6,30 L39.4,30 L39.4,43 A5.5,5.5 0 0,1 43.6,48 L48,43 L46.5,51 L48,59 L43.4,54 A5.5,5.5 0 0,1 39.4,57 L39.4,72 L37.6,72 L37.6,57 A5.5,5.5 0 0,1 33.6,54 L29,59 L30.5,51 L29,43 L33.4,48 A5.5,5.5 0 0,1 37.6,43 Z',.7),
 pilum:cut('M20.4,100 L20.4,-14 L20.9,-14 L20.6,-32 L19.6,-35 L21.5,-40 L23.4,-35 L22.4,-32 L22.1,-14 L22.6,-14 L22.6,100 Z')};
const soldier=()=>{const g=new THREE.Group(),i=new THREE.Group();i.add(piece(Lg.pilum,'#6d4526',-1.6),piece(Lg.body,INK,0),piece(Lg.crest,RED,-.8),piece(Lg.shield,RED,2.2),piece(Lg.trim,GOLD,3.4));i.position.x=-32;const s=new THREE.Group();s.add(i);g.add(s);return g};
const HGT=.40;
const army=[];for(let r=0;r<7;r++)for(let c=0;c<9;c++){const s=soldier();const k=HGT/100*(.97+rnd()*.06);s.children[0].scale.setScalar(k);const z=.34-r*.23,x=-.60-c*.185-(r%2)*.07+(rnd()-.5)*.02;s.position.set(x,0,z+(rnd()-.5)*.03);s.userData={t:6.5+c*.12+r*.10+rnd()*.05,ph:rnd()*6};stage.add(s);army.push(s)}
// standards
const St={pole:cut('M29,100 L29,-32 L31,-32 L31,100 Z'),eagle:cut('M22,-28 L38,-28 L38,-31 L33,-32 L35,-38 C41,-38 46,-40 50,-44 L46,-45 L53,-49 L49,-50 L56,-55 L51,-56 L58,-63 C49,-62 41,-57 35,-50 C35,-53 36,-55 38,-56 L41,-55 L39,-59 C36,-62 31,-61 30,-57 C29,-54 28,-52 27,-50 C20,-58 12,-63 2,-64 L9,-57 L4,-56 L11,-51 L7,-49 L14,-46 L10,-44 C14,-40 19,-38 25,-38 L27,-32 L22,-31 Z'),
 flag:cut('M12,-28 L48,-28 L48,2 L42,-2 L36,3 L30,-2 L24,3 L18,-2 L12,2 Z'),bar:cut('M8,-31 L52,-31 L52,-28 L8,-28Z')};
const stds=[[-.52,.12,7.7,0],[-.98,-.33,7.9,1],[-1.25,.23,8.0,1]].map(([x,z,t,f])=>{const g=soldier();const i=g.children[0].children[0];i.remove(i.children[0]);i.add(piece(St.pole,'#6d4526',4.6));i.children.at(-1).position.x=22;const e=f?[piece(St.bar,GOLD,5),piece(St.flag,RED,5.8)]:[piece(St.eagle,GOLD,5.4,{metalness:.35,roughness:.45})];e.forEach(m=>{m.position.x=22;i.add(m)});g.children[0].scale.setScalar(HGT/100*1.03);g.position.set(x,0,z);g.userData={t,ph:rnd()*6};stage.add(g);army.push(g);return g});
// Caesar
const C={torso:cut('M26,23 L26,18 C22,15 21.5,8 25,5 C28.5,2.4 35,2.8 37,6.4 C37.8,8 37.4,9.4 38,10.8 L40.4,14 C40.6,14.8 39.4,15 38.8,15.1 L39,16.3 L38.4,17 L38.6,18.7 C38.4,20.2 36.5,20.6 34.4,20.2 L34,23.5 L39.5,26 C43.5,30 43.5,38 41.5,46 L42,51 L45.5,67 L21,67 L23,50 C20,42 19.5,30 22,26 Z'),
 leg:cut('M-5.5,0 L5.5,0 L4.8,14 C5.4,20 4,25 3.6,31 L9.5,35.5 L9.5,38 L-3.2,38 L-2.6,30 C-4.2,24 -4.6,16 -5,10 Z'),
 cloak:cut('M21,25 C29,21 38,24 39,28.5 C31,33 28,45 26,60 C24,77 13,91 -4,97 C3,82 -1,68 6,52 C11,41 13,30 21,25 Z'),
 fold:cut('M20,32 C15,45 12,62 8,82 C6,87 4,90 1,93 C5,80 4,68 9,54 C13,44 15,37 20,32 Z M26,34 C22,46 20,62 15,80 L12,84 C15,70 16,58 19,47 C21,41 23,37 26,34 Z',.6),
 arm:cut('M26,27 C31,25 36,27 38,31 L46,40 L59,37.5 L65,36.4 L66,37.6 L62,39.4 L64,41 L60,41.6 L47,46.5 C44,47 42,45.5 40,43.5 L28,35 C25,32 24,29 26,27 Z'),
 laurel:cut([[25,13,-70],[24.6,10,-50],[25.6,7,-30],[28,4.8,-5],[31,3.8,12],[34,4.4,30],[36.4,6.4,50]].map(([x,y,a])=>{a=a*Math.PI/180;const p=(u,v)=>`${x+u*Math.cos(a)-v*Math.sin(a)},${y+u*Math.sin(a)+v*Math.cos(a)}`;return`M${p(-2,0)} Q${p(0,-1.7)} ${p(2.9,-1.5)} Q${p(.6,.8)} ${p(-2,0)}Z`}).join(' '),.7),
 cuirass:cut('M25,26 L35,25.5 C40,28 41.8,33 41.4,38 C41,42 40.4,44 41,47.6 L23.6,47.6 C22.5,42 21,36 22,30 Z M33,32 C35,35 37,36 40,35.6 L40,36.8 C36,37.4 33.4,36 32,32.6 Z M34.5,39 L39,39.6 L39,40.4 L34.5,39.9 Z M34.5,42.4 L38.8,43 L38.8,43.8 L34.5,43.3 Z',.8),
 drape:cut('M20,27 C23,21.5 32,21.5 38,25 C40,27 39,30 36,31 C30,33 25,36 21,43 C18.5,38 18.5,31 20,27 Z',.8),
 skirt:cut([0,1,2,3,4].map(i=>`M${23.5+i*4},52 l2.8,0 l${.4+(i-1.5)*.35},11 l-1.8,2 l-1.8,-2 Z`).join(' ')+' M23,48 L41.6,48 L42,50.6 L23,50.6 Z',.7)};
const caesar=new THREE.Group(),cH=new THREE.Group(),cI=new THREE.Group();cI.position.x=-32;cH.scale.setScalar(.56/100);cH.add(cI);caesar.add(cH);
const leg=(x,z)=>{const h=new THREE.Group();h.position.set(x,38,z);const m=piece(C.leg,INK,0);m.position.y=-100;h.add(m);cI.add(h);return h};
const legB=leg(28,-1.4),legF=leg(35,1.4);const cloak=piece(C.cloak,RED,-3);const fold=piece(C.fold,DEEP,-1.8);
cI.add(cloak,fold,piece(C.torso,INK,0),piece(C.cuirass,'#8a5a34',1.3,{metalness:.35,roughness:.55}),piece(C.drape,RED,2.2),piece(C.skirt,GOLD,1.3),piece(C.laurel,GOLD,1.3,{metalness:.3,roughness:.5}));const arm=new THREE.Group();arm.position.set(31,70,2.4);const am=piece(C.arm,'#46322a',0);am.position.set(-31,-70,1);arm.add(am);cI.add(arm);
caesar.position.set(-.235,0,.12);stage.add(caesar);

// river strips
function strip(w,y,col,amp,ph,o){const n=160,pos=new Float32Array((n+1)*6),ix=[];for(let i=0;i<n;i++)ix.push(2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setIndex(ix);
  const uv=new Float32Array((n+1)*4);for(let i=0;i<=n;i++){uv.set([0,i*3,14,i*3],i*4)}g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  const m=new THREE.Mesh(g,mat(col,o));m.receiveShadow=m.castShadow=true;m.frustumCulled=false;stage.add(m);
  m.userData.up=(t,k)=>{m.visible=k>.01;for(let i=0;i<=n;i++){const u=i/n,z=lerp(RZ0,RZ1-.12,u),tp=(.25+.75*Math.min(1,u*1.7))*(1+.5*ss(.85,1,u)),x=riverX(z)*1,e=amp*Math.sin(u*70+ph+t*1.6),f=amp*Math.sin(u*63+ph*2+t*1.3);const yy=.004+y*k*(1+.25*Math.sin(u*40+t*2+ph));pos.set([x-(w/2*tp+e)*k,yy,z, x+(w/2*tp+f)*k,yy,z],i*6)}g.attributes.position.needsUpdate=true;g.computeVertexNormals()};return m}
const strips=[strip(.27,.010,'#123640',.008,0,{roughness:1,emissive:'#06283a'}),strip(.205,.022,'#1c5566',.010,2,{roughness:1,emissive:'#0b4560'}),strip(.13,.034,'#2f7f92',.011,4,{roughness:.8,emissive:'#14688a'}),strip(.026,.045,'#86bfc0',.010,5,{roughness:.6,emissive:'#2f7f96'})];
// ripples
const ripples=[0,1,2].map(i=>{const m=new THREE.Mesh(new THREE.TorusGeometry(1,.05,6,60),mat('#d7efe6',{transparent:true}).clone());m.rotation.x=-Math.PI/2;m.castShadow=false;stage.add(m);return m});
// paper hills and trees
const pops=[];const addPop=(g,t,par=stage)=>{g.userData.t=t;par.add(g);pops.push(g);return g};
function ridge(w,h,n,col,s,sd){seed=sd;let d='M0,100';for(let i=0;i<=n;i++){const x=i/n*w,e=Math.sin(Math.PI*i/n)**.6;d+=` L${x.toFixed(1)},${(100-h*e*(.55+.45*rnd())*(i%2?1:.72)).toFixed(1)}`}d+=` L${w},100Z`;const g=new THREE.Group(),m=piece(cut(d,1.6),col,0);m.position.x=-w/2;const q=new THREE.Group();q.scale.setScalar(s);q.add(m);g.add(q);return g}
const cyp=cut('M9,100 L9,92 C2,88 3,60 10,30 C17,60 18,88 11,92 L11,100Z'),pine=cut('M14,100 L15,62 C4,64 -4,58 2,52 C4,42 14,38 18,40 C26,36 34,44 34,51 C40,56 32,63 18,62 L18,100Z');
const tree=(geo,col,s)=>{const g=new THREE.Group(),q=new THREE.Group(),m=piece(geo,col,0);m.position.x=geo==cyp?-10:-16;q.scale.setScalar(s);q.add(m);g.add(q);return g};
[[1.55,-.75,170,62,'#6e6a4a',.0085,3,4.9],[1.35,-.38,150,46,'#857a4c',.0080,5,5.05],[1.6,.05,150,36,'#a08a50',.0078,8,5.2],[1.55,.55,130,22,'#b69a5c',.0080,11,5.35]].forEach(([x,z,w,h,c,s,sd,t])=>{const r=ridge(w,h,13,c,s,sd);r.position.set(x,0,z);addPop(r,t)});
[[.52,-.62,0,.0040],[.62,-.5,0,.0047],[.8,-.17,0,.0044],[.47,-.2,1,.0042],[1.05,.28,1,.0046],[.72,.33,0,.0036],[-.42,-1.05,1,.004],[-.75,-1.12,0,.0036],[-1.15,-1.1,1,.0042]].forEach(([x,z,k,s],i)=>{const r=tree(k?pine:cyp,k?'#4d5a37':'#3c4a34',s);r.position.set(x,0,z);addPop(r,5.2+i*.07)});
// waves + ship on the sea beyond the mouth
const waves=[];[['#1f4a55',-1.55],['#2d6470',-1.85],['#40808a',-2.15],['#295c69',-2.45]].forEach(([c,z],j)=>{let d='M0,100 L0,90';for(let i=0;i<14;i++)d+=` c6,-9 14,-10 17,-4 c-4,-1 -6,2 -3,4 l12,0`;d+=' L364,100Z';const g=new THREE.Group(),q=new THREE.Group(),m=piece(cut(d,1.5),c,0);m.position.x=-182;q.scale.setScalar(.0095);q.add(m);g.add(q);g.position.set(.5+(j%2)*.1,0,z);addPop(g,5.0+j*.1);waves.push(g)});
const ship=new THREE.Group();{const q=new THREE.Group();q.scale.setScalar(.0042);q.add(piece(cut('M0,74 C4,86 10,96 20,98 L88,98 C100,96 108,84 112,66 C104,72 98,80 88,82 L22,82 C12,82 6,78 0,74Z'),'#4a2c1a',0),piece(cut('M54,84 L54,8 L57,8 L57,84Z'),'#4a2c1a',-1.5),piece(cut('M26,18 L86,18 C92,34 92,50 86,66 L28,66 C36,50 34,34 26,18Z'),'#d9c493',1.5));q.children.forEach(m=>m.position.x=-56);ship.add(q);ship.position.set(1.12,.02,-2.0);addPop(ship,5.5)}

// Rome (49 BC: temples, walls, tenements — no Colosseum yet)
const rome=new THREE.Group();rome.position.set(ROME[0],0,ROME[1]);rome.scale.setScalar(.9);scene.add(rome);
const temple=(cols,w)=>{let d=`M-4,100 L-4,96 L-1,96 L-1,92 L2,92 L2,88 `;const step=(w-4)/cols;let s=d+`L${w-2},88 L${w-2},92 L${w+1},92 L${w+1},96 L${w+4},96 L${w+4},100Z `;for(let i=0;i<=cols;i++){const x=3+i*(w-10)/cols;s+=`M${x},88 L${x+.5},58 L${x-.6},56 L${x+4.6},56 L${x+3.5},58 L${x+4},88Z `}s+=`M-1,56 L-1,51 L${w+1},51 L${w+1},56Z M-3,50 L${w/2},34 L${w+3},50Z`;return s};
const wall=()=>{let d='M0,100 L0,74 ';for(let i=0;i<22;i++)d+=`l5,0 l0,5 l4,0 l0,-5 `;return d+'L198,100 L112,100 L112,90 C112,80 92,80 92,90 L92,100Z'};
const aque=()=>{let d='M0,100 L0,40 L260,40 L260,100 ';for(let i=12;i>=0;i--){const x=i*20+3;d+=`L${x+14},100 L${x+14},62 C${x+14},50 ${x},50 ${x},62 L${x},100 `}return d+'Z'};
const houses=(n,sd)=>{seed=sd;let d='',x=0;for(let i=0;i<n;i++){const w=12+rnd()*12,h=16+rnd()*26;d+=`M${x},100 L${x},${100-h} L${x-2},${100-h} L${x+w/2},${92-h} L${x+w+2},${100-h} L${x+w},${100-h} L${x+w},100Z `;x+=w*.92}return[d,x]};
const R=(d,col,z,s,t,w,dep=2)=>{const g=new THREE.Group(),q=new THREE.Group(),m=piece(cut(d,dep),col,0);m.position.x=-w/2;q.scale.setScalar(s);q.add(m);g.add(q);g.position.z=z;return addPop(g,t,rome)};
R(aque(),'#8d7448',-1.15,.0112,11.9,260);
{const h=ridge(150,34,9,'#7d7448',.011,21);h.position.set(-.1,0,-.9);addPop(h,12.0,rome)}
R(temple(6,70),'#ead9b0',-.72,.0135,12.15,70).position.y=.22;
{const[d,w]=houses(11,31);R(d,'#a5562f',-.48,.0125,12.2,w)}{const[d,w]=houses(9,44);R(d,'#c98d55',-.24,.0118,12.3,w)}
{const a=R(temple(4,46),'#f1e3bf',-.1,.0105,12.4,46);a.position.x=-.62;const b=R(temple(4,46),'#e5d2a4',-.02,.0088,12.45,46);b.position.x=.72}
R(wall(),'#b89a62',.18,.0112,12.5,198);
{const g=[[-1.5,.05],[1.45,-.15],[1.7,.2],[-1.75,-.4],[1.3,.35]];g.forEach(([x,z],i)=>{const r=tree(i%2?pine:cyp,i%2?'#4d5a37':'#3c4a34',.0072);r.position.set(x,0,z);addPop(r,12.4+i*.06,rome)})}

// crack: Caesar's foot -> Rome, following the road loosely
const foot=L2W(.03,0,.12);const cpts=[[foot.x,foot.z],[X(12.5),Z(43.72)],[X(12.72),Z(43.35)],[X(12.5),Z(42.95)],[X(12.68),Z(42.5)],[X(12.4),Z(42.2)],[ROME[0]+.02,ROME[1]+.1],[ROME[0]+.06,ROME[1]+1.25]].map(p=>new THREE.Vector3(p[0],0,p[1]));
seed=1234;const path=new THREE.CatmullRomCurve3(cpts).getSpacedPoints(110);path.forEach((p,i)=>{if(i&&i<110){p.x+=(rnd()-.5)*.17;p.z+=(rnd()-.5)*.06}});
const mkCrack=(pts,w0,start)=>{const len=[0];for(let i=1;i<pts.length;i++)len.push(len[i-1]+pts[i].distanceTo(pts[i-1]));const n=pts.length,js=pts.map(()=>[.5+rnd()*.9,.5+rnd()*.9]);
  const layers=[[2.5,.010,mat('#f0e2bd',{map:null})],[1.55,.014,mat('#3a0906',{map:null})],[.75,.017,new THREE.MeshStandardMaterial({color:'#c01c0c',emissive:'#ff2408',emissiveIntensity:1.5,side:THREE.DoubleSide})]].map(([k,y,m])=>{const g=new THREE.BufferGeometry(),pos=new Float32Array(n*6),nor=new Float32Array(n*6),ix=[];for(let i=0;i<n;i++){nor.set([0,1,0,0,1,0],i*6);if(i<n-1)ix.push(2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2)}g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setIndex(ix);const o=new THREE.Mesh(g,m);o.frustumCulled=false;o.receiveShadow=true;scene.add(o);return{k,y,pos,g,o}});
  return{len:len[n-1],start,up(L){for(const l of layers){l.o.visible=L>start;for(let i=0;i<n;i++){const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,q=Math.hypot(dx,dz)||1,s=len[i],ly=l.y+(start?0:.05*clamp(1.6-s/.13)),over=L-start-s;const w=w0*l.k*clamp(over/1.1)*(over>0?1:0)*Math.min(1,(len[n-1]-s)/.3+.12);
    let p=pts[i];if(over<0){let j=i;while(j>0&&len[j]>L-start)j--;p=pts[j]}
    l.pos.set([p.x-dz/q*w*js[i][0],ly,p.z+dx/q*w*js[i][0],p.x+dz/q*w*js[i][1],ly,p.z-dx/q*w*js[i][1]],i*6)}l.g.attributes.position.needsUpdate=true}}}};
const cracks=[mkCrack(path,.036,0)];{let acc=0;for(let i=1;i<path.length;i++){acc+=path[i].distanceTo(path[i-1]);if(i%8==4&&i<100){const a=(rnd()<.5?1:-1)*(.5+rnd()*.7),d=path[i+1].clone().sub(path[i-1]).normalize();let p=path[i].clone(),q=[p.clone()],an=Math.atan2(d.z,d.x)+a;const m=5+rnd()*8|0;for(let j=0;j<m;j++){an+=(rnd()-.5)*1.3;p=p.clone().add(new THREE.Vector3(Math.cos(an),0,Math.sin(an)).multiplyScalar(.07+rnd()*.07));q.push(p)}cracks.push(mkCrack(q,.017,acc))}}}

// candle
const candle=new THREE.Group();candle.position.copy(L2W(.55,0,-3.3));scene.add(candle);
{const wax=new THREE.MeshStandardMaterial({color:'#ead9ae',emissive:'#ff8a30',emissiveIntensity:.12,roughness:.5});const b=new THREE.Mesh(new THREE.CylinderGeometry(.17,.19,1.0,32),wax);b.position.y=.55;const br=new THREE.MeshStandardMaterial({color:'#8a6226',metalness:.8,roughness:.35});const d=new THREE.Mesh(new THREE.CylinderGeometry(.42,.34,.07,40),br);d.position.y=.035;const wk=new THREE.Mesh(new THREE.CylinderGeometry(.01,.012,.1,6),new THREE.MeshBasicMaterial({color:'#120804'}));wk.position.y=1.09;
 for(let i=0;i<9;i++){const h=.12+rnd()*.35,m=new THREE.Mesh(new THREE.CapsuleGeometry(.03,h,4,8),wax),a=rnd()*6.3;m.position.set(Math.cos(a)*.175,1.03-h/2,Math.sin(a)*.175);candle.add(m)}
 candle.add(b,d,wk);b.castShadow=true;d.receiveShadow=true}
const glowT=(()=>{const c=cv(256,256),g=c.getContext('2d'),q=g.createRadialGradient(128,128,0,128,128,128);q.addColorStop(0,'rgba(255,190,100,1)');q.addColorStop(.15,'rgba(255,140,50,.45)');q.addColorStop(.45,'rgba(255,100,25,.10)');q.addColorStop(1,'rgba(255,80,10,0)');g.fillStyle=q;g.fillRect(0,0,256,256);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t})();
const flameT=(()=>{const c=cv(128,256),g=c.getContext('2d');g.filter='blur(5px)';for(const[col,s]of[['rgba(255,120,20,.9)',1],['rgba(255,200,90,1)',.72],['rgba(255,250,225,1)',.45]]){g.fillStyle=col;g.beginPath();g.moveTo(64,240-215*s);g.bezierCurveTo(64+20*s,240-130*s,64+48*s,240-80*s,64+30*s,240-22*s);g.quadraticCurveTo(64,248,64-30*s,240-22*s);g.bezierCurveTo(64-48*s,240-80*s,64-14*s,240-130*s,64,240-215*s);g.fill()}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t})();
const spr=(t,c,b)=>{const m=new THREE.Sprite(new THREE.SpriteMaterial({map:t,color:c,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));candle.add(m);return m};
const glow=spr(glowT,new THREE.Color(1,1,1)),flame=spr(flameT,new THREE.Color(5,4.4,3.6));glow.position.y=1.24;flame.position.y=1.25;
// coins
{const g=new THREE.CylinderGeometry(.24,.24,.045,40),m=new THREE.MeshStandardMaterial({color:'#b98a3a',metalness:.85,roughness:.38});[[5.6,0,2.2],[5.65,1,2.23],[5.6,2,2.17],[6.2,0,2.6],[5.1,0,2.75],[-6.9,0,-.2],[-6.4,0,.25]].forEach(([x,k,z])=>{const c=new THREE.Mesh(g,m);c.position.set(x,.025+k*.046,z);c.castShadow=c.receiveShadow=true;scene.add(c)})}
// dust
const dustN=260,dg=new THREE.BufferGeometry(),dp=new Float32Array(dustN*3),d0=[];for(let i=0;i<dustN;i++)d0.push([rnd()*9-4.5,rnd()*2.2,rnd()*12-7,rnd()*6]);dg.setAttribute('position',new THREE.BufferAttribute(dp,3));const dust=new THREE.Points(dg,new THREE.PointsMaterial({map:glowT,size:.022,transparent:true,opacity:.55,depthWrite:false,blending:THREE.AdditiveBlending,color:'#ffc890'}));dust.frustumCulled=false;scene.add(dust);

// lights
const hemi=new THREE.HemisphereLight('#9fb4d8','#5a3418',.55);scene.add(hemi);
const spot=(col,ang,pen,size)=>{const l=new THREE.SpotLight(col,1,60,ang,pen,1.2);l.castShadow=true;l.shadow.mapSize.set(size,size);l.shadow.bias=-.0006;l.shadow.normalBias=.006;l.shadow.radius=3;scene.add(l,l.target);return l};
const cl=spot('#ff9a48',1.25,1,2048);cl.shadow.camera.near=.6;cl.shadow.camera.far=16;cl.target.position.copy(L2W(-.1,0,0));
const key=spot('#ffc98a',.85,.8,4096);key.shadow.camera.near=4;key.shadow.camera.far=30;
const fill=new THREE.DirectionalLight('#ffd7a6',.5);scene.add(fill,fill.target);
const cp=new THREE.PointLight('#ff8f3c',1,14,1.6);scene.add(cp);
const rg=new THREE.PointLight('#ff2a10',0,5,1.6);scene.add(rg);

// ---------- camera (monotone cubic keys)
const l=(x,y,z)=>L2W(x,y,z).toArray();
const keys=[ // t, position, target, fov
 [0,[-1.0,20.5,9.5],[-1.35,0,-1.2],38],
 [2.6,[-.6,15.0,6.6],[-1.0,0,-2.2],38],
 [5.3,l(.12,1.0,2.75),l(-.05,.12,0),36],
 [7.0,l(.02,.60,2.30),l(-.18,.21,-.1),36],
 [9.7,l(.0,.40,1.78),l(-.14,.285,.0),36],
 [10.7,l(.05,.39,1.70),l(-.10,.265,.05),36],
 [12.6,[1.7,4.9,7.6],[.35,0,1.2],38],
 [13.9,[1.6,3.1,10.3],[.5,.2,3.2],38],
 [15.3,[1.3,2.9,9.95],[.5,.2,3.2],38]];
const flat=keys.map(k=>[k[0],...k[1],...k[2],k[3]]);
const tang=flat.map((k,i)=>k.map((v,c)=>{if(!i||i==flat.length-1)return 0;const a=flat[i-1],b=flat[i+1],h0=k[0]-a[0],h1=b[0]-k[0],d0=(v-a[c])/h0,d1=(b[c]-v)/h1;if(d0*d1<=0)return 0;const w1=2*h1+h0,w2=h1+2*h0;return(w1+w2)/(w1/d0+w2/d1)}));
function cam(t){let i=0;while(i<flat.length-2&&t>flat[i+1][0])i++;const a=flat[i],b=flat[i+1],h=b[0]-a[0],u=clamp((t-a[0])/h),u2=u*u,u3=u2*u;return a.map((v,c)=>(2*u3-3*u2+1)*v+(u3-2*u2+u)*h*tang[i][c]+(3*u2-2*u3)*b[c]+(u3-u2)*h*tang[i+1][c])}
const camera=new THREE.PerspectiveCamera(38,16/9,.05,90);

// ---------- animation state
function setPop(g,t,d=.55){const k=back(g.userData.t,d,t),q=g.children[0];g.visible=t>g.userData.t;q.rotation.x=-(1-k)*1.5;return k}
const flick=t=>1+.05*Math.sin(t*11.3)+.035*Math.sin(t*17.9+1)+.03*Math.sin(t*5.1+2);
const STEP=9.7;
function update(t){
  const cold=ss(10.9,13.6,t),near=ss(3.3,5.4,t)*(1-ss(10.9,12.4,t)),f=flick(t);
  cl.position.copy(candle.position).add(new THREE.Vector3(.02*Math.sin(t*9),1.35+.02*Math.sin(t*13),.02*Math.cos(t*7)));
  cl.intensity=lerp(20,36,near)*f*lerp(1,.55,cold);cp.position.copy(cl.position);cp.position.y=1.75;cp.intensity=9*f*lerp(1,.6,cold);
  key.position.set(lerp(-7,-5,cold),13,lerp(3,8,cold));key.target.position.set(lerp(-1,.5,cold),0,lerp(-2,2.5,cold));
  key.color.set('#ffc07a').lerp(new THREE.Color('#8fb0e6'),cold);key.intensity=lerp(lerp(125,18,near),85,cold);
  hemi.intensity=lerp(.6,.5,near);
  if(t<12){fill.position.copy(L2W(1.2,2.2,4));fill.target.position.copy(L2W(-.3,.2,0));fill.color.set('#ffd7a6');fill.intensity=1.15*near}else{fill.position.set(2.5,2.2,14);fill.target.position.set(.5,.4,5);fill.color.set('#cfdcff');fill.intensity=1.9*ss(12.4,13.4,t)}
  flame.scale.set(.17*(1+.06*Math.sin(t*19)),.36*(1+.09*Math.sin(t*13)+.05*Math.sin(t*23)),1);flame.material.rotation=.07*Math.sin(t*3.1)+.04*Math.sin(t*8);glow.scale.setScalar(2.3*f*lerp(1,.8,cold));glow.material.opacity=.75;
  const rk=ss(3.2,5.0,t);strips.forEach(s=>s.userData.up(t,rk));
  for(const g of pops){setPop(g,t,.6);if(g.parent==stage){const c=ss(11.0,11.7,t);g.children[0].rotation.x-=c*1.55;if(c>.98)g.visible=false}}
  waves.forEach((w,j)=>w.position.x=.5+.05*Math.sin(t*1.1+j*1.7));ship.position.x=1.12+.03*(t-5);ship.rotation.z=.05*Math.sin(t*1.5);
  for(const s of army){setPop(s,t,.5);const a=ss(s.userData.t+.5,s.userData.t+1,t);s.children[0].rotation.z=a*.012*Math.sin(t*1.7+s.userData.ph)}
  // Caesar: pop up, silence, one step
  caesar.visible=t>5.6;cH.rotation.x=-(1-back(5.6,.65,t))*1.5;
  const u=ss(STEP,STEP+.42,t),dn=ss(STEP+.36,STEP+.62,t),lift=Math.sin(Math.PI*clamp((t-STEP)/.62));
  legF.rotation.z=.50*u-.20*dn;legB.rotation.z=-.36*dn-.05*u;
  caesar.position.x=-.235+.10*ss(STEP+.22,STEP+.66,t);caesar.position.y=.008*lift-.012*dn;
  cH.rotation.z=-.045*ss(STEP+.1,STEP+.5,t)+.02*ss(STEP+.6,STEP+1,t)+.006*Math.sin(t*1.5);
  arm.rotation.z=-1.0+.95*ss(8.5,9.2,t);
  const sw=.02*Math.sin(t*2.1)+.05*lift;cloak.rotation.z=fold.rotation.z=-sw;cloak.position.set(-1.5*lift,0,-3);
  ripples.forEach((r,i)=>{const a=STEP+.55+i*.17,k=clamp((t-a)/1.2);r.visible=t>a&&k<1;r.position.set(.035,.052,.13);r.scale.setScalar(.015+.13*(1-(1-k)**2));r.material.opacity=1-k});
  const L=(cracks[0].len+.02)*(.10*ss(STEP+.6,STEP+1.1,t)+.90*ss(STEP+1.0,13.25,t))+(t>13.2?1.2*ss(13.2,13.7,t):0);cracks.forEach(c=>c.up(L));
  // hit on Rome
  const hit=t-13.15,sh=hit>0?Math.exp(-hit*3.2)*Math.sin(hit*34):0;rome.rotation.z=.016*sh;rome.rotation.x=.02*sh;
  rg.position.set(ROME[0],.25,ROME[1]-.3);rg.intensity=2.2*ss(12.9,13.4,t)*(1+.12*Math.sin(t*9));
  d0.forEach((d,i)=>dp.set([d[0]+.12*Math.sin(t*.4+d[3]),d[1]+.06*Math.sin(t*.6+d[3]*2),d[2]+.03*t],i*3));dg.attributes.position.needsUpdate=true;
  dust.material.opacity=.5*ss(3.5,6,t);
}
// ---------- accumulation: lens blur, motion blur and antialiasing by averaging jittered renders
const rt=new THREE.WebGLRenderTarget(W,H,{type:THREE.HalfFloatType}),acc=new THREE.WebGLRenderTarget(W,H,{type:THREE.FloatType,depthBuffer:false});
const fs=new THREE.OrthographicCamera(-1,1,1,-1,0,1),qs=new THREE.Scene(),quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));quad.frustumCulled=false;qs.add(quad);
const vs='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const addM=new THREE.ShaderMaterial({vertexShader:vs,fragmentShader:'uniform sampler2D a;uniform float k;varying vec2 v;void main(){gl_FragColor=vec4(min(texture2D(a,v).rgb,vec3(6.))*k,1.);}',uniforms:{a:{value:rt.texture},k:{value:1/SAMPLES}},blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,depthTest:false,transparent:true});
const outM=new THREE.ShaderMaterial({vertexShader:vs,uniforms:{a:{value:acc.texture},t:{value:0},cold:{value:0},ex:{value:1}},depthTest:false,fragmentShader:`uniform sampler2D a;uniform float t,cold,ex;varying vec2 v;
 float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+t)*43758.5453);}
 vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
 void main(){vec3 c=texture2D(a,v).rgb;vec3 b=vec3(0.);for(int i=0;i<40;i++){float f=float(i),r=sqrt((f+.5)/40.)*.04,q=f*2.4+h(v*777.)*6.28;b+=clamp(texture2D(a,v+vec2(cos(q),sin(q)*1.78)*r).rgb-1.2,0.,1.2);}c+=b/40.*.5;
 vec2 d=v-.5;c*=ex*(1.-1.05*dot(d,d));c=aces(c);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.6,.1));c=mix(c,mix(vec3(l),c,1.)*vec3(.95,.99,1.06),cold);c+=(h(v*vec2(1920.,1080.))-.5)*.022;gl_FragColor=vec4(c,1.);}`});
renderer.autoClear=false;
window.renderFrame=(t)=>{renderer.setRenderTarget(acc);renderer.setClearColor(0,1);renderer.clear();
  for(let i=0;i<SAMPLES;i++){const ts=t+((i+.5)/SAMPLES-.5)*(.5/30);if(i%3==0||SAMPLES<4)update(ts);renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=i==0;
    const c=cam(ts),pos=new THREE.Vector3(c[1],c[2],c[3]),tar=new THREE.Vector3(c[4],c[5],c[6]);camera.fov=c[7];
    const dir=tar.clone().sub(pos),dist=dir.length();dir.normalize();const right=new THREE.Vector3().crossVectors(dir,new THREE.Vector3(0,1,0)).normalize(),up=new THREE.Vector3().crossVectors(right,dir);
    const a=i*2.39996,r=Math.sqrt((i+.5)/SAMPLES)*lerp(.05,.014,ss(3,5.4,t)*(1-ss(10.8,12.4,t)));
    camera.position.copy(pos).addScaledVector(right,Math.cos(a)*r).addScaledVector(up,Math.sin(a)*r);camera.lookAt(tar);
    camera.setViewOffset(W,H,((i*.7549)%1)-.5,((i*.5698)%1)-.5,W,H);
    renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,camera);
    quad.material=addM;renderer.setRenderTarget(acc);renderer.render(qs,fs)}
  outM.uniforms.t.value=(t*7.13)%10;outM.uniforms.cold.value=ss(11,13.5,t);outM.uniforms.ex.value=.95*ss(-.1,.6,t)*(1-.0*t);quad.material=outM;renderer.setRenderTarget(null);renderer.clear();renderer.render(qs,fs);
  return renderer.domElement.toDataURL('image/jpeg',.96)};
qs.background=null;window.ready=true;
