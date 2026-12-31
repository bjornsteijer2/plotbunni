import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useData } from '../../context/DataContext';
import { findMatches, replaceMatches } from '@/lib/findReplace';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';

// shortcut: only this many matches are listed and replaced at a time, add a virtual list if that gets tedious.
const SHOWN = 500;

const Check = ({ id, label, checked, onChange }) => (
  <div className="flex items-center gap-2">
    <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
    <Label htmlFor={id}>{label}</Label>
  </div>
);

// The caller flushes the autosaves before opening this.
export const FindReplaceModal = ({ onClose }) => {
  const { t } = useTranslation();
  const { actOrder, acts, chapters, scenes, concepts, synopsis, updateScene, updateConcept, updateNovelDetails, snapshotScenes } = useData();
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [options, setOptions] = useState({ matchCase: false, wholeWord: false, synopses: false, concepts: false });
  const [excluded, setExcluded] = useState(() => new Set());
  const [message, setMessage] = useState('');
  const set = (key) => (value) => setOptions((prev) => ({ ...prev, [key]: value }));

  // Every searchable text, in reading order, with how to write it back.
  const fields = useMemo(() => {
    const list = [];
    const ordered = actOrder.flatMap((actId) => (acts[actId]?.chapterOrder || [])
      .flatMap((chapterId) => chapters[chapterId]?.sceneOrder || [])).map((id) => scenes[id]).filter(Boolean);
    const sceneName = (scene) => scene.name || t('ai_novel_writer_unnamed_scene');
    ordered.forEach((s) => list.push({ id: `content:${s.id}`, content: s.content, label: sceneName(s), scene: s.id, key: 'content' }));
    if (options.synopses) {
      list.push({ id: 'novel', content: synopsis, label: t('find_replace_novel_synopsis'), novel: true });
      ordered.forEach((s) => list.push({ id: `synopsis:${s.id}`, content: s.synopsis, label: t('find_replace_synopsis_of', { name: sceneName(s) }), scene: s.id, key: 'synopsis' }));
    }
    if (options.concepts) {
      concepts.forEach((c) => {
        list.push({ id: `name:${c.id}`, content: c.name, label: t('find_replace_concept_name', { name: c.name }), concept: c.id });
        (c.aliases || []).forEach((alias, i) => list.push({ id: `alias:${c.id}:${i}`, content: alias, label: t('find_replace_concept_alias', { name: c.name }), concept: c.id, alias: i }));
      });
    }
    return list;
  }, [actOrder, acts, chapters, scenes, concepts, synopsis, options.synopses, options.concepts, t]);

  const matches = useMemo(() => findMatches(fields, query, options), [fields, query, options]);
  const byId = useMemo(() => new Map(fields.map((f) => [f.id, f])), [fields]);
  const keyOf = (m) => `${m.sceneId}:${m.start}`;
  const shown = matches.slice(0, SHOWN);
  const selected = shown.filter((m) => !excluded.has(keyOf(m)));

  const toggle = (key) => setExcluded((prev) => {
    const next = new Set(prev);
    if (!next.delete(key)) next.add(key);
    return next;
  });

  const replace = async () => {
    const changes = new Map();
    selected.forEach((m) => changes.set(m.sceneId, [...(changes.get(m.sceneId) || []), m]));
    const changed = [...changes].map(([id, list]) => ({ ...byId.get(id), value: replaceMatches(byId.get(id).content, list, replacement) }));
    try {
      await snapshotScenes(changed.filter((f) => f.key === 'content').map((f) => f.scene), 'replace-all');
    } catch (err) {
      console.error('Snapshot before replace failed:', err);
      setMessage(t('version_snapshot_failed_desc'));
      return;
    }
    const sceneUpdates = {};
    const conceptUpdates = {};
    let replaced = 0;
    changed.forEach((f) => {
      if (!f.scene && !f.novel && !f.value.trim()) return; // a name or alias is never emptied
      replaced += changes.get(f.id).length;
      if (f.scene) sceneUpdates[f.scene] = { ...sceneUpdates[f.scene], id: f.scene, [f.key]: f.value };
      else if (f.novel) updateNovelDetails({ synopsis: f.value });
      else {
        const concept = concepts.find((c) => c.id === f.concept);
        const update = conceptUpdates[f.concept] || { id: concept.id, name: concept.name, aliases: [...(concept.aliases || [])] };
        if (f.alias === undefined) update.name = f.value;
        else update.aliases[f.alias] = f.value;
        conceptUpdates[f.concept] = update;
      }
    });
    Object.values(conceptUpdates).forEach(updateConcept);
    Object.values(sceneUpdates).forEach((update) => updateScene(update, { typed: false }));
    // Cleared, so a second press cannot replace what was left unticked.
    setQuery('');
    setExcluded(new Set());
    setMessage(t('find_replace_done', { count: replaced }));
  };

  const change = (setter) => (e) => {
    setter(e.target.value);
    setExcluded(new Set());
    setMessage('');
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col">
        <DialogHeader>
          <DialogTitle>{t('find_replace_title')}</DialogTitle>
          <DialogDescription>{t('find_replace_description')}</DialogDescription>
        </DialogHeader>
        <Label htmlFor="find-text">{t('find_replace_find_label')}</Label>
        <Input id="find-text" value={query} onChange={change(setQuery)} autoFocus />
        <Label htmlFor="replace-text">{t('find_replace_replace_label')}</Label>
        <Input id="replace-text" value={replacement} onChange={(e) => setReplacement(e.target.value)} />
        <div className="flex flex-wrap gap-4">
          <Check id="find-case" label={t('find_replace_match_case')} checked={options.matchCase} onChange={set('matchCase')} />
          <Check id="find-word" label={t('find_replace_whole_word')} checked={options.wholeWord} onChange={set('wholeWord')} />
          <Check id="find-synopses" label={t('find_replace_synopses')} checked={options.synopses} onChange={set('synopses')} />
          <Check id="find-concepts" label={t('find_replace_concepts')} checked={options.concepts} onChange={set('concepts')} />
        </div>
        {(options.synopses || options.concepts) && <p className="text-sm text-destructive">{t('find_replace_no_undo')}</p>}
        {query && <p className="text-sm text-muted-foreground">{t('find_replace_count', { count: matches.length })}</p>}
        {matches.length > SHOWN && <p className="text-sm text-muted-foreground">{t('find_replace_truncated', { count: SHOWN })}</p>}
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          {shown.map((m) => (
            <li key={keyOf(m)} className="flex items-start gap-2 text-sm">
              <Checkbox aria-label={m.excerpt} checked={!excluded.has(keyOf(m))} onCheckedChange={() => toggle(keyOf(m))} />
              <span><span className="font-medium">{byId.get(m.sceneId)?.label}: </span>{m.excerpt}</span>
            </li>
          ))}
        </ul>
        {message && <p role="status" className="text-sm">{message}</p>}
        <Button onClick={replace} disabled={selected.length === 0}>{t('find_replace_button', { count: selected.length })}</Button>
      </DialogContent>
    </Dialog>
  );
};
