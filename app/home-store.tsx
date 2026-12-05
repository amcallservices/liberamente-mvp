'use client';

import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {eur} from '@/lib/money';
import {marketplacePath,type MarketplaceLocale} from '@/lib/marketplace';

export type StoreBook={id:string;title:string;slug:string;category:string|null;price_cents:number;cover:string|null;author:string;sales:number;reviews:number;rating:number;plus:boolean};
type View='sales'|'reviews'|'new'|'plus';

function Stars({book,en}:{book:StoreBook;en:boolean}){
  if(!book.reviews) return <span className="lm-s-card__new">{en?'New':'Nuovo'}</span>;
  const value=book.rating.toLocaleString(en?'en-US':'it-IT',{minimumFractionDigits:1,maximumFractionDigits:1});
  const full=Math.round(book.rating);
  return <span className="lm-s-card__stars" aria-label={`${value} ${en?'out of 5':'su 5'}, ${book.reviews} ${en?'reviews':'recensioni'}`}>
    <span aria-hidden="true">{'★'.repeat(full)}<span className="lm-s-card__off">{'★'.repeat(5-full)}</span></span>
    <span className="lm-s-card__count">{book.reviews}</span>
  </span>;
}

export function BookCard({book,locale,rank}:{book:StoreBook;locale:MarketplaceLocale;rank?:number}){
  const en=locale==='en';
  return <Link className="lm-s-card" href={marketplacePath(locale,`/ebook/${book.slug}`)}>
    <span className="lm-s-card__cover">
      {rank!==undefined&&<span className="lm-s-card__rank">N° {rank}</span>}
      {book.cover?<img loading="lazy" src={book.cover} alt=""/>:<span className="lm-s-card__nocover">{book.title}</span>}
    </span>
    <span className="lm-s-card__title">{book.title}</span>
    <span className="lm-s-card__author">{book.author}</span>
    <Stars book={book} en={en}/>
    <span className="lm-s-card__buy"><span className="lm-s-card__price">{eur(book.price_cents)}</span>{book.plus&&<span className="lm-s-card__plus">Plus</span>}</span>
  </Link>;
}

/** Horizontal shelf of books with arrow buttons, like a store carousel. */
export function Shelf({books,locale,ranked=false,label}:{books:StoreBook[];locale:MarketplaceLocale;ranked?:boolean;label:string}){
  const en=locale==='en';
  const track=useRef<HTMLDivElement>(null);
  const [edges,setEdges]=useState({start:true,end:false});
  const update=()=>{const el=track.current;if(!el)return;setEdges({start:el.scrollLeft<8,end:el.scrollLeft+el.clientWidth>=el.scrollWidth-8});};
  useEffect(()=>{update();const el=track.current;if(!el)return;el.scrollLeft=0;update();},[books]);
  const move=(dir:number)=>{const el=track.current;if(!el)return;const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;el.scrollBy({left:dir*el.clientWidth*0.85,behavior:reduced?'auto':'smooth'});};
  return <div className="lm-shelf">
    <button type="button" className="lm-shelf__arrow lm-shelf__arrow--prev" onClick={()=>move(-1)} disabled={edges.start} aria-label={en?'Previous books':'Libri precedenti'}><span aria-hidden="true">‹</span></button>
    <div className="lm-shelf__track" ref={track} onScroll={update} role="list" aria-label={label}>
      {books.map((book,i)=><div role="listitem" key={book.id}><BookCard book={book} locale={locale} rank={ranked?i+1:undefined}/></div>)}
    </div>
    <button type="button" className="lm-shelf__arrow lm-shelf__arrow--next" onClick={()=>move(1)} disabled={edges.end} aria-label={en?'Next books':'Libri successivi'}><span aria-hidden="true">›</span></button>
  </div>;
}

/** The charts shelf: same lists as before (best sellers, top reviewed, new, Plus). */
export function ChartsShelf({lists,locale}:{lists:Record<View,StoreBook[]>;locale:MarketplaceLocale}){
  const en=locale==='en';
  const [view,setView]=useState<View>('sales');
  const tabs:{id:View;label:string;sort:string}[]=[
    {id:'sales',label:en?'Best sellers':'Più venduti',sort:'popolari'},
    {id:'reviews',label:en?'Top reviewed':'Più recensiti',sort:'recensiti'},
    {id:'new',label:en?'New':'Novità',sort:'novita'},
    ...(lists.plus.length?[{id:'plus' as View,label:en?'In Plus':'Inclusi in Plus',sort:'popolari&plus=1'}]:[]),
  ];
  const books=lists[view].length?lists[view]:lists.sales;
  const active=tabs.find(tab=>tab.id===view)??tabs[0];
  return <section className="lm-s-section" aria-labelledby="lm-charts-title">
    <div className="lm-s-head">
      <h2 id="lm-charts-title">{en?'Charts':'Classifiche'}</h2>
      <div className="lm-tabs" role="group" aria-label={en?'Choose a chart':'Scegli la classifica'}>
        {tabs.map(tab=><button key={tab.id} type="button" className={view===tab.id?'is-active':''} aria-pressed={view===tab.id} onClick={()=>setView(tab.id)}>{tab.label}</button>)}
      </div>
      <Link className="lm-s-more" href={marketplacePath(locale,`/catalogo?ordine=${active.sort}`)}>{en?'See all':'Vedi tutti'}</Link>
    </div>
    <Shelf books={books} locale={locale} ranked={view==='sales'} label={active.label}/>
  </section>;
}

