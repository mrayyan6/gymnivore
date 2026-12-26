import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { DEFAULT_SETTINGS } from './account'
import { today } from './dates'
import { change, db, userId } from './db'
import { registerOwn } from '@/data/own'
import type { OwnExercise, Row, TableName, Tables, UserSettings } from '@/data/types'

const live = <T extends Row>(rows: T[]) => rows.filter((r) => !r.deleted)
/** All rows of a table that are not deleted. Updates by itself. undefined while loading. */
export const useRows = <K extends TableName>(table: K): Tables[K][] | undefined => useLiveQuery(async () => live((await db().table(table).toArray()) as Tables[K][]), [table])
export const useSettings = (): UserSettings | undefined => useLiveQuery(async () => (await db().user_settings.get(userId())) ?? ({ ...DEFAULT_SETTINGS, id: userId(), user_id: userId(), updated_at: '', deleted: false } as UserSettings))
export const updateSettings = (patch: Partial<UserSettings>) =>
  change('user_settings', userId(), patch.kcal_target !== undefined && patch.kcal_target_set_on === undefined ? { ...patch, kcal_target_set_on: today() } : patch)

/** Makes the user's own exercises known before any screen is drawn. False until then. */
export function useOwnExercises(): boolean {
  const rows = useLiveQuery(async () => (await db().my_exercises.toArray()) as OwnExercise[])
  // While drawing on purpose: the screens below read the names in this same pass.
  return useMemo(() => { if (rows) registerOwn(rows); return Boolean(rows) }, [rows])
}
