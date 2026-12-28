import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { getJson } from '../api/client.js';

type Props = {
  title: string;
  description: string;
  endpoint: string;
  dataKey: string;
  emptyMessage: string;
  renderItem: (item: Record<string, unknown>) => ReactNode;
};

type LoadState =
  | { status: 'loading' }
  | { status: 'success'; items: Record<string, unknown>[] }
  | { status: 'error'; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function CapabilityCard({ title, description, endpoint, dataKey, emptyMessage, renderItem }: Props) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });

    getJson<Record<string, unknown>>(endpoint)
      .then((response) => {
        const items = response[dataKey];
        if (!Array.isArray(items) || !items.every(isRecord)) {
          throw new Error('Invalid response data');
        }
        if (active) setState({ status: 'success', items });
      })
      .catch((error: unknown) => {
        if (active) {
          const detail = error instanceof Error ? error.message : 'Please try again.';
          setState({ status: 'error', message: `Unable to load ${title.toLowerCase()}: ${detail}` });
        }
      });

    return () => {
      active = false;
    };
  }, [dataKey, endpoint, title]);

  return (
    <section className="card h-100">
      <div className="card-body">
        <h2 className="h4">{title}</h2>
        <p>{description}</p>
        {state.status === 'loading' && <p role="status">Loading {title.toLowerCase()}...</p>}
        {state.status === 'error' && <p role="alert">{state.message}</p>}
        {state.status === 'success' && state.items.length === 0 && <p>{emptyMessage}</p>}
        {state.status === 'success' && state.items.length > 0 && (
          <ul className="list-group">
            {state.items.map((item, index) => <li className="list-group-item" key={String(item._id ?? index)}>{renderItem(item)}</li>)}
          </ul>
        )}
      </div>
    </section>
  );
}
