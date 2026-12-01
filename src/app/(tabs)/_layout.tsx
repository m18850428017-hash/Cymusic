import { FloatingPlayer } from '@/components/FloatingPlayer'
import { BeansDock } from '@/components/BeansDock'
import { DockTab, GlassDock } from '@/components/GlassDock'
import PersistStatus from '@/store/PersistStatus'
import { useAppTheme } from '@/hooks/useAppTheme'
import i18n from '@/utils/i18n'
import { useRouter } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import React, { useMemo } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

const DOCK_H = 62
const DOCK_BOTTOM = 20

// labelKey 在渲染时再翻译：模块加载时 i18n 还没初始化，会拿到英文
const TABS: { key: string; labelKey: string; on: DockTab['on']; off: DockTab['off'] }[] = [
	{ key: '(songs)', labelKey: 'appTab.songs', on: 'musical-notes', off: 'musical-notes-outline' },
	{ key: 'radio', labelKey: 'appTab.radio', on: 'radio', off: 'radio-outline' },
	{ key: 'favorites', labelKey: 'appTab.favorites', on: 'heart', off: 'heart-outline' },
]

function DockBar({ state, navigation }: any) {
	const { blurTint, colors, isDark } = useAppTheme()
	const router = useRouter()
	const { bottom } = useSafeAreaInsets()
	const dockStyle = PersistStatus.useValue('app.dockStyle', 'lens') ?? 'lens'

	const activeName = state.routes[state.index]?.name
	const activeIndex = Math.max(
		0,
		TABS.findIndex((tab) => tab.key === activeName),
	)

	const tabs: DockTab[] = TABS.map((tab) => ({
		key: tab.key,
		label: i18n.t(tab.labelKey),
		on: tab.on,
		off: tab.off,
	}))

	const toggleDockStyle = () => {
		PersistStatus.set('app.dockStyle', dockStyle === 'lens' ? 'beans' : 'lens')
	}

	if (dockStyle === 'beans') {
		return (
			<BeansDock
				tabs={tabs}
				activeIndex={activeIndex}
				onSelect={(index) => navigation.navigate(tabs[index].key)}
				onSearch={() => router.navigate('/search')}
				onToggleVariant={toggleDockStyle}
				activeColor={colors.primary}
				idleColor={colors.textMuted}
				isDark={isDark}
				bottomInset={bottom}
			/>
		)
	}

	return (
		<GlassDock
			tabs={tabs}
			activeIndex={activeIndex}
			onSelect={(index) => navigation.navigate(tabs[index].key)}
			onSearch={() => router.navigate('/search')}
			onToggleVariant={toggleDockStyle}
			blurTint={blurTint}
			activeColor={colors.primary}
			idleColor={colors.textMuted}
			bottomInset={bottom}
		/>
	)
}

const TabsNavigation = () => {
	const { bottom } = useSafeAreaInsets()

	const floatingPlayerStyle = useMemo(
		() => ({
			position: 'absolute' as const,
			left: 18,
			right: 18,
			bottom: bottom + DOCK_BOTTOM + DOCK_H + 8,
		}),
		[bottom],
	)

	return (
		<>
			<Tabs tabBar={(props) => <DockBar {...props} />} screenOptions={{ headerShown: false }}>
				<Tabs.Screen name="(songs)" options={{ title: i18n.t('appTab.songs') }} />
				<Tabs.Screen name="radio" options={{ title: i18n.t('appTab.radio') }} />
				<Tabs.Screen name="favorites" options={{ title: i18n.t('appTab.favorites') }} />
				<Tabs.Screen name="search" options={{ title: i18n.t('appTab.search') }} />
			</Tabs>

			<FloatingPlayer style={floatingPlayerStyle} />
		</>
	)
}

export default TabsNavigation
