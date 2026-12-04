import { WrappedStats } from '../types';
import { getPosterUrl } from './tmdbService';

export interface VideoExportResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
}

const SLIDE_COUNT = 7;
const SLIDE_DURATION_MS = 3200;
const TOTAL_DURATION_MS = SLIDE_COUNT * SLIDE_DURATION_MS;

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

const loadCorsImage = (url: string, timeoutMs = 4000): Promise<HTMLImageElement | null> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => {
      resolve(null);
    }, timeoutMs);

    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
};

const preloadStoryPosters = async (stats: WrappedStats): Promise<Map<string, HTMLImageElement>> => {
  const candidates = new Set<string>();
  const addPath = (p?: string) => {
    if (p) candidates.add(p);
  };

  stats.topRated.slice(0, 3).forEach((m) => addPath(m.posterPath));
  stats.topDirectors[0]?.movies.slice(0, 3).forEach((m) => addPath(m.posterPath));
  stats.topActors[0]?.movies.slice(0, 2).forEach((m) => addPath(m.posterPath));
  addPath(stats.hotTakes.lovedMore[0]?.movie.posterPath);

  const map = new Map<string, HTMLImageElement>();
  await Promise.all(
    Array.from(candidates).map(async (path) => {
      const url = getPosterUrl(path, 'w342');
      if (!url) return;
      const img = await loadCorsImage(url);
      if (img) map.set(path, img);
    })
  );
  return map;
};

const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
};

const drawPoster = (
  ctx: CanvasRenderingContext2D,
  posters: Map<string, HTMLImageElement>,
  posterPath: string | undefined,
  title: string,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 16
) => {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  const img = posterPath ? posters.get(posterPath) : undefined;
  if (img) {
    const imgRatio = img.width / img.height;
    const boxRatio = w / h;
    let dw = w;
    let dh = h;
    let dx = x;
    let dy = y;
    if (imgRatio > boxRatio) {
      dh = h;
      dw = h * imgRatio;
      dx = x - (dw - w) / 2;
    } else {
      dw = w;
      dh = w / imgRatio;
      dy = y - (dh - h) / 2;
    }
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, '#27272a');
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    wrapCenteredText(ctx, title, x + w / 2, y + h / 2 - 10, w - 24, 24, 3);
  }
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
};

const wrapTextLines = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] => {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ') !== lines.join(' ')) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -1)}…` : `${last}…`;
  }
  return lines;
};

const wrapCenteredText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3
): number => {
  const lines = wrapTextLines(ctx, text, maxWidth, maxLines);
  lines.forEach((line, i) => {
    ctx.fillText(line, centerX, startY + i * lineHeight);
  });
  return startY + lines.length * lineHeight;
};

