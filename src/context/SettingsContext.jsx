import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import i18n from '../i18n'; // Import i18n instance
import {
  defaultLightPreset,
  defaultDarkPreset,
  lightThemePresets,
  darkThemePresets
} from '../data/themePresets.js';
import {
  SETTINGS_STORAGE_KEY, DEFAULT_FONT_FAMILY, DEFAULT_FONT_SIZE, DEFAULT_ENDPOINT_VALUES, OLD_ENDPOINT_URLS,
  createDefaultProfile, TASK_KEYS, DEFAULT_AI_HORDE_SETTINGS, DEFAULT_TASK_PROMPTS, createDefaultTaskSettings, loadSettings,
} from '../lib/loadSettings.js';

const saveSettings = (settings) => {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.error("Error saving settings to localStorage:", error);
  }
};

// --- Context Definition ---

const SettingsContext = createContext();

export const AVAILABLE_FONTS = [
  { id: 'Inter', name: 'Inter', stack: '"Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"' },
  { id: 'Roboto', name: 'Roboto', stack: '"Roboto", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"' },
  { id: 'OpenSans', name: 'Open Sans', stack: '"Open Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"' },
  { id: 'Lato', name: 'Lato', stack: '"Lato", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"' },
  { id: 'Montserrat', name: 'Montserrat', stack: '"Montserrat", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"' },
  { id: 'SourceSans3', name: 'Source Sans 3', stack: '"Source Sans 3", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"' },
  { id: 'Poppins', name: 'Poppins', stack: '"Poppins", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"' },
];

