# ==============================================================================
# PCT -> Feishu Dynamic Full-Row Auto-Paster v4.0 (Windows .NET WinForms)
# Target: https://mi-p.feishu.cn/sheets/ByETsEvWuhIPVRtSu7McB3TWnTg?sheet=WHY0De
#   - Supports 18+ dynamic columns in a single row
#   - Embeds real In-Cell Images (Guaranteed PNG via GAS feishuMedia proxy)
#   - Auto Tab-Skips Xiaomi QA / Overtime columns without overwriting
#   - Auto FileDropList for .mp4 Cleaning Video attachments
# ==============================================================================
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Net.Http

[System.Net.ServicePointManager]::SecurityProtocol = [System.Net.SecurityProtocolType]::Tls12

$script:JobData = $null
$script:DownloadedCols = @()
$script:StopRequested = $false
$script:StartColName = "Wire and plug in (WM)"
$script:TempDir = Join-Path $env:TEMP "PCT_Feishu_AutoPaster_v4"
if (!(Test-Path $script:TempDir)) { New-Item -ItemType Directory -Force -Path $script:TempDir | Out-Null }

function Get-HttpBytes($url, $acceptHeader) {
    $wc = New-Object System.Net.WebClient
    $wc.Encoding = [System.Text.Encoding]::UTF8
    $wc.Headers.Add("User-Agent", "Mozilla/5.0 PCT-Feishu-AutoPaster/4.0")
    if ($acceptHeader) { $wc.Headers.Add("Accept", $acceptHeader) }
    return $wc.DownloadData($url)
}

function Download-FeishuMediaSafe($proxyUrl, $directUrl, $destPrefix) {
    # 1. Preferred: Guaranteed PNG / Base64 JSON from GAS feishuMedia proxy (100% WebP-safe!)
    if (![string]::IsNullOrWhiteSpace($proxyUrl) -and $proxyUrl.Contains("action=feishu")) {
        try {
            $rawBytes = Get-HttpBytes $proxyUrl "application/json"
            $jsonTxt = [System.Text.Encoding]::UTF8.GetString($rawBytes)
            if ($jsonTxt.TrimStart().StartsWith("{")) {
                $obj = $jsonTxt | ConvertFrom-Json
                if ($obj.ok -and ![string]::IsNullOrWhiteSpace($obj.base64)) {
                    $fileBytes = [System.Convert]::FromBase64String($obj.base64)
                    $isVid = [bool]$obj.isVideo -or ($obj.mimeType -like "video/*")
                    $ext = if ($isVid) { "mp4" } elseif ($obj.mimeType -like "*png*") { "png" } else { "jpg" }
                    $outPath = "$destPrefix.$ext"
                    [System.IO.File]::WriteAllBytes($outPath, $fileBytes)
                    return @{ Ok = $true; Path = $outPath; IsVideo = $isVid; SizeKB = [math]::Round($fileBytes.Length / 1024, 1) }
                }
            }
        } catch {}
    }

    # 2. Fallback: Direct Google Drive / lh3 URL requesting PNG/JPEG (never WebP!)
    if (![string]::IsNullOrWhiteSpace($directUrl)) {
        $bytes = Get-HttpBytes $directUrl "image/png,image/jpeg;q=0.9,*/*;q=0.1"
        $isMp4 = ($bytes.Length -gt 12 -and $bytes[4] -eq 0x66 -and $bytes[5] -eq 0x74 -and $bytes[6] -eq 0x79 -and $bytes[7] -eq 0x70)
        $isHtml = ($bytes.Length -gt 15 -and [System.Text.Encoding]::ASCII.GetString($bytes, 0, 15) -match "<!DOCTYPE|<html")
        if ($isHtml) { throw "Drive returned HTML auth page instead of media bytes" }
        $ext = if ($isMp4) { "mp4" } else { "jpg" }
        $outPath = "$destPrefix.$ext"
        [System.IO.File]::WriteAllBytes($outPath, $bytes)
        return @{ Ok = $true; Path = $outPath; IsVideo = $isMp4; SizeKB = [math]::Round($bytes.Length / 1024, 1) }
    }
    throw "No media URL available"
}

function Set-ClipboardTextSafe($txt) {
    $val = if ([string]::IsNullOrWhiteSpace($txt)) { "No" } else { ($txt -replace "[\r\n\t]+", " ").Trim() }
    if ([string]::IsNullOrWhiteSpace($val)) { $val = "No" }
    [System.Windows.Forms.Clipboard]::Clear()
    [System.Windows.Forms.Clipboard]::SetText($val, [System.Windows.Forms.TextDataFormat]::UnicodeText)
}

