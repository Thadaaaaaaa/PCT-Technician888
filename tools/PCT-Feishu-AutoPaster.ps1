# ==============================================================================
# PCT -> Feishu 9-Column Auto-Paster (Windows .NET WinForms, Zero-Install)
# Works with Chrome Feishu Web AND Feishu Desktop App on Windows
# ==============================================================================
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Net.Http

[System.Net.ServicePointManager]::SecurityProtocol = [System.Net.SecurityProtocolType]::Tls12

$script:JobData = $null
$script:DownloadedCols = @()
$script:StopRequested = $false
$script:TempDir = Join-Path $env:TEMP "PCT_Feishu_AutoPaster"
if (!(Test-Path $script:TempDir)) { New-Item -ItemType Directory -Force -Path $script:TempDir | Out-Null }

function Get-HttpBytes($url) {
    $wc = New-Object System.Net.WebClient
    $wc.Headers.Add("User-Agent", "Mozilla/5.0 PCT-Feishu-AutoPaster/3.1")
    return $wc.DownloadData($url)
}

function Set-ClipboardTextSafe($txt) {
    $val = if ([string]::IsNullOrWhiteSpace($txt)) { "No" } else { $txt.Trim() }
    [System.Windows.Forms.Clipboard]::Clear()
    [System.Windows.Forms.Clipboard]::SetText($val, [System.Windows.Forms.TextDataFormat]::UnicodeText)
}

function Set-ClipboardImageSafe($filePath) {
    $bytes = [System.IO.File]::ReadAllBytes($filePath)
    $ms = New-Object System.IO.MemoryStream(,$bytes)
    $img = [System.Drawing.Image]::FromStream($ms)
    $bmp = New-Object System.Drawing.Bitmap($img)
    $img.Dispose()
    $ms.Dispose()
    [System.Windows.Forms.Clipboard]::Clear()
    [System.Windows.Forms.Clipboard]::SetImage($bmp)
    $bmp.Dispose()
}

function Set-ClipboardFilesSafe([string[]]$paths) {
    $col = New-Object System.Collections.Specialized.StringCollection
    foreach ($p in $paths) { if (Test-Path $p) { [void]$col.Add($p) } }
    if ($col.Count -gt 0) {
        [System.Windows.Forms.Clipboard]::Clear()
        [System.Windows.Forms.Clipboard]::SetFileDropList($col)
    }
}

# Build Always-On-Top Mini Window
$form = New-Object System.Windows.Forms.Form
$form.Text = "PCT -> Feishu Auto-Paster v3.1"
$form.Size = New-Object System.Drawing.Size(440, 560)
$form.StartPosition = "Manual"
$form.Location = New-Object System.Drawing.Point(([System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea.Width - 460), 40)
$form.TopMost = $true
$form.FormBorderStyle = "FixedDialog"
$form.MaximizeBox = $false
$form.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)
$form.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)

$lblHeader = New-Object System.Windows.Forms.Label
$lblHeader.Text = "PCT -> Feishu Auto-Paster (9 Columns)"
$lblHeader.Font = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)
$lblHeader.ForeColor = [System.Drawing.Color]::FromArgb(15, 76, 129)
$lblHeader.Location = New-Object System.Drawing.Point(14, 12)
$lblHeader.Size = New-Object System.Drawing.Size(400, 26)
$form.Controls.Add($lblHeader)

$lblSub = New-Object System.Windows.Forms.Label
$lblSub.Text = "1) กดปุ่มในหน้า Admin -> 2) กด 'โหลดจากคลิปบอร์ด' -> 3) คลิกช่องแรกใน Feishu แล้วกด 'เริ่มวางอัตโนมัติ'"
$lblSub.ForeColor = [System.Drawing.Color]::FromArgb(71, 85, 105)
$lblSub.Location = New-Object System.Drawing.Point(14, 40)
$lblSub.Size = New-Object System.Drawing.Size(404, 34)
$form.Controls.Add($lblSub)

$btnLoad = New-Object System.Windows.Forms.Button
$btnLoad.Text = "1. โหลดข้อมูลเคสจากคลิปบอร์ด (ที่กด Copy จาก Admin)"
$btnLoad.Location = New-Object System.Drawing.Point(14, 80)
$btnLoad.Size = New-Object System.Drawing.Size(404, 36)
$btnLoad.BackColor = [System.Drawing.Color]::FromArgb(15, 76, 129)
$btnLoad.ForeColor = [System.Drawing.Color]::White
$btnLoad.FlatStyle = "Flat"
$btnLoad.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
$form.Controls.Add($btnLoad)

