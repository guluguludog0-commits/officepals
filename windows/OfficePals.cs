using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Globalization;
using System.IO;
using System.Media;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal static class Program
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindow(string className, string title);
    [DllImport("user32.dll")]
    private static extern bool PostMessage(IntPtr handle, int message, IntPtr wParam, IntPtr lParam);
    internal const int ShowOfficeMessage = 0x8001;

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        string installer = null;
        using (var mutex = new Mutex(true, @"Local\io.github.guluguludog0-commits.officepals", out bool first))
        {
            if (!first)
            {
                var window = FindWindow(null, "OfficePals");
                if (window != IntPtr.Zero) PostMessage(window, ShowOfficeMessage, IntPtr.Zero, IntPtr.Zero);
                return;
            }
            Application.SetCompatibleTextRenderingDefault(false);
            using (var office = new OfficeWindow())
            {
                Application.Run(office);
                installer = office.UpdateInstaller;
            }
        }
        if (installer == null) return;
        try { Process.Start(new ProcessStartInfo(installer) { UseShellExecute = true }); }
        catch (Exception error) { MessageBox.Show(error.Message + "\n" + installer, "OfficePals"); }
    }
}

internal sealed class OfficeWindow : Form
{
    [DllImport("user32.dll")]
    private static extern bool ReleaseCapture();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr SendMessage(IntPtr window, int message, IntPtr wParam, IntPtr lParam);
    private const string Origin = "http://127.0.0.1:4747";
    private static readonly string Resources = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "resources");
    private static readonly string Backend = Path.Combine(Resources, "app", "windows", "backend.mjs");
    private static readonly bool Chinese = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh";
    private readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill };
    private readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 24_000_000 };
    private readonly TaskbarStatus taskbar = new TaskbarStatus();
    private readonly NotifyIcon tray;
    private readonly Icon officeIcon;
    private Process server;
    internal string UpdateInstaller { get; private set; }
    private string updateState = "idle", offeredVersion;
    private static readonly string Version = typeof(OfficeWindow).Assembly.GetName().Version.ToString(3);
    private bool mini = true, quitting, hooksBusy, done, weekBalloon, fullscreen;
    private int waiting;
    private bool waitingAlert;
    private Rectangle beforeFullscreen;

    public OfficeWindow()
    {
        Text = "OfficePals";
        officeIcon = new Icon(Path.Combine(Resources, "app", "windows", "officepals.ico"));
        Icon = officeIcon;
        AutoScaleMode = AutoScaleMode.Dpi;
        StartPosition = FormStartPosition.Manual;
        Controls.Add(web);
        Opacity = 0;
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = true;
        Load += (s, e) => ApplyLayout(mini);
        SizeChanged += (s, e) => UpdateMiniCorners();
        DpiChanged += (s, e) => UpdateMiniCorners();

        var menu = new ContextMenuStrip();
        menu.Items.Add(T("Open office", "打开办公室"), null, (s, e) => ShowOffice(false));
        menu.Items.Add(T("Show mini window", "显示小窗"), null, (s, e) => ShowOffice(true));
        menu.Items.Add(T("Minimize to taskbar", "收起到任务栏"), null, (s, e) => MinimizeToTaskbar());
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(T("Cycle alerts", "切换提醒模式"), null, async (s, e) => await Page("document.getElementById('alert-toggle')?.click()"));
        menu.Items.Add(T("Add hooks…", "添加 hooks…"), null, async (s, e) => await ChangeHooks(true));
        menu.Items.Add(T("Remove hooks…", "移除 hooks…"), null, async (s, e) => await ChangeHooks(false));
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(T("Quit", "退出"), null, (s, e) => Quit());
        tray = new NotifyIcon { Icon = officeIcon, Text = "OfficePals", ContextMenuStrip = menu, Visible = true };
        tray.MouseClick += (s, e) => { if (e.Button == MouseButtons.Left) ShowOffice(waiting == 0 && !done); };
        tray.BalloonTipClicked += async (s, e) => {
            ShowOffice(false);
            if (weekBalloon) await Page("window.__openWeek?.()");
        };
        Shown += async (s, e) => await Initialize();
    }

    private static string T(string en, string zh) => Chinese ? zh : en;

    private static ProcessStartInfo StartInfo(string action) => new ProcessStartInfo {
        FileName = Path.Combine(Resources, "node.exe"),
        Arguments = "\"" + Backend + "\" " + action,
        UseShellExecute = false,
        CreateNoWindow = true,
        RedirectStandardInput = true,
        RedirectStandardOutput = true,
        RedirectStandardError = true,
    };

    private async Task Initialize()
    {
        try
        {
            var profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "OfficePals", "WebView2");
            var environment = await CoreWebView2Environment.CreateAsync(null, profile);
            await web.EnsureCoreWebView2Async(environment);
            var core = web.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.NavigationStarting += (s, e) => e.Cancel = !IsOfficeUri(e.Uri);
            core.ContentLoading += (s, e) => {
                // A fresh document will send its own snapshot. Demo pages never send live alerts.
                waiting = 0;
                waitingAlert = done = false;
                RefreshTaskbar();
            };
            core.NewWindowRequested += (s, e) => e.Handled = true;
            core.DownloadStarting += (s, e) => e.Cancel = true;
            core.WebMessageReceived += OnMessage;
            await core.AddScriptToExecuteOnDocumentCreatedAsync(
                "if (window === top) { window.officepalsCanUpdate = true; window.officepalsBridge = {postMessage: (msg) => chrome.webview.postMessage(msg)}; }");
            core.NavigationCompleted += async (s, e) => {
                if (e.IsSuccess)
                {
                    Opacity = 1;
                    await SyncMiniLayout();
                }
                else if (!quitting) ShowErrorAndQuit(T("The office page could not load.", "无法加载办公室页面。"));
            };

            var child = Process.Start(StartInfo("serve"));
            server = child;
            var stderr = child.StandardError.ReadToEndAsync();
            var ready = child.StandardOutput.ReadLineAsync();
            if (await Task.WhenAny(ready, Task.Delay(7000)) != ready || await ready != "READY")
            {
                var detail = stderr.IsCompleted ? await stderr : "";
                throw new InvalidOperationException(T("The local office service could not start.", "办公室本地服务未能启动。") + "\n" + detail);
            }
            // Drain output so the child cannot stall on a full pipe.
            _ = child.StandardOutput.ReadToEndAsync();
            core.Navigate(Origin + (mini ? "/?owner&mini" : "/?owner"));
            try { await RunHookCommand("refresh"); }
            catch (Exception error) { MessageBox.Show(this, error.Message, T("OfficePals hooks", "OfficePals hooks")); }
        }
        catch (WebView2RuntimeNotFoundException)
        {
            ShowErrorAndQuit(T("WebView2 is missing. Run the OfficePals installer again while online.",
                "缺少 WebView2。请联网后重新运行 OfficePals 安装程序。"));
        }
        catch (Exception error)
        {
            if (!quitting) ShowErrorAndQuit(error.Message);
        }
    }

    private static bool IsOfficeUri(string uri) => Uri.TryCreate(uri, UriKind.Absolute, out var parsed) &&
        parsed.GetLeftPart(UriPartial.Authority) == Origin;

    private void ApplyLayout(bool compact)
    {
        var screen = Screen.FromControl(this).WorkingArea;
        var size = LogicalToDeviceUnits(compact ? new Size(230, 180) : new Size(1150, 790));
        var margin = LogicalToDeviceUnits(14);
        FormBorderStyle = compact ? FormBorderStyle.None : FormBorderStyle.Sizable;
        MinimumSize = LogicalToDeviceUnits(new Size(170, 135));
        Size = new Size(Math.Min(size.Width, screen.Width), Math.Min(size.Height, screen.Height));
        Location = compact
            ? new Point(Math.Max(screen.Left, screen.Right - Width - margin), Math.Max(screen.Top, screen.Bottom - Height - margin))
            : new Point(screen.Left + (screen.Width - Width) / 2, screen.Top + (screen.Height - Height) / 2);
        TopMost = compact;
        UpdateMiniCorners();
    }

    private void UpdateMiniCorners()
    {
        if (!mini)
        {
            if (Region != null) Region = null;
            return;
        }
        if (WindowState != FormWindowState.Normal || ClientSize.IsEmpty) return;

        // Match the Mac mini window's 14-point radius at the current display scale.
        int width = ClientSize.Width, height = ClientSize.Height;
        int diameter = Math.Min(LogicalToDeviceUnits(28), Math.Min(width, height));
        if (diameter <= 0) return;
        using (var outline = new GraphicsPath())
        {
            outline.AddArc(0, 0, diameter, diameter, 180, 90);
            outline.AddArc(width - diameter, 0, diameter, diameter, 270, 90);
            outline.AddArc(width - diameter, height - diameter, diameter, diameter, 0, 90);
            outline.AddArc(0, height - diameter, diameter, diameter, 90, 90);
            outline.CloseFigure();
            Region = new Region(outline);
        }
    }

    private void MinimizeToTaskbar() => WindowState = FormWindowState.Minimized;

    private async void ShowOffice(bool compact)
    {
        if (quitting) return;
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        if (mini != compact)
        {
            SetFullscreen(false);
            WindowState = FormWindowState.Normal;
            mini = compact;
            ApplyLayout(mini);
        }
        Show();
        Activate();
        await SyncMiniLayout();
    }

    private Task SyncMiniLayout() => Page("window.officepalsWantMini = " + (mini ? "true" : "false") +
        "; window.officepalsSetMini?.(window.officepalsWantMini)");

    private void BeginMiniDrag(bool resize)
    {
        if (!mini || MouseButtons != MouseButtons.Left) return;
        ReleaseCapture();
        // Enter the system move/size loop from the embedded WebView's pointer event.
        const int wmSysCommand = 0x0112, moveCaption = 0xF012, sizeBottomRight = 0xF008;
        SendMessage(Handle, wmSysCommand, (IntPtr)(resize ? sizeBottomRight : moveCaption), IntPtr.Zero);
    }

    private void SetFullscreen(bool enabled)
    {
        if (enabled == fullscreen || (enabled && mini)) return;
        if (enabled)
        {
            var area = Screen.FromControl(this).Bounds;
            WindowState = FormWindowState.Normal;
            beforeFullscreen = Bounds;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = area;
        }
        else
        {
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = beforeFullscreen;
        }
        fullscreen = enabled;
    }

    private async Task Page(string script)
    {
        if (quitting || web.CoreWebView2 == null) return;
        try { await web.CoreWebView2.ExecuteScriptAsync(script); }
        catch (Exception error) { Trace.WriteLine(error.Message); }
    }

    private void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (quitting || !IsOfficeUri(e.Source)) return;
        Dictionary<string, object> message;
        try { message = json.Deserialize<Dictionary<string, object>>(e.WebMessageAsJson); }
        catch (ArgumentException) { return; }
        catch (InvalidOperationException) { return; }
        if (message == null || !message.TryGetValue("type", out var type)) return;
        switch (type as string)
        {
            case "postcard":
                const string prefix = "data:image/png;base64,";
                bool saved = false;
                if (message.TryGetValue("png", out var value) && value is string png && png.StartsWith(prefix, StringComparison.Ordinal))
                {
                    try
                    {
                        var bytes = Convert.FromBase64String(png.Substring(prefix.Length));
                        if (bytes.Length >= 8 && BitConverter.ToString(bytes, 0, 8) == "89-50-4E-47-0D-0A-1A-0A")
                        {
                            var pictures = Environment.GetFolderPath(Environment.SpecialFolder.MyPictures, Environment.SpecialFolderOption.Create);
                            if (string.IsNullOrEmpty(pictures)) throw new DirectoryNotFoundException("Pictures");
                            var dir = Path.Combine(pictures, "OfficePals图片");
                            Directory.CreateDirectory(dir);
                            File.WriteAllBytes(Path.Combine(dir, "OfficePals-" + Guid.NewGuid() + ".png"), bytes);
                            saved = true;
                        }
                    }
                    catch (Exception error) { Trace.WriteLine(error.Message); }
                }
                _ = Page("window.officepalsPhotoSaved?.(" + (saved ? "true" : "false") + ")");
                break;
            case "showMini": ShowOffice(true); break;
            case "showOffice": ShowOffice(false); break;
            case "hideMini": if (mini) MinimizeToTaskbar(); break;
            case "moveMini": BeginInvoke(new Action(() => BeginMiniDrag(false))); break;
            case "resizeMini": BeginInvoke(new Action(() => BeginMiniDrag(true))); break;
            case "updateState": _ = SendUpdateState(); break;
            case "checkUpdate": _ = UpdateApp(false); break;
            case "downloadUpdate": _ = UpdateApp(true); break;
            case "fullscreen":
                if (message.TryGetValue("on", out var full) && full is bool enabled) SetFullscreen(enabled);
                break;
            case "chime": SystemSounds.Asterisk.Play(); break;
            case "waiting":
                waiting = message.TryGetValue("count", out var count) && count is int number ? Math.Max(0, number) : 0;
                RefreshTaskbar();
                break;
            case "dock":
                waitingAlert = message.TryGetValue("wait", out var waits) && waits is System.Collections.IList hosts && hosts.Count > 0;
                done = message.TryGetValue("done", out var jobs) && jobs is System.Collections.IList list && list.Count > 0;
                RefreshTaskbar();
                break;
            case "notify":
                if (message.TryGetValue("title", out var title) && title is string heading &&
                    message.TryGetValue("body", out var body) && body is string text)
                {
                    weekBalloon = message.TryGetValue("tag", out var tag) && tag is string id && id.StartsWith("week-", StringComparison.Ordinal);
                    tray.ShowBalloonTip(5000, heading, text, ToolTipIcon.None);
                }
                break;
        }
    }

    private void RefreshTaskbar()
    {
        if (tray == null || quitting) return;
        var badge = waitingAlert ? taskbar.Waiting : done ? taskbar.Done : null;
        var description = waitingAlert ? T($"{waiting} waiting", $"{waiting} 个会话在等你")
            : done ? T("Task completed", "任务已完成") : "";
        tray.Text = waiting > 0 ? T($"OfficePals · {waiting} waiting", $"OfficePals · {waiting} 个会话在等你")
            : done ? T("OfficePals · Task completed", "OfficePals · 任务已完成") : "OfficePals";
        tray.Icon = badge ?? officeIcon;
        if (IsHandleCreated) taskbar.SetOverlay(Handle, badge, description);
    }

    private async Task ChangeHooks(bool install)
    {
        if (hooksBusy) return;
        hooksBusy = true;
        try
        {
            var question = install
                ? T("Connect Claude Code and Codex? Existing settings will be backed up.", "连接 Claude Code 和 Codex？现有设置会备份。")
                : T("Remove the OfficePals hooks?", "移除 OfficePals 的 hooks？");
            if (MessageBox.Show(this, question, "OfficePals", MessageBoxButtons.OKCancel) != DialogResult.OK) return;
            await RunHookCommand(install ? "install" : "uninstall");
            if (install) MessageBox.Show(this, T("Hooks installed. In Codex, trust OfficePals in Settings → Hooks or via /hooks.",
                "hooks 已安装。请在 Codex「设置 → Hooks」或用 /hooks 信任 OfficePals。"), "OfficePals");
        }
        catch (Exception error) { MessageBox.Show(this, error.Message, "OfficePals"); }
        finally { hooksBusy = false; }
    }

    private Task SendUpdateState() => Page("window.officepalsUpdateState?.(" + json.Serialize(updateState) +
        "," + json.Serialize(Version) + "," + json.Serialize(offeredVersion) + ")");

    private async Task UpdateApp(bool download)
    {
        if (updateState == "checking" || updateState == "downloading" || (download && updateState != "available")) return;
        updateState = download ? "downloading" : "checking";
        try
        {
            await SendUpdateState();
            var info = StartInfo("");
            var helper = Path.Combine(Resources, "app", "src", "update.mjs");
            info.Arguments = "\"" + helper + "\" " + (download ? "download " + offeredVersion : "check");
            info.StandardOutputEncoding = System.Text.Encoding.UTF8;
            var result = json.Deserialize<Dictionary<string, string>>(await RunCommand(info));
            if (quitting) return;
            if (download && result.TryGetValue("path", out var path) && !string.IsNullOrEmpty(path))
            {
                UpdateInstaller = path;
                Quit();
                return;
            }
            updateState = result["status"];
            offeredVersion = updateState == "available" ? result["version"] : null;
        }
        catch (Exception error) { Trace.WriteLine(error.Message); updateState = "error"; }
        await SendUpdateState();
    }

    private static Task RunHookCommand(string command) => RunCommand(StartInfo(command));

    private static Task<string> RunCommand(ProcessStartInfo info) => Task.Run(() => {
        using (var process = Process.Start(info))
        {
            process.StandardInput.Close();
            var output = process.StandardOutput.ReadToEndAsync();
            var errors = process.StandardError.ReadToEndAsync();
            process.WaitForExit();
            Task.WaitAll(output, errors);
            if (process.ExitCode != 0) throw new InvalidOperationException(errors.Result.Trim());
            return output.Result;
        }
    });

    private void ShowErrorAndQuit(string message)
    {
        MessageBox.Show(message, "OfficePals", MessageBoxButtons.OK, MessageBoxIcon.Error);
        Quit();
    }

    private void Quit()
    {
        quitting = true;
        Close();
    }

    protected override void WndProc(ref Message message)
    {
        if (message.Msg == Program.ShowOfficeMessage) ShowOffice(false);
        base.WndProc(ref message);
        if (message.Msg == TaskbarStatus.ButtonCreated && !quitting)
        {
            taskbar.Connect();
            RefreshTaskbar();
        }
    }

    protected override void OnHandleDestroyed(EventArgs e)
    {
        taskbar?.Disconnect();
        base.OnHandleDestroyed(e);
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (!quitting && e.CloseReason == CloseReason.UserClosing)
        {
            e.Cancel = true;
            MinimizeToTaskbar();
        }
        base.OnFormClosing(e);
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        quitting = true;
        tray.Visible = false;
        tray.ContextMenuStrip.Dispose();
        tray.Dispose();
        taskbar.Dispose();
        web.Dispose();
        officeIcon.Dispose();
        if (server != null)
        {
            try
            {
                server.StandardInput.Close();
                if (!server.WaitForExit(1500)) server.Kill();
            }
            catch (InvalidOperationException) { }
            catch (IOException) { }
            finally { server.Dispose(); }
        }
        base.OnFormClosed(e);
    }
}
