import { tokenCount } from './utils.js';
import { fitContext } from './fitContext.js';
import { contextTextFor } from './summaries.js';

const SAFETY_BUFFER = 100; // Tokens reserved for safety, model variations, etc.

/**
 * Generates a context string for AI prompts. It attempts to build a full context (Level 1)
 * and truncates from the beginning if it exceeds token limits.
 *
 * @param {object} options - The options for context generation.
 * @param {'novelOutline' | 'sceneText'} options.strategy - The type of context to generate.
 * @param {object} options.baseData - Core novel data: { actOrder, acts, chapters, scenes, concepts, novelSynopsis?, currentGeneratedContents?: Map }.
 * @param {object} options.targetData - Data specific to the target of generation: { targetChapterId?, targetSceneId?, currentSceneText? }.
 * @param {object} options.aiProfile - The active AI profile: { contextLength, maxOutputTokens, ... }.
 * @param {string} options.systemPromptText - The system prompt string.
 * @param {string} options.userQueryText - The user's specific query string.
 * @returns {Promise<{contextString: string, estimatedTokens: number, level: number, error?: string}>}
 *          An object containing the context string, its estimated tokens, the level (1 for success, -1 for failure),
 *          and an optional error message if generation fails.
 */
export const generateContextWithRetry = async ({
  strategy,
  baseData, // Expect baseData to contain novelDetails: { synopsis, genre, pointOfView, ... }
  targetData,
  aiProfile,
  systemPromptText,
  userQueryText,
}) => {
  const { actOrder, acts, chapters, scenes: originalScenes, concepts, novelDetails, currentGeneratedContents } = baseData;
  const { targetChapterId, targetSceneId, currentSceneText, forSynopsis } = targetData;

  // Create effective scenes object by merging original scenes with currently generated content
  const scenes = { ...(originalScenes || {}) };
  if (currentGeneratedContents) {
    currentGeneratedContents.forEach((content, sceneId) => {
      if (scenes[sceneId]) {
        scenes[sceneId] = { ...scenes[sceneId], content };
      } else {
        scenes[sceneId] = { id: sceneId, content: content, name: `Scene ${sceneId}` }; // Add minimal info
      }
    });
  }

  if (!aiProfile || !aiProfile.contextLength || !aiProfile.maxOutputTokens) {
    return {
      contextString: "",
      estimatedTokens: 0,
      level: 0, // Using 0 for config error, -1 for processing error
      error: "AI profile not fully configured (missing contextLength or maxOutputTokens)."
    };
  }

  const fixedTokens = tokenCount(systemPromptText) + tokenCount(userQueryText);
  const maxTokensForNovelDataContext = aiProfile.contextLength - aiProfile.maxOutputTokens - fixedTokens - SAFETY_BUFFER;

  if (maxTokensForNovelDataContext <= 0) {
    return {
      contextString: "",
      estimatedTokens: 0,
      level: 0, // Using 0 for config error
      error: `Not enough token space for novel context. Available: ${maxTokensForNovelDataContext}`
    };
  }

  // --- Level 1: Full context, dropping the oldest outline text when over budget ---
  try {
    let parts = {};
    if (strategy === 'novelOutline') {
      parts = buildNovelOutlineContext_L1(actOrder, acts, chapters, scenes, concepts, targetChapterId, targetSceneId, novelDetails);
      // The outline alone does not say which scene a synopsis is wanted for.
      if (forSynopsis) parts.tail = describeSynopsisTarget(acts, chapters, scenes, targetChapterId, targetSceneId);
    } else if (strategy === 'sceneText') {
      const build = (from) => buildSceneTextContext_L1(actOrder, acts, chapters, from, concepts, novelDetails, targetChapterId, targetSceneId, currentSceneText);
      parts = build(scenes);
      const shortened = summariseOlderScenes(parts, maxTokensForNovelDataContext, { actOrder, acts, chapters, scenes, summaries: baseData.summaries, targetSceneId });
      if (shortened) parts = build(shortened);
    }
    const contextString = fitContext(parts, maxTokensForNovelDataContext, tokenCount);
    return { contextString, estimatedTokens: tokenCount(contextString), level: 1 };
  } catch (e) {
    console.error("Error in Level 1 context generation:", e);
    return {
      contextString: "",
      estimatedTokens: 0,
      level: -1,
      error: `Error during context generation: ${e.message}`
    };
  }
};

