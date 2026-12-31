import { savable } from './chatHistory.js';

// Helper function to generate UUID, with fallback for older browsers
function generateUUID() {
  if (crypto && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Basic fallback UUID generator (not cryptographically secure, but sufficient for unique IDs)
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

const DB_NAME = 'PlothareDB';
const STORE_NAME = 'ProjectDataStore'; // This store will hold novel data and metadata
const DB_VERSION = 3; // Incremented DB_VERSION for potential schema changes if any (though structure is mostly key-value)

const NOVELS_METADATA_KEY = 'novelsMetadata'; // Key for the array of novel metadata objects

let dbPromise;

function openDB() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      // If upgrading from a version where NOVELS_METADATA_KEY might not exist,
      // we could initialize it here, but it's better handled by getAllNovelMetadata if it returns undefined.
    };

    request.onsuccess = (event) => {
      resolve(event.target.result);
    };

    request.onerror = (event) => {
      console.error('IndexedDB error:', event.target.error);
      reject(event.target.error);
    };
  });
  // A failed open is not kept, so that "Try again" opens anew.
  dbPromise.catch(() => { dbPromise = undefined; });
  return dbPromise;
}

// Internal generic get/set/del functions
async function _idbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = (event) => {
      console.error(`Error getting item with key ${key}:`, event.target.error);
      reject(event.target.error);
    };
  });
}

async function _idbSet(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.put(value, key);
    // A write is only safe once the transaction commits: a full disk can abort it after put succeeds.
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = transaction.onerror = () => {
      console.error(`Error setting item with key ${key}:`, transaction.error);
      reject(transaction.error || new Error('The storage write was aborted.'));
    };
  });
}

async function _idbDel(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => {
      console.error(`Error deleting item with key ${key}:`, transaction.error);
      reject(transaction.error || new Error('The storage write was aborted.'));
    };
  });
}

// Read and write the metadata list in one transaction, so concurrent saves can't drop each other's changes.
async function updateMetadataList(update) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(NOVELS_METADATA_KEY);
    request.onsuccess = () => store.put(update(request.result || []), NOVELS_METADATA_KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Storage failed.'));
    transaction.onabort = () => reject(transaction.error || new Error('The storage write was aborted.'));
  });
}

// --- Public API for Novel Management ---

/**
 * Generates a key for storing a specific novel's data.
 * @param {string} novelId - The ID of the novel.
 * @returns {string} The IndexedDB key for the novel's data.
 */
function getNovelDataKey(novelId) {
  return `novel_data_${novelId}`;
}

// Per-novel records kept beside the novel data.
export const EXTRA_KINDS = ['versions', 'chat', 'summaries'];

export async function getExtra(novelId, kind) {
  return await _idbGet(`${kind}_${novelId}`);
}

export async function setExtra(novelId, kind, value) {
  await _idbSet(`${kind}_${novelId}`, value);
}

/**
 * Fetches the metadata for all novels.
 * @returns {Promise<Array<{id: string, name: string, lastModified: string, synopsis: string, coverImage: string|null}>>} A promise that resolves to an array of novel metadata objects.
 */
export async function getAllNovelMetadata() {
  const metadata = await _idbGet(NOVELS_METADATA_KEY);
  return metadata || []; // Return empty array if no metadata found
}

/**
 * Persists the entire novel metadata array back to IndexedDB.
 * Used internally and for one-time migration passes.
 * @param {Array} metadataList - The full array of novel metadata objects to save.
 * @returns {Promise<void>}
 */
export async function saveAllNovelMetadata(metadataList) {
  await _idbSet(NOVELS_METADATA_KEY, metadataList);
}

/**
 * Fetches the complete data for a specific novel.
 * @param {string} novelId - The ID of the novel.
 * @returns {Promise<Object|undefined>} A promise that resolves to the novel's data object, or undefined if not found.
 */
export async function getNovelData(novelId) {
  if (!novelId) {
    console.error("getNovelData: novelId is required.");
    return undefined;
  }
  const novelKey = getNovelDataKey(novelId);
  return await _idbGet(novelKey);
}

/**
 * Saves the complete data for a specific novel. Also updates the lastModified timestamp in metadata.
 * @param {string} novelId - The ID of the novel.
 * @param {Object} novelData - The novel's data object to save.
 * @returns {Promise<void>}
 */
