import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Ink = number | THREE.Material
type Pen = CanvasRenderingContext2D
const pi = Math.PI
const green = 0x009966, cream = 0xfff5dc, steel = 0xadc5c9, navy = 0x253c51
const orange = 0xff8b37, yellow = 0xffc43a

function print(w: number, h: number, draw: (p: Pen) => void, transparent = false) {
  const sheet = document.createElement('canvas')
  sheet.width = w
  sheet.height = h
  draw(sheet.getContext('2d')!)
  const map = new THREE.CanvasTexture(sheet)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 2
  return new THREE.MeshBasicMaterial({ map, transparent, depthWrite: !transparent })
}

// Pack opaque station graphics together. Leave a gutter for mip filtering,
// and keep scrolling window maps and transparent glass on their own surfaces.
function signage(sheets:THREE.MeshBasicMaterial[]) {
  const atlas=document.createElement('canvas')
  atlas.width=2048
  const slots=new Map<THREE.Material,{x:number,y:number,w:number,h:number}>()
  let x=8,y=8,row=0
  const source=(sheet:THREE.MeshBasicMaterial)=>sheet.map!.image as HTMLCanvasElement
  sheets.sort((a,b)=>source(b).height-source(a).height)
  for(const sheet of sheets){
    const {width:w,height:h}=source(sheet)
    if(x+w+8>atlas.width){x=8;y+=row+16;row=0}
    slots.set(sheet,{x,y,w,h})
    row=Math.max(row,h)
    x+=w+16
  }
  atlas.height=y+row+8
  const pen=atlas.getContext('2d')!
  for(const sheet of sheets){
    const {x,y}=slots.get(sheet)!
    pen.drawImage(source(sheet),x,y)
    sheet.map!.dispose()
    sheet.map=null
    sheet.dispose()
  }
  const map=new THREE.CanvasTexture(atlas)
  map.colorSpace=THREE.SRGBColorSpace
  const material=new THREE.MeshBasicMaterial({map})
  return {slots,material,width:atlas.width,height:atlas.height}
}

function type(p: Pen, s: string, x: number, y: number, size: number, color: string) {
  p.font = '900 ' + size + 'px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif'
  p.fillStyle = color
  p.textBaseline = 'middle'
  p.textAlign = 'center'
  p.fillText(s, x, y)
}

function disk(p: Pen, x: number, y: number, r: number, color: string) {
  p.fillStyle = color
  p.beginPath()
  p.arc(x, y, r, 0, 2 * pi)
  p.fill()
}

function poster(k: number) {
  return print(256, 416, p => {
    const bg = ['#ffd445', '#6acdcc', '#f79478', '#78a7ee'][k]
    const ink = ['#5f372a', '#154859', '#623049', '#203d68'][k]
    p.fillStyle = bg
    p.fillRect(0, 0, 256, 416)
    type(p, ['간식 시간', '한강 소풍', '복숭아!', '밤 산책'][k], 128, 58, 45, ink)
    type(p, ['GOOD MORNING', 'RIVER PICNIC', 'PEACH CLUB', 'SEOUL NIGHT'][k], 128, 102, 17, ink)
    disk(p, 128, 237, 99, '#ffffff55')
    if (k === 1 || k === 3) {
      disk(p, 157, 194, 48, '#fff4b0')
      p.fillStyle = ink
      p.fillRect(22, 264, 210, 9)
      for (let i = 0; i < 8; i++) p.fillRect(31 + i * 27, 268, 6, 34)
      for (let i = 0; i < 3; i++) {
        p.fillStyle = '#fffbe4'
        p.fillRect(41 + 58*i, 227, 56, 36)
        p.fillStyle = ink
        p.fillRect(48 + 58*i, 234, 42, 14)
        p.fillStyle = '#00a16d'
        p.fillRect(41 + 58*i, 253, 56, 5)
      }
      p.fillStyle = '#2376ab'
      p.fillRect(16, 295, 224, 22)
    } else {
      if (!k) {
        disk(p, 76, 189, 29, ink)
        disk(p, 180, 189, 29, ink)
        disk(p, 128, 243, 80, '#fff4ca')
      } else {
        disk(p, 152, 174, 25, '#138963')
        disk(p, 99, 240, 62, '#fff1d3')
        disk(p, 157, 240, 62, '#fff1d3')
        disk(p, 128, 271, 49, '#fff1d3')
      }
      for (const side of [-1,1]) {
        disk(p, 128 + side*31, 234, 7, ink)
        disk(p, 128 + side*48, 253, 9, '#ff937b')
      }
      disk(p, 128, 251, 11, ink)
      disk(p, 128, 245, 11, k ? '#fff1d3' : '#fff4ca')
    }
    type(p, '✦   오늘도 좋은 하루   ✦', 128, 373, 19, ink)
  })
}