export const SettingsProvider = ({ children }) => {
  const [endpointProfiles, setEndpointProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState(null);
  const [isLoaded, setIsLoaded] = useState(false);

  // Theme state
  const [themeMode, setThemeModeState] = useState('system'); // 'light', 'dark', 'system'
  const [userLightColors, setUserLightColorsState] = useState({ ...defaultLightPreset.colors });
  const [userDarkColors, setUserDarkColorsState] = useState({ ...defaultDarkPreset.colors });
  const [activeOsTheme, setActiveOsTheme] = useState('light');

  // Font and Size state
  const [fontFamily, setFontFamilyState] = useState(DEFAULT_FONT_FAMILY);
  const [fontSize, setFontSizeState] = useState(DEFAULT_FONT_SIZE);

  // Task settings state
  const [taskSettings, setTaskSettings] = useState(createDefaultTaskSettings());

  // System Prompt state
  const [systemPrompt, setSystemPrompt] = useState("You are an experienced creative writing assistant"); // Updated default initial state

  // AI Features Toggle state
  const [showAiFeatures, setShowAiFeatures] = useState(true);

  // Saved Prompts state
  const [savedPrompts, setSavedPrompts] = useState([]);

  // Language state
  const [language, setLanguageState] = useState('en'); // Default language

  // AI Horde settings state
  const [aiHordeSettings, setAiHordeSettingsState] = useState({ ...DEFAULT_AI_HORDE_SETTINGS });


  // Load settings on initial mount
  useEffect(() => {
    const loaded = loadSettings(localStorage);

    // Check for profiles using the old endpoint URL and update them
    const updatedProfiles = loaded.endpointProfiles.map(profile => {
      const isOldEndpoint = OLD_ENDPOINT_URLS.includes(profile.endpointUrl);

      if (isOldEndpoint) {
        console.log(`Updating profile "${profile.name}" from old Mistral endpoint to new Violet endpoint`);
        return {
          ...DEFAULT_ENDPOINT_VALUES, // Ensure all new defaults are present
          ...profile,
          endpointUrl: DEFAULT_ENDPOINT_VALUES.endpointUrl,
          modelName: DEFAULT_ENDPOINT_VALUES.modelName,
          contextLength: DEFAULT_ENDPOINT_VALUES.contextLength,
          maxOutputTokens: DEFAULT_ENDPOINT_VALUES.maxOutputTokens,
        };
      }
      // Merge defaults for all profiles to ensure new fields are added to existing profiles
      return { ...DEFAULT_ENDPOINT_VALUES, ...profile };
    });

    setEndpointProfiles(updatedProfiles);
    // Ensure activeProfileId is valid or set to the first profile
    const firstProfileId = updatedProfiles.length > 0 ? updatedProfiles[0].id : null;
    setActiveProfileId(loaded.activeProfileId);

    setThemeModeState(loaded.themeMode);
    setUserLightColorsState(loaded.userLightColors);
    setUserDarkColorsState(loaded.userDarkColors);
    setFontFamilyState(loaded.fontFamily || DEFAULT_FONT_FAMILY);
    setFontSizeState(loaded.fontSize || DEFAULT_FONT_SIZE);
    setSystemPrompt(loaded.systemPrompt);
    setShowAiFeatures(loaded.showAiFeatures !== undefined ? loaded.showAiFeatures : true);
    setLanguageState(loaded.language);
    setSavedPrompts(loaded.savedPrompts || []);
    setAiHordeSettingsState(loaded.aiHordeSettings || { ...DEFAULT_AI_HORDE_SETTINGS });

    // Sync i18next with loaded language setting
    if (i18n.language !== loaded.language) {
      i18n.changeLanguage(loaded.language);
    }

    // Ensure task settings have valid profile IDs after profiles are loaded
    const updatedTaskSettings = { ...loaded.taskSettings };
    Object.values(TASK_KEYS).forEach(taskKey => {
      if (!updatedTaskSettings[taskKey] || !updatedTaskSettings[taskKey].profileId || !updatedProfiles.find(p => p.id === updatedTaskSettings[taskKey].profileId)) {
        updatedTaskSettings[taskKey] = {
          ...updatedTaskSettings[taskKey], // keep existing prompt if any
          prompt: updatedTaskSettings[taskKey]?.prompt || DEFAULT_TASK_PROMPTS[taskKey],
          profileId: firstProfileId,
        };
      }
    });
    setTaskSettings(updatedTaskSettings);

    setIsLoaded(true);
  }, []); // Empty dependency array means this runs once on mount

  // Save settings whenever profiles, theme, or task settings change
  useEffect(() => {
    if (isLoaded) {
      saveSettings({
        endpointProfiles,
        activeProfileId,
        themeMode,
        userLightColors,
        userDarkColors,
        fontFamily,
        fontSize,
        taskSettings,
        systemPrompt,
        showAiFeatures,
        language, // Save language
        savedPrompts,
        aiHordeSettings,
      });
    }
  }, [endpointProfiles, activeProfileId, themeMode, userLightColors, userDarkColors, fontFamily, fontSize, taskSettings, systemPrompt, showAiFeatures, language, savedPrompts, aiHordeSettings, isLoaded]); // Add language to dependencies

  // OS theme listener
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => setActiveOsTheme(mediaQuery.matches ? 'dark' : 'light');

    mediaQuery.addEventListener('change', handleChange);
    handleChange(); // Initial check

    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // Apply theme to document
  useEffect(() => {
    if (!isLoaded) return;

    let effectiveColors;
    let isDark;

    if (themeMode === 'light') {
      effectiveColors = userLightColors;
      isDark = false;
    } else if (themeMode === 'dark') {
      effectiveColors = userDarkColors;
      isDark = true;
    } else { // system
      effectiveColors = activeOsTheme === 'dark' ? userDarkColors : userLightColors;
      isDark = activeOsTheme === 'dark';
    }

    // Apply the raw HSL values directly to the CSS variables
    for (const [variable, hslValue] of Object.entries(effectiveColors)) {
      document.documentElement.style.setProperty(`--${variable}`, hslValue);
    }

    // Apply font family and font size
    const selectedFont = AVAILABLE_FONTS.find(f => f.id === fontFamily) || AVAILABLE_FONTS[0];
    document.documentElement.style.setProperty('--font-sans', selectedFont.stack);
    document.documentElement.style.setProperty('--font-size-base', `${fontSize}px`);

    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [themeMode, userLightColors, userDarkColors, activeOsTheme, fontFamily, fontSize, isLoaded]);

  // --- Theme Management Functions ---

  const setThemeMode = useCallback((newMode) => {
    if (['light', 'dark', 'system'].includes(newMode)) {
      setThemeModeState(newMode);
    }
  }, []);

  // --- Font and Size Management Functions ---
  const setFontFamily = useCallback((newFontFamilyId) => {
    if (AVAILABLE_FONTS.some(f => f.id === newFontFamilyId)) {
      setFontFamilyState(newFontFamilyId);
    }
  }, []);

  const setFontSize = useCallback((newFontSize) => {
    const size = parseInt(newFontSize, 10);
    if (!isNaN(size) && size >= 8 && size <= 72) { // Basic validation for font size range
      setFontSizeState(size);
    }
  }, []);


  const updateUserColor = useCallback((mode, variableName, newHslValue) => {
    if (mode === 'light') {
      setUserLightColorsState(prev => ({ ...prev, [variableName]: newHslValue }));
    } else if (mode === 'dark') {
      setUserDarkColorsState(prev => ({ ...prev, [variableName]: newHslValue }));
    }
  }, []);

  const applyPreset = useCallback((mode, presetId) => {
    const presets = mode === 'light' ? lightThemePresets : darkThemePresets;
    const selectedPreset = presets.find(p => p.id === presetId);
    if (selectedPreset) {
      if (mode === 'light') {
        setUserLightColorsState({ ...selectedPreset.colors });
      } else {
        setUserDarkColorsState({ ...selectedPreset.colors });
      }
    }
  }, []);

  const resetThemeToDefault = useCallback((mode) => {
    if (mode === 'light') {
      setUserLightColorsState({ ...defaultLightPreset.colors });
    } else if (mode === 'dark') {
      setUserDarkColorsState({ ...defaultDarkPreset.colors });
    }
  }, []);

  const getAvailablePresets = useCallback((mode) => {
    return mode === 'light' ? lightThemePresets : darkThemePresets;
  }, []);

  const getCurrentColors = useCallback((mode) => {
    return mode === 'light' ? userLightColors : userDarkColors;
  }, [userLightColors, userDarkColors]);

  const getActivePresetId = useCallback((mode) => {
    const currentColors = mode === 'light' ? userLightColors : userDarkColors;
    const availablePresets = mode === 'light' ? lightThemePresets : darkThemePresets;

    const areColorObjectsStringsEqual = (colors1, colors2) => {
      if (!colors1 || !colors2) return false;
      const keys1 = Object.keys(colors1);
      const keys2 = Object.keys(colors2);
      if (keys1.length !== keys2.length) return false;
      if (keys1.length === 0) return true; // Both empty means equal for this purpose

      for (const key of keys1) {
        if (!keys2.includes(key) || colors1[key] !== colors2[key]) {
          return false;
        }
      }
      return true;
    };

    const matchedPreset = availablePresets.find(preset => areColorObjectsStringsEqual(currentColors, preset.colors));
    return matchedPreset ? matchedPreset.id : undefined;
  }, [userLightColors, userDarkColors]);


  // --- Profile Management Functions ---

  const addProfile = useCallback(() => {
    const newProfile = {
      id: uuidv4(),
      name: `New Profile ${endpointProfiles.length + 1}`,
      useCustomEndpoint: false,
      ...DEFAULT_ENDPOINT_VALUES,
    };
    setEndpointProfiles(prev => [...prev, newProfile]);
    setActiveProfileId(newProfile.id); // Select the new profile
  }, [endpointProfiles.length]);

  const removeProfile = useCallback((profileIdToRemove) => {
    setEndpointProfiles(prevProfiles => {
      const remainingProfiles = prevProfiles.filter(p => p.id !== profileIdToRemove);
      let newActiveProfileId = activeProfileId;

      if (activeProfileId === profileIdToRemove) {
        newActiveProfileId = remainingProfiles.length > 0 ? remainingProfiles[0].id : null;
      }

      let finalProfiles = remainingProfiles;
      if (remainingProfiles.length === 0) {
        const defaultProfile = createDefaultProfile();
        finalProfiles = [defaultProfile];
        newActiveProfileId = defaultProfile.id;
      }

      setActiveProfileId(newActiveProfileId);

      // Update taskSettings if the removed profile was used
      setTaskSettings(currentTaskSettings => {
        const updatedTaskSettings = { ...currentTaskSettings };
        let changed = false;
        Object.values(TASK_KEYS).forEach(taskKey => {
          if (updatedTaskSettings[taskKey]?.profileId === profileIdToRemove) {
            updatedTaskSettings[taskKey].profileId = newActiveProfileId; // Fallback to new active/default
            changed = true;
          }
        });
        return changed ? updatedTaskSettings : currentTaskSettings;
      });

      return finalProfiles;
    });
  }, [activeProfileId]);

  const updateProfile = useCallback((profileId, updates) => {
    setEndpointProfiles(prev =>
      prev.map(p => (p.id === profileId ? { ...p, ...updates } : p))
    );
  }, []);

  const resetProfileToDefaults = useCallback((profileId) => {
    setEndpointProfiles(prev =>
      prev.map(p =>
        p.id === profileId
          ? { ...p, ...DEFAULT_ENDPOINT_VALUES, useCustomEndpoint: false } // Keep id and name, reset others
          : p
      )
    );
  }, []);

  const selectProfile = useCallback((profileId) => {
    setActiveProfileId(profileId);
  }, []);

  const getActiveProfile = useCallback(() => {
    return endpointProfiles.find(p => p.id === activeProfileId);
  }, [endpointProfiles, activeProfileId]);

  // --- Task Settings Management Functions ---
  const updateTaskSetting = useCallback((taskKey, settingName, value) => {
    setTaskSettings(prev => {
      if (!prev[taskKey]) {
        console.warn(`Task key "${taskKey}" not found in taskSettings.`);
        return prev;
      }
      return {
        ...prev,
        [taskKey]: {
          ...prev[taskKey],
          [settingName]: value,
        },
      };
    });
  }, []);

  const resetAllTaskPrompts = useCallback(() => {
    setTaskSettings(prev => {
      const newSettings = { ...prev };
      Object.values(TASK_KEYS).forEach(taskKey => {
        if (newSettings[taskKey]) {
          newSettings[taskKey].prompt = DEFAULT_TASK_PROMPTS[taskKey];
        } else {
          // This case should ideally not be hit if initialization is correct
          newSettings[taskKey] = {
            profileId: prev[taskKey]?.profileId || (endpointProfiles.length > 0 ? endpointProfiles[0].id : null), // Keep existing profile or fallback
            prompt: DEFAULT_TASK_PROMPTS[taskKey],
          };
        }
      });
      return newSettings;
    });
    // Also reset the global system prompt
    setSystemPrompt("You are an experienced creative writing assistant");
  }, [endpointProfiles]);

  // --- Saved Prompts Management Functions ---
  const addSavedPrompt = useCallback((name, text) => {
    const trimmedName = name.trim();
    const trimmedText = text.trim();
    if (!trimmedName || !trimmedText) return;
    setSavedPrompts(prev => [...prev, { id: uuidv4(), name: trimmedName, text: trimmedText }]);
  }, []);

  const deleteSavedPrompt = useCallback((id) => {
    setSavedPrompts(prev => prev.filter(p => p.id !== id));
  }, []);

  const updateSavedPrompt = useCallback((id, updates) => {
    setSavedPrompts(prev =>
      prev.map(p => (p.id === id ? { ...p, ...updates } : p))
    );
  }, []);

  const toggleAiFeatures = useCallback(() => {
    setShowAiFeatures(prev => !prev);
  }, []);

  const setLanguage = useCallback((langCode) => {
    // Get available languages directly from the i18n instance's configuration
    const availableLanguages = Object.keys(i18n.options.resources || {});
    if (availableLanguages.includes(langCode)) {
      setLanguageState(langCode);
      i18n.changeLanguage(langCode);
    } else {
      console.warn(`SettingsContext: Attempted to set unsupported language: "${langCode}". Supported languages are: ${availableLanguages.join(', ')}.`);
    }
  }, []); // i18n.options.resources is stable after i18n initialization, so no need to add to deps.

  // --- AI Horde Management Functions ---

  const updateAiHordeSettings = useCallback((updates) => {
    setAiHordeSettingsState(prev => ({ ...prev, ...updates }));
  }, []);

  /**
   * Resolves the endpoint config for a given task key.
   * If the task is set to use AI Horde and a model is selected, returns an
   * AI Horde config shaped like an endpoint profile. Otherwise falls back to
   * the task's assigned profile or the global active profile.
   */
  const resolveEndpointForTask = useCallback((taskKey) => {
    const taskSetting = taskKey ? taskSettings[taskKey] : null;
    const useHorde = aiHordeSettings.useGlobally || taskSetting?.useAiHorde;
    if (useHorde && aiHordeSettings.selectedModelId) {
      let apiToken = aiHordeSettings.apiKey || '0000000000';
      
      // If community key is enabled, use the shared key from .env
      if (aiHordeSettings.useCommunityKey) {
        apiToken = import.meta.env.VITE_AIHORDE_KEY || apiToken;
      }

      return {
        endpointUrl: 'https://oai.aihorde.net/v1/chat/completions',
        apiToken: apiToken,
        modelName: aiHordeSettings.selectedModelId,
        contextLength: aiHordeSettings.contextLength || 4096,
        maxOutputTokens: aiHordeSettings.maxOutputTokens || 512,
        temperature: 0.7,
        top_p: 1.0,
        presence_penalty: 0.0,
        frequency_penalty: 0.0,
        logit_bias: '',
        logprobs: false,
        top_logprobs: null,
        stop: '',
        seed: null,
        _isAiHorde: true,
      };
    }
    const profileId = taskSetting?.profileId || activeProfileId;
    return endpointProfiles.find(p => p.id === profileId) || endpointProfiles[0] || null;
  }, [taskSettings, aiHordeSettings, activeProfileId, endpointProfiles]);

  const value = {
    // Existing profile values
    endpointProfiles,
    activeProfileId,
    isLoaded,
    addProfile,
    removeProfile,
    updateProfile,
    resetProfileToDefaults,
    selectProfile,
    getActiveProfile,
    DEFAULT_ENDPOINT_VALUES,

    // Theme values
    themeMode,
    userLightColors,
    userDarkColors,
    activeOsTheme, // Potentially useful for UI indicators
    setThemeMode,
    updateUserColor,
    applyPreset,
    resetThemeToDefault,
    getAvailablePresets,
    getCurrentColors,
    getActivePresetId,

    // Font and Size values
    fontFamily,
    fontSize,
    setFontFamily,
    setFontSize,
    AVAILABLE_FONTS, // Export for UI dropdown

    // Task settings values
    TASK_KEYS, // Exporting for use in UI components
    taskSettings,
    updateTaskSetting,
    DEFAULT_TASK_PROMPTS, // Exporting for resetting prompts if needed
    resetAllTaskPrompts,

    // System Prompt values
    systemPrompt,
    setSystemPrompt,

    // AI Features Toggle
    showAiFeatures,
    toggleAiFeatures,

    // Language
    language,
    setLanguage,

    // Saved Prompts
    savedPrompts,
    addSavedPrompt,
    deleteSavedPrompt,
    updateSavedPrompt,

    // AI Horde
    aiHordeSettings,
    updateAiHordeSettings,
    resolveEndpointForTask,
  };

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};
