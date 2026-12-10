/**
 * Lỗi nghiệp vụ dành cho người dùng: thông báo được hiện nguyên văn (mã P0001 như lỗi RPC).
 * Truyền chuỗi đã dịch: `throw new UserError(t("orders.error.notFound"))`.
 * Error thường thì người dùng chỉ thấy câu lỗi chung.
 */
export class UserError extends Error {
  readonly code = "P0001";
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}