function sign(n: number) {
  return print(768, 136, p => {
    p.fillStyle = '#13384a'
    p.fillRect(0, 0, 768, 136)
    p.fillStyle = '#008b5d'
    p.fillRect(0, 0, 274, 136)
    disk(p, 68, 68, 47, '#fff')
    type(p, String(n), 68, 69, 72, '#00865c')
    type(p, '번 문', 189, 70, 56, '#fff')
    type(p, '강남  ›  역삼  ›  선릉  ›  삼성', 521, 69, 35, '#fffade')
  })
}

function cityscape() {
  let seed = 9181
  const rnd = () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296)
  const skyline = print(2048, 256, p => {
    const sky = p.createLinearGradient(0,0,0,256)
    sky.addColorStop(0,'#5374b0')
    sky.addColorStop(.44,'#f5a48f')
    sky.addColorStop(.72,'#ffe2a5')
    sky.addColorStop(1,'#769dae')
    p.fillStyle = sky
    p.fillRect(0,0,2048,256)
    disk(p, 972, 94, 38, '#ffe6b1')
    for (let i=0;i<64;i++) {
      p.fillStyle = '#ffe6c44a'
      p.fillRect(rnd()*2048,rnd()*122,24+rnd()*125,1+rnd()*4)
    }
    for (let i=0;i<2048;i+=2) {
      p.fillStyle = '#9786a4'
      p.fillRect(i,134 + 16*Math.sin(i*pi/256) + 5*Math.sin(i*pi/64),2,158)
    }
    for (let layer=0;layer<3;layer++) {
      for (let x=0;x<2048;) {
        const w = Math.floor(22 + rnd()*51)
        const y = Math.floor(101+layer*43+rnd()*42 - (rnd()<.18 ? rnd()*89 : 0))
        p.fillStyle = ['#7d7799','#535e88','#304664'][layer]
        p.fillRect(x,y,w,256)
        p.fillRect(x+w/3,y-7,w/3,8)
        if (rnd()>.73) {
          p.fillRect(x+w/2,y-27,2,27)
          disk(p,x+w/2,y-27,1.8,'#ff8f87')
        }
        p.fillStyle = '#ffb59c44'
        p.fillRect(x,y,5,256)
        for (let i=x+7;i<x+w-6;i+=9) for (let j=y+8;j<250;j+=11) {
          p.fillStyle = rnd()>.78 ? '#ffe2a8' : rnd()>.5 ? '#a9ccdc88' : '#4b517366'
          p.fillRect(i,j,5,5)
        }
        x += w + Math.floor(3 + rnd()*19)
      }
    }
  })
  const rail = print(1024,256,p => {
    p.fillStyle = '#28425b'
    p.fillRect(0,218,1024,8)
    p.fillRect(0,238,1024,18)
    for (let i=0;i<1024;i+=128) p.fillRect(i,223,9,22)
    p.fillRect(91,0,12,256)
    p.fillRect(76,72,42,6)
    p.fillStyle = '#ffbb5a'
    p.fillRect(91,165,12,28)
    p.fillStyle = '#293e5a89'
    p.fillRect(0,39,1024,3)
  },true)
  skyline.map!.wrapS = rail.map!.wrapS = THREE.RepeatWrapping
  const glass = print(512,256,p => {
    const shade=p.createLinearGradient(0,0,0,256)
    shade.addColorStop(0,'#00173299')
    shade.addColorStop(.18,'#11346813')
    shade.addColorStop(1,'#8cc5ff22')
    p.fillStyle=shade
    p.fillRect(0,0,512,256)
    p.transform(1,0,-.46,1,0,0)
    p.fillStyle='#fff9df2b'
    for (const x of [113,193,514]) p.fillRect(x,0,x===113?61:18,256)
  },true)
  return {skyline, rail, glass}
}

