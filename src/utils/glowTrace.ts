const GLOW_TARGET_SELECTOR = [
  'button:not([data-no-glow])',
  '[role="button"]:not([data-no-glow])',
  'a[class*="rounded"][class*="bg-"]:not([data-no-glow])',
].join(',');

const SVG_NS = 'http://www.w3.org/2000/svg';
const resizeObservers = new WeakMap<HTMLElement, ResizeObserver>();

function radiusInPixels(value: string, basis: number): number {
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed)) return 0;
  return value.trim().endsWith('%') ? (parsed / 100) * basis : parsed;
}

function updateGlowGeometry(element: HTMLElement, svg: SVGSVGElement): void {
  const bounds = element.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;

  const styles = window.getComputedStyle(element);
  const offset = Number.parseFloat(styles.getPropertyValue('--container-offset')) || 24;
  const outerWidth = bounds.width + offset;
  const outerHeight = bounds.height + offset;
  const insetX = (offset / 2 / outerWidth) * 100;
  const insetY = (offset / 2 / outerHeight) * 100;
  const rectWidth = 100 - insetX * 2;
  const rectHeight = 100 - insetY * 2;
  const radiusX = radiusInPixels(styles.borderTopLeftRadius, bounds.width);
  const radiusY = radiusInPixels(styles.borderTopLeftRadius, bounds.height);
  const cornerRadius = Math.min(radiusX, radiusY, bounds.width / 2, bounds.height / 2);

  svg.querySelectorAll('rect').forEach((rect) => {
    rect.setAttribute('x', insetX.toFixed(3));
    rect.setAttribute('y', insetY.toFixed(3));
    rect.setAttribute('width', rectWidth.toFixed(3));
    rect.setAttribute('height', rectHeight.toFixed(3));
    rect.setAttribute('rx', ((cornerRadius / outerWidth) * 100).toFixed(3));
    rect.setAttribute('ry', ((cornerRadius / outerHeight) * 100).toFixed(3));
  });
}

function removeGlowTrace(element: HTMLElement): void {
  resizeObservers.get(element)?.disconnect();
  resizeObservers.delete(element);
  element.querySelector(':scope > .aec-glow-trace-container')?.remove();
  element.classList.remove('aec-glow-trace');
}

function enhanceGlowTrace(element: HTMLElement): void {
  if (element.hasAttribute('data-no-glow')) {
    removeGlowTrace(element);
    return;
  }

  if (element.querySelector(':scope > .aec-glow-trace-container')) {
    element.classList.add('aec-glow-trace');
    return;
  }

  element.classList.add('aec-glow-trace');

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('aec-glow-trace-container');

  const blur = document.createElementNS(SVG_NS, 'rect');
  blur.setAttribute('pathLength', '100');
  blur.setAttribute('stroke-linecap', 'round');
  blur.classList.add('aec-glow-trace-blur');

  const line = document.createElementNS(SVG_NS, 'rect');
  line.setAttribute('pathLength', '100');
  line.setAttribute('stroke-linecap', 'round');
  line.classList.add('aec-glow-trace-line');

  svg.append(blur, line);
  element.append(svg);
  updateGlowGeometry(element, svg);

  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => updateGlowGeometry(element, svg));
    observer.observe(element);
    resizeObservers.set(element, observer);
  }
}

function scanGlowTargets(root: ParentNode): void {
  if (root instanceof HTMLElement && root.matches(GLOW_TARGET_SELECTOR)) {
    enhanceGlowTrace(root);
  }
  root.querySelectorAll<HTMLElement>(GLOW_TARGET_SELECTOR).forEach(enhanceGlowTrace);
}

function removeGlowTargets(root: Node): void {
  if (!(root instanceof HTMLElement)) return;
  if (root.matches('.aec-glow-trace')) removeGlowTrace(root);
  root.querySelectorAll<HTMLElement>('.aec-glow-trace').forEach(removeGlowTrace);
}

function installGlowTraceButtons(): void {
  scanGlowTargets(document);

  const observer = new MutationObserver((records) => {
    records.forEach((record) => {
      if (record.type === 'childList') {
        record.removedNodes.forEach(removeGlowTargets);
        record.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement) scanGlowTargets(node);
        });
      } else if (record.target instanceof HTMLElement) {
        if (record.target.matches(GLOW_TARGET_SELECTOR)) {
          enhanceGlowTrace(record.target);
        } else {
          removeGlowTrace(record.target);
        }
      }
    });
  });

  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class', 'role', 'data-no-glow'],
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installGlowTraceButtons, { once: true });
  } else {
    installGlowTraceButtons();
  }
}