$lblOrder = New-Object System.Windows.Forms.Label
$lblOrder.Text = "ยังไม่ได้โหลดเคส (กรุณากดปุ่ม 'ส่งเข้าโปรแกรมวาง Feishu' ในหน้า Admin ก่อน)"
$lblOrder.Location = New-Object System.Drawing.Point(14, 124)
$lblOrder.Size = New-Object System.Drawing.Size(404, 22)
$lblOrder.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
$lblOrder.ForeColor = [System.Drawing.Color]::FromArgb(180, 83, 9)
$form.Controls.Add($lblOrder)

$listCols = New-Object System.Windows.Forms.ListBox
$listCols.Location = New-Object System.Drawing.Point(14, 150)
$listCols.Size = New-Object System.Drawing.Size(404, 215)
$listCols.Font = New-Object System.Drawing.Font("Segoe UI", 9)
$form.Controls.Add($listCols)

$lblDelay = New-Object System.Windows.Forms.Label
$lblDelay.Text = "ความเร็ววางรูปแต่ละช่อง (ms):"
$lblDelay.Location = New-Object System.Drawing.Point(14, 376)
$lblDelay.Size = New-Object System.Drawing.Size(185, 22)
$form.Controls.Add($lblDelay)

$numDelay = New-Object System.Windows.Forms.NumericUpDown
$numDelay.Location = New-Object System.Drawing.Point(205, 373)
$numDelay.Size = New-Object System.Drawing.Size(90, 24)
$numDelay.Minimum = 600
$numDelay.Maximum = 8000
$numDelay.Increment = 200
$numDelay.Value = 1800
$form.Controls.Add($numDelay)

$lblDelayHint = New-Object System.Windows.Forms.Label
$lblDelayHint.Text = "(แนะนำ 1800ms)"
$lblDelayHint.ForeColor = [System.Drawing.Color]::Gray
$lblDelayHint.Location = New-Object System.Drawing.Point(302, 376)
$lblDelayHint.Size = New-Object System.Drawing.Size(115, 22)
$form.Controls.Add($lblDelayHint)

$btnRun = New-Object System.Windows.Forms.Button
$btnRun.Text = "2. เริ่มวางอัตโนมัติลง Feishu (นับถอยหลัง 3 วิ -> คลิกช่องแรกทันที!)"
$btnRun.Location = New-Object System.Drawing.Point(14, 408)
$btnRun.Size = New-Object System.Drawing.Size(404, 42)
$btnRun.BackColor = [System.Drawing.Color]::FromArgb(5, 150, 105)
$btnRun.ForeColor = [System.Drawing.Color]::White
$btnRun.FlatStyle = "Flat"
$btnRun.Enabled = $false
$btnRun.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
$form.Controls.Add($btnRun)

$btnOpenOthers = New-Object System.Windows.Forms.Button
$btnOpenOthers.Text = "เปิดโฟลเดอร์ 'รูปอื่นๆ' (ลากวางหลายรูป)"
$btnOpenOthers.Location = New-Object System.Drawing.Point(14, 458)
$btnOpenOthers.Size = New-Object System.Drawing.Size(250, 30)
$btnOpenOthers.Enabled = $false
$form.Controls.Add($btnOpenOthers)

$btnStop = New-Object System.Windows.Forms.Button
$btnStop.Text = "หยุดฉุกเฉิน"
$btnStop.Location = New-Object System.Drawing.Point(274, 458)
$btnStop.Size = New-Object System.Drawing.Size(144, 30)
$btnStop.BackColor = [System.Drawing.Color]::FromArgb(220, 38, 38)
$btnStop.ForeColor = [System.Drawing.Color]::White
$btnStop.FlatStyle = "Flat"
$form.Controls.Add($btnStop)

$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Text = "สถานะ: พร้อมทำงาน"
$lblStatus.Location = New-Object System.Drawing.Point(14, 496)
$lblStatus.Size = New-Object System.Drawing.Size(404, 24)
$lblStatus.ForeColor = [System.Drawing.Color]::FromArgb(15, 76, 129)
$form.Controls.Add($lblStatus)

function Update-Status($msg) {
    $lblStatus.Text = "สถานะ: $msg"
    [System.Windows.Forms.Application]::DoEvents()
}

$btnStop.Add_Click({
    $script:StopRequested = $true
    Update-Status "สั่งหยุดการทำงานแล้ว"
})

