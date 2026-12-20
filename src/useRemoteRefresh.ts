import { useEffect } from 'react';

import { onRemoteChange } from './db/db';

/** Re-runs `reload` when sync brings in changes made on the website. */
export function useRemoteRefresh(reload: () => void) {
  useEffect(() => onRemoteChange(reload), [reload]);
}
