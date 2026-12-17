import logo from './extensions/pribadi-logo-white.png';
import './login.css';

// The panel stays in the page and login.css shows it only while a sign-in form is on screen.
export default function mountLoginPanel() {
  document.documentElement.dataset.schoolTheme = localStorage.getItem('STRAPI_THEME') === 'dark' ? 'dark' : 'light';
  if (document.querySelector('.school-login-panel')) return;
  const panel = document.createElement('aside');
  panel.className = 'school-login-panel';
  panel.setAttribute('aria-hidden', 'true');
  panel.innerHTML = `
    <img class="school-login-logo" alt="" />
    <div class="school-login-copy">
      <p class="school-login-title">School Website Management System</p>
      <p class="school-login-tagline">We Don’t Just Teach, We Inspire!</p>
    </div>`;
  panel.querySelector('img').src = logo;
  document.body.appendChild(panel);
}
