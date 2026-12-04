import { ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { ExpressAdapter } from "@nestjs/platform-express";
import { DataSource } from "typeorm";
import type { NextFunction, Request, Response } from "express";

async function bootstrap() {
  const adapter = new ExpressAdapter();
  const app = await NestFactory.create(AppModule, adapter);
  const config = app.get(ConfigService);
  const apiPrefix = config.get<string>("API_PREFIX", "api");
  const port = config.get<number>("PORT", 3001);
  const webOrigin = config.get<string>("WEB_ORIGIN", "http://localhost:3000");
  const trustedProxies = config
    .get<string>("TRUST_PROXY")
    ?.split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (trustedProxies?.length)
    adapter.getInstance().set("trust proxy", trustedProxies);
  const db = app.get(DataSource);

  app.use(async (req: Request, res: Response, next: NextFunction) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      if (req.headers.origin && req.headers.origin !== webOrigin)
        return res.status(403).json({ message: "Origin không được phép." });
      if (
        req.headers["x-kt-client"] !== "web" &&
        !req.headers.authorization?.startsWith("Bearer ")
      )
        return res.status(403).json({ message: "Thiếu header X-KT-Client." });
    }
    const authAction =
      req.method === "POST" &&
      req.path
        .match(/\/auth\/(login|register|code|reset)\/?$/i)?.[1]
        ?.toLowerCase();
    if (authAction) {
      const key = `${authAction}:${req.ip ?? "unknown"}`;
      const bucket = Math.floor(Date.now() / 60000);
      try {
        const [limit] = await db.query<{ count: number }[]>(
          `
          INSERT INTO auth_limits (key, bucket, count) VALUES ($1, $2, 1)
          ON CONFLICT (key, bucket) DO UPDATE SET count = auth_limits.count + 1 RETURNING count
        `,
          [key, bucket],
        );
        if (limit.count === 1)
          await db.query("DELETE FROM auth_limits WHERE bucket < $1", [
            bucket - 60,
          ]);
        if (limit.count > (authAction === "code" ? 5 : 30))
          return res
            .status(429)
            .json({ message: "Thử quá nhiều lần. Vui lòng chờ một phút." });
      } catch {
        return res
          .status(503)
          .json({ message: "Dịch vụ tài khoản tạm thời không khả dụng." });
      }
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  app.setGlobalPrefix(apiPrefix);
  app.enableCors({ origin: webOrigin, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.enableShutdownHooks();
  await app.listen(port, config.get<string>("API_HOST", "127.0.0.1"));
}

void bootstrap();
