if (new URLSearchParams(window.location.search).get('grid') === '1') {
  document.body.classList.add('home-page--show-grid');
}

const desktopScroll = window.matchMedia('(min-width: 901px) and (prefers-reduced-motion: no-preference)');
let desktopScrollInitialized = false;

function initDesktopScroll() {
  if (desktopScrollInitialized || !desktopScroll.matches || typeof window.luxy?.init !== 'function') return;
  window.luxy.init({ wrapper: '#luxy', wrapperSpeed: 0.055 });
  desktopScrollInitialized = true;
}

initDesktopScroll();
desktopScroll.addEventListener('change', initDesktopScroll);

const photoReel = document.querySelector('.home-photo-reel');
const photoViewer = document.querySelector('.home-photo-viewer');
const reducePhotoMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const extraWork = document.querySelector('#extra-work');
const extraWorkTrigger = document.querySelector('[aria-controls="extra-work"]');
if (extraWork && extraWorkTrigger) {
  const resting = { opacity: 1, transform: 'none' };
  const collapsed = { opacity: 0, transform: 'translateY(12px) scale(.96)' };
  let motion;

  extraWorkTrigger.addEventListener('click', () => {
    if (extraWork.open) return;
    extraWork.showModal();
    if (reducePhotoMotion.matches) return;
    motion = extraWork.animate([collapsed, resting], {
      duration: 360, easing: 'cubic-bezier(.22, 1, .36, 1)'
    });
  });

  function closeExtraWork(event) {
    event.preventDefault();
    if (extraWork.hasAttribute('data-closing')) return;
    if (reducePhotoMotion.matches) {
      extraWork.close();
      return;
    }

    const { opacity, transform } = getComputedStyle(extraWork);
    motion?.cancel();
    extraWork.setAttribute('data-closing', '');
    motion = extraWork.animate([{ opacity, transform }, collapsed], {
      duration: 220, easing: 'cubic-bezier(.4, 0, .8, .35)', fill: 'forwards'
    });
    motion.onfinish = () => {
      extraWork.close();
      motion.cancel();
      extraWork.removeAttribute('data-closing');
    };
  }

  extraWork.addEventListener('submit', closeExtraWork);
  extraWork.addEventListener('cancel', closeExtraWork);
  extraWork.addEventListener('close', () => extraWorkTrigger.focus({ preventScroll: true }));
}

