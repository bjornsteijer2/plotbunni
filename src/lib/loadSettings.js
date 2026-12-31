// Reads the stored settings and brings ones saved by older versions up to date.
import { v4 as uuidv4 } from 'uuid';
import { defaultLightPreset, defaultDarkPreset } from '../data/themePresets.js';

export const DEFAULT_FONT_FAMILY = 'Inter';
export const DEFAULT_FONT_SIZE = 16; // in pixels
const APP_ID = "PLOTBUNNI";
export const SETTINGS_STORAGE_KEY = `${APP_ID}_Settings`;

export const DEFAULT_ENDPOINT_VALUES = {
  endpointUrl: 'https://api.lyonade.net/v1/chat/completions',
  apiToken: '',
  modelName: 'default',
  contextLength: 10512,
  maxOutputTokens: 1024,
  // New Optional Parameters
  temperature: 0.7,
  top_p: 1.0,
  presence_penalty: 0.0,
  frequency_penalty: 0.0,
  logit_bias: '', // JSON string representation
  logprobs: false,
  top_logprobs: null, // Integer or null
  stop: '', // String or JSON string array
  seed: null, // Integer or null
};

// Old endpoint values for migration
export const OLD_ENDPOINT_URLS = ['https://mistral.lyonade.net/v1/chat/completions', 'https://violet.lyonade.net/v1/chat/completions'];

export const createDefaultProfile = () => ({
  id: uuidv4(),
  name: 'Default',
  useCustomEndpoint: false,
  ...DEFAULT_ENDPOINT_VALUES,
});

export const TASK_KEYS = {
  PLANNER_OUTLINE: 'plannerOutlineWriting',
  SYNOPSIS: 'synopsisWriting',
  SCENE_TEXT: 'sceneTextWriting',
  CHAT: 'chatting',
  NOVEL_DESC: 'novelDescriptionWriting',
  CONCEPT_DESC: 'conceptDescriptionWriting', // New task key
  SUMMARY: 'sceneSummary',
  CONTINUITY: 'continuityCheck',
};

export const DEFAULT_AI_HORDE_SETTINGS = {
  apiKey: '',              // '' means anonymous access (sent as '0000000000')
  useCommunityKey: true,   // when true, uses developer's shared key from .env
  selectedModelId: null,   // full model ID string for API calls
  selectedModelName: null, // clean display name
  contextLength: 4096,     // derived from workers on model selection
  maxOutputTokens: 512,    // derived from workers on model selection
  useGlobally: false,      // when true, overrides ALL tasks to use AI Horde
};

export const DEFAULT_TASK_PROMPTS = {
  [TASK_KEYS.NOVEL_DESC]: "Write a synopsis for this novel in 1 to 2 paragraphs: the protagonist, their goal, the central conflict and the stakes. Use the details provided and keep to the stated genre and tone. Output only the synopsis, with no title or label.",
  [TASK_KEYS.SYNOPSIS]: "Write a synopsis for the current scene in 2 to 4 sentences: who is involved, what happens, and what changes by the end. Keep it consistent with the outline and concepts. If the scene has no synopsis yet, propose the event that logically comes next. Output only the synopsis.",
  [TASK_KEYS.SCENE_TEXT]: "Write the full prose for the current scene, following its synopsis. Cover only the events in that synopsis; do not move on to later events. Continue naturally from the preceding scenes without repeating or recapping them. Match the established point of view, tense, tone and character voices. Show events through action and dialogue rather than summary. Output only the story text, with no title or commentary.",
  [TASK_KEYS.CHAT]: "Engage in a helpful conversation about the novel, offering ideas, answering questions, or discussing plot points.",
  [TASK_KEYS.SUMMARY]: "Summarise this scene in under 100 words: who is present, what happens and what changes. Output only the summary.",
  [TASK_KEYS.CONTINUITY]: "List statements in the scene that contradict the concepts or earlier events. Reply with a JSON list of objects with quote, conflictsWith and explanation. Reply [] if there are none.",
  [TASK_KEYS.CONCEPT_DESC]: "Write a concise description of this concept in under 150 words. State concrete facts a writer needs for consistency: appearance or nature, personality or function, relationships and role in the story. Do not contradict existing concepts. Output only the description.",
  [TASK_KEYS.PLANNER_OUTLINE]:
    `Create a plot outline based on the novel synopsis provided. Use plain text, no markdown. Indent with 4 spaces per level: act (none), chapter (4), scene (8), scene synopsis (12). Number acts and chapters consecutively. Output only the outline, with no introduction or closing remarks.

Act 1: The Beginning
    Chapter 1: A New Dawn
        Scene 1: Sunrise
            The sun rises over the sleepy town.`,
};

