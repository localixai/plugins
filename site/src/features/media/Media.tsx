import { useEffect, useRef } from 'react';
import { Film } from './Film';
import { onSite, type Media } from '@/shared/config';
import { Panel } from '@/shared/ui';
import './Media.css';

/** What shows a claim: a drawn terminal, a picture, a clip or a recording, in a card, a product's
 *  card or the hero. `title` is what it belongs to, for a terminal that names nothing itself; `link`
 *  false keeps a picture from being a link to itself, where a card around it links elsewhere. */
export function MediaView({ media, title, link = true }: { media: Media; title: string; link?: boolean }) {
  switch (media.kind) {
    case 'terminal':
      return <Panel blocks={media.blocks} label={media.label ?? `${title}: what the terminal shows`} />;
    case 'image':
      // The picture itself is the link to it whole: a screenshot is read at its own size.
      return link ? (
        <a className="media-shot" href={onSite(media.src)} aria-label={`${media.alt} (open the picture)`}>
          <img src={onSite(media.src)} alt={media.alt} width={media.width} height={media.height} loading="lazy" decoding="async" />
        </a>
      ) : (
        <img className="media-shot" src={onSite(media.src)} alt={media.alt} width={media.width} height={media.height} loading="lazy" decoding="async" />
      );
    case 'video':
      return <Clip media={media} />;
    case 'film':
      return <Film src={onSite(media.src)} label={media.label} />;
  }
}

/** A silent clip that plays only while it is seen, and not at all with reduced motion (its
 *  poster, or its first frame, stands instead; the controls are there to play it by hand). */
function Clip({ media }: { media: Extract<Media, { kind: 'video' }> }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const clip = video.current;
    if (!clip || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void clip.play().catch(() => {});
        else clip.pause();
      },
      { threshold: 0.4 },
    );
    seen.observe(clip);
    return () => seen.disconnect();
  }, []);
  return (
    <video
      ref={video}
      className="media-shot"
      src={onSite(media.src)}
      poster={media.poster ? onSite(media.poster) : undefined}
      width={media.width}
      height={media.height}
      aria-label={media.label}
      muted
      loop
      playsInline
      controls
      preload="metadata"
    />
  );
}