if (photoReel && photoViewer) {
  const stage = photoViewer.querySelector('.home-photo-viewer__stage');
  const closeButton = photoViewer.querySelector('button');
  const captions = [...photoViewer.querySelectorAll('.home-photo-viewer__details')];
  let card;
  let anchor;
  let transition;
  let clipTransition;
  let settleTransition;
  let settlePoses;
  let caption;
  let captionTransition;
  let galleryTransitions = [];
  let stackTransitions = [];
  let frontLayer;
  let frontCards = [];
  let closing = false;
  let lockedScrollY = 0;
  let restoreKeyboardFocus = false;

  function reelZoom() {
    return photoReel.currentCSSZoom
      || parseFloat(getComputedStyle(photoReel.closest('.home-outside-work') || photoReel).zoom)
      || 1;
  }

  function capturePose(card, photo) {
    const surface = photo.closest('.home-photo-reel__surface');
    const rect = (surface || photo).getBoundingClientRect();
    const style = getComputedStyle(card);
    const width = parseFloat(style.width);
    const height = parseFloat(style.height);
    if (!surface) {
      return { rect, width, height, matrix: new DOMMatrix().translate(rect.left, rect.top) };
    }

    const scene = card.parentElement;
    const sceneRect = scene.getBoundingClientRect();
    const camera = getComputedStyle(scene);
    const [px, py] = camera.perspectiveOrigin.split(' ').map(parseFloat);
    const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
    const projection = new DOMMatrix();
    projection.m34 = -1 / parseFloat(camera.perspective);
    const pose = new DOMMatrix(style.transform);
    const surfaceTransform = getComputedStyle(surface).transform;
    const restingMatrix = new DOMMatrix()
      .translate(sceneRect.left, sceneRect.top)
      .scale(reelZoom(), reelZoom(), 1)
      .translate(px, py)
      .multiply(projection)
      .translate(parseFloat(style.left) - px + ox, parseFloat(style.top) - py + oy)
      .multiply(pose)
      .translate(-ox, -oy);
    const hoverMatrix = new DOMMatrix(surfaceTransform === 'none' ? undefined : surfaceTransform);
    const matrix = restingMatrix.multiply(hoverMatrix);
    const settle = hoverMatrix.isIdentity ? undefined : [
      { transform: hoverMatrix.toString() },
      { transform: 'none' }
    ];
    return { rect, width, height, matrix, settle };
  }

  photoReel.addEventListener('openphoto', (event) => {
    if (card) return;
    const { photo, keyboard } = event.detail;
    if (!photo.naturalWidth || !photo.naturalHeight) return;
    restoreKeyboardFocus = keyboard;
    card = photo.closest('.home-photo-reel__card');
    const { rect, width, height, matrix, settle } = capturePose(card, photo);
    settlePoses = settle;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight;
    const ratio = photo.naturalWidth / photo.naturalHeight;
    const photoPath = new URL(photo.src).pathname;
    caption = captions.find((details) => photoPath.endsWith(`/${details.dataset.photo}`));
    const isMe = caption?.dataset.photo === 'me.jpg';
    const isPlants = caption?.dataset.photo === 'plants.jpg';
    const isCollage = isMe || isPlants;
    const mobileCollage = isCollage && window.matchMedia('(width < 64em)').matches;
    const mobilePlants = mobileCollage && isPlants;
    const plantsCaptionSpace = Math.min(340, viewportWidth * .25) + 32;
    const sideSpace = 292;
    const desktopWithCaption = caption && window.matchMedia('(min-width: 64em)').matches;
    const centeredWidth = Math.min(
      viewportWidth * .86, 960, viewportHeight * .8 * ratio,
      desktopWithCaption ? viewportWidth - 2 * sideSpace : Infinity
    );
    const captionBelow = !isCollage && caption && (viewportWidth - centeredWidth) / 2 < sideSpace;
    const finalWidth = mobileCollage ? viewportWidth - 24 : isMe
      ? Math.min(viewportHeight * .66 * ratio, (viewportWidth - 32) / 1.77)
      : isPlants ? Math.min(viewportHeight * .66 * ratio, (viewportWidth - 32 - plantsCaptionSpace) / 1.77)
      : captionBelow ? Math.min(centeredWidth, viewportHeight * .48 * ratio) : centeredWidth;
    const finalHeight = finalWidth / ratio;
    const gallerySize = finalWidth * .64;
    const galleryGap = finalWidth * .10;
    const meLayoutScale = isMe ? finalWidth / Math.min(viewportHeight * .51 * ratio, (viewportWidth - 32) / 1.77) : 1;
    const capsuleSpace = Math.max(44 * meLayoutScale, finalHeight * .145);
    const finalLeft = mobileCollage ? 12 : isMe
      ? (viewportWidth - finalWidth - gallerySize - galleryGap) / 2 + gallerySize + galleryGap
      : isPlants ? (viewportWidth - finalWidth - gallerySize - galleryGap - plantsCaptionSpace) / 2 + gallerySize + galleryGap
      : (viewportWidth - finalWidth) / 2;
    let finalTop = mobileCollage ? 72 : isMe
      ? (viewportHeight - finalHeight - capsuleSpace) / 2 + capsuleSpace
      : captionBelow ? 52 : (viewportHeight - finalHeight) / 2;
    if (caption) {
      caption.classList.toggle('is-below-photo', captionBelow);
      caption.style.setProperty('--caption-left', `${finalLeft + finalWidth + 32}px`);
      caption.style.setProperty('--gallery-right', `${viewportWidth - finalLeft}px`);
      caption.style.setProperty('--gallery-height', `${finalHeight}px`);
      caption.style.setProperty('--caption-top', `${captionBelow ? finalTop + finalHeight + 16 : finalTop}px`);
      if (isMe) {
        caption.style.setProperty('--caption-left', `${finalLeft}px`);
        caption.style.setProperty('--caption-top', `${finalTop - capsuleSpace}px`);
        caption.style.setProperty('--me-layout-scale', `${meLayoutScale}`);
      }
      if (isCollage) {
        caption.style.setProperty('--me-gallery-size', `${gallerySize}px`);
        caption.style.setProperty('--me-gallery-gap', `${galleryGap}px`);
        caption.style.setProperty('--gallery-height', `${gallerySize * 2 + galleryGap}px`);
      }
      if (isPlants) {
        caption.style.setProperty('--gallery-top', `${(viewportHeight - gallerySize * 2 - galleryGap) / 2}px`);
        caption.style.setProperty('--plants-caption-width', `${plantsCaptionSpace - 32}px`);
        caption.style.setProperty('--plants-caption-height', `${finalHeight}px`);
      }
      if (mobileCollage) {
        caption.style.setProperty('--me-mobile-gallery-top', `${finalTop + finalHeight + 12}px`);
      }
      caption.scrollTop = 0;
      caption.hidden = false;
    }
    const reelRect = photoReel.getBoundingClientRect();
    const clipTop = Math.max(0, reelRect.top);
    const clipLeft = Math.max(0, reelRect.left);
    const clipRight = Math.min(viewportWidth, reelRect.right);
    const clipBottom = Math.min(viewportHeight, reelRect.bottom);
    const clip = `inset(${clipTop}px ${viewportWidth - clipRight}px ${viewportHeight - clipBottom}px ${clipLeft}px)`;
    const interactive = photoReel.classList.contains('is-interactive');
    const selectedOffset = Number(card.style.getPropertyValue('--offset'));
    stage.style.setProperty('--reel-scale', getComputedStyle(photoReel).getPropertyValue('--reel-scale') || '1');
    anchor = document.createComment('photo position');
    card.before(anchor);
    stage.append(card);
    lockedScrollY = window.scrollY;
    photoViewer.classList.toggle('is-mobile-collage', mobileCollage);
    photoViewer.classList.toggle('is-mobile-plants', mobilePlants);
    photoViewer.showModal();
    photoViewer.scrollTop = 0;
    if (mobilePlants) {
      const overlap = 20;
      const textPanel = caption.querySelector('.home-photo-viewer__caption');
      finalTop = 72 + textPanel.getBoundingClientRect().height - overlap;
      caption.style.setProperty('--me-mobile-gallery-top', `${finalTop + finalHeight + 12}px`);
    }
    const finalTransform = `translate(${finalLeft}px, ${finalTop}px)`;
    window.addEventListener('wheel', preventPageScroll, { passive: false });
    window.addEventListener('touchmove', preventPageScroll, { passive: false });
    closeButton.focus({ preventScroll: true });

    if (!reducePhotoMotion.matches && card.animate) {
      const turnOffset = .4;
      const duration = 1100;
      const clipped = interactive && (
        rect.left < clipLeft || rect.right > clipRight || rect.top < clipTop || rect.bottom > clipBottom
      );
      let flatScale = Math.min(rect.width / width, rect.height / height);
      let flatLeft = rect.left + (rect.width - width * flatScale) / 2;
      let flatTop = rect.top + (rect.height - height * flatScale) / 2;
      if (interactive) {
        // Keep the entire front and its thin rim inside the fixed clip at the handoff.
        const rim = 4;
        flatScale = Math.min(flatScale, Math.max(1, clipRight - clipLeft - 2 * rim) / width,
          Math.max(1, clipBottom - clipTop - 2 * rim) / height);
        flatLeft = Math.max(clipLeft + rim, Math.min(rect.left + (rect.width - width * flatScale) / 2,
          clipRight - rim - width * flatScale));
        flatTop = Math.max(clipTop + rim, Math.min(rect.top + (rect.height - height * flatScale) / 2,
          clipBottom - rim - height * flatScale));
      }
      const flat = `translate(${flatLeft}px, ${flatTop}px) scale(${flatScale})`;
      const startSize = { width: `${width}px`, height: `${height}px` };
      transition = card.animate([
        { ...startSize, transform: matrix.toString(), '--photo-glass': '1', '--photo-corner-radius': '0px', '--photo-border-progress': '0', offset: 0,
          easing: clipped ? 'cubic-bezier(.42, 0, .7, .8)' : 'ease-in-out' },
        { ...startSize, transform: flat, '--photo-glass': '.55', offset: turnOffset,
          easing: clipped ? 'cubic-bezier(.3, .2, .58, 1)' : 'ease-in-out' },
        { '--photo-corner-radius': '0px', '--photo-border-progress': '0', offset: .78, easing: 'ease-in-out' },
        { width: `${finalWidth}px`, height: `${finalHeight}px`, transform: finalTransform, '--photo-glass': '0', '--photo-corner-radius': '16px', '--photo-border-progress': '1', offset: 1 }
      ], { duration, fill: 'both' });
      if (caption) {
        const scaleGallery = isCollage;
        const captionTiming = {
          delay: duration * .78,
          duration: duration * .22,
          easing: 'ease-out',
          fill: 'both'
        };
        captionTransition = caption.animate([
          { opacity: scaleGallery ? 1 : 0, visibility: 'hidden' },
          { opacity: 1, visibility: 'visible' }
        ], captionTiming);

        if (scaleGallery) {
          galleryTransitions = [...caption.querySelectorAll('.home-photo-viewer__gallery img')].map(image =>
            image.animate([
              { transform: 'scale(0)' },
              { transform: 'scale(1)' }
            ], {
              delay: duration * .78,
              duration: 360,
              easing: 'cubic-bezier(.16, 1, .3, 1)',
              fill: 'both'
            })
          );
          const text = caption.querySelector('.home-photo-viewer__caption');
          if (text) {
            galleryTransitions.push(text.animate([{ opacity: 0 }, { opacity: 1 }], captionTiming));
          }
        }
      }
      if (interactive) {
        clipTransition = stage.animate([
          { clipPath: clip, offset: 0, easing: 'steps(1, end)' },
          { clipPath: 'none', offset: turnOffset },
          { clipPath: 'none', offset: 1 }
        ], { duration, fill: 'both' });
        stackTransitions = [...photoReel.querySelectorAll('.home-photo-reel__card')].map((neighbor) => {
          const offset = Number(neighbor.style.getPropertyValue('--offset'));
          const direction = offset < selectedOffset ? -1 : 1;
          const pose = getComputedStyle(neighbor).transform;
          const distance = reelRect.width / reelZoom() + neighbor.offsetWidth;
          return neighbor.animate([
            { transform: `translate3d(0px, 0px, 0px) ${pose}` },
            { transform: `translate3d(${direction * distance}px, ${-direction * distance * .7}px, 0px) ${pose}` }
          ], { duration: 1100, easing: 'cubic-bezier(.36, 0, .35, 1)', fill: 'both' });
        });
      }
    } else {
      Object.assign(card.style, { width: `${finalWidth}px`, height: `${finalHeight}px`, transform: finalTransform });
      card.style.setProperty('--photo-glass', '0');
      card.style.setProperty('--photo-corner-radius', '16px');
      card.style.setProperty('--photo-border-progress', '1');
    }
    requestAnimationFrame(() => {
      if (photoViewer.open && !closing) photoViewer.classList.add('is-visible');
    });
  });

  async function closePhoto() {
    if (!photoViewer.open || closing) return;
    closing = true;
    if (photoViewer.classList.contains('is-mobile-collage') && photoViewer.scrollTop > 0) {
      const scrollStart = photoViewer.scrollTop;
      if (reducePhotoMotion.matches) photoViewer.scrollTop = 0;
      else await new Promise(resolve => {
        const start = performance.now();
        function scrollBack(now) {
          const progress = Math.min((now - start) / 300, 1);
          photoViewer.scrollTop = scrollStart * (1 - progress) ** 3;
          if (progress < 1) requestAnimationFrame(scrollBack);
          else resolve();
        }
        requestAnimationFrame(scrollBack);
      });
    }
    photoViewer.classList.remove('is-visible');
    if (caption && !caption.hidden && captionTransition) {
      const { opacity, visibility } = getComputedStyle(caption);
      captionTransition.cancel();
      if (visibility === 'hidden') caption.hidden = true;
      else if (caption.dataset.photo === 'me.jpg' || caption.dataset.photo === 'plants.jpg') {
        for (const animation of galleryTransitions) {
          const { delay, duration } = animation.effect.getTiming();
          animation.currentTime = Math.min(Number(animation.currentTime) || 0, delay + duration);
          if (animation.currentTime > delay) animation.reverse();
          else {
            animation.pause();
            animation.currentTime = delay;
          }
        }
      }
      else captionTransition = caption.animate([{ opacity }, { opacity: 0 }], {
        duration: 180, easing: 'ease-out', fill: 'forwards'
      });
    }
    if (reducePhotoMotion.matches || !transition) {
      finishClose();
      return;
    }
    // The modal is above the page. Put the nearer cards in that same layer
    // before reversing, with their original camera and running animations.
    const scene = anchor.parentElement;
    const selectedOffset = Number(card.style.getPropertyValue('--offset'));
    const nearer = [...scene.querySelectorAll('.home-photo-reel__card')]
      .filter((neighbor) => Number(neighbor.style.getPropertyValue('--offset')) < selectedOffset);
    if (nearer.length) {
      const bounds = photoReel.getBoundingClientRect();
      const sceneStyle = getComputedStyle(scene);
      const zoom = reelZoom();
      frontLayer = document.createElement('div');
      frontLayer.className = 'home-photo-reel is-interactive home-photo-viewer__foreground';
      frontLayer.setAttribute('aria-hidden', 'true');
      Object.assign(frontLayer.style, {
        zoom,
        left: `${bounds.left / zoom}px`, top: `${bounds.top / zoom}px`,
        width: `${bounds.width / zoom}px`, height: `${bounds.height / zoom}px`
      });
      frontLayer.style.setProperty('--reel-scale', stage.style.getPropertyValue('--reel-scale'));
      const foregroundScene = document.createElement('div');
      foregroundScene.className = 'home-photo-reel__scene';
      foregroundScene.style.height = sceneStyle.height;
      foregroundScene.style.minHeight = sceneStyle.minHeight;
      foregroundScene.style.perspective = sceneStyle.perspective;
      foregroundScene.style.perspectiveOrigin = sceneStyle.perspectiveOrigin;
      frontLayer.append(foregroundScene);
      photoViewer.append(frontLayer);
      frontCards = nearer.map((neighbor) => {
        const marker = document.createComment('foreground card position');
        neighbor.before(marker);
        foregroundScene.append(neighbor);
        return { neighbor, marker };
      });
    }

    const returnTime = Math.max(1, Number(transition.currentTime) || 0);
    for (const neighborTransition of stackTransitions) {
      const currentTime = Number(neighborTransition.currentTime) || 0;
      if (!currentTime) {
        neighborTransition.cancel();
        continue;
      }
      neighborTransition.updatePlaybackRate(-currentTime / (returnTime * .85));
      neighborTransition.play();
    }
    transition.onfinish = () => {
      if (!settlePoses) {
        finishClose();
        return;
      }

      returnCardToScene();
      const surface = card.querySelector('.home-photo-reel__surface');
      settleTransition = surface.animate(settlePoses, {
        duration: 360, easing: 'cubic-bezier(.33, 0, .35, 1)', fill: 'both'
      });
      settleTransition.onfinish = finishClose;
    };
    transition.reverse();
    clipTransition?.reverse();
  }

  function preventPageScroll(event) {
    if (!photoViewer.open) return;
    if (photoViewer.classList.contains('is-mobile-collage')) {
      if (!closing && (!transition || transition.playState === 'finished') && photoViewer.contains(event.target)) return;
      event.preventDefault();
      return;
    }
    const scrollArea = event.target instanceof Element
      ? event.target.closest('.home-photo-viewer__caption, .home-photo-viewer__details.is-below-photo')
      : null;
    if (scrollArea && scrollArea.scrollHeight > scrollArea.clientHeight) return;
    event.preventDefault();
  }

  window.addEventListener('scroll', () => {
    if (photoViewer.open && window.scrollY !== lockedScrollY) {
      window.scrollTo({ top: lockedScrollY, behavior: 'instant' });
    }
  }, { passive: true });

  closeButton.addEventListener('click', closePhoto);
  photoViewer.addEventListener('click', (event) => {
    if (event.target === photoViewer) closePhoto();
  });
  photoViewer.addEventListener('cancel', (event) => {
    event.preventDefault();
    closePhoto();
  });
  function returnCardToScene() {
    if (!anchor) return;
    transition?.cancel();
    clipTransition?.cancel();
    transition = undefined;
    clipTransition = undefined;
    card.classList.remove('is-hovered');
    for (const property of ['width', 'height', 'transform', '--photo-glass', '--photo-corner-radius', '--photo-border-progress']) card.style.removeProperty(property);
    frontCards.forEach(({ neighbor, marker }) => marker.replaceWith(neighbor));
    frontCards = [];
    frontLayer?.remove();
    frontLayer = undefined;
    anchor.replaceWith(card);
    anchor = undefined;
  }

  function restoreCard() {
    if (!card) return;
    returnCardToScene();
    settleTransition?.cancel();
    stackTransitions.forEach((neighborTransition) => neighborTransition.cancel());
    stackTransitions = [];
    settleTransition = undefined;
    settlePoses = undefined;
    card = undefined;
    closing = false;
    photoReel.dispatchEvent(new Event('closephoto'));
  }

  function finishClose() {
    restoreCard();
    photoViewer.close();
  }

  photoViewer.addEventListener('close', () => {
    window.removeEventListener('wheel', preventPageScroll);
    window.removeEventListener('touchmove', preventPageScroll);
    if (caption) caption.hidden = true;
    photoViewer.classList.remove('is-mobile-collage', 'is-mobile-plants');
    caption = undefined;
    captionTransition?.cancel();
    captionTransition = undefined;
    galleryTransitions.forEach(animation => animation.cancel());
    galleryTransitions = [];
    restoreCard();
    if (restoreKeyboardFocus) {
      photoReel.focus({ preventScroll: true });
    } else if (document.activeElement === photoReel) {
      photoReel.blur();
    }
    restoreKeyboardFocus = false;
  });

  photoReel.addEventListener('click', (event) => {
    if (photoReel.classList.contains('is-interactive')) return;
    const photo = event.target.closest('.home-photo-reel__card img');
    if (photo) photoReel.dispatchEvent(new CustomEvent('openphoto', { detail: { photo, keyboard: false } }));
  });
}

