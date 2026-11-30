/**
 * Devotions (hartaus) may be stored as legacy fields; convert them into building blocks.
 */
export function ensureDevotionBlocks(devotion) {
  if (!devotion) return [];
  if (Array.isArray(devotion.blocks) && devotion.blocks.length > 0) {
    return devotion.blocks;
  }

  const blocks = [];

  if (devotion.format === 'single_block') {
    if (devotion.content) {
      blocks.push({
        id: 'devotion-single-text',
        type: 'reflection',
        data: { content: devotion.content },
      });
    }
    if (devotion.youtube_url) {
      blocks.push({
        id: 'devotion-youtube',
        type: 'media_embed',
        data: { mediaType: 'youtube', url: devotion.youtube_url },
      });
    }
    return blocks;
  }

  let order = ['scripture', 'meditation', 'prayer', 'hymn'];
  if (Array.isArray(devotion.pieces_order) && devotion.pieces_order.length > 0) {
    order = devotion.pieces_order;
  } else if (typeof devotion.pieces_order === 'string') {
    try {
      const parsed = JSON.parse(devotion.pieces_order);
      if (Array.isArray(parsed) && parsed.length > 0) order = parsed;
    } catch (_) {
      // keep default
    }
  }

  for (const pieceKey of order) {
    if (pieceKey === 'scripture' && (devotion.scripture_text || devotion.scripture_reference)) {
      blocks.push({
        id: 'devotion-scripture',
        type: 'scripture',
        data: {
          reference: devotion.scripture_reference || '',
          text: devotion.scripture_text || '',
        },
      });
    } else if (pieceKey === 'meditation' && (devotion.meditation_content || devotion.content)) {
      blocks.push({
        id: 'devotion-meditation',
        type: 'reflection',
        data: {
          content: devotion.meditation_content || devotion.content || '',
        },
      });
    } else if (pieceKey === 'prayer' && (devotion.closing_prayer || devotion.prayer)) {
      blocks.push({
        id: 'devotion-prayer',
        type: 'prayer',
        data: {
          title: 'Rukous',
          content: devotion.closing_prayer || devotion.prayer || '',
        },
      });
    } else if (pieceKey === 'hymn' && (devotion.hymn_suggestion || devotion.hymn)) {
      blocks.push({
        id: 'devotion-hymn',
        type: 'hymn',
        data: {
          title: devotion.hymn_suggestion || devotion.hymn || '',
        },
      });
    }
  }

  if (devotion.youtube_url) {
    blocks.push({
      id: 'devotion-youtube',
      type: 'media_embed',
      data: {
        mediaType: 'youtube',
        url: devotion.youtube_url,
      },
    });
  }

  return blocks;
}
