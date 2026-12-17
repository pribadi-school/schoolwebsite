import crest from './extensions/pribadi-crest.png';
import './theme.css';

const fontFamily = '"Plus Jakarta Sans", system-ui, sans-serif';
const lightColors = {
  primary100: '#eaf3ff',
  primary200: '#bddafa',
  primary500: '#478bdd',
  primary600: '#245fa5',
  primary700: '#1e4e88',
  neutral100: '#f1f4fa',
  neutral150: '#e2e9f4',
  neutral200: '#d5deec',
  neutral600: '#4e6080',
  neutral700: '#354a6e',
  neutral800: '#213758',
  neutral900: '#17294a',
};

export default {
  config: {
    auth: { logo: crest },
    menu: { logo: crest },
    head: { favicon: crest },
    tutorials: false,
    notifications: { releases: false },
    theme: {
      light: { colors: lightColors, fontFamily },
      dark: {
        colors: {
          primary100: '#193253', primary200: '#264c7b', primary500: '#478bdd',
          primary600: '#82baff', primary700: '#b6d6ff',
        },
        fontFamily,
      },
    },
    translations: {
      en: {
        'Auth.form.welcome.title': 'Pribadi School Depok',
        'Auth.form.welcome.subtitle': 'Sign in to the website dashboard.',
        'app.components.LeftMenu.logo.alt': 'Pribadi School Depok crest',
        'app.components.LeftMenu.navbrand.title': 'Pribadi School Depok',
        'app.components.LeftMenu.navbrand.workplace': 'Website dashboard',
      },
    },
  },
  register(app) {
    // Change only the authenticated index. Content Manager, Media Library, and auth keep their native routes.
    app.router.addRoute((routes) => routes.map((route) => route.index ? {
      ...route,
      lazy: () => import('./Overview.jsx').then(({ default: Component }) => ({ Component })),
    } : route));
  },
};