if (photoReel) {
  const scene = photoReel.querySelector('.home-photo-reel__scene');
  const cards = [...scene.querySelectorAll('.home-photo-reel__card')];
  const gapSlots = 5;
  const cycleLength = cards.length + gapSlots;
  const edgeBuffer = 8;
  const canHoverReel = window.matchMedia('(hover: hover) and (pointer: fine)');
  const cullIdleCards = new URLSearchParams(window.location.search).get('reel-culling') === 'on';
  const track = new Map();
  let depthToPerspective = 0;
  let position = 0;
  let target = 0;
  let frame = 0;
  let lastFrameTime;
  let direction = 1;
  let leadSlot = 0;
  let pendingCompression = 0;
  let quietTime = 0;
  let compression;
  const startDelay = .075;
  const maxStartGap = .20;
  const catchUpTime = .14;
  const releaseTime = .34;
  const travelHistory = [];
  let travelTime = 0;
  let travelLead = 0;
  let travelDirection = 1;
  let drag;
  let pointer;
  let hoveredCard;
  let hoverBlockedCard;
  let selectedCard;

  function showTrack() {
    for (const { card } of track.values()) {
      card.style.removeProperty('visibility');
    }
  }

  function updateIdleVisibility() {
    if (!cullIdleCards || selectedCard) return;
    const bounds = photoReel.getBoundingClientRect();
    const visibility = [];
    for (const { card } of track.values()) {
      const rect = card.getBoundingClientRect();
      // Include both the resting card and its potentially still-moving surface.
      const surface = card.querySelector('.home-photo-reel__surface').getBoundingClientRect();
      const left = Math.min(rect.left, surface.left);
      const right = Math.max(rect.right, surface.right);
      const margin = 12; // Includes the projected 3D rim.
      visibility.push({ card, hidden: card !== hoveredCard &&
        (right + margin < bounds.left || left - margin > bounds.right) });
    }
    for (const { card, hidden } of visibility) {
      if (hidden) card.style.visibility = 'hidden';
      else card.style.removeProperty('visibility');
    }
  }

  function cardAt(cursor) {
    let hit;
    let nearestOffset = Infinity;
    if (cursor) {
      for (const { card, corners } of track.values()) {
        const offset = Number(card.style.getPropertyValue('--offset'));
        if (offset >= nearestOffset || card.style.visibility === 'hidden' || !card.offsetHeight) continue;

        const points = corners.map((corner) => corner.getBoundingClientRect());
        const sides = points.map((point, index) => {
          const next = points[(index + 1) % points.length];
          return (next.x - point.x) * (cursor.y - point.y) - (next.y - point.y) * (cursor.x - point.x);
        });
        if (sides.every((side) => side >= 0) || sides.every((side) => side <= 0)) {
          hit = card;
          nearestOffset = offset;
        }
      }
    }

    return hit;
  }

  function updateHover() {
    const hit = !selectedCard && !drag && canHoverReel.matches ? cardAt(pointer) : undefined;
    inputSurface.style.cursor = hit ? 'pointer' : '';
    if (hoverBlockedCard && pointer && hit !== hoverBlockedCard) hoverBlockedCard = undefined;
    if (hit && hit === hoverBlockedCard) return;
    if (hoveredCard === hit) return;
    hoveredCard?.classList.remove('is-hovered');
    hit?.classList.add('is-hovered');
    hoveredCard = hit;
  }

  function render() {
    // Keep both ends of the rendered row beyond the clipping edges.
    const first = Math.max(0, Math.floor(position) - edgeBuffer);
    const last = Math.ceil(position) + edgeBuffer;
    for (const [slot, { card }] of track) {
      if (slot >= first && slot <= last) continue;
      card.classList.remove('is-hovered');
      card.remove();
      track.delete(slot);
    }

    for (let slot = first; slot <= last; slot++) {
      const photoIndex = slot % cycleLength;
      if (photoIndex >= cards.length) continue;
      let entry = track.get(slot);
      if (!entry) {
        const original = cards[photoIndex];
        const card = original.isConnected ? original.cloneNode(true) : original;
        card.classList.remove('is-hovered');
        if (card !== original && !card.style.getPropertyValue('--card-right-edge')) {
          const photo = card.querySelector('img:not(.home-photo-reel__soft-edge)');
          photo.addEventListener('load', () => sizeCard(photo), { once: true });
          sizeCard(photo);
        }
        entry = { card, corners: [...card.querySelectorAll('.home-photo-reel__corner')] };
        track.set(slot, entry);
        scene.append(card);
      }
    }

    const gapCompression = [0];
    if (compression) {
      // Sum the compression of each intervening gap. Each gap shrinks once,
      // then returns to its normal spacing without crossing its resting value.
      for (let index = 0; index < edgeBuffer; index++) {
        const age = compression.elapsed - index * .024;
        const phase = Math.max(0, Math.min(1, age < catchUpTime
          ? age / catchUpTime
          : 1 - (age - catchUpTime) / releaseTime));
        const pulse = phase * phase * (3 - 2 * phase);
        gapCompression.push(gapCompression[index] + compression.amount * .65 ** index * pulse);
      }
    }
    const delayedTravel = [position];
    if (travelHistory.length) {
      let sample = travelHistory.length - 1;
      for (let index = 1; index <= edgeBuffer; index++) {
        const time = travelTime - index * startDelay;
        while (sample > 0 && travelHistory[sample].time > time) sample--;
        const before = travelHistory[sample];
        const after = travelHistory[sample + 1];
        const mix = after ? Math.max(0, (time - before.time) / (after.time - before.time)) : 0;
        const delayed = after ? before.position + (after.position - before.position) * mix : before.position;
        const previous = delayedTravel[index - 1];
        delayedTravel.push(Math.min(previous + maxStartGap, Math.max(previous - maxStartGap, delayed)));
      }
    }
    for (const [slot, { card }] of track) {
      const distance = compression ? (slot - compression.leadSlot) * compression.direction : 0;
      const shift = gapCompression[Math.min(gapCompression.length - 1, Math.max(0, distance))];
      const delayIndex = Math.max(0, (slot - travelLead) * travelDirection);
      const travel = delayedTravel[Math.min(delayedTravel.length - 1, delayIndex)];
      const offset = slot - travel - shift * (compression?.direction ?? 0);
      card.style.setProperty('--offset', offset);
      // Compensate for depth so the centers stay evenly spaced on screen.
      card.style.setProperty('--reel-horizontal-offset', offset * (1 + offset * depthToPerspective));
    }
  }

  function updateProjection() {
    const style = getComputedStyle(scene);
    const cardDepth = Number(style.getPropertyValue('--reel-card-depth'));
    const scale = Number(style.getPropertyValue('--reel-scale'));
    depthToPerspective = cardDepth * scale / parseFloat(style.perspective);
    if (!selectedCard) {
      render();
      if (!frame) updateIdleVisibility();
    }
  }

  function animate(now) {
    const seconds = lastFrameTime === undefined ? 1 / 60 : Math.min(.02, (now - lastFrameTime) / 1000);
    lastFrameTime = now;
    const remaining = target - position;
    position = Math.abs(remaining) < .001 ? target : position + remaining * .13;
    if (travelHistory.length) {
      travelTime += seconds;
      travelHistory.push({ time: travelTime, position });
      while (travelHistory[1].time <= travelTime - edgeBuffer * startDelay) travelHistory.shift();
      if (position === target && travelHistory[0].position === target) travelHistory.length = 0;
    }
    if (compression) {
      compression.elapsed += seconds;
      if (compression.elapsed >= catchUpTime + releaseTime + (edgeBuffer - 1) * .024) compression = undefined;
    }
    quietTime += seconds;
    if (!compression && pendingCompression && quietTime >= .055) {
      compression = { direction, leadSlot, amount: pendingCompression, elapsed: 0 };
      pendingCompression = 0;
    }
    render();
    updateHover();
    frame = position === target && !travelHistory.length && !compression && !pendingCompression
      ? 0 : requestAnimationFrame(animate);
    if (!frame) {
      lastFrameTime = undefined;
      updateIdleVisibility();
    }
  }

  function move(amount) {
    if (selectedCard) return;
    const next = Math.max(0, target + amount);
    if (next === target) return;
    if (reducePhotoMotion.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
      lastFrameTime = undefined;
      position = target = next;
      pendingCompression = 0;
      compression = undefined;
      travelHistory.length = 0;
      showTrack();
      render();
      updateHover();
      updateIdleVisibility();
      return;
    }
    const nextDirection = Math.sign(next - target);
    if (!pendingCompression || nextDirection !== direction) {
      pendingCompression = 0;
      direction = nextDirection;
      const bounds = photoReel.getBoundingClientRect();
      const visible = [...track].filter(([, { card }]) => {
        const rect = card.getBoundingClientRect();
        return rect.right > bounds.left && rect.left < bounds.right;
      }).map(([slot]) => slot);
      leadSlot = visible.length ? (direction > 0 ? Math.min(...visible) : Math.max(...visible)) : Math.round(position);
    }
    if (!travelHistory.length) {
      travelLead = leadSlot;
      travelDirection = direction;
      travelTime = 0;
      travelHistory.push({ time: travelTime, position });
    }
    quietTime = 0;
    pendingCompression = Math.min(.08, pendingCompression + Math.abs(next - target) * .1);
    target = next;
    if (!frame) {
      showTrack();
      frame = requestAnimationFrame(animate);
    }
  }

  const edgeSample = document.createElement('canvas');
  edgeSample.width = 6;
  edgeSample.height = 48;
  const edgeContext = edgeSample.getContext('2d', { willReadFrequently: true });

  function updateRightEdge(photo) {
    const { naturalWidth, naturalHeight } = photo;
    if (!edgeContext || !naturalWidth || !naturalHeight) return;

    const stripWidth = Math.max(1, naturalWidth * .025);
    edgeContext.clearRect(0, 0, edgeSample.width, edgeSample.height);
    edgeContext.drawImage(photo, naturalWidth - stripWidth, 0, stripWidth, naturalHeight,
      0, 0, edgeSample.width, edgeSample.height);

    let pixels;
    try {
      pixels = edgeContext.getImageData(0, 0, edgeSample.width, edgeSample.height).data;
    } catch {
      return;
    }

    const stops = [];
    const bandSize = edgeSample.width * 6 * 4;
    for (let start = 0; start < pixels.length; start += bandSize) {
      let red = 0;
      let green = 0;
      let blue = 0;
      let weight = 0;
      for (let pixel = start; pixel < start + bandSize; pixel += 4) {
        const alpha = pixels[pixel + 3];
        red += pixels[pixel] * alpha;
        green += pixels[pixel + 1] * alpha;
        blue += pixels[pixel + 2] * alpha;
        weight += alpha;
      }
      const color = [red, green, blue].map((channel) => Math.round(channel / (weight || 1)));
      stops.push(weight ? `rgb(${color.join(' ')})` : 'transparent');
    }

    photo.closest('.home-photo-reel__card').style.setProperty(
      '--card-right-edge', `linear-gradient(${stops.join(', ')})`
    );
  }

  function sizeCard(photo) {
    const width = photo.naturalWidth || Number(photo.getAttribute('width'));
    const height = photo.naturalHeight || Number(photo.getAttribute('height'));
    const card = photo.closest('.home-photo-reel__card');
    if (width && height) card.style.setProperty('--reel-photo-width', Math.min(1, width / height));
    updateRightEdge(photo);
  }

  cards.forEach((card, index) => {
    const photo = card.querySelector('img');
    sizeCard(photo);
    photo.addEventListener('load', () => sizeCard(photo));
    card.style.setProperty('--card-photo', `url(${JSON.stringify(photo.src)})`);
    const surface = document.createElement('div');
    surface.className = 'home-photo-reel__surface';
    const face = document.createElement('div');
    face.className = 'home-photo-reel__face';
    const softEdge = photo.cloneNode();
    softEdge.className = 'home-photo-reel__soft-edge';
    softEdge.alt = '';
    face.append(softEdge, photo);
    const seam = document.createElement('span');
    seam.className = 'home-photo-reel__seam';
    seam.setAttribute('aria-hidden', 'true');
    surface.append(seam, face);
    card.append(surface);
    const corners = [[0, 0], [100, 0], [100, 100], [0, 100]].map(([x, y]) => {
      const corner = document.createElement('span');
      corner.className = 'home-photo-reel__corner';
      corner.style.left = `${x}%`;
      corner.style.top = `${y}%`;
      corner.setAttribute('aria-hidden', 'true');
      card.append(corner);
      return corner;
    });
    track.set(index, { card, corners });
  });
  const inputSurface = document.createElement('div');
  inputSurface.className = 'home-photo-reel__input';
  inputSurface.setAttribute('aria-hidden', 'true');
  photoReel.append(inputSurface);
  photoReel.classList.add('is-interactive');
  updateProjection();
  const sceneResize = new ResizeObserver(updateProjection);
  sceneResize.observe(scene);

  for (const image of photoReel.querySelectorAll('.home-photo-reel__face img')) {
    image.fetchPriority = 'low';
    image.loading = 'eager';
    image.decode().catch(() => {});
  }

  photoReel.addEventListener('wheel', (event) => {
    if (event.ctrlKey) return;
    if (event.cancelable) event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? inputSurface.clientHeight : 1;
    const delta = event.deltaX + event.deltaY;
    if (delta) move(delta * unit / 125);
  }, { passive: false });

  inputSurface.addEventListener('pointerdown', (event) => {
    if (selectedCard || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, startX: event.clientX, startY: event.clientY, moved: false };
    inputSurface.setPointerCapture(event.pointerId);
  });
  inputSurface.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') {
      pointer = { x: event.clientX, y: event.clientY };
      if (!frame) updateHover();
    }
    if (drag?.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 6) drag.moved = true;
    if (!drag.moved) return;
    move((drag.x - event.clientX) / 100);
    drag.x = event.clientX;
  });
  function openCard(card, keyboard = false) {
    const photo = card?.querySelector('img:not(.home-photo-reel__soft-edge)');
    if (!photo?.naturalWidth || !photo.naturalHeight || selectedCard) return;
    showTrack();
    cancelAnimationFrame(frame);
    frame = 0;
    lastFrameTime = undefined;
    target = position;
    pendingCompression = 0;
    selectedCard = card;
    pointer = undefined;
    card.classList.add('is-selected');
    photoReel.dispatchEvent(new CustomEvent('openphoto', { detail: { photo, keyboard } }));
  }

  photoReel.addEventListener('closephoto', () => {
    if (!selectedCard) return;
    hoverBlockedCard = selectedCard;
    selectedCard.classList.remove('is-selected');
    selectedCard = undefined;
    render();
    frame = requestAnimationFrame(animate);
    updateHover();
  });

  inputSurface.addEventListener('pointerup', (event) => {
    if (drag?.id !== event.pointerId || drag.moved) return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 6) return;
    openCard(cardAt({ x: event.clientX, y: event.clientY }));
  });
  inputSurface.addEventListener('lostpointercapture', () => {
    drag = undefined;
    updateHover();
  });
  inputSurface.addEventListener('pointerleave', () => {
    pointer = undefined;
    if (!selectedCard) hoverBlockedCard = undefined;
    updateHover();
  });
  photoReel.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openCard(hoveredCard || track.get(Math.round(position))?.card, true);
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const nextSlot = Math.max(0, Math.round(target) + direction);
    const nextPhoto = nextSlot % cycleLength;
    const skip = nextPhoto >= cards.length
      ? direction > 0 ? cycleLength - nextPhoto : nextPhoto - cards.length + 1
      : 0;
    move(nextSlot + direction * skip - target);
  });
}

