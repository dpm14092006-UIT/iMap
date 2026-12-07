import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import {
  evStationSources,
  type EvStationDirectory,
  type EvStationList,
} from '../../application/ports/EvStationDirectory.js';

const fileSchema = z.object({
  source: z.enum(evStationSources),
  stations: z
    .array(
      z.object({
        name: z.string().min(1),
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        powerKw: z.array(z.number().positive()),
      }),
    )
    .min(1),
});

/** Đọc file do `npm run ev:import` tạo, một lần. Thiếu file thì trả `null`; file hỏng cũng vậy nhưng có ghi log. */
export class FileEvStationDirectory implements EvStationDirectory {
  private loading: Promise<EvStationList | null> | null = null;

  constructor(private readonly filePath: string) {}

  list(): Promise<EvStationList | null> {
    this.loading ??= this.read();
    return this.loading;
  }

  private async read(): Promise<EvStationList | null> {
    try {
      return fileSchema.parse(JSON.parse(await readFile(this.filePath, 'utf8')));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
        console.error(`Không đọc được danh sách trạm sạc: ${this.filePath}`, error);
      return null;
    }
  }
}
