# Kế hoạch & Đề xuất chức năng — sd-hudixink-in-japan

> Tài liệu thiết kế cho webapp quản lý mua hộ mỹ phẩm / thực phẩm chức năng (TPCN) từ Nhật về Việt Nam, mô phỏng quy trình **Sales & Distribution (SD)** của SAP ở quy mô nhỏ.
>
> Cơ sở: file [`report-batch-1.xlsx`](../report-batch-1.xlsx) (Báo cáo doanh thu & lợi nhuận — Đợt 1).

---

## 1. Bài học từ `report-batch-1.xlsx`

File báo cáo Đợt 1 cho thấy cách làm hiện tại và các điểm đau mà app cần giải quyết:

| Hiện trạng trong Excel | Vấn đề | Giải pháp trong app |
|---|---|---|
| Khách ghi tên sản phẩm tự do ("Mascara Majorlica", "KCN elixir") rồi đối chiếu tay với bảng giá | Sai tên, nhầm mã | **Product master** + **bí danh (alias)** + tìm kiếm gần đúng khi tạo đơn |
| "Mascara Majolica màu 99" vs bảng giá "màu 999"; Curel 150ml/300ml | Không phân biệt biến thể | **Biến thể (variant)**: màu, dung tích, quy cách — mỗi biến thể có giá riêng |
| NMN có 2 loại (JT Lab và loại khác) | Một tên ứng với nhiều sản phẩm | Bắt buộc chọn đúng SKU khi xác nhận đơn |
| Giá vốn "250k/140k; chưa chốt", Matcha/Pocky thiếu giá | Thiếu dữ liệu nên không tính được lợi nhuận | Cờ **"Cần xác nhận"** trên dòng đơn; báo cáo tách riêng dòng đủ dữ liệu và dòng thiếu dữ liệu, **không ước đoán** |
| Các dòng sau dòng đầu không lặp mã đợt | Khó biết dòng thuộc đợt nào | Mỗi dòng đơn gắn **Đợt (Batch)** rõ ràng |
| Cước và đóng gói tính theo đơn vị (kVND/đv) | Phân bổ thủ công, đơn vị kVND dễ nhầm | Phân bổ cước theo **cân nặng** hoặc theo đơn vị, tự động; hiển thị **VND đầy đủ** |
| Giá gốc NMN 14,960,000 VND được quy đổi tay sang kVND | Nhầm đơn vị | Lưu tiền theo **đơn vị gốc** (JPY / VND), quy đổi theo **tỷ giá hiện hành** (mặc định 170 ₫/¥), lưu cố định trên từng phiếu mua |
| Công thức: Doanh thu = SL × giá bán; Chi phí = SL × (giá vốn + cước + đóng gói); LN gộp = DT − CP | — | Giữ nguyên công thức, tính tự động (xem §5) |

---

## 2. Phạm vi & nguyên tắc

