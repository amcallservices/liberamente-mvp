import Link from 'next/link';
import type {Metadata} from 'next';
import {admin} from '@/lib/supabase/admin';
import {coverUrl,COVER_THUMB} from '@/lib/covers';
import {eur} from '@/lib/money';
import {BookFlip,ChartsShelf,Shelf,type FlipBook,type StoreBook} from './home-store';
import {BookRing} from './home-ring';
import {PlusCalculator} from './plus-calculator';
import {marketplaceLocale,marketplacePath} from '@/lib/marketplace';
import {seoLocale,storefrontMetadata} from '@/lib/seo';

export async function generateMetadata({searchParams}:{searchParams:Promise<{market?:string}>}):Promise<Metadata>{
  return storefrontMetadata(seoLocale((await searchParams).market),'home');
}

function shorten(text:string|null,max=240){const clean=(text||'').replace(/[#*_>`]/g,'').replace(/\s+/g,' ').trim();if(clean.length<=max)return clean;const cut=clean.slice(0,max);return cut.slice(0,cut.lastIndexOf(' '))+'…';}

export default async function Home({searchParams}:{searchParams:Promise<{market?:string}>}){
  const locale=marketplaceLocale((await searchParams).market),english=locale==='en',local=(path:string)=>marketplacePath(locale,path);
  // La home è pubblica: il client server legge soltanto i campi pubblici,
  // compreso il nome visualizzato dell'autore.
  const supabase=admin();
  const [{data},{data:statsRows}]=await Promise.all([
    supabase.from('books').select('id,title,slug,description,category,categories,price_cents,cover_path,plus_enabled,profiles!books_author_id_fkey(display_name)').eq('status','published').eq('marketplace_locale',locale).order('published_at',{ascending:false}).limit(80),
    supabase.from('book_discovery_stats').select('book_id,sales_count,review_count,average_rating'),
  ]);
  const stats=new Map<string,any>((statsRows??[]).map((row:any)=>[row.book_id,row]));
  const books:FlipBook[]=(data??[]).map((book:any)=>{const stat=stats.get(book.id),profile=Array.isArray(book.profiles)?book.profiles[0]:book.profiles;return {id:book.id,title:book.title,slug:book.slug,category:book.category,price_cents:book.price_cents,cover:coverUrl(book.cover_path,COVER_THUMB),author:profile?.display_name||(english?'Independent author':'Autore indipendente'),sales:Number(stat?.sales_count??0),reviews:Number(stat?.review_count??0),rating:Number(stat?.average_rating??0),plus:Boolean(book.plus_enabled),blurb:shorten(book.description)}});
  const byTitle=(a:StoreBook,b:StoreBook)=>a.title.localeCompare(b.title,'it');
  const bestSellers=[...books].sort((a,b)=>b.sales-a.sales||byTitle(a,b)).slice(0,14);
  const mostReviewed=[...books].sort((a,b)=>b.reviews-a.reviews||b.rating-a.rating||byTitle(a,b)).slice(0,14);
  const newReleases=books.slice(0,14);
  const plusPicks=books.filter(book=>book.plus).sort((a,b)=>b.sales-a.sales||byTitle(a,b)).slice(0,14);
  const categoryCounts=new Map<string,number>();
  books.forEach(book=>{if(book.category)categoryCounts.set(book.category,(categoryCounts.get(book.category)??0)+1)});
  const topCategories=[...categoryCounts.entries()].filter(([,count])=>count>=4).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([name])=>name);
  const averageCents=bestSellers.length?Math.round(bestSellers.slice(0,4).reduce((sum,book)=>sum+book.price_cents,0)/Math.min(4,bestSellers.length)):600;
  const authorNames=[...new Set(books.map(book=>book.author).filter(name=>name&&!/indipendente|independent/i.test(name)))].slice(0,3);
  const authorList=authorNames.length>1?`${authorNames.slice(0,-1).join(', ')} ${english?'and':'e'} ${authorNames[authorNames.length-1]}`:authorNames[0];
  const flipBooks=bestSellers.slice(0,3);
  const ringBooks=[...new Map([...bestSellers,...plusPicks,...newReleases,...books].filter(book=>book.cover).map(book=>[book.id,book])).values()].slice(0,14);

  const t=english?{
    bannerTitle:'Read without limits with LIBERAMENTE Plus',momentTitle:'Leaf through the best sellers',momentCopy:'The three books readers buy most on LIBERAMENTE. Open them here, then carry on from their page.',bannerCopy:'Every included ebook by independent authors, for one monthly price. Cancel anytime.',perMonth:'per month',tryPlus:'Discover Plus',browse:'Browse the catalogue',
    seeAll:'See all',publish:'Publish your ebook',
    category:'Popular in',plusTitle:'How much do you save with Plus?',plusCopy:'With LIBERAMENTE Plus you read the included ebooks in sequence, without downloads. Every page you read goes towards the authors’ share.',
    authorsTitle:'From draft to reader',authorsCopy:'Upload your manuscript, follow the review and track sales and royalties in one place. If the book is still to be written, Scrittore.site helps you from the first page.',write:'Write your book',royalty:'royalties on every non-refunded sale, paid on the 30th of every month.',already:'Already publishing on LIBERAMENTE:',
    emptyTitle:'The library is taking shape',empty:'The first approved ebooks will be available here soon.',submit:'Submit an ebook for review',
  }:{
    bannerTitle:'Leggi senza limiti con LIBERAMENTE Plus',momentTitle:'Sfoglia i più venduti',momentCopy:'I tre libri più acquistati dai lettori di LIBERAMENTE. Aprili qui, poi continua dalla loro pagina.',bannerCopy:'Tutti gli ebook aderenti di autori indipendenti, a un solo prezzo al mese. Annulli quando vuoi.',perMonth:'al mese',tryPlus:'Scopri Plus',browse:'Sfoglia il catalogo',
    seeAll:'Vedi tutti',publish:'Pubblica il tuo ebook',
    category:'I più amati in',plusTitle:'Quanto risparmi con Plus?',plusCopy:'Con LIBERAMENTE Plus leggi in sequenza gli ebook aderenti, senza download. Ogni pagina che leggi va a comporre la quota degli autori.',
    authorsTitle:'Dalla bozza al lettore',authorsCopy:'Carica il manoscritto, segui la revisione e controlla vendite e royalty in un unico spazio. Se il libro è ancora da scrivere, Scrittore.site ti accompagna dalla prima pagina.',write:'Scrivi il tuo libro',royalty:'di royalty su ogni vendita non rimborsata, con pagamenti il 30 di ogni mese.',already:'Su LIBERAMENTE pubblicano già',
    emptyTitle:'La libreria sta prendendo forma',empty:'I primi ebook approvati saranno disponibili qui a breve.',submit:'Invia un ebook alla revisione',
  };

  if(!books.length) return <div className="lm-store"><div className="lm-s-wrap lm-s-empty"><h1>{t.emptyTitle}</h1><p>{t.empty}</p><Link className="lm-s-btn lm-s-btn--primary" href={local('/autore')}>{t.submit}</Link></div></div>;

  return <div className="lm-store">
    <section className="lm-s-hero">
      <div className="lm-s-wrap lm-s-hero__copy">
        <h1>{t.bannerTitle}</h1>
        <p>{t.bannerCopy}</p>
        <div className="lm-s-hero__actions"><p className="lm-s-banner__price"><strong>4,99 €</strong> {t.perMonth}</p><Link className="lm-s-btn lm-s-btn--primary" href={local('/plus')}>{t.tryPlus}</Link><Link className="lm-s-btn lm-s-btn--ghost" href={local('/catalogo')}>{t.browse}</Link></div>
      </div>
      <BookRing books={ringBooks} locale={locale}/>
    </section>

    <div className="lm-s-wrap lm-s-body">
      <ChartsShelf locale={locale} lists={{sales:bestSellers,reviews:mostReviewed,new:newReleases,plus:plusPicks}}/>

      <section className="lm-s-moment"><div className="lm-s-moment__copy"><h2>{t.momentTitle}</h2><p>{t.momentCopy}</p><Link className="lm-s-more" href={local('/catalogo?ordine=popolari')}>{t.seeAll}</Link></div><BookFlip books={flipBooks} locale={locale}/></section>

      {topCategories.length>0&&<div className="lm-s-cats">{topCategories.map(category=><section className="lm-s-section" key={category} aria-label={`${t.category} ${category}`}>
        <div className="lm-s-head"><h2>{t.category} {category}</h2><Link className="lm-s-more" href={local(`/catalogo?categoria=${encodeURIComponent(category)}`)}>{t.seeAll}</Link></div>
        <Shelf books={books.filter(book=>book.category===category).sort((a,b)=>b.sales-a.sales||byTitle(a,b)).slice(0,14)} locale={locale} label={category}/>
      </section>)}</div>}

      <section className="lm-s-plus">
        <div className="lm-s-plus__copy"><h2>{t.plusTitle}</h2><p>{t.plusCopy}</p><Link className="lm-s-btn lm-s-btn--primary" href={local('/plus')}>{t.tryPlus}</Link></div>
        <PlusCalculator averageCents={averageCents} english={english}/>
      </section>

      <section className="lm-s-authors">
        <div className="lm-s-authors__copy"><h2>{t.authorsTitle}</h2><p>{t.authorsCopy}</p><div className="lm-s-authors__actions"><Link className="lm-s-btn lm-s-btn--primary" href={local('/autore')}>{t.publish}</Link><a className="lm-s-btn lm-s-btn--ghost" href="https://scrittoresite.streamlit.app/" target="_blank" rel="noopener">{t.write} <span aria-hidden="true">↗</span></a></div></div>
        <div className="lm-s-authors__fig"><p className="lm-s-authors__big">50%</p><p>{t.royalty}</p>{authorList&&<p className="lm-s-authors__names">{t.already} {authorList}.</p>}</div>
      </section>
    </div>
  </div>;
}