$btnOpenOthers.Add_Click({
    if ($script:OthersDir -and (Test-Path $script:OthersDir)) {
        Start-Process explorer.exe $script:OthersDir
    }
})

$btnLoad.Add_Click({
    try {
        if (![System.Windows.Forms.Clipboard]::ContainsText()) {
            [System.Windows.Forms.MessageBox]::Show("ไม่พบข้อมูลในคลิปบอร์ด กรุณากดปุ่ม 'ส่งเข้าโปรแกรมวาง Feishu' ในหน้า Admin ก่อนครับ", "PCT Auto-Paster")
            return
        }
        $raw = [System.Windows.Forms.Clipboard]::GetText()
        if (!$raw.StartsWith("PCT_FEISHU_JOB:")) {
            [System.Windows.Forms.MessageBox]::Show("ข้อมูลในคลิปบอร์ดไม่ใช่แพ็กเกจจากหน้า Admin กรุณากดปุ่ม 'ส่งเข้าโปรแกรมวาง Feishu' ในหน้า Admin ก่อนครับ", "PCT Auto-Paster")
            return
        }
        $jsonStr = $raw.Substring("PCT_FEISHU_JOB:".Length)
        $job = $jsonStr | ConvertFrom-Json
        $script:JobData = $job

        $soSafe = ($job.soNumber -replace '[^\w-]', '')
        if ([string]::IsNullOrWhiteSpace($soSafe)) { $soSafe = "JOB" }
        $caseDir = Join-Path $script:TempDir $soSafe
        $othersDir = Join-Path $caseDir "9_OtherPhotos"
        if (Test-Path $caseDir) { Remove-Item -Recurse -Force $caseDir -ErrorAction SilentlyContinue }
        New-Item -ItemType Directory -Force -Path $othersDir | Out-Null
        $script:OthersDir = $othersDir

        $lblOrder.Text = "Order: $($job.soNumber) | ลูกค้า: $($job.customerName)"
        $lblOrder.ForeColor = [System.Drawing.Color]::FromArgb(5, 150, 105)
        $listCols.Items.Clear()
        $script:DownloadedCols = @()

        $idx = 0
        foreach ($col in $job.cols) {
            $idx++
            Update-Status "กำลังดาวน์โหลดคอลัมน์ $idx/9 ($($col.col))..."
            $entry = [PSCustomObject]@{
                Index = $idx
                ColName = $col.col
                Type = $col.type
                Text = "No"
                FilePaths = @()
                IsVideo = $false
            }

            if ($col.type -eq "text") {
                $entry.Text = if ([string]::IsNullOrWhiteSpace($col.text)) { "No" } else { [string]$col.text }
                [void]$listCols.Items.Add("7.$idx $($col.col): [ข้อความ] $($entry.Text)")
            } elseif ($col.type -eq "file") {
                if ([string]::IsNullOrWhiteSpace($col.url)) {
                    $entry.Type = "text"
                    $entry.Text = "No"
                    [void]$listCols.Items.Add("7.$idx $($col.col): No (ไม่ได้แนบ)")
                } else {
                    try {
                        $bytes = Get-HttpBytes $col.url
                        $isMp4 = ($bytes.Length -gt 8 -and $bytes[4] -eq 0x66 -and $bytes[5] -eq 0x74 -and $bytes[6] -eq 0x79 -and $bytes[7] -eq 0x70)
                        $ext = if ($isMp4) { "mp4" } else { "jpg" }
                        $outFile = Join-Path $caseDir ("col{0}_{1}.{2}" -f $idx, $col.key, $ext)
                        [System.IO.File]::WriteAllBytes($outFile, $bytes)
                        $entry.FilePaths = @($outFile)
                        $entry.IsVideo = $isMp4
                        $kindTxt = if ($isMp4) { "วิดีโอ MP4" } else { "รูปภาพพร้อมวาง" }
                        [void]$listCols.Items.Add("7.$idx $($col.col): [OK] $kindTxt ($([math]::Round($bytes.Length/1024,1)) KB)")
                    } catch {
                        $entry.Type = "text"
                        $entry.Text = $col.url
                        [void]$listCols.Items.Add("7.$idx $($col.col): [ลิงก์] โหลดรูปไม่ได้ ใช้ลิงก์แทน")
                    }
                }
            } elseif ($col.type -eq "multi") {
                if ($null -eq $col.urls -or $col.urls.Count -eq 0) {
                    $entry.Type = "text"
                    $entry.Text = "No"
                    [void]$listCols.Items.Add("7.$idx $($col.col): No (ไม่มีรูปอื่นๆ)")
                } else {
                    $paths = @()
                    $n = 0
                    foreach ($u in $col.urls) {
                        $n++
                        try {
                            $bytes = Get-HttpBytes $u
                            $outFile = Join-Path $othersDir ("Other_{0:D2}.jpg" -f $n)
                            [System.IO.File]::WriteAllBytes($outFile, $bytes)
                            $paths += $outFile
                        } catch {}
                    }
                    if ($paths.Count -gt 0) {
                        $entry.FilePaths = $paths
                        [void]$listCols.Items.Add("7.$idx $($col.col): [OK] พร้อมวาง $($paths.Count) รูป")
                    } else {
                        $entry.Type = "text"
                        $entry.Text = "No"
                        [void]$listCols.Items.Add("7.$idx $($col.col): No")
                    }
                }
            }
            $script:DownloadedCols += $entry
        }

        $btnRun.Enabled = $true
        $btnOpenOthers.Enabled = (Test-Path $othersDir)
        Update-Status "โหลดครบ 9 คอลัมน์แล้ว! คลิกช่องแรกใน Feishu แล้วกดปุ่มสีเขียว"
    } catch {
        [System.Windows.Forms.MessageBox]::Show("เกิดข้อผิดพลาด: $($_.Exception.Message)", "PCT Auto-Paster")
        Update-Status "โหลดข้อมูลไม่สำเร็จ"
    }
})