// Each independently moving assembly is batched by material. Solid parts share
// a single vertex-coloured surface, including the upholstered seats and trim.
export function createCarriage(cutaway=false) {
  const root = new THREE.Group()
  root.name = '서울 2호선'
  const near = new THREE.Group(), roof = new THREE.Group()
  const exits: {part:THREE.Group, direction:number}[] = []
  const paint = new THREE.MeshLambertMaterial({vertexColors:true})
  const {skyline,rail,glass} = cityscape()
  const ads = [0,1,2,3].map(poster)
  const boards = [sign(1),sign(2)]
  const light = new THREE.MeshBasicMaterial({color:0xfffce4})
  const route = print(1536,128,p => {
    p.fillStyle = '#fffdf2'
    p.fillRect(0,0,1536,128)
    disk(p,71,64,47,'#00985e')
    type(p,'2',71,67,70,'#fff')
    p.fillStyle = '#009b62'
    p.fillRect(145,68,1391,14)
    const stops=['교대','강남','역삼','선릉','삼성','종합운동장','잠실새내','잠실']
    stops.forEach((name,i)=>{
      const x=210+173*i
      type(p,name,x,31,27,'#233449')
      disk(p,x,75,20,i===1 ? '#f0763b' : '#009b62')
      disk(p,x,75,12,'#fff')
    })
  })
  const warning = print(384,64,p => {
    p.fillStyle='#ffcc45'
    p.fillRect(0,0,384,64)
    type(p,'◀   출입문 주의   ▶',192,33,34,'#3b3830')
  })
  const platform = print(640,768,p=>{
    p.fillStyle='#c6d4d5'
    p.fillRect(0,0,640,768)
    p.fillStyle='#afc0c5'
    for(let x=0;x<640;x+=80) p.fillRect(x,0,3,768)
    for(let y=0;y<768;y+=40) p.fillRect(0,y,640,3)
    p.fillStyle='#088963'
    p.fillRect(0,260,640,76)
    p.fillStyle='#31435c'
    p.fillRect(0,655,640,113)
    p.fillStyle='#f6bc46'
    p.fillRect(0,674,640,25)
    disk(p,320,298,118,'#088963')
    disk(p,320,298,108,'#fffef5')
    type(p,'2호선',320,274,55,'#173743')
    type(p,'Line 2',320,339,30,'#088963')
  })
  const coachNumber=print(640,124,p=>{
    p.fillStyle='#18374c'
    p.fillRect(0,0,640,124)
    disk(p,72,62,48,'#009b61')
    type(p,'2',72,65,70,'#fff')
    type(p,'삼성 방면',274,64,56,'#fffde9')
    type(p,'▶  2026',521,65,44,'#fbd166')
  })
  const call=print(192,256,p=>{
    p.fillStyle='#fff5db'
    p.fillRect(0,0,192,256)
    type(p,'비상통화',96,41,34,'#9a4031')
    for(let i=0;i<5;i++){
      p.fillStyle='#44566a'
      p.fillRect(36,79+i*12,120,6)
    }
    disk(p,96,194,42,'#ffe1ae')
    disk(p,96,194,33,'#dd463c')
  })
  const atlas=signage([...ads,...boards,route,warning,platform,coachNumber,call])
  let group=root
  const parts = new Map<THREE.Group, Map<THREE.Material, THREE.BufferGeometry[]>>()
  function put(g:THREE.BufferGeometry,c:Ink,x:number,y:number,z:number) {
    if (g.index) {
      const flat = g.toNonIndexed()
      g.dispose()
      g=flat
    }
    g.translate(x,y,z)
    if (typeof c === 'number') {
      const rgb = new THREE.Color(c)
      const a=new Float32Array(g.getAttribute('position').count*3)
      for(let i=0;i<a.length;i+=3) rgb.toArray(a,i)
      g.setAttribute('color',new THREE.BufferAttribute(a,3))
    }
    const mat=typeof c==='number' ? paint : c
    if(!parts.has(group)) parts.set(group,new Map())
    const materials=parts.get(group)!
    if(!materials.has(mat)) materials.set(mat,[])
    materials.get(mat)!.push(g)
  }
  function box(x:number,y:number,z:number,d:number,h:number,w:number,c:Ink,r=0,tilt=0) {
    const g = r ? new RoundedBoxGeometry(d,h,w,1,r) : new THREE.BoxGeometry(d,h,w)
    if(tilt) g.rotateZ(tilt)
    put(g,c,x,y,z)
  }
  function bar(x:number,y:number,z:number,h:number,r:number,c:Ink,axis:'x'|'y'|'z'='y') {
    const g=new THREE.CylinderGeometry(r,r,h,9)
    if(axis==='z') g.rotateX(pi/2)
    if(axis==='x') g.rotateZ(pi/2)
    put(g,c,x,y,z)
  }
  function panel(x:number,y:number,z:number,w:number,h:number,c:Ink,r=0,span=0) {
    const s = new THREE.Shape()
    s.moveTo(r,0)
    s.lineTo(w-r,0)
    s.quadraticCurveTo(w,0,w,r)
    s.lineTo(w,h-r)
    s.quadraticCurveTo(w,h,w-r,h)
    s.lineTo(r,h)
    s.quadraticCurveTo(0,h,0,h-r)
    s.lineTo(0,r)
    s.quadraticCurveTo(0,0,r,0)
    const g = new THREE.ShapeGeometry(s,5)
    const uv=g.getAttribute('uv'), pos=g.getAttribute('position')
    const slot=typeof c==='number'?undefined:atlas.slots.get(c)
    for(let i=0;i<uv.count;i++) {
      const u=span ? (pos.getX(i)-w/2-z)/span : pos.getX(i)/w
      const v=pos.getY(i)/h
      if(slot)uv.setXY(i,(slot.x+u*slot.w)/atlas.width,1-(slot.y+(1-v)*slot.h)/atlas.height)
      else uv.setXY(i,u,v)
    }
    g.translate(-w/2,-h/2,0).rotateY(pi/2)
    put(g,slot?atlas.material:c,x,y,z)
  }
  function windowPane(x:number,y:number,z:number,w:number,h:number) {
    panel(x,y,z,w+.17,h+.17,steel,.18)
    panel(x+.006,y,z,w+.105,h+.105,navy,.145)
    panel(x+.012,y,z,w,h,skyline,.105,8.6)
    panel(x+.016,y,z,w,h,rail,.105,4.3)
    panel(x+.019,y,z,w,h,glass,.105)
  }

  // Inlaid floor with light reflected from the ceiling, and darker tread
  // plates at each entrance. The near bench shadow goes away in cutaway.
  const vinyl=print(480,1800,p=>{
    p.scale(.75,.75)
    const g=p.createLinearGradient(0,0,640,0)
    g.addColorStop(0,'#79969d')
    g.addColorStop(.19,'#9cb4b9')
    g.addColorStop(.21,'#bdd1d0')
    g.addColorStop(.36,'#cbdcd3')
    g.addColorStop(.5,'#bed1cd')
    g.addColorStop(.64,'#cbdcd3')
    g.addColorStop(.79,'#bdd1d0')
    g.addColorStop(.81,'#9cb4b9')
    g.addColorStop(1,'#79969d')
    p.fillStyle=g
    p.fillRect(0,0,640,2400)
    for(let i=0;i<24;i++) {
      p.fillStyle='#66899230'
      p.fillRect(0,i*100,640,1.4)
    }
    for(let i=0;i<30000;i++){
      p.fillStyle=i%2 ? '#fff8dd4d' : '#41657828'
      p.fillRect(640*((i*.737368)%1),2400*((i*.3463091)%1),1.8,1.8)
    }
    for(const x of [119,518]) {
      p.fillStyle='#eef0d8'
      p.fillRect(x,0,3,2400)
    }
    for(const z of [675,1725]) {
      for(const side of [-1,1]){
        p.save()
        p.translate(320+side*320,z)
        p.scale(-side,1)
        p.fillStyle='#78999f'
        p.fillRect(0,-145,103,290)
        p.fillStyle='#ffbf44'
        p.fillRect(5,-139,13,278)
        p.fillStyle='#d8e8dd'
        for(const dy of [-93,93]) {
          p.beginPath()
          p.moveTo(92,dy)
          p.lineTo(69,dy-20)
          p.lineTo(69,dy-8)
          p.lineTo(39,dy-8)
          p.lineTo(39,dy+8)
          p.lineTo(69,dy+8)
          p.lineTo(69,dy+20)
          p.fill()
        }
        p.restore()
      }
    }
  })
  box(0,-.153,0,4.25,.3,16.12,navy,.05)
  box(0,-.065,0,4.27,.085,16.06,steel,.012)
  box(0,-.15,0,4.27,.063,16.06,green,.012)
  put(new THREE.PlaneGeometry(4.2,16).rotateX(-pi/2),vinyl,0,0,0)
  const shade=print(128,512,p=>{
    const g=p.createLinearGradient(0,0,128,0)
    g.addColorStop(0,'#142b3dc4')
    g.addColorStop(.56,'#142b3d99')
    g.addColorStop(1,'#142b3d00')
    p.fillStyle=g
    p.fillRect(0,0,128,512)
    const fade = p.createLinearGradient(0,0,0,512)
    fade.addColorStop(0,'#0000')
    fade.addColorStop(.09,'#000')
    fade.addColorStop(.91,'#000')
    fade.addColorStop(1,'#0000')
    p.globalCompositeOperation='destination-in'
    p.fillStyle=fade
    p.fillRect(0,0,128,512)
  },true)

  function seatRow(z:number,count:number,step:number) {
    const width=count*step
    put(new THREE.PlaneGeometry(1.21,width+.52).rotateX(-pi/2),shade,-1.49,.006,z)
    box(-1.84,.2,z,.43,.33,width-.18,0x4f6c80,.055)
    box(-1.78,.32,z,.72,.138,width+.04,steel,.055)
    box(-1.78,.375,z,.703,.06,width,0x163b53,.022)
    box(-1.971,.811,z,.16,.87,width+.025,0x174459,.048)
    for(let i=0;i<count;i++){
      const cz=z+step*(i-(count-1)/2)
      const fabric=i%2 ? 0x148eab : 0x2479b0
      const welt=i%2 ? 0x65c9c8 : 0x72b3dd
      box(-1.76,.425,cz,.65,.117,step-.018,fabric,.055)
      box(-1.443,.435,cz,.022,.023,step-.102,welt,.009)
      box(-1.92,.837,cz,.145,.735,step-.023,fabric,.066,.096)
      box(-1.875,1.133,cz,.018,.023,step-.128,welt,.007,.096)
      for(const off of [-.198,0,.198]) bar(-1.612,.197,cz+off,.143,.015,navy)
    }
    for(const side of [-1,1]) {
      const end=z+side*(width/2+.033)
      box(-1.763,.593,end,.69,.59,.075,cream,.035)
      box(-1.76,.87,end,.673,.074,.084,steel,.032)
      bar(-1.414,1.5,end,2.29,.035,steel)
      bar(-1.414,.407,end,.125,.05,navy)
      bar(-1.414,1.05,end,.26,.043,orange)
      bar(-1.414,2.59,end,.11,.056,navy)
      bar(-1.68,1.223,end,.52,.031,steel,'x')
      bar(-1.93,1.223,end,.041,.055,navy,'x')
    }
  }

  // Straps are open rounded triangles suspended from a longitudinal rail.
  function strap(z:number) {
    bar(-1.414,2.616,z,.115,.047,navy,'z')
    box(-1.414,2.5,z,.034,.205,.066,orange,.014)
    box(-1.414,2.416,z,.058,.074,.095,yellow,.025)
    const path=new THREE.CatmullRomCurve3([
      [0,.103],[.052,.064],[.111,-.055],[.085,-.089],
      [0,-.091],[-.085,-.089],[-.111,-.055],[-.052,.064],
    ].map(([a,b])=>new THREE.Vector3(0,b,a)),true)
    put(new THREE.TubeGeometry(path,16,.019,6,true),yellow,-1.414,2.31,z)
  }

  function wall(side:THREE.Group,mirror:boolean) {
    group=side
    if(mirror) group.rotation.y=pi
    root.add(side)
    box(-2.043,2.731,0,.166,.628,16,cream,.045)
    box(-1.962,2.949,0,.049,.086,16,green,.015)
    box(-1.955,2.882,0,.039,.022,16,yellow)
    box(-1.94,2.436,0,.09,.044,16,steel,.016)
    for(const z of [-6.225,0,6.225]) {
      const w=z ? 3.55 : 5.1
      box(-2.052,1.225,z,.109,2.45,w,cream)
      box(-1.98,.109,z,.07,.214,w,0x728892)
      box(-1.987,1.195,z,.059,.066,w,green)
      windowPane(-1.986,1.826,z,z ? 2.12 : 3.35,1.009)
      box(-1.976,1.251,z,.106,.044,z ? 2.22 : 3.43,steel,.014)
      panel(-1.951,2.663,z,z?2.95:3.93,z?.248:.328,route,.025)
      const offset=z?1.411:2.127
      for(const d of [-1,1]){
        const adZ=z+d*offset
        box(-1.973,1.834,adZ,.075,1.028,.621,steel,.031)
        panel(-1.93,1.834,adZ,.555,.954,ads[(z<0?0:z>0?2:1)+(d>0?1:0)],.02)
      }
      seatRow(z ? Math.sign(z)*6.12:0,z ? 3:5,z?.78:.8)
    }
    bar(-1.414,2.616,0,15.83,.032,steel,'z')
    for(const z of [-6.9,-6.12,-5.34,-4.2,-3.51,-2.82,-1.6,-.8,0,.8,1.6,2.82,3.51,4.2,5.34,6.12,6.9]) strap(z)
    const leaves = [-1,1].map(direction=>{
      const part=new THREE.Group()
      side.add(part)
      exits.push({part,direction})
      return part
    })
    for(const z of [-3.5,3.5]) {
      panel(-2.38,1.23,z,2.75,2.56,platform)
      box(-2.03,.028,z,.327,.044,2.025,steel,.016)
      for(const x of [-1.935,-1.992,-2.049]) box(x,.052,z,.019,.008,1.922,navy)
      box(-1.924,2.667,z,.118,.42,2.201,navy,.046)
      panel(-1.86,2.667,z,2.073,.353,boards[(mirror ? -z : z)<0 ? 0:1],.027)
      for(const dir of [-1,1]) {
        const edge=z+dir*.956
        box(-1.979,1.224,edge,.12,2.445,.097,navy,.025)
        box(-1.918,1.22,edge+dir*.045,.04,2.4,.045,steel,.012)
        box(-1.912,1.28,edge,.049,.52,.063,yellow,.013)
        group=leaves[dir<0?0:1]
        const center=z+dir*.48
        box(-2.103,1.226,center,.075,2.39,.957,0xc5d7d9,.026)
        box(-2.056,1.225,z+dir*.018,.041,2.4,.048,navy,.009)
        box(-2.058,.851,center,.018,.086,.89,green)
        box(-2.056,.197,center,.023,.211,.865,0x94a9b1,.011)
        windowPane(-2.054,1.675,center,.623,1.074)
        panel(-2.025,1.004,center,.614,.102,warning,.013)
        for(const off of [-.37,.37]) bar(-2.042,.208,center+off,.02,.021,steel,'x')
        group=side
      }
    }
  }
  wall(new THREE.Group(),false)

  for(const direction of [-1,1]) {
    group = new THREE.Group()
    group.rotation.y=direction*pi/2
    root.add(group)
    box(-7.999,1.497,0,.105,3.072,4.21,cream)
    box(-7.914,.094,0,.138,.176,4.194,0x7596a2)
    box(-7.909,2.888,0,.123,.092,4.179,green)
    box(-7.886,1.237,0,.169,2.472,1.766,navy,.084)
    box(-7.804,1.207,0,.06,2.393,1.571,steel,.029)
    panel(-7.768,1.531,0,1.293,1.437,navy,.15)
    panel(-7.761,1.531,0,1.203,1.35,0x41617b,.107)
    panel(-7.755,1.531,0,1.2,1.349,glass,.107)
    box(-7.748,1.226,0,.046,2.348,.068,navy,.02)
    for(const d of [-1,1]){
      bar(-7.724,1.14,d*.149,.495,.026,steel)
      for(const dy of [.91,1.37]) bar(-7.743,dy,d*.149,.066,.027,steel,'x')
      for(let i=0;i<5;i++) box(-7.761,.231+i*.053,d*.406,.034,.023,.495,0x5e7787,.007)
    }
    panel(-7.895,2.661,0,1.74,.337,coachNumber,.037)
    box(-7.879,1.609,1.382,.16,.604,.457,0xce433c,.044)
    panel(-7.794,1.609,1.382,.38,.506,call,.023)
    box(-7.882,1.615,-1.373,.132,1.18,.752,steel,.032)
    panel(-7.807,1.615,-1.373,.675,1.098,ads[direction<0?1:2],.019)
  }

  function addShell() {
    wall(near,true)
    group=roof
    root.add(roof)
    box(0,3.116,0,4.22,.146,16.117,cream,.045)
    for(const d of [-1,1]) {
      box(d*1.659,3.003,0,.59,.115,15.88,0xd5dad1,.047)
      box(d*.86,3.002,0,.481,.128,15.93,steel,.044)
      for(let i=0;i<8;i++) {
        box(d*.86,2.936,-7+i*2,.389,.047,1.918,light,.022)
      }
      for(const z of [-7.6,-4.45,-2.5,0,2.5,4.45,7.6]){
        bar(d*1.414,2.797,z,.366,.026,steel)
        bar(d*1.414,2.935,z,.068,.063,navy)
      }
    }
    for(const z of [-6.12,-3.5,0,3.5,6.12]) {
      box(0,3.012,z,.858,.081,1.57,0xc9d8d4,.034)
      for(let i=0;i<12;i++) box(0,2.966,z-.652+i*.118,.692,.017,.046,0x708993)
    }
  }
  function flush(){
    for(const [parent,materials] of parts) {
      for(const [material,geometries] of materials) {
        const merged=mergeGeometries(geometries)
        const mesh=new THREE.Mesh(merged,material)
        if(material===paint) merged.deleteAttribute('uv')
        mesh.matrixAutoUpdate=false
        parent.add(mesh)
        geometries.forEach(g=>g.dispose())
      }
    }
    parts.clear()
  }
  // The usual side view never builds the roof or the hidden half of the car.
  if(!cutaway)addShell()
  flush()
  let lastTime=0, distance=0
  function update(timeSeconds:number,doorsOpen:number) {
    const open=THREE.MathUtils.clamp(doorsOpen,0,1)
    for(const {part,direction} of exits) part.position.z=direction*.938*open
    const elapsed=THREE.MathUtils.clamp(timeSeconds-lastTime,0,.2)
    lastTime=timeSeconds
    distance=(distance+elapsed*(1-open)**4)%100
    skyline.map!.offset.x=distance*.06
    rail.map!.offset.x=distance*.42
  }
  function setCutaway(cut:boolean) {
    if(!cut && !near.parent){addShell();flush()}
    near.visible=roof.visible=!cut
  }
  return {root,setCutaway,update}
}