function Set-ClipboardImageSafe($filePath) {
    $bytes = [System.IO.File]::ReadAllBytes($filePath)
    $ms = New-Object System.IO.MemoryStream(,$bytes)
    $img = [System.Drawing.Image]::FromStream($ms)
    $bmp = New-Object System.Drawing.Bitmap($img.Width, $img.Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::White)
    $g.DrawImage($img, 0, 0, $img.Width, $img.Height)
    $g.Dispose()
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

# Build Always-On-Top Floating Window
$form = New-Object System.Windows.Forms.Form
$form.Text = "PCT -> Feishu Row Auto-Paster v4.0 (WHY0De)"
$form.Size = New-Object System.Drawing.Size(470, 620)
$form.StartPosition = "Manual"
$form.Location = New-Object System.Drawing.Point(([System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea.Width - 485), 32)
$form.TopMost = $true
$form.FormBorderStyle = "FixedDialog"
$form.MaximizeBox = $false
$form.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)
$form.Font = New-Object System.Drawing.Font("Segoe UI", 9.25)

$lblHeader = New-Object System.Windows.Forms.Label
$lblHeader.Text = "PCT -> Feishu 1-Row Auto-Paster v4.0"
$lblHeader.Font = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)
$lblHeader.ForeColor = [System.Drawing.Color]::FromArgb(6, 95, 70)
$lblHeader.Location = New-Object System.Drawing.Point(14, 10)
$lblHeader.Size = New-Object System.Drawing.Size(430, 24)
$form.Controls.Add($lblHeader)

$lblSub = New-Object System.Windows.Forms.Label
$lblSub.Text = "วางรูปฝังในเซลล์ + Have/No have + ราคา + กด Tab ข้ามช่อง QA ของ Xiaomi อัตโนมัติในแถวเดียว"
$lblSub.ForeColor = [System.Drawing.Color]::FromArgb(71, 85, 105)
$lblSub.Location = New-Object System.Drawing.Point(14, 36)
$lblSub.Size = New-Object System.Drawing.Size(432, 22)
$form.Controls.Add($lblSub)

$btnLoad = New-Object System.Windows.Forms.Button
$btnLoad.Text = "1. โหลดข้อมูลเคสจากคลิปบอร์ด (ที่กดส่งจากหน้า Admin)"
$btnLoad.Location = New-Object System.Drawing.Point(14, 64)
$btnLoad.Size = New-Object System.Drawing.Size(430, 36)
$btnLoad.BackColor = [System.Drawing.Color]::FromArgb(15, 76, 129)
$btnLoad.ForeColor = [System.Drawing.Color]::White
$btnLoad.FlatStyle = "Flat"
$btnLoad.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
$form.Controls.Add($btnLoad)

$lblOrder = New-Object System.Windows.Forms.Label
$lblOrder.Text = "ยังไม่ได้โหลดเคส (กดปุ่ม 'ส่งแถวนี้เข้า Auto-Paster' ในหน้า Admin ก่อน)"
$lblOrder.Location = New-Object System.Drawing.Point(14, 106)
$lblOrder.Size = New-Object System.Drawing.Size(308, 24)
$lblOrder.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
$lblOrder.ForeColor = [System.Drawing.Color]::FromArgb(180, 83, 9)
$form.Controls.Add($lblOrder)

$btnCopySo = New-Object System.Windows.Forms.Button
$btnCopySo.Text = "Copy ASTH หาแถว"
$btnCopySo.Location = New-Object System.Drawing.Point(326, 103)
$btnCopySo.Size = New-Object System.Drawing.Size(118, 26)
$btnCopySo.Enabled = $false
$form.Controls.Add($btnCopySo)

$listCols = New-Object System.Windows.Forms.ListBox
$listCols.Location = New-Object System.Drawing.Point(14, 134)
$listCols.Size = New-Object System.Drawing.Size(430, 265)
$listCols.Font = New-Object System.Drawing.Font("Segoe UI", 8.75)
$form.Controls.Add($listCols)

$lblDelay = New-Object System.Windows.Forms.Label
$lblDelay.Text = "หน่วงเวลารอ Feishu อัปโหลดรูป/ช่อง (ms):"
$lblDelay.Location = New-Object System.Drawing.Point(14, 410)
$lblDelay.Size = New-Object System.Drawing.Size(225, 22)
$form.Controls.Add($lblDelay)

