// Nominal uncompressed WebGL storage submitted, including mipmaps. This is
// instrumentation for an isolated run. Driver padding and the system swap
// chain are not observable WebGL allocations. No interception in the product.
module.exports = function installStorageCounters() {
  const api=WebGL2RenderingContext.prototype;
  const bindings=new WeakMap();
  const state=ctx=>{
    if(!bindings.has(ctx)) bindings.set(ctx,{
      stats:{buffers:0,textures:0,renderbuffers:0,peak:0},
      formats:{},records:new WeakMap(),unit:ctx.TEXTURE0,bindings:new Map(),samplers:new Map(),
    });
    return bindings.get(ctx);
  };
  const total=s=>s.textures+s.renderbuffers+s.buffers;
  function change(ctx,obj,kind,size,details={}) {
    if(!obj) return;
    const {stats,records}=state(ctx);
    stats[kind]+=size-(records.get(obj)?.size||0);
    stats.peak=Math.max(stats.peak,total(stats));
    if(!size) records.delete(obj);
    else records.set(obj,{...details,size});
  }
  const patch=(name,update)=>{
    const old=api[name];
    api[name]=function(...args) {
      const result=old.apply(this,args);
      update(this,...args);
      return result;
    };
  };
  const formatNames={
    1:['R8','R8I','R8UI','R8_SNORM','STENCIL_INDEX8','RED','LUMINANCE','ALPHA'],
    2:['RG','RG8','RG8I','RG8UI','R16F','R16I','R16UI','DEPTH_COMPONENT16','RGB565','RGBA4','RGB5_A1','LUMINANCE_ALPHA'],
    3:['RGB','RGB8','SRGB8','DEPTH_COMPONENT24'],
    4:['RGBA','RGBA8','RGBA8I','RGBA8UI','SRGB8_ALPHA8','RG16F','R32F','R32I','R32UI','DEPTH_STENCIL',
      'RGB10_A2','R11F_G11F_B10F','DEPTH_COMPONENT32F','DEPTH24_STENCIL8'],
    6:['RGB16F'],8:['RGBA16F','RG32F','DEPTH32F_STENCIL8'],12:['RGB32F'],16:['RGBA32F'],
  };
  let sizes;
  function bytesPerPixel(c,format) {
    if(!sizes) sizes=new Map(Object.entries(formatNames).flatMap(([n,a])=>a.map(name=>[c[name],Number(n)])));
    const b=sizes.get(format);
    if(!b) state(c).formats[format]=true;
    return b||0;
  }
  const sampler=(c,t)=>{
    const {samplers,unit}=state(c);
    const type=t>=c.TEXTURE_CUBE_MAP_POSITIVE_X && t<=c.TEXTURE_CUBE_MAP_NEGATIVE_Z?c.TEXTURE_CUBE_MAP:t;
    return samplers.get(unit+'/'+type);
  };
  const texture=(c,t,levels,format,w,h,d=1)=>{
    let size=0;
    for(let i=0;i<levels;i++){
      size+=w*h*d;
      w=Math.max(1,w>>1);h=Math.max(1,h>>1);
      if(t===c.TEXTURE_3D)d=Math.max(1,d>>1);
    }
    change(c,sampler(c,t),'textures',size*bytesPerPixel(c,format)*(t===c.TEXTURE_CUBE_MAP?6:1),{format,levels});
  };
  patch('bindBuffer',(c,t,obj)=>state(c).bindings.set(t,obj));
  patch('bufferData',(c,t,a,usage,offset=0,length=0)=>{
    const size=typeof a==='number'?a:length?length*a.BYTES_PER_ELEMENT:(a?.byteLength||0)-offset*(a?.BYTES_PER_ELEMENT||0);
    change(c,state(c).bindings.get(t),'buffers',size);
  });
  patch('activeTexture',(c,u)=>{state(c).unit=u;});
  patch('bindTexture',(c,t,obj)=>{const s=state(c);s.samplers.set(s.unit+'/'+t,obj);});
  patch('texStorage2D',texture);
  patch('texStorage3D',texture);
  // Three r170 uses immutable storage for the ordinary texture path.
  patch('texImage2D',(c,t,level,format,...args)=>{
    if(level!==0) return;
    const [w,h]=args.length>=6?args:[args[2]?.width,args[2]?.height];
    if(w&&h) texture(c,t,1,format,w,h);
  });
  patch('bindRenderbuffer',(c,t,obj)=>state(c).bindings.set(t,obj));
  const renderbuffer=(c,t,samples,f,w,h)=>change(c,state(c).bindings.get(t),'renderbuffers',w*h*bytesPerPixel(c,f)*Math.max(1,samples));
  patch('renderbufferStorage',(c,t,f,w,h)=>renderbuffer(c,t,1,f,w,h));
  patch('renderbufferStorageMultisample',renderbuffer);
  for(const [name,kind] of [['Buffer','buffers'],['Texture','textures'],['Renderbuffer','renderbuffers']]){
    patch('delete'+name,(c,obj)=>change(c,obj,kind,0));
  }
  window.storageSnapshot=(gl,reset=false)=>{
    const {stats,formats}=state(gl);
    const result={...stats,bytes:total(stats),unsupported:Object.keys(formats)};
    if(reset) stats.peak=total(stats);
    return result;
  };
};
