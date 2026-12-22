import { useWindowDimensions } from 'react-native';

const BASE_WIDTH = 375; // Standard iPhone SE / iPhone 13 mini baseline
const BASE_HEIGHT = 812;

export const MIN_TAP_TARGET = 44;

export const DEFAULT_HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 } as const;

export function clamp(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), max);
}

/**
 * Dynamic responsive hook powered by `useWindowDimensions()`.
 * Automatically recalculates on orientation changes, iPad Split View, and Stage Manager resizing.
 */
export function useResponsive() {
  const { width, height } = useWindowDimensions();

  const isLandscape = width > height;
  const isSmallPhone = width < 375;
  const isLargePhone = width >= 414 && width < 768;
  const isTablet = width >= 768;
  const isWideTablet = width >= 1000;

  // Cap effective scaling width at 520pt so elements never look oversized on iPad
  const effectiveWidth = Math.min(width, 520);
  const widthRatio = effectiveWidth / BASE_WIDTH;
  const heightRatio = Math.min(height, 1024) / BASE_HEIGHT;

  const scale = (size: number) => Math.round(size * clamp(widthRatio, 0.88, 1.25));

  const moderateScale = (size: number, factor = 0.35) => {
    const scaled = size * widthRatio;
    const result = size + (scaled - size) * factor;
    return Math.round(clamp(result, size * 0.88, size * 1.22));
  };

  const wp = (percent: number) => Math.round((width * percent) / 100);
  const hp = (percent: number) => Math.round((height * percent) / 100);

  // Adaptive grid columns for iPad / landscape
  const gridColumns = width >= 1024 ? 3 : width >= 768 ? 2 : 1;
  const cardColumns = isTablet ? 2 : 1;
  const kpiColumns = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const horizontalPadding = isTablet ? 24 : isSmallPhone ? 12 : 16;
  const cardGap = isTablet ? 12 : isSmallPhone ? 8 : 10;

  // Centered max width for forms/feeds on iPad
  const contentMaxWidth = isTablet ? 1180 : undefined;

  return {
    width,
    height,
    isLandscape,
    isSmallPhone,
    isLargePhone,
    isTablet,
    isWideTablet,
    gridColumns,
    cardColumns,
    kpiColumns,
    cardGap,
    contentMaxWidth,
    scale,
    moderateScale,
    wp,
    hp,
    minTapTarget: MIN_TAP_TARGET,
    hitSlop: DEFAULT_HIT_SLOP,
    horizontalPadding,
    modalMaxWidth: isTablet ? 680 : undefined,
    modalMaxHeight: Math.round(height * 0.9),
  };
}
