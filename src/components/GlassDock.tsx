import { Ionicons } from '@expo/vector-icons'
import { BlurView } from 'expo-blur'
import { LinearGradient } from 'expo-linear-gradient'
import React, { useCallback, useMemo, useRef } from 'react'
import {
	Dimensions,
	PanResponder,
	Pressable,
	StyleSheet,
	Text,
	View,
} from 'react-native'
import Animated, {
	useAnimatedStyle,
	useSharedValue,
	withSpring,
} from 'react-native-reanimated'

/**
 * 悬浮液态玻璃底栏
 *
 * - 底栏：高 62、圆角 31、左右 18、离底 20（+ 安全区）
 * - 选中项后面 64×50 浅色胶囊
 * - 长按 200ms → 胶囊弹成 96×84 透镜（放在底栏外层，不会被裁）
 * - 拖动跟手，松手吸附最近项再缩回
 *
 * 手势用 RN 的 PanResponder：不依赖 GestureHandlerRootView，
 * 在 react-navigation 的自定义 tabBar 里也能稳定拿到触摸。
 */

const BAR_H = 62
const SIDE = 18
const BOTTOM = 20
const FAB = 56
const GAP = 8
const RADIUS = BAR_H / 2
const CAPSULE_W = 64
const CAPSULE_H = 50
const LENS_W = 96
const LENS_H = 84
const REVEAL_MS = 60
const SPRING = { stiffness: 260, damping: 20, mass: 1 }

type IconName = keyof typeof Ionicons.glyphMap

export type DockTab = {
	key: string
	label: string
	on: IconName
	off: IconName
}

type Props = {
	tabs: DockTab[]
	activeIndex: number
	onSelect: (index: number) => void
	onSearch: () => void
	blurTint: any
	activeColor: string
	idleColor: string
	bottomInset?: number
}

