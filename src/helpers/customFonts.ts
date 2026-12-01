import * as DocumentPicker from 'expo-document-picker'
import * as Font from 'expo-font'
import * as FileSystem from 'expo-file-system/legacy'
import PersistStatus from '@/store/PersistStatus'

/**
 * 用户自己导入的歌词字体（.ttf / .otf）
 *
 * iOS 允许 App 运行时注册字体文件：expo-font 的 loadAsync 接收 { uri } 后，
 * 就能用这个 key 当 fontFamily。App 重启后要重新注册一遍，所以启动时会调
 * ensureCustomFontsLoaded()。
 */

export type CustomFont = { key: string; label: string; uri: string }

const STORE_KEY = 'lyric.customFonts'
const FONT_DIR = (FileSystem.documentDirectory ?? '') + 'custom-fonts/'

export function getCustomFonts(): CustomFont[] {
	return PersistStatus.get(STORE_KEY) ?? []
}

export async function ensureCustomFontsLoaded(): Promise<void> {
	const fonts = getCustomFonts()
	for (const font of fonts) {
		try {
			await Font.loadAsync({ [font.key]: { uri: font.uri } })
		} catch (error) {
			console.log('[customFonts] load failed', font.key, error)
		}
	}
}

export async function importCustomFont(): Promise<CustomFont | null> {
	const result = await DocumentPicker.getDocumentAsync({
		type: ['font/ttf', 'font/otf', 'application/x-font-ttf', 'application/x-font-opentype'],
		copyToCacheDirectory: true,
	})
	if (result.canceled || !result.assets?.length) return null

	const asset = result.assets[0]
	const rawName = asset.name || 'font.ttf'
	const ext = /\.otf$/i.test(rawName) ? '.otf' : '.ttf'
	const key = `custom-${Date.now().toString(36)}`
	const label = rawName.replace(/\.(ttf|otf)$/i, '')

	try {
		await FileSystem.makeDirectoryAsync(FONT_DIR, { intermediates: true })
	} catch {
		// 目录已存在
	}

	const target = `${FONT_DIR}${key}${ext}`
	await FileSystem.copyAsync({ from: asset.uri, to: target })
	await Font.loadAsync({ [key]: { uri: target } })

	const next = [...getCustomFonts(), { key, label, uri: target }]
	PersistStatus.set(STORE_KEY, next)
	return { key, label, uri: target }
}

export async function removeCustomFont(key: string): Promise<void> {
	const list = getCustomFonts()
	const target = list.find((font) => font.key === key)
	PersistStatus.set(
		STORE_KEY,
		list.filter((font) => font.key !== key),
	)
	if (PersistStatus.get('lyric.fontFamily') === key) {
		PersistStatus.set('lyric.fontFamily', 'system')
	}
	if (target?.uri) {
		try {
			await FileSystem.deleteAsync(target.uri, { idempotent: true })
		} catch (error) {
			console.log('[customFonts] delete failed', error)
		}
	}
}
