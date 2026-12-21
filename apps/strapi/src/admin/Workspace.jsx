import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { useAuth } from '@strapi/strapi/admin';
import { useTheme } from 'styled-components';
import {
  ArrowLineLeft, ArrowLineRight, ChartPie, Cog, Cross, EyeStriked, File, Layout, Link as LinkIcon, List, Moon, SignOut, Sun,
} from '@strapi/icons';
import crest from './extensions/pribadi-crest.png';
import logoWhite from './extensions/pribadi-logo-white.png';
import './workspace.css';

const activeClass = ({ isActive }) => `school-nav-item${isActive ? ' is-current' : ''}`;

function ThemeSwitch() {
  const theme = useTheme();
  const dispatch = useDispatch();
  const dark = theme.colorScheme === 'dark';
  const next = dark ? 'light' : 'dark';
  const label = dark ? 'Light mode' : 'Dark mode';
  const Icon = dark ? Sun : Moon;
  return (
    <button className="school-nav-item" type="button" aria-label={label} title={label} onClick={() => {
      localStorage.setItem('STRAPI_THEME', next);
      document.documentElement.dataset.schoolTheme = next;
      dispatch({ type: 'admin/setAppTheme', payload: next });
    }}>
      <Icon aria-hidden="true" /><span className="school-side-text">{label}</span>
    </button>
  );
}

function Sidebar({ user, logout, collapsed, toggleCollapsed, hide, mobileOpen, onNavigate }) {
  const fullName = [user?.firstname, user?.lastname].filter(Boolean).join(' ') || user?.username || 'Staff';
  const initials = fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const roles = user?.roles?.map((role) => role.name).join(', ') || 'Website staff';
  const toggleText = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const ToggleIcon = collapsed ? ArrowLineRight : ArrowLineLeft;
  return (
    <aside className="school-sidebar" id="school-sidebar" data-mobile-open={mobileOpen} aria-label="Pribadi staff navigation">
      <Link to="/" className="school-brand" aria-label="Pribadi School Depok dashboard" onClick={onNavigate}>
        <img className="school-logo" src={logoWhite} alt="" />
        <img className="school-logo-crest" src={crest} alt="" width="44" height="44" />
      </Link>
      <p className="school-system-name school-side-text">School Website<br />Management System</p>
      <NavLink className="school-account" to="/me" aria-label="My profile" title="My profile" onClick={onNavigate}>
        <span className="school-avatar" aria-hidden="true">{initials}</span>
        <span className="school-side-text"><strong>{fullName}</strong><small>{roles}</small></span>
      </NavLink>
      <nav aria-label="Dashboard" className="school-navigation">
        <NavLink className={activeClass} to="/" end aria-label="Contents" title="Contents" onClick={onNavigate}>
          <Layout aria-hidden="true" /><span className="school-side-text">Contents</span>
        </NavLink>
        <NavLink className={activeClass} to="/pages" aria-label="Pages" title="Pages" onClick={onNavigate}>
          <File aria-hidden="true" /><span className="school-side-text">Pages</span>
        </NavLink>
        <NavLink className={activeClass} to="/analytics" aria-label="Analytics" title="Analytics" onClick={onNavigate}>
          <ChartPie aria-hidden="true" /><span className="school-side-text">Analytics</span>
        </NavLink>
        <NavLink className={activeClass} to="/redirections" aria-label="Redirections" title="Redirections" onClick={onNavigate}>
          <LinkIcon aria-hidden="true" /><span className="school-side-text">Redirections</span>
        </NavLink>
      </nav>
      <nav className="school-sidebar-bottom" aria-label="Staff tools">
        <ThemeSwitch />
        <NavLink className={activeClass} to="/settings" aria-label="Settings" title="Settings" onClick={onNavigate}>
          <Cog aria-hidden="true" /><span className="school-side-text">Settings</span>
        </NavLink>
        <button className="school-nav-item school-collapse" type="button" aria-controls="school-sidebar" aria-label={toggleText} title={toggleText} onClick={toggleCollapsed}>
          <ToggleIcon aria-hidden="true" /><span className="school-side-text">{toggleText}</span>
        </button>
        <button className="school-nav-item school-hide" type="button" aria-controls="school-sidebar" aria-label="Hide sidebar" title="Hide sidebar" onClick={hide}>
          <EyeStriked aria-hidden="true" /><span className="school-side-text">Hide sidebar</span>
        </button>
        <button className="school-nav-item" type="button" aria-label="Log out" title="Log out" onClick={() => logout()}>
          <SignOut aria-hidden="true" /><span className="school-side-text">Log out</span>
        </button>
      </nav>
    </aside>
  );
}

export default function Workspace() {
  const user = useAuth('SchoolWorkspaceUser', (state) => state.user);
  const logout = useAuth('SchoolWorkspaceLogout', (state) => state.logout);
  const { pathname } = useLocation();
  const theme = useTheme();
  const [collapsed, setCollapsed] = useState(() => matchMedia('(min-width: 661px) and (max-width: 1050px)').matches);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hidden, setHidden] = useState(() => localStorage.getItem('school-sidebar-hidden') === 'true');
  const toggleHidden = (value) => {
    localStorage.setItem('school-sidebar-hidden', String(value));
    setHidden(value);
  };
  const mobileButton = useRef(null);
  const closeMenu = () => setMobileOpen(false);
  const MenuIcon = mobileOpen ? Cross : List;

  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return undefined;
    function handleKey(event) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      setMobileOpen(false);
      mobileButton.current?.focus();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen]);

  return (
    <div className="school-workspace" data-collapsed={collapsed} data-hidden={hidden} data-school-theme={theme.colorScheme === 'dark' ? 'dark' : 'light'}>
      <div className="school-mobile-top">
        <button ref={mobileButton} type="button" aria-label={mobileOpen ? 'Close menu' : 'Open menu'} aria-controls="school-sidebar" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}><MenuIcon aria-hidden="true" /></button>
        <Link to="/" onClick={closeMenu}><img src={crest} alt="" width="23" height="23" />Pribadi School Depok</Link>
      </div>
      {hidden && <button type="button" className="school-show" aria-controls="school-sidebar" aria-label="Show sidebar" title="Show sidebar" onClick={() => toggleHidden(false)}><List aria-hidden="true" /></button>}
      <Sidebar user={user} logout={logout} hide={() => toggleHidden(true)} collapsed={collapsed} toggleCollapsed={() => setCollapsed((previous) => !previous)} mobileOpen={mobileOpen} onNavigate={closeMenu} />
      <div className={['/', '/pages', '/contents', '/analytics', '/redirections'].includes(pathname) ? 'school-workspace-content' : 'school-workspace-content school-native-page'}>
        <Outlet />
      </div>
    </div>
  );
}