export type FlipBook=StoreBook&{blurb:string};

/** 3D book in the banner: tilts with the mouse, opens on scroll or with the button,
 *  and the small covers switch title with a page-turn animation. */
export function BookFlip({books,locale}:{books:FlipBook[];locale:MarketplaceLocale}){
  const en=locale==='en';
  const [sel,setSel]=useState(0);
  const [flips,setFlips]=useState(0);
  const [tilt,setTilt]=useState({rx:4,ry:24});
  const [scrollOpen,setScrollOpen]=useState(0);
  const [forced,setForced]=useState<number|null>(null);
  const [reduced,setReduced]=useState(false);
  const last=useRef(-1);
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const onScroll=()=>{const el=root.current;if(!el)return;const r=el.getBoundingClientRect(),vh=window.innerHeight;const p=Math.round(Math.max(0,Math.min(1,(vh*0.9-r.top)/(vh*0.45)))*20)/20;if(p!==last.current){last.current=p;setScrollOpen(p);setForced(null);}};
    window.addEventListener('scroll',onScroll,{passive:true});onScroll();
    return ()=>window.removeEventListener('scroll',onScroll);
  },[]);
  const current=books[Math.min(sel,books.length-1)];
  if(!current) return null;
  const open=forced===null?scrollOpen:forced;
  const choose=(i:number)=>{if(i!==sel){setSel(i);setFlips(f=>f+1);}};
  const onMove=(e:React.MouseEvent<HTMLDivElement>)=>{if(reduced)return;const r=e.currentTarget.getBoundingClientRect();const x=(e.clientX-r.left)/r.width-0.5,y=(e.clientY-r.top)/r.height-0.5;setTilt({ry:Math.round(24+x*36),rx:Math.round(4-y*18)});};
  const href=marketplacePath(locale,`/ebook/${current.slug}`);
  const bookStyle={transform:`translateX(${Math.round(open*50-25)}%) rotateX(${Math.round(tilt.rx*(1-open*0.7))}deg) rotateY(${Math.round(tilt.ry*(1-open*0.85))}deg)`};
  const lidStyle={transform:`translateZ(16px) rotateY(${Math.round(-165*open)}deg)`};
  const flipClass=flips===0?'':flips%2?'lm-flipA':'lm-flipB';
  const badge=sel===0?(en?'The best seller':'Il più venduto'):(en?`No. ${sel+1} best seller`:`N° ${sel+1} tra i più venduti`);
  return <div className="lm-s-flip" ref={root} onMouseMove={onMove} onMouseLeave={()=>setTilt({rx:4,ry:24})}>
    <div className="lm-stage">
      <div className={flipClass} key={current.id}>
        <Link href={href} aria-label={`${en?'Open':'Apri'} ${current.title}`} className="lm-booklink">
          <div className="lm-book" style={bookStyle}>
            <div className="lm-book__back"/><div className="lm-book__spine"/><div className="lm-book__pages"/><div className="lm-book__top"/>
            <div className="lm-book__page" aria-hidden={open<0.5}>
              <p className="lm-book__title">{current.title}</p>
              <p className="lm-book__author">{current.author}</p>
              <p className="lm-book__blurb">{current.blurb}</p>
              <p className="lm-book__price">{eur(current.price_cents)}</p>
            </div>
            <div className="lm-book__lid" style={lidStyle}>
              {current.cover?<img src={current.cover} alt={`${en?'Cover of':'Copertina di'} ${current.title}`}/>:<span className="lm-book__nocover">{current.title}</span>}
              <div className="lm-book__inside"/>
            </div>
          </div>
        </Link>
      </div>
    </div>
    <div className="lm-s-flip__bar">
      <p className="lm-s-flip__badge" aria-live="polite">{badge}</p>
      <div className="lm-s-flip__thumbs">{books.map((book,i)=><button key={book.id} type="button" className={i===sel?'is-on':''} aria-pressed={i===sel} aria-label={`${en?'Show':'Mostra'} ${book.title}`} onClick={()=>choose(i)}>{book.cover?<img src={book.cover} alt=""/>:<span>{book.title}</span>}</button>)}</div>
      <button type="button" className="lm-s-flip__toggle" onClick={()=>setForced(open>0.5?0:1)}>{open>0.5?(en?'Close the book':'Chiudi il libro'):(en?'Leaf through':'Sfoglia il libro')}</button>
    </div>
  </div>;
}
