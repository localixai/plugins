import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Film } from '@/features/film';
import { PRODUCTS, type ProductPage, usePage } from '@/shared/config';
import { rich } from '@/shared/lib/rich';
import { Action, ChevronRight, SectionHead } from '@/shared/ui';
import './Products.css';

/** The products as a row that runs sideways, each a card: a recording or a still of it, what it
 *  is, and the way to its own page, where it is installed and documented. The row runs to the
 *  window's edges, its first card on the page's column: a wide window holds three, a phone one
 *  with the next showing at its edge. Scrolling the page down holds the heading and the row in the
 *  window and moves the row along to its last card, then the page goes on; the section is as much
 *  taller as the row is longer, so a step of the wheel or a finger moves both alike. The row is
 *  swiped sideways too, and then the page follows it, so both ways lead to the same place and the
 *  page's scroll stays the one place the row is at. Where holding cannot be (motion reduced, a
 *  window too short to hold the row, a row that fits) the row is only swiped. The way on sits at
 *  the card's foot, so the cards' actions stand on one line. */
export function Products() {
  const products = usePage().landing.products;
  if (!products) return null;
  return <Row title={products.title} aside={products.aside} items={PRODUCTS} />;
}

type RowProps = { title: string; aside?: string | undefined; items: ProductPage[] };

function Row({ title, aside, items }: RowProps) {
  const pin = useRef<HTMLDivElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  // Which way there is more to see, for the row's fading edges; none before the script runs.
  const [more, setMore] = useState({ back: false, on: false });

  useEffect(() => {
    const [outer, inner, el] = [pin.current, stick.current, row.current];
    if (!outer || !inner || !el) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let travel = 0;
    let top = 0;
    let pinned = false;
    let frame = 0;
    // Where the row's own swipe last put the page: a page scroll that lands there is that swipe,
    // and is not written back over the row while its own scroll is still gliding on.
    let swiped = Number.NaN;

    // How far the page has passed the held part's start; the row is at that, within its length.
    const passed = () => top - outer.getBoundingClientRect().top;
    const along = () => Math.min(travel, Math.max(0, passed()));
    // The page's scroll, through the held part's height, is the row's scroll along it.
    const follow = () => {
      frame = 0;
      if (!pinned || Math.abs(scrollY - swiped) <= 1) return;
      const at = along();
      if (Math.abs(el.scrollLeft - at) > 1) el.scrollLeft = at;
    };
    const measure = () => {
      const end = el.scrollWidth - el.clientWidth;
      setMore({ back: el.scrollLeft > 1, on: el.scrollLeft < end - 1 });
      // A swipe along the row moves the page to where its scroll puts the row there, so the row
      // stays where it was swiped to; the move `follow` makes lands where the page already is.
      if (pinned && Math.abs(el.scrollLeft - along()) > 1) {
        swiped = scrollY + el.scrollLeft - passed();
        scrollTo({ top: swiped, behavior: 'instant' });
      }
    };
    const layout = () => {
      travel = el.scrollWidth - el.clientWidth;
      const held = inner.offsetHeight;
      pinned = travel > 1 && held <= innerHeight && !still.matches;
      // Held in the middle of the window, or at its top when it nearly fills it.
      top = pinned ? Math.max(0, (innerHeight - held) / 2) : 0;
      outer.toggleAttribute('data-pinned', pinned);
      outer.style.height = pinned ? `${held + travel}px` : '';
      inner.style.top = pinned ? `${top}px` : '';
      follow();
      measure();
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(follow);
    };

    layout();
    el.addEventListener('scroll', measure, { passive: true });
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', layout);
    still.addEventListener('change', layout);
    const sized = new ResizeObserver(layout);
    sized.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', measure);
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', layout);
      still.removeEventListener('change', layout);
      sized.disconnect();
    };
  }, []);

  return (
    <section id="products" className="products" aria-labelledby="products-title">
      <div ref={pin} className="products-pin">
        <div ref={stick} className="products-stick">
          <div className="wrap">
            <SectionHead id="products-title" title={title} aside={aside && <p className="label">{aside}</p>} />
          </div>
          <div ref={row} className="products-row" data-back={more.back || undefined} data-on={more.on || undefined}>
            {items.map((product, at) => (
              <ProductCard key={product.id} product={product} at={at} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** One product's card. `at` is its place in the row, so the cards come in one after another. A
 *  still leads to the product's page too; it is left out of the keyboard's stops, the action being
 *  the one. */
export function ProductCard({ product, at = 0 }: { product: ProductPage; at?: number }) {
  const { id, name, kind, line, description, text, shot, route } = product;
  return (
    <article id={id} className="product reveal" style={{ '--stagger': `${at * 80}ms` } as CSSProperties} aria-labelledby={`${id}-name`}>
      {'film' in shot ? (
        <div className="product-shot product-film">
          <Film src={shot.film} label={shot.label} />
        </div>
      ) : (
        <a className="product-shot" href={route} tabIndex={-1} aria-hidden="true">
          <img src={shot.src} alt="" width={shot.width} height={shot.height} loading={at === 0 ? 'eager' : 'lazy'} decoding="async" />
        </a>
      )}
      <div className="product-body">
        <div className="product-meta">
          <p className="label">{kind}</p>
        </div>
        <h3 id={`${id}-name`}>{name}</h3>
        <p className="product-title">{line}</p>
        <p className="product-text">{rich(text ?? description)}</p>
        <p className="product-go">
          <Action href={route}>
            {name}
            <ChevronRight />
          </Action>
        </p>
      </div>
    </article>
  );
}
