import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useData } from '../../context/DataContext';
import { useSettings } from '../../context/SettingsContext';
import { summaryState, textHash } from '@/lib/summaries';
import { getSamplingParams } from '@/lib/samplingParams';
import { readChatStream } from '@/lib/chatStream';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';

// The caller flushes the autosaves before opening this.
export const SummariesModal = ({ onClose }) => {
  const { t } = useTranslation();
  const { actOrder, acts, chapters, scenes, summaries, saveSummary } = useData();
  const { systemPrompt, taskSettings, TASK_KEYS, resolveEndpointForTask } = useSettings();
  const [run, setRun] = useState(null); // { done, total } while or after running
  const [isRunning, setIsRunning] = useState(false);
  const [errors, setErrors] = useState([]);
  const controllerRef = useRef(null);

  // Closing the dialog stops the run. Finished summaries are already saved.
  useEffect(() => () => controllerRef.current?.abort(), []);

  const needed = actOrder.flatMap((actId) => (acts[actId]?.chapterOrder || [])
    .flatMap((chapterId) => chapters[chapterId]?.sceneOrder || []))
    .map((id) => scenes[id])
    .filter((scene) => scene && ['missing', 'stale'].includes(summaryState(scene, summaries[scene.id])));

  const summarise = async (scene, signal) => {
    const profile = resolveEndpointForTask(TASK_KEYS.SUMMARY);
    if (!profile?.endpointUrl) throw new Error(t('ai_suggestion_modal_error_endpoint_not_configured_suffix'));
    const response = await fetch(profile.endpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${profile.apiToken || ''}` },
      body: JSON.stringify({
        model: profile.modelName,
        max_tokens: profile.maxOutputTokens || 1024,
        ...getSamplingParams(profile),
        messages: [
          { role: 'system', content: systemPrompt || t('ai_chat_modal_default_system_prompt') },
          { role: 'user', content: `${taskSettings[TASK_KEYS.SUMMARY]?.prompt || ''}\n\n---\n${scene.content}` },
        ],
        stream: true,
      }),
      signal,
    });
    if (!response.ok) throw new Error(`API Error: ${response.status} - ${await response.text()}`);
    return (await readChatStream(response, () => {})).trim();
  };

  const start = async () => {
    const controller = new AbortController();
    controllerRef.current = controller;
    const queue = needed;
    setRun({ done: 0, total: queue.length });
    setErrors([]);
    setIsRunning(true);
    let done = 0;
    for (const scene of queue) {
      if (controller.signal.aborted) break;
      try {
        const summary = await summarise(scene, controller.signal);
        if (controller.signal.aborted) break;
        if (!summary) throw new Error(t('summaries_empty_reply'));
        await saveSummary(scene.id, { summary, hash: textHash(scene.content) });
        if (controller.signal.aborted) break;
        done += 1;
        setRun({ done, total: queue.length });
      } catch (error) {
        if (controller.signal.aborted) break;
        console.error('Summarising failed:', error);
        setErrors((prev) => [...prev, t('summaries_error', { sceneName: scene.name, errorMessage: error.message })]);
      }
    }
    // A stopped run can end after a newer one has started.
    if (controllerRef.current === controller) setIsRunning(false);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('summaries_title')}</DialogTitle>
          <DialogDescription>{t('summaries_description')}</DialogDescription>
        </DialogHeader>
        <p className="text-sm">{needed.length ? t('summaries_needed', { count: needed.length }) : t('summaries_none')}</p>
        {run && <p role="status" className="text-sm text-muted-foreground">{t('summaries_progress', run)}</p>}
        {errors.length > 0 && (
          <ul role="alert" className="text-sm text-destructive">{errors.map((error) => <li key={error}>{error}</li>)}</ul>
        )}
        {isRunning
          ? <Button variant="destructive" onClick={() => { controllerRef.current.abort(); setIsRunning(false); }}>{t('summaries_stop')}</Button>
          : <Button onClick={start} disabled={needed.length === 0}>{t('summaries_start', { count: needed.length })}</Button>}
      </DialogContent>
    </Dialog>
  );
};
