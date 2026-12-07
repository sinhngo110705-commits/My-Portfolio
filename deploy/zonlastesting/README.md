# Zonlas Live tại Teemous Digital

Bản thử Zonlas Live nằm tại [teemousdigital.id.vn/zonlastesting](https://teemousdigital.id.vn/zonlastesting/). Giao diện và luồng điều phối lấy từ [bản Zonlas Live `7636dda`](https://github.com/sinhngo110705-commits/zonlastesting/commit/7636ddac2a6ce45d7fcb2537fad7afcca59bbe0b).

Worker chỉ nhận hai route của Zonlas. Durable Object lưu tài khoản, phòng và slide, đồng thời xử lý luồng cập nhật trực tiếp. Bản chạy trên domain dùng tài khoản tự đăng ký với mật khẩu từ tám ký tự. PDF được chuyển thành ảnh trong trình duyệt Studio trước khi gửi lên máy chủ.

Từ thư mục này, cài phụ thuộc bằng `npm ci`. Chạy `npx wrangler dev` để thử trên máy và `npx wrangler deploy` để triển khai Worker. Wrangler tạo thư mục `public/vendor` từ bản PDF.js trong lockfile khi build.
