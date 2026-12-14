# Bảng thuật ngữ · Glossary (SAP SD ↔ Tiếng Việt)

> Nguồn chuẩn cho bộ từ điển giao diện `src/i18n/` (VI + EN). Tiếng Anh dùng thuật ngữ SAP SD/MM; tiếng Việt được chuẩn hoá theo cùng khái niệm.
> **Trạng thái: ĐÃ DUYỆT (2026-12-11).** Cột "Tiếng Việt đề xuất" là thuật ngữ chính thức; cột "Đổi?" = ✱ đánh dấu chỗ khác với giao diện cũ. Màn nào chuyển sang từ điển thì dùng thuật ngữ mới.
> Không áp dụng cho tên bảng / cột trong DB (giữ nguyên tiếng Anh như hiện tại).

## 1. Chứng từ & đối tượng chính

| Mã | English (SAP) | Tiếng Việt hiện tại | Tiếng Việt đề xuất | Đổi? | Ghi chú |
|---|---|---|---|---|---|
| sales_order | Sales Order (SO) | Đơn hàng | Đơn bán hàng | ✱ | Ngắn gọn trong menu: "Đơn bán" |
| order_item | Item | Dòng hàng / dòng | Mục (mục đơn hàng) | ✱ | "Mục 3", "Thêm mục", "3 mục cần xác nhận" |
| item_category | Item category | — | Loại mục | | Dự phòng, chưa dùng |
| quotation | Quotation | Báo giá | Báo giá | | Chứng từ `QT-`, đứng trước đơn bán |
| hand_carry | Hand carry | — | Xách tay | | Hình thức chuyến hàng |
| created_by | Created by | — | Người tạo | | Không sửa được |
| owner | Owner | Người phụ trách | Người phụ trách | | Đổi được |
| purchase_order | Purchase Order (PO) | Phiếu mua | Đơn mua hàng | ✱ | Menu: "Đơn mua" |
| purchase_requisition | Purchase Requisition list | Danh sách đi mua | Danh sách cần mua | ✱ | Gom theo nhà cung cấp |
| shipment | Shipment | Đợt hàng / Đợt | Chuyến hàng | ✱ | Tránh "Batch" (SAP Batch = lô sản xuất) |
| delivery | Delivery | Giao hàng | Giao hàng | | |
| incoming_payment | Incoming Payment | Thanh toán | Phiếu thu | ✱ | Menu: "Thu tiền" |
| down_payment | Down Payment | Tiền cọc | Tiền đặt cọc | ✱ | |
| receivables | Accounts Receivable | Công nợ | Công nợ phải thu | ✱ | Menu: "Công nợ" |
| customer | Customer (Sold-to party) | Khách hàng / Người mua | Khách hàng | | |
| ship_to | Ship-to party | Địa chỉ nhận | Địa chỉ giao hàng | ✱ | |
| vendor | Vendor | Người bán | Nhà cung cấp | ✱ | Cửa hàng / sàn ở Nhật |
| carrier | Carrier (Forwarding agent) | Vận chuyển / Đơn vị vận chuyển | Đơn vị vận chuyển | | |
| material | Material | Sản phẩm | Sản phẩm | | EN dùng "Material" |
| material_number | Material number (SKU) | SKU / Mã | Mã sản phẩm (SKU) | ✱ | |
| requested_text | Item description | Lời khách | Mô tả | ✱ | Chữ gõ ở mục đơn (khách nhắn hoặc admin tự nhập); "Mô tả đã nhập: …" khi đã khớp sản phẩm. Cột Excel nhập dữ liệu giữ tên "Lời khách đặt" |
| variant | Variant | Biến thể | Biến thể | | Màu, dung tích |
| alias | Alias (customer description) | Bí danh | Tên gọi khác | ✱ | |
| stock | Stock (returned to stock) | Hàng tồn | Hàng tồn kho | ✱ | Món khách từ chối, chuyển được cho khách khác |
| document_flow | Document Flow | Lịch sử chứng từ | Luồng chứng từ | ✱ | |
| document_number | Document number | Số chứng từ | Số chứng từ | | SO-, PO-, BT-… |
| change_log | Change log | Lịch sử thay đổi | Nhật ký thay đổi | ✱ | |

## 2. Giá & tài chính

