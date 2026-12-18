import * as THREE from 'three'

type Point = [number, number, number]
type Ring = [y: number, width: number, depth: number, forward?: number]
type Outfit = [top: number, trim: number, pants: number, hair: number, skin: number, height: number]

const outfits: Outfit[] = [
  [0x227dcc, 0x94dafa, 0x202c44, 0x89888d, 0xf4ac78, 1.01],
  [0xeaf4fc, 0x28416a, 0x27344d, 0x201d27, 0xffc599, 1.025],
  [0x208b83, 0xffefc9, 0x263b50, 0x402630, 0xffc294, .995],
  [0x493a67, 0xe8edff, 0x485678, 0x282435, 0xe9a37a, .993],
  [0xffb52f, 0x902e37, 0x473449, 0x8c4933, 0xffc7a6, .99],
  [0x3f648b, 0xddeaff, 0x343849, 0x919399, 0xd89262, .982],
  [0xe97390, 0xfff1dd, 0x663a52, 0x241e2d, 0xf1ac86, .99],
  [0xf7faff, 0xdce3ee, 0x1a1b26, 0x372734, 0xf1b088, 1.012],
  [0x1a1c26, 0x383b4b, 0x222430, 0x302737, 0xffc8a2, .99],
  [0xfab83b, 0xffed9d, 0x34364a, 0x312534, 0xd9936d, .993],
]

const ink = 0x2b2029, gold = 0xffc04a, ivory = 0xfff7e9
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84 })
// The figures use one rigid joint per vertex. Skip the three extra bone
// texture reads and blends that a general purpose four-weight skin needs.
material.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <skinbase_vertex>', 'mat4 jointMatrix = bindMatrixInverse * getBoneMatrix(skinIndex.x);')
    .replace('#include <skinnormal_vertex>', 'objectNormal = mat3(jointMatrix) * objectNormal;')
    .replace('#include <skinning_vertex>', 'transformed = (jointMatrix * vec4(transformed, 1.0)).xyz;')
}
const down = new THREE.Vector3(0, -1, 0)
const up = new THREE.Vector3(0, 1, 0)
type Figure = { body: THREE.BufferGeometry, flute: THREE.BufferGeometry, phone: THREE.BufferGeometry }
const cache = new Map<number, Figure>()
const sphere = new THREE.SphereGeometry(1, 12, 8)
const smallSphere = new THREE.SphereGeometry(1, 8, 5)
const cube = new THREE.BoxGeometry()
const rim = new THREE.TorusGeometry(1, .122, 6, 20)
const sides = [-1, 1] as const

// Bake one indexed skin per outfit, including every visible accessory.
class Part {
  positions: number[] = []
  normals: number[] = []
  colors: number[] = []
  indices: number[] = []
  joints: number[] = []
  weights: number[] = []

