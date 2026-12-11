/* Procedural 3D cartoon engine. Characters are reusable articulated meshes. */
export const cast = {
  chintu:{name:'चिंटू',shirt:'#36aba9',skin:'#d9905c',hair:'#30232c',height:1, pitch:1.42},
  mother:{name:'मम्मी',shirt:'#b94f85',skin:'#c98354',hair:'#35242d',height:1.26,pitch:1.12},
  father:{name:'पापा',shirt:'#758cc5',skin:'#b8764d',hair:'#342931',height:1.30,pitch:.82},
  golu:{name:'गोलू',shirt:'#ef984b',skin:'#c38050',hair:'#362932',height:.95,pitch:1.25},
  teacher:{name:'टीचर',shirt:'#7556ad',skin:'#d48e60',hair:'#312734',height:1.24,pitch:.96},
  narrator:{name:'सूत्रधार',pitch:1},
  cat:{name:'मिन्नी'}
};
const clamp = (n,a=0,b=1)=>Math.max(a,Math.min(n,b));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const norm=v=>{const m=Math.hypot(...v);return v.map(n=>n/m)};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const rgba=new Map();
function color(hex){
  if(!rgba.has(hex)) rgba.set(hex,[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
  return rgba.get(hex);
}
function sphere(){
  const vertices=[];
  const p=(a,b)=>[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];
  for(let y=0;y<10;y++)for(let x=0;x<16;x++){
    const a=y*Math.PI/10,b=x*Math.PI/8,c=a+Math.PI/10,d=b+Math.PI/8;
    const q=p(a,b),r=p(a,d),s=p(c,b),t=p(c,d);
    for(const v of [q,s,r,r,s,t]) vertices.push(...v,...v);
  }
  return vertices;
}
function boxMesh(){
  const result=[];
  for(let axis=0;axis<3;axis++)for(const side of [-1,1]){
    const normal=[0,0,0];normal[axis]=side;
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
      const v=[...normal];v[(axis+1)%3]=a;v[(axis+2)%3]=b;
      result.push(...v,...normal);
    }
  }
  return result;
}
function setupGL(canvas){
  const gl=canvas.getContext('webgl',{antialias:true,preserveDrawingBuffer:true});
  if(!gl)return null;
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,`
    attribute vec3 p,n;
    uniform vec3 center,size,eye,right,up,forward;
    uniform vec2 scale,turn;
    varying vec3 normal;
    varying float depth;
    vec3 rotate(vec3 v){return vec3(v.x*turn.x+v.z*turn.y,v.y,-v.x*turn.y+v.z*turn.x);}
    void main(){
      vec3 v=rotate(p*size)+center-eye;
      float z=dot(v,forward); depth=z;
      normal=rotate(n/size);
      gl_Position=vec4(dot(v,right)*scale.x,dot(v,up)*scale.y,z*1.004-.10,z);
    }`],[gl.FRAGMENT_SHADER,`
    precision mediump float;
    varying vec3 normal;
    varying float depth;
    uniform vec3 paint,haze;
    void main(){
      vec3 n=normalize(normal);
      float key=max(0.,dot(n,normalize(vec3(-.55,.85,.54))));
      float rim=max(0.,dot(n,normalize(vec3(.4,.25,-.8))));
      vec3 lit=paint*(.68+.37*key)+vec3(.09,.05,.025)*key+vec3(.07,.09,.12)*rim;
      gl_FragColor=vec4(mix(lit,haze,smoothstep(15.,48.,depth)*.7),1.);
    }`]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniforms=Object.fromEntries('center size eye right up forward scale paint haze turn'.split(' ').map(k=>[k,gl.getUniformLocation(program,k)]));
  const attrs=['p','n'].map(k=>gl.getAttribLocation(program,k));
  attrs.forEach(i=>gl.enableVertexAttribArray(i));
  const meshes=[sphere(),boxMesh()].map(list=>{
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(list),gl.STATIC_DRAW);
    return {buffer,count:list.length/6};
  });
  return function draw(queues,{eye,forward,right,up,horizon}){
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clearColor(...color(horizon),1);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    for(const [name,value] of Object.entries({eye,forward,right,up,haze:color(horizon)}))gl.uniform3fv(uniforms[name],value);
    gl.uniform2f(uniforms.scale,2.10*canvas.height/canvas.width,2.10);
    meshes.forEach(({buffer,count},i)=>{
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      attrs.forEach((a,j)=>gl.vertexAttribPointer(a,3,gl.FLOAT,false,24,j*12));
      for(const [x,y,z,a,b,c,hex,r] of queues[i]){
        gl.uniform3f(uniforms.center,x,y,z);gl.uniform3f(uniforms.size,a,b,c);
        gl.uniform3fv(uniforms.paint,color(hex));gl.uniform2f(uniforms.turn,Math.cos(r),Math.sin(r));
        gl.drawArrays(gl.TRIANGLES,0,count);
      }
    });
  };
}

