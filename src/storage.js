/** Best race record per track, kept in localStorage. Never throws. */
import { SIM_VERSION } from './sim/constants.js';

const PREFIX = 'ghostlap.record.';

export function createRecordStore(storage = globalThis.localStorage) {
  const keyOf = (trackId) => PREFIX + trackId;

  function load(trackId, trackVersion) {
    try {
      if (!storage) return null;
      const raw = storage.getItem(keyOf(trackId));
      if (raw == null) return null;
      const rec = JSON.parse(raw);
      if (!rec || typeof rec !== 'object') return null;
      if (rec.trackVersion !== trackVersion) return null;
      if (rec.simVersion !== SIM_VERSION) return null;
      return rec;
    } catch {
      return null;
    }
  }

  function save(record) {
    try {
      if (!storage) return;
      storage.setItem(keyOf(record.trackId), JSON.stringify(record));
    } catch (err) {
      console.warn('Ghost Lap: could not save record', err);
    }
  }

  function clear(trackId) {
    try {
      if (storage) storage.removeItem(keyOf(trackId));
    } catch (err) {
      console.warn('Ghost Lap: could not clear record', err);
    }
  }

  function bestTime(trackId, trackVersion) {
    const rec = load(trackId, trackVersion);
    return rec && typeof rec.totalTime === 'number' ? rec.totalTime : null;
  }

  return { load, save, clear, bestTime };
}

const PROGRESS_KEY = 'ghostlap.progress';
const MEDAL_RANK = { bronze: 1, silver: 2, gold: 3 };
const validMedal = (m) => typeof m === 'string' && Object.prototype.hasOwnProperty.call(MEDAL_RANK, m);

/** Best medal per track, kept in localStorage. Never throws. */
export function createProgressStore(storage = globalThis.localStorage) {
  function readAll() {
    try {
      if (!storage) return {};
      const raw = storage.getItem(PROGRESS_KEY);
      if (raw == null) return {};
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
      const out = {};
      for (const k of Object.keys(obj)) if (validMedal(obj[k])) out[k] = obj[k];
      return out;
    } catch {
      return {};
    }
  }

  function getMedal(trackId) {
    const all = readAll();
    return Object.prototype.hasOwnProperty.call(all, trackId) ? all[trackId] : null;
  }

  function awardMedal(trackId, medal) {
    const all = readAll();
    const have = Object.prototype.hasOwnProperty.call(all, trackId) ? all[trackId] : null;
    if (!validMedal(medal)) return have;
    if (have && MEDAL_RANK[have] >= MEDAL_RANK[medal]) return have;
    all[trackId] = medal;
    try {
      if (storage) storage.setItem(PROGRESS_KEY, JSON.stringify(all));
    } catch (err) {
      console.warn('Ghost Lap: could not save progress', err);
    }
    return medal;
  }

  function clear() {
    try {
      if (storage) storage.removeItem(PROGRESS_KEY);
    } catch (err) {
      console.warn('Ghost Lap: could not clear progress', err);
    }
  }

  return { getMedal, awardMedal, clear };
}

const STUNT_PREFIX = 'ghostlap.stunt.';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function validStuntRecord(r) {
  return !!r && typeof r === 'object' && !Array.isArray(r)
    && typeof r.worldId === 'string'
    && isNum(r.worldVersion) && isNum(r.simVersion) && isNum(r.time)
    && typeof r.date === 'string'
    && !!r.run && typeof r.run === 'object' && Array.isArray(r.run.inputs);
}

/** Best timed run per stunt world, kept in localStorage. Never throws. */
export function createStuntRecordStore(storage = globalThis.localStorage) {
  const keyOf = (worldId) => STUNT_PREFIX + worldId;

  function load(worldId, worldVersion, simVersion) {
    try {
      if (!storage) return null;
      const raw = storage.getItem(keyOf(worldId));
      if (raw == null) return null;
      const rec = JSON.parse(raw);
      if (!validStuntRecord(rec)) return null;
      if (rec.worldVersion !== worldVersion || rec.simVersion !== simVersion) return null;
      return rec;
    } catch {
      return null;
    }
  }

  function save(record) {
    try {
      if (!storage) return;
      storage.setItem(keyOf(record.worldId), JSON.stringify(record));
    } catch (err) {
      console.warn('Ghost Lap: could not save stunt record', err);
    }
  }

  function clear(worldId) {
    try {
      if (storage) storage.removeItem(keyOf(worldId));
    } catch (err) {
      console.warn('Ghost Lap: could not clear stunt record', err);
    }
  }

  return { load, save, clear };
}
