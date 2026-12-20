import { readRecoveryURL, RECOVERY_PATH } from './lib/recoveryFlow.js';
import { MUSIC_TRIAL } from './features/musicTrial/trial.js';
const incoming = readRecoveryURL(window.location.href);
const failed = () => {
  const root = document.getElementById('root');
  root.textContent = 'Pagina non disponibile. Ricarica la pagina oppure torna al login. ';
  const link = document.createElement('a'); link.href = '/#/login'; link.textContent = 'Torna ad Accedi'; root.append(link);
};
if (incoming.active) {
  // Tokens remain only in memory; do not import the normal app/analytics on recovery pages.
  try {
    window.history.replaceState(null, '', RECOVERY_PATH);
    const meta = document.createElement('meta'); meta.name = 'referrer'; meta.content = 'no-referrer'; document.head.append(meta);
    document.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex, nofollow');
    if (MUSIC_TRIAL) {
      delete incoming.tokens;
      const root = document.getElementById('root');
      root.textContent = 'Il recupero della password è in pausa durante la prova gratuita. ';
      const home = document.createElement('a');
      home.href = '/';
      home.style.color = '#a6e9ff';
      home.textContent = 'Torna a LoveMatch360';
      root.append(home);
    } else {
      import('./pages/RecoveryPage.jsx').then(m => m.mountRecovery(incoming)).catch(failed);
    }
  } catch { failed(); }
} else {
  import('./application.jsx').catch(failed);
}
