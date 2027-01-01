import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { autoPreamp, graphicFilters, PRESETS, type Filter, type ParametricProfile } from '../audio/eq'

export type SoundMode = 'normal' | 'bass' | 'voice' | 'night'
export const SOUND_MODES: { id: SoundMode; name: string; preset: string }[] = [
  { id: 'normal', name: 'Normal', preset: 'flat' },
  { id: 'bass', name: 'Bass', preset: 'bass' },
  { id: 'voice', name: 'Voice', preset: 'voice' },
  { id: 'night', name: 'Night', preset: 'night' },
]

export type GestureAction = 'none' | 'toggle' | 'next' | 'prev' | 'like' | 'art'
export const GESTURE_ACTIONS: { id: GestureAction; name: string }[] = [
  { id: 'none', name: 'Nothing' },
  { id: 'toggle', name: 'Play / pause' },
  { id: 'next', name: 'Next track' },
  { id: 'prev', name: 'Previous track' },
  { id: 'like', name: 'Like' },
  { id: 'art', name: 'Original / dithered cover' },
]

export interface CustomPreset {
  id: string
  name: string
  gains: number[]
}

export interface SettingsState {
  eqEnabled: boolean
  gains: number[]
  presetId: string | null
  customPresets: CustomPreset[]
  /** Imported AutoEq / parametric profile, used instead of the graphic EQ when set. */
  profile: (ParametricProfile & { name: string }) | null
  autoPreamp: boolean
  preampDb: number
  crossfeed: number
  balance: number
  mono: boolean
  ditherBits: 0 | 16 | 24
  volume: number
  /** 0 = original file (lossless). Otherwise transcode (see transcodeFormat) at this kbps. */
  maxBitRate: number
  matchSampleRate: boolean
  theme: 'system' | 'dark' | 'light'
  /** Your own colours, as #rrggbb. Null = x22's. A background replaces the light/dark theme. */
  colour: string | null
  background: string | null
  /** The player as a turntable. */
  vinyl: boolean
  /** In vinyl mode, lyrics take the title's place. */
  vinylLyrics: boolean
  /** What the record is pressed in. */
  record: 'black' | 'theme' | 'cover'
  /** Bar visualizer in the player and on the widget. */
  visualizer: boolean
  /** Tint the player with a colour taken from the album art. */
  dynamicColor: boolean
  /** Show the real album cover, or redraw it in pastel dither. */
  covers: 'original' | 'dither'
  /** Experimental: apply the EQ to other apps (Android DynamicsProcessing). */
  eqOtherApps: boolean
  /** Experimental: run the page up behind the status bar and around the camera cutout. */
  edgeToEdge: boolean
  /** Check GitHub for a newer x22 once a day (APK). */
  autoUpdateCheck: boolean
  lastUpdateCheck: number | null
  /** First-run welcome finished (or skipped). */
  onboarded: boolean
  /** The iPhone "Add to Home Screen" tip was dismissed. */
  installHintSeen: boolean
  /** Earbud-style gestures on the Now Playing artwork. */
  gestures: { tap: GestureAction; doubleTap: GestureAction; tripleTap: GestureAction; hold: GestureAction }

  setGain: (band: number, db: number) => void
  setGains: (gains: number[], presetId?: string | null) => void
  applyPreset: (id: string) => void
  saveCustom: (name: string) => void
  deleteCustom: (id: string) => void
  setProfile: (p: (ParametricProfile & { name: string }) | null) => void
  set: (patch: Partial<SettingsState>) => void
}

const flat = PRESETS[0].gains

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      eqEnabled: true,
      gains: [...flat],
      presetId: 'flat',
      customPresets: [],
      profile: null,
      autoPreamp: true,
      preampDb: 0,
      crossfeed: 0,
      balance: 0,
      mono: false,
      ditherBits: 0,
      volume: 1,
      maxBitRate: 0,
      matchSampleRate: true,
      theme: 'system',
      colour: null,
      background: null,
      vinyl: false,
      vinylLyrics: false,
      record: 'black',
      covers: 'original',
      dynamicColor: true,
      visualizer: true,
      onboarded: false,
      installHintSeen: false,
      autoUpdateCheck: true,
      lastUpdateCheck: null,
      eqOtherApps: false,
      edgeToEdge: false,
      gestures: { tap: 'toggle', doubleTap: 'next', tripleTap: 'prev', hold: 'like' },

      setGain: (band, db) => {
        const gains = [...get().gains]
        gains[band] = db
        set({ gains, presetId: null })
      },
      setGains: (gains, presetId = null) => set({ gains: [...gains], presetId }),
      applyPreset: (id) => {
        const p = [...PRESETS, ...get().customPresets].find((x) => x.id === id)
        if (p) set({ gains: [...p.gains], presetId: id, eqEnabled: true })
      },
      saveCustom: (name) => {
        const id = `custom-${Date.now().toString(36)}`
        set({ customPresets: [...get().customPresets, { id, name, gains: [...get().gains] }], presetId: id })
      },
      deleteCustom: (id) =>
        set({
          customPresets: get().customPresets.filter((p) => p.id !== id),
          presetId: get().presetId === id ? null : get().presetId,
        }),
      setProfile: (profile) => set({ profile }),
      set: (patch) => set(patch),
    }),
    {
      name: 'x22.settings',
      partialize: (s) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { setGain, setGains, applyPreset, saveCustom, deleteCustom, setProfile, set, ...data } = s
        return data
      },
    },
  ),
)

/** Switch between the real album covers and the dithered ones. */
export const toggleCovers = () =>
  useSettings.setState((s) => ({ covers: s.covers === 'original' ? 'dither' : 'original' }))

/** The filters currently in effect (graphic EQ, imported profile, or none). */
export function activeFilters(s: Pick<SettingsState, 'eqEnabled' | 'gains' | 'profile'>): Filter[] {
  if (!s.eqEnabled) return []
  return s.profile ? s.profile.filters : graphicFilters(s.gains)
}

export function effectivePreamp(s: SettingsState): number {
  const filters = activeFilters(s)
  if (s.autoPreamp) return autoPreamp(filters)
  if (s.profile && s.eqEnabled) return s.profile.preamp
  return s.preampDb
}

export function currentMode(s: Pick<SettingsState, 'presetId' | 'eqEnabled'>): SoundMode | null {
  if (!s.eqEnabled) return 'normal'
  return SOUND_MODES.find((m) => m.preset === s.presetId)?.id ?? null
}