$numDelay = New-Object System.Windows.Forms.NumericUpDown
$numDelay.Location = New-Object System.Drawing.Point(242, 407)
$numDelay.Size = New-Object System.Drawing.Size(85, 24)
$numDelay.Minimum = 600
$numDelay.Maximum = 9000
$numDelay.Increment = 200
$numDelay.Value = 1900
$form.Controls.Add($numDelay)

$lblDelayHint = New-Object System.Windows.Forms.Label
$lblDelayHint.Text = "(แนะนำ 1900ms)"
$lblDelayHint.ForeColor = [System.Drawing.Color]::Gray
$lblDelayHint.Location = New-Object System.Drawing.Point(334, 410)
$lblDelayHint.Size = New-Object System.Drawing.Size(110, 22)
$form.Controls.Add($lblDelayHint)

$btnRun = New-Object System.Windows.Forms.Button
$btnRun.Text = "2. เริ่มวางทั้งแถวลง Feishu (นับถอยหลัง 3 วิ -> คลิกช่องเริ่มต้น!)"
$btnRun.Location = New-Object System.Drawing.Point(14, 440)
$btnRun.Size = New-Object System.Drawing.Size(430, 44)
$btnRun.BackColor = [System.Drawing.Color]::FromArgb(5, 150, 105)
$btnRun.ForeColor = [System.Drawing.Color]::White
$btnRun.FlatStyle = "Flat"
$btnRun.Enabled = $false
$btnRun.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
$form.Controls.Add($btnRun)

$btnOpenFolder = New-Object System.Windows.Forms.Button
$btnOpenFolder.Text = "เปิดโฟลเดอร์ไฟล์เคสนี้"
$btnOpenFolder.Location = New-Object System.Drawing.Point(14, 492)
$btnOpenFolder.Size = New-Object System.Drawing.Size(270, 30)
$btnOpenFolder.Enabled = $false
$form.Controls.Add($btnOpenFolder)

$btnStop = New-Object System.Windows.Forms.Button
$btnStop.Text = "หยุดฉุกเฉิน (Stop)"
$btnStop.Location = New-Object System.Drawing.Point(294, 492)
$btnStop.Size = New-Object System.Drawing.Size(150, 30)
$btnStop.BackColor = [System.Drawing.Color]::FromArgb(220, 38, 38)
$btnStop.ForeColor = [System.Drawing.Color]::White
$btnStop.FlatStyle = "Flat"
$form.Controls.Add($btnStop)

$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Text = "สถานะ: พร้อมทำงาน"
$lblStatus.Location = New-Object System.Drawing.Point(14, 530)
$lblStatus.Size = New-Object System.Drawing.Size(430, 44)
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

$btnCopySo.Add_Click({
    if ($script:JobData -and $script:JobData.soNumber) {
        Set-ClipboardTextSafe $script:JobData.soNumber
        Update-Status "คัดลอก $($script:JobData.soNumber) แล้ว — กด Ctrl+F ใน Feishu เพื่อหาแถวได้เลย"
    }
})

$btnOpenFolder.Add_Click({
    if ($script:CaseDir -and (Test-Path $script:CaseDir)) {
        Start-Process explorer.exe $script:CaseDir
    }
})