// --- Helper functions to build context strings for Level 1 strategy ---

// Oldest first, only as many as needed. The two scenes before the target stay in full.
function summariseOlderScenes({ head = '', middle = '', tail = '' }, maxTokens, { actOrder, acts, chapters, scenes, summaries, targetSceneId }) {
  if (!summaries) return null;
  let excess = tokenCount(head + middle + tail) - maxTokens;
  if (excess <= 0) return null;
  const ids = actOrder.flatMap((actId) => (acts[actId]?.chapterOrder || []).flatMap((chapterId) => chapters[chapterId]?.sceneOrder || []));
  const older = ids.slice(0, Math.max(0, ids.indexOf(targetSceneId) - 2));
  const shortened = { ...scenes };
  for (const id of older) {
    if (excess <= 0) break;
    const content = contextTextFor(scenes[id], summaries[id]);
    if (!scenes[id] || content === (scenes[id].content || '')) continue;
    excess -= tokenCount(scenes[id].content) - tokenCount(content);
    shortened[id] = { ...scenes[id], content };
  }
  return shortened;
}

function buildNovelMetadataString(novelDetails) {
  if (!novelDetails) return "";

  const fields = [
    { key: 'synopsis', label: 'Synopsis' },
    { key: 'genre', label: 'Genre' },
    { key: 'pointOfView', label: 'Point of View' },
    { key: 'timePeriod', label: 'Time Period' },
    { key: 'targetAudience', label: 'Target Audience' },
    { key: 'themes', label: 'Themes' },
    { key: 'tone', label: 'Tone' },
  ];

  let metadataString = "";
  fields.forEach(field => {
    const value = novelDetails[field.key];
    if (value && String(value).trim() !== "") {
      if (metadataString === "") {
        metadataString = "NOVEL DETAILS:\n";
      }
      metadataString += `${field.label}: ${String(value).trim().replace(/\n/g, '\n  ')}\n`;
    }
  });

  if (metadataString !== "") {
    metadataString += "\n---\n\n";
  }
  return metadataString;
}

// Level 1: Full detail
function buildNovelOutlineContext_L1(actOrder, acts, chapters, scenes, concepts, targetChapterId, targetSceneId, novelDetails) {
  let outline = buildNovelMetadataString(novelDetails);

  outline += "FULL NOVEL OUTLINE AND CONCEPTS:\n";
  // For L1, trimDescription is false.
  const conceptDetails = buildConceptDetails(concepts, false, scenes, targetChapterId, targetSceneId, acts, chapters);
  if (conceptDetails.trim() !== "") {
    outline += conceptDetails + "\n\n";
  } else {
    // Add a newline if no concepts to separate from structural outline if metadata was present
    if (outline.startsWith("NOVEL DETAILS:")) outline += "\n";
  }
  // For L1 novel outline, includeSynopses=true, includeSceneText=false.
  // The other flags (focusPreviousChapterOnly, allPreviousChapterSynopses, currentChapterStructureOnly) are not relevant here.
  return {
    head: outline,
    middle: buildStructuralOutline(actOrder, acts, chapters, scenes, targetChapterId, targetSceneId, true, false, false, false, false),
  };
}

function describeSynopsisTarget(acts, chapters, scenes, chapterId, sceneId) {
  const chapter = chapters[chapterId];
  if (!chapter) return "";
  const act = Object.values(acts).find(a => a.chapterOrder?.includes(chapterId));
  const where = `chapter "${chapter.name || 'Unnamed Chapter'}"${act ? ` of act "${act.name || 'Unnamed Act'}"` : ''}`;
  const scene = scenes[sceneId];
  return scene
    ? `\n\nCURRENT SCENE: "${scene.name || 'Unnamed Scene'}" in ${where}.`
    : `\n\nCURRENT SCENE: a new scene at the end of ${where}. It has no synopsis yet.`;
}