export async function saveNovelData(novelId, novelData) {
  if (!novelId) {
    console.error("saveNovelData: novelId is required.");
    return;
  }
  const novelKey = getNovelDataKey(novelId);
  await _idbSet(novelKey, novelData);

  // Update lastModified, synopsis, and coverImage in metadata so the grid
  // view never needs to fetch full novel data just to display a card.
  await updateMetadataList(list => list.map(meta => meta.id !== novelId ? meta : {
    ...meta,
    lastModified: new Date().toISOString(),
    synopsis: novelData.synopsis ?? meta.synopsis ?? '',
    coverImage: novelData.coverImage !== undefined ? novelData.coverImage : (meta.coverImage ?? null),
  }));
}

/**
 * Creates a new novel with a given name.
 * Initializes its metadata and empty data structure.
 * @param {string} novelName - The name for the new novel.
 * @returns {Promise<{id: string, name: string, lastModified: string}>} A promise that resolves to the new novel's metadata.
 */
export async function createNovel(novelName) {
  if (!novelName || novelName.trim() === "") {
    throw new Error("Novel name cannot be empty.");
  }

  const novelId = generateUUID();
  const now = new Date().toISOString();

  const newNovelMetadata = {
    id: novelId,
    name: novelName.trim(),
    lastModified: now,
    synopsis: '',
    coverImage: null,
  };

  // Add to metadata list
  await updateMetadataList(list => [...list, newNovelMetadata]);

  // Create initial empty data for the novel using the factory from models.js
  // This ensures all default fields, including new ones like authorName, synopsis, coverImage, are set.
  const { createNovelData } = await import('../data/models.js'); // Dynamically import to use it
  const initialNovelData = createNovelData({ id: novelId }); // Pass ID for consistency if needed by createNovelData
  
  // Remove the creation/last_modified dates from the initialNovelData if they are meant to be purely managed by DataContext
  // or ensure createNovelData doesn't set them if they are not part of the DB schema for novel data itself.
  // For now, assuming createNovelData provides the correct structure for storage.
  try {
    await _idbSet(getNovelDataKey(novelId), initialNovelData);
  } catch (error) {
    // No entry without its text.
    await updateMetadataList(list => list.filter(meta => meta.id !== novelId));
    throw error;
  }

  return newNovelMetadata;
}

/**
 * Updates the metadata for a specific novel (e.g., renaming).
 * @param {string} novelId - The ID of the novel to update.
 * @param {Partial<{name: string}>} metadataUpdates - An object containing the metadata fields to update.
 * @returns {Promise<void>}
 */
export async function updateNovelMetadata(novelId, metadataUpdates) {
  if (!novelId) {
    console.error("updateNovelMetadata: novelId is required.");
    return;
  }
  await updateMetadataList(list => list.map(meta => meta.id !== novelId ? meta : {
    ...meta,
    ...metadataUpdates,
    lastModified: new Date().toISOString(), // Always update lastModified
  }));
}

/**
 * Deletes a novel, including its data and metadata entry.
 * @param {string} novelId - The ID of the novel to delete.
 * @returns {Promise<void>}
 */
export async function deleteNovel(novelId) {
  if (!novelId) {
    console.error("deleteNovel: novelId is required.");
    return;
  }
  // Delete novel data
  await _idbDel(getNovelDataKey(novelId));
  for (const kind of EXTRA_KINDS) await _idbDel(`${kind}_${novelId}`);

  // Remove from metadata list
  await updateMetadataList(list => list.filter(meta => meta.id !== novelId));
}

// The chat of a novel. Older versions kept it in localStorage: that is moved here on first use.
export const loadChat = async (novelId, placeholder) => {
  const saved = await getExtra(novelId, 'chat');
  if (saved !== undefined) return saved;
  const keys = [`plotbunni_chat_messages_${novelId}`, `plothare_chat_messages_${novelId}`];
  const old = keys.map((key) => localStorage.getItem(key)).find(Boolean);
  const messages = old ? savable(JSON.parse(old), placeholder) : [];
  if (old) await setExtra(novelId, 'chat', messages);
  keys.forEach((key) => localStorage.removeItem(key));
  return messages;
};
