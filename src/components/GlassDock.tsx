import { Ionicons } from '@expo/vector-icons'
import { Canvas } from '@shopify/react-native-skia'
import { BlurView } from 'expo-blur'
import { GlassView } from 'expo-glass-effect'
import { LinearGradient } from 'expo-linear-gradient'
import React, { useCallback, useMemo, useRef, useState } from 'react'
import { Dimensions, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
	runOnJS,
	useAnimatedReaction,
	useAnimatedStyle,
	useSharedValue,
	withSpring,
} from 'react-native-reanimated'

/**
 * 悬浮液态玻璃底栏
 *
 * - 底栏：高 62、圆角 31、左右 18、离底 20（+ 安全区）
 * - 选中项后面 64×50 浅色胶囊
 * - 手指按下 60ms 或一移动 → 弹出 96×84 透镜（在底栏外层，不被裁）
 * - 拖动跟手，松手吸附最近项
 *
 * 玻璃质感：BlurView + 伪液态玻璃分层（镜面高光 / 左右色散 / 顶边厚度 / 内反光）。
 * 真正的折射（背景弯折）需要着色器采样背景，这里没有做。
 */

const BAR_H = 62
const SIDE = 18
const BOTTOM = 20
const FAB = 56
const GAP = 8
const RADIUS = BAR_H / 2
const CAPSULE_W = 64
const CAPSULE_H = 50
const LENS_W = 92
const LENS_H = 76
const REVEAL_MS = 60
const LENS_SCALE = 1.3
// iOS 26+ 才有系统级液态玻璃
const HAS_NATIVE_GLASS =
	Platform.OS === 'ios' && Number.parseInt(String(Platform.Version), 10) >= 26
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
	onToggleVariant?: () => void
}

/** 伪液态玻璃分层：镜面高光 + 边缘色散 + 顶边厚度 + 内反光 */
const GlassLayers = ({
	radius,
	strong = false,
	lite = false,
}: {
	radius: number
	strong?: boolean
	lite?: boolean
}) => (
	<View style={[StyleSheet.absoluteFillObject, { borderRadius: radius, overflow: 'hidden' }]} pointerEvents="none">
		{/* 垂直镜面高光（原生玻璃自带，这里减弱） */}
		<LinearGradient
			colors={
				lite
					? ['rgba(255,255,255,0.18)', 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.06)']
					: [
							'rgba(255,255,255,0.60)',
							'rgba(255,255,255,0.16)',
							'rgba(255,255,255,0.03)',
							'rgba(255,255,255,0.12)',
						]
			}
			locations={[0, 0.2, 0.6, 1]}
			start={{ x: 0.5, y: 0 }}
			end={{ x: 0.5, y: 1 }}
			style={StyleSheet.absoluteFillObject}
		/>
		{/* 左右色散：玻璃弧面把光拆成红/蓝 */}
		<LinearGradient
			colors={['rgba(255,90,130,0.32)', 'rgba(255,255,255,0)', 'rgba(90,160,255,0.32)']}
			start={{ x: 0, y: 0 }}
			end={{ x: 0, y: 1 }}
			style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 2.5 }}
		/>
		<LinearGradient
			colors={['rgba(90,160,255,0.32)', 'rgba(255,255,255,0)', 'rgba(255,90,130,0.32)']}
			start={{ x: 0, y: 0 }}
			end={{ x: 0, y: 1 }}
			style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 2.5 }}
		/>
		{/* 顶边厚度 */}
		<View
			style={{
				position: 'absolute',
				left: radius * 0.55,
				right: radius * 0.55,
				top: 0.5,
				height: 1,
				borderRadius: 1,
				backgroundColor: strong ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.85)',
			}}
		/>
		{/* 内反光 */}
		<View
			style={{
				position: 'absolute',
				left: 0,
				right: 0,
				top: 0,
				bottom: 0,
				borderRadius: radius,
				borderWidth: 1,
				borderColor: strong ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.35)',
			}}
		/>
	</View>
)

/** 底栏内容（图标+文字），透镜里会复制一份并放大 */
const DockTabs = ({
	tabs,
	activeIndex,
	slotW,
	activeColor,
	idleColor,
}: {
	tabs: DockTab[]
	activeIndex: number
	slotW: number
	activeColor: string
	idleColor: string
}) => (
	<>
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
	</>
)

