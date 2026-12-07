# Zonlas Live tại Teemous Digital

Bản thử Zonlas Live nằm tại [teemousdigital.id.vn/zonlastesting](https://teemousdigital.id.vn/zonlastesting/). Giao diện và luồng điều phối lấy từ [bản Zonlas Live `7636dda`](https://github.com/sinhngo110705-commits/zonlastesting/commit/7636ddac2a6ce45d7fcb2537fad7afcca59bbe0b).

Worker của My-Portfolio xử lý các yêu cầu dưới `/zonlastesting`. Durable Object lưu tài khoản, phòng và slide, đồng thời xử lý luồng cập nhật trực tiếp. Bản chạy trên domain dùng tài khoản tự đăng ký với mật khẩu từ tám ký tự. PDF được chuyển thành ảnh trong trình duyệt Studio trước khi gửi lên máy chủ.

Từ thư mục gốc của repo, chạy `npm run build` rồi `npx wrangler dev` để thử trên máy. Cloudflare Workers Builds triển khai nhánh `main` lên Worker của My-Portfolio. Lệnh build sao chép giao diện và bản PDF.js đã khóa phiên bản vào thư mục tĩnh của portfolio.
