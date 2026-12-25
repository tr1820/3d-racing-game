/** Fixed simulation tick, seconds. Race time = ticks * DT. */
export const TICK_HZ = 120;
export const DT = 1 / TICK_HZ;

/** The ghost recorder stores one sample every this many ticks (30 Hz). */
export const GHOST_SAMPLE_TICKS = 4;
export const GHOST_SAMPLE_HZ = TICK_HZ / GHOST_SAMPLE_TICKS;

/** Numbers per ghost sample: x, y, z, yaw, pitch, roll, progress. */
export const GHOST_STRIDE = 7;

/**
 * Bump whenever car physics or surface values change in a way that affects lap
 * times. Records carry the version they were driven with, and records from
 * another version are ignored.
 */
export const SIM_VERSION = 3;

/** Seconds of countdown before the race clock starts. */
export const COUNTDOWN_SECONDS = 3;