  add(geometry: THREE.BufferGeometry, color: number, position: Point, size: Point, rotation: Point | THREE.Quaternion = [0, 0, 0]) {
    const q = rotation instanceof THREE.Quaternion ? rotation : new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation))
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...position), q, new THREE.Vector3(...size))
    const n = new THREE.Matrix3().getNormalMatrix(m)
    const v = new THREE.Vector3()
    const c = new THREE.Color(color)
    const base = this.positions.length / 3
    const { position: p, normal } = geometry.attributes
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m)
      this.positions.push(v.x, v.y, v.z)
      v.fromBufferAttribute(normal, i).applyMatrix3(n).normalize()
      this.normals.push(v.x, v.y, v.z)
      const shade = .955 + .045 * v.y
      this.colors.push(c.r * shade, c.g * shade, c.b * shade)
    }
    const ix = geometry.index
    for (let i = 0; i < (ix?.count ?? p.count); i++) this.indices.push(base + (ix ? ix.getX(i) : i))
  }

  oval(color: number, pos: Point, radii: Point, tilt = 0) {
    this.add(Math.max(...radii) <= .085 ? smallSphere : sphere, color, pos, radii, [0, 0, tilt])
  }

  box(color: number, pos: Point, size: Point, tilt = 0) {
    this.add(cube, color, pos, size, [0, 0, tilt])
  }

  rod(color: number, a: Point, b: Point, radius: number, endRadius = radius) {
    const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a))
    const center: Point = [(a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2]
    this.add(new THREE.CylinderGeometry(endRadius, radius, d.length(), 10), color, center,
      [1, 1, 1], new THREE.Quaternion().setFromUnitVectors(up, d.normalize()))
  }

  // Rounded rectangular cross sections give the jaw, shoes and tailored
  // clothing flat planes while retaining soft corners.
  loft(color: number, rings: Ring[], exponent = .72, origin: Point = [0, 0, 0]) {
    const points: number[] = [], indices: number[] = []
    const count = 16
    const shape = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), exponent)
    rings.forEach(([y, w, d, z = 0], row) => {
      for (let j = 0; j < count; j++) {
        const theta = 2 * Math.PI * j / count
        points.push(shape(Math.sin(theta)) * w, y, z + shape(Math.cos(theta)) * d)
        if (row > 0) {
          const a = (row - 1) * count + j, b = (row - 1) * count + (j + 1) % count
          indices.push(a, b, a + count, b, b + count, a + count)
        }
      }
    })
    const last = (rings.length - 1) * count
    for (let i = 1; i < count - 1; i++) indices.push(0, i + 1, i, last, last + i, last + i + 1)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    this.add(g, color, origin, [1, 1, 1])
  }

  finish(bodyEnd: number, fluteEnd: number): Figure {
    // Store the two mutually exclusive props on either side of the body.
    // All three draw ranges share the same vertex and index buffers.
    const index = new THREE.Uint16BufferAttribute([
      ...this.indices.slice(bodyEnd,fluteEnd), ...this.indices.slice(0,bodyEnd), ...this.indices.slice(fluteEnd)
    ],1)
    const attributes = {
      position: new THREE.Float32BufferAttribute(this.positions, 3),
      normal: new THREE.Float32BufferAttribute(this.normals, 3),
      color: new THREE.Float32BufferAttribute(this.colors, 3),
      skinIndex: new THREE.Uint8BufferAttribute(this.joints, 4),
      skinWeight: new THREE.Uint8BufferAttribute(this.weights, 4),
    }
    function range(start: number, count: number) {
      const g = new THREE.BufferGeometry()
      for (const [key,value] of Object.entries(attributes)) g.setAttribute(key,value)
      g.setIndex(index)
      g.setDrawRange(start,count)
      return g
    }
    const fluteCount = fluteEnd-bodyEnd
    return {
      body: range(fluteCount,bodyEnd),
      flute: range(0,fluteEnd),
      phone: range(fluteCount,index.count-fluteCount),
    }
  }
}

