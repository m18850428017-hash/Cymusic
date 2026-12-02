// helpers/searchAll.ts

import { searchArtist, searchMusic } from '@/helpers/userApi/xiaoqiu'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// u.y.qq.com 的搜索接口时好时坏，失败重试几次再放弃
const withRetry = async <T>(fn: () => Promise<T>, attempts = 3): Promise<T> => {
	let lastError: unknown
	for (let i = 0; i < attempts; i++) {
		try {
			return await fn()
		} catch (error) {
			lastError = error
			await sleep(300 * (i + 1))
		}
	}
	throw lastError
}
import type { Track } from '@/player/types'

const PAGE_SIZE = 20

type SearchType = 'songs' | 'artists'

const searchAll = async (
	searchText: string,
	page: number = 1,
	type: SearchType = 'songs',
): Promise<{ data: Track[]; hasMore: boolean }> => {
	console.log('search text+++', searchText, 'page:', page, 'type:', type)

	let result
	if (type === 'songs') {
		console.log('search song')
		result = await withRetry(() => searchMusic(searchText, page, PAGE_SIZE))
	} else {
		console.log('search artist')
		result = await withRetry(() => searchArtist(searchText, page))
		// console.log('search result', result)
		// Transform artist results to Track format
		result.data = result.data.map((artist) => ({
			id: artist.id,
			title: artist.name,
			artist: artist.name,
			artwork: artist.avatar,
			isArtist: true,
		})) as Track[]
	}

	const hasMore = result.data.length === PAGE_SIZE

	return {
		data: result.data as Track[],
		hasMore,
	}
}

export default searchAll
