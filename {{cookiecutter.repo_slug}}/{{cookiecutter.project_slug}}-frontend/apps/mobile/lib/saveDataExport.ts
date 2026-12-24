import { dataExportPath } from '@{{ cookiecutter.repo_slug }}/api'

import { apiOrigin } from './config'
import { sessionHeaders } from './session'
import { Directory, File, Paths } from 'expo-file-system'
import { Platform, Share } from 'react-native'

// What Android's folder picker rejects with when it is closed with nothing picked.
const CANCELLED = 'ERR_PICKER_CANCELLED'

/** Where they want it, or null for nowhere. */
async function pickedFolder(): Promise<Directory | null> {
  try {
    return await Directory.pickDirectoryAsync()
  } catch (error) {
    if ((error as { code?: string }).code === CANCELLED) return null
    throw error
  }
}

/**
 * Downloads the copy `id` and hands it to the phone: iOS's share sheet, which saves files too, or a folder picked on
 * Android, whose own sheet React Native can give no file. Answers whether this saved it, which iOS's sheet says
 * itself. The app keeps none: it holds everything about them.
 */
export async function saveDataExport(id: string, readyAt: string): Promise<boolean> {
  const file = new File(Paths.cache, `export-${readyAt.slice(0, 10)}.zip`)
  try {
    const headers = await sessionHeaders()
    await File.downloadFileAsync(`${apiOrigin()}${dataExportPath(id)}`, file, { headers, idempotent: true })
    if (Platform.OS === 'ios') {
      await Share.share({ url: file.uri })
      return false
    }
    const folder = await pickedFolder()
    if (folder) await file.copy(folder, { overwrite: true })
    return folder !== null
  } finally {
    if (file.exists) file.delete()
  }
}