export function createPassenger(style: number) {
  const id = ((Math.floor(style) % 10) + 10) % 10
  const [top, trim, pants, hair, skin, height] = outfits[id]
  const villain = id === 0, office = id === 1, glasses = villain || id === 5
  const dancer = id === 7
  const long = id === 2 || id === 4 || id === 6 || dancer
  const sleeves = villain ? 0x171a25 : id === 9 ? 0x494550 : top
  const root = new THREE.Group()
  root.name = 'passenger-' + id
  const pelvis = new THREE.Group(), chest = new THREE.Group(), head = new THREE.Group()
  root.add(pelvis)
  pelvis.add(chest)
  chest.add(head)
  head.position.y = .68
  root.scale.setScalar(height)

  const bones: THREE.Bone[] = []
  const builder = cache.has(id) ? null : new Part()
  function part(parent: THREE.Object3D, name: string, build: (b: Part) => void) {
    const bone = new THREE.Bone()
    bone.name = name
    if (builder && !(villain && name === 'eyes')) {
      const start = builder.positions.length
      build(builder)
      for (let i = start; i < builder.positions.length; i += 3) {
        builder.joints.push(bones.length,0,0,0)
        builder.weights.push(1,0,0,0)
      }
    }
    bones.push(bone)
    parent.add(bone)
    return bone
  }

  part(chest, 'outfit', b => {
    b.loft(pants, [[-.079,.12,.092],[-.045,.173,.118],[.066,.172,.116],[.105,.155,.102]])
    b.rod(skin,[0,.406,0],[0,.55,0],.078)
    const w = long ? .166 : id === 5 ? .21 : .192
    b.loft(top, [[.016,w-.024,.114],[.037,w,.133],[.103,w,.134],[.241,w-.006,.129],
      [.36,w+.012,.134],[.414,w,.118],[.45,.129,.088],[.462,.089,.076]])
    if (office || id === 5) {
      b.loft(ink, [[.01,.174,.125],[.05,.178,.127]])
      b.box(0xb8b9bd,[0,.03,.131],[.059,.028,.009])
      for (const s of sides) {
        b.box(ivory,[s*.053,.413,.117],[.092,.058,.019],.53*s)
      }
      if (office) {
        b.rod(trim,[.006,.157,.15],[0,.396,.14],.036,.018)
        b.oval(trim,[0,.402,.136],[.036,.034,.026])
        b.box(0x90bada,[.003,.257,.173],[.05,.012,.009],.27)
      } else {
        for (let i=0; i<4; i++) b.oval(trim,[0,.116+i*.078,.134],[.008,.008,.006])
        b.box(trim,[.092,.28,.125],[.074,.017,.012])
      }
    } else if (villain) {
      b.loft(sleeves,[[.411,.105,.093],[.488,.1,.09]])
      b.box(sleeves,[0,.234,.132],[.028,.416,.017])
      for (const s of sides) {
        for (const y of [.119,.304]) {
          const x = s*.097, w = y > .2 ? .107 : .136
          b.box(0x1b5c9d,[x,y,.13],[w,.106,.045])
          b.box(top,[x,y,.146],[w-.004,.095,.029])
          b.box(0x4fa9e7,[x,y+.038,.16],[w,.039,.015])
          b.oval(0xcdd6da,[x,y+.031,.17],[.008,.008,.005])
        }
        b.rod(0x1660a2,[s*.059,.464,.065],[s*.036,.362,.126],.024)
      }
      b.box(sleeves,[.012,.238,.174],[.052,.531,.023],.634)
      b.box(sleeves,[.012,.238,-.135],[.052,.531,.027],.634)
      b.rod(sleeves,[-.131,.43,-.131],[-.131,.43,.177],.026)
      b.loft(0x202838,[[-.073,.094,.05],[-.047,.116,.065],[.109,.12,.061],[.132,.103,.042]],.45,[.171,0,.133])
      b.box(0x414953,[.166,.055,.2],[.172,.016,.008])
      b.box(0xc8dbe4,[.092,.038,.207],[.014,.036,.008])
    } else if (id===8) {
      b.loft(ivory,[[.203,.013,.011],[.413,.093,.013],[.446,.073,.01]],.75,[0,0,.125])
      for (const s of sides) b.box(trim,[s*.069,.318,.144],[.043,.258,.024],-s*.416)
      b.rod(ink,[0,.23,.147],[0,.425,.15],.022,.014)
      b.box(ivory,[.133,.288,.124],[.06,.016,.013])
    } else if (id===9) {
      b.loft(0xc07710,[[.058,.202,.144],[.109,.196,.142]])
      for (const s of sides) {
        b.oval(gold,[s*.172,.4,0],[.092,.064,.151])
        b.box(trim,[s*.077,.295,.139],[.18,.04,.024],s*.45)
        b.box(0xce7321,[s*.077,.219,.139],[.18,.022,.019],s*.45)
      }
      b.add(new THREE.OctahedronGeometry(.071),trim,[0,.31,.153],[1,1,.5])
      b.box(trim,[0,.082,.153],[.084,.068,.017])
    } else if (dancer) {
      b.loft(pants, [[.008,.179,.131],[.049,.176,.14]])
      b.box(gold,[0,.029,.144],[.046,.026,.009])
      b.rod(trim,[0,.063,.134],[0,.418,.13],.01)
      for (let k=0;k<5;k++) b.oval(0x8794ac,[0,.102+k*.066,.145],[.008,.008,.004])
      for (const s of sides) b.box(trim,[s*.056,.411,.12],[.093,.06,.022],s*.59)
    } else {
      b.oval(trim,[0,.441,0],[.128,.042,.102])
      if (id === 3 || id === 4) {
        b.oval(top,[0,.409,-.123],[.186,.105,.092])
        for (const s of sides) b.rod(trim,[s*.042,.43,.112],[s*.051,.3,.14],.006)
        b.box(trim,[0,.186,.134],[.158,.063,.009])
      } else {
        b.box(trim,[0,.241,.141],[.037,.546,.022],.658)
        const s = -1
        b.loft(trim, [[-.025,.11,.04],[.001,.129,.061],[.139,.126,.061],[.15,.113,.038]],.44,[s*.105,0,.161])
        b.box(0x9b5636,[s*.105,.091,.225],[.097,.024,.012])
        b.oval(gold,[s*.105,.09,.234],[.012,.012,.005])
      }
    }
  })

  part(head, 'face-and-hair', b => {
    b.loft(skin,[[-.175,.073,.081,.028],[-.158,.133,.126,.025],[-.113,.177,.152,.016],
      [-.045,.199,.172,.006],[.058,.201,.176],[.124,.181,.152],[.173,.121,.114],[.186,.079,.082]],.76)
    for (const s of sides) {
      b.oval(skin,[s*.197,-.037,-.004],[.039,.052,.033])
      b.oval(0xc7765d,[s*.211,-.038,.021],[.014,.024,.009])
      if (long) b.oval(gold,[s*.21,-.079,.009],[.014,.016,.013])
      b.oval(long ? 0xed8e82 : 0xe18a65,[s*.114,-.066,.151],[.031,.014,.008])
      b.oval(hair,[s*.186,.05,.051],[.026,.077,.054],s*.1)
      b.oval(hair,[s*.081,.055+(s===1 && villain ? .011 : 0),.17],[.049,.012,.01],s*(villain ? .28 : long ? .09 : -.06))
    }
    b.oval(0xe49974,[0,-.045,.176],[.022,.021,.021])
    b.oval(skin,[0,-.039,.182],[.019,.015,.018])
    if (villain) {
      b.oval(ink,[.009,-.102,.162],[.071,.025,.01],.145)
      b.oval(ivory,[.009,-.096,.169],[.061,.014,.007],.145)
    } else if (dancer) {
      b.oval(0x932d46,[0,-.099,.165],[.044,.023,.009])
      b.oval(ivory,[0,-.092,.172],[.038,.01,.006])
    } else {
      b.oval(0x902f35,[0,-.103,.163],[long ? .039 : .032,.008,.006],id % 2 ? 0 : .08)
    }
    if (glasses) {
      const frame = villain ? 0x10121b : 0x593a32
      for (const s of sides) {
        const x = .088*s
        if (villain) {
          b.loft(frame,[[-.065,.076,.013],[-.05,.091,.024],[.049,.099,.024],[.059,.091,.017]],.34,[s*.094,0,.18])
          b.box(0x252937,[s*.094,-.002,.205],[.159,.092,.007])
          b.box(0x51596d,[s*.094-.026,.01,.21],[.026,.069,.004],-.48)
          b.box(0x9baab9,[s*.094-.006,.023,.21],[.008,.038,.004],-.48)
          b.add(cube,frame,[s*.19,.023,.092],[.034,.064,.202],[0,-s*.2,0])
          b.box(frame,[0,.034,.192],[.083,.041,.034])
          continue
        }
        b.add(rim,frame,[x,-.006,.197],[.073,.068,.068])
        b.rod(frame,[s*.158,-.002,.195],[s*.21,.005,0],.007)
      }
      b.rod(frame,[-.02,-.002,.199],[.02,-.002,.199],.007)
    }
    // A full back and side silhouette also reads well from behind in the aisle.
    b.oval(hair,[0,.085,-.03],[.224,.151,.203])
    b.oval(hair,[0,.018,-.11],[.201,.165,.119])
    if (id === 5 || id === 3 || id === 8) {
      for (let i=-2; i<=2; i++) {
        b.oval(hair,[i*.078,.161-.012*i*i,.106-.012*i*i],[.088,.078,.094],i*.28)
        b.oval(hair,[i*.083,.166-.009*i*i,-.075],[.079,.082,.105])
      }
      b.oval(hair,[.038,.123,.154],[.067,.042,.051],.51)
      if (id === 3 || id === 8) {
        const band = id===8 ? 0x5f697e : trim
        b.add(rim,band,[0,.024,-.025],[.229,.225,.186])
        for (const s of sides) {
          b.oval(band,[s*.223,-.021,0],[.049,.088,.077])
          b.oval(top,[s*.257,-.021,0],[.029,.067,.061])
          b.oval(band,[s*.284,-.021,0],[.007,.029,.025])
        }
      }
    } else if (villain) {
      const cap = trim, accent = top
      b.loft(cap,[[.103,.238,.228],[.163,.235,.223],[.226,.19,.19],[.27,.11,.107],[.278,.053,.053]],.94)
      b.oval(cap,[0,.119,.177],[.238,.025,.17])
      for (const s of sides) b.oval(cap,[s*.142,.107,.174],[.099,.02,.128],-s*.168)
      b.oval(accent,[0,.183,.214],[.04,.034,.018])
      b.oval(cap,[0,.185,.23],[.021,.014,.008])
      b.oval(accent,[0,.279,-.013],[.023,.013,.023])
    } else if (id === 9) {
      b.loft(gold,[[.106,.236,.221],[.196,.242,.227]],1)
      b.loft(trim,[[.125,.239,.225],[.149,.241,.226]],1)
      for (let k=0;k<9;k++) {
        const a=k*Math.PI*2/9
        b.add(new THREE.ConeGeometry(1,1,4),k%2===0 ? gold : trim,[.234*Math.sin(a),.246,.22*Math.cos(a)],
          [.089,.162+.024*Math.cos(3*a),.023],[0,a,0])
      }
      b.add(new THREE.OctahedronGeometry(.043),0x33afb9,[0,.163,.231],[.78,1,.43])
    } else {
      b.oval(hair,[-.08,.15,.101],[.156,.072,.088],.424)
      b.oval(hair,[.13,.142,.091],[.098,.063,.083],-.63)
      if (long) {
        const length = id === 6 ? .202 : .124
        b.oval(hair,[0,-.009,-.14],[.211,length+.044,.107])
        for (const s of sides) {
          b.oval(hair,[s*.183,.041-length*.42,-.038],[.061,length,.122],s*.052)
        }
        if (id === 2 || id === 4) {
          b.oval(trim,[0,.13,-.191],[.084,.065,.064])
          b.oval(hair,[0,.109,-.248],[.102,.108,.099])
          if (id === 4) b.oval(hair,[0,-.023,-.288],[.092,.16,.082],.18)
        }
        if (id === 6) b.box(trim,[.15,.114,.153],[.069,.019,.016],-.63)
      }
    }
  })
  const ponytail = dancer ? part(head,'ponytail', b => {
    b.loft(hair,[[-.371,.023,.022,-.168],[-.323,.071,.049,-.125],[-.213,.099,.082,-.085],
      [-.076,.107,.093,-.065],[.017,.089,.077,-.025],[.052,.05,.055]],.87)
    b.oval(0xe94f61,[0,0,.014],[.097,.069,.057])
    for (const s of sides) b.oval(0xff6a73,[s*.081,.015,-.024],[.066,.042,.039],s*.31)
  }) : null
  ponytail?.position.set(0,.152,-.191)
  const eyes = part(head, 'eyes', b => {
    for (const s of sides) {
      b.oval(ink,[s*.081,0,.17],[.018,.028,.011])
      b.oval(ivory,[s*.081-.004,.01,.181],[.005,.006,.003])
      if (long) b.oval(ink,[s*.094,.017,.17],[.017,.005,.004],s*.31)
    }
  })
  eyes.position.y = -.005

  const arms = sides.map(s => {
    const upper = part(chest, 'sleeve'+s, b => {
      b.oval(sleeves,[0,-.016,0],[.084,.087,.086])
      b.loft(sleeves,[[-.265,.064,.066],[-.215,.077,.077],[-.047,.083,.085],[.006,.077,.077]])
      if (office) b.rod(ivory,[0,-.212,0],[0,-.258,0],.081)
    })
    const lower = part(chest, 'forearm'+s, b => {
      const fabric = office ? skin : sleeves
      b.oval(fabric,[0,0,0],[.069,.069,.07])
      b.rod(fabric,[0,0,0],[0,-.186,0],.069,.054)
      if (!office) b.rod(id === 9 || id === 4 ? trim : sleeves,[0,-.17,0],[0,-.204,0],.061,.056)
      if (office && s === 1) {
        b.rod(pants,[0,-.145,0],[0,-.177,0],.06)
        b.oval(gold,[.054,-.161,0],[.012,.027,.027])
      }
      b.oval(skin,[0,-.233,0],[.064,.079,.066])
      b.oval(skin,[-s*.045,-.224,.033],[.031,.044,.033],s*.25)
    })
    return { s, upper, lower }
  })

  const legs = sides.map(s => {
    const thigh = part(pelvis, 'thigh'+s, b => {
      b.loft(pants,[[-.356,.079,.082],[-.262,.085,.095],[-.053,.094,.112],[.038,.087,.103]])
    })
    const shin = part(pelvis,'shin'+s,b => {
      b.oval(pants,[0,0,0],[.082,.082,.088])
      b.loft(pants,[[-.303,.071,.072],[-.211,.079,.086],[-.042,.08,.082],[.007,.079,.082]])
      b.rod(ivory,[0,-.29,0],[0,-.337,0],.065)
    })
    const shoe = part(pelvis,'shoe',b => {
      const formal = office || id === 5
      b.loft(formal ? 0x211c26 : ivory,[[-.084,.075,.125,.037],[-.074,.086,.136,.038],[-.046,.087,.135,.038]],.62)
      b.loft(formal ? 0x493132 : villain ? ivory : pants,[[-.051,.086,.133,.04],[-.016,.086,.13,.038],
        [.014,.077,.095,.014],[.038,.07,.074,-.004]],.69)
      if (!formal) {
        for (let k=0;k<2;k++) b.box(villain ? top : ivory,[0,.011-k*.011,.077+k*.023],[.084,.012,.014])
        b.box(top,[0,-.012,-.076],[.085,.038,.011])
      }
    })
    return {s, thigh, shin, shoe}
  })

  const bodyEnd = builder?.indices.length ?? 0
  const flute = part(chest, 'danso', b => {
    b.rod(0xd89041,[0,0,0],[0,.677,0],.023,.02)
    for (const y of [.016,.111,.356,.571,.659]) {
      b.rod(0x623620,[0,y-.008,0],[0,y+.008,0],.024)
      b.rod(gold,[0,y+.007,0],[0,y+.011,0],.024)
    }
    b.rod(ink,[0,.677,0],[0,.679,0],.014)
    for (const y of [.239,.282,.325,.421,.465]) b.oval(ink,[0,y,-.022],[.009,.01,.003])
  })
  const fluteEnd = builder?.indices.length ?? 0
  const phone = part(chest, 'phone', b => {
    b.box(0x1c263b,[0,0,0],[.112,.195,.021])
    b.box(0x81dffe,[0,0,-.012],[.099,.174,.006])
    for (const x of [-.036,-.011]) b.oval(0x697b91,[x,.074,.012],[.011,.011,.005])
  })
  if (builder) cache.set(id, builder.finish(bodyEnd,fluteEnd))
  const figure = cache.get(id)!
  const mesh = new THREE.SkinnedMesh(figure.body,material)
  // Part vertices were authored in their own joint's local space. Identity
  // inverse bind matrices make the animated joint itself the full transform.
  mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4())
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.96,0),1.55)
  mesh.castShadow = true
  root.add(mesh)

  // Solve a joint between fixed endpoints. The pole vector tells the knee
  // or elbow in which direction to fold. Endpoint targets remain stationary
  // while the shoulders breathe or the player leans into a strike.
  const axis = new THREE.Vector3(), pole = new THREE.Vector3(), joint = new THREE.Vector3()
  const target = new THREE.Vector3(), fluteDir = new THREE.Vector3(), grip = new THREE.Vector3()
  function bend(start: THREE.Vector3, end: THREE.Vector3, upper: number, lower: number) {
    axis.subVectors(end,start)
    const distance = Math.max(.001,axis.length())
    axis.divideScalar(distance)
    const along = (distance * distance + upper * upper - lower * lower) / (2 * distance)
    pole.addScaledVector(axis,-axis.dot(pole)).normalize()
    return joint.copy(start).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,upper * upper - along * along)))
  }
  function aim(mesh: THREE.Bone, end: THREE.Vector3, length: number) {
    axis.subVectors(end,mesh.position)
    mesh.scale.y = axis.length()/length
    mesh.quaternion.setFromUnitVectors(down,axis.normalize())
  }
  const curve = THREE.MathUtils.smoothstep
  const phase = id * 2.399
  function pose(timeSeconds: number, action: string, progress: number) {
    const t = timeSeconds, p = THREE.MathUtils.clamp(progress,0,1)
    const seated = action === 'sit', walking = action === 'walk', reading = action === 'phone'
    const playing = action === 'flute', punching = action === 'punch', striking = action === 'strike'
    const cheering = action === 'cheer', attacking = punching || striking
    const carry = villain && (action === 'idle' || walking)
    const breath = Math.sin(t*(2.37+.03*id)+phase)
    const sway = Math.sin(t*1.34+phase)
    const step = t*10.5+phase, stride = walking ? Math.sin(step) : 0
    const bounce = cheering ? Math.abs(Math.sin(t*6+phase)) : 0
    const fakeTime = (t*1.29 + .1)%1
    const feint = playing ? curve(fakeTime,.13,.33)*(1-curve(fakeTime,.395,.76)) : 0
    const groove = id===8 && action==='idle' ? curve(Math.cos(t*1.12),-.3,.26) : 0
    const beat = groove*Math.sin(t*8+phase)
    const dancing = dancer && action==='idle'
    const rhythm = t*5.6+.21*Math.sin(t*1.7)
    const toss = dancing ? Math.sin(rhythm) : 0
    const hurt = action === 'hurt' ? curve(p,0,.13)*(1-curve(p,.13,1)) : 0
    const winning = action === 'win'
    const victory = winning ? curve(p,.12,.52) : 0
    const defeat = action === 'lose' ? curve(p,.03,.86) : 0
    const spring = winning ? curve(p,0,.15)*(1-curve(p,.15,.29))+.6*curve(p,.58,.69)*(1-curve(p,.69,.89)) : 0
    const flight = winning ? Math.max(0,1-((p-.432)/.215)**2) : 0
    const pump = victory*Math.sin(t*6.2+phase)
    const windup = attacking ? curve(p,0,.24)*(1-curve(p,.24,.45)) : 0
    const hit = attacking ? curve(p,.23,.45)*(1-curve(p,.47,.85)) : 0
    const follow = attacking ? curve(p,.45,.61)*(1-curve(p,.61,1)) : 0
    const seatY = .48/height+.09
    const hipY = seated ? seatY : .762+.006*breath-.033*stride*stride-.062*hurt-.037*windup+.105*bounce
    pelvis.position.set(.008*sway+.019*stride+.045*beat+.039*toss,hipY-.032*feint-.029*Math.abs(beat)-.024*toss*toss,.048*hit+.058*feint)
    pelvis.position.y += .169*flight-.086*spring-.206*defeat+.013*pump
    pelvis.position.z -= .096*defeat
    chest.rotation.set(
      (seated ? -.1 : reading ? .085 : walking ? .11 : .013)+.172*hit-.113*windup-.369*hurt+.028*beat+.335*feint,
      .034*sway-.113*stride-.51*windup+.44*hit+.45*follow+.31*feint+.22*beat,
      -.025*sway-.038*stride+.19*hurt+.063*windup-.057*hit+.097*beat-.129*toss
    )
    const turn = .17*Math.sin(t*.86+phase)+.076*Math.sin(t*1.64+phase)
    head.rotation.set(
      (reading ? .45 : villain ? -.065 : .01)+.021*breath-.23*hurt-.13*bounce-.12*hit-.245*feint+.152*beat,
      playing ? .049*sway-.26*feint : reading ? -.059 : turn-.32*chest.rotation.y,
      .027*sway+.09*hurt+(villain ? -.049 : 0)-.291*toss
    )
    if (dancing) {
      head.rotation.y += .396*Math.sin(rhythm-.57)
      head.rotation.x -= .116+.084*Math.cos(2*rhythm)
    }
    if (winning) {
      chest.rotation.x += .16*spring-.119*victory
      chest.rotation.z += .104*victory+.05*pump
      head.rotation.x -= .075*victory
      head.rotation.z -= .128*victory
    } else if (defeat) {
      chest.rotation.x += (.48+.027*breath)*defeat
      head.rotation.x += (.49+.048*breath)*defeat
      head.rotation.z -= .107*defeat
      head.rotation.y += .087*Math.sin(6.1*t)*defeat
    }
    if (ponytail) {
      ponytail.rotation.z = dancing ? .97*Math.sin(rhythm-.94) : .112*sway+.23*stride
      ponytail.rotation.x = dancing ? .183+.135*Math.cos(2*rhythm-.6) : .081*stride
    }
    const blink = (t+phase)%3.86
    eyes.scale.y = 1 - .92*Math.max(hurt,defeat,1-curve(Math.abs(blink-.16),0,.082))

    for (const {s,thigh,shin,shoe} of legs) {
      const lift = walking ? Math.max(0,Math.cos(step)*s) : 0
      thigh.position.set(s*.094,0,0)
      shoe.position.set(s*(seated ? .122 : .125+.045*windup+.052*victory+.038*defeat)-pelvis.position.x,
        .084+.122*lift+.105*bounce+.169*flight-pelvis.position.y,
        (seated ? .405+.035*s : .216*stride*s-.11*hit*s)-pelvis.position.z)
      shoe.rotation.set(-.14*lift,.088*s,0)
      pole.set(.073*s,0,1)
      if (seated) joint.set(s*.118,-.034,.343)
      else bend(thigh.position,shoe.position,.346,.344)
      shin.position.copy(joint)
      aim(thigh,joint,.346)
      aim(shin,shoe.position,.344)
    }

    if (reading) {
      phone.position.set(-.035,.366+.012*breath,.33)
      phone.rotation.set(-.395,.08,.036*sway)
    }
    const hasFlute = playing || striking || carry
    mesh.geometry = hasFlute ? figure.flute : reading ? figure.phone : figure.body
    if (playing) {
      grip.set(-.334+.151*feint,.153+.324*feint,.212+.251*feint)
      fluteDir.set(-.313+.118*feint+.165*Math.sin(t*8.1),.921-.543*feint,.212+.72*feint).normalize()
      flute.position.copy(grip).addScaledVector(fluteDir,-.088)
    } else if (striking || carry) {
      // Accelerate from over the shoulder, through the contact plane, then
      // arrest the swing low on the far side of the body.
      const sweep = curve(p,.23,.45)
      const arrive = striking ? curve(p,0,.226) : 0
      const recover = striking ? curve(p,.6,1) : 0
      const swing = arrive*(1-recover)
      const through = striking ? curve(p,.45,.62) : 0
      grip.set(-.266,-.061,.081+.124*stride)
      target.set(-.383+.373*sweep+.166*through,.619-.166*sweep-.328*through,.047+.409*sweep-.147*through)
      grip.lerp(target,swing)
      fluteDir.set(-.27,.64,.719).lerp(target.set(-.61+.2*sweep+1.12*through, .718-.566*sweep-.775*through, -.33+1.325*sweep-.616*through),swing).normalize()
      flute.position.copy(grip).addScaledVector(fluteDir,-.09)
    }
    if (hasFlute) flute.quaternion.setFromUnitVectors(up,fluteDir)

    for (const {s,upper,lower} of arms) {
      upper.position.set(s*(long ? .19 : .21),.376,0)
      const reach = stride*s
      target.set(s*(.253+.008*breath),-.077+.054*Math.abs(stride),.055-.183*reach)
      if (seated) target.set(s*.126,.078,.314)
      if (reading) {
        target.copy(phone.position)
        target.x += s*.073
        target.z -= .016
        target.y -= s === 1 ? .042+.012*Math.sin(5*t) : .055
      }
      if (playing) target.set(.272+.123*feint,.125+.151*feint,.181-.286*feint)
      if (groove) {
        target.y += .334*groove+.15*beat*s
        target.z += .255*groove-.09*beat*s
        target.x += .144*s*groove
      }
      if (dancing) target.set(s*(.384+.093*s*toss),.196+.127*s*toss,.224+.067*Math.cos(rhythm)*s)
      if (cheering) target.set(s*(.393+.042*breath),.75+.074*bounce,.105+.076*sway)
      if (winning) {
        // A quick knee dip, airborne fist pump and a sustained asymmetric V.
        const raise = s===-1 ? victory : curve(p,.21,.565)
        target.x += s*.123*raise
        target.y += (s===-1 ? .875 : .766)*raise+.046*pump*s+.166*spring
        target.z += .088*raise+.086*spring
      } else if (defeat) {
        // One palm to the brow, the other arm hanging over a bent knee.
        if (s===-1) target.lerp(grip.set(-.132,.572+.012*breath,.171),defeat)
        else target.lerp(grip.set(.208,-.047,.213),defeat)
      }
      if (hurt) {
        target.x += s*.293*hurt
        target.z += .144*hurt
        target.y += .394*hurt
      }
      if (attacking) {
        if (s === -1 && punching) {
          target.x += -.053*windup+.116*hit
          target.y += .353*windup+.521*hit+.188*follow
          target.z += .118*windup+.452*hit+.077*follow
        } else {
          target.x -= .135*(windup+hit+follow*.42)
          target.y += .444*windup+.25*hit+.131*follow
          target.z += .228*windup+.054*hit+.071*follow
        }
      }
      if (s===-1 && (playing || striking || carry)) target.copy(grip)
      pole.set(s*.68,-.83,-.82)
      bend(upper.position,target,.248,.233)
      lower.position.copy(joint)
      aim(upper,joint,.248)
      aim(lower,target,.233)
    }
  }
  pose(0,'idle',0)
  return { root, pose }
}