$btnLoad.Add_Click({
    try {
        if (![System.Windows.Forms.Clipboard]::ContainsText()) {
            [System.Windows.Forms.MessageBox]::Show("ไม่พบข้อมูลในคลิปบอร์ด กรุณากดปุ่ม 'ส่งแถวนี้เข้า Auto-Paster' ในหน้า Admin ก่อนครับ", "PCT Auto-Paster v4")
            return
        }
        $raw = [System.Windows.Forms.Clipboard]::GetText()
        if (!$raw.StartsWith("PCT_FEISHU_JOB:")) {
            [System.Windows.Forms.MessageBox]::Show("คลิปบอร์ดปัจจุบันไม่ใช่แพ็กเกจจากหน้า Admin กรุณากดปุ่ม 'ส่งแถวนี้เข้า Auto-Paster' ในหน้า Admin ก่อนครับ", "PCT Auto-Paster v4")
            return
        }
        $jsonStr = $raw.Substring("PCT_FEISHU_JOB:".Length)
        $job = $jsonStr | ConvertFrom-Json
        $script:JobData = $job
        $script:StartColName = if ($job.startColumn) { [string]$job.startColumn } elseif ($job.cols.Count -gt 0) { [string]$job.cols[0].col } else { "ช่องแรก" }

        $soSafe = ($job.soNumber -replace '[^\w-]', '')
        if ([string]::IsNullOrWhiteSpace($soSafe)) { $soSafe = "JOB" }
        $caseDir = Join-Path $script:TempDir $soSafe
        $othersDir = Join-Path $caseDir "OtherPhotos"
        if (Test-Path $caseDir) { Remove-Item -Recurse -Force $caseDir -ErrorAction SilentlyContinue }
        New-Item -ItemType Directory -Force -Path $othersDir | Out-Null
        $script:CaseDir = $caseDir

        $total = $job.cols.Count
        $lblOrder.Text = "$($job.soNumber) ($($job.category)) | $total คอลัมน์"
        $lblOrder.ForeColor = [System.Drawing.Color]::FromArgb(5, 150, 105)
        $btnCopySo.Enabled = $true
        $listCols.Items.Clear()
        $script:DownloadedCols = @()

        $idx = 0
        foreach ($col in $job.cols) {
            $idx++
            Update-Status "กำลังเตรียมคอลัมน์ $idx/$total ($($col.col))..."
            $entry = [PSCustomObject]@{
                Index = $idx
                ColName = [string]$col.col
                Type = [string]$col.type
                Text = "No"
                FilePaths = @()
                IsVideo = $false
            }

            if ($col.type -eq "skip") {
                [void]$listCols.Items.Add("#$idx $($col.col) -> [ข้าม Tab ไม่เขียนทับ]")
            } elseif ($col.type -eq "text") {
                $entry.Text = if ([string]::IsNullOrWhiteSpace($col.text)) { "No" } else { [string]$col.text }
                [void]$listCols.Items.Add("#$idx $($col.col) -> [ข้อความ] $($entry.Text)")
            } elseif ($col.type -eq "file") {
                if ([string]::IsNullOrWhiteSpace($col.url) -and [string]::IsNullOrWhiteSpace($col.proxyUrl)) {
                    $entry.Type = "text"
                    $entry.Text = "No"
                    [void]$listCols.Items.Add("#$idx $($col.col) -> No (ไม่ได้แนบ)")
                } else {
                    try {
                        $destBase = Join-Path $caseDir ("col{0:D2}_{1}" -f $idx, ($col.key -replace '[^\w-]', ''))
                        $dl = Download-FeishuMediaSafe $col.proxyUrl $col.url $destBase
                        $entry.FilePaths = @($dl.Path)
                        $entry.IsVideo = [bool]$dl.IsVideo
                        if ($dl.IsVideo) {
                            $entry.Type = "text"
                            $entry.Text = if ($col.url) { [string]$col.url } else { "No" }
                        }
                        $kindTxt = if ($dl.IsVideo) { "ลิงก์วิดีโอสาธารณะ" } else { "รูปฝังในเซลล์" }
                        [void]$listCols.Items.Add("#$idx $($col.col) -> [OK] $kindTxt ($($dl.SizeKB) KB)")
                    } catch {
                        $entry.Type = "text"
                        $entry.Text = if ($col.url) { [string]$col.url } else { "No" }
                        [void]$listCols.Items.Add("#$idx $($col.col) -> [สำรอง: ลิงก์] $($_.Exception.Message)")
                    }
                }
            } elseif ($col.type -eq "multi") {
                $urls = if ($col.urls) { @($col.urls) } else { @() }
                $pUrls = if ($col.proxyUrls) { @($col.proxyUrls) } else { @() }
                if ($urls.Count -eq 0) {
                    $entry.Type = "text"
                    $entry.Text = "No"
                    [void]$listCols.Items.Add("#$idx $($col.col) -> No")
                } else {
                    $paths = @()
                    for ($k = 0; $k -lt $urls.Count; $k++) {
                        try {
                            $pU = if ($k -lt $pUrls.Count) { $pUrls[$k] } else { "" }
                            $destBase = Join-Path $othersDir ("Other_{0:D2}" -f ($k + 1))
                            $dl = Download-FeishuMediaSafe $pU $urls[$k] $destBase
                            $paths += $dl.Path
                        } catch {}
                    }
                    if ($paths.Count -gt 0) {
                        $entry.FilePaths = $paths
                        [void]$listCols.Items.Add("#$idx $($col.col) -> [OK] พร้อมวาง $($paths.Count) รูป")
                    } else {
                        $entry.Type = "text"
                        $entry.Text = "No"
                        [void]$listCols.Items.Add("#$idx $($col.col) -> No")
                    }
                }
            }
            $script:DownloadedCols += $entry
        }

        $btnRun.Enabled = $true
        $btnRun.Text = "2. เริ่มวางอัตโนมัติ (คลิกช่อง '$($script:StartColName)' ใน Feishu)"
        $btnOpenFolder.Enabled = (Test-Path $caseDir)
        Update-Status "โหลดครบ $total คอลัมน์แล้ว! คลิกช่อง '$($script:StartColName)' ใน Feishu แล้วกดปุ่มสีเขียว"
    } catch {
        [System.Windows.Forms.MessageBox]::Show("เกิดข้อผิดพลาด: $($_.Exception.Message)", "PCT Auto-Paster v4")
        Update-Status "โหลดข้อมูลไม่สำเร็จ"
    }
})

