import {
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";

@Injectable()
export class PhoneVerification {
  constructor() {
    if (process.env.NODE_ENV === "production" && !this.credentials())
      throw new Error(
        "Production requires TWILIO_VERIFY_SERVICE, TWILIO_API_KEY and TWILIO_API_SECRET.",
      );
  }
  async send(phoneNumber: string) {
    if (this.local()) return;
    const response = await this.request("Verifications", {
      To: phoneNumber,
      Channel: "sms",
    });
    if (!response.ok)
      throw new ServiceUnavailableException(
        "Không gửi được SMS. Vui lòng thử lại.",
      );
  }

  async check(phoneNumber: string, code: string) {
    if (this.local()) return code === "123456";
    const response = await this.request("VerificationCheck", {
      To: phoneNumber,
      Code: code,
    });
    if ([400, 404].includes(response.status)) return false;
    if (!response.ok)
      throw new ServiceUnavailableException(
        "Chưa thể xác thực SMS. Vui lòng thử lại.",
      );
    const result = (await response.json()) as { status?: string };
    return result.status === "approved";
  }

  private local() {
    return (
      process.env.NODE_ENV === "test" ||
      (process.env.NODE_ENV === "development" &&
        process.env.LOCAL_SMS_TEST === "true")
    );
  }

  private credentials() {
    const {
      TWILIO_VERIFY_SERVICE: service,
      TWILIO_API_KEY: key,
      TWILIO_API_SECRET: secret,
    } = process.env;
    if (service && key && secret) return { service, key, secret };
  }

  private async request(action: string, data: Record<string, string>) {
    const credentials = this.credentials();
    if (!credentials)
      throw new ServiceUnavailableException("Dịch vụ SMS chưa được cấu hình.");
    let response: Response;
    try {
      response = await fetch(
        `https://verify.twilio.com/v2/Services/${encodeURIComponent(credentials.service)}/${action}`,
        {
          method: "POST",
          headers: {
            Authorization:
              "Basic " +
              Buffer.from(`${credentials.key}:${credentials.secret}`).toString(
                "base64",
              ),
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams(data),
          signal: AbortSignal.timeout(8000),
        },
      );
    } catch {
      throw new ServiceUnavailableException("Chưa kết nối được dịch vụ SMS.");
    }
    if (response.status === 429)
      throw new HttpException(
        "Đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.",
        429,
      );
    return response;
  }
}
