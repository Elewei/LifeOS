import type { IncomingMessage, ServerResponse } from "node:http";
import { brotliCompress, gzip, constants as zc } from "node:zlib";
import { promisify } from "node:util";

const gzipAsync = promisify(gzip);
const brotliAsync = promisify(brotliCompress);

/** 小于这个体积不压缩：压缩本身的开销超过收益 */
const MIN_BYTES = 1024;

type Encoding = "br" | "gzip" | null;

/** 按 Accept-Encoding 选最佳编码，优先 brotli（同体积下解压更快） */
function pickEncoding(accept: string | undefined): Encoding {
  if (!accept) return null;
  if (accept.includes("br")) return "br";
  if (accept.includes("gzip")) return "gzip";
  return null;
}

function isCompressible(contentType: string): boolean {
  return /json|text|javascript|svg|xml/.test(contentType);
}

/**
 * 响应压缩中间件。
 *
 * 手写而非引入 compression 包：本环境 pnpm 无法安装新依赖，
 * Node 内置 zlib 足够且零依赖。
 *
 * 只压缩文本类响应；图片等已压缩格式跳过，避免白白消耗 CPU。
 */
export function compression() {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const encoding = pickEncoding(req.headers["accept-encoding"]);
    if (!encoding) return next();

    const originalWrite = res.write.bind(res);
    const originalEnd = res.end.bind(res);
    const chunks: Buffer[] = [];
    let ended = false;

    res.write = ((chunk: unknown, ...rest: unknown[]) => {
      if (chunk != null) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      // 回调需要触发，否则流会卡住
      const cb = rest[rest.length - 1];
      if (typeof cb === "function") (cb as () => void)();
      return true;
    }) as typeof res.write;

    res.end = ((chunk?: unknown, ...rest: unknown[]) => {
      if (ended) return res;
      ended = true;
      if (chunk != null) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));

      const cb = rest.find((r): r is () => void => typeof r === "function");
      const body = Buffer.concat(chunks);
      const contentType = String(res.getHeader("content-type") ?? "");

      const skip = body.length < MIN_BYTES || !isCompressible(contentType);
      if (skip) {
        res.setHeader("content-length", body.length);
        originalWrite(body);
        originalEnd();
        cb?.();
        return res;
      }

      const done = (err: Error | null, out: Buffer) => {
        if (err) {
          // 压缩失败就回退到原始响应，绝不因压缩丢数据
          res.setHeader("content-length", body.length);
          originalWrite(body);
          originalEnd();
          cb?.();
          return;
        }
        res.setHeader("content-encoding", encoding);
        res.setHeader("vary", "accept-encoding");
        res.setHeader("content-length", out.length);
        originalWrite(out);
        originalEnd();
        cb?.();
      };

      if (encoding === "br") {
        void brotliAsync(body, {
          params: { [zc.BROTLI_PARAM_QUALITY]: 4 }, // 4 是速度与体积的平衡点
        }).then((o) => done(null, o), (e: Error) => done(e, body));
      } else {
        void gzipAsync(body, { level: 6 }).then((o) => done(null, o), (e: Error) => done(e, body));
      }
      return res;
    }) as typeof res.end;

    next();
  };
}
