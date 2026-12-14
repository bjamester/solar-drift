function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Nem található a bemutatóoldal eleme: ${selector}`);
  return element;
}

const tabList = requiredElement<HTMLElement>('.guide-tabs');
const tabs = Array.from(tabList.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
const panels = tabs.map((tab) => {
  const panelId = tab.getAttribute('aria-controls');
  const panel = panelId && document.getElementById(panelId);
  if (!panel) throw new Error('Nem található az útmutató füléhez tartozó tartalom.');
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', tab.id);
  panel.tabIndex = 0;
  return panel;
});

function selectTab(index: number): void {
  tabs.forEach((tab, tabIndex) => {
    const selected = tabIndex === index;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    panels[tabIndex].hidden = !selected;
  });
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(index));
  tab.addEventListener('keydown', (event) => {
    let nextIndex: number;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;
    event.preventDefault();
    selectTab(nextIndex);
    tabs[nextIndex].focus();
  });
});
selectTab(0);
tabList.hidden = false;

const gallery = requiredElement<HTMLElement>('#gallery');
const galleryControls = requiredElement<HTMLElement>('.gallery-controls');
const previous = requiredElement<HTMLButtonElement>('[data-gallery-direction="-1"]');
const next = requiredElement<HTMLButtonElement>('[data-gallery-direction="1"]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function galleryPositions(): number[] {
  const galleryLeft = gallery.getBoundingClientRect().left + gallery.clientLeft;
  const maxScroll = gallery.scrollWidth - gallery.clientWidth;
  return Array.from(gallery.querySelectorAll<HTMLElement>('figure'), (figure) =>
    Math.min(maxScroll, gallery.scrollLeft + figure.getBoundingClientRect().left - galleryLeft),
  );
}

function updateGalleryControls(): void {
  const positions = galleryPositions();
  const maxScroll = gallery.scrollWidth - gallery.clientWidth;
  previous.disabled = gallery.scrollLeft <= (positions[0] ?? 0) + 1;
  next.disabled = gallery.scrollLeft >= maxScroll - 1;
}

function moveGallery(direction: -1 | 1): void {
  const positions = galleryPositions();
  const targets = direction === 1 ? positions : positions.reverse();
  const target = targets.find((position) => direction * (position - gallery.scrollLeft) > 1);
  if (target !== undefined) gallery.scrollTo({ left: target, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
}

previous.addEventListener('click', () => moveGallery(-1));
next.addEventListener('click', () => moveGallery(1));
gallery.addEventListener('scroll', updateGalleryControls, { passive: true });
window.addEventListener('resize', updateGalleryControls);
updateGalleryControls();
galleryControls.hidden = false;
