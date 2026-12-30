import { useEffect } from 'react';
import { Header } from './components/Shell.tsx';
import { Appointments, Book, Home } from './pages/Clinic.tsx';
import { ClaimDetail, Claims, Insurance } from './pages/Insurance.tsx';
import { Landing, Login } from './pages/Public.tsx';
import { Qa } from './pages/Qa.tsx';
import { qaMessages } from './qa-i18n.ts';
import { QA_TID } from './qa-testids.ts';
import { Providers, useApp } from './state.tsx';

function Router() {
  const { route, user, go, t } = useApp();
  const isPublic = route === '/' || route === '/login' || route === '/qa';

  useEffect(() => {
    if (!user && !isPublic) go('/login');
    if (user && route === '/login') go('/home');
  }, [user, isPublic, route, go]);

  if (route === '/qa') return <Qa />;
  if (!user) return route === '/login' ? <Login /> : <Landing />;
  if (route === '/' || route === '/home') return <Home />;
  if (route === '/book') return <Book />;
  if (route === '/appointments') return <Appointments />;
  if (route === '/insurance') return <Insurance />;
  if (route === '/claims') return <Claims />;
  const claim = route.match(/^\/claims\/(\d+)$/);
  if (claim) return <ClaimDetail id={Number(claim[1])} />;
  return <p className="muted">{t('err.NOT_FOUND')}</p>;
}

function Footer() {
  const { t, lang } = useApp();
  return (
    <footer className="footer">
      {t('footer.note')}{' '}
      <a href="#/qa" data-testid={QA_TID.link}>
        {qaMessages[lang].link}
      </a>
    </footer>
  );
}

export function App() {
  return (
    <Providers>
      <div className="app">
        <Header />
        <main>
          <Router />
        </main>
        <Footer />
      </div>
    </Providers>
  );
}
