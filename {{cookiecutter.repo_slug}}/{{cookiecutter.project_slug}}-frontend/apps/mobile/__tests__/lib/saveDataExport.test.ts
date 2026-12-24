import { saveDataExport } from '@/lib/saveDataExport'

import { Platform, Share } from 'react-native'

type Kept = { uri: string; exists: boolean; copy: jest.Mock; delete: jest.Mock }

const mockFiles: Kept[] = []
const mockDownload: jest.Mock = jest.fn()
const mockPick = jest.fn()
jest.mock('expo-file-system', () => ({
  File: class {
    static downloadFileAsync(...args: unknown[]): unknown {
      return mockDownload(...args)
    }

    uri: string
    exists = false
    copy = jest.fn(async () => undefined)
    delete = jest.fn()
    constructor(...parts: string[]) {
      this.uri = parts.join('/')
      mockFiles.push(this)
    }
  },
  Directory: { pickDirectoryAsync: () => mockPick() },
  Paths: { cache: 'file:///cache' },
}))
jest.mock('@/lib/config', () => ({ apiOrigin: () => 'https://api.example.test' }))
jest.mock('@/lib/session', () => ({ sessionHeaders: async () => ({ 'X-Session-Token': 'the-token' }) }))

const SHARED = { action: Share.sharedAction, activityType: undefined }
const FOLDER = { uri: 'content://downloads' }
const save = () => saveDataExport('e1', '2026-12-01T10:05:00Z')
const arrives = async (_url: string, file: Kept) => {
  file.exists = true
}

describe('saveDataExport', () => {
  const os = Platform.OS
  const share = jest.spyOn(Share, 'share')

  beforeEach(() => {
    jest.clearAllMocks()
    mockFiles.length = 0
    mockDownload.mockImplementation(arrives)
    mockPick.mockResolvedValue(FOLDER)
    share.mockResolvedValue(SHARED)
  })
  afterEach(() => {
    Platform.OS = os
  })

  it("downloads it as this person's and hands it to iOS's own sheet, keeping none", async () => {
    Platform.OS = 'ios'
    share.mockImplementation(async () => {
      expect(mockFiles[0].delete).not.toHaveBeenCalled()
      return SHARED
    })

    // The sheet says itself what became of it.
    await expect(save()).resolves.toBe(false)

    const [file] = mockFiles
    expect(mockDownload.mock.calls).toEqual([
      [
        'https://api.example.test/v0/users/me/data-export/e1/download/',
        file,
        { headers: { 'X-Session-Token': 'the-token' }, idempotent: true },
      ],
    ])
    expect(file.uri).toBe('file:///cache/export-2026-12-01.zip')
    expect(share.mock.calls).toEqual([[{ url: file.uri }]])
    expect(mockPick).not.toHaveBeenCalled()
    expect(file.delete).toHaveBeenCalledTimes(1)
  })

  it('saves it into the folder picked on Android, keeping none', async () => {
    Platform.OS = 'android'

    await expect(save()).resolves.toBe(true)

    const [file] = mockFiles
    expect(file.copy.mock.calls).toEqual([[FOLDER, { overwrite: true }]])
    expect(share).not.toHaveBeenCalled()
    expect(file.delete).toHaveBeenCalledTimes(1)
  })

  it('saves nothing when the folder picker is closed, which is no failure', async () => {
    Platform.OS = 'android'
    mockPick.mockRejectedValue(Object.assign(new Error('cancelled'), { code: 'ERR_PICKER_CANCELLED' }))

    await expect(save()).resolves.toBe(false)

    expect(mockFiles[0].copy).not.toHaveBeenCalled()
    expect(mockFiles[0].delete).toHaveBeenCalledTimes(1)
  })

  it('fails when the folder picker cannot be opened, keeping none', async () => {
    Platform.OS = 'android'
    mockPick.mockRejectedValue(new Error('no picker'))

    await expect(save()).rejects.toThrow('no picker')

    expect(mockFiles[0].delete).toHaveBeenCalledTimes(1)
  })

  it('fails when it cannot be downloaded, with nothing there to delete', async () => {
    mockDownload.mockRejectedValue(new Error('404'))

    await expect(save()).rejects.toThrow('404')

    expect(mockFiles[0].delete).not.toHaveBeenCalled()
    expect(share).not.toHaveBeenCalled()
  })
})