const drawWrappedFrame = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stats: WrappedStats,
  posters: Map<string, HTMLImageElement>,
  slideIndex: number,
  slideProgress: number,
  showProgressBars = true
) => {
  const anim = easeOutCubic(Math.min(1, slideProgress / 0.22));
  const yearLabel = stats.isAllTime ? 'All-Time' : String(stats.year);
  const avgRating = (
    stats.ratingDistribution.reduce((acc, c) => acc + c.rating * c.count, 0) /
    (stats.totalMovies || 1)
  ).toFixed(1);
  const totalHours = Math.floor((stats.totalMinutes || 0) / 60);
  const remMinutes = (stats.totalMinutes || 0) % 60;
  const busiestMonth = [...stats.moviesPerMonth].sort((a, b) => b.count - a.count)[0];
  const topGenre = stats.topGenres[0];
  const topDirector = stats.topDirectors[0];
  const topActor = stats.topActors[0];
  const topMovie = stats.topRated[0];
  const topDecade = [...stats.releaseYearDistribution].sort((a, b) => b.count - a.count)[0];
  const topHotTake = stats.hotTakes.lovedMore[0];

  // Background
  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, width, height);

  const palettes: [string, string][] = [
    ['rgba(139, 92, 246, 0.34)', 'rgba(236, 72, 153, 0.26)'],
    ['rgba(6, 182, 212, 0.30)', 'rgba(139, 92, 246, 0.24)'],
    ['rgba(236, 72, 153, 0.32)', 'rgba(245, 158, 11, 0.20)'],
    ['rgba(139, 92, 246, 0.32)', 'rgba(16, 185, 129, 0.20)'],
    ['rgba(59, 130, 246, 0.32)', 'rgba(236, 72, 153, 0.22)'],
    ['rgba(245, 158, 11, 0.28)', 'rgba(236, 72, 153, 0.25)'],
    ['rgba(139, 92, 246, 0.34)', 'rgba(6, 182, 212, 0.24)'],
  ];
  const [glow1, glow2] = palettes[slideIndex % palettes.length];

  const drift = Math.sin(slideProgress * Math.PI) * 28;
  const g1 = ctx.createRadialGradient(width * 0.2, height * 0.18 + drift, 10, width * 0.2, height * 0.18 + drift, width * 0.75);
  g1.addColorStop(0, glow1);
  g1.addColorStop(1, 'rgba(5, 5, 7, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, width, height);

  const g2 = ctx.createRadialGradient(width * 0.85, height * 0.82 - drift, 10, width * 0.85, height * 0.82 - drift, width * 0.7);
  g2.addColorStop(0, glow2);
  g2.addColorStop(1, 'rgba(5, 5, 7, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, width, height);

  // Story Progress Bars
  if (showProgressBars) {
    const barGap = 8;
    const marginX = 36;
    const totalBarW = width - marginX * 2 - barGap * (SLIDE_COUNT - 1);
    const barW = totalBarW / SLIDE_COUNT;
    for (let i = 0; i < SLIDE_COUNT; i++) {
      const bx = marginX + i * (barW + barGap);
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      drawRoundedRect(ctx, bx, 36, barW, 5, 3);
      ctx.fill();

      const fillPct = i < slideIndex ? 1 : i === slideIndex ? slideProgress : 0;
      if (fillPct > 0) {
        ctx.fillStyle = '#ffffff';
        drawRoundedRect(ctx, bx, 36, barW * fillPct, 5, 3);
        ctx.fill();
      }
    }
  }

  ctx.save();
  ctx.globalAlpha = anim;
  ctx.translate(0, (1 - anim) * 24);

  const centerX = width / 2;

  // Brand Eyebrow
  ctx.textAlign = 'center';
  ctx.fillStyle = '#a1a1aa';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`CINEWRAPPED · ${yearLabel.toUpperCase()}`, centerX, 98);

  if (slideIndex === 0) {
    // Slide 0: Intro
    const titleGrad = ctx.createLinearGradient(width * 0.2, 0, width * 0.8, 0);
    titleGrad.addColorStop(0, '#c084fc');
    titleGrad.addColorStop(0.5, '#f472b6');
    titleGrad.addColorStop(1, '#38bdf8');

    ctx.fillStyle = titleGrad;
    ctx.font = `900 ${stats.isAllTime ? 104 : 156}px "Outfit", sans-serif`;
    ctx.fillText(yearLabel, centerX, height * 0.36);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 44px "Outfit", sans-serif';
    ctx.fillText('Your Screen Story', centerX, height * 0.44);

    ctx.fillStyle = '#d4d4d8';
    ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
    const breakdown =
      stats.tvCount > 0
        ? `${stats.movieCount} movies · ${stats.tvCount} series`
        : `${stats.totalMovies} movies rated`;
    ctx.fillText(breakdown, centerX, height * 0.52);

    // Poster Strip
    const stripMovies = stats.topRated.slice(0, 3);
    const pw = 148;
    const ph = 222;
    const gap = 22;
    const startX = centerX - (stripMovies.length * pw + (stripMovies.length - 1) * gap) / 2;
    stripMovies.forEach((m, i) => {
      drawPoster(ctx, posters, m.posterPath, m.title, startX + i * (pw + gap), height * 0.60, pw, ph, 14);
    });
  } else if (slideIndex === 1) {
    // Slide 1: Watch Time & Pace
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('TOTAL TIME WATCHED', centerX, height * 0.25);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 108px "Outfit", sans-serif';
    ctx.fillText(`${totalHours}h ${remMinutes}m`, centerX, height * 0.37);

    const days = ((stats.totalMinutes || 0) / 1440).toFixed(1);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`That’s ${days} full days of cinema`, centerX, height * 0.44);

    // 2 metric cards
    const cardW = width - 112;
    ctx.fillStyle = 'rgba(24, 24, 27, 0.85)';
    drawRoundedRect(ctx, 56, height * 0.54, cardW, 130, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.stroke();

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('BUSIEST MONTH', centerX, height * 0.585);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 38px "Outfit", sans-serif';
    ctx.fillText(
      `${busiestMonth?.name || '—'} · ${busiestMonth?.count || 0} titles`,
      centerX,
      height * 0.635
    );

    ctx.fillStyle = 'rgba(24, 24, 27, 0.85)';
    drawRoundedRect(ctx, 56, height * 0.69, cardW, 130, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('PEAK WEEK', centerX, height * 0.735);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 38px "Outfit", sans-serif';
    ctx.fillText(
      `Week ${stats.busiestWeek.week} · ${stats.busiestWeek.count} watched`,
      centerX,
      height * 0.785
    );
  } else if (slideIndex === 2) {
    // Slide 2: Genre & Era DNA
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('YOUR TOP GENRE', centerX, height * 0.24);

    ctx.fillStyle = '#f472b6';
    ctx.font = '900 76px "Outfit", sans-serif';
    wrapCenteredText(ctx, topGenre?.name || 'Drama', centerX, height * 0.34, width - 90, 82, 2);

    ctx.fillStyle = '#e4e4e7';
    ctx.font = '600 28px "JetBrains Mono", monospace';
    ctx.fillText(
      `${topGenre?.count || 0} titles · ★ ${(topGenre?.avgRating || 0).toFixed(1)} avg`,
      centerX,
      height * 0.45
    );

    // Top 3 Genre Bars
    const maxCount = topGenre?.count || 1;
    stats.topGenres.slice(0, 3).forEach((g, idx) => {
      const y = height * 0.54 + idx * 96;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`${idx + 1}. ${g.name}`, 68, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.fillText(`${g.count}`, width - 68, y);

      const trackW = width - 136;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      drawRoundedRect(ctx, 68, y + 16, trackW, 14, 7);
      ctx.fill();

      ctx.fillStyle = idx === 0 ? '#ec4899' : idx === 1 ? '#8b5cf6' : '#06b6d4';
      drawRoundedRect(ctx, 68, y + 16, Math.max(24, (g.count / maxCount) * trackW), 14, 7);
      ctx.fill();
    });

    ctx.textAlign = 'center';
    if (topDecade) {
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`Favorite Release Era: ${topDecade.decade} (${topDecade.count} titles)`, centerX, height * 0.87);
    }
  } else if (slideIndex === 3) {
    // Slide 3: Top Director
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('MOST WATCHED DIRECTOR', centerX, height * 0.22);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 60px "Outfit", sans-serif';
    const nextY = wrapCenteredText(
      ctx,
      topDirector?.name || 'Unknown',
      centerX,
      height * 0.31,
      width - 88,
      68,
      2
    );

    ctx.fillStyle = '#c084fc';
    ctx.font = '600 28px "JetBrains Mono", monospace';
    ctx.fillText(
      `${topDirector?.count || 0} films · ★ ${(topDirector?.avgRating || 0).toFixed(1)} avg`,
      centerX,
      nextY + 24
    );

    const dirMovies = topDirector?.movies.slice(0, 3) || [];
    const pw = 160;
    const ph = 240;
    const gap = 20;
    const startX = centerX - (dirMovies.length * pw + (dirMovies.length - 1) * gap) / 2;
    dirMovies.forEach((m, i) => {
      drawPoster(ctx, posters, m.posterPath, m.title, startX + i * (pw + gap), height * 0.54, pw, ph, 14);
    });
  } else if (slideIndex === 4) {
    // Slide 4: Top Actor
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('STAR OF YOUR SCREEN', centerX, height * 0.22);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 60px "Outfit", sans-serif';
    const nextY = wrapCenteredText(
      ctx,
      topActor?.name || 'Unknown',
      centerX,
      height * 0.31,
      width - 88,
      68,
      2
    );

    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 28px "JetBrains Mono", monospace';
    ctx.fillText(
      `${topActor?.count || 0} appearances · ★ ${(topActor?.avgRating || 0).toFixed(1)} avg`,
      centerX,
      nextY + 24
    );

    const actMovies = topActor?.movies.slice(0, 2) || [];
    const pw = 185;
    const ph = 278;
    const gap = 24;
    const startX = centerX - (actMovies.length * pw + (actMovies.length - 1) * gap) / 2;
    actMovies.forEach((m, i) => {
      drawPoster(ctx, posters, m.posterPath, m.title, startX + i * (pw + gap), height * 0.52, pw, ph, 16);
    });
  } else if (slideIndex === 5) {
    // Slide 5: #1 Favorite & Hot Take
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('YOUR #1 RATED PICK', centerX, height * 0.18);

    if (topMovie) {
      drawPoster(ctx, posters, topMovie.posterPath, topMovie.title, centerX - 135, height * 0.22, 270, 405, 18);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 38px "Outfit", sans-serif';
      const titleEndY = wrapCenteredText(ctx, topMovie.title, centerX, height * 0.59, width - 96, 44, 2);

      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 30px "JetBrains Mono", monospace';
      ctx.fillText(`★ ${topMovie.userRating.toFixed(1)} / 10`, centerX, titleEndY + 24);
    }

    if (topHotTake) {
      ctx.fillStyle = 'rgba(24, 24, 27, 0.88)';
      drawRoundedRect(ctx, 56, height * 0.72, width - 112, 150, 20);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.stroke();

      ctx.fillStyle = '#34d399';
      ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('BIGGEST HOT TAKE', centerX, height * 0.76);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 26px "Outfit", sans-serif';
      wrapCenteredText(ctx, topHotTake.movie.title, centerX, height * 0.80, width - 148, 30, 1);

      ctx.fillStyle = '#a1a1aa';
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.fillText(
        `You ${topHotTake.movie.userRating.toFixed(1)} vs TMDb ${(topHotTake.movie.tmdbAverage || 0).toFixed(1)} (+${topHotTake.delta.toFixed(1)})`,
        centerX,
        height * 0.835
      );
    }
  } else {
    // Slide 6: Final Summary Poster Card
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 52px "Outfit", sans-serif';
    ctx.fillText(`${yearLabel} Summary`, centerX, height * 0.16);

    if (topMovie) {
      drawPoster(ctx, posters, topMovie.posterPath, topMovie.title, centerX - 105, height * 0.20, 210, 315, 16);
    }

    const cardX = 52;
    const cardY = height * 0.48;
    const cardW = width - 104;
    ctx.fillStyle = 'rgba(24, 24, 27, 0.9)';
    drawRoundedRect(ctx, cardX, cardY, cardW, 430, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();

    const rows: [string, string][] = [
      ['TITLES WATCHED', String(stats.totalMovies)],
      ['WATCH TIME', `${totalHours}h ${remMinutes}m`],
      ['AVG RATING', `${avgRating} / 10`],
      ['TOP GENRE', topGenre?.name || '—'],
      ['TOP DIRECTOR', topDirector?.name || '—'],
      ['TOP ACTOR', topActor?.name || '—'],
    ];

    rows.forEach(([label, val], idx) => {
      const ry = cardY + 58 + idx * 64;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(label, cardX + 32, ry);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 24px "Outfit", sans-serif';
      const clipped = val.length > 22 ? `${val.slice(0, 21)}…` : val;
      ctx.fillText(clipped, cardX + cardW - 32, ry);

      if (idx < rows.length - 1) {
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.beginPath();
        ctx.moveTo(cardX + 32, ry + 22);
        ctx.lineTo(cardX + cardW - 32, ry + 22);
        ctx.stroke();
      }
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#71717a';
    ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Generated with CineWrapped', centerX, height * 0.92);
  }

  ctx.restore();
};

const pickSupportedVideoMime = (): { mimeType: string; extension: 'mp4' | 'webm' } => {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.');
  }
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return {
        mimeType: type,
        extension: type.includes('mp4') ? 'mp4' : 'webm',
      };
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
};

export const exportWrappedVideo = async (
  stats: WrappedStats,
  onProgress: (pct: number) => void,
  signal?: AbortSignal
): Promise<VideoExportResult> => {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1280;

  if (typeof canvas.captureStream !== 'function') {
    throw new Error('Canvas video capture is not supported in this browser.');
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }

  onProgress(3);
  const posters = await preloadStoryPosters(stats);
  if (signal?.aborted) {
    throw new DOMException('Export cancelled', 'AbortError');
  }

  const { mimeType, extension } = pickSupportedVideoMime();
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 3_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<VideoExportResult>((resolve, reject) => {
    let rafId = 0;
    let finished = false;

    const cleanup = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      stream.getTracks().forEach((t) => t.stop());
    };

    const onAbort = () => {
      if (finished) return;
      finished = true;
      cleanup();
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      reject(new DOMException('Export cancelled', 'AbortError'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error('Failed while encoding the story video.'));
    };

    recorder.onstop = () => {
      if (finished) return;
      finished = true;
      cleanup();
      const blob = new Blob(chunks, { type: mimeType });
      resolve({ blob, mimeType, extension });
    };

    const startTime = performance.now();
    // Draw frame 0 before starting recorder
    drawWrappedFrame(ctx, canvas.width, canvas.height, stats, posters, 0, 0.01, true);
    recorder.start(250);

    const renderLoop = () => {
      if (finished || signal?.aborted) return;
      const elapsed = performance.now() - startTime;
      if (elapsed >= TOTAL_DURATION_MS) {
        drawWrappedFrame(ctx, canvas.width, canvas.height, stats, posters, SLIDE_COUNT - 1, 1, true);
        onProgress(100);
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }

      const slideIndex = Math.min(SLIDE_COUNT - 1, Math.floor(elapsed / SLIDE_DURATION_MS));
      const slideProgress = (elapsed % SLIDE_DURATION_MS) / SLIDE_DURATION_MS;
      drawWrappedFrame(ctx, canvas.width, canvas.height, stats, posters, slideIndex, slideProgress, true);

      const pct = Math.min(99, Math.round(5 + (elapsed / TOTAL_DURATION_MS) * 95));
      onProgress(pct);

      rafId = window.requestAnimationFrame(renderLoop);
    };

    rafId = window.requestAnimationFrame(renderLoop);
  });
};

export const exportSummaryCardPng = async (stats: WrappedStats): Promise<Blob> => {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas.');

  const posters = await preloadStoryPosters(stats);
  ctx.save();
  ctx.scale(1.5, 1.5);
  drawWrappedFrame(ctx, 720, 1280, stats, posters, 6, 1, false);
  ctx.restore();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to generate PNG summary image.'));
    }, 'image/png');
  });
};