// Earlier defaults. A saved prompt still equal to one was never edited, so it follows the new default.
export const PREVIOUS_DEFAULT_PROMPTS = {
  [TASK_KEYS.NOVEL_DESC]: ["Write the synopsis for my novel. Don't include title or any other text or labels!"],
  [TASK_KEYS.SYNOPSIS]: ["write the synopsis for the next chapter scene. Do not write the chapter or scene title.", "write the synopsis for the next chapter scene."],
  [TASK_KEYS.SCENE_TEXT]: ["Based on the provided scene synopsis and context, write the full text for this scene. Do not write the chapter or scene title.", "Based on the provided scene synopsis and context, write the full text for this scene."],
  [TASK_KEYS.CONCEPT_DESC]: ["Based on the provided concept name and details, write a compelling description for this concept. Focus on its key attributes and role. Do not write the concept name or any other labels."],
  [TASK_KEYS.PLANNER_OUTLINE]:
    [`Generate a comprehensive plot outline for a new novel based on the synopsis above. NO markdown, plaintext only!
Use indentation (tabs or spaces) to define acts, chapters, and scenes. Example: Act (no indent), Chapter (1 indent), Scene (2 indents), Synopsis (3 indents). Example format:
Act 1: The Beginning
    Chapter 1: A New Dawn
        Scene 1: Sunrise
            The sun rises over the sleepy town.
            Birds begin to chirp.
        Scene 2: The Mysterious Letter
            A mysterious letter arrives.
    Chapter 2: The Journey Starts
        Scene 1: Packing Up
            Our hero packs their bags.
Act 2: The Middle
    Chapter 3: Challenges
        Scene 1: The First Obstacle
            A difficult challenge is presented.
Act 1: The Beginning
    Chapter 4: A New Dawn
        Scene 1: Sunrise
            The sun rises over the sleepy town.
            Birds begin to chirp.
        Scene 2: The Mysterious Letter
            A mysterious letter arrives.
    Chapter 5: The Journey Starts
        Scene 1: Packing Up
            Our hero packs their bags.
Act 2: The Middle
    Chapter 6: Challenges
        Scene 1: The First Obstacle
            A difficult challenge is presented.`],
};

export const createDefaultTaskSettings = (defaultProfileId = null) => ({
  [TASK_KEYS.PLANNER_OUTLINE]: {
    profileId: defaultProfileId,
    prompt: DEFAULT_TASK_PROMPTS[TASK_KEYS.PLANNER_OUTLINE],
    useAiHorde: false,
  },
  [TASK_KEYS.SYNOPSIS]: {
    profileId: defaultProfileId,
    prompt: DEFAULT_TASK_PROMPTS[TASK_KEYS.SYNOPSIS],
    useAiHorde: false,
  },
  [TASK_KEYS.SCENE_TEXT]: {
    profileId: defaultProfileId,
    prompt: DEFAULT_TASK_PROMPTS[TASK_KEYS.SCENE_TEXT],
    useAiHorde: false,
  },
  [TASK_KEYS.CHAT]: {
    profileId: defaultProfileId,
    prompt: DEFAULT_TASK_PROMPTS[TASK_KEYS.CHAT],
    useAiHorde: false,
  },
  [TASK_KEYS.NOVEL_DESC]: {
    profileId: defaultProfileId,
    prompt: DEFAULT_TASK_PROMPTS[TASK_KEYS.NOVEL_DESC],
    useAiHorde: false,
  },
  [TASK_KEYS.CONCEPT_DESC]: {
    profileId: defaultProfileId,
    prompt: DEFAULT_TASK_PROMPTS[TASK_KEYS.CONCEPT_DESC],
    useAiHorde: false,
  },
  [TASK_KEYS.SUMMARY]: {
    profileId: defaultProfileId,
    prompt: DEFAULT_TASK_PROMPTS[TASK_KEYS.SUMMARY],
    useAiHorde: false,
  },
  [TASK_KEYS.CONTINUITY]: {
    profileId: defaultProfileId,
    prompt: DEFAULT_TASK_PROMPTS[TASK_KEYS.CONTINUITY],
    useAiHorde: false,
  }
});