function buildSceneTextContext_L1(actOrder, acts, chapters, scenes, concepts, novelDetails, targetChapterId, targetSceneId, currentSceneText) {
  let context = "CONTEXT FOR SCENE WRITING:\n";
  context += buildNovelMetadataString(novelDetails);
  
  context += "RELEVANT OUTLINE AND PRECEDING SCENES:\n";
  // For L1 scene text, includeSynopses=true, includeSceneText=true.
  // This triggers the detailed L1 logic in buildStructuralOutline.
  // All preceding scenes will now have full text and synopsis.
  const head = context;
  const middle = buildStructuralOutline(actOrder, acts, chapters, scenes, targetChapterId, targetSceneId, true, true, false, false, false);
  context = "";
  
  // For L1, trimDescription is false. Concepts are moved after preceding scenes.
  const conceptDetails = buildConceptDetails(concepts, false, scenes, targetChapterId, targetSceneId, acts, chapters);
  if (conceptDetails.trim() !== "") {
    context += "\n\n---\n\n"; // Separator before concepts
    context += conceptDetails;
    context += "\n---\n"; // Separator after concepts
  }
  
  if (novelDetails?.writingStyle?.trim()) {
    // shortcut: a long passage would push the story out of the context, so only its start is sent.
    context += `\n\nWRITING STYLE EXAMPLE (match its style only; keep this novel's own point of view, tense and setting; do not reuse its events, names or phrases):\n"""\n${novelDetails.writingStyle.trim().slice(0, 3000)}\n"""\n`;
  }

  const currentChapter = chapters[targetChapterId];
  const currentScene = scenes[targetSceneId];
  if (currentScene && currentScene.synopsis) {
     context += `\n\nCURRENT SCENE TO WRITE (${currentScene.name || 'Unnamed Scene'}):\nSynopsis: ${currentScene.synopsis}\n`;
  } else if (currentScene) {
     context += `\n\nCURRENT SCENE TO WRITE (${currentScene.name || 'Unnamed Scene'}):\nSynopsis: (none; this scene follows on from the preceding ones)\n`;
  } else if (!targetSceneId && currentChapter) { // New scene
     context += `\n\nCURRENT SCENE TO WRITE (New scene in chapter: ${currentChapter.name || 'Unnamed Chapter'}):\n`;
  }
  return { head, middle, tail: context };
}