export function makeEngine(canvas){
  const draw=setupGL(canvas)||setupSoftware(canvas);
  const queues=[[],[]];
  const ball=(x,y,z,a,b,c,h,r=0)=>queues[0].push([x,y,z,a,b,c,h,r]);
  const cube=(x,y,z,a,b,c,h,r=0)=>queues[1].push([x,y,z,a,b,c,h,r]);
  function person(id,x,z,t,options={}){
    const {shirt,skin,hair,height}=cast[id];
    const {facing=0,walk=0,speak=0,gesture=0,sit=0, lift=0}=options;
    const stride=Math.sin(t*8)*walk;
    const y=lift+Math.abs(stride)*.05+Math.sin(t*3)*.022-sit*.33;
    const cos=Math.cos(facing),sin=Math.sin(facing);
    const piece=(dx,dy,dz,a,b,c,col)=>{
      ball(x+(dx*cos+dz*sin)*height,y+dy*height,z+(dz*cos-dx*sin)*height,a*height,b*height,c*height,col,facing);
    };
    piece(0,.93,0,.31,.39,.22,shirt);
    piece(0,1.23,.025,.115,.16,.105,skin);
    piece(0,1.52,0,.356,.35,.29,skin);
    piece(0,1.69,-.078,.36,.25,.27,hair);
    for(let i=-2;i<=2;i++) piece(i*.102,1.727+Math.abs(i)*.018,.155,.113,.105,.123,hair);
    piece(0,1.47,.286,.064,.053,.064,skin);
    const blink=Math.pow(Math.max(0,Math.cos(t*1.47+x*3)),70);
    for(const side of [-1,1]){
      const arm=side*stride*.25;
      const handY=.71+gesture*(.12+.18*Math.sin(t*4+side));
      piece(side*.345,1.50,-.001,.069,.104,.064,skin);
      piece(side*.133,1.552,.242,.080,.078*(1-.92*blink),.055,'#fff2df');
      piece(side*.133+.013,1.549,.288,.037,.05*(1-.92*blink),.019,'#382531');
      piece(side*.133+.023,1.568,.303,.012,.015*(1-.92*blink),.008,'#ffffff');
      piece(side*.218,1.448,.22,.071,.036,.028,'#db805f');
      piece(side*.31,.983,.005,.105,.22,.105,shirt);
      piece(side*.39,mix(.86,handY,.58),.07-arm,.081,.18,.081,skin);
      piece(side*.42,handY,.105-arm,.093,.105,.082,skin);
      piece(side*.13,.395+sit*.12,.03+stride*side*.14,.117,.34-sit*.09,.117,'#36435e');
      piece(side*.133,.102+sit*.11+Math.max(0,side*stride)*.10,.10+stride*side*.23,.14,.096,.224,'#372a3c');
    }
    piece(0,1.378,.245,.108,.022+speak*.064,.035,'#723e49');
    if(speak>.42) piece(0,1.384,.267,.077,.013,.019,'#ffe3c8');
    if(id==='mother'||id==='teacher') piece(0,1.546,-.255,.193,.21,.158,hair);
  }
  function cat(x,y,z,t,walk=0,speak=0){
    const fur='#ef9847',cream='#ffe2a3';
    const bob=walk*Math.abs(Math.sin(t*10))*.055;
    ball(x,y+.235+bob,z-.045,.33,.223,.24,fur);
    ball(x+.17,y+.393+bob,z+.133,.226,.214,.19,fur);
    for(const side of [-1,1]){
      ball(x+.17+side*.14,y+.546+bob,z+.092,.078,.142,.056,fur);
      ball(x+.17+side*.14,y+.555+bob,z+.126,.038,.078,.026,'#e88886');
      ball(x+.17+side*.086,y+.422+bob,z+.291,.049,.053,.025,'#fff1be');
      ball(x+.18+side*.086,y+.427+bob,z+.311,.022,.036,.012,'#51413a');
      ball(x+.17+side*.068,y+.352+bob,z+.286,.074,.051,.037,cream);
      for(const front of [-1,1]) ball(x+front*.20,y+.092+Math.max(0,Math.sin(t*10+front*side))*walk*.087,z+side*.119,.075,.097,.075,fur);
    }
    ball(x+.176,y+.383+bob,z+.322,.036,.025,.023,'#a65063');
    ball(x+.176,y+.326+bob,z+.306,.042,.012+speak*.027,.021,'#6d3d4d');
    for(let i=0;i<8;i++) ball(x-.22-i*.055,y+.22+i*.043+Math.sin(t*4+i*.3)*.038,z-.045+i*.016,.06,.064,.06,fur);
  }
  function bag(x,y,z,t,open=0){
    ball(x,y+.35,z,.34,.40,.209,'#c95259');
    ball(x,y+.27,z+.165,.255,.207,.078,'#ef8a69');
    ball(x,y+.53+open*.07,z+.142,.24,.048,.063,'#713e56');
    cube(x,y+.29,z+.241,.143,.018,.009,'#ffe2a2');
    ball(x,y+.72,z,.122,.066,.054,'#754358');
  }
  function tree(x,z,h=1){
    cube(x,.8*h,z,.13*h,.8*h,.13*h,'#966443');
    for(const [dx,dy,dz,col] of [[-.39,1.95,0,'#609576'],[.35,2.04,0,'#509279'],[0,2.39,.12,'#79ae7a']])
      ball(x+dx*h,dy*h,z+dz*h,.66*h,.72*h,.63*h,col);
  }
  function windowAt(x,y,z){
    cube(x,y,z,1.01,.79,.057,'#946c66');
    for(const dx of [-.48,.48])for(const dy of [-.36,.36])cube(x+dx,y+dy,z+.065,.446,.328,.026,'#9ed4d5');
    ball(x+.35,y+.39,z+.096,.162,.16,.017,'#fff0a6');
    cube(x,y-.83,z+.09,1.092,.065,.15,'#d49e78');
  }
  function table(x,z,y=.88){
    cube(x,y,z,.86,.066,.46,'#a87058');cube(x,y+.068,z,.87,.034,.47,'#dc9c6c');
    for(const dx of [-.72,.72])for(const dz of [-.33,.33])cube(x+dx,y*.48,z+dz,.054,y*.48,.054,'#8d665b');
  }
  function room(set){
    if(set==='street'||set==='bus'){
      cube(0,-.12,0,34,.10,35,'#8ab582');cube(0,-.08,2,30,.04,2.25,'#bcabb3');
      for(let i=-21;i<=21;i+=3) cube(i,-.026,2,.65,.008,.043,'#fce7b2');
      for(let i=-18;i<=18;i+=3){
        tree(i,-5,1+(i%4)*.06);
        cube(i,1,-9,1.31,1,1.1,i%2?'#e4ac86':'#e6c295');
        cube(i,2,-9,1.39,.16,1.17,'#af7376');
      }
      if(set==='bus'){
        cube(0,.2,-.25,3.9,.16,1.16,'#b88762');
        cube(0,1.26,-1.46,3.88,1.02,.085,'#e9a754');
        for(let i=-2;i<=2;i++) cube(i*1.5,1.55,-1.36,.65,.44,.045,'#a6d6d6');
        cube(0,2.32,-.68,3.9,.13,.91,'#f2bf65');
        cube(0,.39,1.14,3.9,.34,.113,'#d8874c');
        for(const x of [-2.73,2.73])ball(x,.16,1.26,.42,.43,.18,'#4a4253');
      }
      return;
    }
    const school=set==='school', kitchen=set==='kitchen', bedroom=set==='home';
    cube(0,-.122,0,8,.11,7,school?'#cfa582':'#ddaa84');
    for(let i=-7;i<8;i++)cube(i,-.004,0,.009,.006,7,'#b98671');
    cube(0,2.6,-3.05,7,2.6,.11,school?'#e8c8a2':kitchen?'#f1c096':'#e7a486');
    cube(-5.2,2.6,-.5,.12,2.6,2.6,school?'#e0b790':'#d99783');
    cube(0,.22,-2.89,6.95,.21,.065,'#b68172');
    windowAt(-2.55,2.38,-2.86);
    if(school){
      cube(1.10,2.22,-2.87,1.65,.8,.055,'#85594f');
      cube(1.10,2.22,-2.79,1.57,.72,.027,'#467a70');
      for(let i=0;i<4;i++)cube(.67+i*.25,2.2+Math.sin(i)*.09,-2.75,.08,.018,.009,'#b1c5a8');
      table(1.55,-.65);table(-1.63,-.8,.66);
      cube(1.28,1.005,-.58,.21,.041,.141,'#c17570');
      cube(1.28,1.058,-.58,.18,.015,.126,'#fff0cd');
    }else if(kitchen){
      cube(1.86,.61,-2.18,1.35,.59,.43,'#679a8d');
      cube(1.86,1.23,-2.18,1.40,.08,.48,'#f7d2a2');
      for(let i=0;i<3;i++)cube(1.01+i*.84,.69,-1.728,.33,.38,.036,'#7eac97');
      table(-1.6,-.84);
      ball(-1.6,1.015,-.73,.24,.032,.16,'#f9e6bb');
      ball(-1.6,1.045,-.73,.15,.034,.11,'#bf7d4e');
    }else{
      cube(-1.68,.30,-.9,1.07,.25,.66,'#a66c5e');
      cube(-1.68,.59,-.9,1.10,.115,.69,'#f0d6a2');
      cube(-1.35,.725,-.87,.74,.095,.64,'#7798aa');
      ball(-2.36,.73,-.86,.31,.12,.43,'#ffe6bd');
      cube(-2.82,.59,-.9,.10,.55,.67,'#aa7661');
      table(2.25,-1.78,.67);
    }
    const rug=school?'#deb080':'#8ca7a1';
    cube(0,.015,.63,2.67,.013,.83,rug);
    for(let i=-4;i<=4;i++)cube(i*.54,.032,.63,.019,.005,.78,school?'#efc396':'#bed0af');
    if(bedroom||kitchen){
      ball(3.18,.29,-1.64,.23,.28,.22,'#bc755a');
      for(let i=0;i<7;i++)ball(3.18+Math.sin(i*2)*.14,.65+i*.039,-1.65+Math.cos(i*2)*.10,.12,.21,.068,'#6d986e',i);
    }
  }
  return function render(scene,t,{speaking='',mouth=0,camera='auto',zoom=1,rotation=0}={}){
    queues.forEach(q=>q.length=0);
    const set=scene.set;
    room(set);
    const progress=t/Math.max(1,scene.seconds);
    const mode=scene.action;
    const castList=scene.cast||['chintu','cat'];
    const active=speaking||scene.lines?.[0]?.[1];
    const move=mode==='walk'||mode==='rush';
    const kidX=mode==='rush'?mix(-1.5,.35,ease(progress*1.65)):move?mix(-2.3,1.5,ease(progress)):-.55;
    const options=(id,extra={})=>({speak:id===active?mouth:0,gesture:id===active?.85:.25,...extra});
    if(castList.includes('chintu')) person('chintu',kidX,mode==='bus'?-.53:.44,t,options('chintu',{walk:move?.95:0,sit:mode==='wake'?0.78:0,facing:move?.65:.11}));
    if(castList.includes('mother')) person('mother',mode==='call'?-.05:1.03,-.15,t,options('mother',{facing:-.31}));
    if(castList.includes('father')) person('father',-2.15,-1.18,t,options('father',{facing:.4}));
    if(castList.includes('teacher')) person('teacher',2.10,-1.03,t,options('teacher',{facing:-.27}));
    if(castList.includes('golu')) person('golu',-1.75,-.44,t,options('golu',{facing:.21,sit:mode==='class'?.55:0}));
    const bx=move?kidX-.37:.47,bz=mode==='bus'?.38:.83;
    const jump=mode==='reveal'||mode==='desk';
    const hide=mode==='hide'||mode==='bus'||mode==='class';
    const phase=clamp((progress-.21)*3);
    if(castList.includes('cat') && (!hide||mode==='hide'&&phase<.86)){
      const cx=jump?mix(bx,1.23,ease(phase)):hide?mix(2.2,bx,ease(phase)):mode==='ending'?.50:1.28;
      const cy=jump?Math.sin(Math.PI*phase)*.73+ease(phase)*(mode==='desk'?1:0):hide?.56*Math.sin(Math.PI*phase):0;
      cat(cx,cy,jump?mix(bz,-.50,ease(phase)):.94,t,hide||jump?.65:.22,active==='cat'?mouth:0);
    }
    if(mode==='ending')ball(.54,.105,.93,.66,.13,.45,'#ad7558');
    else bag(bx,0,bz,t,mode==='hide'||jump?1:0);
    const shots=['wide','medium','close'];
    const shot=camera==='auto'?shots[Math.floor(t/7)%shots.length]:camera;
    const focus=shot==='wide'?0:active==='teacher'?1.21:active==='mother'?.68:active==='cat'?.57:kidX*.56;
    const dist=({wide:6.6,medium:5.25,close:4.35}[shot]||6.6)/zoom;
    const tilt=rotation*Math.PI/180;
    const eye=[focus+Math.sin(t*.14)*.38+1.05,shot==='close'?2.14:2.85,dist];
    const target=[focus,shot==='close'?1.02:1.15,-.20];
    const forward=norm(target.map((v,i)=>v-eye[i]));
    const horizontal=norm(cross(forward,[0,1,0]));
    const vertical=cross(horizontal,forward);
    const horizon=set==='street'||set==='bus'?'#a7c9d6':'#e8bb99';
    const right=horizontal.map((v,i)=>v*Math.cos(tilt)+vertical[i]*Math.sin(tilt));
    const up=vertical.map((v,i)=>v*Math.cos(tilt)-horizontal[i]*Math.sin(tilt));
    draw(queues,{eye,forward,right,up,horizon});
  };
}


