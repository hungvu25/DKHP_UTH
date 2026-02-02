<div align="center">

# 🎓 Tool Đăng Ký Học Phần - UTH

### *Công cụ hỗ trợ đăng ký học phần nhanh chóng cho sinh viên Đại học Giao thông Vận tải*

<img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" />
<img src="https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white" />
<img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" />

</div>

---

## ✨ Tính năng

<table>
<tr>
<td width="50%">

### 📋 Quản lý học phần
- 📚 Xem học phần đã đăng ký
- 🆕 Danh sách học phần học mới
- ❌ Hủy đăng ký học phần

</td>
<td width="50%">

### 🔍 Tìm kiếm & Đăng ký
- 🔎 Tìm kiếm lớp học phần
- ⚡ Đăng ký nhanh chóng
- 🔄 Tự động đăng nhập lại

</td>
</tr>
</table>

---

## 🚀 Cài đặt và Chạy

### 📦 Yêu cầu hệ thống
```
Node.js >= 14.0.0
npm >= 6.0.0
```

### 📥 Cài đặt

```bash
# Bước 1: Cài đặt các dependencies
npm install

# Bước 2: Khởi động server
npm start
```

### 🌐 Truy cập ứng dụng

Mở trình duyệt và truy cập:
```
http://localhost:3000
```

> ⚠️ **Lưu ý:** Server phải luôn chạy để ứng dụng hoạt động (xử lý CORS và proxy API)

---

## 📖 Hướng dẫn sử dụng

### 🔐 Phương thức 1: Đăng nhập bằng tài khoản (Khuyên dùng)

<details open>
<summary><b>👉 Click để xem chi tiết</b></summary>