$btnRun.Add_Click({
    if ($script:DownloadedCols.Count -eq 0) { return }
    $script:StopRequested = $false
    $btnRun.Enabled = $false
    $imgDelay = [int]$numDelay.Value

    try {
        for ($sec = 3; $sec -ge 1; $sec--) {
            if ($script:StopRequested) { return }
            Update-Status "คลิกช่อง 'Connected to Mi Home App？' ใน Feishu ตอนนี้! เริ่มใน $sec วินาที..."
            Start-Sleep -Milliseconds 1000
            [System.Windows.Forms.Application]::DoEvents()
        }

        foreach ($col in $script:DownloadedCols) {
            if ($script:StopRequested) { break }
            Update-Status "กำลังวางคอลัมน์ $($col.Index)/9: $($col.ColName)..."

            if ($col.Type -eq "text") {
                Set-ClipboardTextSafe $col.Text
                Start-Sleep -Milliseconds 150
                [System.Windows.Forms.SendKeys]::SendWait("^v")
                Start-Sleep -Milliseconds 350
            } elseif ($col.Type -eq "file") {
                if ($col.IsVideo) {
                    Set-ClipboardFilesSafe $col.FilePaths
                    Start-Sleep -Milliseconds 200
                    [System.Windows.Forms.SendKeys]::SendWait("^v")
                    Start-Sleep -Milliseconds ($imgDelay + 800)
                } else {
                    Set-ClipboardImageSafe $col.FilePaths[0]
                    Start-Sleep -Milliseconds 200
                    [System.Windows.Forms.SendKeys]::SendWait("^v")
                    Start-Sleep -Milliseconds $imgDelay
                }
            } elseif ($col.Type -eq "multi") {
                # Paste each image into the cell (or FileDropList)
                if ($col.FilePaths.Count -eq 1) {
                    Set-ClipboardImageSafe $col.FilePaths[0]
                    Start-Sleep -Milliseconds 200
                    [System.Windows.Forms.SendKeys]::SendWait("^v")
                    Start-Sleep -Milliseconds $imgDelay
                } else {
                    Set-ClipboardFilesSafe $col.FilePaths
                    Start-Sleep -Milliseconds 200
                    [System.Windows.Forms.SendKeys]::SendWait("^v")
                    Start-Sleep -Milliseconds ($imgDelay + 600)
                }
            }

            if ($col.Index -lt 9) {
                [System.Windows.Forms.SendKeys]::SendWait("{TAB}")
                Start-Sleep -Milliseconds 250
            }
            [System.Windows.Forms.Application]::DoEvents()
        }

        if (!$script:StopRequested) {
            [System.Media.SystemSounds]::Asterisk.Play()
            Update-Status "เสร็จสมบูรณ์! วางครบทั้ง 9 คอลัมน์เรียบร้อยแล้ว"
        }
    } catch {
        Update-Status "Error: $($_.Exception.Message)"
    } finally {
        $btnRun.Enabled = $true
    }
})

[void]$form.ShowDialog()
