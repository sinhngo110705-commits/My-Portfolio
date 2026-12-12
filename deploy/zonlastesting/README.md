# Zonlas Live tại Teemous Digital

[Zonlas Live](https://teemousdigital.id.vn/zonlastesting/) dùng cùng Worker, binding SQLite `ZONLAS` và tên đối tượng `testing` của bản trước. Cấu hình này giữ tài khoản, phiên đăng nhập, mã phòng và slide hiện có.

Mã giao diện và backend đồng bộ từ nhánh [Zonlas Testing](https://github.com/sinhngo110705-commits/zonlastesting/tree/codex/zonlas-anti-cloudflare). Lệnh `npm run build` ở gốc repo tạo tài sản cho đường dẫn `/zonlastesting` rồi sao chép vào thư mục tài sản của portfolio. Chạy `npx wrangler dev` để thử toàn bộ Worker với dữ liệu cục bộ.
