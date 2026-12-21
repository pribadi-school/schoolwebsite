import crest from './extensions/pribadi-crest.png';
import mountLoginPanel from './login';
import './theme.css';

// Light is the default. Applied once, so a later choice from the theme switch is kept.
if (!localStorage.getItem('school-theme-default')) {
  localStorage.setItem('STRAPI_THEME', 'light');
  localStorage.setItem('school-theme-default', 'light');
}

const fontFamily = '"Plus Jakarta Sans", system-ui, sans-serif';
const shape = {
  fontFamily,
  fontWeights: { regular: 500, semiBold: 600, bold: 750 },
  borderRadius: '9px',
};
const lightColors = {
  primary100: '#eaf3ff',
  primary200: '#bddafa',
  primary500: '#2e5cab',
  primary600: '#1b4792',
  primary700: '#15397a',
  buttonPrimary500: '#2e5cab',
  buttonPrimary600: '#1b4792',
  neutral100: '#eef3fa',
  neutral150: '#e2e9f4',
  neutral200: '#d5deec',
  neutral600: '#4e6080',
  neutral700: '#354a6e',
  neutral800: '#213758',
  neutral900: '#17294a',
};

let adminRouter;

// Browser tab: always show the school's name and red emblem, whatever Strapi sets.
const tabTitle = 'School Website Admin';
function brandTab() {
  if (document.title !== tabTitle) document.title = tabTitle;
  let icons = [...document.querySelectorAll('link[rel~="icon"]')];
  if (!icons.length) {
    const link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
    icons = [link];
  }
  for (const icon of icons) {
    if (icon.getAttribute('href') !== crest) icon.setAttribute('href', crest);
    if (icon.getAttribute('type') !== 'image/png') icon.setAttribute('type', 'image/png');
  }
}
brandTab();
new MutationObserver(brandTab).observe(document.head, { subtree: true, childList: true, characterData: true, attributes: true });

// Strapi downloads each page's code on first visit. Fetch the settings pages ahead of time so switching is instant.
let warmed = false;
function preloadPages(routes) {
  if (warmed) return;
  warmed = true;
  const loaders = [];
  const collect = (list, included) => list?.forEach((route) => {
    const wanted = included || /^\/?(settings|me)(\/|$)/.test(route.path || '');
    if (wanted && typeof route.lazy === 'function') loaders.push(route.lazy);
    collect(route.children, wanted);
  });
  collect(routes, false);
  // A failed preload is harmless: Strapi loads that page normally when it is opened.
  setTimeout(() => loaders.forEach((load) => Promise.resolve().then(load).catch(() => {})), 600);
}

export default {
  config: {
    auth: { logo: crest },
    menu: { logo: crest },
    head: { favicon: crest },
    tutorials: false,
    notifications: { releases: false },
    theme: {
      light: {
        ...shape,
        colors: lightColors,
        shadows: { tableShadow: '0 8px 24px #192f530d', popupShadow: '0 10px 28px #192f5324' },
      },
      dark: {
        ...shape,
        colors: {
          primary100: '#193253', primary200: '#264c7b', primary500: '#478bdd',
          primary600: '#82baff', primary700: '#b6d6ff',
          neutral0: '#1c2b40', neutral100: '#132035', neutral150: '#263954', neutral200: '#314660',
        },
      },
    },
    translations: {
      en: {
        'Auth.form.welcome.title': 'Staff sign-in',
        'Auth.form.welcome.subtitle': 'Sign in with your school email to manage the website.',
        'app.components.LeftMenu.logo.alt': 'Pribadi School Depok crest',
        'app.components.LeftMenu.navbrand.title': 'Pribadi School Depok',
        'app.components.LeftMenu.navbrand.workplace': 'School Website Management System',
      },
    },
  },
  register(app) {
    adminRouter = app.router;
    mountLoginPanel();
  },
  bootstrap() {
    // Wait for native plugins to register their settings routes before grouping the authenticated pages.
    adminRouter.addRoute((routes) => [{
      lazy: () => import('./Workspace.jsx').then(({ default: Component }) => {
        preloadPages(routes);
        return { Component };
      }),
      children: [{
        path: 'redirections',
        lazy: () => import('./Redirections.jsx').then(({ default: Component }) => ({ Component })),
      }, {
        path: 'analytics',
        lazy: () => import('./Analytics.jsx').then(({ default: Component }) => ({ Component })),
      }, {
        path: 'pages',
        lazy: () => import('./Pages.jsx').then(({ default: Component }) => ({ Component })),
      }, {
        path: 'contents',
        lazy: () => import('./Contents.jsx').then(({ default: Component }) => ({ Component })),
      }, ...routes.map((route) => route.index ? {
        ...route,
        lazy: () => import('./Contents.jsx').then(({ default: Component }) => ({ Component })),
      } : route)],
    }]);
  },
};
