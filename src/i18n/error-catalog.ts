import { lookup } from "./translate";
import { en } from "./messages/en";
import { vi } from "./messages/vi";
import type { Locale } from "./config";

/**
 * Dịch thông báo lỗi phát sinh từ DB (`raise exception`) và từ zod schema. Hai nguồn này viết sẵn
 * tiếng Việt, không biết ngôn ngữ người dùng, nên dịch tại chỗ trả lỗi cho người dùng.
 *
 * Mỗi mục: [mẫu gốc, câu VI hiển thị, câu EN]. Trong mẫu gốc `%` là phần thay đổi (như RAISE của
 * Postgres), `%%` là dấu phần trăm; câu hiển thị chèn bằng {1}, {2}… VI = null: giữ nguyên câu gốc.
 * Thêm `raise exception` / thông báo zod mới thì thêm mục ở đây (error-catalog.test.ts sẽ báo thiếu).
 */
type Entry = readonly [source: string, vi: string | null, en: string];

const DB: readonly Entry[] = [
  // Vai trò, tài khoản, cài đặt
  ['Không thể xoá vai trò hệ thống "%"', null, 'System role "{1}" cannot be deleted.'],
  ["Hệ thống phải còn ít nhất một Super Admin", "Hệ thống phải còn ít nhất một quản trị cấp cao.", "At least one Super Admin must remain."],
  ["Hệ thống phải còn ít nhất một Super Admin đang hoạt động", "Hệ thống phải còn ít nhất một quản trị cấp cao đang hoạt động.", "At least one active Super Admin must remain."],
  ["Không thể khoá Super Admin đang hoạt động cuối cùng", "Không thể khoá quản trị cấp cao cuối cùng đang hoạt động.", "The last active Super Admin cannot be locked."],
  ['Không đổi được mã hoặc cờ hệ thống của vai trò "%"', 'Không thể đổi mã của vai trò hệ thống "{1}".', 'The code of system role "{1}" cannot be changed.'],
  ["Chỉ người có quyền user.manage mới đổi được trạng thái / khu vực tài khoản", "Chỉ người quản lý người dùng mới đổi được trạng thái và khu vực của tài khoản.", "Only user administrators can change an account's status or region."],
  ['Chưa khai báo number range cho "%"', 'Chưa khai báo dải số chứng từ cho "{1}". Hãy báo quản trị viên.', 'No number range is defined for "{1}". Contact your administrator.'],
  ["Không được sửa số chứng từ (%)", "Không thể sửa số chứng từ.", "Document numbers cannot be changed."],
  ['Cài đặt "%" phải là số', null, 'Setting "{1}" must be a number.'],
  ['Cài đặt "%" phải là chuỗi hoặc null', 'Cài đặt "{1}" phải là chữ hoặc để trống.', 'Setting "{1}" must be text or empty.'],
  ['Giá trị % không hợp lệ cho cài đặt "%"', 'Giá trị {1} không hợp lệ cho cài đặt "{2}".', '{1} is not a valid value for setting "{2}".'],
  ["default_weight_basis phải là actual / volumetric / max", "Cách tính cân mặc định không hợp lệ.", "The default weight basis is invalid."],
  ["default_allocation_method phải là by_weight / by_qty / manual", "Cách phân bổ mặc định không hợp lệ.", "The default allocation method is invalid."],
  ["Tiền tệ không hợp lệ", "Tiền tệ không hợp lệ.", "Invalid currency."],
  ['purchase_currency phải là "VND" hoặc "JPY"', "Tiền tệ giá mua phải là VND hoặc JPY.", "The purchase currency must be VND or JPY."],
  ["Tiền tệ giá mua vừa được đổi; hãy tải lại trang và nhập lại giá", "Tiền tệ giá mua vừa được đổi. Hãy tải lại trang và nhập lại giá.", "The purchase cost currency has just changed. Refresh the page and re-enter the prices."],
  ["Cần quyền xem giá vốn (finance.view_cost) để ghi giá vốn tham khảo", "Bạn không có quyền xem giá vốn nên không sửa được giá vốn tham khảo.", "You are not authorized to view costs, so you cannot change the reference cost."],
  ["Bạn cần đăng nhập để đổi ngôn ngữ giao diện", null, "Sign in to change the display language."],
  ['Ngôn ngữ không hợp lệ: "%". Chỉ chấp nhận vi hoặc en', "Ngôn ngữ không được hỗ trợ.", "This language is not supported."],

  // Đơn bán hàng
  ["Dòng đơn mới phải ở trạng thái Wishlist / Đã chốt, chưa có giá và chưa gán đợt", "Mục mới phải ở trạng thái Yêu cầu hoặc Đã xác nhận đặt, chưa báo giá và chưa xếp vào chuyến hàng.", "A new item must be an Inquiry or Confirmed, without a price or shipment."],
  ["Không tìm thấy khách hàng", "Không tìm thấy khách hàng.", "Customer not found."],
  ["Không tìm thấy khách hàng đang hoạt động", "Khách hàng không tồn tại hoặc đã ngưng hoạt động.", "The customer does not exist or is inactive."],
  ["Địa chỉ nhận không thuộc khách hàng này", "Địa chỉ giao hàng không thuộc khách hàng này.", "The ship-to address does not belong to this customer."],
  ["Địa chỉ nhận không thuộc khách hàng của đơn", "Địa chỉ giao hàng không thuộc khách hàng của đơn.", "The ship-to address does not belong to the order's customer."],
  ["%% cọc phải trong khoảng 0–100", "Tỷ lệ đặt cọc phải từ 0 đến 100%.", "The down payment must be between 0 and 100%."],
  ["Không tìm thấy đơn hàng", "Không tìm thấy đơn bán hàng.", "Sales order not found."],
  ["Đơn đã hoàn tất / đã huỷ, không thêm dòng được", "Đơn đã hoàn tất hoặc đã huỷ nên không thể thêm mục.", "Items cannot be added to a completed or cancelled order."],
  ["Đơn mới phải ở trạng thái OPEN", "Đơn mới phải ở trạng thái đang mở.", "A new order must be open."],
  ["Trạng thái đơn do hệ thống suy ra từ các dòng; chỉ huỷ được đơn đang mở", "Trạng thái đơn được cập nhật tự động theo các mục. Chỉ có thể huỷ đơn đang mở.", "Order status follows its items automatically. Only open orders can be cancelled."],
  ["Đơn còn dòng chưa huỷ; hãy huỷ các dòng trước", "Đơn vẫn còn mục chưa huỷ. Hãy huỷ các mục trước.", "The order still has active items. Cancel them first."],
  ["Đơn đã có thanh toán, không đổi khách hàng được", "Đơn đã có phiếu thu nên không thể đổi khách hàng.", "The customer cannot be changed because the order has payments."],
  ["Đơn có hàng tồn đã chuyển / nhận từ đơn khác, không đổi khách hàng được", "Đơn có hàng tồn đã chuyển hoặc nhận từ đơn khác nên không thể đổi khách hàng.", "The customer cannot be changed because the order has transferred stock."],
  ["Danh sách dòng phải là mảng JSON", "Danh sách mục không hợp lệ.", "The item list is invalid."],
  ["Cần ít nhất một dòng", "Cần ít nhất một mục.", "At least one item is required."],
  ["Dòng %: dữ liệu không hợp lệ", "Mục {1}: dữ liệu không hợp lệ.", "Item {1}: invalid data."],
  ["Dòng %: số lượng phải lớn hơn 0", "Mục {1}: số lượng phải lớn hơn 0.", "Item {1}: quantity must be greater than 0."],
  ["Dòng %: không tìm thấy sản phẩm / biến thể đang bán", "Mục {1}: không tìm thấy sản phẩm đang bán.", "Item {1}: no active material found."],
  ["Dòng %: thiếu nội dung khách đặt", "Mục {1}: chưa nhập mô tả.", "Item {1}: the description is missing."],
  ["Trạng thái không hợp lệ: %", "Trạng thái không hợp lệ: {1}.", "Invalid status: {1}."],
  ["Huỷ / trả hàng phải ghi lý do", "Vui lòng ghi lý do khi huỷ hoặc trả hàng.", "Enter a reason for the cancellation or return."],
  ["Không tìm thấy % / % dòng đơn", "Không tìm thấy {1} trong số {2} mục đã chọn. Hãy tải lại trang.", "{1} of the {2} selected items could not be found. Refresh the page."],
  ["Không tìm thấy dòng đơn hàng", "Không tìm thấy mục đơn hàng.", "Order item not found."],
  ["Dòng đơn hàng vừa bị thay đổi, hãy thử lại", "Mục này vừa được người khác thay đổi. Vui lòng thử lại.", "This item was just changed by someone else. Please try again."],
  ["Bạn không có quyền đổi trạng thái các dòng này", "Bạn không có quyền đổi trạng thái các mục này.", "You are not authorized to change the status of these items."],
  ["Không chuyển được trạng thái dòng % từ % sang %", "Mục {1} không thể chuyển từ “{2}” sang “{3}”.", "Item {1} cannot be changed from “{2}” to “{3}”."],
  ["Chỉ hoàn tất khi đơn đã được thanh toán đủ", "Chỉ hoàn tất được khi đơn đã thanh toán đủ.", "Items can only be completed once the order is fully paid."],
  ["Dòng % đã hoàn tất; chỉ hệ thống mở lại khi đơn không còn thanh toán đủ", "Mục {1} đã hoàn tất nên không thể mở lại thủ công.", "Item {1} is completed and cannot be reopened manually."],
  ["Dòng % đã mua / đã xử lý (%): không đổi được sản phẩm, số lượng hay đơn hàng", "Mục {1} đang ở trạng thái “{2}” nên không thể đổi sản phẩm, số lượng hay đơn hàng.", "Item {1} is “{2}”, so its material, quantity and order cannot be changed."],
  ["Chỉ chuyển dòng sang đơn đang mở", "Chỉ có thể chuyển mục sang đơn đang mở.", "Items can only be moved to an open order."],

  ["Người phụ trách không tồn tại hoặc đã bị khoá", "Người phụ trách không tồn tại hoặc tài khoản đã bị khoá.", "The owner does not exist or their account is locked."],
  ["Chỉ xoá được đơn đã huỷ", "Chỉ xoá được đơn đã huỷ.", "Only cancelled orders can be deleted."],
  ["Đơn % có hàng khách đã trả lại, phải giữ để đối chiếu nên không xoá được", null, "Order {1} has returned items and must be kept for reference, so it cannot be deleted."],
  ["Đơn % có hàng tồn đã chuyển qua lại với đơn khác nên không xoá được", null, "Order {1} has stock transferred to or from another order, so it cannot be deleted."],
  ["Đơn % có hàng đã mua trong đơn mua % còn hiệu lực nên không xoá được", null, "Order {1} has items in active purchase order {2}, so it cannot be deleted."],
  ["Đơn % còn khoản thu chưa huỷ nên không xoá được", "Đơn {1} còn phiếu thu chưa huỷ nên không xoá được.", "Order {1} has payments that are not cancelled, so it cannot be deleted."],
  ["Dòng % khách đã đồng ý giá, không đổi sản phẩm được; hãy huỷ mục này và thêm mục mới", "Khách đã đồng ý giá mục {1} nên không đổi sản phẩm được. Hãy huỷ mục này và thêm mục mới.", "The customer accepted the price of item {1}, so its material cannot be changed. Cancel it and add a new item."],

  // Xoá dữ liệu gốc (sản phẩm, khách hàng, nhà cung cấp, đơn vị vận chuyển)
  ["Không tìm thấy sản phẩm", "Không tìm thấy sản phẩm.", "Material not found."],
  ['Sản phẩm "%" đã có trong chứng từ % nên không xoá được; hãy ngừng bán', 'Sản phẩm "{1}" đã có trong chứng từ {2} nên không xoá được. Hãy chuyển sang ngừng bán.', 'Material "{1}" is used in document {2}, so it cannot be deleted. Discontinue it instead.'],
  ['Khách hàng "%" đã có trong chứng từ % nên không xoá được; hãy chuyển sang ngừng giao dịch', 'Khách hàng "{1}" đã có trong chứng từ {2} nên không xoá được. Hãy chuyển sang ngừng giao dịch.', 'Customer "{1}" is used in document {2}, so it cannot be deleted. Set it to inactive instead.'],
  ['Khách hàng "%" đã có phiếu thu nên không xoá được; hãy chuyển sang ngừng giao dịch', 'Khách hàng "{1}" đã có phiếu thu nên không xoá được. Hãy chuyển sang ngừng giao dịch.', 'Customer "{1}" has incoming payments, so it cannot be deleted. Set it to inactive instead.'],
  ['Người bán "%" đã có trong chứng từ % nên không xoá được; hãy chuyển sang ngừng dùng', 'Nhà cung cấp "{1}" đã có trong chứng từ {2} nên không xoá được. Hãy chuyển sang ngừng dùng.', 'Vendor "{1}" is used in document {2}, so it cannot be deleted. Set it to inactive instead.'],
  ['Đơn vị vận chuyển "%" đang là đơn vị mặc định để ước tính cước; hãy chọn đơn vị mặc định khác trước khi xoá', 'Đơn vị vận chuyển "{1}" đang là đơn vị mặc định để ước tính cước. Hãy chọn đơn vị mặc định khác trước khi xoá.', 'Carrier "{1}" is the default carrier for freight estimates. Choose another default carrier before deleting it.'],
  ['Đơn vị vận chuyển "%" đã có trong chuyến hàng % nên không xoá được; hãy chuyển sang ngừng dùng', 'Đơn vị vận chuyển "{1}" đã có trong chuyến hàng {2} nên không xoá được. Hãy chuyển sang ngừng dùng.', 'Carrier "{1}" is used in shipment {2}, so it cannot be deleted. Set it to inactive instead.'],
  ["Dữ liệu này đang được chứng từ khác dùng nên không xoá được; hãy ngừng sử dụng thay vì xoá", "Dữ liệu này đang được chứng từ khác dùng nên không xoá được. Hãy chuyển sang ngừng sử dụng thay vì xoá.", "This record is used by other documents, so it cannot be deleted. Set it to inactive instead."],
  ["Không xoá thẳng được dữ liệu gốc; hãy dùng chức năng Xoá (cần quyền %)", "Không xoá trực tiếp được dữ liệu gốc. Hãy dùng nút Xoá (cần quyền {1}).", "Master data cannot be deleted directly. Use the Delete function (requires permission {1})."],

  // Báo giá
  ["Không tìm thấy báo giá", "Không tìm thấy báo giá.", "Quotation not found."],
  ["Ngày hết hiệu lực phải từ ngày báo giá trở đi", "Ngày hết hiệu lực phải từ ngày báo giá trở đi.", "The valid-until date must be on or after the quotation date."],
  ["Cần ít nhất một dòng để báo giá", "Cần ít nhất một mục để báo giá.", "At least one item is required."],
  ["Báo giá đã kết thúc, không sửa được", "Báo giá đã kết thúc nên không sửa được.", "This quotation is closed and cannot be edited."],
  ["Báo giá đã kết thúc, không tạo đơn được", "Báo giá đã kết thúc nên không tạo đơn được.", "This quotation is closed, so no order can be created from it."],
  ["Dòng %: giá bán phải là số nguyên VND ≥ 0", "Mục {1}: giá bán phải là số nguyên VND, không âm.", "Item {1}: the price must be a whole number in VND, zero or more."],
  ["Trạng thái báo giá không hợp lệ", "Trạng thái báo giá không hợp lệ.", "Invalid quotation status."],
  ["Báo giá đang ở trạng thái không đổi được như vậy", "Trạng thái báo giá vừa thay đổi. Hãy tải lại trang.", "The quotation status has changed. Refresh the page."],
  ["Còn mục chưa có giá bán, chưa gửi báo giá được", "Còn mục chưa có giá bán nên chưa gửi báo giá được.", "Some items have no price, so the quotation cannot be sent yet."],
  ["Chọn ít nhất một mục khách đồng ý mua", "Chọn ít nhất một mục khách đồng ý mua.", "Select at least one item the customer accepted."],
  ["Mục % của báo giá chưa khớp sản phẩm; hãy sửa báo giá trước khi tạo đơn", "Mục {1} chưa khớp sản phẩm. Hãy sửa báo giá trước khi tạo đơn.", "Item {1} has no material. Edit the quotation before creating the order."],
  ["Mục % của báo giá chưa có giá bán; hãy sửa báo giá trước khi tạo đơn", "Mục {1} chưa có giá bán. Hãy sửa báo giá trước khi tạo đơn.", "Item {1} has no price. Edit the quotation before creating the order."],
  ["Chỉ báo giá lại được mục khách đã đồng ý, đã mua và chưa giao", "Chỉ báo giá lại được mục khách đã đồng ý, đã mua và chưa giao.", "Only accepted, purchased items that are not yet delivered can be requoted."],

  // Chuyến xách tay, xác minh email
  ["Hình thức vận chuyển không hợp lệ", "Hình thức vận chuyển không hợp lệ.", "Invalid transport mode."],
  ["Chuyến xách tay của dòng % phải có tên người xách trước khi chuyển Đã chuyển", "Chuyến xách tay của mục {1} phải có tên người xách trước khi chuyển sang Đã gửi đi.", "The hand-carried shipment of item {1} needs a courier name before it can be shipped."],
  ["Trạng thái xác minh email do hệ thống ghi", "Trạng thái xác minh email do hệ thống ghi.", "Email verification status is set by the system."],

  // Đơn mua hàng, giá vốn
  ["Không đổi được dòng đơn của bản ghi chi phí", "Không thể gán chi phí sang mục khác.", "Costs cannot be reassigned to another item."],
  ["Tỷ giá % không khớp tỷ giá hiện hành hay tỷ giá của phiếu mua", "Tỷ giá {1} không khớp tỷ giá hiện hành hoặc tỷ giá của đơn mua hàng.", "Exchange rate {1} does not match the current rate or the purchase order's rate."],
  ["Phiếu mua phải dùng tỷ giá hiện hành (%)", "Đơn mua hàng phải dùng tỷ giá hiện hành ({1}).", "The purchase order must use the current exchange rate ({1})."],
  ["Không sửa được tỷ giá đã chốt trên phiếu mua", "Không thể sửa tỷ giá đã chốt trên đơn mua hàng.", "The exchange rate on a purchase order is fixed and cannot be changed."],
  ["Phiếu mua phải dùng tiền tệ giá vốn % với hệ số quy đổi %", "Đơn mua hàng phải dùng tiền tệ giá mua hiện hành ({1}) với hệ số quy đổi {2}.", "The purchase order must use the current purchase currency ({1}) with conversion factor {2}."],
  ["Không sửa được tiền tệ / tỷ giá đã chốt trên phiếu mua", "Không thể sửa tiền tệ hoặc tỷ giá đã chốt trên đơn mua hàng.", "The currency and exchange rate on a purchase order are fixed and cannot be changed."],
  ["Giá vốn phải theo tiền tệ giá vốn hiện hành (%) với hệ số quy đổi %", "Giá vốn phải theo tiền tệ giá mua hiện hành ({1}) với hệ số quy đổi {2}.", "The cost must use the current purchase currency ({1}) with conversion factor {2}."],
  ["Dòng %: đơn giá mua phải là số nguyên ≥ 0", "Mục {1}: đơn giá mua phải là số nguyên, không âm.", "Item {1}: the purchase unit cost must be a whole number of 0 or more."],
  ["Dòng % còn nằm trong phiếu mua đang mở; hãy huỷ phiếu mua trước", "Mục {1} đang nằm trong một đơn mua hàng. Hãy huỷ đơn mua hàng đó trước.", "Item {1} is on an open purchase order. Cancel that purchase order first."],
  ["Dòng % chưa có giá vốn JPY và tỷ giá (phiếu mua) nên chưa chuyển Đã mua được", "Mục {1} chưa có giá vốn. Hãy tạo đơn mua hàng trước.", "Item {1} has no cost yet. Create a purchase order first."],
  ["Dòng % chưa nằm trong phiếu mua đang mở nên chưa chuyển Đã mua được", "Mục {1} chưa có đơn mua hàng nên chưa thể chuyển sang Đã mua.", "Item {1} is not on an open purchase order, so it cannot be set to Procured."],
  ["Không tìm thấy người bán", "Không tìm thấy nhà cung cấp.", "Vendor not found."],
  ["Phiếu mua phải có ít nhất một dòng", "Đơn mua hàng cần ít nhất một mục.", "A purchase order needs at least one item."],
  ["Dòng %: thiếu dòng đơn hàng", "Mục {1}: chưa chọn mục đơn bán hàng.", "Item {1}: no sales order item selected."],
  ["Dòng %: dòng đơn hàng bị lặp", "Mục {1}: mục đơn bán hàng bị lặp.", "Item {1}: duplicate sales order item."],
  ["Dòng %: đơn giá JPY phải là số nguyên ≥ 0", "Mục {1}: đơn giá JPY phải là số nguyên, không âm.", "Item {1}: the JPY unit cost must be a whole number of 0 or more."],
  ["Dòng %: không tìm thấy dòng đơn hàng", "Mục {1}: không tìm thấy mục đơn bán hàng.", "Item {1}: sales order item not found."],
  ["Dòng %: chỉ mua được dòng Đã chốt (dòng đang ở trạng thái %)", "Mục {1}: chỉ mua được mục Đã xác nhận đặt (hiện là “{2}”).", "Item {1}: only Confirmed items can be purchased (currently “{2}”)."],
  ["Dòng %: số lượng mua (%) khác số lượng đặt (%); hãy sửa số lượng dòng đơn trước", "Mục {1}: số lượng mua ({2}) khác số lượng đặt ({3}). Hãy sửa số lượng trên đơn bán hàng trước.", "Item {1}: purchase quantity ({2}) differs from ordered quantity ({3}). Update the sales order first."],
  ["Bạn không có quyền chuyển dòng sang Đã mua", "Bạn không có quyền chuyển mục sang Đã mua.", "You are not authorized to set items to Procured."],
  ["Huỷ phiếu mua phải ghi lý do", "Vui lòng ghi lý do huỷ đơn mua hàng.", "Enter a reason for cancelling the purchase order."],
  ["Không tìm thấy phiếu mua", "Không tìm thấy đơn mua hàng.", "Purchase order not found."],
  ["Phiếu mua % đã huỷ", "Đơn mua hàng {1} đã huỷ.", "Purchase order {1} is already cancelled."],
  ["Phiếu mua % có dòng đã đóng gói / gửi đi, không huỷ được: %", "Không thể huỷ đơn mua hàng {1} vì có mục đã đóng gói hoặc gửi đi: {2}", "Purchase order {1} cannot be cancelled because items are already packed or shipped: {2}"],
  ["Phiếu mua % có hàng tồn đã chuyển sang khách khác, không huỷ được: %", "Không thể huỷ đơn mua hàng {1} vì có hàng tồn đã chuyển sang khách khác: {2}", "Purchase order {1} cannot be cancelled because stock was transferred to another customer: {2}"],
  ["Giá vốn, tỷ giá, ngày mua, người bán chỉ ghi qua phiếu mua (tạo / huỷ phiếu mua)", "Giá vốn, tỷ giá, ngày mua và nhà cung cấp chỉ thay đổi qua đơn mua hàng.", "Cost, exchange rate, purchase date and vendor can only be set through a purchase order."],
  ["Phiếu mua mới phải ở trạng thái OPEN", "Đơn mua hàng mới phải ở trạng thái đang mở.", "A new purchase order must be open."],
  ["Trạng thái phiếu mua chỉ đổi qua Huỷ phiếu mua", "Chỉ có thể đổi trạng thái bằng cách huỷ đơn mua hàng.", "A purchase order's status can only be changed by cancelling it."],
  ["Không sửa được người bán / ngày mua đã ghi xuống dòng đơn", "Không thể sửa nhà cung cấp hoặc ngày mua đã ghi nhận.", "The vendor and purchase date have been posted and cannot be changed."],
  ["Không xoá được dòng phiếu mua; hãy huỷ phiếu mua", "Không thể xoá mục. Hãy huỷ cả đơn mua hàng.", "Items cannot be deleted. Cancel the purchase order instead."],
  ["Dòng phiếu mua chỉ tạo qua Tạo phiếu mua", "Mục mua hàng chỉ được tạo qua Tạo đơn mua hàng.", "Items can only be added by creating a purchase order."],
  ["Không sửa được dòng phiếu mua", "Không thể sửa mục của đơn mua hàng.", "Purchase order items cannot be changed."],

  // Báo giá
  ["Cần ít nhất một dòng để báo giá", "Hãy chọn ít nhất một mục để báo giá.", "Select at least one item to quote."],
  ["Dòng %: giá bán phải là số nguyên VND ≥ 0", "Mục {1}: giá bán phải là số nguyên VND, không âm.", "Item {1}: the price must be a whole VND amount of 0 or more."],
  ["Dòng %: chỉ báo giá dòng đã mua và chưa giao (đang ở trạng thái %)", "Mục {1}: chỉ báo giá mục đã mua và chưa giao (hiện là “{2}”).", "Item {1}: only procured, undelivered items can be quoted (currently “{2}”)."],
  ["Dòng %: khách đã đồng ý giá, không báo giá lại được", "Mục {1}: khách đã đồng ý giá nên không thể báo giá lại.", "Item {1}: the customer already accepted the price, so it cannot be requoted."],
  ["Dòng % khách đã đồng ý giá, không báo giá lại / đổi trạng thái giá được", "Mục {1}: khách đã đồng ý giá nên không thể thay đổi giá.", "Item {1}: the customer already accepted the price, so it cannot be changed."],
  ["Bạn không có quyền báo giá dòng này", "Bạn không có quyền báo giá mục này.", "You are not authorized to quote this item."],
  ["Cần chọn khách đồng ý hay từ chối", "Hãy chọn khách đồng ý hay từ chối.", "Choose whether the customer accepted or rejected."],
  ["Chỉ ghi nhận khách đồng ý / từ chối cho dòng Đã báo giá", "Chỉ ghi nhận phản hồi cho mục đã báo giá.", "Responses can only be recorded for quoted items."],
  ["Chỉ ghi nhận phản hồi cho dòng Đã báo giá (% dòng không hợp lệ)", "Chỉ ghi nhận phản hồi cho mục đã báo giá ({1} mục không hợp lệ).", "Responses can only be recorded for quoted items ({1} invalid)."],
  ["Bạn không có quyền ghi nhận phản hồi các dòng này", "Bạn không có quyền ghi nhận phản hồi cho các mục này.", "You are not authorized to record responses for these items."],
  ["Giá khách đã đồng ý không sửa trực tiếp được; hãy báo giá lại (Đã báo giá)", "Không thể sửa trực tiếp giá khách đã đồng ý. Hãy báo giá lại.", "An accepted price cannot be edited directly. Send a new quotation."],

  // Chuyến hàng
  ["Không tìm thấy đợt", "Không tìm thấy chuyến hàng.", "Shipment not found."],
  ["Không tìm thấy đơn vị vận chuyển", "Không tìm thấy đơn vị vận chuyển.", "Carrier not found."],
  ["Đợt đã đóng sổ: không gỡ / chuyển dòng ra khỏi đợt được", "Chuyến hàng đã đóng sổ nên không thể gỡ hoặc chuyển mục ra.", "This shipment is closed. Items cannot be removed or moved."],
  ["Không gán được vào đợt đã đóng sổ / đã huỷ", "Không thể xếp hàng vào chuyến đã đóng sổ hoặc đã huỷ.", "Items cannot be assigned to a closed or cancelled shipment."],
  ["Đợt % đã đóng sổ / đã huỷ, không gán thêm dòng được", "Chuyến hàng {1} đã đóng sổ hoặc đã huỷ nên không thể xếp thêm hàng.", "Shipment {1} is closed or cancelled. No more items can be assigned."],
  ["Hàng đã gửi đi, không đổi đợt được", "Hàng đã gửi đi nên không thể đổi chuyến.", "Goods already shipped cannot be moved to another shipment."],
  ["Dòng đã gửi đi hoặc đã huỷ không đổi đợt được", "Không thể đổi chuyến cho mục đã gửi đi hoặc đã huỷ.", "Shipped or cancelled items cannot be moved to another shipment."],
  ["Dòng % phải được gán vào một đợt trước khi Đóng gói", "Hãy xếp mục {1} vào một chuyến hàng trước khi đóng gói.", "Assign item {1} to a shipment before packing."],
  ["Đợt của dòng % phải có đơn vị vận chuyển và mã vận đơn trước khi chuyển Đã chuyển", "Chuyến hàng của mục {1} cần có đơn vị vận chuyển và mã vận đơn trước khi gửi đi.", "The shipment for item {1} needs a carrier and tracking number before goods issue."],
  ["Dòng Đã đóng gói phải thuộc một đợt; chuyển về Đã mua trước khi gỡ khỏi đợt", "Hãy chuyển mục về Đã mua trước khi gỡ khỏi chuyến hàng.", "Set the item back to Procured before removing it from the shipment."],
  ["Dòng Đã đóng gói phải chuyển về Đã mua trước khi gỡ khỏi đợt", "Hãy chuyển mục về Đã mua trước khi gỡ khỏi chuyến hàng.", "Set the item back to Procured before removing it from the shipment."],
  ["Bạn không có quyền đổi đợt các dòng này", "Bạn không có quyền đổi chuyến cho các mục này.", "You are not authorized to reassign these items."],
  ["Bạn không có quyền sửa đợt này", "Bạn không có quyền sửa chuyến hàng này.", "You are not authorized to edit this shipment."],
  ["Bạn không có quyền nhập chi phí dòng này", "Bạn không có quyền nhập chi phí cho mục này.", "You are not authorized to enter costs for this item."],
  ["Đợt đã đóng sổ: không sửa được chi phí thực tế của dòng", "Chuyến hàng đã đóng sổ nên không thể sửa chi phí thực tế.", "This shipment is closed. Actual costs cannot be changed."],
  ["Đợt đã đóng sổ: không sửa được chi phí ước tính của dòng", "Chuyến hàng đã đóng sổ nên không thể sửa chi phí ước tính.", "This shipment is closed. Estimated costs cannot be changed."],
  ["Đợt đã đóng sổ: không sửa được giá vốn của dòng", "Chuyến hàng đã đóng sổ nên không thể sửa giá vốn.", "This shipment is closed. Costs cannot be changed."],
  ["Dòng % thuộc đợt đã đóng sổ: không đổi được giá, trạng thái giá hay số lượng", "Mục {1} thuộc chuyến hàng đã đóng sổ nên không thể đổi giá hoặc số lượng.", "Item {1} is in a closed shipment. Its price and quantity cannot be changed."],
  ["Đợt % đã đóng sổ, không xoá được", "Không thể xoá chuyến hàng {1} đã đóng sổ.", "Shipment {1} is closed and cannot be deleted."],
  ["Đợt % đã đóng sổ, không sửa được", "Không thể sửa chuyến hàng {1} đã đóng sổ.", "Shipment {1} is closed and cannot be changed."],
  ["Đợt % đã đóng sổ, không tính lại được", "Không thể tính lại chuyến hàng {1} đã đóng sổ.", "Shipment {1} is closed and cannot be recalculated."],
  ["Đợt % đã đóng sổ", "Chuyến hàng {1} đã đóng sổ.", "Shipment {1} is already closed."],
  ["Đợt % đã huỷ", "Chuyến hàng {1} đã huỷ.", "Shipment {1} is cancelled."],
  ["Đợt % đã huỷ, không đóng sổ được", "Không thể đóng sổ chuyến hàng {1} đã huỷ.", "Shipment {1} is cancelled and cannot be closed."],
  ["Không xoá được đợt %; hãy chuyển sang Đã huỷ", "Không thể xoá chuyến hàng {1}. Hãy chuyển sang Đã huỷ.", "Shipment {1} cannot be deleted. Cancel it instead."],
  ["Đợt đã đóng sổ: không thêm / sửa / xoá thùng hay chi phí được", "Chuyến hàng đã đóng sổ nên không thể thay đổi thùng hàng hay chi phí.", "This shipment is closed. Parcels and costs cannot be changed."],
  ["Tỷ giá / cân tính cước / cước tính ra của đợt do hệ thống tính (Tính lại đợt)", "Tỷ giá, cân tính cước và cước do hệ thống tính. Hãy dùng “Tính lại”.", "Exchange rate, chargeable weight and freight are calculated automatically. Use “Recalculate”."],
  ["Đợt % tính cân theo thể tích: còn % thùng thiếu kích thước", "Chuyến hàng {1} tính cân theo thể tích nhưng còn {2} thùng thiếu kích thước.", "Shipment {1} uses volumetric weight, but {2} parcels have no dimensions."],
  ["Tổng chi phí nhập tay vượt tổng chi phí của đợt %", "Tổng chi phí nhập tay vượt tổng chi phí của chuyến hàng {1}.", "Manually entered costs exceed the total cost of shipment {1}."],
  ["Không phân bổ theo khối lượng được: thiếu cân nặng sản phẩm ở %", "Không thể phân bổ theo khối lượng vì thiếu cân nặng sản phẩm ở {1}", "Cannot allocate by weight because product weights are missing for {1}"],
  ["Không phân bổ được: tổng trọng số của đợt % bằng 0", "Không thể phân bổ chi phí của chuyến hàng {1}: chưa có cân nặng hoặc số lượng.", "Costs of shipment {1} cannot be allocated: there is no weight or quantity."],
  ["Trọng số phân bổ phải là số nguyên ≥ 0", "Hệ số phân bổ phải là số nguyên, không âm.", "Allocation weights must be whole numbers of 0 or more."],
  ["Cần nhập cước hoặc đóng gói / đv", "Hãy nhập cước hoặc chi phí đóng gói trên mỗi đơn vị.", "Enter freight or packing cost per unit."],
  ["Chi phí / đv phải là số nguyên VND ≥ 0", "Chi phí trên mỗi đơn vị phải là số nguyên VND, không âm.", "Cost per unit must be a whole VND amount of 0 or more."],

  // Thu tiền
  ["Số tiền phân bổ phải là số nguyên VND (%)", "Số tiền phân bổ phải là số nguyên VND ({1}).", "The allocated amount must be a whole VND amount ({1})."],
  ["Số tiền phải là số nguyên VND > 0", "Số tiền phải là số nguyên VND lớn hơn 0.", "The amount must be a whole VND amount greater than 0."],
  ["Loại thanh toán không hợp lệ: %", "Loại phiếu thu không hợp lệ.", "Invalid payment type."],
  ["Phương thức thanh toán không hợp lệ: %", "Phương thức thanh toán không hợp lệ.", "Invalid payment method."],
  ["Phân bổ phải là mảng JSON", "Danh sách phân bổ không hợp lệ.", "The allocation list is invalid."],
  ["Phân bổ %: thiếu đơn hàng", "Phân bổ {1}: chưa chọn đơn bán hàng.", "Allocation {1}: no sales order selected."],
  ["Phân bổ %: số tiền phải là số nguyên VND > 0", "Phân bổ {1}: số tiền phải là số nguyên VND lớn hơn 0.", "Allocation {1}: the amount must be a whole VND amount greater than 0."],
  ["Phân bổ %: đơn hàng bị lặp", "Phân bổ {1}: đơn bán hàng bị lặp.", "Allocation {1}: duplicate sales order."],
  ["Phân bổ %: không tìm thấy đơn hàng", "Phân bổ {1}: không tìm thấy đơn bán hàng.", "Allocation {1}: sales order not found."],
  ["Phân bổ %: đơn hàng không thuộc khách này", "Phân bổ {1}: đơn bán hàng không thuộc khách này.", "Allocation {1}: the sales order belongs to another customer."],
  ["Tổng phân bổ (%) vượt số tiền thanh toán (%)", "Tổng phân bổ ({1}) vượt số tiền thu ({2}).", "Total allocations ({1}) exceed the payment amount ({2})."],
  ["Huỷ thanh toán phải ghi lý do", "Vui lòng ghi lý do huỷ phiếu thu.", "Enter a reason for cancelling the payment."],
  ["Không tìm thấy khoản thanh toán", "Không tìm thấy phiếu thu.", "Payment not found."],
  ["Khoản thanh toán đã huỷ", "Phiếu thu đã huỷ.", "This payment is already cancelled."],
  ["Khoản thanh toán đã huỷ, không sửa được", "Không thể sửa phiếu thu đã huỷ.", "A cancelled payment cannot be changed."],
  ["Bạn không có quyền huỷ khoản thanh toán này", "Bạn không có quyền huỷ phiếu thu này.", "You are not authorized to cancel this payment."],
  ["Khoản thanh toán mới phải ở trạng thái POSTED", "Phiếu thu mới phải ở trạng thái đã ghi nhận.", "A new payment must be posted."],
  ["Chỉ chuyển được khoản thanh toán từ POSTED sang CANCELLED", "Phiếu thu đã ghi nhận chỉ có thể huỷ.", "A posted payment can only be cancelled."],
  ["Không sửa được số tiền / khách hàng / loại của khoản thanh toán; hãy huỷ và ghi lại", "Không thể sửa phiếu thu. Hãy huỷ và ghi lại.", "Payments cannot be edited. Cancel it and post a new one."],
  ["Không xoá được phân bổ thanh toán; hãy huỷ khoản thanh toán", "Không thể xoá phân bổ. Hãy huỷ phiếu thu.", "Allocations cannot be deleted. Cancel the payment instead."],
  ["Không sửa được phân bổ thanh toán; hãy huỷ khoản thanh toán và ghi lại", "Không thể sửa phân bổ. Hãy huỷ phiếu thu và ghi lại.", "Allocations cannot be edited. Cancel the payment and post a new one."],
  ["Chỉ phân bổ khoản thanh toán đang hiệu lực (POSTED)", "Chỉ phân bổ được phiếu thu còn hiệu lực.", "Only posted payments can be allocated."],
  ["Đơn hàng không thuộc khách của khoản thanh toán", "Đơn bán hàng không thuộc khách của phiếu thu.", "The sales order belongs to another customer."],

  // Hàng tồn
  ["Liên kết hàng tồn chỉ ghi qua chức năng Chuyển hàng tồn", "Chỉ có thể chuyển hàng qua chức năng Chuyển hàng tồn.", "Stock can only be moved with the Transfer stock function."],
  ["Dòng % đã chuyển sang đơn khách khác, không sửa được", "Mục {1} đã chuyển sang khách khác nên không thể sửa.", "Item {1} was transferred to another customer and cannot be changed."],
  ["Dòng đã chuyển sang đơn khách khác, không sửa được chi phí", "Mục đã chuyển sang khách khác nên không thể sửa chi phí.", "This item was transferred to another customer. Its costs cannot be changed."],
  ["Trạng thái Đã chuyển khách chỉ đặt qua chức năng Chuyển hàng tồn", "Hãy dùng chức năng Chuyển hàng tồn để chuyển mục sang khách khác.", "Use the Transfer stock function to move items to another customer."],
  ["Dòng % là hàng tồn chuyển từ đơn khác (đã có hàng), không chuyển về Đã chốt / Hết hàng được", "Mục {1} là hàng tồn đã có sẵn nên không thể chuyển về Đã xác nhận đặt hoặc Hết hàng.", "Item {1} is already in stock, so it cannot be set to Confirmed or Out of stock."],
  ["Chọn đúng một nơi nhận: đơn có sẵn hoặc khách cho đơn mới", "Hãy chọn một đơn có sẵn hoặc một khách để tạo đơn mới.", "Choose either an existing order or a customer for a new order."],
  ["Thiếu dòng hàng tồn", "Chưa chọn hàng tồn cần chuyển.", "No stock item selected."],
  ["Số lượng chuyển phải lớn hơn 0", "Số lượng chuyển phải lớn hơn 0.", "The transfer quantity must be greater than 0."],
  ["Số lượng chuyển không hợp lệ (tối đa 2 chữ số thập phân)", "Số lượng chuyển chỉ có tối đa 2 chữ số thập phân.", "The transfer quantity can have at most 2 decimals."],
  ["Đơn nhận trùng đơn nguồn; chỉ chuyển sang đơn của khách khác", "Hãy chọn đơn của một khách khác.", "Choose an order that belongs to a different customer."],
  ["% dòng % không phải hàng tồn (cần khách từ chối, đã mua và chưa giao; đang ở %, giá %)", "{1}, mục {2} không phải hàng tồn (trạng thái “{3}”, giá “{4}”).", "{1}, item {2} is not stock (status “{3}”, price “{4}”)."],
  ["Số lượng chuyển (%) vượt số lượng tồn (%)", "Số lượng chuyển ({1}) vượt số lượng tồn ({2}).", "The transfer quantity ({1}) exceeds the stock quantity ({2})."],
  ["% dòng % thuộc đợt đã đóng sổ, không chuyển được", "{1}, mục {2} thuộc chuyến hàng đã đóng sổ nên không thể chuyển.", "{1}, item {2} is in a closed shipment and cannot be transferred."],
  ["Không tìm thấy đơn nhận", "Không tìm thấy đơn nhận hàng.", "Receiving order not found."],
  ["Đơn % đã hoàn tất / đã huỷ, không nhận hàng được", "Đơn {1} đã hoàn tất hoặc đã huỷ nên không thể nhận hàng.", "Order {1} is completed or cancelled and cannot receive stock."],
  ["Đơn % cùng khách với đơn nguồn; chỉ chuyển sang khách khác", "Đơn {1} cùng khách với đơn cũ. Hãy chọn khách khác.", "Order {1} belongs to the same customer. Choose a different customer."],
  ["Khách của đơn % đã ngưng hoạt động, không nhận hàng được", "Khách của đơn {1} đã ngưng hoạt động nên không thể nhận hàng.", "The customer of order {1} is inactive and cannot receive stock."],
  ["Khách nhận trùng khách của đơn nguồn; chỉ chuyển sang khách khác", "Khách nhận trùng với khách cũ. Hãy chọn khách khác.", "The receiving customer is the same as the original. Choose a different customer."],
];