document.addEventListener('click', (event) => {
  document.querySelectorAll('.home-work-grid__about[open]').forEach((about) => {
    if (!about.contains(event.target)) {
      about.open = false;
    }
  });
});

for (const preview of document.querySelectorAll('.home-work-grid__tile')) {
  const canAnimate = window.matchMedia(
    '(min-width: 64em) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
  );
  const about = preview.querySelector('.home-work-grid__about');
  const radius = 120;
  const movement = { stiffness: 250, damping: 18, mass: 1 };
  const scaling = { stiffness: 400, damping: 25, mass: .6 };
  const x = { value: 0, velocity: 0, target: 0, rest: 0 };
  const y = { ...x };
  const scale = { value: 1, velocity: 0, target: 1, rest: 1 };
  let frame = 0;
  let lastTime = 0;

  function advanceSpring(axis, { stiffness, damping, mass }, dt) {
    const acceleration = (stiffness * (axis.target - axis.value) - damping * axis.velocity) / mass;
    axis.velocity += acceleration * dt;
    axis.value += axis.velocity * dt;
  }

  function renderPreview(time) {
    const elapsed = Math.max(0, Math.min((time - lastTime) / 1000, .05));
    lastTime = time;
    const steps = Math.max(1, Math.ceil(elapsed * 240));
    const dt = elapsed / steps;
    for (let step = 0; step < steps; step++) {
      advanceSpring(x, movement, dt);
      advanceSpring(y, movement, dt);
      advanceSpring(scale, scaling, dt);
    }

    const settled = [x, y, scale].every((axis) => {
      const tolerance = axis === scale ? .00002 : .002;
      return Math.abs(axis.target - axis.value) < tolerance && Math.abs(axis.velocity) < tolerance;
    });
    if (settled) {
      for (const axis of [x, y, scale]) {
        axis.value = axis.target;
        axis.velocity = 0;
      }
    }

    const { style } = preview;
    if (settled && x.value === 0 && y.value === 0 && scale.value === 1) {
      style.removeProperty('--work-preview-translation');
      style.removeProperty('--work-preview-scale');
    } else {
      style.setProperty('--work-preview-translation', `${x.value}px ${y.value}px`);
      style.setProperty('--work-preview-scale', scale.value);
    }
    frame = settled ? 0 : requestAnimationFrame(renderPreview);
  }

  function setPreviewTarget(dx = radius, dy = 0) {
    const influence = Math.max(0, 1 - Math.hypot(dx, dy) / radius) ** 2;
    x.target = dx * influence * 28 / radius;
    y.target = dy * influence * 28 / radius;
    scale.target = 1 + .06 * influence;
    if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(renderPreview);
    }
  }

  preview.addEventListener('pointermove', (event) => {
    if (!canAnimate.matches || event.pointerType !== 'mouse' || about?.open) return;
    const { left, top, width, height } = preview.getBoundingClientRect();
    setPreviewTarget(event.clientX - left - width / 2, event.clientY - top - height / 2);
  });
  preview.addEventListener('pointerleave', () => setPreviewTarget());
  about?.addEventListener('toggle', () => {
    if (about.open) setPreviewTarget();
  });
  canAnimate.addEventListener('change', () => {
    if (canAnimate.matches) return;
    cancelAnimationFrame(frame);
    frame = 0;
    for (const axis of [x, y, scale]) {
      axis.value = axis.target = axis.rest;
      axis.velocity = 0;
    }
    preview.style.removeProperty('--work-preview-translation');
    preview.style.removeProperty('--work-preview-scale');
  });
}