// --- Generic Helper Functions ---
function buildConceptDetails(concepts, trimDescription = false, scenes = null, targetChapterId = null, targetSceneId = null, acts = null, chapters = null) {
  let relevantConceptIds = new Set();
  if (scenes && targetChapterId && chapters && acts) { // Context for scene text, try to be specific
    const currentChapter = chapters[targetChapterId];
    if (currentChapter && currentChapter.sceneOrder) {
      currentChapter.sceneOrder.forEach(sceneIdInChapter => {
        const scene = scenes[sceneIdInChapter];
        let includeConceptsFromThisScene = true;

        if (targetSceneId) { // Only include concepts from scenes up to and including the target scene
          const targetSceneIndexInChapter = currentChapter.sceneOrder.indexOf(targetSceneId);
          const currentSceneIndexInChapter = currentChapter.sceneOrder.indexOf(sceneIdInChapter);
          if (targetSceneIndexInChapter !== -1 && currentSceneIndexInChapter > targetSceneIndexInChapter) {
            includeConceptsFromThisScene = false;
          }
        }

        if (includeConceptsFromThisScene && scene) {
          let conceptIdsForPromptFromThisScene = new Set();
          if (scene.autoUpdateContext === true && concepts && concepts.length > 0) {
            const autoDetectedConceptIds = new Set();
            concepts.forEach(concept => {
              const termsToSearch = [];
              if (concept.name && concept.name.trim() !== "") {
                termsToSearch.push(concept.name.trim());
              }
              if (concept.aliases && concept.aliases.length > 0) {
                concept.aliases.forEach(alias => {
                  if (alias && alias.trim() !== "") {
                    termsToSearch.push(alias.trim());
                  }
                });
              }
              let foundInText = false;
              for (const term of termsToSearch) {
                const escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const regex = new RegExp(`\\b${escapedTerm}\\b`, 'i');
                if ((scene.synopsis && regex.test(scene.synopsis)) || (scene.content && regex.test(scene.content))) {
                  foundInText = true;
                  break;
                }
              }
              if (foundInText) {
                autoDetectedConceptIds.add(concept.id);
              }
            });
            autoDetectedConceptIds.forEach(id => conceptIdsForPromptFromThisScene.add(id));
          }

          if (scene.context && scene.context.length > 0) {
            scene.context.forEach(id => conceptIdsForPromptFromThisScene.add(id));
          }
          
          // Add these to the overall relevantConceptIds for the prompt string
          conceptIdsForPromptFromThisScene.forEach(id => relevantConceptIds.add(id));
        }
      });
    }
  } else if (concepts) { // Fallback for novelOutline or if target data is missing, include all concepts
    concepts.forEach(c => relevantConceptIds.add(c.id));
  }

  let details = "";
  let conceptsIncludedCount = 0;

  if (concepts && concepts.length > 0 && relevantConceptIds.size > 0) {
    const relevantConceptObjects = concepts
      .filter(c => relevantConceptIds.has(c.id))
      .sort((a, b) => {
        // Ascending sort by priority. Undefined/null/NaN priorities are treated as lowest (Infinity).
        const prioA = typeof a.priority === 'number' && !isNaN(a.priority) ? a.priority : Infinity;
        const prioB = typeof b.priority === 'number' && !isNaN(b.priority) ? b.priority : Infinity;
        return prioA - prioB;
      });

    if (relevantConceptObjects.length > 0) {
      details = "CONCEPTS:\n";
      relevantConceptObjects.forEach(concept => {
        conceptsIncludedCount++;
        details += `  Name: ${concept.name || 'Unnamed Concept'}\n`;
        if (concept.aliases && concept.aliases.length > 0) {
          details += `    Aliases: ${concept.aliases.join(', ')}\n`;
        }
        if (concept.description) {
          const desc = trimDescription ? concept.description.substring(0, 100) + (concept.description.length > 100 ? '...' : '') : concept.description;
          details += `    Description: ${desc.replace(/\n/g, '\n      ')}\n`;
        }
        details += "\n";
      });
    }
  }
  
  if (conceptsIncludedCount === 0) return "";
  return details;
}

