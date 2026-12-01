import { FloatingPlayer } from '@/components/FloatingPlayer'
import { DockTab, GlassDock } from '@/components/GlassDock'
import { useAppTheme } from '@/hooks/useAppTheme'
import i18n from '@/utils/i18n'
import { useRouter } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import React, { useMemo } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

const DOCK_H = 62
const DOCK_BOTTOM = 20

const TABS: DockTab[] = [
	{
		key: '(songs)',
		label: i18n.t('appTab.songs'),
		on: 'musical-notes',
		off: 'musical-notes-outline',
	},
	{ key: 'radio', label: i18n.t('appTab.radio'), on: 'radio', off: 'radio-outline' },
	{ key: 'favorites', label: i18n.t('appTab.favorites'), on: 'heart', off: 'heart-outline' },
]

function DockBar({ state, navigation }: any) {
	const { blurTint, colors } = useAppTheme()
	const router = useRouter()

	const activeName = state.routes[state.index]?.name
	const activeIndex = Math.max(
		0,
		TABS.findIndex((tab) => tab.key === activeName),
	)

	return (
		<GlassDock
			tabs={TABS}
			activeIndex={activeIndex}
			onSelect={(index) => navigation.navigate(TABS[index].key)}
			onSearch={() => router.navigate('/search')}
			blurTint={blurTint}
			activeColor={colors.primary}
			idleColor={colors.textMuted}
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
			bottom: bottom + DOCK_BOTTOM + DOCK_H + 10,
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
