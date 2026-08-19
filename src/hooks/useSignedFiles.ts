import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export type SignedFile = {
  name: string;
  path: string;
  url: string;
  size: number;
  createdAt: string | null;
};

// Lists files under `prefix` in `bucket` and signs all of them in a single
// batch call, instead of one createSignedUrl() round trip per file.
export function useSignedFiles(bucket: string, prefix: string | null, expiresIn = 3600) {
  const [files, setFiles] = useState<SignedFile[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!prefix) { setFiles([]); setLoading(false); return; }
    setLoading(true);

    const { data: entries } = await supabase.storage
      .from(bucket)
      .list(prefix, { limit: 50, sortBy: { column: 'created_at', order: 'desc' } });

    const list = entries || [];
    if (list.length === 0) { setFiles([]); setLoading(false); return; }

    const paths = list.map(f => `${prefix}/${f.name}`);
    const { data: signed } = await supabase.storage
      .from(bucket)
      .createSignedUrls(paths, expiresIn);

    const result: SignedFile[] = list
      .map((f, i) => {
        const url = signed?.[i]?.signedUrl;
        if (!url) return null;
        return {
          name: f.name,
          path: paths[i],
          url,
          size: (f.metadata as { size?: number })?.size || 0,
          createdAt: f.created_at || null,
        };
      })
      .filter((x): x is SignedFile => x !== null);

    setFiles(result);
    setLoading(false);
  }, [bucket, prefix, expiresIn]);

  useEffect(() => { refresh(); }, [refresh]);

  return { files, loading, refresh };
}
