import { useState } from 'react';
import { Button, Notice } from './ui';
import { api, errorMessage } from '../lib/api';
import { copyContent } from '../lib/clipboard';

export function AccessLink() {
  const [link, setLink] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function reveal() {
    setLoading(true);
    setError('');
    try {
      setLink((await api<{ link: string }>('/api/access/link')).link);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    setError('');
    try {
      await copyContent(link);
      setStatus('Enlace copiado.');
    } catch {
      setError('No se pudo copiar. Selecciona el enlace y cópialo a mano.');
    }
  }

  return (
    <section className="account-region" data-i18n-skip>
      <div className="account-preference-row">
        <span>Enlace de acceso</span>
        {link ? (
          <span style={{ display: 'flex', gap: 8 }}>
            <Button variant="secondary" onClick={() => void copy()}>
              Copiar enlace
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setLink('');
                setStatus('');
              }}
            >
              Ocultar
            </Button>
          </span>
        ) : (
          <Button variant="secondary" disabled={loading} onClick={() => void reveal()}>
            {loading ? 'Cargando…' : 'Mostrar enlace'}
          </Button>
        )}
      </div>
      <p className="field-hint">
        Quien abra este enlace entra en tu oficina con acceso completo: tus chats, tu memoria, tus
        cuentas conectadas y tu Bóveda. Compártelo solo por un canal privado. Para retirar el
        acceso, cambia el token del servidor.
      </p>
      {link && (
        <input
          className="field-hint"
          readOnly
          value={link}
          aria-label="Enlace de acceso"
          onFocus={(event) => event.currentTarget.select()}
          style={{ width: '100%', fontFamily: 'monospace', marginTop: 8 }}
        />
      )}
      {status && (
        <p className="field-hint" role="status">
          {status}
        </p>
      )}
      {error && <Notice>{error}</Notice>}
    </section>
  );
}
