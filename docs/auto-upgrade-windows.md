# Tự động nâng cấp NOCTURNE trên Windows

Lịch `NOCTURNE Web Auto Upgrade` chạy mỗi 30 phút bằng Codex CLI. Mỗi lượt giữ khóa mutex để tránh hai tiến trình sửa repo cùng lúc, chạy nối tiếp tối đa ba hạng mục, và Task Scheduler xếp lượt tiếp theo nếu lượt hiện tại chưa xong.

Cài hoặc cập nhật lịch

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-nocturne-auto-upgrade-task.ps1 -TailChain 3
```

Kiểm tra lịch

```powershell
Get-ScheduledTask -TaskName 'NOCTURNE Web Auto Upgrade'
Get-ScheduledTaskInfo -TaskName 'NOCTURNE Web Auto Upgrade'
```

Gỡ lịch

```powershell
Unregister-ScheduledTask -TaskName 'NOCTURNE Web Auto Upgrade' -Confirm:$false
```

Lịch dùng phiên Codex CLI của tài khoản Windows hiện tại. Codex CLI cần còn đăng nhập để các lượt tự động có thể làm việc.

