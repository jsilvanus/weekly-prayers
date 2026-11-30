/**
 * Carousel slides for devotions, meditations and the current holy day that are
 * lifted to the carousel (portal position 'carousel'). Prayers and highlights
 * are built in PortalCarousel.jsx.
 */

const CAROUSEL = 'carousel';

function slide({ id, badge, title, subtitle, description, cta }) {
  return {
    id,
    badge,
    subBadge: null,
    title,
    subtitle: subtitle || null,
    description: description || '',
    longText: true,
    gradient: 'from-primary-800 via-primary-900 to-slate-900 border-primary-500/40',
    primaryCta: cta,
    secondaryCta: null,
  };
}

/**
 * @param {{ devotion?: object, meditations?: object[], pyhapaivaData?: object }} sources
 * @returns {object[]} carousel slides in the order devotion, meditations, holy day
 */
export function buildLiftedCarouselSlides({ devotion, meditations = [], pyhapaivaData }) {
  const slides = [];

  const devotionPos = devotion?.portal_position || devotion?.portalPosition;
  if (devotion && devotionPos === CAROUSEL) {
    slides.push(slide({
      id: `devotion-${devotion.id}`,
      badge: '📖 Päivän hartaus',
      title: devotion.title || 'Hartaus',
      subtitle: devotion.liturgical_day,
      description: devotion.meditation_content || devotion.content,
      cta: { label: 'Lue hartaus', icon: '📖', to: '/devotion' },
    }));
  }

  for (const m of meditations || []) {
    if ((m.portal_position || m.portalPosition) !== CAROUSEL) continue;
    slides.push(slide({
      id: `meditation-${m.id}`,
      badge: `${m.icon || '📿'} Meditaatio`,
      title: m.title,
      description: m.short_description || m.introduction,
      cta: {
        label: 'Avaa meditaatio',
        icon: '📿',
        to: `/meditations?tab=${encodeURIComponent(m.slug || m.template_key || m.id)}`,
      },
    }));
  }

  const pyhaPos =
    pyhapaivaData?.portal_position ||
    pyhapaivaData?.portalPosition ||
    pyhapaivaData?.override?.portal_position;
  if (pyhapaivaData && pyhaPos === CAROUSEL) {
    slides.push(slide({
      id: `pyhapaiva-${pyhapaivaData.date || 'today'}`,
      badge: '🕊️ Päivän pyhä',
      title: pyhapaivaData.name || pyhapaivaData.title || 'Pyhäpäivä',
      subtitle: pyhapaivaData.date,
      description: pyhapaivaData.collect || '',
      cta: { label: 'Päivän jumalanpalvelus', icon: '⛪', to: '/pyhapaiva' },
    }));
  }

  return slides;
}
