import { useEffect, useRef } from 'react';

import { supabase } from './supabase';

type Watch = {
  table: string;
  /** Postgres Changes filter, e.g. `id=eq.123` or `customer_id=eq.<uid>`. */
  filter?: string;
};

/**
 * Supabase Realtime: calls `onChange` whenever a watched row is inserted or updated,
 * so the screen can reload. Row Level Security still applies: users only get rows
 * they may read. Pass `null` to watch nothing (e.g. before the id is known).
 */
export function useLiveReload(watches: Watch[] | null, onChange: () => void): void {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  // A stable key, so the channel is only recreated when what we watch changes.
  const key = watches ? watches.map((w) => `${w.table}:${w.filter ?? '*'}`).join('|') : null;

  useEffect(() => {
    if (!key) return;
    const channel = supabase.channel(`live:${key}:${Math.random().toString(36).slice(2)}`);
    for (const part of key.split('|')) {
      const [table, ...rest] = part.split(':');
      const filter = rest.join(':');
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, ...(filter !== '*' ? { filter } : {}) },
        () => onChangeRef.current(),
      );
    }
    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [key]);
}