export const GlassDock = ({
	tabs,
	activeIndex,
	onSelect,
	onSearch,
	blurTint,
	activeColor,
	idleColor,
	bottomInset = 0,
	onToggleVariant,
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
				onStartShouldSetPanResponderCapture: () => true,
				onMoveShouldSetPanResponderCapture: () => true,
				onStartShouldSetPanResponder: () => true,
				onMoveShouldSetPanResponder: () => true,
				onPanResponderTerminationRequest: () => false,
				onPanResponderGrant: (event) => {
					const x = event.nativeEvent.locationX
					downXRef.current = x
					baseXRef.current = clampX(x)
					lensX.value = baseXRef.current
					if (timerRef.current) clearTimeout(timerRef.current)
					timerRef.current = setTimeout(() => {
						openLens(downXRef.current)
					}, REVEAL_MS)
				},
				onPanResponderMove: (_event, gesture) => {
					if (!openRef.current && Math.abs(gesture.dx) > 3) {
						if (timerRef.current) clearTimeout(timerRef.current)
						openLens(downXRef.current)
					}
					if (!openRef.current) return
					const next = clampX(baseXRef.current + gesture.dx)
					lensX.value = next
					stretch.value = Math.min(1.35, 1 + (Math.abs(gesture.vx) / 8) * 0.35)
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

	const lensIconStyle = useAnimatedStyle(() => ({
		transform: [{ scale: 1 + lensA.value * 0.25 }],
		opacity: lensA.value,
	}))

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

	// 透镜里只显示手指正下方那个 tab 的图标（用下标驱动，避免错位）
	const [lensIndex, setLensIndex] = useState(activeIndex)
	useAnimatedReaction(
		() => {
			const raw = Math.floor(lensX.value / slotW)
			return Math.max(0, Math.min(tabs.length - 1, raw))
		},
		(idx, prev) => {
			if (idx !== prev) {
				runOnJS(setLensIndex)(idx)
			}
		},
		[lensX, slotW, tabs.length],
	)

	return (
		<View style={[styles.wrap, { bottom: BOTTOM + bottomInset }]} pointerEvents="box-none">
			{/* 探针：验证 Skia 原生库链接正常，不参与视觉 */}
			<Canvas style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} pointerEvents="none" />
			<View
				style={[
					styles.bar,
					{ width: barW },
					HAS_NATIVE_GLASS && { backgroundColor: 'transparent' },
				]}
				{...panResponder.panHandlers}
			>
				{HAS_NATIVE_GLASS ? (
					<GlassView
						glassEffectStyle="clear"
						style={StyleSheet.absoluteFill}
						pointerEvents="none"
					/>
				) : (
					<BlurView intensity={55} tint={blurTint} style={StyleSheet.absoluteFill} pointerEvents="none" />
				)}
				{!HAS_NATIVE_GLASS && <GlassLayers radius={RADIUS} />}

				{/* 选中胶囊 */}
				<View
					style={[
						styles.capsule,
						{ left: slotW * (activeIndex + 0.5) - CAPSULE_W / 2 },
						HAS_NATIVE_GLASS && { backgroundColor: 'rgba(255,255,255,0.22)' },
					]}
					pointerEvents="none"
				/>

				<DockTabs
					tabs={tabs}
					activeIndex={activeIndex}
					slotW={slotW}
					activeColor={activeColor}
					idleColor={idleColor}
				/>
			</View>

			{/* 透镜：在底栏外面，上下各凸 11 */}
			<Animated.View style={[styles.lens, lensStyle]} pointerEvents="none">
				<BlurView intensity={35} tint={blurTint} style={StyleSheet.absoluteFill} pointerEvents="none" />
				{/* 手指下那个 tab 的图标，随拖动切换 */}
				<Animated.View style={lensIconStyle} pointerEvents="none">
					<Ionicons
						name={tabs[lensIndex]?.on ?? tabs[activeIndex]?.on ?? 'ellipse'}
						size={26}
						color={activeColor}
					/>
				</Animated.View>
				{/* 玻璃高光与描边 */}
				<LinearGradient
					colors={['rgba(255,255,255,0.18)', 'rgba(255,255,255,0.01)', 'rgba(255,255,255,0.05)']}
					start={{ x: 0.5, y: 0 }}
					end={{ x: 0.5, y: 1 }}
					style={[StyleSheet.absoluteFillObject, { borderRadius: LENS_H / 2 }]}
					pointerEvents="none"
				/>
				<View style={styles.lensRing} pointerEvents="none" />
			</Animated.View>

			<Pressable
				style={[styles.fab, HAS_NATIVE_GLASS && { backgroundColor: 'transparent' }]}
				onPress={onSearch}
				onLongPress={onToggleVariant}
				delayLongPress={600}
				accessibilityRole="button"
				accessibilityLabel="搜索"
			>
				{HAS_NATIVE_GLASS ? (
					<GlassView
						glassEffectStyle="clear"
						style={StyleSheet.absoluteFill}
						pointerEvents="none"
					/>
				) : (
					<BlurView intensity={55} tint={blurTint} style={StyleSheet.absoluteFill} pointerEvents="none" />
				)}
				{!HAS_NATIVE_GLASS && <GlassLayers radius={FAB / 2} />}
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
		backgroundColor: 'rgba(255,255,255,0.2)',
		shadowColor: '#000',
		shadowOpacity: 0.16,
		shadowRadius: 18,
		shadowOffset: { width: 0, height: 8 },
		elevation: 8,
	},
	capsule: {
		position: 'absolute',
		top: (BAR_H - CAPSULE_H) / 2,
		width: CAPSULE_W,
		height: CAPSULE_H,
		borderRadius: CAPSULE_H / 2,
		backgroundColor: 'rgba(255,255,255,0.45)',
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
		backgroundColor: 'transparent',
		borderWidth: 1.5,
		borderColor: 'rgba(255,255,255,0.55)',
		shadowColor: '#fff',
		shadowOpacity: 0.35,
		shadowRadius: 14,
		shadowOffset: { width: 0, height: 0 },
		elevation: 12,
	},
	lensRing: {
		position: 'absolute',
		left: 0,
		right: 0,
		top: 0,
		bottom: 0,
		borderRadius: LENS_H / 2,
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.22)',
	},
	fab: {
		width: FAB,
		height: FAB,
		borderRadius: FAB / 2,
		overflow: 'hidden',
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: 'rgba(255,255,255,0.2)',
		shadowColor: '#000',
		shadowOpacity: 0.16,
		shadowRadius: 18,
		shadowOffset: { width: 0, height: 8 },
		elevation: 8,
	},
})
