import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  // DialogClose, // No longer explicitly needed if ConfirmModal handles its own closure actions
} from '@/components/ui/dialog';
import ConfirmModal from '@/components/ui/ConfirmModal'; // Import ConfirmModal
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { WandSparkles, Database, ChevronDown, ChevronRight, TriangleAlert, Settings2 } from 'lucide-react'; // Added icons
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"; // Added
import { Label } from "@/components/ui/label"; // Added
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"; // Added
import { useData } from '../../context/DataContext';
import { useSettings } from '../../context/SettingsContext';
import { generateContextWithRetry } from '../../lib/aiContextUtils'; // Added
import { tokenCount } from '../../lib/utils'; // Added
import { getSamplingParams } from '@/lib/samplingParams';

// Constants
const ROLLING_WINDOW_SIZE = 200;
const DEFAULT_SCENE_OPTION_VALUE = "__default__"; // Added for placeholder SelectItem

export const AINovelWriterModal = ({
  isOpen,
  onClose,
  novelData, // { actOrder, acts, chapters, scenes, concepts, novelSynopsis (from useData) }
}) => {
  const { t } = useTranslation();
  const { updateScene, novelSynopsis } = useData(); // Added novelSynopsis from useData
  const {
    systemPrompt,
    endpointProfiles,
    activeProfileId: globalActiveProfileId,
    taskSettings,
    TASK_KEYS,
    getActiveProfile, // Added
    resolveEndpointForTask,
  } = useSettings();

  const [isGenerating, setIsGenerating] = useState(false);
  const [doneCount, setDoneCount] = useState(0);
  // Scenes frozen at Start. Saving a scene changes novelData, which must not restart the run.
  const [runScenes, setRunScenes] = useState([]);
  const [currentScene, setCurrentScene] = useState(null);
  const [currentStreamingText, setCurrentStreamingText] = useState('');
  const [errorMessages, setErrorMessages] = useState([]);
  const [skipWritten, setSkipWritten] = useState(true);
  const [reviewEach, setReviewEach] = useState(false);
  const [reviewText, setReviewText] = useState(null); // non-null while a scene waits for review
  const [isOverwriteConfirmOpen, setIsOverwriteConfirmOpen] = useState(false);

  // State for memory UI for the current scene being processed
  const [currentSceneTokenBreakdown, setCurrentSceneTokenBreakdown] = useState({ system: 0, query: 0, novelData: 0, currentText: 0 });
  const [currentSceneEstimatedTokens, setCurrentSceneEstimatedTokens] = useState(0);
  const [currentSceneMaxPromptTokens, setCurrentSceneMaxPromptTokens] = useState(4096);
  const [currentSceneNovelContextLevel, setCurrentSceneNovelContextLevel] = useState(0);
  const [isMemoryDetailOpen, setIsMemoryDetailOpen] = useState(false);
  const [currentAIProfile, setCurrentAIProfile] = useState(null);
  const [currentSceneNovelDataContextString, setCurrentSceneNovelDataContextString] = useState(""); // For debugging
  const [isNovelDataCtxOpen, setIsNovelDataCtxOpen] = useState(false); // For new collapsible

  // Scene range selection
  const [selectedStartSceneId, setSelectedStartSceneId] = useState('');
  const [selectedEndSceneId, setSelectedEndSceneId] = useState('');
  const [isRangeSelectorOpen, setIsRangeSelectorOpen] = useState(false);

  const abortControllerRef = useRef(null);
  const reviewResolveRef = useRef(null);

  // Effect to set the current AI profile based on task settings
  useEffect(() => {
    if (isOpen) {
      const resolved = resolveEndpointForTask(TASK_KEYS.SCENE_TEXT);
      setCurrentAIProfile(resolved);
    }
  }, [isOpen, endpointProfiles, globalActiveProfileId, taskSettings, TASK_KEYS, resolveEndpointForTask]);

  const allScenes = useMemo(() => {
    const { actOrder = [], acts = {}, chapters = {}, scenes = {} } = novelData || {};
    return actOrder.flatMap((actId, actIndex) => (acts[actId]?.chapterOrder || []).flatMap((chapterId, chapterIndex) => {
      const chapter = chapters[chapterId];
      return (chapter?.sceneOrder || []).map((sceneId, sceneIndex) => {
        const scene = scenes[sceneId];
        if (!scene) return null;
        const actName = acts[actId].name || `Act ${actIndex + 1}`;
        const chapterName = chapter.name || `Chapter ${chapterIndex + 1}`;
        return {
          id: scene.id,
          name: scene.name || t('ai_novel_writer_unnamed_scene'),
          hasText: !!scene.content?.trim(),
          chapterId: chapter.id,
          chapterName,
          label: `${actName} / ${chapterName} / ${scene.name || `Scene ${sceneIndex + 1}`}`,
        };
      }).filter(Boolean);
    }));
  }, [novelData, t]);

  const startIndex = selectedStartSceneId ? allScenes.findIndex(s => s.id === selectedStartSceneId) : 0;
  const endIndex = selectedEndSceneId ? allScenes.findIndex(s => s.id === selectedEndSceneId) : allScenes.length - 1;
  const isStartAfterEnd = () => startIndex > endIndex && allScenes.length > 0;
  const rangeScenes = isStartAfterEnd() ? [] : allScenes.slice(Math.max(startIndex, 0), endIndex + 1);
  const targetScenes = skipWritten ? rangeScenes.filter(s => !s.hasText) : rangeScenes;
  const overwriteCount = targetScenes.filter(s => s.hasText).length;

  const stopGeneration = () => {
    abortControllerRef.current?.abort();
    reviewResolveRef.current?.({ action: 'stop' });
    reviewResolveRef.current = null;
    setReviewText(null);
    setIsGenerating(false);
  };

  // Closing the modal or leaving the view ends the run. Finished scenes are already saved.
  useEffect(() => () => {
    abortControllerRef.current?.abort();
    reviewResolveRef.current?.({ action: 'stop' });
  }, []);

  useEffect(() => {
    if (!isGenerating) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isGenerating]);

  const addError = (message) => setErrorMessages(prev => [...prev, message]);

  // Returns the scene text, or null when the scene has to be skipped.
  const generateScene = async (scene, written, signal) => {
    const url = currentAIProfile?.endpointUrl;
    const maxOutputTokens = currentAIProfile.maxOutputTokens || 1024;
    const contextLength = currentAIProfile.contextLength || 4096;
    const sceneTextPrompt = taskSettings[TASK_KEYS.SCENE_TEXT]?.prompt || t('ai_novel_writer_default_scene_prompt');
    const system = systemPrompt || t('ai_chat_modal_default_system_prompt');

    const contextResult = await generateContextWithRetry({
      strategy: 'sceneText',
      baseData: { ...(novelData || {}), currentGeneratedContents: written },
      targetData: { targetChapterId: scene.chapterId, targetSceneId: scene.id, currentSceneText: '' },
      aiProfile: currentAIProfile,
      systemPromptText: system,
      userQueryText: sceneTextPrompt,
    });
    if (contextResult.error || contextResult.level === -1) {
      const errorDetail = contextResult.error || t('ai_novel_writer_error_context_too_large_skip');
      addError(t('ai_novel_writer_error_context_generation_failed', { sceneName: scene.name, error: errorDetail }));
      return null;
    }
    setCurrentSceneNovelContextLevel(contextResult.level);
    setCurrentSceneNovelDataContextString(contextResult.contextString || '');

    const systemPromptTokens = tokenCount(system);
    const queryTokens = tokenCount(sceneTextPrompt);
    const totalEstTokens = systemPromptTokens + queryTokens + contextResult.estimatedTokens;
    const maxPrompt = contextLength - maxOutputTokens - 50; // Safety buffer, as in AISuggestionModal
    setCurrentSceneTokenBreakdown({ system: systemPromptTokens, query: queryTokens, novelData: contextResult.estimatedTokens, currentText: 0 });
    setCurrentSceneEstimatedTokens(totalEstTokens);
    setCurrentSceneMaxPromptTokens(maxPrompt > 0 ? maxPrompt : 200);
    if (totalEstTokens > maxPrompt) {
      addError(t('ai_novel_writer_error_prompt_too_large_skip', { sceneName: scene.name, currentTokens: totalEstTokens, maxTokens: maxPrompt }));
      return null;
    }

    let userContent = '';
    if (contextResult.contextString?.trim()) {
      userContent += `Novel Data Context (Level ${contextResult.level}):\n${contextResult.contextString}\n\n---\n`;
    }
    userContent += `User Query (Instructions for this scene):\n${sceneTextPrompt}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${currentAIProfile.apiToken || ''}`,
      },
      body: JSON.stringify({
        model: currentAIProfile.modelName,
        max_tokens: maxOutputTokens,
        ...getSamplingParams(currentAIProfile),
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: userContent },
        ],
        stream: true,
      }),
      signal,
    });
    if (!response.ok) {
      throw new Error(`API Error: ${response.status} - ${await response.text()}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let text = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop();
      for (const event of events) {
        const data = event.startsWith('data: ') ? event.slice(6).trim() : '';
        if (!data || data === '[DONE]') continue;
        try {
          const chunk = JSON.parse(data).choices?.[0]?.delta?.content;
          if (chunk) {
            text += chunk;
            setCurrentStreamingText(prev => (prev + chunk).slice(-ROLLING_WINDOW_SIZE));
          }
        } catch (e) {
          console.error('Error parsing stream JSON chunk:', e, data);
          addError(t('ai_novel_writer_error_parsing_chunk', { sceneName: scene.name }));
        }
      }
    }
    return text;
  };

  const runGeneration = async () => {
    if (!currentAIProfile) return addError(t('ai_novel_writer_error_no_profile'));
    if (!currentAIProfile.endpointUrl) {
      return addError(t('ai_novel_writer_error_profile_no_url', { profileName: currentAIProfile.name, profileId: currentAIProfile.id }));
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const queue = targetScenes;
    const written = new Map(); // scene id -> new text, so later scenes see earlier ones
    setRunScenes(queue);
    setDoneCount(0);
    setErrorMessages([]);
    setIsGenerating(true);

    for (let i = 0; i < queue.length && !controller.signal.aborted; i++) {
      const scene = queue[i];
      setCurrentScene(scene);
      setCurrentStreamingText('');
      try {
        let text = await generateScene(scene, written, controller.signal);
        if (controller.signal.aborted) break;
        if (text === null) continue;
        if (!text.trim()) {
          addError(t('ai_novel_writer_error_empty_response', { sceneName: scene.name }));
          continue;
        }
        if (reviewEach) {
          setReviewText(text);
          const decision = await new Promise(resolve => { reviewResolveRef.current = resolve; });
          reviewResolveRef.current = null;
          setReviewText(null);
          if (decision.action === 'stop') break;
          if (decision.action === 'regenerate') {
            i--;
            continue;
          }
          text = decision.text;
        }
        updateScene({ id: scene.id, content: text });
        written.set(scene.id, text);
        setDoneCount(written.size);
      } catch (error) {
        if (controller.signal.aborted) break;
        console.error('Streaming error:', error);
        addError(t('ai_novel_writer_error_generation_for_scene', { sceneName: scene.name, errorMessage: error.message }));
      }
    }

    if (abortControllerRef.current !== controller) return undefined; // a newer run took over
    if (controller.signal.aborted) addError(t('ai_novel_writer_status_stopped_by_user'));
    addError(t('ai_novel_writer_status_saved_summary', { savedCount: written.size, totalCount: queue.length }));
    setIsGenerating(false);
    return undefined;
  };

  const handleStartStopGeneration = () => {
    if (isGenerating) stopGeneration();
    else if (overwriteCount > 0) setIsOverwriteConfirmOpen(true);
    else runGeneration();
  };

  const decide = (action) => reviewResolveRef.current?.({ action, text: reviewText });

  const totalScenesCount = isGenerating ? runScenes.length : targetScenes.length;
  const progressValue = isGenerating && runScenes.length > 0 ? (doneCount / runScenes.length) * 100 : 0;

  const handleCloseModal = () => {
    stopGeneration();
    onClose();
  };

  return (
    <> {/* Fragment to hold Dialog and ConfirmModal */}
      <Dialog open={isOpen && !isOverwriteConfirmOpen} onOpenChange={(open) => !open && reviewText === null && handleCloseModal()}>
                <DialogContent className="sm:max-w-lg md:max-w-xl lg:max-w-2xl w-[90vw] h-[85vh] flex flex-col p-0"> {/* Added h-[85vh] */}
          <DialogHeader className="p-6 pb-4">
            <DialogTitle className="flex items-center">
              <WandSparkles className="mr-2 h-5 w-5 text-primary" />
              {t('ai_novel_writer_dialog_title')}
            </DialogTitle>
            <DialogDescription>
              {t('ai_novel_writer_dialog_description')}
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="flex-grow">
            <div className="px-6 py-4 space-y-4">
              {/* Scene Range Selector Collapsible */}
              <Collapsible open={isRangeSelectorOpen} onOpenChange={setIsRangeSelectorOpen} className="border-b pb-4">
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" className="w-full justify-start px-0 hover:bg-transparent">
                    {isRangeSelectorOpen ? <ChevronDown className="h-4 w-4 mr-2" /> : <ChevronRight className="h-4 w-4 mr-2" />}
                    <Settings2 className="h-4 w-4 mr-2 text-muted-foreground" />
                    {t('ai_novel_writer_scene_range_title')}
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent className="pt-3 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="startScene" className="text-xs">{t('ai_chat_modal_label_start_scene')}</Label>
                      <Select
                        value={selectedStartSceneId || DEFAULT_SCENE_OPTION_VALUE}
                        onValueChange={(value) => setSelectedStartSceneId(value === DEFAULT_SCENE_OPTION_VALUE ? '' : value)}
                        disabled={isGenerating}
                      >
                        <SelectTrigger id="startScene">
                          <SelectValue placeholder={t('ai_chat_modal_placeholder_from_first_scene')} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={DEFAULT_SCENE_OPTION_VALUE}>{t('ai_chat_modal_placeholder_from_first_scene')}</SelectItem>
                          {allScenes.map(option => (
                            <SelectItem key={`start-${option.id}`} value={option.id}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="endScene" className="text-xs">{t('ai_chat_modal_label_end_scene')}</Label>
                      <Select
                        value={selectedEndSceneId || DEFAULT_SCENE_OPTION_VALUE}
                        onValueChange={(value) => setSelectedEndSceneId(value === DEFAULT_SCENE_OPTION_VALUE ? '' : value)}
                        disabled={isGenerating}
                      >
                        <SelectTrigger id="endScene">
                          <SelectValue placeholder={t('ai_chat_modal_placeholder_to_last_scene')} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={DEFAULT_SCENE_OPTION_VALUE}>{t('ai_chat_modal_placeholder_to_last_scene')}</SelectItem>
                          {allScenes.map(option => (
                            <SelectItem key={`end-${option.id}`} value={option.id}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  {isStartAfterEnd() && (
                    <p className="text-xs text-destructive text-center pt-1">
                      {t('ai_novel_writer_warning_start_after_end')}
                    </p>
                  )}
                </CollapsibleContent>
              </Collapsible>

              <div className="flex flex-col gap-2 text-sm">
                <div className="flex items-center space-x-2">
                  <Checkbox id="skipWritten" checked={skipWritten} onCheckedChange={(v) => setSkipWritten(v === true)} disabled={isGenerating} />
                  <Label htmlFor="skipWritten">{t('ai_novel_writer_skip_written')}</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox id="reviewEach" checked={reviewEach} onCheckedChange={(v) => setReviewEach(v === true)} disabled={isGenerating} />
                  <Label htmlFor="reviewEach">{t('ai_novel_writer_review_each')}</Label>
                </div>
              </div>

              {reviewText !== null && (
                <div className="space-y-2 border rounded-md p-3">
                  <Label htmlFor="reviewText">{t('ai_novel_writer_review_title', { sceneName: currentScene?.name })}</Label>
                  <Textarea id="reviewText" value={reviewText} onChange={(e) => setReviewText(e.target.value)} className="h-64" />
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => decide('regenerate')}>{t('ai_novel_writer_review_regenerate')}</Button>
                    <Button onClick={() => decide('accept')} disabled={!reviewText.trim()}>{t('ai_novel_writer_review_accept')}</Button>
                  </div>
                </div>
              )}

              {/* Memory Progress Bar & Details for Current Scene */}
              {isGenerating && currentScene && (
                <>
                  <div className="flex items-center gap-2 py-3 border-b">
                    <Database className="h-5 w-5 text-muted-foreground" />
                    <Progress
                      value={currentSceneMaxPromptTokens > 0 ? (currentSceneEstimatedTokens / currentSceneMaxPromptTokens) * 100 : 0}
                      className={`w-full [&>div]:transition-all [&>div]:duration-500 ${currentSceneMaxPromptTokens > 0 && currentSceneEstimatedTokens / currentSceneMaxPromptTokens >= 1 ? ' [&>div]:bg-destructive' :
                        currentSceneMaxPromptTokens > 0 && currentSceneEstimatedTokens / currentSceneMaxPromptTokens >= 0.5 ? ' [&>div]:bg-yellow-500' : ''
                        }`}
                    />
                  </div>
                  <Collapsible open={isMemoryDetailOpen} onOpenChange={setIsMemoryDetailOpen} className="py-2 border-b text-xs">
                    <CollapsibleTrigger asChild>
                      <Button variant="link" className="p-0 h-auto text-xs text-muted-foreground flex items-center">
                        {t('ai_novel_writer_memory_details_title', { sceneName: currentScene.name, level: currentSceneNovelContextLevel > 0 ? currentSceneNovelContextLevel : currentSceneNovelContextLevel === -1 ? t('ai_novel_writer_memory_details_level_err') : t('ai_novel_writer_memory_details_level_na') })}
                        {isMemoryDetailOpen ? <ChevronDown className="h-3 w-3 ml-1" /> : <ChevronRight className="h-3 w-3 ml-1" />}
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="pt-2 space-y-1 text-muted-foreground">
                      {currentSceneEstimatedTokens > 0 && currentAIProfile ? (
                        <>
                          <p>{t('ai_novel_writer_memory_system_prompt_stats', { percentage: (currentSceneTokenBreakdown.system / currentSceneEstimatedTokens * 100).toFixed(1), tokens: currentSceneTokenBreakdown.system })}</p>
                          <p>{t('ai_novel_writer_memory_query_stats', { percentage: (currentSceneTokenBreakdown.query / currentSceneEstimatedTokens * 100).toFixed(1), tokens: currentSceneTokenBreakdown.query })}</p>
                          {currentSceneTokenBreakdown.novelData > 0 && (
                            <p className="flex items-center">
                              {currentSceneNovelContextLevel && currentSceneNovelContextLevel > 1 && currentSceneNovelContextLevel !== -1 && (
                                <TriangleAlert className="h-3 w-3 mr-1 text-yellow-500" />
                              )}
                              {currentSceneNovelContextLevel === -1 && (
                                <TriangleAlert className="h-3 w-3 mr-1 text-destructive" />
                              )}
                              <span className={
                                currentSceneNovelContextLevel === -1 ? 'text-destructive' :
                                  currentSceneNovelContextLevel === 4 ? 'text-destructive' : // Assuming level 4 is also an error/bad state
                                    currentSceneNovelContextLevel === 2 || currentSceneNovelContextLevel === 3 ? 'text-yellow-600 dark:text-yellow-400' : ''
                              }>
                                {t('ai_novel_writer_memory_novel_context_stats_label', { level: currentSceneNovelContextLevel === -1 ? t('ai_novel_writer_memory_details_level_err') : currentSceneNovelContextLevel })}
                              </span>
                              <span className="ml-1">
                                {t('ai_novel_writer_memory_novel_context_stats_tokens', { percentage: (currentSceneTokenBreakdown.novelData / currentSceneEstimatedTokens * 100).toFixed(1), tokens: currentSceneTokenBreakdown.novelData })}
                              </span>
                            </p>
                          )}
                          {currentSceneNovelContextLevel && currentSceneNovelContextLevel > 1 && currentSceneNovelContextLevel !== -1 && ( // Exclude error level -1
                            <p className="text-xs text-yellow-600 dark:text-yellow-400 pl-4">
                              {t('ai_novel_writer_memory_context_reduced_note')}
                            </p>
                          )}
                          {currentSceneNovelContextLevel === -1 && (
                            <p className="text-xs text-destructive pl-4">
                              {t('ai_novel_writer_memory_context_failed_note')}
                            </p>
                          )}
                          <p className="pt-1 border-t mt-1 font-semibold">{t('ai_novel_writer_memory_total_input_tokens', { tokens: currentSceneEstimatedTokens })}</p>
                          <p className="text-slate-500 dark:text-slate-400">{t('ai_novel_writer_memory_max_output_tokens', { tokens: currentAIProfile.maxOutputTokens || t('ai_novel_writer_memory_details_level_na') })}</p>
                          <p className="text-slate-500 dark:text-slate-400">{t('ai_novel_writer_memory_safety_buffer', { tokens: 50 })}</p>
                          <p>{t('ai_novel_writer_memory_available_for_input', { tokens: currentSceneMaxPromptTokens })}</p>
                          <p className="text-slate-500 dark:text-slate-400">{t('ai_novel_writer_memory_total_model_context', { tokens: currentAIProfile.contextLength || t('ai_novel_writer_memory_details_level_na') })}</p>
                        </>
                      ) : <p>{t('ai_novel_writer_memory_token_details_unavailable')}</p>}
                    </CollapsibleContent>
                  </Collapsible>

                  {/* Collapsible for Novel Data Context String */}
                  <Collapsible open={isNovelDataCtxOpen} onOpenChange={setIsNovelDataCtxOpen} className="py-2 border-b text-xs">
                    <CollapsibleTrigger asChild>
                      <Button variant="link" className="p-0 h-auto text-xs text-muted-foreground flex items-center">
                        {t('ai_novel_writer_view_full_prompt_button', { sceneName: currentScene.name })}
                        {isNovelDataCtxOpen ? <ChevronDown className="h-3 w-3 ml-1" /> : <ChevronRight className="h-3 w-3 ml-1" />}
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="pt-2">
                      <Textarea
                        readOnly
                        value={currentSceneNovelDataContextString}
                        className="h-40 w-full resize-none bg-muted/30 text-xs"
                        placeholder={t('ai_novel_writer_placeholder_novel_data_context')}
                      />
                    </CollapsibleContent>
                  </Collapsible>
                </>
              )}

              <div>
                <div className="flex justify-between mb-1 text-sm">
                  <span>{t('ai_novel_writer_label_overall_progress')}</span>
                  <span>
                    {totalScenesCount > 0 ?
                      t('ai_novel_writer_progress_stats', { writtenCount: isGenerating ? doneCount : 0, totalCount: totalScenesCount }) :
                      t('ai_novel_writer_progress_no_scenes')
                    }
                  </span>
                </div>
                <Progress value={progressValue} className="w-full" />
              </div>

              <div className="text-sm text-muted-foreground">
                {isGenerating && currentScene ? (
                  <p>{t('ai_novel_writer_status_writing_scene', { chapterName: currentScene.chapterName, sceneName: currentScene.name })}</p>
                ) : totalScenesCount > 0 ? (
                  <p>{t('ai_novel_writer_status_ready_to_start', { totalCount: totalScenesCount })}</p>
                ) : (
                  <p>{t('ai_novel_writer_status_no_scenes_in_queue')}</p>
                )}
              </div>

              {isGenerating && (
                <div>
                  <label htmlFor="rollingTextDisplay" className="text-sm font-medium">{t('ai_novel_writer_label_live_output', { charCount: ROLLING_WINDOW_SIZE })}</label>
                  <Textarea
                    id="rollingTextDisplay"
                    readOnly
                    value={currentStreamingText}
                    className="mt-1 h-20 w-full resize-none bg-muted/50 text-xs [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] blur-sm hover:blur-none transition-all duration-200"
                    placeholder={t('ai_novel_writer_placeholder_live_output')}
                  />
                </div>
              )}

              {errorMessages.length > 0 && (
                <div className="mt-4 p-3 bg-destructive/10 border border-destructive/30 rounded-md">
                  <h4 className="font-semibold text-destructive mb-1">{t('ai_novel_writer_label_errors')}</h4>
                  <ul className="list-disc list-inside text-destructive text-xs space-y-1">
                    {errorMessages.map((err, index) => (
                      <li key={index}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </ScrollArea> {/* Closing ScrollArea tag added here */}

          <DialogFooter className="p-6 pt-4 border-t mt-auto">
            <Button variant="outline" onClick={handleCloseModal} disabled={isGenerating}>
              {t('ai_novel_writer_button_close')}
            </Button>
            <Button
              onClick={handleStartStopGeneration}
              disabled={!isGenerating && targetScenes.length === 0}
            >
              {isGenerating ? t('ai_novel_writer_button_stop_writing') : t('ai_novel_writer_button_start_writing')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmModal
        open={isOverwriteConfirmOpen}
        onOpenChange={setIsOverwriteConfirmOpen}
        title={t('ai_novel_writer_confirm_overwrite_title')}
        description={t('ai_novel_writer_confirm_overwrite_description', { count: overwriteCount })}
        onConfirm={runGeneration}
        confirmText={t('ai_novel_writer_button_start_writing')}
        cancelText={t('cancel')}
      />
    </>
  );
};
