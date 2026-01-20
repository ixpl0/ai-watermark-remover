#!/usr/bin/env node

import { existsSync, statSync, readdirSync } from "fs";
import { basename, extname, join } from "path";
import { removeWatermarkFromFile, type WatermarkSize } from "./index.js";

const SUPPORTED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".bmp"];

const printUsage = (): void => {
  console.log(`
AI Watermark Remover - Remove Gemini watermarks from images

Usage:
  ai-watermark-remover <input> [output]
  ai-watermark-remover <directory>

Options:
  -o, --output <path>   Output file path
  -s, --size <size>     Force watermark size: small (48x48) or large (96x96)
  -h, --help            Show this help

Examples:
  ai-watermark-remover image.jpg                  # Overwrites image.jpg
  ai-watermark-remover image.jpg cleaned.jpg     # Saves to cleaned.jpg
  ai-watermark-remover ./images/                 # Process all images in directory
`);
};

const isDirectory = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

const isSupportedImage = (filename: string): boolean =>
  SUPPORTED_EXTENSIONS.includes(extname(filename).toLowerCase());

const processFile = async (
  inputPath: string,
  outputPath: string,
  forceSize?: WatermarkSize
): Promise<boolean> => {
  try {
    console.log(`Processing: ${basename(inputPath)}`);
    await removeWatermarkFromFile(inputPath, outputPath, forceSize);
    console.log(`  Saved: ${basename(outputPath)}`);
    return true;
  } catch (error) {
    console.error(`  Error: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
};

const processDirectory = async (
  dirPath: string,
  forceSize?: WatermarkSize
): Promise<void> => {
  const files = readdirSync(dirPath).filter(isSupportedImage);

  if (files.length === 0) {
    console.log("No supported images found in directory.");
    return;
  }

  console.log(`Found ${files.length} image(s) to process.\n`);

  const results = await Promise.all(
    files.map((file) => {
      const inputPath = join(dirPath, file);
      return processFile(inputPath, inputPath, forceSize);
    })
  );

  const success = results.filter(Boolean).length;
  const failed = results.length - success;
  console.log(`\nDone: ${success} processed, ${failed} failed.`);
};

interface ParsedArgs {
  inputPath: string | null;
  outputPath: string | null;
  forceSize: WatermarkSize | undefined;
  showHelp: boolean;
}

const parseArgs = (args: string[]): ParsedArgs => {
  const result: ParsedArgs = {
    inputPath: null,
    outputPath: null,
    forceSize: undefined,
    showHelp: args.length === 0 || args.includes("-h") || args.includes("--help"),
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === "-o" || arg === "--output") {
      result.outputPath = args[++i];
    } else if (arg === "-s" || arg === "--size") {
      const sizeArg = args[++i];
      if (sizeArg === "small" || sizeArg === "large") {
        result.forceSize = sizeArg;
      } else {
        console.error(`Invalid size: ${sizeArg}. Use 'small' or 'large'.`);
        process.exit(1);
      }
    } else if (!result.inputPath) {
      result.inputPath = arg;
    } else if (!result.outputPath) {
      result.outputPath = arg;
    }
  }

  return result;
};

const main = async (): Promise<void> => {
  const { inputPath, outputPath, forceSize, showHelp } = parseArgs(process.argv.slice(2));

  if (showHelp) {
    printUsage();
    process.exit(0);
  }

  if (!inputPath) {
    console.error("Error: No input path provided.");
    printUsage();
    process.exit(1);
  }

  if (!existsSync(inputPath)) {
    console.error(`Error: File or directory not found: ${inputPath}`);
    process.exit(1);
  }

  if (isDirectory(inputPath)) {
    await processDirectory(inputPath, forceSize);
  } else {
    const result = await processFile(inputPath, outputPath ?? inputPath, forceSize);
    process.exit(result ? 0 : 1);
  }
};

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
