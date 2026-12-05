<#
  DSH · 学习看板 桌面悬浮看板 1.0
  ------------------------------------------------
  无边框 / 始终置顶 / 可拖动 / 可折叠 / 三套主题
  数据来自 ..\看板数据.json（由 ..\看板数据.py 生成）
  配置与位置保存在本目录 配置.json
  启动：双击 启动悬浮看板.vbs
#>
param(
    [int]$Theme = -1,
    [switch]$AllowSecond,
    [switch]$NoRefresh
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
Add-Type -AssemblyName System.Xaml

Add-Type @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class DshBoardNative {
    public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")]
    public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
    [DllImport("user32.dll")]
    public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

    public static IntPtr FindByTitle(string title) {
        IntPtr found = IntPtr.Zero;
        EnumWindows(delegate(IntPtr h, IntPtr l) {
            StringBuilder sb = new StringBuilder(256);
            GetWindowText(h, sb, 256);
            if (sb.ToString() == title) { found = h; return false; }
            return true;
        }, IntPtr.Zero);
        return found;
    }
}
'@

# ── 单实例 ──────────────────────────────────────────────
$script:Mutex = New-Object System.Threading.Mutex($false, 'Local\DSH.FloatingBoard.SingleInstance')
$hasHandle = $false
try { $hasHandle = $script:Mutex.WaitOne(0) } catch { $hasHandle = $false }
if (-not $hasHandle -and -not $AllowSecond) {
    $h = [DshBoardNative]::FindByTitle('DSH 悬浮看板')
    if ($h -ne [IntPtr]::Zero) {
        [void][DshBoardNative]::ShowWindow($h, 9)
        [void][DshBoardNative]::SetForegroundWindow($h)
    }
    exit 0
}

# ── 路径与状态 ──────────────────────────────────────────
$script:ToolDir      = Split-Path -Parent $PSScriptRoot
$script:Workbench    = Split-Path -Parent $script:ToolDir
$script:DataScript   = Join-Path $script:ToolDir '看板数据.py'
$script:DataPath     = Join-Path $script:ToolDir '看板数据.json'
$script:CheckinScript= Join-Path $script:ToolDir '打卡.py'
$script:ConfigPath   = Join-Path $PSScriptRoot '配置.json'
$script:Closing      = $false
$script:Ready        = $false
$script:NoRefresh    = [bool]$NoRefresh
$script:Board        = $null
$script:Refreshing   = $false
$script:RefreshProc  = $null
$script:WeekFills    = @()
$script:WeekLabels   = @()

# Python 解释器：优先 py 启动器，其次常见安装位置
$script:PyExe = $null
$script:PyArgsPrefix = @()
$pyLauncher = Join-Path $env:SystemRoot 'py.exe'
if (Test-Path -LiteralPath $pyLauncher) {
    $script:PyExe = $pyLauncher
    $script:PyArgsPrefix = @('-3')
} else {
    foreach ($cand in @(
        (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python314\python.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python313\python.exe')
    )) {
        if (Test-Path -LiteralPath $cand) { $script:PyExe = $cand; break }
    }
}

$script:State = @{
    x = $null; y = $null; theme = 0; topMost = $true; collapsed = $false
}
if (Test-Path -LiteralPath $script:ConfigPath) {
    try {
        $raw = Get-Content -LiteralPath $script:ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($k in @('x','y','theme','topMost','collapsed')) {
            if ($null -ne $raw.$k) { $script:State[$k] = $raw.$k }
        }
    } catch { }
}
if ($Theme -ge 0) { $script:State.theme = $Theme }

# ── 主题 ────────────────────────────────────────────────
$script:Themes = @(
    [pscustomobject]@{
        Name='夜航'; CardA='#FB182436'; CardB='#FB0A1320'; Line='#33FFFFFF';
        Ink='#F2F6FA'; Muted='#93A7BC'; Faint='#63778C'; Accent='#5CC8FF'; Accent2='#8FA8FF';
        Warn='#F4B26A'; Chip='#12FFFFFF'; Track='#12FFFFFF'; Hover='#1CFFFFFF'; Btn='#10FFFFFF';
        PrimaryFg='#06131F'; Shadow='#000000'; ShadowOpacity=0.55
    },
    [pscustomobject]@{
        Name='晨雾'; CardA='#FCFBF9F4'; CardB='#FCF0E8DC'; Line='#24000000';
        Ink='#2A3340'; Muted='#6C7A88'; Faint='#98A3AE'; Accent='#2F7E8C'; Accent2='#5B8C7A';
        Warn='#B5651D'; Chip='#B8FFFFFF'; Track='#0D000000'; Hover='#12000000'; Btn='#8CFFFFFF';
        PrimaryFg='#FFFFFF'; Shadow='#3A2C1E'; ShadowOpacity=0.28
    },
    [pscustomobject]@{
        Name='雾蓝'; CardA='#FB142542'; CardB='#FB091424'; Line='#33A9C4FF';
        Ink='#EEF3FF'; Muted='#93A4C4'; Faint='#64779A'; Accent='#9DBEFF'; Accent2='#6FE3D2';
        Warn='#FFC98A'; Chip='#12FFFFFF'; Track='#16FFFFFF'; Hover='#1AFFFFFF'; Btn='#12FFFFFF';
        PrimaryFg='#0A1424'; Shadow='#000000'; ShadowOpacity=0.5
    }
)
if ($script:State.theme -lt 0 -or $script:State.theme -ge $script:Themes.Count) { $script:State.theme = 0 }

$xamlText = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        x:Name="Root" Title="DSH 悬浮看板"
        Width="420" Height="522" WindowStyle="None" AllowsTransparency="True"
        Background="Transparent" Topmost="True" ShowInTaskbar="False"
        ShowActivated="False" ResizeMode="NoResize" WindowStartupLocation="Manual"
        FontFamily="Microsoft YaHei UI" UseLayoutRounding="True"
        SnapsToDevicePixels="True" TextOptions.TextFormattingMode="Display"
        TextOptions.TextRenderingMode="Grayscale" Opacity="1">
  <Window.Resources>
    <SolidColorBrush x:Key="Ink" Color="#F2F6FA"/>
    <SolidColorBrush x:Key="Muted" Color="#93A7BC"/>
    <SolidColorBrush x:Key="Faint" Color="#63778C"/>
    <SolidColorBrush x:Key="Accent" Color="#5CC8FF"/>
    <SolidColorBrush x:Key="Accent2" Color="#8FA8FF"/>
    <SolidColorBrush x:Key="Warn" Color="#F4B26A"/>
    <SolidColorBrush x:Key="Line" Color="#33FFFFFF"/>
    <SolidColorBrush x:Key="ChipBg" Color="#12FFFFFF"/>
    <SolidColorBrush x:Key="Track" Color="#12FFFFFF"/>
    <SolidColorBrush x:Key="Hover" Color="#1CFFFFFF"/>
    <SolidColorBrush x:Key="BtnBg" Color="#10FFFFFF"/>
    <SolidColorBrush x:Key="PrimaryFg" Color="#06131F"/>

    <Style x:Key="IconBtn" TargetType="Button">
      <Setter Property="Width" Value="24"/>
      <Setter Property="Height" Value="24"/>
      <Setter Property="Background" Value="Transparent"/>
      <Setter Property="BorderThickness" Value="0"/>
      <Setter Property="Foreground" Value="{DynamicResource Muted}"/>
      <Setter Property="FontFamily" Value="Segoe Fluent Icons, Segoe MDL2 Assets"/>
      <Setter Property="FontSize" Value="11"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Focusable" Value="False"/>
      <Setter Property="FocusVisualStyle" Value="{x:Null}"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="bg" Background="{TemplateBinding Background}" CornerRadius="8">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="bg" Property="Background" Value="{DynamicResource Hover}"/>
                <Setter Property="Foreground" Value="{DynamicResource Ink}"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>

    <Style x:Key="GhostBtn" TargetType="Button">
      <Setter Property="Height" Value="34"/>
      <Setter Property="Padding" Value="8,0"/>
      <Setter Property="Background" Value="{DynamicResource BtnBg}"/>
      <Setter Property="Foreground" Value="{DynamicResource Ink}"/>
      <Setter Property="BorderBrush" Value="{DynamicResource Line}"/>
      <Setter Property="BorderThickness" Value="1"/>
      <Setter Property="FontSize" Value="11"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Focusable" Value="False"/>
      <Setter Property="FocusVisualStyle" Value="{x:Null}"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="bg" Background="{TemplateBinding Background}"
                    BorderBrush="{TemplateBinding BorderBrush}"
                    BorderThickness="{TemplateBinding BorderThickness}"
                    CornerRadius="10" Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="bg" Property="Background" Value="{DynamicResource Hover}"/>
                <Setter TargetName="bg" Property="BorderBrush" Value="{DynamicResource Accent}"/>
              </Trigger>
              <Trigger Property="IsEnabled" Value="False">
                <Setter Property="Opacity" Value="0.45"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>

    <Style x:Key="PrimaryBtn" TargetType="Button">
      <Setter Property="Height" Value="34"/>
      <Setter Property="Padding" Value="8,0"/>
      <Setter Property="Background" Value="{DynamicResource Accent}"/>
      <Setter Property="Foreground" Value="{DynamicResource PrimaryFg}"/>
      <Setter Property="BorderThickness" Value="0"/>
      <Setter Property="FontSize" Value="11"/>
      <Setter Property="FontWeight" Value="SemiBold"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Focusable" Value="False"/>
      <Setter Property="FocusVisualStyle" Value="{x:Null}"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="bg" Background="{TemplateBinding Background}" CornerRadius="10"
                    Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="bg" Property="Opacity" Value="0.86"/>
              </Trigger>
              <Trigger Property="IsEnabled" Value="False">
                <Setter Property="Opacity" Value="0.45"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
  </Window.Resources>

  <Grid x:Name="RootGrid" Margin="26">
    <Border x:Name="Card" CornerRadius="20" BorderThickness="1"
            BorderBrush="{DynamicResource Line}" Background="#F7121E2E">
      <Border.Effect>
        <DropShadowEffect x:Name="CardShadow" BlurRadius="26" ShadowDepth="6"
                          Direction="270" Opacity="0.55" Color="#000000"/>
      </Border.Effect>

      <Grid>
        <!-- ═══ 完整看板 ═══ -->
        <Grid x:Name="FullPanel" Margin="17,14,17,12">
          <Grid.RowDefinitions>
            <RowDefinition Height="Auto"/>
            <RowDefinition Height="Auto"/>
            <RowDefinition Height="Auto"/>
            <RowDefinition Height="Auto"/>
            <RowDefinition Height="Auto"/>
            <RowDefinition Height="Auto"/>
            <RowDefinition Height="Auto"/>
            <RowDefinition Height="*"/>
          </Grid.RowDefinitions>

          <!-- 标题 / 拖动区 -->
          <Grid x:Name="DragHeader" Grid.Row="0" Height="24" Background="Transparent">
            <StackPanel Orientation="Horizontal" VerticalAlignment="Center">
              <Ellipse Width="8" Height="8" Fill="{DynamicResource Accent}"/>
              <TextBlock Text="DSH · 学习" Margin="8,0,0,0" FontSize="11.5"
                         FontWeight="SemiBold" Foreground="{DynamicResource Ink}"
                         VerticalAlignment="Center"/>
            </StackPanel>
            <StackPanel Orientation="Horizontal" HorizontalAlignment="Right" VerticalAlignment="Center">
              <Button x:Name="BtnPin" Style="{StaticResource IconBtn}" Content="&#xE718;" ToolTip="置顶"/>
              <Button x:Name="BtnTheme" Style="{StaticResource IconBtn}" Content="&#xE790;" ToolTip="切换主题"/>
              <Button x:Name="BtnMini" Style="{StaticResource IconBtn}" Content="&#xE921;" ToolTip="收起到迷你条"/>
              <Button x:Name="BtnClose" Style="{StaticResource IconBtn}" Content="&#xE8BB;" ToolTip="退出"/>
            </StackPanel>
          </Grid>

          <!-- 倒计时 -->
          <Grid Grid.Row="1" Margin="0,14,0,0">
            <Grid.ColumnDefinitions>
              <ColumnDefinition Width="*"/>
              <ColumnDefinition Width="Auto"/>
            </Grid.ColumnDefinitions>
            <StackPanel>
              <TextBlock Text="距考试" FontSize="10" Foreground="{DynamicResource Muted}"/>
              <StackPanel Orientation="Horizontal" Margin="0,1,0,0">
                <TextBlock x:Name="ExamDays" Text="—" FontSize="44" FontWeight="Bold"
                           FontFamily="Segoe UI Variable Display, Microsoft YaHei UI"
                           Foreground="{DynamicResource Ink}" LineStackingStrategy="BlockLineHeight" LineHeight="50"/>
                <TextBlock Text="天" FontSize="12" Foreground="{DynamicResource Muted}"
                           VerticalAlignment="Bottom" Margin="5,0,0,9"/>
              </StackPanel>
              <TextBlock x:Name="ExamDate" Text="未设置考试日期" FontSize="9.5"
                         Foreground="{DynamicResource Faint}" Margin="1,1,0,0"/>
            </StackPanel>
            <StackPanel Grid.Column="1" VerticalAlignment="Bottom" HorizontalAlignment="Right" Margin="0,0,0,7">
              <Border Background="{DynamicResource ChipBg}" CornerRadius="9" Padding="9,4"
                      HorizontalAlignment="Right" BorderBrush="{DynamicResource Line}" BorderThickness="1">
                <TextBlock x:Name="PhasePill" Text="P0 · 地基" FontSize="9.5"
                           Foreground="{DynamicResource Accent}"/>
              </Border>
              <TextBlock x:Name="PhaseDay" Text="第 33 / 92 天" FontSize="9"
                         Foreground="{DynamicResource Muted}" HorizontalAlignment="Right" Margin="0,6,0,0"/>
              <TextBlock x:Name="PhaseNext" Text="下一阶段 · 60 天后" FontSize="8.5"
                         Foreground="{DynamicResource Faint}" HorizontalAlignment="Right" Margin="0,3,0,0"/>
            </StackPanel>
          </Grid>

          <!-- 阶段进度 -->
          <Grid Grid.Row="2" Margin="0,11,0,0">
            <Grid.RowDefinitions>
              <RowDefinition Height="Auto"/>
              <RowDefinition Height="Auto"/>
            </Grid.RowDefinitions>
            <Grid Grid.Row="0">
              <TextBlock Text="阶段进度" FontSize="9" Foreground="{DynamicResource Muted}"/>
              <TextBlock x:Name="PhasePct" Text="36%" FontSize="9" Foreground="{DynamicResource Accent}"
                         HorizontalAlignment="Right"/>
            </Grid>
            <Border x:Name="PhaseTrack" Grid.Row="1" Height="5" Background="{DynamicResource Track}"
                    CornerRadius="3" Margin="0,6,0,0">
              <Border x:Name="PhaseFill" HorizontalAlignment="Left" Width="0"
                      Background="{DynamicResource Accent}" CornerRadius="3"/>
            </Border>
          </Grid>

          <!-- 四项数字 -->
          <Border Grid.Row="3" Margin="0,13,0,0" CornerRadius="12" Background="{DynamicResource ChipBg}"
                  BorderBrush="{DynamicResource Line}" BorderThickness="1" Padding="10,8">
            <Grid>
              <Grid.ColumnDefinitions>
                <ColumnDefinition Width="*"/>
                <ColumnDefinition Width="Auto"/>
                <ColumnDefinition Width="*"/>
                <ColumnDefinition Width="Auto"/>
                <ColumnDefinition Width="*"/>
                <ColumnDefinition Width="Auto"/>
                <ColumnDefinition Width="*"/>
              </Grid.ColumnDefinitions>

              <StackPanel Grid.Column="0">
                <TextBlock Text="今日专注" FontSize="8.5" Foreground="{DynamicResource Muted}"/>
                <StackPanel Orientation="Horizontal" Margin="0,2,0,0">
                  <TextBlock x:Name="StatToday" Text="0" FontSize="15" FontWeight="Bold"
                             FontFamily="Segoe UI Variable Display, Microsoft YaHei UI"
                             Foreground="{DynamicResource Accent}"/>
                  <TextBlock x:Name="StatTodayUnit" Text="/ 60 min" FontSize="8"
                             Foreground="{DynamicResource Faint}" VerticalAlignment="Bottom" Margin="2,0,0,2"/>
                </StackPanel>
              </StackPanel>
              <Border Grid.Column="1" Width="1" Height="22" Background="{DynamicResource Line}" Margin="8,0"/>

              <StackPanel Grid.Column="2" Margin="2,0,0,0">
                <TextBlock Text="连续打卡" FontSize="8.5" Foreground="{DynamicResource Muted}"/>
                <StackPanel Orientation="Horizontal" Margin="0,2,0,0">
                  <TextBlock x:Name="StatStreak" Text="0" FontSize="15" FontWeight="Bold"
                             FontFamily="Segoe UI Variable Display, Microsoft YaHei UI"
                             Foreground="{DynamicResource Accent2}"/>
                  <TextBlock Text="天" FontSize="8" Foreground="{DynamicResource Faint}"
                             VerticalAlignment="Bottom" Margin="2,0,0,2"/>
                </StackPanel>
              </StackPanel>
              <Border Grid.Column="3" Width="1" Height="22" Background="{DynamicResource Line}" Margin="8,0"/>

              <StackPanel Grid.Column="4" Margin="2,0,0,0">
                <TextBlock Text="到期复习" FontSize="8.5" Foreground="{DynamicResource Muted}"/>
                <StackPanel Orientation="Horizontal" Margin="0,2,0,0">
                  <TextBlock x:Name="StatReview" Text="0" FontSize="15" FontWeight="Bold"
                             FontFamily="Segoe UI Variable Display, Microsoft YaHei UI"
                             Foreground="{DynamicResource Ink}"/>
                  <TextBlock Text="项" FontSize="8" Foreground="{DynamicResource Faint}"
                             VerticalAlignment="Bottom" Margin="2,0,0,2"/>
                </StackPanel>
              </StackPanel>
              <Border Grid.Column="5" Width="1" Height="22" Background="{DynamicResource Line}" Margin="8,0"/>

              <StackPanel Grid.Column="6" Margin="2,0,0,0">
                <TextBlock Text="错题重做" FontSize="8.5" Foreground="{DynamicResource Muted}"/>
                <StackPanel Orientation="Horizontal" Margin="0,2,0,0">
                  <TextBlock x:Name="StatWrong" Text="0" FontSize="15" FontWeight="Bold"
                             FontFamily="Segoe UI Variable Display, Microsoft YaHei UI"
                             Foreground="{DynamicResource Ink}"/>
                  <TextBlock Text="道" FontSize="8" Foreground="{DynamicResource Faint}"
                             VerticalAlignment="Bottom" Margin="2,0,0,2"/>
                </StackPanel>
              </StackPanel>
            </Grid>
          </Border>

          <!-- 近 7 天 -->
          <Grid Grid.Row="4" Margin="0,13,0,0">
            <Grid.RowDefinitions>
              <RowDefinition Height="Auto"/>
              <RowDefinition Height="Auto"/>
            </Grid.RowDefinitions>
            <Grid>
              <TextBlock Text="近 7 天" FontSize="9" Foreground="{DynamicResource Muted}"/>
              <TextBlock x:Name="WeekTotal" Text="近 7 天 · 还没有记录" FontSize="8.5"
                         Foreground="{DynamicResource Faint}" HorizontalAlignment="Right"/>
            </Grid>
            <Grid x:Name="WeekBars" Grid.Row="1" Height="42" Margin="0,6,0,0">
              <Grid.ColumnDefinitions>
                <ColumnDefinition Width="*"/><ColumnDefinition Width="*"/><ColumnDefinition Width="*"/>
                <ColumnDefinition Width="*"/><ColumnDefinition Width="*"/><ColumnDefinition Width="*"/>
                <ColumnDefinition Width="*"/>
              </Grid.ColumnDefinitions>
            </Grid>
            <Border Grid.Row="1" Height="1" VerticalAlignment="Bottom" Background="{DynamicResource Line}" Opacity="0.5" Margin="0,0,0,12"/>
            <TextBlock x:Name="WeekEmpty" Grid.Row="1" Height="42" Text="还没有打卡记录 · 点「＋ 30 min」开始"
                       FontSize="9" Foreground="{DynamicResource Faint}" VerticalAlignment="Center"
                       Visibility="Collapsed"/>
          </Grid>

          <!-- 薄弱点 -->
          <Border Grid.Row="5" Margin="0,13,0,0" CornerRadius="12" Background="{DynamicResource ChipBg}"
                  BorderBrush="{DynamicResource Line}" BorderThickness="1" Padding="10,8">
            <Grid>
              <Grid.ColumnDefinitions>
                <ColumnDefinition Width="*"/>
                <ColumnDefinition Width="Auto"/>
              </Grid.ColumnDefinitions>
              <StackPanel>
                <StackPanel Orientation="Horizontal">
                  <TextBlock Text="薄弱点" FontSize="8.5" Foreground="{DynamicResource Accent}"/>
                  <TextBlock x:Name="WeakRank" Text="TOP 1" FontSize="8" Foreground="{DynamicResource Faint}"
                             Margin="6,0,0,0" VerticalAlignment="Center"/>
                </StackPanel>
                <TextBlock x:Name="WeakName" Text="—" FontSize="12" FontWeight="SemiBold"
                           Foreground="{DynamicResource Ink}" Margin="0,2,0,0" TextTrimming="CharacterEllipsis"/>
                <TextBlock x:Name="WeakAction" Text="" FontSize="9" Foreground="{DynamicResource Muted}"
                           Margin="0,1,0,0" TextTrimming="CharacterEllipsis"/>
              </StackPanel>
              <Button x:Name="BtnWeak" Grid.Column="1" Content="去学 ›" Style="{StaticResource GhostBtn}"
                      Height="27" Padding="8,0" FontSize="9.5" VerticalAlignment="Center" Margin="8,0,0,0"/>
            </Grid>
          </Border>

          <!-- 操作 -->
          <Grid Grid.Row="6" Margin="0,13,0,0">
            <Grid.ColumnDefinitions>
              <ColumnDefinition Width="*"/>
              <ColumnDefinition Width="*"/>
              <ColumnDefinition Width="*"/>
            </Grid.ColumnDefinitions>
            <Button x:Name="BtnCheckin" Grid.Column="0" Content="＋ 30 min" Style="{StaticResource PrimaryBtn}"
                    Margin="0,0,4,0" ToolTip="记 30 分钟学习到「综合」"/>
            <Button x:Name="BtnOpen" Grid.Column="1" Content="打开工作台" Style="{StaticResource GhostBtn}"
                    Margin="4,0,4,0"/>
            <Button x:Name="BtnRefresh" Grid.Column="2" Content="刷新" Style="{StaticResource GhostBtn}"
                    Margin="4,0,0,0"/>
          </Grid>

          <!-- 页脚 -->
          <Grid Grid.Row="7" VerticalAlignment="Bottom" Margin="0,8,0,0">
            <TextBlock x:Name="FooterText" Text="正在读取看板数据……" FontSize="8.5"
                       Foreground="{DynamicResource Faint}"/>
            <TextBlock x:Name="ToastText" Text="" FontSize="8.5" Foreground="{DynamicResource Accent}"
                       HorizontalAlignment="Right"/>
          </Grid>
        </Grid>

        <!-- ═══ 迷你条 ═══ -->
        <Grid x:Name="MiniPanel" Margin="16,0" Visibility="Collapsed">
          <Grid.ColumnDefinitions>
            <ColumnDefinition Width="Auto"/>
            <ColumnDefinition Width="*"/>
            <ColumnDefinition Width="Auto"/>
          </Grid.ColumnDefinitions>
          <StackPanel Orientation="Horizontal" VerticalAlignment="Center">
            <Ellipse Width="8" Height="8" Fill="{DynamicResource Accent}"/>
            <TextBlock Text="DSH" Margin="7,0,0,0" FontSize="9.5" Foreground="{DynamicResource Muted}"
                       VerticalAlignment="Center"/>
          </StackPanel>
          <StackPanel Grid.Column="1" Orientation="Horizontal" VerticalAlignment="Center" Margin="14,0,0,0">
            <TextBlock x:Name="MiniDays" Text="—" FontSize="20" FontWeight="Bold"
                       FontFamily="Segoe UI Variable Display, Microsoft YaHei UI"
                       Foreground="{DynamicResource Ink}"/>
            <TextBlock Text="天" FontSize="9.5" Foreground="{DynamicResource Muted}"
                       VerticalAlignment="Bottom" Margin="2,0,0,3"/>
            <TextBlock x:Name="MiniToday" Text="0/60 min" FontSize="9.5" Foreground="{DynamicResource Accent}"
                       VerticalAlignment="Center" Margin="13,0,0,0"/>
          </StackPanel>
          <StackPanel Grid.Column="2" Orientation="Horizontal" VerticalAlignment="Center">
            <Button x:Name="BtnExpand" Style="{StaticResource IconBtn}" Content="&#xE70D;" ToolTip="展开看板"/>
            <Button x:Name="BtnMiniClose" Style="{StaticResource IconBtn}" Content="&#xE8BB;" ToolTip="退出"/>
          </StackPanel>
        </Grid>
      </Grid>
    </Border>
  </Grid>
</Window>
'@

$xml = New-Object System.Xml.XmlDocument
$xml.LoadXml($xamlText)
$reader = New-Object System.Xml.XmlNodeReader($xml)
$script:Window = [Windows.Markup.XamlReader]::Load($reader)

$iconPath = Join-Path $PSScriptRoot '看板图标.ico'
if (Test-Path -LiteralPath $iconPath) {
    try {
        $script:Window.Icon = [Windows.Media.Imaging.BitmapFrame]::Create((New-Object System.Uri($iconPath)))
    } catch { }
}
$script:E = @{}
foreach ($name in @(
    'Card','FullPanel','MiniPanel','DragHeader','ExamDays','ExamDate','PhasePill','PhaseDay','PhaseNext',
    'PhasePct','PhaseTrack','PhaseFill','StatToday','StatTodayUnit','StatStreak','StatReview','StatWrong',
    'WeekBars','WeekTotal','WeekEmpty','WeakRank','WeakName','WeakAction','BtnWeak','BtnCheckin','BtnOpen','BtnRefresh',
    'FooterText','ToastText','MiniDays','MiniToday','BtnPin','BtnTheme','BtnMini','BtnClose','BtnExpand','BtnMiniClose'
)) {
    $script:E[$name] = $script:Window.FindName($name)
}

function New-Brush([string]$hex) {
    $c = [Windows.Media.ColorConverter]::ConvertFromString($hex)
    return [Windows.Media.SolidColorBrush]::new($c)
}

function Build-WeekBars {
    $script:E.WeekBars.Children.Clear()
    $script:WeekFills = @()
    $script:WeekLabels = @()
    for ($i = 0; $i -lt 7; $i++) {
        $col = New-Object Windows.Controls.Grid
        $col.Margin = New-Object Windows.Thickness(2, 0, 2, 0)
        $r1 = New-Object Windows.Controls.RowDefinition
        $r1.Height = New-Object Windows.GridLength(28)
        $r2 = New-Object Windows.Controls.RowDefinition
        $r2.Height = [Windows.GridLength]::Auto
        [void]$col.RowDefinitions.Add($r1)
        [void]$col.RowDefinitions.Add($r2)

        $track = New-Object Windows.Controls.Border
        $track.Width = 9
        $track.Height = 28
        $track.HorizontalAlignment = 'Center'
        $track.VerticalAlignment = 'Bottom'
        $track.CornerRadius = New-Object Windows.CornerRadius(5)
        $track.Background = [Windows.Media.Brushes]::Transparent

        $fill = New-Object Windows.Controls.Border
        $fill.Width = 9
        $fill.Height = 3
        $fill.VerticalAlignment = 'Bottom'
        $fill.CornerRadius = New-Object Windows.CornerRadius(5)
        $fill.Background = $script:Window.Resources['Accent']
        $track.Child = $fill

        [Windows.Controls.Grid]::SetRow($track, 0)
        [void]$col.Children.Add($track)

        $lab = New-Object Windows.Controls.TextBlock
        $lab.FontSize = 8
        $lab.Foreground = $script:Window.Resources['Faint']
        $lab.HorizontalAlignment = 'Center'
        $lab.Margin = New-Object Windows.Thickness(0, 3, 0, 0)
        [Windows.Controls.Grid]::SetRow($lab, 1)
        [void]$col.Children.Add($lab)

        [Windows.Controls.Grid]::SetColumn($col, $i)
        [void]$script:E.WeekBars.Children.Add($col)
        $script:WeekFills += $fill
        $script:WeekLabels += $lab
    }
}

function Apply-Theme([int]$idx) {
    if ($idx -lt 0 -or $idx -ge $script:Themes.Count) { $idx = 0 }
    $t = $script:Themes[$idx]
    $res = $script:Window.Resources
    $res['Ink'] = New-Brush $t.Ink
    $res['Muted'] = New-Brush $t.Muted
    $res['Faint'] = New-Brush $t.Faint
    $res['Accent'] = New-Brush $t.Accent
    $res['Accent2'] = New-Brush $t.Accent2
    $res['Warn'] = New-Brush $t.Warn
    $res['Line'] = New-Brush $t.Line
    $res['ChipBg'] = New-Brush $t.Chip
    $res['Track'] = New-Brush $t.Track
    $res['Hover'] = New-Brush $t.Hover
    $res['BtnBg'] = New-Brush $t.Btn
    $res['PrimaryFg'] = New-Brush $t.PrimaryFg

    $g = New-Object Windows.Media.LinearGradientBrush
    $g.StartPoint = [Windows.Point]::new(0, 0)
    $g.EndPoint = [Windows.Point]::new(1, 1)
    $g.GradientStops.Add([Windows.Media.GradientStop]::new([Windows.Media.ColorConverter]::ConvertFromString($t.CardA), 0))
    $g.GradientStops.Add([Windows.Media.GradientStop]::new([Windows.Media.ColorConverter]::ConvertFromString($t.CardB), 1))
    $script:E.Card.Background = $g

    $shadow = $script:E.Card.Effect
    if ($null -ne $shadow) {
        $shadow.Color = [Windows.Media.ColorConverter]::ConvertFromString($t.Shadow)
        $shadow.Opacity = [double]$t.ShadowOpacity
    }

    $script:State.theme = $idx
    $script:E.BtnTheme.ToolTip = "主题：$($t.Name)（点击切换）"

    if ($script:WeekFills.Count -gt 0) {
        Build-WeekBars
        if ($null -ne $script:Board) { Update-WeekChart }
    }
    if ($null -ne $script:Board) { Update-UI }
    Update-PinVisual
    if ($script:Ready) { Save-State }
}

function Save-State {
    if (-not $script:Ready) { return }
    try {
        $obj = [ordered]@{
            x = [math]::Round($script:Window.Left, 1)
            y = [math]::Round($script:Window.Top, 1)
            theme = [int]$script:State.theme
            topMost = [bool]$script:State.topMost
            collapsed = [bool]$script:State.collapsed
        }
        $tmp = "$($script:ConfigPath).tmp"
        ($obj | ConvertTo-Json -Depth 3) | Set-Content -LiteralPath $tmp -Encoding UTF8
        Move-Item -LiteralPath $tmp -Destination $script:ConfigPath -Force
    } catch { }
}

function Update-PinVisual {
    if ($script:State.topMost) {
        $script:E.BtnPin.Foreground = $script:Window.Resources['Accent']
        $script:E.BtnPin.ToolTip = '已置顶（点击取消）'
    } else {
        $script:E.BtnPin.Foreground = $script:Window.Resources['Muted']
        $script:E.BtnPin.ToolTip = '置顶'
    }
}

function Show-Toast([string]$text, [int]$ms = 2600) {
    if ($null -eq $script:E.ToastText) { return }
    $script:E.ToastText.Text = $text
    $script:ToastTimer.Stop()
    $script:ToastTimer.Interval = [TimeSpan]::FromMilliseconds($ms)
    $script:ToastTimer.Start()
}

function Update-PhaseBar {
    if ($null -eq $script:Board -or $null -eq $script:Board.phase) {
        $script:E.PhaseFill.Width = 0
        return
    }
    $w = $script:E.PhaseTrack.ActualWidth
    if ($w -le 0) { return }
    $pct = [double]$script:Board.phase.pct
    $script:E.PhaseFill.Width = [math]::Max(0, [math]::Min($w, $w * $pct / 100))
}

function Update-WeekChart {
    if ($null -eq $script:Board) { return }
    $goal = [double]$script:Board.checkin.goal
    if ($goal -le 0) { $goal = 60 }

    $all = New-Object System.Collections.ArrayList
    foreach ($w in @($script:Board.checkin.weeks)) {
        foreach ($d in @($w)) { [void]$all.Add($d) }
    }
    $today = (Get-Date).Date
    $past = @()
    foreach ($d in $all) {
        if ([int]$d.level -eq -1) { continue }
        try {
            $dt = [datetime]::ParseExact([string]$d.date, 'yyyy-MM-dd', $null)
            if ($dt -le $today) { $past += [pscustomobject]@{ date = $dt; minutes = [double]$d.minutes } }
        } catch { }
    }
    $past = @($past | Sort-Object date | Select-Object -Last 7)
    $total = 0
    $weekChars = '日一二三四五六'
    for ($i = 0; $i -lt 7; $i++) {
        $fill = $script:WeekFills[$i]
        $lab = $script:WeekLabels[$i]
        if ($i -lt $past.Count) {
            $item = $past[$i]
            $mins = [double]$item.minutes
            $total += $mins
            $h = 3.0
            if ($mins -gt 0) {
                $h = [math]::Max(4, [math]::Min(26, 26 * $mins / $goal))
            }
            $fill.Height = $h
            $lab.Text = [string]$weekChars[[int]$item.date.DayOfWeek]
        } else {
            $fill.Height = 3
            $lab.Text = ''
        }
    }
    for ($i = 0; $i -lt 7; $i++) {
        if ($i -ge $past.Count) {
            $script:WeekFills[$i].Opacity = 0.22
        } elseif ($total -le 0) {
            $script:WeekFills[$i].Opacity = 0.4
        } elseif ($i -eq $past.Count - 1) {
            $script:WeekFills[$i].Opacity = 1.0
        } else {
            $script:WeekFills[$i].Opacity = 0.55
        }
    }
    if ($total -le 0) {
        $script:E.WeekBars.Visibility = 'Collapsed'
        $script:E.WeekEmpty.Visibility = 'Visible'
        $script:E.WeekTotal.Text = '0 min'
    } else {
        $script:E.WeekBars.Visibility = 'Visible'
        $script:E.WeekEmpty.Visibility = 'Collapsed'
        $script:E.WeekTotal.Text = "近 7 天 · $([int][math]::Round($total)) min"
    }
}

function Update-UI {
    $d = $script:Board
    if ($null -eq $d) {
        $script:E.ExamDays.Text = '—'
        $script:E.ExamDate.Text = '未读取到看板数据'
        $script:E.FooterText.Text = '未找到 看板数据.json · 点「刷新」生成'
        return
    }

    # 倒计时
    $exam = $d.exam
    $examDateText = if ($null -ne $exam) { [string]$exam.date } else { '' }
    if ($null -eq $exam -or $null -eq $exam.days -or [string]::IsNullOrWhiteSpace($examDateText)) {
        $script:E.ExamDays.Text = '—'
        $script:E.MiniDays.Text = '—'
        $script:E.ExamDate.Text = if ([string]::IsNullOrWhiteSpace($examDateText)) { '未设置考试日期' } else { $examDateText }
    } else {
        $days = [int]$exam.days
        $script:E.ExamDays.Text = [string]$days
        $script:E.MiniDays.Text = [string]$days
        try {
            $ed = [datetime]::ParseExact($examDateText, 'yyyy-MM-dd', $null)
            $wk = '日一二三四五六'[[int]$ed.DayOfWeek]
            $script:E.ExamDate.Text = "$examDateText · 周$wk"
        } catch {
            $script:E.ExamDate.Text = $examDateText
        }
    }

    # 阶段
    if ($null -ne $d.phase) {
        $p = $d.phase
        $script:E.PhasePill.Text = "$($p.id) · $($p.name)"
        $script:E.PhaseDay.Text = "第 $($p.day) / $($p.total) 天"
        if ($null -ne $p.next) {
            $script:E.PhaseNext.Text = "下一阶段 $($p.next.name) · $($p.next.in_days) 天后"
        } else {
            $script:E.PhaseNext.Text = '最后阶段'
        }
        $script:E.PhasePct.Text = "$($p.pct)%"
    } else {
        $script:E.PhasePill.Text = '阶段未知'
        $script:E.PhaseDay.Text = '——'
        $script:E.PhaseNext.Text = ''
        $script:E.PhasePct.Text = '--%'
    }
    Update-PhaseBar

    # 数字
    $todayMin = [int]$d.checkin.today_minutes
    $goal = [int]$d.checkin.goal
    $script:E.StatToday.Text = [string]$todayMin
    $script:E.StatTodayUnit.Text = "/ $goal min"
    $script:E.MiniToday.Text = "$todayMin/$goal min"
    $script:E.StatToday.ToolTip = if ($d.checkin.done_today) { '今天已打卡' } else { '今天还没打卡' }
    $script:E.StatStreak.Text = [string][int]$d.checkin.streak
    $reviewDue = [int]$d.review.due
    $wrongDue = [int]$d.wrong.due
    $script:E.StatReview.Text = [string]$reviewDue
    $script:E.StatWrong.Text = [string]$wrongDue
    $res = $script:Window.Resources
    if ($reviewDue -gt 0) { $script:E.StatReview.Foreground = $res['Warn'] } else { $script:E.StatReview.Foreground = $res['Ink'] }
    if ($wrongDue -gt 0) { $script:E.StatWrong.Foreground = $res['Warn'] } else { $script:E.StatWrong.Foreground = $res['Ink'] }

    # 薄弱点
    $top = @()
    if ($null -ne $d.weak_points -and $null -ne $d.weak_points.top) { $top = @($d.weak_points.top) }
    if ($top.Count -gt 0) {
        $w = $top[0]
        $script:E.WeakName.Text = [string]$w.name
        $script:E.WeakRank.Text = "TOP 1 · $($w.score) 分"
        $script:E.WeakAction.Text = "$($w.status) · $($w.action)"
        $script:E.BtnWeak.IsEnabled = $true
    } else {
        $script:E.WeakName.Text = '暂无薄弱点数据'
        $script:E.WeakRank.Text = 'TOP 1'
        $script:E.WeakAction.Text = '先做一次诊断，或完成一条学习记录'
        $script:E.BtnWeak.IsEnabled = $false
    }

    # 周图与页脚
    Update-WeekChart
    try {
        $gen = [datetime]$d.generated_at
        $script:E.FooterText.Text = "数据 $($gen.ToString('HH:mm')) · 每 5 分钟自动刷新"
    } catch {
        $script:E.FooterText.Text = '数据已载入 · 每 5 分钟自动刷新'
    }
}

function Read-BoardData {
    if (-not (Test-Path -LiteralPath $script:DataPath)) {
        $script:Board = $null
        Update-UI
        return
    }
    try {
        $text = Get-Content -LiteralPath $script:DataPath -Raw -Encoding UTF8
        $script:Board = $text | ConvertFrom-Json
        Update-UI
    } catch {
        $script:E.FooterText.Text = '看板数据解析失败 · 点「刷新」重试'
    }
}

function New-PythonPsi([string[]]$pythonArgs) {
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $script:PyExe
    $all = @($script:PyArgsPrefix) + $pythonArgs
    $psi.Arguments = ($all | ForEach-Object { '"' + ($_ -replace '"', '\"') + '"' }) -join ' '
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
    $psi.WorkingDirectory = $script:ToolDir
    return $psi
}

function Start-DataRefresh {
    if ($script:Refreshing -or $script:Closing) { return }
    if (-not $script:PyExe) { Show-Toast '未找到 Python，无法刷新'; return }
    $script:Refreshing = $true
    $script:E.BtnRefresh.IsEnabled = $false
    try {
        $script:RefreshProc = [System.Diagnostics.Process]::Start((New-PythonPsi @($script:DataScript, '--out', $script:DataPath, '--quiet')))
    } catch {
        $script:Refreshing = $false
        $script:E.BtnRefresh.IsEnabled = $true
        Show-Toast '启动数据脚本失败'
        return
    }
    $script:RefreshDeadline = (Get-Date).AddSeconds(25)
    $script:RefreshTimer.Start()
}

function Open-Workbench {
    if (Test-Path -LiteralPath $script:Workbench) {
        Start-Process -FilePath explorer.exe -ArgumentList $script:Workbench
    } else {
        Show-Toast '找不到工作台目录'
    }
}

function Keep-OnScreen {
    $vx = [Windows.SystemParameters]::VirtualScreenLeft
    $vy = [Windows.SystemParameters]::VirtualScreenTop
    $vw = [Windows.SystemParameters]::VirtualScreenWidth
    $vh = [Windows.SystemParameters]::VirtualScreenHeight
    $minLeft = $vx + 8
    $maxLeft = $vx + $vw - $script:Window.Width - 8
    if ($maxLeft -lt $minLeft) { $maxLeft = $minLeft }
    $script:Window.Left = [math]::Min([math]::Max($script:Window.Left, $minLeft), $maxLeft)
    $minTop = $vy + 8
    $maxTop = $vy + $vh - 60
    if ($maxTop -lt $minTop) { $maxTop = $minTop }
    $script:Window.Top = [math]::Min([math]::Max($script:Window.Top, $minTop), $maxTop)
}

function Set-Collapsed([bool]$value) {
    $script:State.collapsed = $value
    if ($value) {
        $script:E.FullPanel.Visibility = 'Collapsed'
        $script:E.MiniPanel.Visibility = 'Visible'
        $script:Window.Height = 116
    } else {
        $script:E.MiniPanel.Visibility = 'Collapsed'
        $script:E.FullPanel.Visibility = 'Visible'
        $script:Window.Height = 522
    }
    $wa = [Windows.SystemParameters]::WorkArea
    if ($script:Window.Top + $script:Window.Height -gt $wa.Bottom) {
        $script:Window.Top = [math]::Max($wa.Top + 8, $wa.Bottom - $script:Window.Height - 8)
    }
    Keep-OnScreen
    if ($script:Ready) { Save-State }
}

# ── 事件 ────────────────────────────────────────────────
$script:ToastTimer = New-Object Windows.Threading.DispatcherTimer
$script:ToastTimer.Add_Tick({
    $script:E.ToastText.Text = ''
    $script:ToastTimer.Stop()
})

$script:RefreshTimer = New-Object Windows.Threading.DispatcherTimer
$script:RefreshTimer.Interval = [TimeSpan]::FromMilliseconds(320)
$script:RefreshTimer.Add_Tick({
    $p = $script:RefreshProc
    if ($null -eq $p) { $script:RefreshTimer.Stop(); return }
    $done = $false
    $code = -1
    try {
        if ($p.HasExited) { $done = $true; $code = $p.ExitCode }
    } catch { $done = $true }
    if (-not $done -and (Get-Date) -gt $script:RefreshDeadline) {
        try { $p.Kill() } catch { }
        $done = $true
        $code = 124
    }
    if ($done) {
        try { $p.Dispose() } catch { }
        $script:RefreshProc = $null
        $script:Refreshing = $false
        $script:RefreshTimer.Stop()
        $script:E.BtnRefresh.IsEnabled = $true
        if ($code -eq 0) {
            Read-BoardData
            Show-Toast '数据已刷新'
        } else {
            Show-Toast '刷新失败，沿用上次数据'
        }
    }
})

$script:AutoTimer = New-Object Windows.Threading.DispatcherTimer
$script:AutoTimer.Interval = [TimeSpan]::FromMinutes(5)
$script:AutoTimer.Add_Tick({
    if ($script:Closing) { return }
    Read-BoardData
    if ($null -eq $script:Board -or [string]$script:Board.date -ne (Get-Date).ToString('yyyy-MM-dd')) {
        Start-DataRefresh
    }
})

$script:E.BtnClose.Add_Click({ Close-Board })
$script:E.BtnMiniClose.Add_Click({ Close-Board })
$script:E.BtnMini.Add_Click({ Set-Collapsed $true })
$script:E.BtnExpand.Add_Click({ Set-Collapsed $false })
$script:E.BtnPin.Add_Click({
    $script:State.topMost = -not [bool]$script:State.topMost
    $script:Window.Topmost = [bool]$script:State.topMost
    Update-PinVisual
    Save-State
    if ($script:State.topMost) { Show-Toast '已置顶' } else { Show-Toast '已取消置顶' }
})
$script:E.BtnTheme.Add_Click({
    $idx = ([int]$script:State.theme + 1) % $script:Themes.Count
    Apply-Theme $idx
    Show-Toast "主题 · $($script:Themes[$idx].Name)"
})
$script:E.BtnRefresh.Add_Click({ Start-DataRefresh; Show-Toast '正在刷新…' })
$script:E.BtnOpen.Add_Click({ Open-Workbench })
$script:E.BtnWeak.Add_Click({ Open-Workbench })
$script:E.BtnCheckin.Add_Click({
    if ($script:Closing) { return }
    if (-not $script:PyExe) { Show-Toast '未找到 Python'; return }
    $script:E.BtnCheckin.IsEnabled = $false
    try {
        $psi = New-PythonPsi @($script:CheckinScript, 'done', '--min', '30', '--tasks', '1', '--subject', '综合')
        $p = [System.Diagnostics.Process]::Start($psi)
        if (-not $p.WaitForExit(15000)) {
            try { $p.Kill() } catch { }
            Show-Toast '打卡超时，请重试'
        } elseif ($p.ExitCode -eq 0) {
            Show-Toast '已记 30 分钟，正在更新'
            Start-DataRefresh
        } else {
            Show-Toast '打卡失败，请检查脚本'
        }
        try { $p.Dispose() } catch { }
    } catch {
        Show-Toast '打卡失败，请检查脚本'
    } finally {
        $script:E.BtnCheckin.IsEnabled = $true
    }
})

function Get-ParentSafe($d) {
    try {
        if ($d -is [Windows.Media.Visual] -or $d -is [Windows.Media.Media3D.Visual3D]) {
            return [Windows.Media.VisualTreeHelper]::GetParent($d)
        }
        if ($d -is [Windows.ContentElement]) {
            return [Windows.ContentOperations]::GetParent($d)
        }
    } catch { }
    return $null
}

function Test-ButtonAncestor($dep) {
    $d = $dep
    while ($null -ne $d) {
        if ($d -is [Windows.Controls.Button]) { return $true }
        $d = Get-ParentSafe $d
    }
    return $false
}

function Test-VisualInside($child, $parent) {
    $d = $child
    while ($null -ne $d) {
        if ([object]::ReferenceEquals($d, $parent)) { return $true }
        $d = Get-ParentSafe $d
    }
    return $false
}

$script:E.Card.Add_PreviewMouseLeftButtonDown({
    param($sender, $e)
    if ($script:Closing) { return }
    if ($e.ChangedButton -ne [Windows.Input.MouseButton]::Left) { return }
    $src = $e.OriginalSource
    if (Test-ButtonAncestor $src) { return }
    if ($e.ClickCount -eq 2 -and (Test-VisualInside $src $script:E.DragHeader)) {
        Set-Collapsed (-not [bool]$script:State.collapsed)
        $e.Handled = $true
        return
    }
    try { $script:Window.DragMove() } catch { }
    Keep-OnScreen
    Save-State
})

$script:Window.Add_MouseEnter({ $script:Window.Opacity = 1.0 })
$script:Window.Add_MouseLeave({ $script:Window.Opacity = 1.0 })

$script:Window.Add_SourceInitialized({
    $helper = New-Object System.Windows.Interop.WindowInteropHelper($script:Window)
    $hwnd = $helper.Handle
    $ex = [DshBoardNative]::GetWindowLong($hwnd, -20)
    $ex = ($ex -bor 0x80) -band (-bnot 0x40000)
    [void][DshBoardNative]::SetWindowLong($hwnd, -20, $ex)
})

$script:Window.Add_Loaded({
    $script:Ready = $true
    Update-PhaseBar
    Update-PinVisual
    $script:AutoTimer.Start()
    if (-not $script:NoRefresh -and ($null -eq $script:Board -or [string]$script:Board.date -ne (Get-Date).ToString('yyyy-MM-dd'))) {
        Start-DataRefresh
    }
})

$script:Window.Add_Closing({
    $script:Closing = $true
    Save-State
    try { $script:AutoTimer.Stop() } catch { }
    try { $script:ToastTimer.Stop() } catch { }
    try { $script:RefreshTimer.Stop() } catch { }
    if ($null -ne $script:RefreshProc) {
        try { if (-not $script:RefreshProc.HasExited) { $script:RefreshProc.Kill() } } catch { }
    }
    try { $script:Mutex.ReleaseMutex() } catch { }
})

function Close-Board {
    if ($script:Closing) { return }
    $script:Closing = $true
    Save-State
    try { $script:Window.Close() } catch { }
}

# ── 初始化外观与数据 ────────────────────────────────────
Apply-Theme ([int]$script:State.theme)
Build-WeekBars

# 初始位置
$wa = [Windows.SystemParameters]::WorkArea
$win = $script:Window
if ($null -ne $script:State.x -and $null -ne $script:State.y) {
    $win.Left = [double]$script:State.x
    $win.Top = [double]$script:State.y
} else {
    $win.Left = $wa.Right - $win.Width - 30
    $win.Top = $wa.Top + [math]::Max(40, ($wa.Height - $win.Height) * 0.55)
}
Keep-OnScreen

Read-BoardData
if ([bool]$script:State.collapsed) { Set-Collapsed $true } else { $script:Window.Height = 522 }
Update-PinVisual
$script:Window.Topmost = [bool]$script:State.topMost

$script:Window.ShowDialog() | Out-Null

try { $script:Mutex.ReleaseMutex() } catch { }
try { $script:Mutex.Dispose() } catch { }