$btnRun.Add_Click({
    $totalCols = $script:DownloadedCols.Count
    if ($totalCols -eq 0) { return }
    $script:StopRequested = $false
    $btnRun.Enabled = $false
    $imgDelay = [int]$numDelay.Value

    try {
        for ($sec = 3; $sec -ge 1; $sec--) {
            if ($script:StopRequested) { return }
            Update-Status "คลิกเซลล์ '$($script:StartColName)' (คลิกครั้งเดียว ห้ามดับเบิลคลิก!) เริ่มใน $sec วิ..."
            Start-Sleep -Milliseconds 1000
            [System.Windows.Forms.Application]::DoEvents()
        }

        foreach ($col in $script:DownloadedCols) {
            if ($script:StopRequested) { break }
            $listCols.SelectedIndex = $col.Index - 1
            Update-Status "ช่อง $($col.Index)/$totalCols : $($col.ColName)..."

            if ($col.Type -eq "skip") {
                # Do NOT overwrite Xiaomi's cell — simply advance right via Tab below!
                Start-Sleep -Milliseconds 120
            } elseif ($col.Type -eq "text") {
                Set-ClipboardTextSafe $col.Text
                Start-Sleep -Milliseconds 140
                [System.Windows.Forms.SendKeys]::SendWait("^v")
                Start-Sleep -Milliseconds 340
            } elseif ($col.Type -eq "file") {
                if ($col.IsVideo) {
                    $vidLink = if ($col.Text -and $col.Text -ne "No") { $col.Text } else { "No" }
                    Set-ClipboardTextSafe $vidLink
                    Start-Sleep -Milliseconds 140
                    [System.Windows.Forms.SendKeys]::SendWait("^v")
                    Start-Sleep -Milliseconds 360
                } else {
                    Set-ClipboardImageSafe $col.FilePaths[0]
                    Start-Sleep -Milliseconds 220
                    [System.Windows.Forms.SendKeys]::SendWait("^v")
                    Start-Sleep -Milliseconds $imgDelay
                }
            } elseif ($col.Type -eq "multi") {
                if ($col.FilePaths.Count -eq 1) {
                    Set-ClipboardImageSafe $col.FilePaths[0]
                    Start-Sleep -Milliseconds 220
                    [System.Windows.Forms.SendKeys]::SendWait("^v")
                    Start-Sleep -Milliseconds $imgDelay
                } else {
                    Set-ClipboardFilesSafe $col.FilePaths
                    Start-Sleep -Milliseconds 220
                    [System.Windows.Forms.SendKeys]::SendWait("^v")
                    Start-Sleep -Milliseconds ($imgDelay + 700)
                }
            }

            if ($col.Index -lt $totalCols) {
                [System.Windows.Forms.SendKeys]::SendWait("{TAB}")
                Start-Sleep -Milliseconds 260
            }
            [System.Windows.Forms.Application]::DoEvents()
        }

        if (!$script:StopRequested) {
            [System.Media.SystemSounds]::Asterisk.Play()
            Update-Status "สำเร็จ! วางข้อมูลและรูปฝังในเซลล์ครบทั้ง $totalCols คอลัมน์ในแถวเดียวแล้ว"
        }
    } catch {
        Update-Status "Error: $($_.Exception.Message)"
    } finally {
        $btnRun.Enabled = $true
    }
})

[void]$form.ShowDialog()