| Mã | English (SAP) | Tiếng Việt hiện tại | Tiếng Việt đề xuất | Đổi? | Ghi chú |
|---|---|---|---|---|---|
| cost | Cost (COGS) | Giá vốn | Giá vốn | | |
| unit_cost | Unit cost | Giá vốn/đv | Giá vốn đơn vị | ✱ | |
| net_price | Net price | Giá bán | Giá bán (net) | ✱ | |
| proposed_price | Proposed price | Giá gợi ý | Giá đề xuất | ✱ | |
| markup | Markup % | % lãi | % lợi nhuận cộng thêm | ✱ | Ngắn: "% markup" |
| net_value | Net value | Thành tiền / Tổng | Giá trị (net) | ✱ | qty × giá bán |
| revenue | Revenue | Doanh thu | Doanh thu | | |
| gross_margin | Gross margin | Lợi nhuận gộp / LN | Lợi nhuận gộp | | Không viết tắt "LN" |
| margin_pct | Margin % | Biên LN | Tỷ suất lợi nhuận | ✱ | |
| freight | Freight | Cước | Cước vận chuyển | ✱ | |
| packing_cost | Packing cost | Đóng gói | Chi phí đóng gói | ✱ | |
| exchange_rate | Exchange rate | Tỷ giá | Tỷ giá | | |
| cost_currency | Purchase cost currency | Tiền tệ giá mua | Tiền tệ giá mua | | Cài đặt chỉ Super Admin thấy; mặc định VND |
| record_cost | Record purchase cost | Ghi giá mua | Ghi giá mua | | Nút trên dòng đơn, tạo phiếu mua một dòng |
| bought_at | Bought at | Nơi mua | Nơi mua | | Người bán trong hộp Ghi giá mua, không bắt buộc |
| balance | Balance | Số dư / Còn nợ | Số dư công nợ | ✱ | |
| incompletion | Incomplete (Incompletion log) | Cần xác nhận | Chưa hoàn chỉnh | ✱ | Cờ thiếu SKU / giá vốn / giá bán |

## 3. Trạng thái mục (Item status · logistics)

| Mã | English (SAP) | Tiếng Việt hiện tại | Tiếng Việt đề xuất | Đổi? | Ghi chú |
|---|---|---|---|---|---|
| WISHLIST | Inquiry | Wishlist | Yêu cầu (chưa chốt) | ✱ | SAP Inquiry: khách hỏi, chưa đặt |
| CONFIRMED | Confirmed | Đã chốt | Đã xác nhận đặt | ✱ | |
| PURCHASED | Procured | Đã mua | Đã mua | | |
| OUT_OF_STOCK | Out of stock | Hết hàng | Hết hàng | | |
| PACKED | Packed | Đã đóng gói | Đã đóng gói | | |
| SHIPPED | Goods issued (Shipped) | Đã chuyển | Đã gửi đi | ✱ | Tránh trùng nghĩa với "chuyển khách" |
| ARRIVED_VN | Arrived in Vietnam | Đã về VN | Đã về Việt Nam | | |
| DELIVERED | Delivered | Đã giao | Đã giao | | |
| COMPLETED | Completed | Hoàn tất | Hoàn tất | | |
| CANCELLED | Cancelled | Đã huỷ | Đã huỷ | | |
| RETURNED | Returned | Trả hàng | Đã trả hàng | ✱ | |
| TRANSFERRED | Transferred to another customer | Đã chuyển khách | Đã chuyển khách | | |

## 4. Trạng thái giá (Pricing status)

| Mã | English (SAP) | Tiếng Việt hiện tại | Tiếng Việt đề xuất | Đổi? |
|---|---|---|---|---|
| NOT_PRICED | Not quoted | Chưa báo giá | Chưa báo giá | |
| QUOTED | Quoted | Đã báo giá | Đã báo giá | |
| ACCEPTED | Accepted | Khách đồng ý | Khách đã đồng ý | ✱ |
| REJECTED | Rejected | Khách từ chối | Khách đã từ chối | ✱ |

## 5. Menu & vai trò

| Mã | English | Tiếng Việt hiện tại | Tiếng Việt đề xuất | Đổi? |
|---|---|---|---|---|
| dashboard | Overview | Tổng quan | Tổng quan | |
| reports | Reports | Báo cáo | Báo cáo | |
| settings | Settings | Cài đặt | Cài đặt | |
| users | Users | Người dùng | Người dùng | |
| roles | Roles & authorizations | Vai trò & quyền | Vai trò & phân quyền | ✱ |
| super_admin | Super Admin | Super Admin | Quản trị cấp cao | ✱ |
| admin_jp | Admin Japan | Admin JP | Quản trị Nhật | ✱ |
| admin_vn | Admin Vietnam | Admin VN | Quản trị Việt Nam | ✱ |
