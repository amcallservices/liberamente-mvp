'use client';

import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {marketplacePath,type MarketplaceLocale} from '@/lib/marketplace';

export type RingBook={id:string;slug:string;title:string;author:string;cover:string|null};

/** 3D ring of real book covers. Turns with scroll, drag and time; hover lifts a book,
 *  click opens it. Falls back to a plain row of covers without WebGL. */
export function BookRing({books,locale}:{books:RingBook[];locale:MarketplaceLocale}){
  const en=locale==='en';
  const host=useRef<HTMLDivElement>(null);
  const router=useRouter();
  const [hovered,setHovered]=useState<RingBook|null>(null);
  const [failed,setFailed]=useState(false);
  const [touched,setTouched]=useState(false);
  const list=books.filter(book=>book.cover).slice(0,14);

  useEffect(()=>{
    const el=host.current;if(!el||list.length<3)return;
    let disposed=false,frame=0,cleanup=()=>{};
    (async()=>{
      const THREE=await import('three');
      if(disposed)return;
      let renderer:import('three').WebGLRenderer;
      try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});}catch{setFailed(true);return;}
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      el.appendChild(renderer.domElement);
      renderer.domElement.setAttribute('aria-hidden','true');

      const scene=new THREE.Scene();
      const camera=new THREE.PerspectiveCamera(32,1,0.1,100);
      scene.add(new THREE.AmbientLight(0xffffff,1.6));
      const key=new THREE.DirectionalLight(0xfff1e0,2.2);key.position.set(3,6,10);scene.add(key);
      const rim=new THREE.DirectionalLight(0xffc94d,0.8);rim.position.set(-8,2,-4);scene.add(rim);

      const W=1.4,H=2.1,D=0.2,count=list.length;
      const radius=Math.max(3.2,(count*W*1.32)/(2*Math.PI));
      const ring=new THREE.Group();ring.rotation.x=0.06;scene.add(ring);
      const loader=new THREE.TextureLoader();
      const pages=new THREE.MeshStandardMaterial({color:0xf3ead9,roughness:0.9});
      const spine=new THREE.MeshStandardMaterial({color:0x142533,roughness:0.6});
      const geometry=new THREE.BoxGeometry(W,H,D);
      const meshes:import('three').Mesh[]=[];
      const textures:import('three').Texture[]=[];
      list.forEach((book,i)=>{
        const texture=loader.load(book.cover!);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());textures.push(texture);
        const front=new THREE.MeshStandardMaterial({map:texture,roughness:0.55});
        // Box faces: +x, -x, +y, -y, +z (cover), -z (back)
        const mesh=new THREE.Mesh(geometry,[pages,spine,pages,pages,front,spine]);
        const angle=(i/count)*Math.PI*2;
        mesh.position.set(Math.sin(angle)*radius,0,Math.cos(angle)*radius);
        mesh.rotation.y=angle;
        mesh.userData={index:i,angle,lift:0};
        ring.add(mesh);meshes.push(mesh);
      });

      const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const resize=()=>{
        const w=el.clientWidth,h=el.clientHeight;renderer.setSize(w,h,false);
        camera.aspect=w/h;
        const distance=radius+(camera.aspect<1?9.5:camera.aspect<1.4?7:5.2);
        camera.position.set(0,1.25,distance);camera.lookAt(0,-0.45,0);camera.updateProjectionMatrix();
      };
      resize();
      const ro=new ResizeObserver(resize);ro.observe(el);

      // Interaction state
      const pointer=new THREE.Vector2(-10,-10),ray=new THREE.Raycaster();
      let drag=0,velocity=0,dragging=false,lastX=0,moved=0,hoverIndex=-1,visible=true;
      const onDown=(e:PointerEvent)=>{dragging=true;moved=0;lastX=e.clientX;el.setPointerCapture?.(e.pointerId);setTouched(true);};
      const onMove=(e:PointerEvent)=>{
        const r=el.getBoundingClientRect();pointer.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);
        if(dragging){const dx=e.clientX-lastX;lastX=e.clientX;moved+=Math.abs(dx);velocity=dx*0.0055;drag+=velocity;}
      };
      const onUp=()=>{dragging=false;};
      const onLeave=()=>{pointer.set(-10,-10);dragging=false;};
      const onClick=()=>{if(moved>6||hoverIndex<0)return;router.push(marketplacePath(locale,`/ebook/${list[hoverIndex].slug}`));};
      el.addEventListener('pointerdown',onDown);el.addEventListener('pointermove',onMove);window.addEventListener('pointerup',onUp);el.addEventListener('pointerleave',onLeave);el.addEventListener('click',onClick);
      const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;});io.observe(el);

      const clock=new THREE.Clock();let spin=0;
      const tick=()=>{
        frame=requestAnimationFrame(tick);
        if(!visible||document.hidden)return;
        const dt=Math.min(clock.getDelta(),0.05);
        if(!dragging){velocity*=0.92;drag+=velocity;}
        if(!reduced&&!dragging&&hoverIndex<0)spin+=dt*0.12;
        const scroll=reduced?0:window.scrollY*0.0022;
        ring.rotation.y=-(spin+drag+scroll);
        ray.setFromCamera(pointer,camera);
        const hit=dragging?null:ray.intersectObjects(meshes,false)[0];
        const index=hit?(hit.object.userData.index as number):-1;
        if(index!==hoverIndex){hoverIndex=index;setHovered(index>=0?list[index]:null);el.style.cursor=index>=0?'pointer':'grab';}
        meshes.forEach(mesh=>{
          const target=mesh.userData.index===hoverIndex?1:0;
          mesh.userData.lift+=(target-mesh.userData.lift)*Math.min(1,dt*14);
          const lift=mesh.userData.lift,angle=mesh.userData.angle,r=radius+lift*0.55;
          mesh.position.set(Math.sin(angle)*r,lift*0.12,Math.cos(angle)*r);
          mesh.scale.setScalar(1+lift*0.12);
        });
        renderer.render(scene,camera);
      };
      tick();

      cleanup=()=>{
        cancelAnimationFrame(frame);ro.disconnect();io.disconnect();
        el.removeEventListener('pointerdown',onDown);el.removeEventListener('pointermove',onMove);window.removeEventListener('pointerup',onUp);el.removeEventListener('pointerleave',onLeave);el.removeEventListener('click',onClick);
        textures.forEach(t=>t.dispose());geometry.dispose();renderer.dispose();renderer.domElement.remove();
      };
    })().catch(()=>setFailed(true));
    return ()=>{disposed=true;cleanup();};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[books]);

  if(failed||list.length<3) return <div className="lm-ring lm-ring--flat">{list.map(book=><Link key={book.id} href={marketplacePath(locale,`/ebook/${book.slug}`)}><img src={book.cover!} alt={book.title}/></Link>)}</div>;

  return <div className="lm-ring-wrap">
    <div className="lm-ring" ref={host} role="img" aria-label={en?'Rotating shelf of book covers':'Scaffale rotante di copertine'}/>
    <p className="lm-ring__caption" aria-live="polite">{hovered?<><strong>{hovered.title}</strong> <span>{en?'by':'di'} {hovered.author}</span></>:<span>{touched?' ':(en?'Drag to turn the shelf, click a book to open it':'Trascina per girare lo scaffale, clicca un libro per aprirlo')}</span>}</p>
    <ul className="lm-sr-only">{list.map(book=><li key={book.id}><Link href={marketplacePath(locale,`/ebook/${book.slug}`)}>{book.title}</Link></li>)}</ul>
  </div>;
}
