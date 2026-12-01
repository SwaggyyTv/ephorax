'use client';
// Barra laterale e contenuto (09 Struttura comune). Sotto admin.breakpoint la barra diventa un menu a scomparsa.
import { t, TID } from '@ephorax/shared';
import { admin } from '@ephorax/tokens';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth, type Profile } from './auth';
import { StorageBanner } from './StorageBanner';
import { icons } from './ui/icons';

/** Voci in alto e, in fondo, Impostazioni (solo admin: il pannello è solo per admin). */
export const NAV = ['calendario', 'operatori', 'cani', 'ferie', 'ore', 'spese', 'report', 'registro'] as const;
type Voce = (typeof NAV)[number] | 'impostazioni';

const hrefOf = (v: Voce) => `/${v}/`;

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${admin.breakpoint - 1}px)`);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

function Item({ v, active, badge, onPick }: { v: Voce; active: boolean; badge?: number; onPick(): void }) {
  return (
    <Link className="nav-item" href={hrefOf(v)} aria-current={active ? 'page' : undefined} onClick={onPick}>
      {icons[v]}
      <span>{t(`admin.nav.${v}`)}</span>
      {badge ? <span className="nav-badge">{badge}</span> : null}
    </Link>
  );
}

export function Shell({ profile, testId, children }: { profile: Profile; testId: string; children: ReactNode }) {
  const { signOut } = useAuth();
  const path = usePathname() ?? '/';
  const narrow = useNarrow();
  const [open, setOpen] = useState(false);
  const isActive = (v: Voce) => path.startsWith(`/${v}`) || (v === 'calendario' && path === '/');
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const showSidebar = !narrow || open;
  return (
    <div className={narrow ? 'shell narrow' : 'shell'}>
      {narrow ? (
        <button className="menu-button" type="button" data-testid={TID.menuButton} aria-label={t('admin.menu')} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {icons.menu}
        </button>
      ) : null}
      {narrow && open ? <button className="scrim" type="button" aria-hidden="true" tabIndex={-1} onClick={close} /> : null}
      {showSidebar ? (
        <nav className="sidebar" data-testid={testId}>
          <div className="sidebar-logo">
            <span className="logo-mark" aria-hidden="true">
              E
            </span>
            {t('common.appName')}
          </div>
          {NAV.map((v) => (
            <Item key={v} v={v} active={isActive(v)} onPick={close} />
          ))}
          <div className="sidebar-spacer" />
          <Item v="impostazioni" active={isActive('impostazioni')} onPick={close} />
          <div className="me">
            <span className="avatar" aria-hidden="true">
              {initials(profile.full_name)}
            </span>
            <span className="me-text">
              <span className="me-name">{profile.full_name}</span>
              <span className="me-role">{t('roles.admin')}</span>
            </span>
          </div>
          <button className="btn btn-secondary logout" type="button" onClick={() => void signOut()}>
            {t('common.logout')}
          </button>
        </nav>
      ) : null}
      <main className="content">
        <StorageBanner />
        {children}
      </main>
    </div>
  );
}

/** Intestazione di una pagina: sottotitolo grigio, titolo 30/700, azioni a destra (09 Contenuto). */
export function PageHead({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div className="page-head-text">
        {subtitle ? <div className="page-subtitle">{subtitle}</div> : null}
        <h1 className="page-title">{title}</h1>
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}