const FORM: readonly Entry[] = [
  ["Vui lòng nhập %", null, "Enter {1}."],
  ["% tối đa % ký tự", null, "{1} can have at most {2} characters."],
  ["Tối đa % ký tự", null, "At most {1} characters."],
  ["Tối đa %", null, "Maximum {1}."],
  ["% không hợp lệ", null, "{1} is invalid."],
  ["% phải là số nguyên", null, "{1} must be a whole number."],
  ["% phải là số nguyên (gram)", null, "{1} must be a whole number of grams."],
  ["% không được âm", null, "{1} cannot be negative."],
  ["% quá lớn", null, "{1} is too large."],
  ["% phải lớn hơn 0", null, "{1} must be greater than 0."],
  ["Thiếu hoặc sai %", "Chưa chọn {1} hoặc {1} không hợp lệ", "Select a valid {1}."],
  ["Thiếu mã người dùng", "Chưa chọn người dùng", "No user selected."],
  ["Số lượng tối thiểu là 1", null, "The minimum quantity is 1."],
  ["Chưa chọn dòng nào", "Chưa chọn mục nào", "No items selected."],
  ["Chưa có dòng nào để báo giá", "Chưa có mục nào để báo giá", "There are no items to quote."],
  ["Đơn cần ít nhất một dòng hàng", "Đơn cần ít nhất một mục", "An order needs at least one item."],
  ["Cần ít nhất một dòng hàng", "Cần ít nhất một mục", "At least one item is required."],
  ["Phiếu mua cần ít nhất một dòng", "Đơn mua hàng cần ít nhất một mục", "A purchase order needs at least one item."],
  ["Vui lòng nhập lý do huỷ / trả hàng", null, "Enter a reason for the cancellation or return."],
  ["Vui lòng nhập lý do huỷ đơn", null, "Enter a reason for cancelling the order."],
  ["Vui lòng dán danh sách hàng", null, "Paste an item list."],
  ["Danh sách quá dài, hãy chia nhỏ", "Danh sách quá dài. Hãy chia nhỏ.", "The list is too long. Split it into smaller parts."],
  ["Tổng phân bổ vượt quá số tiền thanh toán", "Tổng phân bổ vượt quá số tiền thu", "Total allocations exceed the payment amount."],
  ["Tỷ giá tối đa 4 chữ số thập phân", null, "The exchange rate can have at most 4 decimals."],
  ["%% cọc tối đa 100", "Tỷ lệ đặt cọc tối đa 100%", "The down payment can be at most 100%."],
  ["Tiền tố nội dung gồm 1–10 chữ cái/số, không dấu", null, "The transfer prefix must be 1–10 letters or digits."],
  ["Vui lòng chọn ngân hàng hoặc nhập mã BIN 6 chữ số", null, "Select a bank or enter a 6-digit BIN."],
  ["Số tài khoản gồm 1–19 chữ/số", null, "The account number must be 1–19 letters or digits."],
  ["Vui lòng nhập tên chủ tài khoản", null, "Enter the account holder's name."],
  ["Tên chủ tài khoản chỉ gồm chữ IN HOA không dấu, số và khoảng trắng, tối đa 50 ký tự", null, "The account holder's name can only contain capital letters, digits and spaces (up to 50)."],
  ["Mật khẩu tối thiểu 8 ký tự", null, "The password must have at least 8 characters."],
  ["Chọn ít nhất một vai trò", null, "Select at least one role."],
  ["Mã chỉ gồm chữ thường, số, dấu gạch dưới và bắt đầu bằng chữ", null, "The code must start with a letter and contain only lowercase letters, digits and underscores."],
  ["Chọn khách khác với khách đã từ chối", null, "Choose a customer other than the one who rejected."],
];

