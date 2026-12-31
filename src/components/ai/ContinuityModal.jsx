import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useData } from '../../context/DataContext';
import { useSettings } from '../../context/SettingsContext';
import { parseFindings } from '@/lib/continuity';
import { summaryState } from '@/lib/summaries';
import { fitContext } from '@/lib/fitContext';
import { getSamplingParams } from '@/lib/samplingParams';
import { readChatStream } from '@/lib/chatStream';
import { tokenCount } from '@/lib/utils';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

// Reports contradictions. It never edits the novel. The caller flushes the autosaves before opening this.
export const ContinuityModal = ({ initialSceneId, onClose }) => {
  const { t } = useTranslation();
  const { actOrder, acts, chapters, scenes, concepts, summaries } = useData();
  const { systemPrompt, taskSettings, TASK_KEYS, resolveEndpointForTask } = useSettings();
  const ordered = actOrder.flatMap((actId) => (acts[actId]?.chapterOrder || [])
    .flatMap((chapterId) => chapters[chapterId]?.sceneOrder || [])).map((id) => scenes[id]).filter(Boolean);
  const [sceneId, setSceneId] = useState(initialSceneId || ordered[0]?.id || '');
  const [result, setResult] = useState(null); // { findings, reply }
  const [error, setError] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const controllerRef = useRef(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const nameOf = (scene) => scene.name || t('ai_novel_writer_unnamed_scene');

  const check = async () => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setIsRunning(true);
    setResult(null);
    setError('');
    try {
      const profile = resolveEndpointForTask(TASK_KEYS.CONTINUITY);
      if (!profile?.endpointUrl) throw new Error(t('ai_suggestion_modal_error_endpoint_not_configured_suffix'));
      const scene = scenes[sceneId];
      const system = systemPrompt || t('ai_chat_modal_default_system_prompt');
      const prompt = taskSettings[TASK_KEYS.CONTINUITY]?.prompt || '';
      const linked = concepts.filter((c) => scene.context?.includes(c.id))
        .map((c) => `${c.name}${c.aliases?.length ? ` (${c.aliases.join(', ')})` : ''}: ${c.description || ''}`);
      // A long scene without a current summary counts by its synopsis.
      const earlier = ordered.slice(0, ordered.findIndex((s) => s.id === sceneId)).map((s) => {
        const state = summaryState(s, summaries[s.id]);
        const text = state === 'current' ? summaries[s.id].summary : state === 'short' ? s.content : s.synopsis;
        return text?.trim() ? `${nameOf(s)}: ${text.trim()}` : '';
      }).filter(Boolean);
      const maxOutputTokens = profile.maxOutputTokens || 1024;
      const head = `CONCEPTS:\n${linked.join('\n')}\n\n`;
      const tail = `\n\nSCENE TO CHECK (${nameOf(scene)}):\n${scene.content || ''}`;
      const budget = (profile.contextLength || 4096) - maxOutputTokens - tokenCount(system) - tokenCount(prompt) - 100;
      // Only earlier events may be dropped: a cut concept or scene would read as "no contradictions".
      const needed = tokenCount(head + tail);
      if (needed > budget) throw new Error(t('ai_suggestion_modal_error_prompt_too_large_suffix', { tokens: needed, maxTokens: budget }));
      const context = fitContext({ head, middle: `EARLIER EVENTS:\n${earlier.join('\n')}`, tail }, budget, tokenCount);
      const response = await fetch(profile.endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${profile.apiToken || ''}` },
        body: JSON.stringify({
          model: profile.modelName,
          max_tokens: maxOutputTokens,
          ...getSamplingParams(profile),
          messages: [{ role: 'system', content: system }, { role: 'user', content: `${prompt}\n\n${context}` }],
          stream: true,
        }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`API Error: ${response.status} - ${await response.text()}`);
      const reply = (await readChatStream(response, () => {})).trim();
      if (!reply) throw new Error(t('summaries_empty_reply'));
      setResult({ reply, findings: parseFindings(reply) });
    } catch (err) {
      if (!controller.signal.aborted) {
        console.error('Continuity check failed:', err);
        setError(err.message);
      }
    }
    if (controllerRef.current === controller) setIsRunning(false);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('continuity_title')}</DialogTitle>
          <DialogDescription>{t('continuity_description')}</DialogDescription>
        </DialogHeader>
        <Label htmlFor="continuity-scene">{t('continuity_scene_label')}</Label>
        <Select value={sceneId} onValueChange={(id) => { setSceneId(id); setResult(null); setError(''); }} disabled={isRunning}>
          <SelectTrigger id="continuity-scene"><SelectValue /></SelectTrigger>
          <SelectContent>
            {ordered.map((s) => <SelectItem key={s.id} value={s.id}>{nameOf(s)}</SelectItem>)}
          </SelectContent>
        </Select>
        {isRunning
          ? <Button variant="destructive" onClick={() => { controllerRef.current.abort(); setIsRunning(false); }}>{t('summaries_stop')}</Button>
          : <Button onClick={check} disabled={!scenes[sceneId]?.content?.trim()}>{t('continuity_check_button')}</Button>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {result && result.findings === null && <p className="whitespace-pre-wrap rounded-md border p-3 text-sm">{result.reply}</p>}
        {result?.findings?.length === 0 && <p className="text-sm">{t('continuity_none')}</p>}
        {result?.findings?.length > 0 && (
          <ul className="space-y-3">
            {result.findings.map((f, i) => (
              <li key={i} className="rounded-md border p-3 text-sm">
                <blockquote className="italic">{f.quote}</blockquote>
                <p><span className="font-medium">{t('continuity_conflicts_with')}: </span>{f.conflictsWith}</p>
                <p className="text-muted-foreground">{f.explanation}</p>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
};