- **Người dùng:** 1 Super Admin (chủ hệ thống), 1 Admin phía Nhật, 2 Admin phía VN. Sau này có thể thêm vai trò khác, nên phân quyền được thiết kế theo **vai trò + quyền cấu hình được** (xem §7).
- **Tiền tệ:** giá mua ở Nhật do Admin JP nhập bằng **VND** (mặc định, §10 #27). Mọi khoản thu của khách là **VND**, nên không có phí quẹt thẻ hay phí đổi tiền phía khách. Chế độ dự phòng **JPY** (chỉ Super Admin bật, người dùng không thấy lựa chọn này): giá mua nhập bằng yên và quy đổi theo **một tỷ giá hiện hành** trong cài đặt, mặc định **1 ¥ = 170 ₫**; Admin JP sửa được (§3.7). Cước của đơn vị vận chuyển tính bằng JPY luôn quy đổi theo tỷ giá này.
- **Giá bán:** **báo giá sau khi biết giá vốn**. App gợi ý giá theo công thức (giá vốn + cước ước tính + 10.000 ₫ đóng gói) × 120%, làm tròn lên 5.000 ₫. Admin chốt giá, báo cho khách, và ghi nhận riêng khi khách đồng ý (§3.8). Cũng có thể **báo giá trước khi mua** bằng chứng từ Báo giá `QT-` (§10 #22).
- **Hiển thị:** mọi số tiền dùng **VND đầy đủ** (`1.250.000 ₫`).
- **Responsive:** ưu tiên mobile, vì phần lớn thao tác diễn ra trên điện thoại khi đang đi mua ở Nhật hoặc đi giao ở VN.
- **Theo chuẩn SAP SD:** dữ liệu được chia thành master data, chứng từ (document) có số chứng từ, luồng chứng từ (document flow) và trạng thái rõ ràng. Không xoá cứng chứng từ đã phát sinh; chứng từ sai thì huỷ (cancel).

### Ánh xạ thuật ngữ SAP → app

| SAP | Trong app | Ghi chú |
|---|---|---|
| Material Master (MM01) | Sản phẩm (Product) | Kèm biến thể và bí danh |
| Customer Master — Sold-to / Ship-to (XD01) | Người mua (Customer) | Một khách có thể có nhiều địa chỉ nhận |
| Vendor Master (XK01) | Người bán (Vendor) | Cửa hàng hoặc sàn ở Nhật |
| Forwarding agent / Carrier | Đơn vị vận chuyển (Carrier) | Cước theo kg; cân thật hoặc cân quy đổi |
| Exchange rates (OB08), một loại tỷ giá cố định | Tỷ giá (FX rate) | Một tỷ giá hiện hành (mặc định 170 ₫/¥); phiếu mua lưu lại tỷ giá lúc tạo |
| Pricing procedure — cost-plus (VK11 / condition PR00 + markup) | Giá gợi ý & Báo giá | Giá vốn + cước ước tính + đóng gói + % lãi, làm tròn |
| Incompletion log | Cờ "Cần xác nhận" | Dòng thiếu SKU / giá vốn / giá bán |
| Quotation (VA21) | Báo giá (Quotation) `QT-…` | Chứng từ đứng trước đơn bán; khách đồng ý thì tạo đơn bán từ báo giá. Không bắt buộc |
| Sales Order (VA01) | Đơn hàng (Sales Order) | Header + các dòng (item) |
| Purchase Order (ME21N) | Phiếu mua (Purchase) | Ghi nhận mua thực tế ở Nhật, kèm ngày mua và tỷ giá áp dụng |
| Outbound Delivery (VL01N) + Shipment (VT01N) | Đợt / Lô vận chuyển (Batch / Shipment) | Gom hàng gửi về VN |
| Goods Issue / Proof of Delivery | Giao hàng (Delivery) | Giao cho khách ở VN |
| Down payment + Incoming payment (F-28) | Cọc & Thanh toán | Công nợ khách hàng; chưa làm Billing/hoá đơn |
| Document Flow | Lịch sử chứng từ | Từ wishlist đến thanh toán |
| Authorization objects / PFCG roles | Vai trò & Quyền | Super Admin tạo vai trò mới, gán quyền |
| Number range | Số chứng từ | `SO-2026-0001`, `PO-…`, `BT-…`, `DL-…` |

---

## 3. Các module & chức năng đề xuất

Mức ưu tiên: **P0** = bắt buộc cho MVP · **P1** = nên có · **P2** = mở rộng.

### 3.1 Sản phẩm (Product / Material Master)

**Thông tin cơ bản**

| Trường | Ví dụ | Ưu tiên |
|---|---|---|
| Mã SKU (tự sinh) | `MAT-000123` | P0 |
| Tên tiếng Việt | Kem chống nắng Elixir Tone up hồng | P0 |
| Tên gốc (tiếng Nhật / Anh) | エリクシール トーンアップ ピンク | P1 |
| Thương hiệu | Elixir, Shiseido, Curel, DHC, Decorte, Majolica… | P0 |
| Danh mục | Mỹ phẩm · TPCN · Thuốc OTC · Thực phẩm · Khác | P0 |
| Biến thể | Màu 999 · 150ml / 300ml · 210 viên | P0 |
| Đơn vị tính | cái, hộp, tuýp, gói | P0 |
| Mã vạch JAN | 4901872… | P1 |
| Khối lượng (g), kể cả bao bì | 120 | P0 (dùng để tính cước) |
| Hình ảnh | nhiều ảnh | P1 |
| Link nguồn | Amazon JP, Rakuten, Matsukiyo… | P1 |
| Giá vốn tham khảo (JPY) | ¥1,980; tự cập nhật theo lần mua gần nhất | P0 |
| % lãi riêng (ghi đè % mặc định) | 25% | P1 |
| Giá bán gần nhất (VND) | 450.000 ₫; chỉ để tham khảo, không tự áp vào đơn mới | P1 |
| Người bán ưu tiên | Matsukiyo Shinjuku | P1 |
| Bí danh tìm kiếm | "majorlica", "kcn elixir", "kem mắt elixir" | P0 |
| Hạn chế vận chuyển | Chất lỏng · Dạng xịt · Pin · Thuốc (cần khai báo) | P1 |
| Hạn sử dụng / Lot | theo từng lần mua | P2 |
| Trạng thái master | Đang bán · Ngừng bán | P0 |

**Chức năng**

- P0: CRUD sản phẩm và biến thể, tìm kiếm theo tên, bí danh và thương hiệu.
- P0: Import từ Excel/CSV (bảng "List đồ" hiện có).
- P1: Quét mã vạch JAN bằng camera điện thoại để tìm hoặc tạo sản phẩm.
- P1: Lịch sử giá vốn (JPY) và tỷ giá theo từng lần mua để thấy giá lên hay xuống.

### 3.2 Vòng đời một món hàng

Trạng thái nằm trên **dòng đơn hàng (order item)**, không nằm trên product master: cùng một sản phẩm có thể đang ở nhiều trạng thái với nhiều khách khác nhau.

Vì giá bán chỉ được báo **sau khi mua**, mỗi dòng có **hai trục trạng thái độc lập**:

1. **Trạng thái hàng (logistics)**: món hàng đang ở đâu.
2. **Trạng thái giá (pricing)**: đã báo giá cho khách chưa.

Báo giá không chặn việc đóng gói và gửi hàng. Chỉ khi **giao cho khách** thì dòng mới bắt buộc phải có giá đã chốt.

#### 3.2.1 Trạng thái hàng

```
                ┌──────────── Huỷ (CANCELLED) ◄──────── (từ bất kỳ bước nào trước SHIPPED)
                │
WISHLIST ──► CONFIRMED ──► PURCHASED ──► PACKED ──► SHIPPED ──► ARRIVED_VN ──► DELIVERED ──► COMPLETED
Wishlist     Đã chốt       Đã mua        Đã đóng    Đã chuyển   Đã về VN       Đã giao       Hoàn tất
             (khách muốn   (có giá vốn   gói        (gửi đi)    (kho VN)       / Đã nhận     (đã thanh toán)
              mua, chưa     JPY + tỷ giá
              có giá)       áp dụng)
                              │
                              └──► OUT_OF_STOCK (Hết hàng) ──► quay lại CONFIRMED hoặc CANCELLED
                                                                   DELIVERED ──► RETURNED (Trả hàng)
```

| Mã | Tên | Vai trò cập nhật | Điều kiện |
|---|---|---|---|
| `WISHLIST` | Wishlist | Admin VN | Chỉ là ý định |
| `CONFIRMED` | Đã chốt | Admin VN | Có SKU và số lượng; **chưa cần giá bán** |
| `PURCHASED` | Đã mua | Admin JP | Có phiếu mua: giá vốn JPY, người bán, **ngày mua và tỷ giá áp dụng** |
| `OUT_OF_STOCK` | Hết hàng | Admin JP | — |
| `PACKED` | Đã đóng gói | Admin JP | Đã gán vào một đợt |
| `SHIPPED` | Đã chuyển | Admin JP | Đợt có đơn vị vận chuyển và mã vận đơn |
| `ARRIVED_VN` | Đã về VN | Admin VN | Đã kiểm hàng |
| `DELIVERED` | Đã giao / Đã nhận | Admin VN | Khách đã nhận; **giá phải ở trạng thái `ACCEPTED`** |
| `COMPLETED` | Hoàn tất | Hệ thống | Đã giao và đã thanh toán đủ |
| `CANCELLED` | Huỷ | Admin VN / Super Admin | Ghi lý do |
| `RETURNED` | Trả hàng | Admin VN / Super Admin | Ghi lý do và cách xử lý tiền |

#### 3.2.2 Trạng thái giá

```
NOT_PRICED ──► QUOTED ──► ACCEPTED
Chưa báo giá   Đã báo giá  Khách đồng ý
                  │
                  └──► REJECTED (Khách từ chối) ──► món thành hàng tồn, chuyển sang khách khác (§3.8)
```

| Mã | Điều kiện |
|---|---|
| `NOT_PRICED` | Mặc định khi tạo dòng |
| `QUOTED` | Có giá vốn và đã chốt giá bán; đã gửi báo giá cho khách |
| `ACCEPTED` | Khách đồng ý giá. **Bước này được ghi nhận riêng** (ai ghi, lúc nào, ghi chú, ví dụ "khách OK qua Zalo"); không tự động chuyển |
| `REJECTED` | Khách không lấy nữa |

**Chức năng**

- P0: Đổi trạng thái hàng loạt, ví dụ chọn 20 dòng rồi chuyển sang "Đã chuyển".
- P0: Lưu lịch sử mỗi lần đổi trạng thái hoặc đổi giá (ai, khi nào, giá trị cũ → mới, ghi chú).
- P0: Cờ **"Cần xác nhận"** độc lập với trạng thái, kèm lý do: thiếu giá vốn, chưa rõ biến thể, chưa rõ sản phẩm, đã mua nhưng chưa báo giá quá N ngày…
- P1: Bảng Kanban theo trạng thái, kéo-thả được trên mobile.

### 3.3 Người mua (Customer — Sold-to / Ship-to)

| Trường | Ưu tiên |
|---|---|
| Mã khách (`C-0001`), tên hiển thị ("Lâm Hoa", "Chị Xuân") | P0 |
| Số điện thoại, Zalo, Facebook | P0 |
| Địa chỉ nhận hàng (nhiều địa chỉ, có một địa chỉ mặc định) | P0 |
| Nhóm khách: Khách lẻ · Khách sỉ · Người nhà | P1 |
| % lãi riêng theo nhóm khách hoặc theo khách (ví dụ người nhà lấy lãi thấp) | P1 |
| Hạn mức công nợ | P2 |
| Ghi chú (sở thích, loại da…) | P1 |

**Chức năng**

- P0: Danh sách khách, lịch sử đơn và tổng chi tiêu của từng khách.
- P0: **Công nợ**: đã đặt bao nhiêu, đã cọc bao nhiêu, còn nợ bao nhiêu.
- ~~P1: Gửi link tra cứu đơn cho khách~~ (bỏ, §10 #18: khách không truy cập app).
- ~~P2: Cổng khách hàng tự tạo wishlist~~ (bỏ, §10 #18).

### 3.4 Người bán (Vendor) & Phiếu mua (Purchase)

Người bán là cửa hàng hoặc kênh mua ở Nhật: Matsumoto Kiyoshi, Don Quijote, Cosme, Amazon JP, Rakuten, Mercari…

| Trường người bán | Ưu tiên |
|---|---|
| Mã (`V-001`), tên, loại (cửa hàng / online) | P0 |
| Địa chỉ hoặc link, chi nhánh | P1 |
| Chính sách miễn thuế (tax-free), điều kiện giá tối thiểu | P1 |
| Chương trình thẻ thành viên, tích điểm | P2 |

**Phiếu mua** (`PO-2026-0001`): mỗi lần thanh toán ở một cửa hàng là một phiếu.

Phiếu mua là **tuỳ chọn**: Admin JP có thể bấm **Ghi giá mua** ngay trên dòng đơn đã chốt; app tự tạo một phiếu một dòng ở nền. Người bán không bắt buộc. Mỗi phiếu lưu cố định **tiền tệ** (`currency`) và **hệ số quy đổi** (`fx_rate_jpy_vnd`): tỷ giá thật ở chế độ JPY, **1** ở chế độ VND. Giá vốn VND = đơn giá × hệ số, nên công thức giá gợi ý giữ nguyên cho cả hai chế độ.

| Trường | Ghi chú |
|---|---|
| Người bán, **ngày mua** | |
| **Tỷ giá JPY→VND áp dụng** | Tự lấy tỷ giá hiện hành trong cài đặt lúc tạo phiếu (§3.7) và lưu cố định |
| Các dòng: dòng đơn hàng được mua, số lượng, đơn giá JPY | Đơn giá là giá thực trả sau thuế / giảm giá |
| Tổng tiền JPY, ảnh hoá đơn (receipt) | Ảnh: P1 |

**Chức năng**

- P0: Tạo phiếu mua; các dòng đơn liên quan tự chuyển sang `PURCHASED`. Giá vốn và tỷ giá được ghi (snapshot) xuống dòng đơn.
- P1: So sánh giá vốn một sản phẩm giữa các người bán.
- P1: Danh sách đi mua (shopping list) gom theo người bán: "đến Matsukiyo thì mua những gì".

### 3.5 Đơn vị vận chuyển (Carrier)

| Trường | Ưu tiên |
|---|---|
| Mã, tên (EMS, công ty ký gửi, xách tay…) | P0 |
| Liên hệ | P0 |
| Đơn giá cước: JPY hoặc VND / kg | P0 |
| **Cách tính cân** (§3.5.1): Cân thật *(mặc định)* · Cân quy đổi thể tích · Lấy số lớn hơn | P0 |
| Hệ số quy đổi thể tích (ví dụ 5000 hoặc 6000), chỉ dùng khi tính theo thể tích | P0 |
| Phí tối thiểu, **không bắt buộc**: để trống nghĩa là không áp dụng | P0 |
| Phụ phí theo loại hàng | P1 |
| Thời gian vận chuyển dự kiến | P1 |
| Hạn chế hàng hoá (chất lỏng, thuốc, pin) | P1 |
| Link tra mã vận đơn | P1 |

#### 3.5.1 Cách tính cân cước

Mỗi đơn vị vận chuyển có một cách tính cân mặc định. Khi tạo đợt, giá trị này được sao sang đợt và có thể sửa riêng cho đợt đó.

```
cân_thật (kg)       = tổng cân các thùng                       ← mặc định
cân_thể_tích (kg)   = Σ (dài × rộng × cao [cm]) / hệ_số_quy_đổi
cân_tính_cước       = cân_thật | cân_thể_tích | max(cân_thật, cân_thể_tích)   (theo cài đặt)
cước_đợt            = max(cân_tính_cước × đơn_giá, phí_tối_thiểu nếu có)
```

- Nếu cước thực tế bên vận chuyển báo khác số tính ra, admin nhập **cước thực tế** cho đợt. Phân bổ luôn dùng số thực tế; số tính ra chỉ để tham khảo.
- Kích thước thùng chỉ phải nhập khi đợt tính theo thể tích hoặc lấy số lớn hơn.
- Cước tính bằng JPY thì quy đổi theo tỷ giá hiện hành lúc nhập cước của đợt, và lưu cố định trên đợt.

### 3.6 Đợt (Batch / Shipment)

Mỗi lần gom hàng gửi về VN là một **Đợt**, tương ứng với "Đợt 1" trong báo cáo.

| Trường | Ghi chú |
|---|---|
| Mã đợt `BT-2026-01`, tên | |
| Ngày gửi, ngày về dự kiến, ngày về thực tế | |
| Hình thức | `CARRIER` (đơn vị vận chuyển) hoặc `HAND_CARRY` (xách tay) |
| Đơn vị vận chuyển, mã vận đơn | Chỉ với `CARRIER` |
| Người xách | Chỉ với `HAND_CARRY` |
| Cách tính cân (sao từ đơn vị vận chuyển, sửa được) | Cân thật / Thể tích / Lấy số lớn hơn |
| Danh sách thùng: cân thật (kg), kích thước (cm) | Kích thước chỉ bắt buộc khi tính theo thể tích |
| Cân tính cước, cước tính ra, **cước thực tế** (VND) | Phân bổ dùng cước thực tế |
| Phí đóng gói (thùng, băng keo, chống sốc) | |
| Phí hải quan / thông quan | **Mặc định không có**; chỉ thêm khi phát sinh |
| Chi phí khác (đi lại…) | |
| Trạng thái: Đang gom → Đã gửi → Đã về → Đã đóng sổ | Đã đóng sổ thì không sửa được nữa |

Đợt **không có tỷ giá riêng**. Mỗi món mang tỷ giá đã lưu trên phiếu mua của nó. Nếu Admin JP đổi tỷ giá giữa chừng, một đợt có thể gồm hàng với tỷ giá khác nhau.

**Phân bổ chi phí** (P0): cước và đóng gói của đợt được phân bổ xuống từng dòng hàng.

- **Theo khối lượng** (mặc định): `cước_dòng = tổng_cước × (khối_lượng_dòng / tổng_khối_lượng)`
- **Theo số lượng**: chia đều cho mỗi đơn vị.
- **Nhập tay**: ghi đè cước/đv cho từng dòng, giống cột "Cước/đv" trong báo cáo hiện tại.
- Phí hải quan và chi phí khác chỉ được phân bổ khi có phát sinh. Chúng đi theo cùng phương pháp phân bổ với cước.

**Một đơn, nhiều đợt:** đợt được gắn trên **từng dòng**, không gắn trên header. Vì vậy một đơn có thể giao qua nhiều đợt: dòng nào mua được trước thì gửi trước. Báo cáo theo đợt chỉ lấy các dòng thuộc đợt đó. Đơn chỉ chuyển sang "Hoàn tất" khi mọi dòng chưa huỷ đều đã hoàn tất.

### 3.7 Tỷ giá (FX rate)

**Quyết định: dùng một tỷ giá hiện hành cho mọi ngày, mặc định 1 ¥ = 170 ₫.**

- Tỷ giá nằm trong cài đặt `app_settings.fx_rate_jpy_vnd`. Admin JP và Super Admin sửa được (quyền `settings.fx`). Mỗi lần sửa được lưu lịch sử: ai sửa, lúc nào, giá trị cũ → mới.
- Khi tạo phiếu mua, app lấy tỷ giá hiện hành và **lưu cố định trên phiếu và trên từng dòng đơn**. Đổi tỷ giá sau đó **chỉ áp dụng cho phiếu mua mới**. Giá vốn, giá đã báo và lợi nhuận của hàng đã mua không bị thay đổi.
- Không có phí quẹt thẻ hay phí đổi tiền: khoản thu luôn là VND.
- Màn phiếu mua hiển thị tỷ giá đang áp dụng, để Admin JP nhận ra nếu cần cập nhật trước khi mua.

### 3.8 Đơn hàng & Báo giá (Sales Order & Pricing)

**Header**

| Trường | Ghi chú |
|---|---|
| Số đơn `SO-2026-0001` | Tự sinh |
| Khách hàng, địa chỉ nhận | |
| Ngày đặt, kênh (Zalo / Facebook / trực tiếp) | |
| % cọc, tiền cọc yêu cầu | % cọc lấy từ **cài đặt mặc định** (hiện là 0%), sửa được theo từng đơn; tiền cọc = % × tổng giá bán đã báo |
| Tiền cọc đã nhận | Cộng từ các khoản thanh toán loại "cọc" của đơn |
| Trạng thái tổng | Suy ra từ trạng thái các dòng |
| Người tạo | Tự ghi theo người đăng nhập, không sửa |
| Người phụ trách | Chọn khi tạo, đổi được sau; mặc định là người tạo |
| Từ báo giá `QT-…` | Khi đơn được tạo từ báo giá |
| Ghi chú | |

**Dòng (Item)**

| Trường | Ghi chú |
|---|---|
| Sản phẩm khách đặt (text gốc) | Giữ nguyên lời khách, ví dụ "1 kem mắt elixir" |
| Sản phẩm / biến thể đối chiếu (SKU) | Bắt buộc trước khi chuyển sang `CONFIRMED` |
| Số lượng | |
| **Giá vốn/đv (JPY)**, **ngày mua**, **tỷ giá** | Ghi từ phiếu mua |
| Giá vốn/đv (VND) | = giá vốn JPY × tỷ giá áp dụng |
| Cước/đv, Đóng gói/đv **ước tính** (VND) | Dùng để gợi ý giá, trước khi đợt có cước thực tế |
| **Giá gợi ý/đv (VND)** | Tự tính, xem dưới |
| **Giá bán/đv (VND)** | Admin chốt khi báo giá; mặc định bằng giá gợi ý |
| Cước/đv, Đóng gói/đv **thực tế** (VND) | Phân bổ từ đợt |
| Doanh thu, Tổng chi phí, LN gộp, Biên LN | Tự tính theo số thực tế (xem §5) |
| Đợt | |
| Trạng thái hàng, trạng thái giá, cờ "Cần xác nhận" + lý do | |

**Giá gợi ý (cost-plus)**

```
giá_vốn_vnd/đv     = giá_vốn_jpy × tỷ_giá_áp_dụng          (mặc định 170)
cước_ước_tính/đv   = khối_lượng_sp (kg) × đơn_giá_cước của đơn vị vận chuyển mặc định
đóng_gói_ước_tính  = app_settings.default_packing_per_unit_vnd   (10.000 ₫)
giá_gợi_ý/đv       = làm_tròn_lên( (giá_vốn_vnd + cước_ước_tính + đóng_gói_ước_tính) × (1 + %lãi),
                                   bước_làm_tròn )
                                                                  (bước làm tròn: 5.000 ₫)
%lãi               = % của khách / nhóm khách  →  % của sản phẩm  →  % mặc định (20%)
```

*Ví dụ:* sản phẩm ¥1.980, cước ước tính 30.000 ₫
→ giá vốn = 1.980 × 170 = 336.600 ₫
→ (336.600 + 30.000 + 10.000) × 1,2 = 451.920 ₫
→ làm tròn lên **455.000 ₫**.

**Chức năng**

- P0: Tạo đơn nhanh trên mobile: gõ tên, hệ thống gợi ý sản phẩm theo bí danh. Đơn tạo ra chưa cần giá.
- P0: **Màn hình "Chờ báo giá"**: liệt kê các dòng đã mua nhưng chưa báo giá, gom theo khách, kèm giá vốn, giá gợi ý và ô sửa giá bán. Báo giá cả đơn bằng một lần bấm.
- P0: **Ghi nhận khách đồng ý** riêng cho từng dòng hoặc cả đơn: `QUOTED` → `ACCEPTED`, lưu người ghi, thời điểm và ghi chú. Màn "Chờ khách phản hồi" liệt kê các báo giá chưa có trả lời và số ngày đã chờ.
- P0: Báo giá thấp hơn giá vốn + chi phí ước tính thì hiện cảnh báo (không chặn).
- P0: **Sao chép nội dung báo giá** gửi qua Zalo/Messenger, ví dụ:
  `Chị Xuân ơi, đơn SO-2026-0012: 1 Curel sữa rửa mặt 150ml — 320.000 ₫; 1 Cure Aqua Gel — 520.000 ₫. Tổng 840.000 ₫.`
- P0: **Dán danh sách tự do** (copy từ tin nhắn Zalo), hệ thống tách thành từng dòng và gợi ý SKU; dòng chưa khớp được gắn "Cần xác nhận".
- P0: Gán dòng vào đợt, đổi trạng thái hàng loạt.
- P1: Khách từ chối báo giá (`REJECTED`): món trở thành **hàng tồn** và có thể chuyển sang đơn của khách khác, giữ nguyên giá vốn.
- P1: Document flow: xem cả chuỗi Wishlist → Đơn → Phiếu mua → Báo giá → Đợt → Giao → Thanh toán.
- ~~P2: In hoặc xuất phiếu giao hàng / phiếu thu~~ (bỏ, §10 #21).

### 3.9 Thanh toán & Công nợ (AR)

- P0: Ghi nhận các khoản thanh toán của khách: cọc, trả thêm, hoàn tiền. Luôn bằng VND. Phương thức: tiền mặt, chuyển khoản, MoMo…
- P0: **Cọc**: làm đủ chức năng ngay từ đầu dù hiện khách thường cọc 0%. % cọc mặc định cài ở màn Admin; khi tạo đơn, giá trị này được sao vào đơn và sửa được. Nếu cọc > 0, đơn hiển thị "Chờ cọc" cho tới khi nhận đủ (chỉ để nhắc, không chặn quy trình).
- P0: Công nợ theo khách = Σ giá bán các dòng đã giao − Σ đã thanh toán.
- Không xuất hoá đơn hay phiếu thu theo mẫu (chưa cần).
- P1: Mã QR VietQR theo số tiền còn nợ.
- P2: Nhắc nợ.

### 3.10 Quản lý doanh thu (Reporting)

| Báo cáo | Mô tả | Ưu tiên |
|---|---|---|
| **Báo cáo theo đợt** | Bản thay thế cho `report-batch-1.xlsx`: thẻ KPI (Doanh thu, Chi phí, LN gộp, Biên LN, Số dòng cần xác nhận) + bảng chi tiết từng dòng | P0 |
| Doanh thu theo khách | Ai mua nhiều, ai còn nợ | P0 |
| Chờ báo giá / Chờ khách phản hồi | Các dòng đã mua mà chưa báo giá, và các báo giá khách chưa trả lời, kèm số ngày đã chờ | P0 |
| Chất lượng dữ liệu | Danh sách dòng thiếu giá vốn / giá bán / biến thể | P0 |
| Xuất Excel | Giữ bố cục báo cáo hiện tại, tiền ghi bằng VND đầy đủ | P0 |
| Doanh thu theo sản phẩm / thương hiệu / danh mục | Mặt hàng nào lãi nhất | P1 |
| So sánh LN ước tính và LN thực tế | Giá gợi ý dùng cước ước tính; sau khi đợt có cước thực tế thì xem chênh lệch | P1 |
| Xu hướng theo tháng / theo đợt | Biểu đồ | P1 |

**Quy tắc báo cáo** (giữ đúng tinh thần của report-batch-1):

- **Doanh thu** cộng các dòng khách đã đồng ý giá (`ACCEPTED`). Dòng `QUOTED` hiển thị riêng thành "doanh thu dự kiến".
- **Chi phí và lợi nhuận** chỉ cộng các dòng **đủ dữ liệu** (giá vốn + tỷ giá + giá bán đã đồng ý + cước thực tế + đóng gói thực tế).
- Dòng thiếu dữ liệu **không bị ước đoán**; dòng đó được liệt kê riêng với lý do.
- Dòng đã huỷ hoặc bị từ chối không được tính.

### 3.11 Quản trị

- P0: Người dùng, vai trò & phân quyền (§7).
- P0: Danh mục cấu hình: danh mục sản phẩm, thương hiệu, phương thức thanh toán.
- P0: **Cài đặt mặc định** (bảng `app_settings`). Super Admin sửa được tất cả; Admin JP chỉ sửa được tỷ giá. Mọi thay đổi đều lưu lịch sử (ai, lúc nào, giá trị cũ → mới):

  | Khoá | Mặc định | Dùng khi |
  |---|---|---|
  | `default_deposit_pct` | `0` | Tạo đơn hàng |
  | **`fx_rate_jpy_vnd`** | **`170`** (1 ¥ = 170 ₫), áp dụng cho mọi ngày | Tạo phiếu mua, quy đổi cước JPY. Admin JP sửa được |
  | `default_markup_pct` | `20` | Tính giá gợi ý |
  | `price_rounding_vnd` | `5000` (làm tròn **lên** 5.000 ₫) | Tính giá gợi ý |
  | `default_packing_per_unit_vnd` | `10000` | Tính giá gợi ý |
  | `default_carrier_id` | — | Ước tính cước khi gợi ý giá |
  | `default_weight_basis` | `actual` (cân thật) | Tạo đơn vị vận chuyển mới |
  | `default_volumetric_divisor` | `6000` | Tạo đơn vị vận chuyển mới |
  | `default_allocation_method` | `by_weight` | Tạo đợt |
  | `currency_display` | `VND` đầy đủ, ví dụ `1.250.000 ₫` | Toàn bộ giao diện và báo cáo |
- P1: Nhật ký thao tác (audit log).
- P1: Sao lưu / xuất toàn bộ dữ liệu.

---

## 4. Mô hình dữ liệu (PostgreSQL / Supabase)

```
auth.users ── profiles ──< user_roles >── roles ──< role_permissions >── permissions

brands ─┐
categories ─┤
            └──< products ──< product_variants ──< product_aliases
                                     │
vendors ──< purchases ──< purchase_items >── order_items   (giá JPY, ngày mua, tỷ giá áp dụng)
                                     │
customers ──< customer_addresses     │
    │                                │
    └──< sales_orders ──< order_items >──┘
                            │    │
                            │    └──< order_item_history (trạng thái + giá)
                            │
carriers ──< batches ───────┘ (order_items.batch_id)
               │
               ├──< batch_parcels (thùng: cân, kích thước)
               └──< batch_costs (đóng gói, hải quan nếu có, phí khác)

customers ──< payments ──< payment_allocations >── sales_orders

number_ranges   (object, prefix, year, next_value)
app_settings    (key, value)   ← gồm fx_rate_jpy_vnd = 170
app_settings_history
audit_logs
```

**Các bảng chính** (rút gọn):

```sql
-- Phân quyền
profiles         (id → auth.users, full_name, phone, region, is_active)  -- region: JP | VN
roles            (id, code, name, description, is_system)    -- super_admin, admin_jp, admin_vn, ...
permissions      (code, module, description)                 -- 'order.create', 'finance.view_cost', ...
role_permissions (role_id, permission_code)
user_roles       (user_id, role_id)                          -- 1 người có thể có nhiều vai trò

-- Master data
products         (id, sku, name_vi, name_origin, brand_id, category_id, uom,
                  weight_g, jan_code, image_urls[], source_url,
                  shipping_restrictions[], markup_pct, is_active, created_at, ...)
product_variants (id, product_id, variant_sku, label,            -- "màu 999", "300ml"
                  weight_g, ref_cost_jpy, last_price_vnd, is_active)
product_aliases  (id, variant_id, alias)                          -- "majorlica", "kcn elixir"

customers        (id, code, name, phone, zalo, facebook, group, markup_pct, note)
vendors          (id, code, name, type, url, address, tax_free, note)
carriers         (id, code, name, contact, rate_per_kg, rate_currency,   -- JPY | VND
                  weight_basis,                                    -- actual (default) | volumetric | max
                  volumetric_divisor, min_fee, lead_time_days, tracking_url_tpl)
                  -- min_fee NULL = không có phí tối thiểu

-- Chứng từ
purchases        (id, po_number, vendor_id, purchase_date, fx_rate_jpy_vnd,
                  total_jpy, receipt_url, created_by, status)
purchase_items   (id, purchase_id, order_item_id, qty, unit_cost_jpy)

batches          (id, code, name, carrier_id, tracking_no,
                  ship_date, eta, arrived_date,
                  weight_basis, volumetric_divisor, rate_per_kg, min_fee,   -- sao từ carrier
                  shipping_calculated_vnd, shipping_actual_vnd,
                  allocation_method, status)
batch_parcels    (id, batch_id, weight_kg, length_cm, width_cm, height_cm)
batch_costs      (id, batch_id, type, amount_vnd, note)          -- packing | customs | other

sales_orders     (id, so_number, customer_id, address_id, order_date, channel,
                  owner_id, deposit_pct, deposit_required_vnd, note, status)
order_items      (id, sales_order_id, line_no, requested_text, variant_id, qty,
                  -- giá vốn (snapshot từ phiếu mua)
                  unit_cost_jpy, purchase_date, fx_rate_jpy_vnd, vendor_id,
                  -- báo giá
                  est_unit_shipping_vnd, est_unit_packing_vnd, markup_pct,
                  suggested_unit_price_vnd, unit_price_vnd,
                  price_status, quoted_at, quoted_by, accepted_at, accepted_by, accept_note,
                  -- chi phí thực tế (phân bổ từ đợt)
                  unit_shipping_vnd, unit_packing_vnd, shipping_override,
                  batch_id, status, needs_review, review_reason, note)
order_item_history (id, order_item_id, field, old_value, new_value,
                  changed_by, changed_at, note)

payments         (id, customer_id, paid_at, amount_vnd, kind,          -- deposit | payment | refund
                  method, reference, note)
payment_allocations (payment_id, sales_order_id, amount_vnd)

app_settings     (key, value jsonb, updated_by, updated_at)
app_settings_history (id, key, old_value, new_value, changed_by, changed_at)
```

**Quy ước:**

- Tiền VND lưu kiểu `numeric(14,0)` (đồng), tiền JPY lưu `numeric(12,0)` (yên), tỷ giá lưu `numeric(10,4)`. Giao diện và báo cáo hiển thị **VND đầy đủ** (`1.250.000 ₫`). Khi import Excel cũ có số liệu kVND thì nhân 1.000 lúc nhập.
- Giá vốn, tỷ giá và giá bán trên `order_items` là **bản sao tại thời điểm giao dịch** (snapshot). Sửa master data hoặc đổi tỷ giá trong cài đặt **chỉ áp dụng cho phiếu mua tạo sau đó**, không làm thay đổi chứng từ cũ.
- Các cột tính toán (doanh thu, chi phí, lợi nhuận) để trong **view** `v_order_item_financials`, không lưu cứng.
- **Giá vốn tách bảng** `order_item_costs` (1-1 với `order_items`): RLS chỉ áp dụng theo dòng, không theo cột, nên cột giá vốn được tách sang bảng riêng có policy `finance.view_cost`. View `v_order_item_financials` (security invoker) tự trả NULL cho cột giá vốn khi người xem thiếu quyền, và trả NULL cho cột lợi nhuận khi thiếu `finance.view_profit`.
- **Row Level Security** dùng hàm `has_permission('<code>')`, đọc từ `user_roles` → `role_permissions`. Không viết cứng tên vai trò trong policy, nên thêm vai trò mới không cần sửa migration.

---

## 5. Công thức tính

Cho mỗi dòng đơn hàng (số **thực tế**, dùng cho báo cáo):

```
giá_vốn_vnd/đv   = unit_cost_jpy × fx_rate_jpy_vnd            (tỷ giá lưu trên phiếu mua)
doanh_thu        = qty × unit_price_vnd
tổng_chi_phí     = qty × (giá_vốn_vnd/đv + unit_shipping_vnd + unit_packing_vnd)
lợi_nhuận_gộp    = doanh_thu − tổng_chi_phí
biên_LN          = lợi_nhuận_gộp / doanh_thu

đủ_dữ_liệu       = price_status = ACCEPTED và unit_price_vnd, unit_cost_jpy, fx_rate,
                   unit_shipping, unit_packing đều có giá trị
```

Giá gợi ý dùng cước và đóng gói **ước tính** (§3.8). Báo cáo lợi nhuận dùng cước và đóng gói **thực tế** phân bổ từ đợt. Chênh lệch giữa hai số được xem ở báo cáo P1.

Theo đợt:

```
Doanh thu đợt            = Σ doanh_thu       (dòng ACCEPTED, chưa huỷ)
Doanh thu dự kiến        = Σ doanh_thu       (dòng QUOTED, khách chưa trả lời)
Chi phí đợt (đủ dữ liệu) = Σ tổng_chi_phí    (dòng đủ dữ liệu)
LN gộp đợt (đủ dữ liệu)  = Σ lợi_nhuận_gộp   (dòng đủ dữ liệu)
Biên LN                  = LN gộp / Σ doanh_thu của dòng đủ dữ liệu
Dòng cần xác nhận        = count(needs_review OR NOT đủ_dữ_liệu)
```

*Chưa tính:* chiết khấu cho khách, chi phí chung (đi lại, phí chuyển khoản). Hai khoản này có thể đưa vào `batch_costs.type = other` và hiển thị ở mức đợt (lợi nhuận ròng), ưu tiên P1.

---

## 6. Màn hình chính (responsive)

| Màn hình | Ai dùng chính | Mobile | Desktop |
|---|---|---|---|
| Dashboard | Tất cả (nội dung theo quyền) | Thẻ KPI xếp dọc, việc cần làm: dòng cần xác nhận, chờ báo giá, hàng sắp về | Lưới KPI + biểu đồ |
| Đơn hàng | Admin VN | Danh sách dạng thẻ, nút "+" nổi để tạo nhanh | Bảng có lọc, sắp xếp, sửa trực tiếp |
| Tạo đơn | Admin VN | Từng bước: khách → dán danh sách → khớp SKU → lưu | Một trang chia 2 cột |
| Đi mua / Phiếu mua | Admin JP | Checklist theo người bán; tick → nhập giá ¥, tỷ giá hiện hành tự điền | Bảng |
| **Chờ báo giá** | Admin VN / Super Admin | Gom theo khách: giá vốn, giá gợi ý, sửa giá, nút "Sao chép báo giá" | Bảng sửa trực tiếp |
| **Chờ khách phản hồi** | Admin VN | Báo giá chưa có trả lời; nút "Khách đồng ý" / "Từ chối" | Bảng |
| Đợt | Admin JP | Danh sách đợt; trong đợt có tab Hàng / Thùng / Chi phí / Báo cáo | Như mobile, rộng hơn |
| Tỷ giá | Admin JP / Super Admin | Một ô sửa tỷ giá hiện hành + lịch sử thay đổi | Như mobile |
| Sản phẩm | Tất cả | Tìm kiếm + quét JAN | Bảng + form chi tiết |
| Khách hàng | Admin VN | Thẻ khách + công nợ | Bảng + chi tiết |
| Báo cáo | Super Admin | Thẻ KPI + bảng cuộn ngang | Bảng đầy đủ + xuất Excel |
| Quản trị | Super Admin | Người dùng, vai trò, quyền, cài đặt | |

Menu và nút chỉ hiện khi người dùng có quyền tương ứng. UI: Tailwind CSS + shadcn/ui, thanh điều hướng dưới (bottom nav) trên mobile, sidebar trên desktop. Hỗ trợ PWA (thêm vào màn hình chính) ở P1.

---

## 7. Phân quyền (RBAC)

### 7.1 Người dùng ban đầu

| Người | Vai trò | Số lượng |
|---|---|---|
| Bạn (chủ hệ thống) | `super_admin` | 1 |
| Admin phía Nhật | `admin_jp` | 1 |
| Admin phía VN | `admin_vn` | 2 |

### 7.2 Thiết kế mở rộng

- Vai trò **không viết cứng** trong code. Bảng `roles` và `role_permissions` quyết định ai làm được gì; code và RLS chỉ kiểm tra **quyền** (`has_permission('order.create')`).
- 3 vai trò trên là vai trò hệ thống (`is_system = true`), được tạo sẵn bằng seed.
- P0: Super Admin gán vai trò cho người dùng, khoá hoặc mở tài khoản.
- P1: Super Admin **tạo vai trò mới** và tick chọn quyền trên giao diện, ví dụ `ctv` (cộng tác viên bán hàng chỉ xem đơn của mình), `accountant` (kế toán chỉ xem báo cáo), `viewer`.
- P1: Phạm vi dữ liệu theo người phụ trách, ví dụ quyền `order.view_own` chỉ xem đơn mà mình là `owner_id`.
- `super_admin` luôn có mọi quyền và không thể bị xoá hay bị gỡ quyền.

### 7.3 Danh sách quyền & phân bổ mặc định

| Quyền | Mô tả | super_admin | admin_jp | admin_vn |
|---|---|:-:|:-:|:-:|
| `product.read` / `product.write` | Xem / sửa sản phẩm | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ |
| `customer.read` / `customer.write` | Xem / sửa khách hàng | ✓ / ✓ | ✓¹ / — | ✓ / ✓ |
| `order.read` | Xem đơn hàng | ✓ | ✓ | ✓ |
| `payment.read` | Xem thanh toán, công nợ | ✓ | ✓ | ✓ |
| `vendor.write`, `carrier.write` | Sửa người bán, đơn vị vận chuyển | ✓ | ✓ | — |
| `order.create` / `order.update` | Tạo / sửa đơn | ✓ | — | ✓ |
| `order.cancel` | Huỷ dòng / đơn | ✓ | ✓ | ✓ |
| `order.delete` | Xoá hẳn đơn **đã huỷ** khỏi DB | ✓ | — | — |
| `product.delete` | Xoá hẳn sản phẩm chưa có chứng từ | ✓ | — | — |
| `customer.delete` | Xoá hẳn khách hàng chưa có chứng từ | ✓ | — | — |
| `vendor.delete` | Xoá hẳn nhà cung cấp chưa có chứng từ | ✓ | — | — |
| `carrier.delete` | Xoá hẳn đơn vị vận chuyển chưa dùng | ✓ | — | — |
| `purchase.write` | Tạo phiếu mua, nhập giá vốn | ✓ | ✓ | — |
| `settings.fx` | Sửa tỷ giá hiện hành | ✓ | ✓ | — |
| `batch.write` | Quản lý đợt, thùng, chi phí | ✓ | ✓ | — |
| `batch.close` | Đóng sổ đợt | ✓ | — | — |
| `status.jp` | Chuyển Đã mua / Đóng gói / Đã chuyển | ✓ | ✓ | — |
| `status.vn` | Chuyển Đã về VN / Đã giao | ✓ | — | ✓ |
| `quote.write` | Chốt giá bán, báo giá | ✓ | — | ✓ |
| `quote.accept` | Ghi nhận khách đồng ý / từ chối | ✓ | — | ✓ |
| `finance.view_cost` | Xem giá vốn, tỷ giá; giá gợi ý cần thêm `finance.view_price` | ✓ | ✓ | ✓ |
| `finance.view_price` | Xem giá bán đã báo khách, doanh thu, công nợ | ✓ | ✓ | ✓ |
| `finance.view_profit` | Xem lợi nhuận, biên LN | ✓ | ✓¹ | ✓ |
| `payment.write` | Ghi nhận cọc / thanh toán | ✓ | — | ✓ |
| `report.revenue` | Báo cáo doanh thu | ✓ | ✓¹ | ✓ |
| `report.profit` | Báo cáo lợi nhuận | ✓ | ✓¹ | ✓ |
| `settings.write` | Các cài đặt mặc định khác | ✓ | — | — |
| `user.manage`, `role.manage` | Quản lý người dùng & vai trò | ✓ | — | — |

Bảng trên là phân bổ **hiện tại** trong DB. ¹ Quyền xem cấp thêm cho Admin JP từ Giai đoạn 1 ([docs/contracts/phase1.md](contracts/phase1.md) §0.1), đang giữ nguyên; Super Admin gỡ được ở `/admin/roles`. `payment.read` của Admin JP đã được chủ shop chốt giữ (§10 #16).

Các quyền về tài chính được thực thi ở tầng DB: view tài chính chỉ trả cột giá vốn / lợi nhuận cho người có quyền. Ẩn trên UI là chưa đủ.

Giá bán (`order_items.unit_price_vnd`, `product_variants.last_price_vnd`) bị khoá theo cột: không ai SELECT thẳng được, chỉ đọc qua `v_order_item_prices` / `v_variant_prices` và các view tài chính, trả NULL khi thiếu `finance.view_price`. Màn công nợ / chờ cọc cần cả `payment.read` và `finance.view_price`.

Super Admin bật / tắt các quyền này cho từng vai trò ở màn **Vai trò & quyền** (`/admin/roles`). Thiết kế mặc định là Admin VN không xem lợi nhuận và Admin JP không xem giá bán; hiện tại chủ shop chọn **bật cả hai** (xem §10 #13, #14).

---

## 8. Kiến trúc kỹ thuật

| Lớp | Công nghệ |
|---|---|
| Frontend + BFF | **Next.js 15** (App Router, Server Components, Server Actions), TypeScript |
| UI | Tailwind CSS, shadcn/ui, TanStack Table, Recharts |
| Form & validate | React Hook Form + Zod |
| Backend / DB | **Supabase**: PostgreSQL, Auth (email / magic link), Storage (ảnh sản phẩm, ảnh hoá đơn mua), RLS |
| Truy vấn | `@supabase/supabase-js` + types sinh bằng `supabase gen types` |
| Excel | ExcelJS để import/export |
| Test | Vitest (logic tính toán, giá gợi ý, phân quyền), Playwright (E2E) |
| Deploy | Vercel (app) + Supabase Cloud (DB) |
| CI | GitHub Actions: lint, typecheck, test, migration check |

Logic tính tiền (giá gợi ý, phân bổ, lợi nhuận) được viết **một lần** trong `lib/finance.ts` và có unit test. View SQL dùng cùng công thức, và test đối chiếu hai bên với số liệu Đợt 1.

---

## 9. Lộ trình (Roadmap)

### Giai đoạn 0 — Nền tảng ✅
- [x] Khởi tạo Next.js 16 + Supabase, Auth (email + mật khẩu, tắt đăng ký công khai), layout responsive phong cách Nhật
- [x] RBAC: `roles`, `permissions`, `user_roles`, hàm `has_permission`, 3 vai trò hệ thống; script `npm run user:create` để tạo tài khoản thật; seed 4 tài khoản demo cho local
- [x] Migration schema §4 (5 file), RLS, view tài chính, seed dữ liệu mẫu; `npm run db:check` kiểm tra trên PGlite
- [x] `src/lib/finance.ts` + unit test; CI (lint, typecheck, test, build, db:check)
- [x] CLAUDE.md + định nghĩa agent (`.claude/agents/`) cho làm việc nhiều agent

### Giai đoạn 1 — MVP thay thế Excel (≈ 3 tuần) ✅
- [x] Master data: Sản phẩm (biến thể, bí danh), Khách hàng, Người bán, Đơn vị vận chuyển
- [x] Màn Admin: cài đặt mặc định (`app_settings`: tỷ giá 170, lãi 20%, làm tròn 5.000 ₫, đóng gói 10.000 ₫, cọc 0%), lịch sử thay đổi
- [x] Import "List đồ" và "Order List" từ Excel
- [x] Đơn hàng: tạo nhanh, khớp SKU, % cọc, trạng thái hàng, đổi hàng loạt, cờ cần xác nhận, một đơn nhiều đợt
- [x] Phiếu mua: giá JPY, ngày mua, tỷ giá hiện hành tự điền và lưu cố định
- [x] Báo giá: giá gợi ý, màn "Chờ báo giá", sao chép nội dung báo giá, ghi nhận khách đồng ý
- [x] Đợt: danh sách thùng, cách tính cân, chi phí, phân bổ cước
- [x] Ghi nhận cọc và thanh toán cơ bản
- [x] Báo cáo theo đợt + xuất Excel
- [x] **Tiêu chí hoàn thành:** nhập lại dữ liệu Đợt 1 và ra đúng số liệu như `report-batch-1.xlsx` (sau khi đổi kVND sang VND): kiểm tra tự động trong `src/lib/excel/batch1-reconcile.test.ts`, khớp từng dòng và tổng đợt (doanh thu, chi phí, LN, biên LN, 10 dòng cần xác nhận)
- [x] E2E Playwright (`npm run e2e`, cần Supabase local): luồng khách → đơn → phiếu mua → báo giá → đợt → cọc, phân quyền, mobile

### Giai đoạn 2 — Vận hành (≈ 2 tuần)
- [x] Công nợ theo khách, VietQR (màn `/receivables`, sổ chi tiết, nhắc nợ, mã QR; **chờ chủ shop nhập tài khoản nhận tiền** ở Cài đặt và đối chiếu mã BIN)
- [x] Hiệu ứng chuyển trang: skeleton theo trang, thanh tiến trình, hiện dần nội dung; skeleton vùng nội dung hiện ngay khi bấm link (không chờ prefetch)
- [x] Danh sách đi mua theo người bán cho Admin JP (`/purchases/shopping`: gom theo lịch sử mua, giá ¥ lần trước, gợi ý nơi rẻ hơn, tick rồi tạo phiếu mua có sẵn cửa hàng và dòng)
- [x] Dán danh sách tự do → tách dòng tự động (Tạo đơn / Thêm dòng: tách số lượng "x2", "2 hộp", "sl 2"…, tự khớp SKU khi điểm ≥ 0,8 và không mơ hồ, còn lại "Cần xác nhận")
- [x] Khách từ chối báo giá → hàng tồn → chuyển sang khách khác (`/stock`; dòng cũ thành `TRANSFERRED`, dòng mới ở đơn khách nhận giữ giá vốn, vào Chờ báo giá; chuyển được một phần số lượng)
- [x] Kanban trạng thái (`/orders?tab=board`, kéo-thả chuột + cảm ứng) và luồng chứng từ trên chi tiết đơn
- [x] Báo cáo theo khách / sản phẩm / thương hiệu / danh mục / tháng, lợi nhuận ước tính so với thực tế, số liệu tháng trên Tổng quan
- [x] Super Admin tạo vai trò mới và gán quyền trên giao diện (`/admin/roles`, có từ Giai đoạn 1)

### Giai đoạn 3 — Mở rộng
- [x] PWA (cài lên màn hình chính, không lưu offline), quét mã vạch JAN (danh sách sản phẩm, ô mã JAN của biến thể)
- ~~Link tra cứu đơn cho khách / cổng khách hàng~~ (bỏ, quyết định #18)
- [x] % lãi theo nhóm khách (thẻ ở `/settings`, quyền `settings.markup`)
- [x] Theo dõi hạn sử dụng (ghi ở chi tiết đơn, cảnh báo ở Tổng quan)
- ~~Phiếu giao hàng / phiếu thu~~ (bỏ, quyết định #21)

### Giai đoạn 4 — Đưa vào dùng thật
- [x] Nhật ký thao tác (`/admin/audit`, quyền `user.manage`; ghi cả thay đổi phân quyền và khoá tài khoản)
- [x] Sao lưu toàn bộ dữ liệu ra Excel (nút ở `/settings`)
- [x] Hướng dẫn triển khai và vận hành: [DEPLOY.md](DEPLOY.md)
- [x] Tạo Supabase Cloud + Vercel (vùng Tokyo), tạo tài khoản thật, nhập dữ liệu (chủ dự án, 2026-12-12)
- [x] Thử trên điện thoại thật
- [ ] Tài khoản VietQR

---

## 10. Quyết định đã chốt

| # | Chủ đề | Quyết định | Ảnh hưởng thiết kế |
|---|---|---|---|
| 1 | Tiền cọc | Thường 0%, nhưng vẫn làm chức năng cọc ngay từ đầu | `app_settings.default_deposit_pct = 0`, sửa ở màn Admin; sao vào đơn khi tạo (§3.8, §3.9) |
| 2 | Cách tính cước | Có cả cân thật và cân quy đổi; **mặc định cân thật**. Phí tối thiểu tuỳ bên vận chuyển | `carriers.weight_basis`, `min_fee` để trống được (§3.5.1) |
| 3 | Phí hải quan | **Mặc định không có** | Chỉ thêm `batch_costs.type = customs` khi phát sinh |
| 4 | Một đơn nhiều đợt | **Có thể** | Đợt gắn theo dòng đơn (§3.6) |
| 5 | Hoá đơn / phiếu thu | **Hiện chưa cần** | Bỏ khỏi MVP; chuyển xuống Giai đoạn 3 |
| 6 | Hiển thị tiền | **VND đầy đủ** | Định dạng `1.250.000 ₫`; báo cáo và file Excel xuất ra cũng dùng VND |
| 7 | Tỷ giá | **Một tỷ giá cho mọi ngày, mặc định 170 ₫/¥**; Admin JP sửa trong cài đặt. Không có phí quẹt thẻ vì khoản thu luôn là VND. *(Thay cho quyết định trước đó là tính theo ngày mua.)* | `app_settings.fx_rate_jpy_vnd`, quyền `settings.fx`; tỷ giá được lưu cố định trên phiếu mua, đổi tỷ giá chỉ áp dụng cho phiếu mới (§3.7) |
| 8 | Giá bán | **Báo giá sau khi biết giá vốn** | Trục trạng thái giá riêng; giá gợi ý cost-plus; màn "Chờ báo giá" (§3.2.2, §3.8) |
| 9 | Người dùng | 1 Super Admin, 1 Admin JP, 2 Admin VN; sau này thêm vai trò khác | RBAC theo quyền, vai trò cấu hình được (§7) |
| 10 | Giá gợi ý | Lãi **20%**, làm tròn **lên 5.000 ₫**, đóng gói ước tính **10.000 ₫/sản phẩm** | `default_markup_pct = 20`, `price_rounding_vnd = 5000`, `default_packing_per_unit_vnd = 10000` (§3.8) |
| 11 | Admin VN xem giá vốn | **Có** | `admin_vn` có quyền `finance.view_cost` (§7.3) |
| 12 | Khách đồng ý giá | **Ghi nhận riêng** | `QUOTED` → `ACCEPTED` làm tay; doanh thu chỉ tính dòng `ACCEPTED` (§3.2.2, §3.10) |
| 13 | Admin VN xem lợi nhuận | Super Admin bật / tắt được. Mặc định thiết kế là **không**, hiện tại **bật** | `admin_vn` có `finance.view_profit`, `report.profit`; gỡ ở `/admin/roles` (§7.3) |
| 14 | Admin JP xem giá bán | Super Admin bật / tắt được. Mặc định thiết kế là **không**, hiện tại **bật** | Quyền mới `finance.view_price`, khoá cột giá ở DB (§7.3) |
| 15 | Khách chưa trả lời báo giá | Báo giá qua kênh khác, **không có hạn, không tự nhắc, không tự từ chối** | Màn Báo giá chỉ hiện "Đã báo N ngày" và xếp báo giá lâu nhất lên trước; bỏ cài đặt `quote_reminder_days` khỏi giao diện |
| 16 | Admin JP xem thanh toán / công nợ | **Có** (giữ quyền cấp tạm từ Giai đoạn 1) | `admin_jp` có `payment.read` (§7.3) |
| 17 | Giá gợi ý | Cần **cả** `finance.view_cost` và `finance.view_price`, vì giá bán thường bằng giá gợi ý | Khoá cột `order_item_costs.suggested_unit_price_vnd` ở DB |
| 18 | Khách hàng truy cập app | **Không**. App chỉ dành cho nội bộ | Bỏ link tra cứu đơn và cổng khách hàng (§3.3, Giai đoạn 3) |
| 19 | % lãi | Mặc định **20%**. **Admin VN và Admin JP đều chỉnh được** (mặc định + theo nhóm khách); Super Admin bật / tắt quyền | Quyền mới `settings.markup`; ưu tiên khách → nhóm khách → sản phẩm → mặc định; không tính lại chứng từ cũ |
| 20 | Hạn sử dụng | **Không bắt buộc**, cảnh báo trước **7 ngày** khi hàng chưa giao | `order_item_expiries`, `v_item_expiry`, `app_settings.expiry_warning_days` |
| 21 | Phiếu giao hàng / phiếu thu | **Không cần**. Admin xác nhận trên app là đủ | Giao hàng: đổi trạng thái `DELIVERED`; thu tiền: ghi nhận ở màn Thu tiền; không in / xuất phiếu |
| 22 | Quy trình | **Báo giá → Đơn bán → Đơn mua → Chuyến hàng → Giao hàng → Thu tiền**. Báo giá là chứng từ riêng `QT-`; vẫn được tạo thẳng đơn không qua báo giá, khi đó quyết định #8 giữ nguyên | Bảng `quotations`, `quotation_items`; menu xếp theo quy trình; trang `/deliveries` |
| 23 | Giá khách đã đồng ý trong báo giá | **Giữ nguyên** khi giá mua thật cao hơn; app chỉ cảnh báo. Muốn đổi thì bấm báo giá lại | Dòng đơn mang sẵn `ACCEPTED` |
| 24 | Hình thức chuyến hàng | Đơn vị vận chuyển hoặc xách tay | `batches.transport_mode` (§3.6) |
| 25 | Xoá đơn | Admin chỉ huỷ. Super Admin xoá hẳn được đơn **đã huỷ** | Quyền `order.delete`; ngoại lệ của quy tắc không xoá cứng chứng từ (xem thêm #29 cho dữ liệu gốc) |
| 26 | Xác minh email | Có, **mặc định tắt**; bật khi đã có SMTP | `/verify-email`, `/forgot-password`; Cài đặt → Xác minh email ([DEPLOY.md](DEPLOY.md)) |
| 27 | Tiền tệ giá mua | **VND** mặc định: Admin JP nhập giá mua bằng ₫. Chế độ **JPY** giữ lại dự phòng, chỉ Super Admin đổi, người dùng không thấy. Hai chế độ cùng quy cách: chứng từ lưu tiền tệ + hệ số (tỷ giá hoặc 1). Phiếu mua tuỳ chọn (nút Ghi giá mua). Thay quyết định cũ "giá mua nhập bằng JPY" | `app_settings.purchase_currency`, `cost_currency()`, `cost_fx_rate()`; migration `20261215000100` |
| 28 | Import Excel | Thêm sheet **Khach_hang**, **Nha_cung_cap** và cột **Người phụ trách** ở Don_hang. Thứ tự: khách → nhà cung cấp → sản phẩm → đơn. Giá vốn tham khảo theo tiền tệ giá mua hiện hành | `src/lib/excel/*`, `settings/import/*` |
| 29 | Xoá dữ liệu gốc | Super Admin xoá hẳn được sản phẩm, khách hàng, nhà cung cấp, đơn vị vận chuyển **chưa có chứng từ nào dùng**; đã dùng thì app báo chứng từ và gợi ý ngừng dùng. Mỗi lần xoá ghi bản chụp vào nhật ký (không gồm giá vốn / giá bán) | Quyền `product.delete`, `customer.delete`, `vendor.delete`, `carrier.delete`; RPC `delete_*`; xoá thẳng bảng bị chặn; migration `20261215000200` |

## 11. Câu hỏi còn mở

Hiện không có. Các câu hỏi trước đã chốt ở §10 #13–#17 (2026-12-09).