/** Tên trường trong thông báo form: [gốc viết thường, VI hiển thị, EN]. */
const TERMS: readonly Entry[] = [
  ["báo giá", null, "quotation"], ["giá trị", null, "value"], ["thùng", null, "parcel"], ["chi phí", null, "cost"], ["biến thể", null, "variant"], ["đơn vị vận chuyển", null, "carrier"], ["mã", null, "code"], ["số tiền", null, "amount"], ["số lượng", null, "quantity"],
  ["phần trăm", null, "percentage"], ["ngày", null, "date"], ["thời điểm", null, "time"],
  ["tên đợt", "tên chuyến hàng", "shipment name"], ["đợt", "chuyến hàng", "shipment"], ["cước thực tế", null, "actual freight"],
  ["loại chi phí", null, "cost type"], ["cân nặng", null, "weight"], ["dòng hàng", "mục", "item"],
  ["cước/đv", "cước trên mỗi đơn vị", "freight per unit"], ["đóng gói/đv", "chi phí đóng gói trên mỗi đơn vị", "packing cost per unit"],
  ["tên đơn vị vận chuyển", null, "carrier name"], ["đơn giá cước", null, "freight rate"], ["tiền tệ", null, "currency"],
  ["cách tính cân", null, "weight basis"], ["hệ số quy đổi", null, "volumetric divisor"], ["hệ số thể tích", null, "volumetric divisor"],
  ["hệ số", null, "divisor"], ["phí tối thiểu", null, "minimum fee"], ["số ngày", null, "number of days"],
  ["tên khách hàng", null, "customer name"], ["khách hàng", null, "customer"], ["khách nhận", null, "receiving customer"],
  ["nhóm khách", null, "customer group"], ["% lãi", "% lợi nhuận cộng thêm", "markup %"], ["% lãi mặc định", "% lợi nhuận cộng thêm mặc định", "default markup %"],
  ["nhãn địa chỉ", null, "address label"], ["địa chỉ", null, "address"], ["lời khách đặt", "mô tả", "description"],
  ["ngày đặt", null, "order date"], ["kênh đặt hàng", null, "sales channel"], ["% cọc", "% đặt cọc", "down payment %"],
  ["% cọc mặc định", "% đặt cọc mặc định", "default down payment %"], ["đơn hàng", "đơn bán hàng", "sales order"], ["trạng thái", null, "status"],
  ["số tiền phân bổ", null, "allocated amount"], ["loại thanh toán", "loại phiếu thu", "payment type"], ["phương thức", null, "payment method"],
  ["thời điểm thanh toán", "ngày thu", "payment date"], ["khoản thanh toán", "phiếu thu", "payment"], ["lý do", null, "a reason"],
  ["tên sản phẩm", null, "material name"], ["sản phẩm", null, "material"], ["tên biến thể", null, "variant name"],
  ["giá vốn tham khảo", null, "reference cost"], ["bí danh", "tên gọi khác", "alias"], ["giá vốn (jpy)", null, "cost (JPY)"], ["giá vốn", null, "cost"], ["giá mua", null, "purchase price"],
  ["người bán", "nhà cung cấp", "vendor"], ["tên người bán", "tên nhà cung cấp", "vendor name"], ["loại người bán", "loại nhà cung cấp", "vendor type"],
  ["ngày mua", null, "purchase date"], ["phiếu mua", "đơn mua hàng", "purchase order"], ["giá bán", null, "price"], ["tỷ giá", null, "exchange rate"],
  ["bước làm tròn", null, "rounding step"], ["đóng gói ước tính", "chi phí đóng gói ước tính", "estimated packing cost"],
  ["cách phân bổ", null, "allocation method"], ["vai trò", null, "role"], ["email", null, "email address"], ["mật khẩu", null, "password"],
  ["họ tên", null, "full name"], ["khu vực", null, "region"], ["ngày gửi", null, "ship date"], ["ngày dự kiến về", null, "expected arrival date"],
  ["ngày về", null, "arrival date"], ["mã vai trò", null, "role code"], ["tên vai trò", null, "role name"], ["chế độ nhập", null, "import mode"],
];

