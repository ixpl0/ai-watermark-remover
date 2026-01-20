import { Jimp, intToRGBA, rgbaToInt, JimpMime } from "jimp";
import { BG_48_PNG, BG_96_PNG } from "./assets.js";

export type WatermarkSize = "small" | "large";

const ALPHA_THRESHOLD = 0.002;
const MAX_ALPHA = 0.99;
const LOGO_VALUE = 255;

const WATERMARK_CONFIG = {
  small: { margin: 32, size: 48 },
  large: { margin: 64, size: 96 },
} as const;

const getWatermarkSize = (width: number, height: number): WatermarkSize =>
  width > 1024 && height > 1024 ? "large" : "small";

const calculateAlphaMap = async (buffer: Buffer): Promise<number[][]> => {
  const image = await Jimp.read(buffer);
  const { width, height } = image;

  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const { r, g, b } = intToRGBA(image.getPixelColor(x, y));
      return Math.max(r, g, b) / 255;
    })
  );
};

let alphaMapCache: Record<WatermarkSize, number[][] | null> = {
  small: null,
  large: null,
};

const getAlphaMap = async (size: WatermarkSize): Promise<number[][]> => {
  if (!alphaMapCache[size]) {
    alphaMapCache[size] = await calculateAlphaMap(
      size === "small" ? BG_48_PNG : BG_96_PNG
    );
  }
  return alphaMapCache[size]!;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

const reverseBlend = (watermarked: number, alpha: number): number =>
  Math.round(clamp((watermarked - alpha * LOGO_VALUE) / (1 - alpha), 0, 255));

type JimpImage = Awaited<ReturnType<typeof Jimp.read>>;

const processImage = async (
  image: JimpImage,
  forceSize?: WatermarkSize
): Promise<void> => {
  const { width, height } = image;
  const size = forceSize ?? getWatermarkSize(width, height);
  const config = WATERMARK_CONFIG[size];
  const alphaMap = await getAlphaMap(size);

  const posX = width - config.margin - config.size;
  const posY = height - config.margin - config.size;

  const x1 = Math.max(0, posX);
  const y1 = Math.max(0, posY);
  const x2 = Math.min(width, posX + config.size);
  const y2 = Math.min(height, posY + config.size);

  if (x1 >= x2 || y1 >= y2) {
    return;
  }

  for (let y = y1; y < y2; y++) {
    for (let x = x1; x < x2; x++) {
      const alphaY = y - posY;
      const alphaX = x - posX;
      const alpha = alphaMap[alphaY]?.[alphaX] ?? 0;

      if (alpha < ALPHA_THRESHOLD) {
        continue;
      }

      const clampedAlpha = Math.min(alpha, MAX_ALPHA);
      const pixel = intToRGBA(image.getPixelColor(x, y));

      const newColor = rgbaToInt(
        reverseBlend(pixel.r, clampedAlpha),
        reverseBlend(pixel.g, clampedAlpha),
        reverseBlend(pixel.b, clampedAlpha),
        pixel.a
      );
      image.setPixelColor(newColor, x, y);
    }
  }
};

export const removeWatermark = async (
  imageBuffer: Buffer,
  forceSize?: WatermarkSize
): Promise<Buffer> => {
  const image = await Jimp.read(imageBuffer);
  await processImage(image, forceSize);
  return image.getBuffer(JimpMime.png);
};

export const removeWatermarkFromFile = async (
  inputPath: string,
  outputPath: string,
  forceSize?: WatermarkSize
): Promise<void> => {
  const image = await Jimp.read(inputPath);
  await processImage(image, forceSize);
  await image.write(outputPath as `${string}.${string}`);
};