export const loadSettings = (storage) => {
  try {
    const storedSettings = storage.getItem(SETTINGS_STORAGE_KEY);
    if (storedSettings) {
      const parsed = JSON.parse(storedSettings);
      // Basic validation/migration
      const validProfiles = (parsed.endpointProfiles && Array.isArray(parsed.endpointProfiles) && parsed.endpointProfiles.length > 0)
        ? parsed.endpointProfiles
        : [createDefaultProfile()];

      const defaultProfileIdForTasks = validProfiles[0].id;

      let taskSettings = parsed.taskSettings || createDefaultTaskSettings(defaultProfileIdForTasks);

      // Ensure all task keys exist and have valid profile IDs
      Object.values(TASK_KEYS).forEach(taskKey => {
        if (!taskSettings[taskKey]) {
          taskSettings[taskKey] = {
            profileId: defaultProfileIdForTasks,
            prompt: DEFAULT_TASK_PROMPTS[taskKey] || "",
            useAiHorde: false,
          };
        } else {
          if (!taskSettings[taskKey].profileId || !validProfiles.find(p => p.id === taskSettings[taskKey].profileId)) {
            taskSettings[taskKey].profileId = defaultProfileIdForTasks;
          }
          if (typeof taskSettings[taskKey].prompt !== 'string') {
            taskSettings[taskKey].prompt = DEFAULT_TASK_PROMPTS[taskKey] || "";
          }
          const savedPrompt = taskSettings[taskKey].prompt.replace(/\r\n/g, '\n');
          if (PREVIOUS_DEFAULT_PROMPTS[taskKey]?.some(old => old.replace(/\r\n/g, '\n') === savedPrompt)) {
            taskSettings[taskKey].prompt = DEFAULT_TASK_PROMPTS[taskKey];
          }
          // Migrate: add useAiHorde if missing
          if (typeof taskSettings[taskKey].useAiHorde !== 'boolean') {
            taskSettings[taskKey].useAiHorde = false;
          }
        }
      });

      // Load AI Horde settings with migration defaults
      const aiHordeSettings = parsed.aiHordeSettings
        ? { ...DEFAULT_AI_HORDE_SETTINGS, ...parsed.aiHordeSettings }
        : { ...DEFAULT_AI_HORDE_SETTINGS };

      return {
        endpointProfiles: validProfiles,
        activeProfileId: validProfiles.find(p => p.id === parsed.activeProfileId)?.id || defaultProfileIdForTasks,
        themeMode: parsed.themeMode || 'system',
        userLightColors: parsed.userLightColors || { ...defaultLightPreset.colors },
        userDarkColors: parsed.userDarkColors || { ...defaultDarkPreset.colors },
        fontFamily: parsed.fontFamily || DEFAULT_FONT_FAMILY,
        fontSize: parsed.fontSize || DEFAULT_FONT_SIZE,
        taskSettings: taskSettings,
        systemPrompt: parsed.systemPrompt || "You are an experienced creative writing assistant",
        showAiFeatures: parsed.showAiFeatures !== undefined ? parsed.showAiFeatures : true,
        language: parsed.language || 'en', // Load language
        savedPrompts: parsed.savedPrompts || [],
        aiHordeSettings,
      };
    }
  } catch (error) {
    console.error("Error loading settings from localStorage:", error);
  }
  // Return default structure if loading fails or no settings found
  const defaultProfiles = [createDefaultProfile()];
  const defaultProfileId = defaultProfiles[0].id;
  return {
    endpointProfiles: defaultProfiles,
    activeProfileId: defaultProfileId,
    themeMode: 'system',
    userLightColors: { ...defaultLightPreset.colors },
    userDarkColors: { ...defaultDarkPreset.colors },
    fontFamily: DEFAULT_FONT_FAMILY,
    fontSize: DEFAULT_FONT_SIZE,
    taskSettings: createDefaultTaskSettings(defaultProfileId),
    systemPrompt: "You are an experienced creative writing assistant",
    showAiFeatures: true,
    language: 'en', // Default language if loading fails
    savedPrompts: [],
    aiHordeSettings: { ...DEFAULT_AI_HORDE_SETTINGS },
  };
};