/** Mẫu gốc -> regex. `%` = phần thay đổi, `%%` = dấu phần trăm. */
function toRegex(source: string): RegExp {
  const body = source
    .split("%%")
    .map((s) => s.split("%").map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)"))
    .join("%");
  return new RegExp(`^${body}\\.?$`, "s");
}

// Mẫu cụ thể (nhiều chữ cố định) thử trước mẫu chung như "% không hợp lệ".
const COMPILED = [...DB, ...FORM]
  .map(([source, viText, enText]) => ({ re: toRegex(source), vi: viText, en: enText, weight: source.replace(/%/g, "").length }))
  .sort((a, b) => b.weight - a.weight);
const TERM_MAP = new Map(TERMS.map(([s, v, e]) => [s, { vi: v ?? s, en: e }]));
const STATUS_CODE = /^[A-Z_]{3,}$/;

/** Phần thay đổi: mã trạng thái -> nhãn; tên trường -> thuật ngữ; còn lại (số, tên, mã chứng từ) giữ nguyên. */
function translateArg(arg: string, locale: Locale): string {
  if (STATUS_CODE.test(arg)) {
    const dict = locale === "en" ? en : vi;
    return lookup(dict, `itemStatus.${arg}`) ?? lookup(dict, `priceStatus.${arg}`) ?? arg;
  }
  return TERM_MAP.get(arg.toLowerCase())?.[locale] ?? arg;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function hasErrorTranslation(message: string): boolean {
  return COMPILED.some((c) => c.re.test(message));
}

export function knownFieldTerm(term: string): boolean {
  return TERM_MAP.has(term.toLowerCase());
}

/** Dịch thông báo gốc; không có trong danh mục thì trả nguyên văn. */
export function translateError(message: string, locale: Locale): string {
  for (const c of COMPILED) {
    const m = c.re.exec(message);
    if (!m) continue;
    const args = m.slice(1).map((a) => translateArg(a, locale));
    const template = c[locale];
    if (template !== null) return capitalize(template.replace(/\{(\d)\}/g, (_, n: string) => args[Number(n) - 1] ?? ""));
    // VI giữ câu gốc, chỉ thay thuật ngữ ở phần thay đổi.
    return capitalize(m.slice(1).reduce((s, a, i) => s.replace(a, () => args[i]), message));
  }
  return message;
}