#### 1️⃣ Chuyển sang tab "Đăng Nhập"
![Login Tab](https://via.placeholder.com/600x100/4CAF50/FFFFFF?text=Click+vào+tab+Đăng+Nhập)

#### 2️⃣ Nhập thông tin
```
📧 Tên đăng nhập: Mã sinh viên của bạn
🔑 Mật khẩu: Mật khẩu portal
☑️ Nhớ mật khẩu: Tự động đăng nhập lại khi token hết hạn
```

#### 3️⃣ Click "Đăng Nhập"
- ✅ Hệ thống tự động lấy token
- ✅ Token sẽ được lưu và tự động làm mới
- ✅ Không cần lấy token thủ công

> 💡 **Lợi ích:** Tự động đăng nhập lại khi token hết hạn, không bị gián đoạn!

</details>

---

### 🔑 Phương thức 2: Sử dụng Bearer Token

<details>
<summary><b>👉 Click để xem chi tiết</b></summary>

#### 1️⃣ Lấy Bearer Token

1. 🌐 Truy cập [portal.ut.edu.vn](https://portal.ut.edu.vn) và đăng nhập
2. ⌨️ Nhấn `F12` để mở Developer Tools
3. 📡 Chọn tab **Network**
4. 🔄 Thực hiện một thao tác bất kỳ (vào trang đăng ký học phần)
5. 🔍 Tìm request có header `Authorization: Bearer ...`
6. 📋 Copy toàn bộ token

#### 2️⃣ Nhập Token vào Tool

```
1. Paste token vào ô "Nhập Bearer Token"
2. Click "Lưu Token"
3. Token được lưu trong trình duyệt
```

> ⚠️ **Lưu ý:** Token sẽ hết hạn sau một thời gian và cần lấy lại!

</details>

---

### 📚 Sử dụng các chức năng chính

#### 🔄 Tải đợt đăng ký

```
1. 📥 Click "Tải Đợt Đăng Ký"
2. 🎯 Chọn đợt đăng ký từ dropdown
3. ⏳ Đợi hệ thống tải dữ liệu
```

---

#### 📋 Xem học phần đã đăng ký

<table>
<tr>
<td width="30%">
<img src="https://via.placeholder.com/150/2196F3/FFFFFF?text=Đã+Đăng+Ký" />
</td>
<td width="70%">

**Các bước thực hiện:**
1. Click menu "**Đã Đăng Ký**" bên trái
2. Xem danh sách học phần đã đăng ký
3. Xem chi tiết: mã HP, tên HP, số tín chỉ, lịch học
4. Click "**Hủy Đăng Ký**" nếu muốn hủy

</td>
</tr>
</table>

---

#### 🆕 Xem học phần học mới

<table>
<tr>
<td width="30%">
<img src="https://via.placeholder.com/150/FF9800/FFFFFF?text=Học+Phần+Mới" />
</td>
<td width="70%">

**Các bước thực hiện:**
1. Click menu "**Học Phần Mới**"
2. Danh sách học phần có thể đăng ký hiển thị
3. Dùng ô tìm kiếm để lọc học phần
4. Click "**Tìm Lớp**" để xem các lớp có sẵn

</td>
</tr>
</table>

---

#### 🔍 Tìm kiếm và đăng ký học phần

<table>
<tr>
<td width="30%">
<img src="https://via.placeholder.com/150/4CAF50/FFFFFF?text=Tìm+&+Đăng+Ký" />
</td>
<td width="70%">

**Các bước thực hiện:**
1. Click menu "**Tìm & Đăng Ký**"
2. Nhập **mã học phần** (VD: `0104080102`)
3. Click "**Tìm Lớp Học Phần**"
4. Chọn lớp muốn đăng ký
5. Click nút "**Đăng Ký**"
6. Nhập **reCAPTCHA** nếu được yêu cầu
7. Xác nhận đăng ký

</td>
</tr>
</table>

---

### 🤖 Xử lý reCAPTCHA

Khi đăng ký học phần, hệ thống có thể yêu cầu xác minh reCAPTCHA:

#### Cách 1: Sử dụng tính năng tự động (Khuyên dùng)
```
✅ Tool sẽ tự động lấy reCAPTCHA từ portal
✅ Không cần thao tác thủ công
✅ Nhanh và chính xác
```

#### Cách 2: Lấy thủ công
1. 🌐 Mở [portal.ut.edu.vn](https://portal.ut.edu.vn/dang-ky-hoc-phan)
2. ⌨️ Nhấn `F12` → Tab **Console**
3. 📝 Gõ lệnh: `grecaptcha.getResponse()`
4. 📋 Copy kết quả
5. 📌 Paste vào ô "g-recaptcha-response"

---

## 💡 Mẹo sử dụng

| 🎯 Mẹo | 📝 Mô tả |
|--------|----------|
| **Đăng nhập bằng tài khoản** | Tự động làm mới token, không lo bị logout |
| **Giữ server chạy** | Đảm bảo server luôn chạy khi sử dụng tool |
| **Tìm kiếm nhanh** | Dùng Ctrl+F để tìm học phần trong danh sách |
| **Đăng ký nhiều lớp** | Mở nhiều tab để đăng ký song song |
| **Kiểm tra thường xuyên** | Token có thể hết hạn, kiểm tra trạng thái đăng nhập |

---

## ❓ Câu hỏi thường gặp

<details>
<summary><b>❌ Lỗi "Unauthorized" hoặc "Token hết hạn"?</b></summary>

**Giải pháp:**
- ✅ Sử dụng phương thức đăng nhập bằng tài khoản (tự động làm mới)
- ✅ Hoặc lấy token mới từ portal
- ✅ Kiểm tra token đã được lưu chưa

</details>

<details>
<summary><b>⚠️ Không tải được dữ liệu?</b></summary>

**Kiểm tra:**
1. ✅ Server có đang chạy không? (`npm start`)
2. ✅ Token còn hạn không?
3. ✅ Kết nối internet ổn định không?
4. ✅ Portal có đang bảo trì không?

</details>

<details>
<summary><b>🔄 Không đăng ký được học phần?</b></summary>

**Nguyên nhân có thể:**
- ⚠️ Lớp đã đầy
- ⚠️ Chưa đủ điều kiện (học phần tiên quyết)
- ⚠️ Trùng lịch học
- ⚠️ reCAPTCHA không đúng hoặc hết hạn
- ⚠️ Ngoài thời gian đăng ký

</details>

---

## 🛠️ Hỗ trợ

- 📧 Email: support@example.com
- 💬 Facebook: [UTH Support Group](https://facebook.com)
- 🐛 Báo lỗi: [GitHub Issues](https://github.com)

---

## ⚖️ Lưu ý

> ⚠️ Tool này chỉ dành cho mục đích học tập và hỗ trợ sinh viên.  
> ⚠️ Không sử dụng cho mục đích thương mại hoặc spam hệ thống.  
> ⚠️ Token và thông tin đăng nhập được lưu trên máy local, không gửi đi nơi khác.

---

<div align="center">

### 🌟 Nếu thấy hữu ích, hãy cho một star! 🌟

Made with ❤️ by UTH Students

</div>
4. `GET /api/v1/dkhp/getLopHocPhanChoDangKy?idDot={id}&maHocPhan={ma}&...` - Tìm lớp học phần
5. `GET /api/v1/dkhp/getLopHocPhanDetail?idLopHocPhan={id}` - Chi tiết lớp học phần
6. `POST /api/v1/dkhp/dangKyLopHocPhan?idLopHocPhan={id}&g-recaptcha-response={token}` - Đăng ký
7. `DELETE /api/v1/dkhp/huyDangKy?idDangKy={id}` - Hủy đăng ký

## Lưu ý

- Token có thời hạn, nếu hết hạn cần lấy token mới
- Một số học phần có thể không cho phép hủy đăng ký
- Đảm bảo kết nối internet ổn định khi sử dụng
- Ứng dụng lưu token trong localStorage của trình duyệt

## Hỗ trợ

Nếu gặp vấn đề, vui lòng kiểm tra:
- Token còn hiệu lực chưa
- Đã chọn đợt đăng ký chưa
- Kết nối internet có ổn định không
- Console của trình duyệt có lỗi gì không (F12 > Console)

## License

Dự án này được tạo cho mục đích giáo dục và sử dụng cá nhân.
