import { Ionicons } from '@expo/vector-icons'
import { BlurView } from 'expo-blur'
import React, { useMemo, useRef } from 'react'
import { Dimensions, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native'

import type { DockTab } from './GlassDock'

/**
 * 仿 Beans Music 的底栏（XIaodou0416/Beans-Music, MIT）
 *
 * 参数直接取自 Beans/RootView.swift 的 KumoneGlassTabBar：
 *  - 内容高 56 + 内边距 4 → 总高 64，完整胶囊
 *  - 背景 .regularMaterial（这里用 BlurView systemMaterial）
 *  - 描边 0.5px，浅色白 0.20 / 深色白 0.08
 *  - 阴影 黑 0.12(浅) / 0.26(深)，半径 12，y 4
 *  - 左右外边距 12
 *  - 选中胶囊：宽 = 格宽 - 8，高 56；浅色 黑 0.075 / 深色 白 0.10
 *  - 胶囊跟手拖动，松手 spring(response 0.35, damping 0.82)
 */

const CONTENT_H = 56
const INSET = 4
const BAR_H = CONTENT_H + INSET * 2 // 64
const SIDE = 12
const FAB = 56
const GAP = 8

type Props = {
	tabs: DockTab[]
	activeIndex: number
	onSelect: (index: number) => void
	onSearch: () => void
	onToggleVariant?: () => void
	activeColor: string
	idleColor: string
	isDark: boolean
	bottomInset?: number
}

export const BeansDock = ({
	tabs,
	activeIndex,
	onSelect,
	onSearch,
	onToggleVariant,
	activeColor,
	idleColor,
	isDark,
	bottomInset = 0,
}: Props) => {
	const width = Dimensions.get('window').width
	const barW = width - SIDE * 2 - FAB - GAP
	const slotW = barW / tabs.length

	const indexRef = useRef(activeIndex)
	indexRef.current = activeIndex

	const panResponder = useMemo(
		() =>
			PanResponder.create({
				onStartShouldSetPanResponder: () => true,
				onMoveShouldSetPanResponder: () => true,
				onPanResponderTerminationRequest: () => false,
				onPanResponderMove: (event) => {
					const x = event.nativeEvent.locationX
					const idx = Math.max(0, Math.min(tabs.length - 1, Math.floor(x / slotW)))
					if (idx !== indexRef.current) {
						indexRef.current = idx
						onSelect(idx)
					}
				},
				onPanResponderRelease: (event) => {
					const x = event.nativeEvent.locationX
					const idx = Math.max(0, Math.min(tabs.length - 1, Math.floor(x / slotW)))
					onSelect(idx)
				},
			}),
		[onSelect, slotW, tabs.length],
	)

	const pillBg = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.075)'
	const borderColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.20)'

	return (
		<View style={[styles.wrap, { bottom: 18 + bottomInset }]} pointerEvents="box-none">
			<View style={[styles.bar, { width: barW }]} {...panResponder.panHandlers}>
				<BlurView intensity={90} tint="systemMaterial" style={StyleSheet.absoluteFill} pointerEvents="none" />

				{/* 选中胶囊 */}
				<View
					style={[
						styles.pill,
						{
							left: slotW * (activeIndex + 0.5) - (slotW - 8) / 2,
							width: slotW - 8,
							backgroundColor: pillBg,
						},
					]}
					pointerEvents="none"
				/>

				{tabs.map((tab, index) => {
					const focused = index === activeIndex
					const color = focused ? activeColor : idleColor
					return (
						<View key={tab.key} style={[styles.tab, { width: slotW }]} pointerEvents="none">
							<Ionicons name={focused ? tab.on : tab.off} size={22} color={color} />
							<Text style={[styles.label, { color }]} numberOfLines={1}>
								{tab.label}
							</Text>
						</View>
					)
				})}

				<View style={[styles.border, { borderColor }]} pointerEvents="none" />
			</View>

			<Pressable
				style={styles.fab}
				onPress={onSearch}
				onLongPress={onToggleVariant}
				delayLongPress={600}
				accessibilityRole="button"
				accessibilityLabel="搜索（长按切换底栏样式）"
			>
				<BlurView intensity={90} tint="systemMaterial" style={StyleSheet.absoluteFill} pointerEvents="none" />
				<View style={[styles.fabBorder, { borderColor }]} pointerEvents="none" />
				<Ionicons name="search" size={22} color={idleColor} />
			</Pressable>
		</View>
	)
}

const styles = StyleSheet.create({
	wrap: {
		position: 'absolute',
		left: SIDE,
		right: SIDE,
		flexDirection: 'row',
		alignItems: 'center',
		gap: GAP,
	},
	bar: {
		height: BAR_H,
		borderRadius: BAR_H / 2,
		overflow: 'hidden',
		flexDirection: 'row',
		padding: INSET,
		shadowColor: '#000',
		shadowOpacity: 0.12,
		shadowRadius: 12,
		shadowOffset: { width: 0, height: 4 },
		elevation: 6,
	},
	pill: {
		position: 'absolute',
		top: INSET,
		height: CONTENT_H,
		borderRadius: CONTENT_H / 2,
	},
	tab: {
		height: CONTENT_H,
		alignItems: 'center',
		justifyContent: 'center',
		gap: 3,
	},
	label: {
		fontSize: 10,
		fontWeight: '600',
	},
	border: {
		...StyleSheet.absoluteFillObject,
		borderRadius: BAR_H / 2,
		borderWidth: 0.5,
	},
	fab: {
		width: FAB,
		height: FAB,
		borderRadius: FAB / 2,
		overflow: 'hidden',
		alignItems: 'center',
		justifyContent: 'center',
		shadowColor: '#000',
		shadowOpacity: 0.12,
		shadowRadius: 12,
		shadowOffset: { width: 0, height: 4 },
		elevation: 6,
	},
	fabBorder: {
		...StyleSheet.absoluteFillObject,
		borderRadius: FAB / 2,
		borderWidth: 0.5,
	},
})
