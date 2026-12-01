import { Ionicons } from '@expo/vector-icons'
import { BlurView } from 'expo-blur'
import { LinearGradient } from 'expo-linear-gradient'
import React, { useCallback, useMemo } from 'react'
import { Dimensions, Pressable, StyleSheet, Text, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
	runOnJS,
	useAnimatedStyle,
	useSharedValue,
	withSpring,
} from 'react-native-reanimated'

/**
 * 悬浮液态玻璃底栏
 *
 * - 底栏：高 62、圆角 31、左右 18、离底 20（+ 安全区）
 * - 选中项后面 64×50 浅色胶囊
 * - 长按 180ms → 胶囊弹成 96×84 透镜（放在底栏外层，才不会被裁）
 * - 拖动跟手、按速度拉长，松手吸附最近项再缩回
 *
 * 注意：透镜的放大/折射/彩边需要着色器采样背景，纯 RN 做不到。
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
	// 相对底栏左边缘的坐标，不要再加 SIDE
	const centerOf = useCallback((index: number) => slotW * (index + 0.5), [slotW])

	const lensA = useSharedValue(0)
	const lensX = useSharedValue(centerOf(activeIndex))
	const startX = useSharedValue(0)
	const stretch = useSharedValue(1)

	const openLens = useCallback(() => {
		startX.value = centerOf(activeIndex)
		lensX.value = centerOf(activeIndex)
		lensA.value = withSpring(1, SPRING)
	}, [activeIndex, centerOf, lensA, lensX, startX])

	const selectIndex = useCallback(
		(index: number) => {
			const i = Math.max(0, Math.min(tabs.length - 1, index))
			onSelect(i)
		},
		[onSelect, tabs.length],
	)

	const gesture = useMemo(() => {
		const tap = Gesture.Tap()
			.maxDuration(300)
			.onEnd((event, success) => {
				'worklet'
				if (!success) return
				const idx = Math.max(
					0,
					Math.min(tabs.length - 1, Math.floor(event.x / slotW)),
				)
				runOnJS(selectIndex)(idx)
			})

		const pan = Gesture.Pan()
			.activateAfterLongPress(180)
			.onStart(() => {
				'worklet'
				runOnJS(openLens)()
			})
			.onUpdate((event) => {
				'worklet'
				const next = Math.max(
					slotW * 0.5,
					Math.min(barW - slotW * 0.5, startX.value + event.translationX),
				)
				lensX.value = next
				stretch.value = Math.min(1.35, 1 + (Math.abs(event.velocityX) / 8000) * 0.35)
			})
			.onEnd((event) => {
				'worklet'
				const next = Math.max(
					slotW * 0.5,
					Math.min(barW - slotW * 0.5, startX.value + event.translationX),
				)
				const idx = Math.max(
					0,
					Math.min(tabs.length - 1, Math.round(next / slotW - 0.5)),
				)
				lensX.value = withSpring(slotW * (idx + 0.5), SPRING)
				lensA.value = withSpring(0, SPRING)
				stretch.value = withSpring(1, SPRING)
				runOnJS(selectIndex)(idx)
			})
			.onFinalize(() => {
				'worklet'
				stretch.value = withSpring(1, SPRING)
			})

		return Gesture.Exclusive(pan, tap)
	}, [barW, lensA, lensX, openLens, selectIndex, slotW, startX, stretch, tabs.length])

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
			<GestureDetector gesture={gesture}>
				<View style={[styles.bar, { width: barW }]}>
					<BlurView intensity={60} tint="dark" style={StyleSheet.absoluteFill} />
					<LinearGradient
						colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.02)', 'rgba(255,255,255,0.06)']}
						start={{ x: 0, y: 0 }}
						end={{ x: 1, y: 1 }}
						style={StyleSheet.absoluteFill}
						pointerEvents="none"
					/>
					<View style={styles.rim} pointerEvents="none" />

					{/* 选中胶囊：放在底栏内部，位置相对底栏左边缘 */}
					<View
						style={[styles.capsule, { left: centerOf(activeIndex) - CAPSULE_W / 2 }]}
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
			</GestureDetector>

			{/* 透镜：在底栏外面，才能上下凸出 11px 不被裁 */}
			<Animated.View style={[styles.lens, lensStyle]} pointerEvents="none">
				<BlurView intensity={90} tint="dark" style={StyleSheet.absoluteFill} />
				<LinearGradient
					colors={['rgba(255,255,255,0.4)', 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0.18)']}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={StyleSheet.absoluteFill}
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
				<BlurView intensity={60} tint="dark" style={StyleSheet.absoluteFill} />
				<LinearGradient
					colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.02)', 'rgba(255,255,255,0.06)']}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={StyleSheet.absoluteFill}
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
		backgroundColor: 'rgba(18,18,20,0.52)',
		shadowColor: '#000',
		shadowOpacity: 0.24,
		shadowRadius: 20,
		shadowOffset: { width: 0, height: 10 },
		elevation: 10,
	},
	rim: {
		...StyleSheet.absoluteFillObject,
		borderRadius: RADIUS,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: 'rgba(255,255,255,0.42)',
	},
	capsule: {
		position: 'absolute',
		top: (BAR_H - CAPSULE_H) / 2,
		width: CAPSULE_W,
		height: CAPSULE_H,
		borderRadius: CAPSULE_H / 2,
		backgroundColor: 'rgba(255,255,255,0.16)',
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
		backgroundColor: 'rgba(18,18,20,0.45)',
		shadowColor: '#000',
		shadowOpacity: 0.3,
		shadowRadius: 24,
		shadowOffset: { width: 0, height: 12 },
		elevation: 14,
	},
	lensRim: {
		...StyleSheet.absoluteFillObject,
		borderRadius: LENS_H / 2,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: 'rgba(255,255,255,0.6)',
	},
	fab: {
		width: FAB,
		height: FAB,
		borderRadius: FAB / 2,
		overflow: 'hidden',
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: 'rgba(18,18,20,0.52)',
		shadowColor: '#000',
		shadowOpacity: 0.24,
		shadowRadius: 20,
		shadowOffset: { width: 0, height: 10 },
		elevation: 10,
	},
})
