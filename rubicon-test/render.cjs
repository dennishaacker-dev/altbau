// node render.cjs stills 0,3,6   |   node render.cjs all [workers]
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
// GPU=1 uses the graphics card instead of the software renderer
const GPU=process.env.GPU==='1';let shown=0;
const mode=process.argv[2],FPS=30,N=450,out=mode=='all'?'frames':(process.env.OUT||'frames/stills');fs.mkdirSync(out,{recursive:true});
const w=process.env.W||1920,s=process.env.S||12,types={'.mjs':'text/javascript','.js':'text/javascript','.bin':'application/octet-stream','.html':'text/html','.json':'application/json','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{const f=path.join(__dirname,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(e?'':d)})}).listen(0,async()=>{
 const url=`http://localhost:${srv.address().port}/index.html?w=${w}&s=${s}`;
 const jobs=mode=='all'?[...Array(N).keys()].filter(i=>!fs.existsSync(`${out}/${String(i).padStart(4,'0')}.jpg`)).map(i=>[i/FPS,String(i).padStart(4,'0')]):process.argv[3].split(',').map(t=>[+t,'t'+t]);
 const work=async()=>{const b=await chromium.launch(GPU?{channel:'chromium',args:['--use-gl=angle','--use-angle='+(process.platform=='win32'?'d3d11':'gl'),'--enable-gpu','--ignore-gpu-blocklist']}:{args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage();p.on('console',m=>/error/i.test(m.type())&&console.log(m.text().slice(0,600)));p.on('pageerror',e=>{console.log('ERR',e.stack);process.exit(1)});
  p.setDefaultTimeout(60000);await p.goto(url);await p.waitForFunction('window.ready');if(!shown){shown=1;console.log('Renderer:',await p.evaluate(()=>{const g=document.createElement('canvas').getContext('webgl2'),e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER)}))}let j;while(j=jobs.shift()){const t0=Date.now(),d=await p.evaluate(t=>renderFrame(t),j[0]);fs.writeFileSync(`${out}/${j[1]}.jpg`,Buffer.from(d.split(',')[1],'base64'));if(mode!='all'||jobs.length%30==0)console.log(j[1],Date.now()-t0,'ms, left',jobs.length)}await b.close()};
 await Promise.all([...Array(+(process.argv[mode=='all'?3:4]||1))].map(work));srv.close()});
