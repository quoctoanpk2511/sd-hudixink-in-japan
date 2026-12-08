/**
 * VietQR (NAPAS 247, EMVCo MPM). Thuần, không phụ thuộc next/supabase.
 * Chỉ `vietQrSvg` dùng thư viện `qrcode` (chạy phía server).
 */

export class VietQrError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VietQrError";
  }
}

/**
 * Chuẩn hoá nội dung chuyển khoản: bỏ dấu tiếng Việt (đ -> d), IN HOA,
 * chỉ giữ [A-Z0-9 ] (bỏ cả dấu '-' vì một số ngân hàng tự cắt ký tự đặc biệt,
 * khiến nội dung đối soát bị lệch), gộp khoảng trắng, cắt tối đa `max` ký tự.
 */
export function normalizeTransferContent(s: string, max = 25): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

/** CRC16/CCITT-FALSE (poly 0x1021, init 0xFFFF), trả 4 ký tự hex in hoa. */
export function crc16ccitt(s: string): string {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= (s.charCodeAt(i) & 0xff) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function tlv(id: string, value: string): string {
  if (value.length > 99) throw new VietQrError("Giá trị QR quá dài");
  return id + String(value.length).padStart(2, "0") + value;
}

export type VietQrInput = {
  bin: string;
  accountNo: string;
  amountVnd?: number | null;
  content?: string | null;
};

export function buildVietQrPayload({ bin, accountNo, amountVnd, content }: VietQrInput): string {
  if (!/^\d{6}$/.test(bin)) throw new VietQrError("Mã BIN ngân hàng phải gồm 6 chữ số");
  if (!/^[A-Za-z0-9]{1,19}$/.test(accountNo)) throw new VietQrError("Số tài khoản phải gồm 1–19 chữ và số");
  const hasAmount = amountVnd != null;
  if (hasAmount && (!Number.isInteger(amountVnd) || amountVnd <= 0 || String(amountVnd).length > 13)) {
    throw new VietQrError("Số tiền phải là số nguyên dương (tối đa 13 chữ số)");
  }
  const amount = hasAmount ? String(amountVnd) : null;

  const merchant = tlv("00", "A000000727") + tlv("01", tlv("00", bin) + tlv("01", accountNo)) + tlv("02", "QRIBFTTA");
  const note = content ? normalizeTransferContent(content) : "";

  let out =
    tlv("00", "01") +
    tlv("01", amount ? "12" : "11") +
    tlv("38", merchant) +
    tlv("53", "704") +
    (amount ? tlv("54", amount) : "") +
    tlv("58", "VN") +
    (note ? tlv("62", tlv("08", note)) : "");
  out += "6304";
  return out + crc16ccitt(out);
}

/** Render payload thành SVG (server-side). */
export async function vietQrSvg(payload: string): Promise<string> {
  const QRCode = (await import("qrcode")).default;
  return QRCode.toString(payload, { type: "svg", errorCorrectionLevel: "M", margin: 2 });
}
