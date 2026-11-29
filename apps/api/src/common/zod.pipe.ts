import { BadRequestException, PipeTransform } from "@nestjs/common";
import type { ZodSchema } from "zod";

/** 用 zod schema 校验并产出 DTO；失败时返回第一个错误的位置与原因 */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown): T {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue?.path.join(".") || "body";
      throw new BadRequestException(`${where}: ${issue?.message ?? "校验失败"}`);
    }
    return parsed.data;
  }
}
