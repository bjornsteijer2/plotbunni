import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useData } from '../../context/DataContext';
import { getExtra } from '@/lib/indexedDb';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';

// The caller flushes its autosave before opening this.
export const VersionHistoryModal = ({ sceneId, sceneName, onClose }) => {
  const { t } = useTranslation();
  const { currentNovelId, updateScene, snapshotScenes } = useData();
  const [versions, setVersions] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getExtra(currentNovelId, 'versions')
      .then((list) => setVersions((list || []).filter((v) => v.sceneId === sceneId).reverse()))
      .catch(() => setError(t('version_history_load_failed')));
  }, [currentNovelId, sceneId, t]);

  const restore = async () => {
    try {
      await snapshotScenes([sceneId], 'restore');
    } catch (err) {
      console.error('Snapshot before restore failed:', err);
      setError(t('version_snapshot_failed_desc'));
      return;
    }
    updateScene({ id: sceneId, content: selected.text }, { typed: false });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('version_history_title', { sceneName })}</DialogTitle>
          <DialogDescription>{t('version_history_description')}</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {versions?.length === 0 && <p className="text-sm text-muted-foreground">{t('version_history_empty')}</p>}
        <ul className="max-h-48 space-y-1 overflow-y-auto">
          {versions?.map((version) => (
            <li key={`${version.at}-${version.reason}`}>
              <Button variant={selected === version ? 'secondary' : 'ghost'} className="w-full justify-between gap-4" onClick={() => setSelected(version)}>
                <span>{t(`version_reason_${version.reason}`)}</span>
                <span className="text-muted-foreground">{new Date(version.at).toLocaleString()}</span>
              </Button>
            </li>
          ))}
        </ul>
        {selected && (
          <>
            <p className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-md border p-3 text-sm">{selected.text}</p>
            <Button onClick={restore}>{t('version_history_restore')}</Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
