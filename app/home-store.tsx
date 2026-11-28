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
