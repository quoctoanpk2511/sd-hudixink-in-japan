/** Lỗi có thông báo tiếng Việt dành cho người dùng (mã P0001 để toActionError giữ nguyên thông báo). */
export class UserError extends Error {
  readonly code = "P0001";
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}