/* Perspective and depth are calculated from the same 3D scene on browsers
   that disable WebGL. Ellipsoids use projected silhouettes with soft shading. */
function setupSoftware(canvas){
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('The browser could not create a 2D drawing surface.');
  const faces=[
    [[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]],
    [[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1]],
    [[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]],
    [[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]],
    [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],
    [[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]]
  ];
  const shades=[.88,.82,1.10,.66,.99,.77];
  const rgb=(hex,light)=>'rgb('+color(hex).map(c=>Math.round(clamp(c*light)*255)).join(',')+')';
  const near=.14;
  return function draw([balls,boxes],{eye,forward,right,up,horizon}){
    const w=canvas.width,h=canvas.height,f=h*1.05;
    const transform=(x,y,z)=>{
      const offset=[x-eye[0],y-eye[1],z-eye[2]];
      return [dot(offset,right),dot(offset,up),dot(offset,forward)];
    };
    const screen=([x,y,z])=>[w/2+x*f/z,h/2-y*f/z];
    function clip(points){
      const visible=[];
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length];
        if(a[2]>=near)visible.push(a);
        if((a[2]>=near)!==(b[2]>=near)){
          const t=(near-a[2])/(b[2]-a[2]);
          visible.push([mix(a[0],b[0],t),mix(a[1],b[1],t),near]);
        }
      }
      return visible;
    }
    ctx.fillStyle=horizon;
    ctx.fillRect(0,0,w,h);
    const surfaces=[];
    for(const [x,y,z,a,b,c,hex,r] of boxes){
      const cos=Math.cos(r),sin=Math.sin(r);
      const level=a>=5||c>=5||b>=2?1:0;
      for(const [index,face] of faces.entries()){
        const points=face.map(([dx,dy,dz])=>transform(x+dx*a*cos+dz*c*sin,y+dy*b,z+dz*c*cos-dx*a*sin));
        const normal=cross(points[1].map((n,i)=>n-points[0][i]),points[2].map((n,i)=>n-points[0][i]));
        if(dot(points[0],normal)<0)continue;
        const projected=clip(points).map(screen);
        if(projected.length<3)continue;
        const depth=points.reduce((sum,p)=>sum+p[2],0)/4+level*100;
        const paint=rgb(hex,shades[index]);
        surfaces.push([depth,()=>{
          ctx.beginPath();
          projected.forEach(([px,py],i)=>{if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});
          ctx.closePath();
          ctx.fillStyle=paint;ctx.fill();
        }]);
      }
    }
    for(const [x,y,z,a,b,c,hex,r] of balls){
      const pos=transform(x,y,z);
      if(pos[2]<near)continue;
      const [px,py]=screen(pos);
      const cos=Math.cos(r),sin=Math.sin(r);
      const axes=[[a*cos,0,-a*sin],[0,b,0],[c*sin,0,c*cos]];
      const weights=vector=>Math.hypot(...axes.map(axis=>dot(axis,vector)))*f/pos[2];
      const rx=weights(right),ry=weights(up);
      if(px+rx<0||px-rx>w||py+ry<0||py-ry>h)continue;
      surfaces.push([pos[2]-weights(forward)*pos[2]/f*.34,()=>{
        const light=ctx.createRadialGradient(-.29,-.38,.02,0,0,1.10);
        light.addColorStop(0,rgb(hex,1.20));
        light.addColorStop(.60,rgb(hex,.99));
        light.addColorStop(1,rgb(hex,.64));
        ctx.save();ctx.translate(px,py);ctx.scale(rx,ry);
        ctx.fillStyle=light;ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();ctx.restore();
      }]);
    }
    surfaces.sort((a,b)=>b[0]-a[0]);
    surfaces.forEach(([,paint])=>paint());
  };
}
