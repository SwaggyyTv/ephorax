// Errore di caricamento con Riprova (09 Struttura comune). T-10.
import { t } from '@ephorax/shared';

export function LoadError({ onRetry }: { onRetry(): void }) {
  return (
    <div className="load-error" role="alert">
      {t('common.loadError')}
      <button className="btn btn-link" type="button" onClick={onRetry}>
        {t('common.retry')}
      </button>
    </div>
  );
}
