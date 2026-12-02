/**
 * 底栏版本（编译期常量）
 *
 * 'lens'  —— 我们的版本：长按/滑动弹出放大镜透镜
 * 'beans' —— 仿 Beans Music 的毛玻璃胶囊（无透镜，胶囊跟手拖动）
 *
 * 想出 beans 的包：把这里改成 'beans'，构建一次，再改回 'lens'。
 */
export const DOCK_VARIANT: 'lens' | 'beans' = 'beans'