export const GlassDock = ({
	tabs,
	activeIndex,
	onSelect,
	onSearch,
	blurTint,
	activeColor,
	idleColor,
	bottomInset = 0,
}: Props) => {
	const width = Dimensions.get('window').width
	const barW = width - SIDE * 2 - FAB - GAP
	const slotW = barW / tabs.length

	const lensA = useSharedValue(0)
	const lensX = useSharedValue(slotW * (activeIndex + 0.5))
	const stretch = useSharedValue(1)

	const openRef = useRef(false)
	const downXRef = useRef(0)
	const baseXRef = useRef(0)
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

	const clampX = useCallback(
		(x: number) => Math.max(slotW * 0.5, Math.min(barW - slotW * 0.5, x)),
		[barW, slotW],
	)

	const openLens = useCallback(
		(x: number) => {
			openRef.current = true
			baseXRef.current = clampX(x)
			lensX.value = baseXRef.current
			lensA.value = withSpring(1, SPRING)
		},
		[clampX, lensA, lensX],
	)

	const closeLens = useCallback(() => {
		openRef.current = false
		lensA.value = withSpring(0, SPRING)
		stretch.value = withSpring(1, SPRING)
	}, [lensA, stretch])

	const panResponder = useMemo(
		() =>
			PanResponder.create({
				onStartShouldSetPanResponder: () => true,
				onMoveShouldSetPanResponder: () => true,
				onPanResponderTerminationRequest: () => false,
				onPanResponderGrant: (event) => {
					const x = event.nativeEvent.locationX
					downXRef.current = x
					baseXRef.current = clampX(x)
					lensX.value = baseXRef.current
					if (timerRef.current) clearTimeout(timerRef.current)
					// 按下 60ms 就亮出来；只要手指一动，move 里会立刻亮
					timerRef.current = setTimeout(() => {
						openLens(downXRef.current)
					}, REVEAL_MS)
				},
				onPanResponderMove: (_event, gesture) => {
					// 一移动就立刻进入拖动，不等计时器
					if (!openRef.current && Math.abs(gesture.dx) > 3) {
						if (timerRef.current) clearTimeout(timerRef.current)
						openLens(downXRef.current)
					}
					if (!openRef.current) return
					const next = clampX(baseXRef.current + gesture.dx)
					lensX.value = next
					stretch.value = Math.min(
						1.35,
						1 + (Math.abs(gesture.vx) / 8) * 0.35,
					)
				},
				onPanResponderRelease: (_event, gesture) => {
					if (timerRef.current) clearTimeout(timerRef.current)
					if (openRef.current) {
						const next = clampX(baseXRef.current + gesture.dx)
						const idx = Math.max(
							0,
							Math.min(tabs.length - 1, Math.round(next / slotW - 0.5)),
						)
						lensX.value = withSpring(slotW * (idx + 0.5), SPRING)
						onSelect(idx)
						closeLens()
					} else {
						const idx = Math.max(
							0,
							Math.min(tabs.length - 1, Math.floor(downXRef.current / slotW)),
						)
						onSelect(idx)
					}
				},
				onPanResponderTerminate: () => {
					if (timerRef.current) clearTimeout(timerRef.current)
					closeLens()
				},
			}),
		[clampX, closeLens, lensX, onSelect, openLens, slotW, stretch, tabs.length],
	)

	const lensStyle = useAnimatedStyle(() => {
		const a = lensA.value
		const w = CAPSULE_W + (LENS_W - CAPSULE_W) * a
		const h = CAPSULE_H + (LENS_H - CAPSULE_H) * a
		return {
			opacity: a,
			width: w,
			height: h,
			borderRadius: h / 2,
			transform: [
				{ translateX: lensX.value - w / 2 },
				{ scaleX: stretch.value },
				{ scaleY: 1 + (1 - stretch.value) * 0.8 },
			],
		}
	})

	const lensIconStyle = useAnimatedStyle(() => ({
		transform: [{ scale: 1 + lensA.value * 0.3 }],
	}))

	return (
		<View style={[styles.wrap, { bottom: BOTTOM + bottomInset }]} pointerEvents="box-none">
			<View style={[styles.bar, { width: barW }]} {...panResponder.panHandlers}>
				<BlurView intensity={55} tint={blurTint} style={StyleSheet.absoluteFill} pointerEvents="none" />
				<LinearGradient
					colors={['rgba(255,255,255,0.34)', 'rgba(255,255,255,0.10)', 'rgba(255,255,255,0.22)']}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={StyleSheet.absoluteFill}
					pointerEvents="none"
				/>
				<View style={styles.rim} pointerEvents="none" />

				{/* 选中胶囊 */}
				<View
					style={[styles.capsule, { left: slotW * (activeIndex + 0.5) - CAPSULE_W / 2 }]}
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
			</View>

			{/* 透镜：在底栏外面，上下各凸 11 */}
			<Animated.View style={[styles.lens, lensStyle]} pointerEvents="none">
				<BlurView intensity={80} tint={blurTint} style={StyleSheet.absoluteFill} pointerEvents="none" />
				<LinearGradient
					colors={['rgba(255,255,255,0.5)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.3)']}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={StyleSheet.absoluteFill}
					pointerEvents="none"
				/>
				<View style={styles.lensRim} pointerEvents="none" />
				<Animated.View style={lensIconStyle}>
					<Ionicons name={tabs[activeIndex]?.on ?? 'ellipse'} size={24} color={activeColor} />
				</Animated.View>
			</Animated.View>

			<Pressable
				style={styles.fab}
				onPress={onSearch}
				accessibilityRole="button"
				accessibilityLabel="搜索"
			>
				<BlurView intensity={55} tint={blurTint} style={StyleSheet.absoluteFill} pointerEvents="none" />
				<LinearGradient
					colors={['rgba(255,255,255,0.34)', 'rgba(255,255,255,0.10)', 'rgba(255,255,255,0.22)']}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={StyleSheet.absoluteFill}
					pointerEvents="none"
				/>
				<View style={styles.rim} pointerEvents="none" />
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
		borderRadius: RADIUS,
		overflow: 'hidden',
		flexDirection: 'row',
		backgroundColor: 'rgba(255,255,255,0.12)',
		shadowColor: '#000',
		shadowOpacity: 0.16,
		shadowRadius: 18,
		shadowOffset: { width: 0, height: 8 },
		elevation: 8,
	},
	rim: {
		...StyleSheet.absoluteFillObject,
		borderRadius: RADIUS,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: 'rgba(255,255,255,0.65)',
	},
	capsule: {
		position: 'absolute',
		top: (BAR_H - CAPSULE_H) / 2,
		width: CAPSULE_W,
		height: CAPSULE_H,
		borderRadius: CAPSULE_H / 2,
		backgroundColor: 'rgba(255,255,255,0.38)',
	},
	tab: {
		height: BAR_H,
		alignItems: 'center',
		justifyContent: 'center',
		gap: 2,
	},
	label: {
		fontSize: 10,
		fontWeight: '600',
	},
	lens: {
		position: 'absolute',
		top: (BAR_H - LENS_H) / 2,
		left: 0,
		overflow: 'hidden',
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: 'rgba(255,255,255,0.2)',
		shadowColor: '#000',
		shadowOpacity: 0.22,
		shadowRadius: 22,
		shadowOffset: { width: 0, height: 10 },
		elevation: 12,
	},
	lensRim: {
		...StyleSheet.absoluteFillObject,
		borderRadius: LENS_H / 2,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: 'rgba(255,255,255,0.8)',
	},
	fab: {
		width: FAB,
		height: FAB,
		borderRadius: FAB / 2,
		overflow: 'hidden',
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: 'rgba(255,255,255,0.12)',
		shadowColor: '#000',
		shadowOpacity: 0.16,
		shadowRadius: 18,
		shadowOffset: { width: 0, height: 8 },
		elevation: 8,
	},
})