function buildStructuralOutline(
  actOrder, acts, chapters, scenes,
  targetChapterId, targetSceneId,
  includeSynopses = true,
  includeSceneText = false, 
  focusPreviousChapterOnly = false, 
  allPreviousChapterSynopses = false, 
  currentChapterStructureOnly = false 
) {
  let outline = "";

  // The L1 sceneText strategy (includeSceneText=true) has specific logic.
  // Other strategies (novelOutline) or simplified calls will use the more generic block below.
  if (includeSceneText && targetSceneId && targetChapterId && chapters && acts && scenes && actOrder) {
    let precedingScenesContent = "";
    const allSceneIdsInOrder = [];
    const sceneToChapterMap = {}; // Helper to find chapter for a scene
    const sceneToActMap = {}; // Helper to find act for a scene

    actOrder.forEach(actId => {
      const act = acts[actId];
      if (act && act.chapterOrder) {
        act.chapterOrder.forEach(chapId => {
          const chapter = chapters[chapId];
          if (chapter && chapter.sceneOrder) {
            chapter.sceneOrder.forEach(sceneId => {
              allSceneIdsInOrder.push(sceneId);
              sceneToChapterMap[sceneId] = chapId;
              sceneToActMap[sceneId] = actId;
            });
          }
        });
      }
    });

    const targetSceneGlobalIndex = allSceneIdsInOrder.indexOf(targetSceneId);

    if (targetSceneGlobalIndex === -1) { // Target scene not found in the order
        console.warn(`Target scene ${targetSceneId} not found in ordered list of scenes.`);
        // Potentially return a minimal outline or an error indicator
    }

    if (targetSceneGlobalIndex > 0) {
      precedingScenesContent = "PRECEDING SCENES (FULL TEXT AND SYNOPSIS):\n";
      let scenesAddedCount = 0;
      for (let i = 0; i < targetSceneGlobalIndex; i++) {
        const prevSceneId = allSceneIdsInOrder[i];
        const sceneObj = scenes[prevSceneId];
        if (sceneObj) {
          const chapIdForScene = sceneToChapterMap[prevSceneId];
          const actIdForScene = sceneToActMap[prevSceneId];
          const sceneChapter = chapIdForScene ? chapters[chapIdForScene] : null;
          const sceneAct = actIdForScene ? acts[actIdForScene] : null;

          if (sceneAct) precedingScenesContent += `Act: ${sceneAct.name || 'Unnamed Act'}\n`;
          if (sceneChapter) precedingScenesContent += `  Chapter: ${sceneChapter.name || 'Unnamed Chapter'}\n`;
          precedingScenesContent += `    Scene: ${sceneObj.name || 'Unnamed Scene'}\n`;
          if (sceneObj.synopsis) {
            precedingScenesContent += `      Synopsis: ${sceneObj.synopsis.replace(/\n/g, '\n        ')}\n`;
          } else {
            precedingScenesContent += `      Synopsis: (No synopsis for this scene)\n`;
          }
          if (sceneObj.content?.trim()) {
            precedingScenesContent += `      --- Start Scene Text ---\n${sceneObj.content.replace(/\n/g, '\n        ')}\n      --- End Scene Text ---\n`;
          } else {
            precedingScenesContent += `      (No content for this scene)\n`;
          }
          precedingScenesContent += "\n";
          scenesAddedCount++;
        }
      }
      if (scenesAddedCount > 0) {
        outline += precedingScenesContent + "---\n\n";
      }
    }
    
    // Indication of the current chapter and scene being written
    const currentChapter = chapters[targetChapterId];
    const actOfCurrentChapter = Object.values(acts).find(a => a.chapterOrder?.includes(targetChapterId));
    outline += `TARGET SCENE LOCATION:\n`;
    if (actOfCurrentChapter) outline += `Act: ${actOfCurrentChapter.name || 'Unnamed Act'}\n`;
    if (currentChapter) outline += `  Chapter: ${currentChapter.name || 'Unnamed Chapter'}\n`;
    const targetSceneObj = scenes[targetSceneId];
    if (targetSceneObj) {
        outline += `    Scene: ${targetSceneObj.name || 'Unnamed Scene'} (This is the scene to write - see CURRENT SCENE TO WRITE)\n`;
    } else {
        outline += `    Scene: (Target scene details not found - this is the scene to write)\n`;
    }
    
    return outline.trim();
  }

  // Fallback for novelOutline strategy (or if includeSceneText is false, which means it's not L1 sceneText)
  // This builds a general structural outline with synopses if requested.
  let processingCompletedOuter = false;
  for (const actId of actOrder) {
    if (processingCompletedOuter) break;
    const act = acts[actId];
    if (!act) continue;
    outline += `Act: ${act.name || 'Unnamed Act'}\n`;
    if (act.chapterOrder) {
      for (const chapId of act.chapterOrder) {
        if (processingCompletedOuter && chapId !== targetChapterId) continue;
        const chapter = chapters[chapId];
        if (!chapter) continue;
        outline += `  Chapter: ${chapter.name || 'Unnamed Chapter'}\n`;
        if (chapter.sceneOrder) {
          for (const sceneIdInOrder of chapter.sceneOrder) {
            const scene = scenes[sceneIdInOrder];
            if (!scene) continue;
            outline += `    Scene: ${scene.name || 'Unnamed Scene'}\n`;
            if (includeSynopses && scene.synopsis) {
              outline += `      Synopsis: ${scene.synopsis.replace(/\n/g, '\n        ')}\n`;
            }
            // No full scene text in this general outline builder path
            if (targetSceneId && sceneIdInOrder === targetSceneId) {
              processingCompletedOuter = true; 
              break;
            }
          }
        }
        if (processingCompletedOuter && chapId === targetChapterId && targetSceneId) break; 
      }
    }
    if (processingCompletedOuter && acts[actId]?.chapterOrder.includes(targetChapterId) && targetSceneId) break;
  }
  return outline.trim();
}
