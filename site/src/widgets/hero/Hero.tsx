import { Film, MediaView } from '@/features/media';
import { InstallCommand } from '@/features/install-command';
import { SITE, onSite, usePage } from '@/shared/config';
import { rich } from '@/shared/lib/rich';
import { Action } from '@/shared/ui';
import './Hero.css';

/** The landing, one screen: what the product is on the left, a real run of it on the right; with
 *  no run to show, the words alone, and what follows comes up under them. */
export function Hero() {
  const { landing, product } = usePage();
  const { title, lede, links, under, film, media } = landing.hero;
  return (
    <section className="hero wrap" data-solo={film || media ? undefined : true}>
      <div className="hero-copy">
        <h1>
          {title.before && <>{title.before} </>}
          {title.chip && (
            <>
              <span className="hero-lead">
                <span className="hero-chip">{title.chip}</span>
                {title.after}
              </span>{' '}
            </>
          )}
          {title.rest}
        </h1>
        <p className="lede">{rich(lede)}</p>
        {links?.length ? (
          <p className="hero-links">
            {links.map((link, at) => (
              <Action key={link.href} href={onSite(link.href)} filled={at === 0}>
                {link.label}
              </Action>
            ))}
          </p>
        ) : (
          <InstallCommand tabs={product?.install ?? SITE.install} />
        )}
        <p className="hero-under">{rich(under)}</p>
      </div>
      {film ? (
        <figure className="hero-demo">
          <Film src={onSite(film.src)} label={film.label} />
        </figure>
      ) : (
        media && (
          <figure className="hero-demo hero-media">
            <MediaView media={media} title={title.rest} />
          </figure>
        )
      )}
    </section>
  );
}
