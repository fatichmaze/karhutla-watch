'use client';

import { useEffect, useState } from 'react';
import { fetchJson } from '@/lib/api-client';

// Hook sederhana: memuat JSON dari `url` (null = jangan muat).
// `loading` diturunkan dari perbandingan url, sehingga tidak ada setState sinkron di effect.
export function useFetch(url) {
  const [state, setState] = useState({ url: null, body: null, error: null });

  useEffect(() => {
    if (!url) return undefined;
    let cancelled = false;

    fetchJson(url)
      .then((body) => {
        if (!cancelled) setState({ url, body, error: null });
      })
      .catch((error) => {
        if (!cancelled) setState({ url, body: null, error });
      });

    return () => {
      cancelled = true;
    };
  }, [url]);

  const settled = state.url === url;

  return {
    data: settled ? state.body : null,
    error: settled ? state.error : null,
    loading: Boolean(url) && !settled,
  };
}
