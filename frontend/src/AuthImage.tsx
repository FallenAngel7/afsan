import { useEffect, useState } from 'react';
import { useAccount } from './account';

export default function AuthImage({ src, alt = '', className }: {
  src?: string | null; alt?: string; className?: string;
}) {
  const token = useAccount(state => state.token);
  const [blob, setBlob] = useState<string>();

  useEffect(() => {
    if (!src || !token) {
      setBlob(undefined);
      return;
    }
    if (!src.startsWith('/api/')) {
      setBlob(src);
      return;
    }
    const controller = new AbortController();
    let objectUrl: string | undefined;
    const start = window.setTimeout(() => {
      void fetch(src, { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal })
        .then(response => response.ok ? response.blob() : null)
        .then(data => {
          if (!data || controller.signal.aborted) return;
          objectUrl = URL.createObjectURL(data);
          setBlob(objectUrl);
        }).catch(() => {});
    }, 0);
    return () => {
      window.clearTimeout(start);
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, token]);

  if (!blob) return null;
  return <img className={className} src={blob} alt={alt}/>;
}
