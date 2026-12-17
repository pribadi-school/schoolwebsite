'use strict';

function initAccordions() {
  document.querySelectorAll('.elementor-accordion').forEach((accordion) => {
    const tabs = [...accordion.querySelectorAll('.elementor-tab-title')];
    const activate = (selected) => {
      for (const tab of tabs) {
        const panel = document.getElementById(tab.getAttribute('aria-controls'));
        const open = selected === tab && tab.getAttribute('aria-expanded') !== 'true';
        tab.classList.toggle('elementor-active', open);
        tab.setAttribute('aria-expanded', String(open));
        tab.setAttribute('aria-selected', String(open));
        if (panel) {
          panel.classList.toggle('elementor-active', open);
          panel.hidden = !open;
        }
      }
    };
    tabs.forEach((tab, index) => {
      tab.tabIndex = 0;
      tab.setAttribute('aria-expanded', 'false');
      tab.addEventListener('click', (event) => {
        event.preventDefault();
        activate(tab);
      });
      tab.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          activate(tab);
        }
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          const direction = event.key === 'ArrowUp' ? -1 : 1;
          tabs[(index + direction + tabs.length) % tabs.length].focus();
        }
      });
    });
    if (tabs.length) activate(tabs[0]);
  });
}

function initMenus() {
  document.querySelectorAll('.elementor-nav-menu--main .menu-item-has-children').forEach((item) => {
    const toggle = item.querySelector(':scope > a');
    const submenu = item.querySelector(':scope > ul');
    if (!toggle || !submenu) return;
    toggle.setAttribute('aria-haspopup', 'true');
    toggle.setAttribute('aria-expanded', 'false');
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      item.classList.toggle('site-menu-open', open);
    };
    item.addEventListener('pointerenter', () => setOpen(true));
    item.addEventListener('pointerleave', () => {
      if (!item.contains(document.activeElement)) setOpen(false);
    });
    item.addEventListener('focusout', (event) => {
      if (!item.contains(event.relatedTarget)) setOpen(false);
    });
    toggle.addEventListener('click', (event) => {
      event.preventDefault();
      setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    });
    item.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        toggle.focus();
      }
      if (event.key === 'ArrowDown' && event.target === toggle) {
        event.preventDefault();
        setOpen(true);
        submenu.querySelector('a')?.focus();
      }
    });
  });
}

function initGalleries() {
  const dialog = document.createElement('dialog');
  dialog.className = 'site-lightbox';
  dialog.innerHTML = '<button type="button" aria-label="Close">×</button><img alt="">';
  document.body.append(dialog);
  const image = dialog.querySelector('img');
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.onclick = (event) => {
    if (event.target === dialog) dialog.close();
  };
  dialog.addEventListener('close', () => image.removeAttribute('src'));
  document.querySelectorAll('.e-gallery-image[data-thumbnail]').forEach((thumbnail) => {
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.src = thumbnail.dataset.thumbnail;
    img.alt = thumbnail.getAttribute('aria-label') || thumbnail.closest('a')?.getAttribute('data-elementor-lightbox-title') || '';
    thumbnail.replaceChildren(img);
  });
  document.querySelectorAll('a[data-elementor-open-lightbox="yes"], .e-gallery-item[href], .elementor-image-carousel-wrapper a[href]').forEach((link) => {
    if (!/\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#]|$)/i.test(link.pathname)) return;
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      image.src = link.href;
      image.alt = link.getAttribute('data-elementor-lightbox-title') || link.querySelector('img')?.alt || '';
      dialog.showModal();
    });
  });
}

function initCarousels() {
  document.querySelectorAll('.elementor-widget-media-carousel').forEach((widget) => {
    const track = widget.querySelector('.swiper-wrapper');
    if (!track?.children.length) return;
    widget.classList.add('site-carousel');
    track.tabIndex = 0;
    track.setAttribute('aria-label', 'Photo carousel');
    for (const [selector, direction] of [['prev', -1], ['next', 1]]) {
      const control = widget.querySelector(`.elementor-swiper-button-${selector}`);
      if (!control) continue;
      const scroll = () => {
        const step = track.firstElementChild.getBoundingClientRect().width;
        const end = track.scrollWidth - track.clientWidth;
        const target = track.scrollLeft + direction * step;
        track.scrollTo({ left: target < -1 ? end : target > end + 1 ? 0 : target, behavior: 'smooth' });
      };
      control.tabIndex = 0;
      control.setAttribute('role', 'button');
      control.addEventListener('click', scroll);
      control.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          scroll();
        }
      });
    }
  });
}

function initVideos() {
  document.querySelectorAll('.elementor-widget-video').forEach((widget) => {
    const settings = JSON.parse(widget.dataset.settings || '{}');
    const supplied = settings.youtube_url || settings.vimeo_url;
    if (!supplied) return;
    const source = new URL(supplied, location.origin);
    const shortYouTube = source.hostname === 'youtu.be';
    const youtube = shortYouTube || /(^|\.)youtube\.com$/.test(source.hostname);
    const vimeo = /(^|\.)vimeo\.com$/.test(source.hostname);
    const id = youtube ? (source.searchParams.get('v') || source.pathname.split('/').pop()) : source.pathname.split('/').pop();
    if ((!youtube && !vimeo) || !/^[\w-]+$/.test(id)) return;
    const embed = youtube ? `https://www.youtube-nocookie.com/embed/${id}` : `https://player.vimeo.com/video/${id}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'site-video-play';
    button.setAttribute('aria-label', 'Play video');
    button.textContent = '▶';
    const container = widget.querySelector('.elementor-wrapper') || widget;
    container.append(button);
    button.onclick = () => {
      const frame = document.createElement('iframe');
      frame.title = 'Video';
      frame.src = `${embed}?autoplay=1`;
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      container.replaceChildren(frame);
    };
  });
}

initAccordions();
initMenus();
initCarousels();
initGalleries();
initVideos();

document.querySelectorAll('.e-con.e-parent').forEach((element) => element.classList.add('e-lazyloaded'));
document.querySelectorAll('[data-calendly]').forEach((link) => {
  link.addEventListener('click', (event) => {
    if (!window.Calendly || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    window.Calendly.initPopupWidget({ url: link.href });
  });
});
const topLink = document.querySelector('#scroll-top');
if (topLink) {
  topLink.href = '#top';
  const visibility = () => { topLink.style.display = window.scrollY > 260 ? 'block' : 'none'; };
  window.addEventListener('scroll', visibility, { passive: true });
  visibility();
}
