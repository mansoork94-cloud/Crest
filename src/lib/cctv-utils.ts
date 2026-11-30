import type { CameraConfig } from './types';

/**
 * Synchronized Calibrated Logic - Professional Standards (V4.0)
 * Calibrated to industry engineering standards (Hikvision, Dahua, Axis).
 */
export const getRecommendedBitrate = (resolution?: string, fps?: number, compression?: string): number => {
  const frameRate = Number(fps) || 24;
  let baseBitrate = 2048; // 1080p Full HD @ 24fps in H.265
  if (resolution === '1280x720') baseBitrate = 1024;
  else if (resolution === '2560x1440') baseBitrate = 4096;
  else if (resolution === '3840x2160') baseBitrate = 8192;

  const fpsRatio = frameRate / 24;
  const compRatio = compression === 'H.264' ? 2.0 : 1.0;

  return Math.round(baseBitrate * fpsRatio * compRatio);
};

export const getEffectiveBitrate = (config: CameraConfig): number => {
  let bit = Number(config.bitrate);
  if (!bit || bit <= 0) {
    bit = getRecommendedBitrate(config.resolution, Number(config.frameRate), config.compression);
  }

  // Scene complexity modifier for VBR (Variable Bitrate):
  const complexityFactor = config.sceneComplexity === 'Low' ? 0.9 : config.sceneComplexity === 'High' ? 1.1 : 1.0;

  return bit * complexityFactor;
};