const moscowTime = document.querySelector('.home-header__time');

if (moscowTime) {
  const formatTime = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });

  function updateMoscowTime() {
    const now = new Date();
    moscowTime.textContent = formatTime.format(now);
    moscowTime.dateTime = moscowTime.textContent;
  }

  function scheduleNextMinute() {
    updateMoscowTime();
    window.setTimeout(scheduleNextMinute, 60000 - Date.now() % 60000 + 50);
  }

  scheduleNextMinute();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateMoscowTime();
  });
}

const homePlayer = document.querySelector('.home-player');

if (homePlayer) {
  const audio = homePlayer.querySelector('audio');
  const toggle = homePlayer.querySelector('.home-player__toggle');
  const seek = homePlayer.querySelector('.home-player__seek');
  const elapsed = homePlayer.querySelector('.home-player__elapsed');
  const duration = homePlayer.querySelector('.home-player__duration');
  const error = homePlayer.querySelector('.home-player__error');
  const bars = [...homePlayer.querySelectorAll('.home-player__equalizer i')];
  const bands = [[40, 95], [95, 200], [200, 500], [500, 1800], [1800, 5500]];
  const levels = bands.map(() => .35);
  const displayLevels = bars.map(() => 0);
  const useLiveEqualizer = new URLSearchParams(window.location.search).get('equalizer') === 'live';
  const recordedEnvelopeSettings = { noiseGate: 0, attack: 0, release: 0 };
  const liveEnvelopeSettings = { noiseGate: 0, attack: 15, release: 65 };
  const fallbackEnvelopeSettings = { noiseGate: 0, attack: 15, release: 45 };
  // Calibrated against the six measured bars in the supplied iPhone recording.
  const liveCalibration = [
    { weights: [.46, 0, .46, .27, 0], threshold: .091, gain: 1.60 },
    { weights: [.28, .27, .06, .61, 0], threshold: .036, gain: 1.45 },
    { weights: [.69, .01, .83, 1.14, 0], threshold: .015, gain: 1.19 },
    { weights: [.56, 0, .46, 1.50, 0], threshold: .022, gain: 1.15 },
    { weights: [.07, .35, .22, .43, .28], threshold: .014, gain: 1.27 },
    { weights: [0, .33, 0, .22, .34], threshold: .075, gain: 2.34 }
  ];
  const listeners = new AbortController();
  const listen = { signal: listeners.signal };
  function updateEqualizerPixelSize() {
    homePlayer.style.setProperty('--equalizer-device-pixel', `${1 / (window.devicePixelRatio || 1)}px`);
  }
  updateEqualizerPixelSize();
  window.addEventListener('resize', updateEqualizerPixelSize, listen);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let context;
  let source;
  let analyser;
  let spectrum;
  let bins;
  let equalizerProfile;
  let frame = null;
  let previousFrameTime;
  const equalizerDebug = window.createEqualizerDebug?.(homePlayer, () => {
    if (equalizerDebug.frozen) stopEqualizer();
    else startEqualizer();
  }, useLiveEqualizer ? liveEnvelopeSettings : recordedEnvelopeSettings,
  advanceEqualizerEnvelope, sampleEqualizerInputs);

  function advanceEqualizerEnvelope(current, input, elapsed, settings) {
    const target = Math.max(0, Math.min(1, (input - settings.noiseGate) / (1 - settings.noiseGate)));
    const duration = (target > current ? settings.attack : settings.release) + (settings.smoothing || 0);
    const step = duration > 0 ? elapsed / duration : 1;
    return current + Math.max(-step, Math.min(step, target - current));
  }

  function stopEqualizer(reset = false) {
    if (frame !== null) window.cancelAnimationFrame(frame);
    frame = null;
    previousFrameTime = undefined;
    if (reset && !equalizerDebug) {
      levels.fill(.35);
      displayLevels.fill(0);
      bars.forEach(bar => bar.style.removeProperty('--bar-level'));
    }
  }

  function getEqualizerProfile() {
    if (!equalizerProfile) return null;
    if (Number.isFinite(audio.duration) && Math.abs(audio.duration - equalizerProfile.duration) > .5) return null;
    return equalizerProfile;
  }

  function sampleEqualizerInputs(profile, time, liveLevels) {
    if (useLiveEqualizer && liveLevels) {
      const energy = liveLevels.map(value => Math.max(0, (value - .35) / .65));
      return liveCalibration.map(({ weights, threshold, gain }) => {
        const amplitude = weights.reduce((sum, weight, index) => sum + weight * energy[index], 0);
        return Math.max(0, Math.min(1, (amplitude - threshold) * gain));
      });
    }

    const reference = profile?.referenceTrack;
    if (reference) {
      // Recording time is offset from audio time by the measured audio alignment.
      const lastFrame = reference.samples.length / reference.channels - 1;
      const position = Math.max(0, Math.min((time + reference.timeOffset) * reference.rate, lastFrame));
      const first = Math.floor(position);
      const next = Math.min(first + 1, lastFrame);
      const fraction = position - first;
      const range = reference.maxHeight - reference.minHeight;
      return Array.from({ length: reference.channels }, (_, index) => {
        const a = reference.samples[first * reference.channels + index];
        const b = reference.samples[next * reference.channels + index];
        return Math.max(0, Math.min(1, (a + (b - a) * fraction - reference.minHeight) / range));
      });
    }

    let values = liveLevels;
    if (profile) {
      const lastFrame = profile.samples.length / bands.length - 1;
      const position = Math.max(0, Math.min(time * profile.rate, lastFrame));
      const first = Math.floor(position);
      const next = Math.min(first + 1, lastFrame);
      const mix = position - first;
      values = bands.map((_, index) => {
        const a = profile.samples[first * bands.length + index];
        const b = profile.samples[next * bands.length + index];
        const baked = (a + (b - a) * mix) / 255;
        return liveLevels ? .9 * baked + .1 * liveLevels[index] : baked;
      });
    }
    if (!values) return null;

    // Audio-only fallback if the reference data is unavailable.
    const [low, lowerMid, mid, upperMid, high] = values.map(value => Math.max(0, (value - .5) / .5));
    const motion = [
      .27 * low + .56 * lowerMid + .11 * upperMid,
      .20 * low + .09 * lowerMid + .39 * mid + .95 * upperMid + .07 * high,
      .26 * lowerMid + .10 * mid + .91 * upperMid + .20 * high,
      .18 * lowerMid + .12 * upperMid + .45 * high
    ];

    return motion.map(value => Math.min(1, Math.max(0, value)));
  }

  function updateLiveBands() {
    analyser.getFloatFrequencyData(spectrum);
    bins.forEach(([start, end], index) => {
      let sum = 0;
      let peak = 0;
      for (let bin = start; bin < end; bin += 1) {
        const value = 10 ** (spectrum[bin] / 20);
        sum += value;
        peak = Math.max(peak, value);
      }
      const mean = sum / (end - start);
      const peakWeight = index < 2 ? .78 : .55;
      const amplitude = peakWeight * peak + (1 - peakWeight) * mean;
      // Leave room for strong peaks while keeping quieter bands distinct.
      const energy = amplitude / (amplitude + .055);
      levels[index] = .35 + .65 * energy;
    });
  }

  function renderEqualizer(now) {
    frame = null;
    if (equalizerDebug) {
      if (equalizerDebug.frozen) return;
      const elapsed = previousFrameTime === undefined ? 16 : Math.min(now - previousFrameTime, 50);
      previousFrameTime = now;
      const profile = getEqualizerProfile();
      const live = (useLiveEqualizer || !profile?.referenceTrack) && analyser && context.state === 'running' && !audio.paused;
      if (live) updateLiveBands();
      equalizerDebug.render(profile, live ? levels : null, elapsed, audio.paused ? null : audio.currentTime);
      frame = window.requestAnimationFrame(renderEqualizer);
      return;
    }
    if (audio.paused || audio.ended || audio.seeking || reducedMotion.matches) return;
    const profile = getEqualizerProfile();
    const live = (useLiveEqualizer || !profile?.referenceTrack) && analyser && context.state === 'running';
    if (!profile && !live) return;

    const elapsed = previousFrameTime === undefined ? 16 : Math.min(now - previousFrameTime, 50);
    previousFrameTime = now;
    if (live) updateLiveBands();

    const values = sampleEqualizerInputs(profile, audio.currentTime, live ? levels : null);
    bars.forEach((bar, index) => {
      const band = index * (values.length - 1) / Math.max(1, bars.length - 1);
      const left = Math.floor(band);
      const right = Math.min(left + 1, values.length - 1);
      const level = values[left] + (values[right] - values[left]) * (band - left);
      const settings = live && useLiveEqualizer ? liveEnvelopeSettings :
        profile?.referenceTrack ? recordedEnvelopeSettings : fallbackEnvelopeSettings;
      displayLevels[index] = advanceEqualizerEnvelope(displayLevels[index], level, elapsed, settings);
      bar.style.setProperty('--bar-level', displayLevels[index].toFixed(3));
    });
    frame = window.requestAnimationFrame(renderEqualizer);
  }

  function startEqualizer() {
    if (equalizerDebug) {
      if (frame === null && !equalizerDebug.frozen) frame = window.requestAnimationFrame(renderEqualizer);
      return;
    }
    if (frame !== null || audio.paused || audio.ended || audio.seeking || reducedMotion.matches) return;
    if (!getEqualizerProfile() && (!analyser || context.state !== 'running')) return;
    frame = window.requestAnimationFrame(renderEqualizer);
  }

  function activateAudioAnalysis() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    try {
      if (!context) {
        context = new AudioContext();
        context.addEventListener('statechange', startEqualizer, listen);
      }
      // Resume from the Play gesture before routing the media element through Web Audio.
      context.resume().then(() => {
        if (listen.signal.aborted) return;
        if (!source) {
          const node = context.createAnalyser();
          node.fftSize = 2048;
          node.smoothingTimeConstant = 0;
          const hertzPerBin = context.sampleRate / node.fftSize;
          spectrum = new Float32Array(node.frequencyBinCount);
          bins = bands.map(([low, high]) => {
            const start = Math.min(spectrum.length - 1, Math.ceil(low / hertzPerBin));
            const end = Math.min(spectrum.length, Math.max(start + 1, Math.ceil(high / hertzPerBin)));
            return [start, end];
          });
          node.connect(context.destination);
          source = context.createMediaElementSource(audio);
          source.connect(node);
          analyser = node;
        }
        startEqualizer();
      }).catch(() => {});
    } catch {
      // The native player still works if the browser cannot initialize Web Audio.
    }
  }

  function formatPlayerTime(seconds) {
    const wholeSeconds = Math.floor(seconds);
    return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`;
  }

  function updatePlayerProgress() {
    const hasDuration = Number.isFinite(audio.duration) && audio.duration > 0;
    const current = formatPlayerTime(audio.currentTime);
    const total = hasDuration ? formatPlayerTime(audio.duration) : '–:––';
    elapsed.textContent = current;
    duration.textContent = total;
    seek.disabled = !hasDuration;
    seek.max = hasDuration ? audio.duration : 1;
    seek.value = audio.currentTime;
    seek.parentElement.style.setProperty('--player-progress', `${hasDuration ? audio.currentTime / audio.duration * 100 : 0}%`);
    seek.setAttribute('aria-valuetext', `${current} / ${total}`);
  }

  function updatePlaybackState() {
    const playing = !audio.paused && !audio.ended;
    homePlayer.classList.toggle('is-playing', playing);
    toggle.setAttribute('aria-label', playing ? 'Пауза' : 'Воспроизвести');
    if (playing || equalizerDebug) startEqualizer();
    else stopEqualizer(audio.ended);
  }

  function showPlaybackError() {
    if (!equalizerDebug) stopEqualizer(true);
    error.textContent = 'Не удалось воспроизвести трек.';
    error.hidden = false;
    homePlayer.classList.remove('is-playing');
    toggle.setAttribute('aria-label', 'Воспроизвести');
  }

  toggle.addEventListener('click', async () => {
    if (!audio.paused && !audio.ended) {
      audio.pause();
      return;
    }
    error.hidden = true;
    try {
      activateAudioAnalysis();
      await audio.play();
    } catch (playbackError) {
      if (playbackError.name !== 'AbortError') showPlaybackError();
    }
  }, listen);

  seek.addEventListener('input', () => {
    audio.currentTime = seek.valueAsNumber;
    updatePlayerProgress();
  }, listen);

  ['loadedmetadata', 'durationchange', 'timeupdate', 'seeked'].forEach(event => audio.addEventListener(event, updatePlayerProgress, listen));
  ['play', 'pause', 'ended'].forEach(event => audio.addEventListener(event, updatePlaybackState, listen));
  ['playing', 'seeked'].forEach(event => audio.addEventListener(event, startEqualizer, listen));
  audio.addEventListener('seeking', () => {
    if (!equalizerDebug) stopEqualizer(true);
  }, listen);
  audio.addEventListener('waiting', () => {
    if (!equalizerDebug) stopEqualizer();
  }, listen);
  audio.addEventListener('error', showPlaybackError, listen);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches && !equalizerDebug) stopEqualizer(true);
    else startEqualizer();
  }, listen);
  window.addEventListener('pagehide', (event) => {
    stopEqualizer();
    if (event.persisted) return;
    listeners.abort();
    source?.disconnect();
    analyser?.disconnect();
    if (context && context.state !== 'closed') context.close().catch(() => {});
  }, listen);
  window.addEventListener('pageshow', startEqualizer, listen);
  fetch(new URL('mietze_conte_2000-equalizer.json?v=20261222-1', audio.src), listen)
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      if (!data || !Number.isFinite(data.rate) || data.rate <= 0 ||
          !Number.isFinite(data.duration) || data.duration <= 0 || typeof data.frames !== 'string') return;
      const samples = Uint8Array.from(atob(data.frames), char => char.charCodeAt(0));
      if (samples.length < bands.length || samples.length % bands.length !== 0 ||
          Math.abs(samples.length / bands.length / data.rate - data.duration) > .5) return;
      const reference = data.referenceTrack;
      let referenceTrack = null;
      if (reference?.channels === 6 && Number.isFinite(reference.rate) && reference.rate > 0 &&
          Number.isFinite(reference.timeOffset) && Number.isFinite(reference.minHeight) &&
          Number.isFinite(reference.maxHeight) && reference.maxHeight > reference.minHeight &&
          typeof reference.frames === 'string') {
        const heights = Uint8Array.from(atob(reference.frames), char => char.charCodeAt(0));
        if (heights.length >= 12 && heights.length % reference.channels === 0 &&
            heights.every(value => value >= reference.minHeight && value <= reference.maxHeight)) {
          referenceTrack = {
            rate: reference.rate, channels: reference.channels, timeOffset: reference.timeOffset,
            minHeight: reference.minHeight, maxHeight: reference.maxHeight, samples: heights
          };
        }
      }
      equalizerProfile = { rate: data.rate, duration: data.duration, samples, referenceTrack };
      startEqualizer();
    }).catch(() => {});
  toggle.disabled = false;
  updatePlayerProgress();
  updatePlaybackState();
}

const workPhrase = document.querySelector('.home-work-grid__phrase');

if (workPhrase) {
  const phrases = [workPhrase.textContent, 'Проверяю пиксели', 'Оттачиваю детали', 'Причёсываю макеты'];
  const reducedPhraseMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let phraseIndex = 0;
  let phraseTimer;

  function createPhraseLine(text) {
    const line = document.createElement('span');
    line.className = 'home-work-grid__phrase-line';
    let letterIndex = 0;
    for (const letter of text) {
      if (letter === ' ') {
        line.append(' ');
        continue;
      }
      const letterElement = document.createElement('span');
      letterElement.className = 'home-work-grid__phrase-letter';
      letterElement.textContent = letter;
      letterElement.style.setProperty('--letter-delay', `${letterIndex++ * 16}ms`);
      line.append(letterElement);
    }
    return line;
  }

  function updatePhraseMotion() {
    window.clearInterval(phraseTimer);
    if (reducedPhraseMotion.matches) {
      workPhrase.textContent = phrases[phraseIndex];
      return;
    }
    const phraseWindow = document.createElement('span');
    phraseWindow.className = 'home-work-grid__phrase-window';
    let currentLine = createPhraseLine(phrases[phraseIndex]);
    phraseWindow.append(currentLine);
    workPhrase.replaceChildren(phraseWindow);
    phraseTimer = window.setInterval(() => {
      phraseIndex = (phraseIndex + 1) % phrases.length;
      const outgoingLine = currentLine;
      currentLine = createPhraseLine(phrases[phraseIndex]);
      currentLine.classList.add('is-entering');
      outgoingLine.classList.remove('is-entering');
      outgoingLine.classList.add('is-leaving');
      outgoingLine.setAttribute('aria-hidden', 'true');
      outgoingLine.lastElementChild.addEventListener('animationend', () => outgoingLine.remove(), { once: true });
      phraseWindow.replaceChildren(outgoingLine, currentLine);
    }, 2900);
  }

  reducedPhraseMotion.addEventListener('change', updatePhraseMotion);
  updatePhraseMotion();
}

const heroConfetti = document.querySelector('.home-hero__confetti:not([hidden])');

if (heroConfetti) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const colors = ['#FF477E', '#FF6B35', '#FFC328', '#B6E735', '#20CA85', '#1CC5D8', '#5A8BFF', '#9B62E8'];
  const idleDelay = 8000;
  const dotWidth = 7;
  const dotHeight = 9;
  const gridSpacing = 110;
  let availableCells = [];
  let idleTimer;
  let dotTimer;

  function canShowDots() {
    return !reducedMotion.matches && window.scrollY < 8
      && !document.querySelector('.desktop-navigation__overlay:not([hidden])');
  }

  function stopDotTimer() {
    window.clearInterval(dotTimer);
    dotTimer = undefined;
  }

  function addDot() {
    const dot = document.createElement('span');
    const cellIndex = Math.floor(Math.random() * availableCells.length);
    const [cell] = availableCells.splice(cellIndex, 1);
    dot.className = 'home-hero__confetti-dot';
    dot.style.left = `${cell.x}px`;
    dot.style.top = `${cell.y}px`;
    dot.style.setProperty('--dot-width', `${dotWidth}px`);
    dot.style.setProperty('--dot-height', `${dotHeight}px`);
    dot.style.setProperty('--dot-color', colors[Math.floor(Math.random() * colors.length)]);
    dot.style.setProperty('--dot-drift', `${Math.round((Math.random() - .5) * 100)}px`);
    heroConfetti.append(dot);
  }

  function prepareGrid() {
    const right = Math.max(0, heroConfetti.clientWidth - dotWidth);
    const bottom = Math.max(0, Math.min(heroConfetti.clientHeight, document.documentElement.clientHeight) - dotHeight);
    const columnIntervals = Math.max(1, Math.round(right / gridSpacing));
    const rowIntervals = Math.max(1, Math.round(bottom / gridSpacing));
    availableCells = [];
    for (let row = 0; row <= rowIntervals; row += 1) {
      for (let column = 0; column <= columnIntervals; column += 1) {
        availableCells.push({
          x: column * right / columnIntervals,
          y: row * bottom / rowIntervals
        });
      }
    }
  }

  function startDots() {
    if (!canShowDots()) return;
    prepareGrid();
    addDot();
    dotTimer = window.setInterval(() => {
      if (!canShowDots() || !availableCells.length) {
        stopDotTimer();
        return;
      }
      addDot();
    }, 180);
  }

  function scheduleDots() {
    window.clearTimeout(idleTimer);
    if (canShowDots()) idleTimer = window.setTimeout(startDots, idleDelay);
  }

  function reactToActivity() {
    stopDotTimer();
    heroConfetti.querySelectorAll('.home-hero__confetti-dot:not(.is-falling)').forEach((dot) => {
      dot.classList.add('is-falling');
      window.setTimeout(() => dot.remove(), 550);
    });
    scheduleDots();
  }

  window.addEventListener('pointermove', reactToActivity, { passive: true });
  window.addEventListener('pointerdown', reactToActivity, { passive: true });
  window.addEventListener('scroll', reactToActivity, { passive: true });
  window.addEventListener('resize', reactToActivity);
  window.addEventListener('keydown', reactToActivity);
  reducedMotion.addEventListener('change', reactToActivity);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || dotTimer !== undefined || heroConfetti.querySelector('.home-hero__confetti-dot:not(.is-falling)')) return;
    window.clearTimeout(idleTimer);
    startDots();
  });

  scheduleDots();
}
