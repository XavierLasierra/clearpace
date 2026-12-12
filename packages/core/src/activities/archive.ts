import { strFromU8, unzipSync } from "fflate";

export interface ActivityFile {
  readonly name: string;
  readonly bytes: Uint8Array;
}

export type ActivityFormat = "fit" | "gpx";

const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04];
const FIT_SIGNATURE = ".FIT";
const FIT_SIGNATURE_OFFSET = 8;

const isZip = (bytes: Uint8Array): boolean => ZIP_MAGIC.every((byte, i) => bytes[i] === byte);

/** Format from content first (Garmin names downloads oddly), then from the extension. */
export function activityFormat(file: ActivityFile): ActivityFormat | undefined {
  const { bytes } = file;
  const signature = strFromU8(bytes.subarray(FIT_SIGNATURE_OFFSET, FIT_SIGNATURE_OFFSET + 4), true);
  if (signature === FIT_SIGNATURE) return "fit";
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension === "fit") return "fit";
  if (extension === "gpx" || strFromU8(bytes.subarray(0, 512)).includes("<gpx")) return "gpx";
  return undefined;
}

/** Unpacks ZIP archives (Garmin downloads, exports) into the FIT and GPX files they hold. */
export function expandArchives(files: readonly ActivityFile[]): ActivityFile[] {
  return files.flatMap((file) => {
    if (!isZip(file.bytes)) return [file];
    const entries = unzipSync(file.bytes, {
      filter: (entry) => /\.(fit|gpx)$/i.test(entry.name) && !entry.name.startsWith("__MACOSX/"),
    });
    return Object.entries(entries).map(([name, bytes]) => ({
      name: name.split("/").pop() ?? name,
      bytes,
    }));
  });
}

export const decodeText = (bytes: Uint8Array): string => strFromU8(bytes);
