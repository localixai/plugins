import { type CSSProperties, useEffect, useRef } from 'react';
import { MediaView } from '@/features/media';
import { PRODUCTS, onSite, type ProductPage, usePage } from '@/shared/config';
import { rich } from '@/shared/lib/rich';
import { Action, ChevronRight, SectionHead } from '@/shared/ui';
import './Products.css';

/** The products as a row of cards, each with what it printed or a still, what it is, and the way
 *  to its own page. With a mouse or a trackpad the section is as much taller as the row is longer:
 *  scrolling the page holds the heading and the row in the window and slides the row along to its
 *  last card, then the page goes on. The page's scroll is the one place the row is at: a sideways
 *  swipe of a trackpad scrolls the page, which moves the row, so the two never pull against each
 *  other. With a finger, a reduced motion or a window too short to hold it, the row is swiped on
 *  its own and snaps to its cards. */
export function Products() {
  const products = usePage().landing.products;
  if (!products) return null;
  return <Row title={products.title} aside={products.aside} items={PRODUCTS} />;
}

type RowProps = { title: string; aside?: string | undefined; items: ProductPage[] };

/** Where the browser moves the row itself, from the page's scroll, off the main thread. */
const TIMELINE = typeof CSS !== 'undefined' && CSS.supports('animation-timeline', 'scroll()');

function Row({ title, aside, items }: RowProps) {
  const pin = useRef<HTMLDivElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const [outer, inner, el, line] = [pin.current, stick.current, row.current, track.current];
    if (!outer || !inner || !el || !line) return;
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let travel = 0;
    let start = 0;
    let pinned = false;
    let frame = 0;
    let edges = '';

    // The row's fading edges, written only when they change: where there is more to see.
    const fade = (back: boolean, on: boolean) => {
      const now = `${back ? 'b' : ''}${on ? 'o' : ''}`;
      if (now === edges) return;
      edges = now;
      el.toggleAttribute('data-back', back);
      el.toggleAttribute('data-on', on);
    };
    // Held: how far along the page's scroll has moved the row, 0 to 1.
    const along = () => Math.min(1, Math.max(0, (scrollY - start) / travel));
    const follow = () => {
      frame = 0;
      if (!pinned) return;
      const at = along();
      if (!TIMELINE) line.style.transform = `translate3d(${-at * travel}px, 0, 0)`;
      fade(at > 0.002, at < 0.998);
    };
    const swiped = () => {
      if (!pinned) fade(el.scrollLeft > 1, el.scrollLeft < el.scrollWidth - el.clientWidth - 1);
    };
    const layout = () => {
      const style = getComputedStyle(el);
      const room = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      travel = line.offsetWidth + room - el.clientWidth;
      const held = inner.offsetHeight;
      pinned = fine.matches && !still.matches && travel > 1 && held <= innerHeight;
      // Held in the middle of the window, or at its top when it nearly fills it.
      const top = pinned ? Math.max(0, (innerHeight - held) / 2) : 0;
      outer.toggleAttribute('data-pinned', pinned);
      outer.style.height = pinned ? `${held + travel}px` : '';
      inner.style.top = pinned ? `${top}px` : '';
      start = outer.getBoundingClientRect().top + scrollY - top;
      // The page's scroll over which the row slides, for the browser's own timeline.
      outer.style.setProperty('--along-start', `${start}px`);
      outer.style.setProperty('--along-end', `${start + travel}px`);
      outer.style.setProperty('--travel', `${travel}px`);
      if (!pinned) line.style.transform = '';
      if (pinned) follow();
      else swiped();
    };
    const onScroll = () => {
      if (pinned && !frame) frame = requestAnimationFrame(follow);
    };
    // A sideways swipe of a trackpad (or a shifted wheel) over the held row scrolls the page.
    const onWheel = (event: WheelEvent) => {
      if (!pinned) return;
      const sideways = event.shiftKey ? event.deltaY : event.deltaX;
      if (Math.abs(sideways) <= Math.abs(event.shiftKey ? event.deltaX : event.deltaY)) return;
      event.preventDefault();
      scrollBy({ top: sideways, behavior: 'instant' });
    };

    layout();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', layout);
    el.addEventListener('scroll', swiped, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    fine.addEventListener('change', layout);
    still.addEventListener('change', layout);
    // What is above the row can change its height (fonts, pictures): its start moves with it.
    const sized = new ResizeObserver(layout);
    sized.observe(document.body);
    sized.observe(line);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', layout);
      el.removeEventListener('scroll', swiped);
      el.removeEventListener('wheel', onWheel);
      fine.removeEventListener('change', layout);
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
          <div ref={row} className="products-row">
            <div ref={track} className="products-track">
              {items.map((product, at) => (
                <ProductCard key={product.id} product={product} at={at} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** One product's card. `at` is its place in the row, so the cards come in one after another. */
export function ProductCard({ product, at = 0 }: { product: ProductPage; at?: number }) {
  const { id, name, kind, line, description, text, shot, route } = product;
  return (
    <article id={id} className="product reveal" style={{ '--stagger': `${at * 80}ms` } as CSSProperties} aria-labelledby={`${id}-name`}>
      <div className="product-shot" data-kind={shot.kind}>
        <MediaView media={shot} title={name} link={false} />
      </div>
      <div className="product-body">
        <div className="product-meta">
          <p className="label">{kind}</p>
        </div>
        <h3 id={`${id}-name`}>{name}</h3>
        <p className="product-title">{line}</p>
        <p className="product-text">{rich(text ?? description)}</p>
        <p className="product-go">
          <Action href={onSite(route)}>
            {name}
            <ChevronRight />
          </Action>
        </p>
      </div>
    </article>
  );
}
